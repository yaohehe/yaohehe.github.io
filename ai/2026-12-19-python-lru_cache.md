---
title: "Python lru_cache 缓存键：六个你没料到的命中"
lang: zh-Hans
slug: 2026-12-19-python-lru_cache
published: 2026-12-19
html_url: https://yaohehe.github.io/2026-12-19-python-lru_cache.html
kind: technical
tags: [python, lru_cache, 缓存]
has_affiliate_links: false
---

我实际测试了 CPython 3.13.14 里的 functools.lru_cache，把官方 lru_cache 文档和本机 Lib/functools.py 的 _make_key 源码逐条对拍。原本我只是想确认「同一个参数调用两次会不会走缓存」这种基础问题，结果第一组用例就翻车：1 和 True 在 typed=False 下居然是不同的缓存键，而 True 和 1.0 又是同一个键。这不是我记错了，是缓存键的生成规则比文档里那句「通常视为等价调用」复杂得多。

这篇把我在本机实测到的六处「你以为会命中、其实没有」和「你以为分开、其实撞键」的边界一次讲清。所有数字都能在官方源码里逐行核对，你也可以照着命令自己复现。本文是纯技术实测，不含任何推广或联盟链接。

*一个参数从调用到命中缓存经过的判断 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 造键的第一步：fasttypes 只有 int 和 str

先看本机源码里 _make_key 的默认参数，这是理解后面所有现象的根：

```
def _make_key(args, kwds, typed,
              kwd_mark = (object(),),
              fasttypes = {int, str},
              tuple=tuple, type=type, len=len):
```

注意 fasttypes = {int, str}——**只有两个类型**，不是布尔、不是浮点、也不是官方文档某些版本里提到的 frozenset 或 NoneType。源码紧接着的逻辑是：

```
elif len(key) == 1 and type(key[0]) in fasttypes:
    return key[0]
return _HashedSeq(key)
```

翻译过来：**只有一个参数、并且这个参数的类型是 int 或 str 时，直接用它本身当键；其他所有情况都把参数包进一个 _HashedSeq 序列当键。** 这就是第一处反直觉的根源。

我实测了 1、True、1.0 三个值，它们在 Python 里 == 全部成立、hash() 也全部相同（都是 1），直觉上应该是同一个键。但结果分成两条：

| 调用顺序 | 底层函数实际执行 | 最终 hits / misses |
|---|---|---|
| 1 → True → 1.0 | [1, True]（2 次） | hits=1, misses=2 |
| True → 1 → 1.0 | [True, 1]（2 次） | hits=1, misses=2 |
| 1.0 → True → 1 | [1.0, 1]（2 次） | hits=1, misses=2 |

规律很清晰：1 是 int，走裸键，单占一条；True 是 bool、1.0 是 float，都不在 fasttypes 里，各自包成 _HashedSeq((True,)) 和 _HashedSeq((1.0,))，而这两个序列因为元素相等，撞成同一条。所以无论调用顺序怎么换，底层都只执行两次——True 和 1.0 共享，而 1 永远单独。

官方文档其实埋了一句提示：「Some types such as str and int may be cached separately even when typed is false.」我实测确认了这句话的分量：int 就是那个被单独缓存的类型，typed=False 也挡不住它和 bool、float 分开。

## 坑 1：typed=True 也没有把三者全分开

既然 typed=False 让 1 和 True 分开，那 typed=True 是不是就把它俩合起来？我实测发现方向完全不同。开启 typed=True 后，源码会在键里追加每个参数的类型：

```
if typed:
    key += tuple(type(v) for v in args)
    if kwds:
        key += tuple(type(v) for v in kwds.values())
```

结果 1、True、1.0 三次调用全部 miss，底层执行三次，cache_info() 显示 hits=0, misses=3, currsize=3。也就是说 typed=True 把三个值**精确分成三条**，而不是合起来。它解决的是「不同类型别撞键」，和 typed=False 下那个 fasttypes 优化是两个独立机制，别混为一谈。

## 坑 2：kwargs 换个顺序，就是两条缓存

源码注释里有一段罕见的自白，直接点名了这个坑：

> Formerly, we sorted() the kwds before looping. The new way is *much* faster; however, it means that f(x=1, y=2) will now be treated as a distinct call from f(y=2, x=1) which will be cached separately.

我实测 g(a=1, b=2) 和 g(b=2, a=1)：两次调用底层各执行一次，cache_info() 是 hits=0, misses=2, currsize=2。再补一个 g(1, 2)，变成三条——**位置参数调用和关键字参数调用也不共享缓存**。

