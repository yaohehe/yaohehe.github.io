---
title: "Prometheus 分位数实测：默认桶把 p90 报低一半"
lang: zh-Hans
slug: 2026-10-30-prometheus-p90
published: 2026-10-30
html_url: https://yaohehe.github.io/2026-10-30-prometheus-p90.html
kind: technical
tags: [Prometheus, 监控指标, p99]
has_affiliate_links: false
---

监控面板上那个 p99，很少有人问它是怎么来的。它不来自原始延迟数据，而来自客户端预先划好的一组桶计数器，再由服务端做一次线性插值。桶一旦划错，插值就会把错误稳稳地算出来，而且每次都同样地错。

我把 100 万条长尾延迟样本灌进 prometheus_client 的默认桶，然后用官方 histogram_quantile 的算法口径在本地复算。结果不好看：p90 被报低了 49.7%，p999 被永久封顶在 10 秒。这篇文章把七个「看着对、其实错」的指标语义逐条拆开，附上五个真实报错的原文。

**TL;DR**：分位数是估算值不是统计值，误差由桶宽决定；默认桶只适合「大多数请求在 100 毫秒内」的服务；跨实例不能平均分位数，只能相加桶计数；Python 客户端的 Summary 根本不导出分位数。本文不含任何联盟推广链接。

## 实测口径先讲清楚

环境是 Windows 11 + CPython 3.13.12 + prometheus-client 0.26.0，容器装到隔离目录，没动主环境。样本是合成的 100 万条延迟，分布刻意做成三段：90% 落在 20–80 毫秒，9% 落在 200–800 毫秒，1% 是 1–20 秒的长尾。

histogram_quantile 的真实实现在 Prometheus 服务端（Go 写的 promql/quantile.go）。本机没有 Prometheus 实例，所以我按该函数的 bucketQuantile 逻辑在 Python 里复现了同一套插值：按 le 排序、找到累计计数跨过 q × total 的那个桶、在桶内做线性插值；若跨过点落在 +Inf 桶里，则返回前一个桶的上界。

这里要标一句口径边界：**插值算法是我复现的，不是 Prometheus 服务端实测**。桶边界、桶计数、默认值、报错原文全部来自本机真跑。两者应当一致，但如果你要在自己集群上复验，请直接跑 PromQL。

## 为什么分位数是「算」出来的

Prometheus 官方文档在讲直方图与摘要时写得很直白：

> Quantiles, whether calculated by the instrumented binary or on the Prometheus server, are estimated. It is important to understand the errors of that estimation.

同一页的对照表里，经典直方图的分位数误差一栏只有一句：

> Error is limited by the width of the bucket the quantile is located in.

也就是说，你看到的 p99 精度上限，由「p99 恰好落进去的那个桶有多宽」决定，而不是由你采了多少样本决定。采一亿条样本也不会变准，桶宽不变误差就不变。

## 第一个数字：p90 被报低了 49.7%

先看默认桶。prometheus_client 的 Histogram 构造函数里，buckets 的默认值是这 15 个边界再加无穷：

```
0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1.0, 2.5, 5.0, 7.5, 10.0, +Inf
```

单位是秒。第一个边界是 5 毫秒，最后一个有限边界是 10 秒。

灌完 100 万条样本后，真实分位数与估算值对比如下：

| 分位 | 真实值 | 估算值 | 误差 |
|---|---|---|---|
| p50 | 0.0534 s | 0.0534 s | -0.0% |
| p90 | 0.2003 s | 0.1008 s | -49.7% |
| p99 | 0.7991 s | 0.9955 s | +24.6% |
| p999 | 18.0743 s | 10.0000 s | -44.7% |

p50 准得让人放心，这正是陷阱所在。p50 落在 0.05–0.075 这个窄桶里，桶宽 25 毫秒，而真实值 53.4 毫秒，插值几乎踩在真值上。你随手一看面板，「中位数对得上」，于是相信整张面板。

