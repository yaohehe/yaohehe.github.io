---
title: "Prompt Caching: 1.25x Write, 0.1x Read, Where to Cache"
lang: en
slug: 2026-12-22-prompt-caching-125x-write-01x-read-where-to-cache-en
published: 2026-12-22
html_url: https://yaohehe.github.io/2026-12-22-prompt-caching-125x-write-01x-read-where-to-cache-en.html
kind: technical
tags: [prompt caching, API pricing, breakpoint]
has_affiliate_links: true
---

Prompt caching has been sold as "save 90%" for a while. But 90% is the read multiplier, not the number on your invoice: the first write costs 1.25x, a 1-hour write costs 2x, and if the breakpoint sits on the wrong layer you keep paying to write and never read.

This article does one thing: turn the multipliers on the official price tables into addition on a bill, then show which layer to mark, how many tokens qualify, and when caching silently does nothing. Every price is what the official page displayed at publication; the docs change, so confirm before you ship. The break-even figures are arithmetic I ran locally from those multipliers, not API measurements.

**TL;DR**: Anthropic charges 1.25x base input for a 5-minute cache write, 0.1x for a read (some new models 0.025x or 0.05x), and 2x for a 1-hour write. The docs state plainly that a 5-minute cache pays off after one read and a 1-hour cache after two. There are at most 4 breakpoints, and the prefix invalidates along tools → system → messages. DeepSeek's hit/miss is not the widely repeated 0.1x: its official pricing page gives 1/50 and 1/30.

*Placement and break-even · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Read the price tag first: three multipliers are not three discounts

Anthropic splits cache billing into three actions, each a multiplier of the **:

| Action | Multiplier | Official wording |
|---|---|---|
| 5-minute cache write | 1.25x | "5-minute cache write = 1.25x base input price" |
| 1-hour cache write | 2x | "1-hour cache write = 2x base input price" |
| Cache read (hit / refresh) | 0.1x (most models) | "cache read = 0.1x base input price" |

The key phrase is "relative to base input price," not relative to what you paid last time. Take Claude Sonnet 5.5 at $2 per million input tokens at publication: a 5-minute write is $2.50, a 1-hour write $4, a read $0.10 at 0.1x. The multipliers stack with Batch API discounts, long-context pricing and data residency—the official word is "stack," meaning multiply, not take the best one.

Two exceptions are worth writing down. The pricing page says hits and refreshes on Claude Fable 5.2 / Mythos 5.2 / Fable 5.1 / Mythos 5.1 are priced at 0.025x base input, and Opus 5.5 and Sonnet 5.5 at 0.05x; everything else uses 0.1x. So "reads are always 0.1x" is wrong—check the table for your model.

## Break-even: why the docs say 5-minute pays off after one read, 1-hour after two

The pricing page has a restrained sentence: the 5-minute cache saves money after one read, the 1-hour cache after two. I ran the numbers locally at Sonnet 5.5's $2 base, comparing "one write plus several reads" against "recompute at full price every time":

| Calls | 5m cache (1.25x write + 0.1x read) | No cache | Difference |
|---|---|---|---|
| 1 | $2.50 | $2.00 | -$0.50 |
| 2 | $2.70 | $4.00 | +$1.30 |
| 3 | $2.90 | $6.00 | +$3.10 |

The 1-hour cache is different: $4.00 to write, so the first call costs $2.00 more than no cache; the second is $4.20 against $4.00, still down $0.20; the third is $4.40 against $6.00, finally up $1.60. That matches the official sentence exactly.

So "1-hour saves more" only holds when the gap exceeds 5 minutes and you read at least twice within the hour. If the prefix is reused every few minutes, the default 5-minute cache is cheaper—the docs add that a 5-minute cache refreshes free on every use.

## Which layer to mark: the tools → system → messages ordering

Caching covers the full prefix, in a fixed order tools → system → messages, up to and including the block marked with cache_control. The invalidation table is the most useful part of that ordering:

