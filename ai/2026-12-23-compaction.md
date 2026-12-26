---
title: "长任务上下文压缩踩坑：compaction 签名块与六个真实报错"
lang: zh-Hans
slug: 2026-12-23-compaction
published: 2026-12-23
html_url: https://yaohehe.github.io/2026-12-23-compaction.html
kind: technical
tags: [Claude API, 上下文工程, 踩坑复盘]
has_affiliate_links: false
---

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 太长不看版（TL;DR）

**长任务失忆，先查合同，别先怪模型。** Anthropic 在 2025-09-29 的《Effective context engineering for AI agents》里把 context engineering 定义为「在推理过程中持续策划并维护最优 token 集合」，并指出上下文窗口不是硬盘：随着 token 增多，模型准确召回信息的能力会下降，即 context rot；transformer 的 n² 成对关系也让注意力预算被摊薄。

真正让人踩坑的不是「要不要压缩」，而是**压缩产出的 compaction 块是一份带签名的合同**：content 与 signature 必须原样回传、必须排在 messages 首位、每轮只能有一个，还要继续带上当初的 beta 头。改一个字段、多塞一个 citations: null、后续请求漏带一个头，都会直接 400；更麻烦的是官方文档明写的两种「不报错但会出错」的替换方式。

本文按踩坑复盘写：先给两套接口与三组默认值的对照表，再逐条拆六个有官方出处的真实报错（现象 → 原因 → 可复制改法），最后给出我在本机 CPython 3.13.12 跑通的 8 组压缩块校验脚本。全部结论来自 Anthropic 官方文档与 API 报错表，以及本机零凭据校验脚本；**我没有 API 凭据，不编造线上响应**，凡属官方口径的地方都写明来源。

*长任务上下文压缩的真实排错链 · 依据本文步骤自绘示意图*

## 先纠正一个前提：窗口大不等于记得住

官方工程文章的原话是：needle-in-a-haystack 类基准揭示了 **context rot**——「as the number of tokens in the context window increases, the model's ability to accurately recall information from that context decreases」。文章进一步解释，LLM 基于 transformer，n 个 token 产生 n² 个成对关系，上下文变长时捕捉这些关系的能力被摊薄；加上训练分布里短序列更常见，模型对跨全窗口依赖的经验更少。文章把它定性为「a performance gradient rather than a hard cliff」：不是到了某个长度突然失忆，而是精度逐步下滑。

所以「窗口够大就全塞进去」和「挤到爆了再压缩」都是错的两头。官方给出的判据是：找**能最大化目标达成概率的最小高信号 token 集合**（「the smallest possible set of high-signal tokens」）。

文章还给了 Claude Code 的压缩实例：把消息历史交给模型总结压缩，保留「architectural decisions, unresolved bugs, and implementation details while discarding redundant tool outputs or messages」，然后以压缩上下文加上「the five most recently accessed files」继续。这里有两个常被忽略的边界：一是压缩的难点在于**选留什么**，官方建议先在复杂 agent trace 上把召回率拉满、再逐轮提精度，「overly aggressive compaction can result in the loss of subtle but critical context whose importance only becomes apparent later」；二是图片、文档、container_upload 块与抓取的 URL 在被摘要的消息里**会随块替换一起消失**，后续还要用就得重新提供。

## 两套 compaction 接口：beta 头、edit 名与阈值对照

2026 年的 Claude Platform 文档里，服务端压缩已经分成两套并存且**不能混用**的接口，这是本轮最容易踩的第一坑。我按官方文档把三者列成一张表：