p90 差了近一半，原因在累计计数：le="0.1" 桶已经有 899,959 条（89.99%），le="0.25" 桶是 907,429 条。p90 的 rank 是 900,000，落在 (0.1, 0.25] 这个宽度 150 毫秒的桶里，而且只占该桶 7,470 条中的 41 条。线性插值假设桶内均匀分布，于是把它摊到距离左边界 0.8 毫秒的位置 —— 报 100.8 毫秒。真实值 200.3 毫秒，因为真实数据在 200 毫秒处有个台阶（那 9% 的慢请求从这里开始）。

p90 落点右移 8 毫秒，估算值就跳了 150 毫秒的量级。官方文档有一句话专门描述这个现象：

> With a broad distribution, small changes in φ result in large deviations in the observed value.

## +Inf 桶：p999 永远报不出真相

100 万条样本里有 5,119 条超过 10 秒（占 0.51%），全部堆进 +Inf 桶。累计计数到 le="10.0" 是 994,881，到 +Inf 是 1,000,000。

p999 的 rank 是 999,000，落在 +Inf 桶内部。而 +Inf 桶没有上界，插值无从下手，官方实现的选择是：返回前一个桶的上界，也就是 10.0。

所以无论真实 p999 是 12 秒、18 秒还是 3 分钟，面板上永远显示 10 秒。这不是精度问题，是信息丢失 —— 长尾里最贵的那部分请求，被一个固定常数代替了。文档对这个行为的说明藏在「no result is returned at all」那句旁边：如果桶布局里没有对应边界，插值根本不发生，你要么拿到一个被截断的值，要么什么都拿不到。

## 桶宽不是越小越好：桶内非均匀时 p50 差 39.3%

看到上面的表，第一反应是把桶划细。先别急，第二个实验说明另一件事。

我换成 10 万个「全部落在 4.90–4.99 秒」的样本（模拟批量任务的固定耗时），桶边界设为 [0, 0.1, 0.5, 1, 5, 10, +Inf]。这次 p50 的估算值：

| 分位 | 真实值 | 估算值 | 误差 |
|---|---|---|---|
| p50 | 4.945 s | 3.000 s | -39.3% |
| p90 | 4.981 s | 4.600 s | -7.6% |
| p99 | 4.989 s | 4.960 s | -0.6% |

所有样本都挤在 (1, 5] 这个 4 秒宽的桶里，线性插值把 rank 均匀摊在 1 到 5 秒之间，于是中位数被算成 3 秒。真实数据全在 4.9 秒以上。

注意 p99 反而只差 0.6% —— 因为 p99 的 rank 已经贴近桶的上沿，插值点也贴近上沿。**同一组数据，不同的分位数误差方向可以相反**。这解释了为什么有人拿 p99 校准、却不知道 p50 已经错了 39%。

结论只有一句：桶的边界必须落在「你的数据的实际分布台阶上」，桶宽本身不是精度指标。官方对这件事的定性是「picking the right buckets in advance can be challenging」。

## 跨实例：分位数不能平均，桶可以相加

微服务跑 8 个副本，面板写 avg(rate(...)) 是常态。第三个实验就是打这个。

两个实例用同一套桶：A 是混合分布，p99 算出 1.5741 秒；B 全是 2.0–2.5 秒的慢请求，p99 算出 2.4850 秒。两者平均是 2.0295 秒。

真实合并后的 p99 是 2.4949 秒。

- 平均分位数：2.0295 秒，误差 **-18.7%**
- 桶计数相加后再算：2.4843 秒，误差 **-0.4%**

原因很朴素：分位数是个位置，不是可加的量。8 个副本各 1 万请求，p99 落在第 9,900 位；两个副本的 p99 取平均，等于假设「快副本的第 9,900 位」和「慢副本的第 9,900 位」在合并样本里还是同一个位置，而实际上慢副本的请求把整体分布整体推高了。

官方文档对这件事的措辞不留余地：

> However, aggregating the precomputed quantiles from a summary rarely makes sense. In this particular case, averaging the quantiles yields statistically nonsensical values.