| Change | Tools cache | System cache | Messages cache |
|---|---|---|---|
| Tool definitions | invalidated | invalidated | invalidated |
| Web search / citations toggle | preserved | invalidated | invalidated |
| tool_choice | preserved | preserved | invalidated |
| Images | preserved | preserved | invalidated |

"Changing tool definitions invalidates the entire cache" is a common trap: put a timestamp or random value in a tool description and you rewrite the whole prefix on every call. The correct move is to mark the last block whose prefix is identical across the requests you want to share. The official counter-example puts cache_control on a per-request block containing a timestamp and gets no hit—a fresh write every time.

One engineering detail is easy to miss: the docs explicitly warn that JSON key order in tool_use content blocks must be stable, because Swift and Go randomize key order during JSON conversion, which changes the prefix hash and breaks the cache. Same text, different key order, two completely different prompts as far as caching is concerned.

## The 20-block lookback and the 4-breakpoint ceiling

A hit is not guaranteed just because you marked a breakpoint. The mechanism: on each request the system computes the prefix hash at your breakpoint; if nothing matches, it walks backward one block at a time, checking at most 20 positions (the breakpoint itself is the first). It is looking for prior writes, not for stable-looking content. A run of consecutive tool_use blocks counts as one position, and so does a run of consecutive tool_result blocks—so an agent's long trace does not exhaust the window instantly.

The ceiling is 4 breakpoints. The docs give three reasons to use them: caching content that changes at different rates, finer control over what is cached, and keeping a hit when a growing conversation pushes the breakpoint 20 or more blocks past the last write. Note that automatic caching (a single top-level cache_control) consumes one of the 4 slots; if 4 explicit breakpoints already exist, the API returns 400.

## Minimum cacheable tokens: the quietest kind of miss

Each model has a minimum cacheable length. Below it, marking cache_control does nothing and raises no error. A few values at publication:

| Model | Minimum cacheable tokens |
|---|---|
| Opus 5.5 / Sonnet 5.5 / Haiku 5.5 | 512 |
| Opus 5 | 512 |
| Opus 4.8 | 1,024 |
| Opus 4.7 | 2,048 |
| Opus 4.6 / 4.5, Haiku 4.5 | 4,096 |

The diagnosis is stated plainly: if both cache_creation_input_tokens and cache_read_input_tokens are 0, the prompt was not cached, most likely because it was too short. Total input tokens are the sum of three fields: cache_read_input_tokens + cache_creation_input_tokens + input_tokens. Do not treat HTTP 200 as proof the cache worked.

## TTL starts at the request, not the response

The 5-minute lifetime is measured from the start of the request that writes or reads the cache entry, not from the end of its response. The official example is concrete: if a response streams for 4 minutes, a follow-up request reusing that prefix must start within about 1 minute of the response completing. Long streaming outputs eat most of the window.

There is also a concurrency rule: a cache entry becomes available only after the first response starts. To get hits on parallel requests, wait for the first response before sending the rest—fire them together and each writes its own entry.

## Cross-vendor check: DeepSeek's hit/miss is not 0.1x

A claim circulating in the topic pool says "DeepSeek context caching at 0.1x." I opened the official pricing page and the number does not match. At publication the page gives absolute prices, which fold into these hit/miss ratios:

| Model / period | Hit (per 1M input) | Miss | Ratio |
|---|---|---|---|
| flash, off-peak | $0.003 | $0.15 | 1/50 |
| flash, peak | $0.006 | $0.30 | 1/50 |
| v4-pro, off-peak | $0.022 | $0.66 | 1/30 |
| v4-pro, peak | $0.044 | $1.32 | 1/30 |

DeepSeek's cache-hit discount is steeper than Anthropic's 0.1x, and it comes in two tiers, 1/50 and 1/30, not one uniform 0.1. Peak prices are double off-peak, but the hit/miss ratio is unchanged. The docs also say caching is on by default with no code change, that hit status shows in prompt_cache_hit_tokens and prompt_cache_miss_tokens, that it is best-effort with no guaranteed 100% hit rate, and that idle entries are cleared in anything from hours to days.

