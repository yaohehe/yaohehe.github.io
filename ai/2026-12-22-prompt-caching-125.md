---
title: "Prompt Caching 价签怎么读：1.25 倍写入、断点落位与回本点"
lang: zh-Hans
slug: 2026-12-22-prompt-caching-125
published: 2026-12-22
html_url: https://yaohehe.github.io/2026-12-22-prompt-caching-125.html
kind: technical
tags: [prompt caching, API 计价, 缓存断点]
has_affiliate_links: true
---

大前缀缓存（prompt caching）已经被说成「省 90%」很久了。但「省 90%」只是读取那一档的乘数，不是你每次请求的实际账单：第一次写入要按 1.25 倍付费，1 小时缓存写入要按 2 倍付费，而且断点放错一层，你会一直付写入价、永远读不到缓存。

这篇只做一件事：把官方价目表上的乘数翻译成账单上的加法，再给出断点该放哪一层、多少 token 才够格、什么时候静默没缓存。所有价格是发稿时官方页面显示值，官方文档会调整，上线前请以官方页为准；回本点部分是我按官方乘数在本地算的算术，不是 API 实测。

**TL;DR**：Anthropic 的 5 分钟缓存写入 = 基础输入价 ×1.25，读取 = ×0.1（新模型部分档位是 ×0.025 或 ×0.05）；1 小时缓存写入 = ×2。官方明说「5 分钟缓存读一次就回本、1 小时要读两次」。断点最多 4 个，缓存前缀按 tools → system → messages 的偏序失效。DeepSeek 的 hit/miss 并不是常被转述的 0.1 倍，官方定价页给的是 1/50 与 1/30。

*断点落位与回本点决策 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 先看清价签：三个乘数不是三个折扣

Anthropic 官方把缓存计费拆成三个动作，各自相对「基础输入价」取乘数：

| 动作 | 乘数 | 官方页原文 |
|---|---|---|
| 5 分钟缓存写入 | ×1.25 | 5-minute cache write = 1.25x base input price |
| 1 小时缓存写入 | ×2 | 1-hour cache write = 2x base input price |
| 缓存读取（命中/刷新） | ×0.1（多数模型） | cache read = 0.1x base input price |

关键点在「相对基础输入价」，不是相对你上次付的钱。以发稿时 Claude Sonnet 5.5 的基础输入价 $2 / 百万 token 为例：5 分钟写入 $2.50、1 小时写入 $4、读取 $0.10（×0.1）。乘数还会和 Batch API 折扣、长上下文、数据驻留叠加——官方用了「stack」这个词，意思是相乘不是取最优。

还有两个例外值得单独记：官方定价页写「Claude Fable 5.2 / Mythos 5.2 / Fable 5.1 / Mythos 5.1 的命中与刷新按 0.025 倍基础输入价」，「Opus 5.5 与 Sonnet 5.5 按 0.05 倍」，其余模型统一 0.1 倍。所以「读取一律 0.1 倍」是错的，写方案时要按模型查表。

## 回本点：为什么官方说 5 分钟读一次就赚、1 小时要读两次

官方定价页有一句很克制的话：5 分钟缓存读一次就省钱，1 小时缓存读两次才省钱。我按 Sonnet 5.5 的 $2 基础价在本地算了一遍，把「一次写入 + 若干次读取」和「每次都按全价重算」对拍：

| 调用次数 | 5m 缓存（×1.25 写 + ×0.1 读） | 不缓存 | 差额 |
|---|---|---|---|
| 1 | $2.50 | $2.00 | 多花 $0.50 |
| 2 | $2.70 | $4.00 | 省 $1.30 |
| 3 | $2.90 | $6.00 | 省 $3.10 |

1 小时缓存的账不一样：写入 $4.00，第一次调用比不缓存多花 $2.00；第二次 $4.20 对 $4.00，仍亏 $0.20；第三次 $4.40 对 $6.00，才转为省 $1.60。这和官方那句话完全对上。

所以「1 小时缓存更省」只在间隔超过 5 分钟、且一个小时内至少再读两次时成立。如果 prefix 每几分钟就复用一次，用默认 5 分钟缓存更划算——官方还补了一句：5 分钟缓存每次被使用时免费刷新，不用额外付费。

## 断点放哪一层：tools → system → messages 的偏序

缓存覆盖的是「完整前缀」，顺序固定为 tools → system → messages，一直到标注了 cache_control 的那个 block 为止。官方给的失效表是这个偏序最实用的部分：