文档里甚至直接给了一行反例：

```
avg(http_request_duration_seconds{quantile="0.95"}) // BAD!
```

而直方图没有这个问题，因为桶计数是可加的：8 个副本的 le="0.25" 加在一起，仍然是「延迟不超过 250 毫秒的请求总数」。加完再插值，位置就对了。这就是为什么「p99 算错」的锅通常在写法上，而不在客户端库上。

## Python 的 Summary 根本不导出分位数

概念页对 Summary 的定义是「在滑动时间窗口上计算可配置分位数」，并列出导出序列 {quantile="<φ>"}。照着这段去写 Python，会撞墙。

实际导出的只有三条：req_seconds_count、req_seconds_sum、req_seconds_created。想传分位数参数：

```
Summary('req2', 'doc', quantiles=[0.5])
TypeError: MetricWrapperBase.__init__() got an unexpected keyword argument 'quantiles'
```

构造签名里压根没有这个参数（name, documentation, labelnames, namespace, subsystem, unit, registry）。Python 客户端官方文档写得很清楚：

> The Python client does not compute quantiles locally. If you need p50/p95/p99, use a Histogram instead.

于是出现一个很现实的落差：Go 和 Java 的 Summary 会算分位数，Python 的不会。同一套指标设计文档，跨语言落地时语义就变了。**如果你在 Python 里用了 Summary，你实际上只得到了 count 和 sum —— 也就是「平均延迟」和「请求数」，没有分位数。**平均值在长尾分布里是最没有信息量的那个数字。

## 标签基数：5,000 个组合长出 9 万条序列

第四个实验专治「顺手把 user_id 打成标签」。

一个 Histogram，两个标签 user_id（1000 个取值）和 path（5 个取值）：

```
1000 × 5 = 5,000 个标签组合
```

导出后的序列数是 **90,000 条**。

每个组合 18 条：15 个 _bucket（含 +Inf）+ _sum + _count + _created。标签组合数乘以 18，就是你的抓取端点要吐出的行数，也是 Prometheus 存储要按时间序列分别建索引的数量。

一个 user_id 标签就能让指标体积涨 1000 倍，而它对排障几乎没有帮助 —— 你要的是「哪一类用户慢」，不是「4,183 号用户慢」。基数爆炸不会报错，它只表现为内存、磁盘和查询延迟一起变差，排查时通常已经过去几周。

## 五个真实报错

下面每条报错都是本机跑出来的原文，不是转述。

**报错一：重复注册**

```
Counter('jobs_total', 'doc', registry=reg)
Counter('jobs_total', 'doc', registry=reg)
DuplicateTimeseries: Duplicated timeseries in CollectorRegistry: {'jobs_total', 'jobs', 'jobs_created'}
```

注意报错里列了三个名字 —— jobs_total、jobs、jobs_created。一个 Counter 会占用三个序列名，所以冲突检测看的是这三个的并集。

更隐蔽的一种：Counter('jobs') 和 Counter('jobs_total') 名字不同，但**导出后都是 jobs_total**，在同一个 registry 里同样冲突。客户端会自动补 _total 后缀，你手工再写一次，就得到了一个「看起来不同、实际同名」的指标。

**报错二：Counter 加负数**

```
c.inc(-1)
ValueError: Counters can only be incremented by non-negative amounts.
```

这条报错是好事，说明库在帮你拦。真正麻烦的是「用 Gauge 表达计数器」—— Gauge 接受负数、接受任意跳变，重启归零、回绕、并发覆盖全部静默通过。

**报错三、四：标签缺参和多参给同一个报错**

```
c.labels(method='GET')                          # 少一个 code
ValueError: Incorrect label names

c.labels(method='GET', code='200', extra='x')   # 多一个 extra
ValueError: Incorrect label names
```

两种情况报错文本完全一致，日志里看不出是漏了还是多了。排查时要把 labelnames 打出来对比，不能靠报错文本定位。

**报错五：Summary 传 quantiles**