Both vendors require a byte-identical prefix. The difference is that DeepSeek uses an on-disk cache and matches whole "cache prefix units": a common prefix is only hit after the system detects and persists it. In the official long-document example, the first two requests miss and the third finally hits the same system-plus-document unit.

## Troubleshooting: five documented errors and silent failures

These come from error conditions and behaviors the official docs list explicitly, not from calls I made; boundaries follow the docs.

1. **400: four explicit breakpoints plus automatic caching.** Official text: "If 4 explicit block-level breakpoints already exist, the API returns a 400 error (no slots left for automatic caching)." Fix: keep at most 3 explicit breakpoints or turn off the top-level automatic cache.

2. **400: automatic caching conflicts with a different TTL on the last block.** If the last block already has an explicit cache_control with a different TTL, the API returns 400; the same TTL is a no-op. Fix: use one TTL and do not stack two definitions on the same block.

3. **400: top-level cache_control on Bedrock.** The docs say automatic caching is "available on every platform except [Amazon](https://www.amazon.com/?tag=techpassive-20) Bedrock"; on bedrock-runtime a top-level cache_control returns 400. Fix: use explicit breakpoints.

4. **invalid_request_error: max_tokens: 0 warm-up plus unsupported fields.** The documented warm-up is max_tokens: 0, but setting stream: true, extended thinking, structured outputs, or a specific tool_choice at the same time is rejected; it is also disallowed inside Message Batches. Fix: send the warm-up alone with those fields removed.

5. **Silent failure: both usage fields are 0.** Below the minimum, a breakpoint on a changing block, or jittered key order all produce "success with zero hits." Fix: log cache_creation_input_tokens and cache_read_input_tokens to monitoring; when the hit rate is 0, check those three causes before suspecting the price.

## When to turn caching on: a decision list

- Prefix is byte-identical across calls and above the model minimum → worth marking a breakpoint.
- Prefix contains timestamps, random IDs or a changing tool description → move the variables after the breakpoint.
- Reuse interval is reliably under 5 minutes → use the default 5-minute cache; do not pay double to write for "longer."
- Gap is 5 to 60 minutes and you read at least twice within the hour → only then consider the 1-hour cache.
- Multi-turn agent traces with frequently changing tool definitions → pin tools first, then talk about hits.
- Parallel requests → wait for the first response to start, or each writes its own entry.
- Swift / Go services → check whether tool_use JSON key order is randomized.

## FAQ

**Q: Does a cache hit change the model output?**

A: The docs state plainly: "Prompt caching has no effect on output token generation." Caching changes how the prefix is processed and its latency; output is still generated by inference, and parameters such as temperature work as usual.

**Q: Do different tenants share a cache?**

A: No. The docs say different organizations never share caches even with identical prompts, and on some platforms caches are isolated per workspace. A hit also requires the prefix to be 100 percent identical, including text and images.

**Q: Is marking 4 breakpoints the most cost-effective?**

A: Not necessarily. 4 is a ceiling, not a goal. The docs give it for caching layers that change at different rates and for keeping a hit when a growing conversation pushes the breakpoint past the 20-block window; an app with one stable layer needs only one mark.

## Wrap-up

The hard part of prompt caching is not whether to enable it, but whether the breakpoint you marked actually wrote, actually read, and was billed at which multiplier. Turning the multipliers into a bill and wiring the two usage fields into monitoring beats memorizing "save 90%."

Other layers that also carry the word "cache": [vLLM's PagedAttention and KV cache](https://yaohehe.github.io/2026-10-13-vllm-031-kv-cache-paged-blocks-measured-4-errors-en.html) covers how the engine pages GPU memory; [HTTP Cache-Control and ETag](https://yaohehe.github.io/2026-11-17-http-cache-control-and-etag-eight-silent-defaults-en.html) covers response-header lifetime; [Python lru_cache keys](https://yaohehe.github.io/2026-12-19-python-lru_cache-cache-keys-six-hits-you-did-not-e-en.html) covers in-process memoization; and [speculative decoding acceptance rate](https://yaohehe.github.io/2026-12-21-speculative-decoding-acceptance-rate-and-cost-rati-en.html) shares this article's inference-economics line. Four layers, no repeated answers.