| 改动 | tools 缓存 | system 缓存 | messages 缓存 |
|---|---|---|---|
| 改 tool 定义 | 失效 | 失效 | 失效 |
| 开关 web search / citations | 不变 | 失效 | 失效 |
| 改 tool_choice | 不变 | 不变 | 失效 |
| 换图片 | 不变 | 不变 | 失效 |

「改 tool 定义会让整个缓存失效」是很多人踩的坑：把时间戳、随机数塞进 tool 描述，等于每次都重写整条前缀。正确姿势是把断点放在「跨请求逐字相同的最后一个 block」——官方举的反例是把 cache_control 放在带时间戳的 per-request block 上，结果每次都是全新写入、零命中。

这里还有一条容易忽略的工程细节：官方明确提醒 tool_use content block 的 JSON 键顺序要稳定，因为 Swift、Go 等语言在 JSON 序列化时会随机化键顺序，前缀 hash 一变，缓存就断了。同样的文本、不同的键顺序，在缓存眼里是两条完全不同的 prompt。

## 20 个 block 的回溯窗口与 4 个断点上限

命中不是「你标了断点就一定读得到」。官方机制是：请求到来时在你标的断点处算 prefix hash，没有匹配条目就逐 block 往前回溯，最多查 20 个位置（断点自己算第一个）。而且它找的是「之前真的写过的条目」，不是「看起来稳定的内容」。一长串连续 tool_use 算一个位置，一长串连续 tool_result 也算一个位置——这是为了让 agent 的多轮轨迹别把窗口瞬间吃光。

断点上限是 4 个。官方给的三个用途是：缓存不同变更频率的内容、更精确控制缓存范围、以及当对话增长把断点推到上次写入 20 个 block 之外时仍能命中。注意自动缓存（顶层加一个 cache_control）会占用 4 个 slot 中的一个；如果你已经写了 4 个显式断点再开自动缓存，API 直接返回 400。

## 最小可缓存 token：没命中最安静的一种失败

每家模型有最低可缓存长度，低于阈值即使标了 cache_control 也不缓存，而且不报错。发稿时官方表里的几档：

| 模型 | 最小可缓存 token |
|---|---|
| Opus 5.5 / Sonnet 5.5 / Haiku 5.5 | 512 |
| Opus 5 | 512 |
| Opus 4.8 | 1,024 |
| Opus 4.7 | 2,048 |
| Opus 4.6 / 4.5、Haiku 4.5 | 4,096 |

诊断方法官方写得很清楚：看响应的 usage，如果 cache_creation_input_tokens 和 cache_read_input_tokens 都是 0，说明这条 prompt 没被缓存，多半就是太短。总输入 token 的算法是三者相加：cache_read_input_tokens + cache_creation_input_tokens + input_tokens。别只看「请求成功、状态码 200」就以为缓存生效了。

## TTL 从请求开始算，不是从响应结束算

5 分钟生命周期从「写入或读取缓存条目的那个请求开始时」计时，不是响应结束时。官方举的例子很具体：一个流式响应如果跑了 4 分钟，后续要复用同一前缀的请求必须在这个响应完成后约 1 分钟内发起。长流式输出很容易把 5 分钟窗口吃掉大半。

还有一条并发规则：缓存条目只在首个响应开始之后才可用。想让并行请求都命中，得等第一个响应开始再发其余请求——同时发出去的那批只会各自写一份缓存。

## 跨厂商对照：DeepSeek 的 hit/miss 不是 0.1 倍

选题池里流传的说法是「DeepSeek context caching 0.1× 计价」。我打开官方定价页核对，这个数字对不上。发稿时官方给的是绝对价格，按 hit/miss 折算：

| 模型 / 时段 | 命中（每百万 token） | 未命中 | 比值 |
|---|---|---|---|
| flash · 平峰 | $0.003 | $0.15 | 1/50 |
| flash · 高峰 | $0.006 | $0.30 | 1/50 |
| v4-pro · 平峰 | $0.022 | $0.66 | 1/30 |
| v4-pro · 高峰 | $0.044 | $1.32 | 1/30 |

也就是说 DeepSeek 的缓存命中折扣比 Anthropic 的 0.1 倍更狠，而且是 1/50 与 1/30 两档，不是一个统一的 0.1。高峰时段价格是平峰的两倍，但命中与未命中的比值不变。官方还写明缓存默认开启、无需改代码，命中状态看 usage 里的 prompt_cache_hit_tokens 与 prompt_cache_miss_tokens；缓存是 best-effort，不保证 100% 命中，闲置后通常几小时到几天内清除。

