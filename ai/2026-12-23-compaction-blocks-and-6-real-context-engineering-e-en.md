---
title: "Compaction Blocks and 6 Real Context-Engineering Errors"
lang: en
slug: 2026-12-23-compaction-blocks-and-6-real-context-engineering-e-en
published: 2026-12-23
html_url: https://yaohehe.github.io/2026-12-23-compaction-blocks-and-6-real-context-engineering-e-en.html
kind: technical
tags: [Claude API, Context Engineering, Troubleshooting]
has_affiliate_links: false
---

*Technologies referenced · icons from Simple Icons (CC0)*

## TL;DR: The Block Is a Contract, Not a Summary

**When a long agent run forgets, check the contract before blaming the model.** In "Effective context engineering for AI agents" (Sep 29, 2025), Anthropic's Applied AI team defines context engineering as curating and maintaining the optimal set of tokens during inference, and warns that a larger window is not a hard drive: as token count rises, recall accuracy falls — context rot — while transformer attention is spread across n² pairwise relationships.

The trap is that a compaction block is a **signed contract**. Its content and signature must be round-tripped verbatim, placed first in messages, limited to one block per request, and every later request must still carry the beta header. Edit one field, add a citations: null through naive serialization, or drop the header on a follow-up call and you get a 400. Worse, the official docs call out two swap mistakes that **succeed without any error at all**.

This is a postmortem: two compaction APIs and three sets of defaults first, then six real errors with official provenance (symptom, cause, copyable fix), and finally an 8-case local validator I ran on CPython 3.13.12. Every error code, header and default comes from Anthropic's official documentation and API Reference, plus my credential-free local probe. **I have no API credentials and do not invent live responses**; official statements are attributed explicitly.

*The real compaction debugging chain · diagram drawn from this article*

## First, Fix the Premise: A Big Window Is Not Memory

The engineering essay states that needle-in-a-haystack benchmarks uncovered **context rot**: "as the number of tokens in the context window increases, the model's ability to accurately recall information from that context decreases." It attributes this to transformer architecture — n tokens produce n² pairwise relationships, so attention gets stretched thin — and to training distributions where shorter sequences dominate. Crucially, it is "a performance gradient rather than a hard cliff": precision degrades gradually, not at one magic length.

That rules out both extremes: dumping everything because the window is large, and waiting until it overflows before compacting. The official criterion is "the smallest possible set of high-signal tokens" that maximizes the chance of the desired outcome.

The same essay describes Claude Code's compaction: pass the history to the model to summarize and compress, preserving "architectural decisions, unresolved bugs, and implementation details while discarding redundant tool outputs or messages", then continue with the compressed context plus "the five most recently accessed files". Two boundaries are easy to miss. First, the hard part is **what to keep**: the docs recommend maximizing recall on complex agent traces first, then tightening precision, because "overly aggressive compaction can result in the loss of subtle but critical context whose importance only becomes apparent later." Second, images, documents, container_upload blocks and fetched URLs inside summarized messages "are gone once the block replaces them" — restate or re-upload anything a later turn still needs.

## Two Compaction APIs: Beta Headers, Edit Names, Thresholds

Claude Platform Docs currently ship two distinct server-side compaction APIs that **cannot be mixed**, plus a separate rule-based context-editing mechanism. Here is the comparison I built from the official pages:

| Dimension | On-demand compaction | Compaction at a token threshold | Context editing |
|---|---|---|---|
| Beta header | compact-2026-09-04 | compact-2026-01-12 | context-management-2025-06-27 |
| Who decides | Your app sends a compaction request | API, when input tokens hit the trigger | API, when the prompt exceeds the threshold |
| Config location | Top-level "compaction": {"type": "summarize"} | compact_20260112 inside context_management.edits | clear_tool_uses_20250919 / clear_thinking_20251015 inside context_management.edits |
| Default trigger | Chosen by your app | {"type": "input_tokens", "value": 150000}, minimum 50,000 | trigger defaults to 100,000 input tokens |
| Custom summary | instructions, non-blank, max 16,384 chars, replaces default entirely | instructions, default null, replaces default entirely | None (clears, never summarizes) |
| Pause control | The request itself is a summary call | pause_after_compaction defaults to false | Not applicable |