这意味着同一段业务逻辑，如果调用方有的写 f(a=1,b=2)、有的写 f(b=2,a=1)，你以为的「缓存命中率」会被悄悄腰斩。参数一多，顺序组合是阶乘级增长的，缓存膨胀得比想象中快。

## 坑 3：不可哈希参数直接抛 TypeError，且不进缓存

官方原文写得很直白：「Since a dictionary is used to cache results, the positional and keyword arguments to the function must be hashable.」我用 list、dict、set 三种参数实测，全部抛错：

```
TypeError: unhashable type: 'list'
TypeError: unhashable type: 'dict'
TypeError: unhashable type: 'set'
```

三连报错之后看 cache_info()，是 hits=0, misses=0, currsize=0——失败的调用连 misses 都没算进去，因为造键阶段就断了，根本没走到缓存查找。如果你给一个本该收 list 的函数套 lru_cache，它会在第一次调用就崩，而不是「只是不缓存」。

## 坑 4：抛异常的结果不进缓存

这是很多人踩的坑：以为「调用过了就有缓存」。我写一个函数，传 0 就抛 ValueError("boom")，连调三次：

```
call#1 -> ValueError: boom
call#2 -> ValueError: boom
call#3 -> ValueError: boom
info: CacheInfo(hits=0, misses=3, maxsize=None, currsize=0)
```

底层执行了三次，misses=3 但 currsize=0——**异常结果没有被缓存**，只有正常返回的值才写进去。原因在缓存内部：它先把「未命中」计数加一，再调用原函数，只有函数正常返回才把结果放进 dict；异常会让这次调用中途退出，写缓存那一步根本没执行。对昂贵且经常失败的函数（比如网络请求），这意味着失败每次都要重新付代价。

## 坑 5：cache_clear 把命中统计一起清零

这个坑最隐蔽。cache_clear() 名字听着像「只清缓存值」，我实测发现它连 hits / misses 也归零：

```
before clear: CacheInfo(hits=2, misses=2, maxsize=None, currsize=2)
after  clear: CacheInfo(hits=0, misses=0, maxsize=None, currsize=0)
```

如果你用定时任务周期性清理缓存，又靠 cache_info() 算命中率做监控，每次清理后统计都从零开始，告警阈值会完全失真。正确的做法是在清理前自行采集并累加统计，别指望装饰器替你保留历史。

顺带一提，cache_info() 返回的 hits / misses / maxsize / currsize 里，currsize 是当前缓存条目数，而 maxsize 是上限；maxsize=None 时它显示 None，表示无界。我实测 maxsize=0 时连续四次调同一参数，底层执行四次、misses=4、currsize=0，等于把缓存关掉了——这是个容易被忽略的「配错即退化」开关。

## 坑 6：Decimal 与 Fraction 标量会撞键，官方说法对不上

官方文档举了一个反例，说标量 Decimal(42) 和 Fraction(42) 会被当成两个不同调用，而元组里的同名值会被当成等价。我实测的结果和这个说法**方向相反**。

先看前提：Decimal(42) == Fraction(42) 为真，hash() 都是 42。实测标量调用：

```
scalar(Decimal(42)) -> Decimal  hits=0 misses=1
scalar(Fraction(42)) -> Decimal  hits=1 misses=1   # 命中了上一条
底层只调用 1 次
```

把 Fraction 换成先调用，结果对称——第二次的 Decimal(42) 命中了 Fraction 的缓存。也就是说**标量撞键了**。只有 typed=True 才把它们分开（hits=0, misses=2）。容器内 ('answer', Decimal(42)) 和 ('answer', Fraction(42)) 同样撞键，这一点倒是和官方一致。

我的解读：文档那句「标量分开」描述的是概念模型，而 3.13.14 的实际实现里，单参数且类型不在 fasttypes 时统一走 _HashedSeq，键的相等性由元素的 == 决定，于是 Decimal(42) 和 Fraction(42) 因为值相等而撞键。这再次印证前面那句——凡涉及「相等」，都要回到 hash 加 == 的双重判定上，别只凭类型直觉。

## 缓存持有引用：实例被钉住不释放

源码注释还有一句：「The cache keeps references to the arguments and return values until they age out of the cache or until the cache is cleared.」我用 weakref 实测了这句话的分量：把一个对象实例传给被缓存的方法，删掉外部引用、强制 GC 后，弱引用仍然指向活对象——**缓存把实例钉住了**。直到我调用 cache_clear() 再 GC，弱引用才变成 None。