| 维度 | 按需压缩（on-demand） | 阈值压缩（at a token threshold） | 上下文编辑（context editing） |
|---|---|---|---|
| Beta 头 | compact-2026-09-04 | compact-2026-01-12 | context-management-2025-06-27 |
| 触发方式 | 应用自己发一次带 compaction 的请求 | API 在普通请求里达到阈值自动执行 | API 在 prompt 超阈值时按规则清除 |
| 配置位置 | 顶层 "compaction": {"type": "summarize"} | context_management.edits 内的 compact_20260112 | context_management.edits 内的 clear_tool_uses_20250919 / clear_thinking_20251015 |
| 默认阈值 | 由应用自定 | {"type": "input_tokens", "value": 150000}，value 至少 50,000 | trigger 默认 100,000 input tokens |
| 自定义摘要 | instructions，非空白字符串最多 16,384 字符，整体替换默认提示词 | instructions，默认 null，提供后整体替换 | 无（只清除，不总结） |
| 暂停控制 | 请求本身就是一次摘要调用 | pause_after_compaction 默认 false | 不适用 |

官方《Compaction overview》给的选型建议很直接：「For most use cases, server-side compaction is the primary strategy for managing context in long-running conversations」，而上下文编辑「useful for specific scenarios where you need more fine-grained control over what content is cleared」。按需压缩优先于阈值压缩，理由包括按需压缩能保留最近几轮原文与其中 thinking、支持后台执行，也不必在普通请求里卡一次摘要。

🔴 **不能混用的三条硬约束**（均出自官方文档）：

1. compaction 与 context_management **不能出现在同一个请求里**；tool runner 构建压缩请求时会自动略去 context_management。

2. 阈值压缩（compact_20260112）**不能跑在带已签名 compaction block 的请求上**。

3. 按需压缩不支持 message threads；token counting 端点会忽略 compaction 参数，但若消息里含 status: "running" 的异步工具结果，照样 400。

下面是按需压缩的最小可复制 curl（版本头 2026-10-21 取自官方 API Reference 的示例），注意它带的是 compact-2026-09-04，不是 compact-2026-01-12：

```
curl https://api.anthropic.com/v1/messages \
  -H 'Content-Type: application/json' \
  -H 'anthropic-version: 2026-10-21' \
  -H "Authorization: Bearer $ANTHROPIC_API_KEY" \
  -H 'anthropic-beta: compact-2026-09-04' \
  -d '{
    "model": "claude-opus-5-6",
    "max_tokens": 16000,
    "messages": [
      {"role": "user", "content": "I am building a recipe app. Help me name the main entities."},
      {"role": "assistant", "content": "Start with Recipe, Ingredient, and Step."},
      {"role": "user", "content": "Good. Now suggest field names for Recipe."}
    ],
    "compaction": {"type": "summarize"}
  }'
```

阈值压缩的官方最小 Python 写法则是另一个头、另一个 edit 名：

```
import anthropic

client = anthropic.Anthropic()
messages = [{"role": "user", "content": "Help me build a website"}]

response = client.beta.messages.create(
    betas=["compact-2026-01-12"],
    model="claude-opus-5-6",
    max_tokens=16000,
    messages=messages,
    context_management={"edits": [{"type": "compact_20260112"}]},
)
messages.append({"role": "assistant", "content": response.content})
```

## 上下文编辑的三个默认值：没写配置也在动手

比「忘开压缩」更隐蔽的是**没写配置但默认值已经动手**。上下文编辑文档把 clear_tool_uses_20250919 的默认值写得清清楚楚：

| 配置 | 默认值 | 含义 |
|---|---|---|
| trigger | 100,000 input tokens | 也可用 tool_uses 指定触发 |
| keep | 3 tool uses | 清除后保留最近 3 组工具调用/结果对 |
| clear_at_least | None | 每次至少清多少 token；不设则可能被小额清除就打断缓存 |
| exclude_tools | None | 永不被清的工具名列表 |
| clear_tool_inputs | false | 默认只清结果，不清工具调用参数 |

clear_thinking_20251015 的 keep 默认是 {"type": "thinking_turns", "value": 1}。官方文档特别提醒：**请求里写了这个策略但没写 keep，在所有模型上都会得到 value 1**，包括那些「默认保留全部 thinking」的模型；而请求里根本不带这个策略时，才走按模型分档的默认表（如 Opus 4.5 及以后保留全部，Opus 4.1 及以前只保留当前轮）。N 计数包含当前 assistant 轮，且只含 tool_result 的 user 消息不开启新轮——如果请求最后一条消息正好开启新轮，value 1 会清掉此前每一轮的 thinking。