The Compaction overview is direct: "For most use cases, server-side compaction is the primary strategy for managing context in long-running conversations", while context editing is "useful for specific scenarios where you need more fine-grained control over what content is cleared." On-demand compaction is preferred where available because it keeps recent turns word for word (including their thinking), supports background execution, and does not stall an ordinary request.

🔴 **Three hard incompatibilities**, all from the official docs:

1. compaction and context_management **cannot appear on the same request**; the tool runner drops context_management when building a compaction request.

2. Threshold compaction (compact_20260112) **cannot run on a request carrying a signed compaction block**.

3. On-demand compaction is unavailable with message threads. The token-counting endpoint ignores the compaction parameter, but still returns 400 if messages contain an async tool result with status: "running".

Here is the minimal copyable curl for on-demand compaction (anthropic-version: 2026-10-21 comes from the official API Reference example). Note the header is compact-2026-09-04, **not** compact-2026-01-12:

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

Threshold compaction uses a different header and a different edit name in its official minimal Python form:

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

## Three Context-Editing Defaults That Fire Without Config

More insidious than forgetting to enable compaction is **configured defaults already editing your history**. The context-editing page lists every default for clear_tool_uses_20250919:

| Option | Default | Meaning |
|---|---|---|
| trigger | 100,000 input tokens | Can also be specified in tool_uses |
| keep | 3 tool uses | Recent tool use/result pairs preserved after clearing |
| clear_at_least | None | Minimum tokens cleared per activation |
| exclude_tools | None | Tool names never cleared |
| clear_tool_inputs | false | Clear results only, keep tool calls by default |

For clear_thinking_20251015, keep defaults to {"type": "thinking_turns", value: 1}. The docs explicitly warn: **including the strategy without keep gives value 1 on every model**, including models whose per-model default keeps all prior thinking. Only a request that omits the strategy entirely uses the per-model table (for example, Opus 4.5 and later keep all; Opus 4.1 and earlier keep only the turn in progress). N counts the assistant turn in progress, and a user message containing only tool_result blocks continues that turn — so if the final message starts a new turn, value 1 clears thinking from every earlier assistant turn.

