---
title: "computer_toolset_20260801: 17 Members and Batch Actions"
lang: en
slug: 2026-12-23-computer_toolset_20260801-17-members-and-batch-act-en
published: 2026-12-23
html_url: https://yaohehe.github.io/2026-12-23-computer_toolset_20260801-17-members-and-batch-act-en.html
kind: technical
tags: [computer use, Claude API, tool contract]
has_affiliate_links: false
---

The W52 topic plan called this angle "the computer use action set (screenshot/click/type/key)." Checking the official documentation available on 2026-12-23 showed that premise is out of date: member calls in the current computer_toolset_20260801 have **no action field**. The action name moved to the tool_use block's name, and a toolset_name was added. This article is not about how impressive desktop automation looks; it is about the wiring contract: in what order does a multi-action reply run, which image defines the coordinate space, how do you invert the scale factor, and which legacy parameters are rejected outright.

- Evidence base: two independent official sources cross-checked — the [computer use tool reference](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool) (read in full on 2026-12-23) and the [best practices for computer and browser use](https://claude.com/resources/articles/best-practices-for-computer-and-browser-use-with-claude) (dated 2026-05-13, curl 200 locally, 68,379 characters of extracted text). The OSWorld paper (arXiv:2404.07972, 2024) is used only as a historical baseline, not as a 2026 capability claim.
- Local reproduction boundary: I made no model API calls and hold no credentials. "Reproduced" and "recomputed" refer to tmp/cu-probe-1223.py, a local script implementing the documented dispatch and scaling arithmetic. It does not drive a real desktop or send live requests.
- Layer separation from adjacent posts: [Prompt Caching prices and breakpoint placement](https://yaohehe.github.io/2026-12-22-prompt-caching-125x-write-01x-read-where-to-cache-en.html) covers how tool definitions and prefixes are cached and billed; this post covers how member calls are dispatched and answered. [strict Mode Keyword Boundaries: Six Real Errors](https://yaohehe.github.io/2026-12-22-strict-mode-keyword-boundaries-six-real-sdk-errors-en.html) covers the contract for model output; this one covers the contract for model-initiated desktop actions. [speculative decoding acceptance rate](https://yaohehe.github.io/2026-12-21-speculative-decoding-acceptance-rate-and-cost-rati-en.html) covers acceptance-rate math on the inference side. Each owns a different layer.

*computer_toolset_20260801 wiring path · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## 1. The planned "action set" is no longer in the current toolset

The legacy contract was {"type": "computer_20251124", "name": "computer", "display_width_px": 1024, "display_height_px": 768, "display_number": 1}, sent with an anthropic-beta: computer-use-2025-11-24 (or 2025-01-24) header. The model returned a name: "computer" block with the action nested in input.action, for example {"action": "left_click", "coordinate": [500, 300]}.

The current contract needs only {"type": "computer_toolset_20260801"} and **no beta header**. The action name is promoted to the tool_use block's name, with an added toolset_name: "computer"; input holds only that member's own parameters, for example {"coordinate": [500, 300]}. The official migration checklist states this as step 4: dispatch on (name, toolset_name) instead of input.action.

The entry accepts four fields: type (required), configs (per-member enabled and defer_loading), cache_control (entry-level breakpoint only), and allowed_callers (only ["direct"]). Any of the five legacy parameters name, display_width_px, display_height_px, display_number, enable_zoom triggers invalid_request_error. I counted the list in the local script: exactly five.

Two defaults cause silent divergence. Legacy enable_zoom defaulted to false; in the new toolset all 17 members **default to enabled, including zoom**. If your environment cannot produce zoomed images, set "configs": {"zoom": {"enabled": false}} rather than letting the model call it repeatedly and fail; the docs put the saving at about 410 input tokens. Declaring the default member set adds roughly 4,500 input tokens (about 4,590 for Claude Sonnet 5, about 4,520 for other supporting models). The toolset is also not currently available in Claude Managed Agents, and the docs recommend the browser use tool for tasks that stay inside webpages; the two tools have independent coordinate systems.

## 2. The 17 member tools, grouped by input shape

The official list has exactly 17 members; deduplicating in my script still gives 17. Every call is a tool_use block carrying toolset_name: "computer".

| Family | Members | Inputs | Key constraint |
|---|---|---|---|
| Observation | screenshot, zoom | screenshot takes {}; zoom takes region: [x0, y0, x1, y1] | Only these two return images; other members return a short text confirmation |
| Clicking | left_click, right_click, middle_click, double_click, triple_click | optional coordinate: [x, y]; optional text modifier shift/ctrl/alt/super or + combinations | Omitting coordinate clicks at the current cursor position |
| Drag and pointer | left_click_drag, mouse_move, left_mouse_down, left_mouse_up, cursor_position | drag needs start_coordinate and coordinate; mouse_move needs coordinate; down/up/query take {} | cursor_position returns [x, y] as text; fine-grained drags combine mouse_move with down/up |
| Scroll and keyboard | scroll, type, key, hold_key, wait | scroll needs scroll_direction and scroll_amount; type needs text; key needs text plus optional repeat; hold_key/wait need duration | key.repeat ranges 1–100, default 1; hold_key and wait cap at 300 seconds |

key.repeat is the easiest migration detail to miss: the docs explicitly note that a handler ignoring unknown fields will press the key once instead of 100 times, with no error. zoom is the other one: it returns a full-resolution region image but **does not change the coordinate space** for subsequent clicks.

## 3. A batch of member calls is an ordered transaction, not concurrency

The toolset allows several member tool_use blocks in one response, called a **batch action**. It reuses the parallel tool use response shape but reverses the execution semantics: **run blocks in the order they appear in content, not concurrently**. The reason is practical: a type block often enters text into whatever the preceding left_click just focused.

I ported the official process_tool_calls pseudocode into tmp/cu-probe-1223.py and ran three comparisons:

1. **Normal three-block batch** (left_click, type, screenshot): executed ['left_click', 'type', 'screenshot'], returned 3 tool_result blocks, all is_error False.

2. **Failure at the second block**: only left_click executed; still 3 results — the first OK, the second is_error: True with Error: type action rejected, the third not executed and returning the exact official halt text Not executed: an earlier computer action in this turn failed.

3. **Pair dispatch vs name-only dispatch**: I added a custom tool also named type with toolset_name: "custom". Dispatching on (toolset_name, name) gave [False, False, False, True] — only the custom block errored. Dispatching on name alone gave [True, True, True, True], because normal computer members were misrouted to the custom handler and triggered first-error halting.

This is why every tool_result must also carry "toolset_name": "computer", and why the docs say a request is rejected when that field is missing or mismatched. Every tool_use block in a batch needs a tool_result; an agent loop that answers only the first block hits invalid_request_error on its next call. If your app needs human confirmation before consequential actions, the confirmation prompt must sit **before each block**, since a single batch can execute several steps in one turn.

One optional round-trip optimization: Claude usually ends a batch with screenshot. If it does not, you can append an image block to the last result so the model sees the current screen without another round trip, or put End each group of actions with a screenshot so you can verify the result before continuing. in the system prompt.

## 4. One coordinate baseline: the screenshot you returned

Once display_width_px and display_height_px are gone, the coordinate rule is simpler and stricter: **every coordinate, start_coordinate, region, and cursor_position value is in the pixel space of the full-display screenshot you returned to the model, origin at top left**. The API does not downscale your image; oversized tool_result images are rejected with a validation error.

Three implementation rules follow:

- Downscale before sending and keep the scale factor; multiply model coordinates back up before executing a click. On a macOS Retina display with device pixel ratio 2, a 2560×1440 native screen resized to 1280×720 (factor 0.5) turns model coordinates [640, 360] into native [1280.0, 720.0] (local recomputation). You can also capture at the smaller size instead; pick one approach, never both.
- zoom does not change the baseline. It only lets the model read small text; clicks are still reported in full-screenshot pixels.
- If browser use is declared in the same request, the two tools keep separate coordinate spaces. Use toolset_name to distinguish same-named members such as screenshot and key, and never feed browser coordinates to the desktop executor.

## 5. Two official image ceilings, recomputed

The two official sources agree on the limits from different angles: the best-practices guide (2026-05-13) gives Claude 4.6 family a 1568 px long edge and 1.15 megapixels, and Opus 4.7 a 2576 px long edge and 3.75 megapixels; the tool reference states the high-resolution tier as **2576 px long edge plus 4784 visual tokens** (ceil(width / 28) * ceil(height / 28), roughly 3.75 MP), with earlier models still at 1568 px / about 1.15 MP. Total pixels and 28 px grid tokens are two descriptions of the same boundary.

Using the documented get_scale_factor and computing tokens independently with math.ceil(w/28) * math.ceil(h/28), I recomputed five common screens:

| Native size | 4.6 tier (1568 / 1.15 MP) scaled | 4.6 tokens | Opus 4.7+ (2576 / 3.75 MP) scaled | 4.7+ tokens |
|---|---|---|---|---|
| 1512×982 | 0.880070 → 1330×864 | 1488 | 1.000000 → 1512×982 | 1944 |
| 3456×2234 (16-inch Retina) | 0.385941 → 1333×862 | 1488 | 0.696927 → 2408×1556 | **4816 (over 4784)** |
| 3840×2160 (4K) | 0.372354 → 1429×804 | 1508 | 0.670833 → 2576×1449 | 4784 |
| 2560×1440 (QHD) | 0.558532 → 1429×804 | 1508 | 1.000000 → 2560×1440 | 4784 |
| 1280×720 | 1.000000 → 1280×720 | 1196 | 1.000000 → 1280×720 | 1196 |

Here is the trap in sizing by "3.75 MP" alone: 3456×2234 scaled to 2408×1556 is 3,746,848 px, under 3.75 MP, yet ceil(2408/28) * ceil(1556/28) = 86 * 56 = 4816 tokens — 32 over 4784. That is exactly why the reference says high-resolution models should be sized to the visual-token limit rather than a pixel total. The table also confirms the recommended 1280×720 baseline: 921,600 px, about 80% of the 1.15 MP budget, 1196 tokens, within both tiers.

Small targets are worth arithmetic too. The best-practices guide notes that a 16 px checkbox on a native 3840×2160 display becomes roughly 16 * 1280 / 3840 = 5.33 px at 1280×720 (recomputed). The pixels are gone before the model ever sees them. The documented remedies are zoom, starting at 720p or 1080p, or enlarging click targets in the UI under test; overlaying a coordinate grid on screenshots gave no reliable gain.

## 6. Security boundary: sandbox, prompt injection, human confirmation

The docs define computer use risks as distinct from standard API features and amplified by internet access. Four defenses are listed: a **dedicated least-privilege VM or container** to contain direct attacks or accidents; keeping sensitive data such as account credentials away from the model; restricting internet access to a **domain allowlist**; and requiring human confirmation for consequential actions, with the docs naming accepting cookies, completing financial transactions, and agreeing to terms of service.

On prompt injection the docs are candid: in some circumstances the model follows instructions found in webpage or image content even when they conflict with your instructions. Anthropic trains the model against this and, when computer use is enabled, automatically runs classifiers over tool-returned content including screenshots to flag potential injections and steer the model to verify whether an instruction really came from the user. That extra protection can be turned off by contacting support (for example in unattended setups), but neither keeping nor disabling it replaces the four isolation measures. Products enabling the feature should inform end users of the risks and obtain consent.

On data boundaries, computer use is a client-side tool: screenshots, mouse and keyboard inputs, and session files are captured and stored by your environment, not by Anthropic, which processes them in real time during API calls. The docs mark it ZDR eligible. That "not stored" claim covers the tool execution side; API requests remain subject to the data retention policy, and sandboxing is still your job.

Why treat the sandbox as non-negotiable? As a historical reference, OSWorld (arXiv:2404.07972, published 2024) built 369 real desktop and web tasks across Ubuntu, Windows, and macOS; humans completed over **72.36%**, while the best model at the time reached **12.24%**, mainly failing at GUI grounding and operational knowledge. That is a 2024 baseline rather than a 2026 capability verdict, but it illustrates why letting a model click freely on a real desktop belongs inside a resettable container.

## 7. Troubleshooting: six documented errors and rejections

All six below are explicit error strings or rejection conditions from the official documentation; notes in parentheses mark what my local script reproduced.

1. **invalid_request_error (legacy field left in place)**: the entry still contains any of name, display_width_px, display_height_px, display_number, enable_zoom. Fix: keep only type: "computer_toolset_20260801", move scaling into your own screenshot and coordinate mapping code, and move the zoom toggle into configs. (The five-field list was checked item by item locally.)

2. **invalid_request_error (unanswered block in a batch)**: the agent loop read only the first tool_use block and left the rest without tool_result. Fix: iterate over all blocks in response.content; if batching is not yet supported, set disable_parallel_tool_use: true in tool_choice to cap each turn at one action. (Local check: 3 blocks with 2 answers is rejected.)

3. **400 (fine-grained-tool-streaming-2025-05-14 combined with the new toolset)**: an old streaming beta header survived migration. Fix: delete the header and set "eager_input_streaming": true on user-defined tools that need fine-grained streaming; omitting it is not an error, it just disables fine-grained streaming.

4. **Request rejected (tool_result missing toolset_name or mismatched)**: only tool_use_id and content were returned. Fix: add "toolset_name": "computer" to every member result; content may contain only text and image blocks.

5. **Error: Failed to capture screenshot. Display may be locked or unavailable.**: the documented screenshot-failure example; the same structure applies to out-of-bounds coordinates or an action that cannot run. Fix: return is_error: true with a description, and give later blocks Not executed: an earlier computer action in this turn failed.; first check whether the virtual display is locked or unavailable. (The local three-block batch reproduced first-error halting plus the exact halt text.)

6. **Unknown or unimplemented member: {name}**: the documented handler example for an unimplemented member, common when all 17 default members are declared but zoom is not built. Fix: disable unimplemented members in configs and return is_error: true rather than leaving them callable. A separate **validation error** occurs when a screenshot or zoom tool_result image exceeds model limits; see section 5.

One silent failure raises no error at all: a key handler that ignores repeat. It will not complain; it will execute repeat: 50 as a single keypress. Verify repeat counts in a countable scenario before shipping.

## 8. Ten-step migration checklist from computer_20251124

The documented migration checklist compresses into ten checks; the first five change the request and dispatch, the last five change runtime and safety:

1. Delete anthropic-beta: computer-use-2025-11-24 / computer-use-2025-01-24 and move from the beta namespace to standard Messages API.

2. Replace the tools entry with {"type": "computer_toolset_20260801"} and delete the five legacy parameters.

3. Decide on zoom: disable it in configs if unimplemented, otherwise keep the default enabled.

4. Iterate over every tool_use block in a turn and dispatch on (toolset_name, name) instead of input.action.

5. Run in order, stop at the first failure, return the fixed halt text for later blocks, and answer every block.

6. Return "toolset_name": "computer" in each tool_result, using only text and image content.

7. Support key.repeat 1–100 and the 300-second cap on hold_key / wait duration.

8. Downscale screenshots yourself to model limits (by visual tokens, not pixel total alone) and retain the factor to invert coordinates.

9. Move entry-level defer_loading into per-member configs; never put computer_toolset_20260801 in the same request as computer_20251124 or another tool named computer.

10. Remove fine-grained-tool-streaming-2025-05-14 in favor of eager_input_streaming, and complete the sandbox, domain allowlist, and human confirmation points from section 6.

## 9. FAQ

**Q: Does existing computer_20250124 / computer_20251124 code stop working immediately?**

A: No. The docs state both earlier versions keep working without changes on their corresponding models. The upgrade is required only when moving to a model that accepts computer_toolset_20260801 exclusively (the docs give Claude Opus 5.6 as an example).

**Q: Why does passing display_width_px: 1024 from an older tutorial return invalid_request_error?**

A: The new toolset rejects display size parameters — that field is one of the five documented rejections. The coordinate baseline is now the pixel space of the screenshot you return; scaling and inverse mapping are entirely your application's job.

**Q: If action 2 in a batch fails, can action 3 still run?**

A: No, and it should not. The docs require ordered execution with a stop at the first failure because later actions depend on earlier state. Block 3 is not executed but still needs is_error: true and the fixed text Not executed: an earlier computer action in this turn failed.; otherwise the whole turn is rejected for an unanswered block.

**Q: zoom returns a magnified region image — do click coordinates convert relative to that crop?**

A: No. zoom changes only what the model sees, not the coordinate space. Coordinates it emits afterwards remain in full-display screenshot pixels. You only maintain one scaling layer: full screenshot to real screen.

**Q: Is declaring all 17 members expensive? Can I enable only a few?**

A: The default member definitions add roughly 4,500 input tokens (about 4,590 for Sonnet 5, about 4,520 for other models), with screenshots and zoomed images billed separately as image input. You can set enabled: false or defer_loading: true per member in configs; disabling only zoom saves roughly 410 input tokens.

## 10. Evidence boundary and next steps

Every interface field, parameter range, limit, and error string here comes from the two official sources above, with no model API calls and no real desktop attached. The numbers and dispatch outcomes in sections 4, 5, and 7 come from arithmetic and pseudocode reproduction in tmp/cu-probe-1223.py, labeled as recomputation or local reproduction where they appear. Token overhead and the list of supporting models change with official updates, so recheck the [computer use tool reference](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool) and the [best-practices guide](https://claude.com/resources/articles/best-practices-for-computer-and-browser-use-with-claude) before shipping. For the adjacent contract layers, see [strict Mode Keyword Boundaries: Six Real Errors](https://yaohehe.github.io/2026-12-22-strict-mode-keyword-boundaries-six-real-sdk-errors-en.html), [Prompt Caching prices and breakpoint placement](https://yaohehe.github.io/2026-12-22-prompt-caching-125x-write-01x-read-where-to-cache-en.html), and [speculative decoding acceptance rate](https://yaohehe.github.io/2026-12-21-speculative-decoding-acceptance-rate-and-cost-rati-en.html).

When wiring this layer, the failure points are less about individual action parameters than about three shifted defaults: action moved, zoom turned on, and screenshots stopped being auto-downscaled. Treat those three as contract terms rather than syntactic sugar, and most batch and coordinate bugs can be caught locally before a single live request.