这里还藏着一个与本站 [Prompt Caching 价签与断点落位](https://yaohehe.github.io/2026-12-22-prompt-caching-125.html) 直接相关的成本陷阱：官方文档原话是「Tool result clearing: Invalidates cached prompt prefixes when content is cleared」，并建议用 clear_at_least 保证每次清得够多，否则「清掉一点、缓存全废、再付一次 cache write」并不划算。相反，thinking 块被**保留**时缓存命中保持有效，被**清除**时就在清除点失效。服务端上下文管理不会让 preserved thinking 失效，而客户端改早期轮次会让后续所有 assistant 轮的 thinking 失效。

异步工具也有硬规则：status: "running" 的调用永不被清，它的结果即使调用结束后也不清，且不计入 keep 或 tool_uses 触发统计，token 仍留在 prompt 里。

```
from anthropic import Anthropic

client = Anthropic()
response = client.beta.messages.create(
    model="claude-opus-5-6",
    max_tokens=16000,
    messages=[{"role": "user", "content": "Search for recent developments in AI"}],
    tools=[{"type": "web_search_20250305", "name": "web_search"}],
    betas=["context-management-2025-06-27"],
    context_management={
        "edits": [
            {
                "type": "clear_tool_uses_20250919",
                "trigger": {"type": "input_tokens", "value": 100000},
                "keep": 3,
                "clear_at_least": 10000,
                "clear_tool_inputs": False,
            }
        ]
    },
)
```

## Troubleshooting：六个真实报错与可复制改法

以下六个报错**全部是官方文档与 API Reference 明确记载的错误码或原文消息**，不是为凑数编的「典型报错」。我在本机只做零凭据的块结构校验（见后文），不冒充线上 API 调用。

### 报错 1：400 `compaction_block_misplaced`

- **现象**：发回 compaction 块时返回 400，错误码 compaction_block_misplaced；API 参考的定义是「The compaction block is not the first block of the conversation, or is in a system message」。按需压缩指南补了一句更具体的：被摘要的消息若还留在块前面，就会报这个错。
- **原因**：把块放在 messages 中间，或保留了一段摘要前历史。
- **改法**：把块放到 messages[0]，可以是独占一条 assistant 消息，也可以是第一条 user 或 assistant 消息的首个 content block，然后删掉恰好被摘要的那些消息。

```
history = [{"role": "assistant", "content": summary.content}]
```

### 报错 2：400 `compaction_signature_invalid` 与 `compaction_content_mismatch`

- **现象**：后续请求 400，错误码分别是「The compaction block's signature does not verify」与「The compaction block's content differs from the text its signature recorded」。
- **原因**：把块取出来「整理」过——改了摘要措辞、截短了文本、重新构造了签名，或把 signature 弄丢。官方要求原文是「Keep the compaction block exactly as the API returned it, including its signature」。
- **改法**：把响应里的 summary.content 整块原样存进历史，不要逐字段重建；流模式下块整块到达，一个 content_block_start 就带完整块，没有 content_block_delta，不要拼 delta。

### 报错 3：400 `messages.0.content.0.compaction.citations: Extra inputs are not permitted`

- **现象**：Python SDK 里自己序列化块回传，400 报 Extra inputs are not permitted，点名 citations 或 text。
- **原因**：阈值压缩与按需压缩两份文档都点名了同一个坑：对响应块直接调用 model_dump() 会补出 citations: null 和 text: null，而 API 只允许返回时的原字段。
- **改法**：用 client.beta.messages 而非 client.messages；若必须自己序列化，用 to_dict() 或 model_dump(exclude_none=True)。

```
# 不要直接 block.model_dump()：会补出 citations: null / text: null
payload = block.to_dict()
payload = block.model_dump(exclude_none=True)
```

### 报错 4：400 `compaction_block_ambiguous`（以及「多于一个 block」）

- **现象**：API 参考定义为「messages holds more than one compaction block with content. Send only the block the conversation returned last」。按需压缩指南另有一条无错误码的 400：请求携带超过一个 compaction 块。
- **原因**：多轮压缩后保留了旧块，或两次压缩结果都拼进了历史。
- **改法**：每次压缩后只保留最新那一个块。官方文档对「再次压缩」给的做法是：对已经以块开头的对话再发一次 compaction，新块会总结旧摘要及其后内容，此后只发新块。

### 报错 5：400「compaction is not one of the expected content block types」

- **现象**：压缩请求成功，但**后续**携带该块的请求报 400 校验错误，而且消息里**根本没提 beta 头**。
- **原因**：只在触发压缩那次带了 anthropic-beta: compact-2026-09-04，后续请求漏带。官方原文：「Every later request that carries the signed block needs the header too.」这类「报错文本不指向真因」的情况最耗时。
- **改法**：把 beta 头放进公共请求构造层，凡历史中含 compaction 块的请求都带上它。

### 报错 6：HTTP 200 却没有摘要 —— 检查 `stop_reason`

- **现象**：压缩请求返回 200，但 content 为空，没有 compaction 块。官方明确写：「A summary is produced only when the summarization call ends normally with text and no tool call. Otherwise, the response is still a 200 with empty content, so check stop_reason before you look for the block.」
- **原因与改法**（逐字对齐官方表格）：

| stop_reason | 原因 | 改法 |
|---|---|---|
| "max_tokens" | 摘要被截断 | 加大 max_tokens 重发；claude-opus-5-6 至少 16,000，xhigh/max effort 至少 64,000 且流式 |
| "model_context_window_exceeded" | 放不下摘要提示词 | 缩短 instructions 或减少消息 |
| "tool_use" | 模型内部调用了工具而非写摘要 | 在 instructions 里明写不调用工具、只输出文本 |
| "refusal" | 请求被拒 | 不带摘要继续，稍后再压；stop_details 给策略类别 |
| "end_turn" | 调用未返回文本 | 不带摘要继续 |

相邻的两个 400 也常一起出现：compaction_incomplete_turn（压缩请求停在未结束的 assistant 轮，例如最后一轮是工具调用却没补 tool_result）与 compaction_nothing_to_summarize（messages 里没有 user 或 assistant 内容）。另外，压缩请求里不能带 stop_sequences、output_config.format、tool_choice 为 any/tool、以及 output_config.task_budget.remaining；带 status: "running" 的异步工具结果同样 400。瞬时故障则是 529 overloaded_error / error.details.error_code: compaction_unavailable，官方处置是重试。

## 还有两个不报错但会出错的替换姿势

这是官方文档里我认为最值得单独拎出来的一句：「Two mistakes in the swap can pass without an error」：

1. **后续请求把块漏掉了**：Claude 得不到摘要，会话照常 200，但上下文其实没压缩。

2. **被摘要的消息还留在块后面**：API 会把它们再发给 Claude 一次，等于白压。

官方还补了一句：在 preserved thinking 的模型上，这两种错误都会让 thinking 失效。更棘手的是，第二种错误**无法仅凭消息数组的形状证明**——块后面的消息既可能是「残留的旧历史」，也可能是「压缩后新产生的正常轮次」。我在本机校验脚本里只能用一个保守近似：检测后续消息里是否原样重复摘要文本；真正的根治办法是在应用层显式记录「摘要边界」的消息 ID 或序号，替换时按边界删除，而不是靠猜。

## 本机可复制的压缩块校验脚本（8 组用例实测）

我在本机 CPython 3.13.12 上写了一个零凭据的块结构校验器，把上面六类 400 中的五类结构错误与两类静默错误做成可运行的断言。脚本按官方错误码命名，不调用任何 API：

```
SIG = "SIGNED-BLOCK-FROM-API"

def check(messages, expected_sig=SIG, beta=True):
    out = []
    hits = [(i, c) for i, m in enumerate(messages)
            for c in (m.get("content") if isinstance(m.get("content"), list) else [])
            if isinstance(c, dict) and c.get("type") == "compaction"]
    if not beta:
        out.append("400: compaction is not one of the expected content block types")
    if len(hits) > 1:
        out.append("400 compaction_block_ambiguous")
    elif len(hits) == 1:
        pos, cb = hits[0]
        if pos != 0:
            out.append("400 compaction_block_misplaced")
        if cb.get("signature") != expected_sig:
            out.append("400 compaction_signature_invalid")
        if extra := set(cb) - {"type", "content", "signature"}:
            out.append("400 Extra inputs are not permitted: " + ",".join(sorted(extra)))
        for m in messages[1:]:
            if isinstance(m.get("content"), str) and cb.get("content", "") in m["content"]:
                out.append("silent: summary text duplicated in a later message")
    else:
        out.append("silent: block omitted, Claude gets no summary")
    return out or ["OK"]
```

把八组构造样本喂进去，我实际跑出的结果是：

| 样本 | 输出 |
|---|---|
| 1-clean | OK |
| 2-two-blocks | 400 compaction_block_ambiguous |
| 3-not-first | 400 compaction_block_misplaced |
| 4-tampered-sig | 400 compaction_signature_invalid |
| 5-model-dump | 400 Extra inputs are not permitted: citations,text |
| 6-no-beta | 400: compaction is not one of the expected content block types |
| 7-block-omitted | silent: block omitted, Claude gets no summary |
| 8-left-behind | silent: summary text duplicated in a later message |

这段脚本真正的价值不在「替代 API 校验」，而在**把官方错误表变成发请求前的本地门禁**：签名块是状态机，不是字符串。顺带一提，我第一版探针自身还踩了一个 Python 作用域坑——生成器表达式里用 c 作推导变量名，与外层 c 冲突导致 NameError: cannot access free variable 'c'，改成 cb 后八组用例才全部跑通。这类自写校验器的假阳性，与本站 [strict 模式关键字边界](https://yaohehe.github.io/2026-12-22-strict-sdk.html) 里记录的自检判据失真属于同一类问题。

## 结构化笔记与子代理：比压缩更省的两招

官方工程文章把压缩称为「the first lever in context engineering」，但紧接着给了两个更省 token 的长期策略：

- **结构化笔记（structured note-taking / agentic memory）**：让 agent 把进度写到上下文之外的持久文件，如 NOTES.md 或待办清单，之后需要时再读回。文章举了 Claude 玩 Pokémon 的例子：跨数千步维护精确计数（「for the last 1,234 steps I've been training my Pokémon in Route 1, Pikachu has gained 8 levels toward the target of 10」），在上下文重置后靠读自己的笔记继续数小时的操作序列。它适合有清晰里程碑的迭代开发。
- **子代理委托（sub-agent delegation）**：主代理只拿高层计划，子代理在干净窗口里各自消耗数万 token 深挖，最后只回传「often 1,000-2,000 tokens」的浓缩摘要。搜索细节留在子代理上下文里，主代理只做综合判断。
- **即时检索（just-in-time retrieval）**：只存轻量标识（文件路径、查询、链接），运行时按需加载；Claude Code 用 CLAUDE.md  upfront 加 glob/grep 漫游形成混合策略，规避过期索引。代价是运行时探索更慢，且需要给 agent 足够工具与启发式。

选型判据可以压缩成一句：需要跨轮保留**精确状态**（字段约定、未完成 bug、决策）时写笔记；需要**并行扩大搜索面**时派子代理；只是历史太长、旧工具输出已无用时才用清除或压缩。与本站 [computer use 工具集契约层](https://yaohehe.github.io/2026-12-23-computer_toolset_20260801-17-batch.html) 对照，工具契约管「单次调用怎么合法」，上下文合同管「多轮之后还剩下什么」。

## 缓存与 token 计费：压缩后的账怎么算

两处计费口径最容易看错：

1. **按需压缩的 usage**：官方响应示例里顶层 input_tokens 与 output_tokens 都是 0，摘要调用记在 usage.iterations 的 compaction 条目里（示例为 input_tokens: 144, output_tokens: 276）。官方文档明确要求：「To count what a conversation consumed, sum across usage.iterations, not the top-level fields.」回传块本身不产生额外压缩费用。

2. **阈值压缩的 usage.iterations**：开启 beta 后每个响应都带该数组，即使本次没触发压缩；触发时先有 compaction 迭代、再是主 message 迭代，顶层字段只反映非压缩迭代之和。估算下一请求大小时，若开了 prompt caching，还要把 cache_read_input_tokens 和 cache_creation_input_tokens 一并加上，因为 input_tokens 只算最后一个缓存断点之后的 token。

3. **缓存断点怎么放**：在 compaction 块上加 cache_control 会在摘要后放置断点；阈值压缩文档进一步建议在 system prompt 末尾单独放一个断点，这样压缩发生时 system prompt 缓存仍有效，只需为新摘要写一条缓存项，而不是连 system prompt 一起重写。

## FAQ

**Q：按需压缩和阈值压缩该选哪个？**

A：官方《Compaction overview》建议「Use on-demand compaction wherever it is available」，因为应用能控制压缩时机、不必阻塞普通请求、可保留最近轮次原文与 thinking，还支持后台生成；阈值压缩适合希望在常规请求里「一个参数就自动管起来」的场景，且默认 150,000 input tokens 才触发。

**Q：把 clear_tool_uses_20250919 和 compact_20260112 放进同一个 context_management.edits 是不是更稳？**

A：不是调稳，是混用两套机制。官方只允许同一请求用一种压缩方式；按需压缩的 compaction 参数则明确不能与 context_management 同发。要精细清除旧工具结果就用上下文编辑，要摘要就用压缩，按场景二选一。

**Q：压缩后系统提示词里的规则还生效吗？**

A：按需压缩文档明确写着：被摘要范围内的 role: "system" 消息也会被一起总结，块替换后其文本指令不再自动生效，单条消息设置的 effort level 也不会延续。若规则仍重要，要在下一次新 user 轮之后重新发一条 role: "system" 消息，并从此留在历史里。

**Q：图片和文档会随摘要保留吗？**

A：不会。官方列出图片、文档、container_upload 块与抓取的 URL 在被摘要的消息里「are gone once the block replaces them」，后续还要用必须重述或重新上传。

**Q：Python SDK 能用客户端压缩替掉服务端吗？**

A：不建议，且路线已经收缩。上下文编辑文档写明 compaction_control 在 TypeScript 与 Ruby SDK 已弃用并将移除，Python SDK 在 v1.0 已删除；官方推荐用服务端压缩，并提示客户端方案在服务端工具场景下会把累计的 cache_read_input_tokens 算进上下文（例如 63,000 + 270,000 = 334,400），导致过早触发压缩。

## 取证边界与相关阅读

本文所有报错码、beta 头、默认值、阈值与行为边界均取自 2026-12-23 可访问的四份官方页面：Anthropic 工程文章《Effective context engineering for AI agents》（2025-09-29）、platform.claude.com/docs/en/build-with-claude/compaction 与 compaction-on-demand / compaction-threshold、context-editing，以及 api/messages/create 的错误码表（anthropic-version: 2026-10-21）。本地 8 组用例只验证块结构校验逻辑，**没有调用真实 API**，也不代表线上响应形态；不同模型与 effort level 下的摘要长度、以及各平台 beta 支持矩阵，以官方页面为准。

延伸阅读（本站同系列换层）：[Prompt Caching 价签与断点落位](https://yaohehe.github.io/2026-12-22-prompt-caching-125.html)（计价与断点）、[strict 模式关键字边界：三家 SDK 的六个真实报错与改法](https://yaohehe.github.io/2026-12-22-strict-sdk.html)（输出合同）、[computer use 工具集契约层](https://yaohehe.github.io/2026-12-23-computer_toolset_20260801-17-batch.html)（桌面动作合同）。

> 说明：本文为纯技术踩坑复盘，不涉及商品推荐或联盟链接；页面模板侧栏的通用推广按钮与正文无关。