This ties directly to [Prompt Caching Prices and Breakpoint Placement](https://yaohehe.github.io/2026-12-22-prompt-caching-125x-write-01x-read-where-to-cache-en.html). The official warning: "Tool result clearing: Invalidates cached prompt prefixes when content is cleared." The docs recommend clear_at_least so each activation clears enough tokens to justify the cache invalidation; otherwise you clear a little, lose the whole prefix, and pay a cache write. Thinking blocks behave differently: **kept** thinking preserves the prompt cache; **cleared** thinking invalidates it at that point. Server-side context management never invalidates preserved thinking blocks, while client-side edits to earlier turns can invalidate thinking in every later assistant turn.

Async tools have their own rule: a call answered with status: "running" is never cleared, its results are never cleared even after the call ends, and it does not count toward keep or tool_uses triggers — its tokens stay in the prompt.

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

## Troubleshooting: Six Real Errors and Copyable Fixes

Every error below is an officially documented error code or verbatim message from the Claude Platform Docs and the Create a Message API Reference — none is an invented "typical error". On this machine I only ran a credential-free structural validator (below); I do not pretend to have called the live API.

### Error 1: 400 `compaction_block_misplaced`

- **Symptom**: 400 with compaction_block_misplaced. The API Reference defines it as "The compaction block is not the first block of the conversation, or is in a system message". The on-demand guide adds the concrete case: summarized messages still sitting in front of the block.
- **Cause**: The block is placed mid-history, or pre-summary history was retained.
- **Fix**: Put the block first in messages — either as its own assistant message or as the first content block of the first user or assistant message — and remove exactly the summarized messages.

```
history = [{"role": "assistant", "content": summary.content}]
```

### Error 2: 400 `compaction_signature_invalid` and `compaction_content_mismatch`

- **Symptom**: 400 with "The compaction block's signature does not verify" or "The compaction block's content differs from the text its signature recorded".
- **Cause**: The block was "tidied up" — summary reworded or truncated, signature reconstructed or dropped. The official requirement: "Keep the compaction block exactly as the API returned it, including its signature."
- **Fix**: Store summary.content whole, never rebuild field by field. In streaming mode the block arrives whole in one content_block_start with no content_block_delta, so do not assemble deltas.

### Error 3: 400 `messages.0.content.0.compaction.citations: Extra inputs are not permitted`

- **Symptom**: Self-serialized Python SDK block rejected with Extra inputs are not permitted, naming citations or text.
- **Cause**: Both the threshold and on-demand guides name the same trap: a plain model_dump() on the response block injects citations: null and text: null, fields the API did not return.
- **Fix**: Use client.beta.messages rather than client.messages; if you must serialize yourself, use to_dict() or model_dump(exclude_none=True).

```
# Avoid plain block.model_dump(): it adds citations: null / text: null
payload = block.to_dict()
payload = block.model_dump(exclude_none=True)
```

### Error 4: 400 `compaction_block_ambiguous` (and "more than one block")

- **Symptom**: API Reference: "messages holds more than one compaction block with content. Send only the block the conversation returned last." The on-demand guide has a separate 400 for requests carrying more than one compaction block.
- **Cause**: Old blocks kept after multiple compactions, or two summaries concatenated into history.
- **Fix**: Keep only the newest block after each compaction. To compact again, the docs say to send compaction on a conversation that already begins with a block; the new block summarizes the old summary plus everything after it, and from then on you send only the newest block.

### Error 5: 400 "compaction is not one of the expected content block types"

- **Symptom**: The compaction request succeeds, but a **later** request carrying the block fails validation with a 400 whose message **never mentions the beta header**.
- **Cause**: anthropic-beta: compact-2026-09-04 was sent only on the summarization call. Official text: "Every later request that carries the signed block needs the header too." An error message that does not name the real cause is the most expensive kind.
- **Fix**: Put the beta header in the shared request builder so every request whose history contains a compaction block carries it.

### Error 6: HTTP 200 with no summary — check `stop_reason`

- **Symptom**: 200 OK, empty content, no compaction block. Official text: "A summary is produced only when the summarization call ends normally with text and no tool call. Otherwise, the response is still a 200 with empty content, so check stop_reason before you look for the block."
- **Causes and fixes** (verbatim alignment with the official table):

| stop_reason | Cause | Fix |
|---|---|---|
| "max_tokens" | Summary cut off | Resend with larger max_tokens; at least 16,000 on claude-opus-5-6, at least 64,000 and stream at xhigh/max effort |
| "model_context_window_exceeded" | No room for the summarization prompt | Shorten instructions or send fewer messages |
| "tool_use" | Model called a tool instead of writing the summary | Tell the model in instructions not to call tools and to output text only |
| "refusal" | Request declined | Continue without a summary and compact later; stop_details gives the policy category |
| "end_turn" | Call returned no text | Continue without a summary |

Two neighboring 400s show up in the same area: compaction_incomplete_turn (the compaction request ends on an unfinished assistant turn, e.g. a tool call with no tool_result) and compaction_nothing_to_summarize (messages has no user or assistant content). A compaction request must also omit stop_sequences, output_config.format, a tool_choice of any or tool, and output_config.task_budget.remaining; an async tool_result with status: "running" also returns 400. Transient failures are 529 overloaded_error / error.details.error_code: compaction_unavailable, and the official action is to retry.

## Two Swaps That Fail Without Any Error

This is the single most useful sentence in the on-demand guide: "Two mistakes in the swap can pass without an error":

1. **The block is left out of a later request**: Claude gets no summary. The call still returns 200, but no compaction happened.

2. **Summarized messages stay after the block**: the API sends them to Claude again, so the compaction was wasted.

The docs add that on models with preserved thinking, both mistakes invalidate thinking. The second one is harder: **it cannot be proved from the shape of the message array alone**, because messages after the block may be either leftover old history or legitimate new turns produced after compaction. My local validator uses a conservative approximation — checking whether the summary text is literally duplicated in a later message. The real fix is to record an explicit summary boundary (message ID or index) in the application layer and delete by that boundary instead of guessing.

## A Local Compaction-Block Validator (8 Cases I Ran)

On CPython 3.13.12 I wrote a credential-free structural validator that turns five of those 400 classes and both silent failures into runnable assertions. It follows the official error names and calls no API:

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

Feeding eight constructed samples into it, these are the results I actually observed:

| Sample | Output |
|---|---|
| 1-clean | OK |
| 2-two-blocks | 400 compaction_block_ambiguous |
| 3-not-first | 400 compaction_block_misplaced |
| 4-tampered-sig | 400 compaction_signature_invalid |
| 5-model-dump | 400 Extra inputs are not permitted: citations,text |
| 6-no-beta | 400: compaction is not one of the expected content block types |
| 7-block-omitted | silent: block omitted, Claude gets no summary |
| 8-left-behind | silent: summary text duplicated in a later message |

The value here is not "replacing API validation" but **turning the official error table into a pre-flight local gate**: a signed block is a state machine, not a string. As a side note, my first probe had its own Python scoping bug — using c as the comprehension variable alongside an outer c raised NameError: cannot access free variable 'c' — and only after renaming it to cb did all eight cases run. That is the same class of false alarm as the self-check drift documented in [strict Mode Keyword Boundaries: Six Real Errors](https://yaohehe.github.io/2026-12-22-strict-mode-keyword-boundaries-six-real-sdk-errors-en.html).

## Structured Notes and Sub-agents: Two Cheaper Levers

The engineering essay calls compaction "the first lever in context engineering", then offers two cheaper long-horizon strategies:

- **Structured note-taking (agentic memory)**: the agent persists progress outside the context window — a NOTES.md file or to-do list — and reads it back later. The essay's Claude-playing-Pokémon example keeps precise tallies across thousands of steps ("for the last 1,234 steps I've been training my Pokémon in Route 1, Pikachu has gained 8 levels toward the target of 10") and resumes multi-hour training sequences after context resets by reading its own notes. It excels at iterative development with clear milestones.
- **Sub-agent delegation**: the lead agent holds a high-level plan while specialized sub-agents explore in clean context windows, each spending tens of thousands of tokens, then return "often 1,000-2,000 tokens" of distilled summary. Search detail stays isolated; the lead synthesizes.
- **Just-in-time retrieval**: keep lightweight identifiers (file paths, stored queries, links) and load data at runtime. Claude Code combines upfront CLAUDE.md with glob/grep exploration, avoiding stale indexes. The trade-off is slower runtime exploration and a need for good tool guidance.

The selection rule compresses to one line: write notes when you must preserve **exact state** across turns (field names, unresolved bugs, decisions); delegate when you need **parallel search breadth**; use clearing or compaction only when history is simply too long and old tool outputs are no longer needed. Compared with [computer_toolset_20260801: 17 Members and Batch Actions](https://yaohehe.github.io/2026-12-23-computer_toolset_20260801-17-members-and-batch-act-en.html), a tool contract governs "how one call stays legal", while a context contract governs "what survives many turns".

## Caching and Token Accounting After Compaction

Two accounting details are easy to misread:

1. **On-demand usage**: in the official response example, top-level input_tokens and output_tokens are both 0, while the summarization call is reported under usage.iterations as a compaction entry (input_tokens: 144, output_tokens: 276). The docs state: "To count what a conversation consumed, sum across usage.iterations, not the top-level fields." Sending a block back on later requests adds no compaction cost.

2. **Threshold usage.iterations**: with the beta enabled, every response includes the array even when no compaction occurred. When triggered, a compaction iteration precedes the main message iteration, and top-level fields reflect only non-compaction iterations. When estimating the next request under prompt caching, add cache_read_input_tokens and cache_creation_input_tokens as well, because input_tokens counts only tokens after the last cache breakpoint.

3. **Where to place breakpoints**: cache_control on the compaction block places a breakpoint after the summary. The threshold guide further recommends a breakpoint at the end of the system prompt so compaction leaves the system prompt cache valid and writes only the new summary as a cache entry.

## FAQ

**Q: Should I choose on-demand or threshold compaction?**

A: The Compaction overview says "Use on-demand compaction wherever it is available": your app controls timing, ordinary calls do not pause for a summary, recent turns and their thinking stay word for word, and background generation is supported. Threshold compaction fits when you want one parameter to manage context inside ordinary requests; it starts at 150,000 input tokens by default.

**Q: Is putting clear_tool_uses_20250919 and compact_20260112 in the same context_management.edits safer?**

A: No — it mixes two mechanisms. The API allows only one compaction approach per request, and the top-level compaction parameter explicitly cannot be combined with context_management. Use context editing for fine-grained clearing of old tool results, or compaction for summarization; pick one per scenario.

**Q: Do system prompt rules still apply after compaction?**

A: The on-demand guide is explicit: role: "system" messages inside the summarized range are summarized too, so their text instructions stop applying once the block replaces them, and per-message effort levels do not carry over either. If a rule still matters, send a role: "system" message right after your next new user turn and leave it in history from then on.

**Q: Are images and documents preserved in the summary?**

A: No. The docs list images, documents, container_upload blocks, and fetched URLs inside summarized messages as "gone once the block replaces them". Restate or re-upload anything a later turn needs.

**Q: Can the Python SDK's client-side compaction replace server-side compaction?**

A: Not recommended, and that path is shrinking. The context-editing page says compaction_control is deprecated in TypeScript and Ruby SDKs and removed in Python SDK v1.0. It also warns that client-side token accounting with server-side tools can sum accumulated cache_read_input_tokens into context (for example 63,000 + 270,000 = 334,400) and trigger compaction prematurely.

## Evidence Boundary and Related Reading

Every error code, beta header, default, threshold and behavior boundary here comes from four official sources accessible on 2026-12-23: Anthropic's engineering essay "Effective context engineering for AI agents" (2025-09-29), platform.claude.com/docs/en/build-with-claude/compaction plus compaction-on-demand and compaction-threshold, context-editing, and the api/messages/create error table (anthropic-version: 2026-10-21). The local 8-case run validates only my structural block checker; **it made no live API calls** and is not a claim about live response shapes. Summary length varies by model and effort level, and beta support varies by platform — check the official pages for the current matrix.

Related reading from this site, each at a different layer: [Prompt Caching Prices and Breakpoint Placement](https://yaohehe.github.io/2026-12-22-prompt-caching-125x-write-01x-read-where-to-cache-en.html) (pricing and breakpoints), [strict Mode Keyword Boundaries: Six Real Errors](https://yaohehe.github.io/2026-12-22-strict-mode-keyword-boundaries-six-real-sdk-errors-en.html) (output contracts), [computer_toolset_20260801: 17 Members and Batch Actions](https://yaohehe.github.io/2026-12-23-computer_toolset_20260801-17-members-and-batch-act-en.html) (desktop action contracts).

> Disclosure: this is a pure technical postmortem with no product recommendations or affiliate links. The generic promo buttons in the site template sidebar are unrelated to the article body.