```
TypeError: MetricWrapperBase.__init__() got an unexpected keyword argument 'quantiles'
```

这是上一节那个落差的运行时形态。它不会在启动时静默降级，而是直接崩 —— 反倒是幸运的。

## 一个不报错但会骗你的现象：重启归零

Counter 的语义是「只能增或重启归零」。进程重启后，同一个序列从 500 掉到 3：

```
重启前: http_requests_total 500.0
重启后: http_requests_total 3.0
直接相减: -497
```

原始值相减会得到负速率。Prometheus 的 rate() 和 increase() 会处理这种重置（把重置点前后的增量拆开累加），但**你自己写的脚本、自己算的差值不会**。凡是在 Prometheus 之外聚合 Counter 的地方，都要先问一句：这段代码知道重置这回事吗。

另外，导出里还有个 _created 序列，值是创建时间戳（本机实测 1.793312098127713e+09）。它的用途之一就是让服务端判断「这个序列是不是重启过」，从而正确处理重置。

还有一个容易忽略的行为：Gauge.set_function(fn) 注册的回调**每次抓取都会被调用一次**。实测 3 次 generate_latest() 后，回调计数正好是 3。如果这个函数里查了数据库，那么抓取频率就是你的数据库 QPS。

## 可以照抄的检查清单

1. **先画分布，再划桶。** 拿一周的真实延迟直方图（按对数刻度分箱），把边界放在分布的台阶上，而不是照抄默认值。

2. **给 SLO 留一个精确边界。** SLO 是「95% 请求 300 毫秒内」，就一定要有 le="0.3"。官方原文：没有这个边界，插值不发生，你拿不到结果，或者拿到一个不完整结果而且没有任何警告。

3. **看 p999 就先看 +Inf 桶的占比。** (count{le="+Inf"} - count{le="<最大有限边界>"}) / count{le="+Inf"}，这个比例就是「你的分位数已经被截断」的证据。本次实验是 0.51%，而 p999 已经失真。

4. **跨实例只用 sum by (le)，不用 avg。** 先在桶层面相加，再交给 histogram_quantile。

5. **标签只放低基数字段。** 方法、路由模板、状态码可以；用户 ID、请求 ID、原始 URL 不行。5000 个组合就是 9 万条序列。

6. **Python 里不要指望 Summary 给分位数。** 它只给 count 和 sum。

7. **不要在应用侧写死抓取频率敏感的 set_function。**

## 如果你正在用 vLLM 这类自带指标的服务

顺带一句：很多推理框架会把指标直接暴露成 Prometheus 格式，桶边界是框架作者定的，不是你定的。我在 [vLLM 0.31 KV Cache 那篇](https://yaohehe.github.io/2026-10-13-vllm-031-kv-cache-4.html) 里量过分块分配的开销，但首 token 延迟、单 token 耗时这些指标的桶布局，同样需要先看一眼再信任。框架给你的是「默认桶」，而默认桶的适用前提是「大多数请求在 100 毫秒内」—— 对推理服务来说这个前提通常不成立。

同样的思路也适用于日志侧：如果指标告诉你 p99 是 10 秒，而日志里找不到对应的慢请求，先怀疑指标，再怀疑日志。[Python logging 那篇](https://yaohehe.github.io/2026-10-23-python-logging-6.html) 讲的是日志本身会丢，[subprocess 那篇](https://yaohehe.github.io/2026-10-29-python-subprocess-0-7.html) 讲的是退出码 0 也可能什么都没有 —— 三条线放在一起看，会发现它们是同一个问题的三个切面：**观测工具报给你的数字，都是它自己算出来的，不是事实本身。**

## 一句话收尾

分位数不是一个数字，是一个带有误差条的估计。你可以在面板上看到一个 p99，但那个数字背后至少有四个前提：桶宽、桶内分布假设、+Inf 桶的溢出比例、以及聚合方式。前三个在客户端决定，第四个在你的 PromQL 里决定。四个都对了，那个数字才值得用来做容量决策。