两家共同点是「前缀必须逐字相同」；不同点是 DeepSeek 按磁盘缓存、以「缓存前缀单元」整体匹配，公共前缀要等系统检测并持久化后，后续请求才命中——官方的长文问答例子里，前两次请求不命中，第三次才命中同一段 system + 文档。

## Troubleshooting：五个真实报错与静默失败

下面这些来自官方文档明列的错误条件与行为，不是我调用 API 触发的；边界以官方页为准。

1. **400：4 个显式断点 + 自动缓存**。官方原文「If 4 explicit block-level breakpoints already exist, the API returns a 400 error (no slots left for automatic caching)」。处置：显式断点最多留 3 个，或关掉顶层自动缓存。

2. **400：自动缓存与末块 TTL 冲突**。最后一个 block 已有显式 cache_control 且 TTL 不同，API 返回 400；同 TTL 则是 no-op。处置：统一 TTL，别在同一位置叠两层定义。

3. **400：Bedrock 上用顶层 cache_control**。官方写明自动缓存「available on every platform except [Amazon](https://www.amazon.com/?tag=techpassive-20) Bedrock」，在 bedrock-runtime 上顶层 cache_control 返回 400。处置：改用显式断点。

4. **invalid_request_error：max_tokens: 0 预热叠加不支持项**。官方给的预热写法是 max_tokens: 0，但若同时设了 stream: true、扩展思考、结构化输出，或指定 tool_choice，会被拒绝；Message Batches 里也不允许。处置：预热请求单独发，去掉上述字段。

5. **静默失败：两个 usage 字段都为 0**。低于最小 token、断点落在变化 block、键顺序抖动，都会「请求成功但零命中」。处置：把 cache_creation_input_tokens 与 cache_read_input_tokens 打进监控，命中率为 0 时先查这三项，而不是先怀疑价格。

## 什么时候该开缓存：一张决策清单

- prefix 跨请求逐字相同且超过模型最小 token → 值得标断点。
- prefix 里混了时间戳、随机 ID、每次变化的 tool 描述 → 先把变量挪到断点之后。
- 复用间隔稳定小于 5 分钟 → 用默认 5 分钟缓存，别为「更长」多付一倍写入。
- 间隔 5 到 60 分钟、且一个小时内至少再读两次 → 才考虑 1 小时缓存。
- 多轮 agent 轨迹、工具定义频繁变 → 先固定 tools，再谈缓存命中。
- 并发请求 → 等首个响应开始再发，否则各自写一份。
- Swift / Go 服务 → 检查 tool_use 的 JSON 键顺序是否被随机化。

## 常见问题

**Q：缓存命中会不会影响模型输出？**

A：官方文档明确写「Prompt caching has no effect on output token generation」。缓存只影响前缀的处理方式与延迟；输出仍由推理生成，temperature 等参数照常起作用。

**Q：不同租户会不会共用缓存？**

A：不会。官方写明不同组织永不共享缓存，即使 prompt 完全相同；在部分平台上缓存还按 workspace 隔离。命中还要求前缀 100% 相同，包括文本与图片。

**Q：断点标了 4 个是不是最省？**

A：不一定。4 个是上限不是目标。官方给的用途是缓存不同变更频率的层级，以及防止对话增长把断点推出 20-block 窗口；层级少的应用标 1 个就够。

## 结语

prompt caching 的难点不在「开不开」，而在「你标的断点实际写没写、读没读、按哪个乘数计费」。把乘数换算成账单、把 usage 两个字段接进监控，比记住「省 90%」有用得多。

同为「缓存」但落在完全不同的层：[vLLM 的 PagedAttention 与 KV cache](https://yaohehe.github.io/2026-10-13-vllm-031-kv-cache-4.html) 讲的是引擎怎么在显存里分页；[HTTP Cache-Control 与 ETag](https://yaohehe.github.io/2026-11-17-http-cache-control-etag.html) 讲响应头寿命；[Python lru_cache 的缓存键](https://yaohehe.github.io/2026-12-19-python-lru_cache.html) 讲进程内记忆；[推测解码的接受率与成本比](https://yaohehe.github.io/2026-12-21-speculative-decoding.html) 和本篇同属推理经济线。四篇换层不重答。