把 @lru_cache 挂在类方法上时，源码说「the self instance argument is included in the cache」，而且 cache_info() 是**类级共享**的：所有实例共用一张缓存表。我实测两个不同实例 s1.cached(1) 和 s2.cached(1) 生成两条条目，因为 self 不同。这就带来两个后果：一是实例长期不释放（内存泄漏风险），二是实例必须是可哈希的，否则方法调用直接抛 TypeError。如果确实要在方法上用，记得在类里提供 cache_clear 的出口，或者干脆用 functools.cached_property。

## 线程安全 ≠ 只执行一次

官方原文特意区分了这两件事：「The cache is threadsafe ... It is possible for the wrapped function to be called more than once if another thread makes an additional call before the initial call has been completed and cached.」我用 threading.Barrier 强制两个线程同时进入同一个未缓存的调用：

```
两线程同时 slow(9): [18, 18]  底层调用次数: 2
info: CacheInfo(hits=0, misses=2, maxsize=None, currsize=1)
```

两个线程都拿到了正确结果 18，但底层函数执行了两次。缓存的内在一致性没问题（数据结构不会算错），但「同一个参数只算一次」并不成立。对有副作用的函数（写文件、发请求），这个重复执行是真实存在的，不能靠 lru_cache 去重。

## Troubleshooting：两个真实报错

排查这类问题时，我遇到两个反复出现的报错，记录成因和处理方式。

**报错一：TypeError: unhashable type: 'list'**

成因：给函数传了 list / dict / set 这类可变参数，而缓存底层是 dict，造键阶段就失败。解决方案是把可变参数转成可哈希的等价物，比如 tuple(my_list)、frozenset(my_set)，或者用参数的某个标量标识（如 id、路径字符串）代替整个对象。

**报错二：ValueError: boom 反复出现，misses 一直涨、currsize 恒为 0**

成因：被缓存的函数抛异常，异常结果不写入缓存（见坑 4）。这不是缓存失效，而是设计如此。如果你希望失败也缓存一小段时间（避免击穿），需要在函数内部把异常转成返回值（例如返回一个哨兵对象），由调用方判断，而不是让异常穿透装饰器。

## 上线前六条自查

把上面的实测收敛成几条能直接用的判断：

- **参数类型混杂**：调用方可能传 int / bool / float 混合值，且你依赖它们共享缓存 → 显式统一类型，或开 typed=True 接受三条分开。
- **关键字调用多**：同一函数既有 f(a=1,b=2) 又有 f(b=2,a=1) → 统一调用写法，否则缓存条目按阶乘膨胀。
- **参数可变**：函数签名里有 list / dict → 先转 tuple / frozenset，否则直接崩。
- **函数会抛异常**：失败代价高 → 在函数内把异常转成哨兵返回值，否则失败每次重算。
- **靠命中率做监控**：有周期性 cache_clear() → 清理前自行采集统计，别读清零后的 cache_info()。
- **挂在方法上**：注意 self 进键、实例常驻、类级共享，并提供 cache_clear 出口。

## FAQ

**Q：typed=False 时 1 和 True 到底是不是同一个键？**

A：不是。我实测 1（int，走裸键）和 True（bool，走 _HashedSeq）分成两条，只有 True 和 1.0 因为都走序列键且值相等才撞成一条。根因是本机的 fasttypes = {int, str} 只有两个类型。

**Q：cache_clear() 之后命中率怎么归零了？**

A：它连 hits 和 misses 一起清零，不只是清缓存值。要保留历史命中率，只能在清理前自己采集累加。

**Q：为什么我明明缓存了，函数却执行了两次？**

A：两种可能。一是 typed=False 下不同参数形态生成了不同的键（如 1 与 True）；二是多线程同时调用未命中，缓存保证数据一致但不保证只执行一次，官方原文明确写了这一点。

**Q：抛异常的结果会被缓存吗？**

A：不会。只有正常返回才写进 dict，异常让调用中途退出，currsize 不增加。想缓存失败结果，得把异常转成返回值。

想继续看「不报错的分歧」这个系列的其他切面，可以对照我实测过的 [HTTP 缓存：Cache-Control 与 ETag 的八处静默分歧](https://yaohehe.github.io/2026-11-17-http-cache-control-etag.html)（响应头寿命层），以及 [isinstance 通过但调用失败：Protocol 的运行时陷阱](https://yaohehe.github.io/2026-11-29-python-protocol-isinstance.html)（就是那篇提到 lru_cache 加 isinstance 做泛型分发会翻车）；对象进出缓存时的引用与字节往返，另一篇 [pickle 往返的七处静默改写](https://yaohehe.github.io/2026-12-02-python-pickle.html) 也用了同样的 weakref 与对拍手法。
