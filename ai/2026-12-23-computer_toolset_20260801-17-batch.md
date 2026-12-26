---
title: "computer_toolset_20260801 契约层：17 个成员工具与 batch 怎么接"
lang: zh-Hans
slug: 2026-12-23-computer_toolset_20260801-17-batch
published: 2026-12-23
html_url: https://yaohehe.github.io/2026-12-23-computer_toolset_20260801-17-batch.html
kind: technical
tags: [Claude Code, computer use, 工具契约]
has_affiliate_links: false
---

选题池 W52 方向② 原先写的是「computer use 的 action 集合（screenshot/click/type/key）」。我按 2026-12-23 能取到的官方文档逐条核对后发现，这个前提已经过时：当前 computer_toolset_20260801 的成员调用里**没有 action 字段**，动作名搬到了 tool_use 块的 name，并且多了 toolset_name。本文不写「AI 操作电脑有多酷」，只拆这套客户端工具集的接线契约——一次回复里多个动作究竟按什么顺序跑、坐标以哪张图为基准、缩放系数怎么还、哪些旧参数会被直接拒掉。

- 取证口径：platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool（官方文档，2026-12-23 经 WebFetch 读取全文）与 claude.com/resources/articles/best-practices-for-computer-and-browser-use-with-claude（官方工程最佳实践，页面日期 2026-05-13，本机 curl 200、68,379 字符正文）两份独立官方材料交叉；OSWorld 论文 arXiv:2404.07972（2024）只作历史基线，不当作 2026 现状。
- 本机复现边界：我没有调用任何模型 API，也没有凭据；文中「复现」「复算」指本机 tmp/cu-probe-1223.py 按官方伪代码实现的分发与缩放算术，不代表真实桌面驱动或线上请求被实际发出。
- 与站内相邻文章的换层：12-22 那篇 [Prompt Caching 价签与断点落位](https://yaohehe.github.io/2026-12-22-prompt-caching-125.html) 管的是工具定义与前缀怎么缓存计费，本篇管成员调用怎么分发与回传；[strict 模式关键字边界：三家 SDK 的六个真实报错与改法](https://yaohehe.github.io/2026-12-22-strict-sdk.html) 管模型输出的结构化合同，本篇管模型发起桌面动作的合同；[speculative decoding 接受率：六个静默结论](https://yaohehe.github.io/2026-12-21-speculative-decoding.html) 管推理侧的接受率数学，三篇各管一层，不重答。

*computer_toolset_20260801 接线链路 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 一、计划里的「action 集合」已经不在当前工具集里

旧版契约是 {"type": "computer_20251124", "name": "computer", "display_width_px": 1024, "display_height_px": 768, "display_number": 1}，请求还要带 anthropic-beta: computer-use-2025-11-24（或 2025-01-24）头，模型回一个 name: "computer" 的块，动作藏在 input.action 里，例如 {"action": "left_click", "coordinate": [500, 300]}。

当前契约只要一个入口 {"type": "computer_toolset_20260801"}，**不需要 beta 头**。动作名升格为 tool_use 块的 name，并新增 toolset_name: "computer"；input 只保留该成员自己的参数，例如 {"coordinate": [500, 300]}。官方文档把这一变化写成迁移第 4 步：分发依据从 input.action 改为 (name, toolset_name) 二元组。

入口一共接受四个字段：type（必填）、configs（按成员名设 enabled 与 defer_loading）、cache_control（仅入口级断点）、allowed_callers（仅支持 ["direct"]）。旧版五个参数 name / display_width_px / display_height_px / display_number / enable_zoom 只要出现任意一个，请求就会返回 invalid_request_error。本机脚本把这些字段逐个列出来数过，正好 5 个。

两个容易造成静默偏差的默认值差异：旧版 enable_zoom 默认 false，新工具集里 17 个成员**默认全部启用，包括 zoom**。环境如果生成不了放大图，要显式写 "configs": {"zoom": {"enabled": false}}，而不是让模型反复调用再报错；官方文档给的节省量约 410 个输入 token。声明默认成员的工具集定义约增加 4,500 个输入 token（Claude Sonnet 5 约 4,590，其他支持模型约 4,520）。另外该工具集当前在 Claude Managed Agents 中不可用；官方建议「只在网页内完成的任务」改用 browser use 工具，两者坐标系统各自独立。

## 二、17 个成员工具按输入参数分四族

官方文档列出的成员正好 17 个，我用脚本去重后仍是 17，逐个按输入形态分族如下（全部以 toolset_name: "computer" 的 tool_use 块发出）：

| 族 | 成员 | 输入参数 | 关键约束 |
|---|---|---|---|
| 观察 | screenshot、zoom | screenshot 为 {}；zoom 为 region: [x0, y0, x1, y1] | 只有这两个成员的结果需要返回图像，其余短文本确认即可 |
| 点击 | left_click、right_click、middle_click、double_click、triple_click | coordinate（可选 [x, y]）、text（可选修饰键 shift/ctrl/alt/super 或 + 组合） | 省略 coordinate 时点在光标当前位置 |
| 拖拽与指针 | left_click_drag、mouse_move、left_mouse_down、left_mouse_up、cursor_position | 拖拽需 start_coordinate 与 coordinate；mouse_move 需 coordinate；下/上/查询为 {} | cursor_position 以文本回传 [x, y]；精细拖拽靠 mouse_move 加按下/释放 |
| 滚动与键盘 | scroll、type、key、hold_key、wait | scroll 需 scroll_direction（上下左右）与 scroll_amount；type 需 text；key 需 text 与可选 repeat；hold_key/wait 需 duration | key 的 repeat 范围 1–100、默认 1；hold_key 与 wait 的 duration 最长 300 秒 |

key 的 repeat 是迁移里最容易漏的一处：官方明确说，忽略未知字段的处理器会把连按 100 次当成按 1 次，而且不报错。另一处是 zoom：它返回局部全分辨率图，但**不改变后续坐标空间**，模型报出的坐标仍以完整截图为准。

## 三、一次回复里的多个成员调用是有序事务，不是并发

新工具集允许一次响应带多个成员 tool_use 块，官方叫 **batch action**。它复用 parallel tool use 的响应结构，但执行语义正相反：**按 content 里的顺序逐块执行，而不是并发执行**。原因很直接：后一块 type 往往输入到前一块 left_click 刚聚焦的输入框里，并发或乱序都会把文字打到别处。

我把官方 process_tool_calls 伪代码原样搬进本机脚本 tmp/cu-probe-1223.py，跑三组对照：

1. **正常三块**（left_click、type、screenshot）：执行序列 ['left_click', 'type', 'screenshot']，返回 3 个 tool_result，is_error 全为 False。

2. **第二块失败**：只执行了 left_click，返回仍是 3 个结果，第 1 个 OK，第 2 个 is_error: True 且内容为 Error: type action rejected，第 3 个不执行并原样返回官方固定停止文本 Not executed: an earlier computer action in this turn failed.。

3. **按二元组分发 vs 只按 name 分发**：在同一请求里额外声明一个自定义工具也叫 type，其 toolset_name 为 custom。按 (toolset_name, name) 分发时 4 块结果为 [False, False, False, True]，只有自定义那块报错；按 name 分发时全部 4 块报 True，连正常的 computer 成员都被误路由到自定义处理器并触发首错停止。

这套对比解释了为什么官方文档要求每个 tool_result 也带上 "toolset_name": "computer"，并明确「缺少或与对应 tool_use 不一致时请求会被拒绝」。同时，batch 里**每一个** tool_use 块都必须有一个 tool_result；官方写明只回答第一块的 agent loop 会在下一轮撞 invalid_request_error。如果你的应用需要在有后果的动作前弹人工确认，确认点必须放在**每个 block 执行前**，因为一个 batch 可以单轮跑完好几步。

一个可选的往返优化：Claude 通常用 screenshot 结束一个 batch；若最后一块不是截图，可以在最后一个 result 上附加一个图像块，让它直接看到当前屏幕，省掉一次「再请求截图」的往返；也可以在系统提示里写 End each group of actions with a screenshot so you can verify the result before continuing.

## 四、坐标只有一套基准：你返回的那张截图像素

新工具集删掉 display_width_px / display_height_px 之后，坐标口径反而更简单也更硬：**所有 coordinate、start_coordinate、region 以及 cursor_position 的回传值，都位于你返回给模型的完整显示截图像素空间，原点在左上角**。API 不会替你缩放截图，超出模型图像限制的 tool_result 图像会被 validation error 拒绝。

由此推出三条实现纪律：

- 先缩小再发送，记住缩放系数；执行点击时把模型坐标按同一系数还原到真实屏幕。macOS Retina 的 device pixel ratio 为 2，例如 2560×1440 原生屏缩到 1280×720（系数 0.5），模型给出 [640, 360]，真实点击点是 [1280.0, 720.0]（本机复算）。也可以捕获时先缩小再返回，两种做法选其一，别两头都缩。
- zoom 不改变坐标基准。放大图只是给模型读小字用的，点击仍按完整截图的像素坐标报。
- 若同一请求还声明了 browser use 工具，两套工具各有各的坐标空间，用 toolset_name 区分同名成员（例如两边都有 screenshot 和 key），不能把浏览器坐标喂给桌面执行器。

## 五、截图缩放的两套官方上限与复算结果

两份官方材料在分辨率上限上互相印证：最佳实践页（2026-05-13）给出 Claude 4.6 家族长边 **1568 px**、总像素 **1.15 MP**，Opus 4.7 长边 **2576 px**、总像素 **3.75 MP**；工具集文档则把高分辨率档写成 **2576 px 长边 + 4784 视觉 token**（⌈width / 28⌉ × ⌈height / 28⌉，约 3.75 MP），早先模型仍是 1568 px / 约 1.15 MP。两张表对得上，但表述维度不同：一个按像素总面积，一个按 28 px 网格的视觉 token。

我用官方文档的 get_scale_factor 在本机复算了五组常见屏幕，视觉 token 用 math.ceil(w/28) * math.ceil(h/28) 独立算出：

| 原生分辨率 | 旧档 4.6（1568 / 1.15 MP）缩放后 | 旧档视觉 token | 高档 Opus 4.7+（2576 / 3.75 MP）缩放后 | 高档视觉 token |
|---|---|---|---|---|
| 1512×982 | 0.880070 → 1330×864 | 1488 | 1.000000 → 1512×982 | 1944 |
| 3456×2234（16 寸 Retina） | 0.385941 → 1333×862 | 1488 | 0.696927 → 2408×1556 | **4816（超 4784）** |
| 3840×2160（4K） | 0.372354 → 1429×804 | 1508 | 0.670833 → 2576×1449 | 4784 |
| 2560×1440（QHD） | 0.558532 → 1429×804 | 1508 | 1.000000 → 2560×1440 | 4784 |
| 1280×720 | 1.000000 → 1280×720 | 1196 | 1.000000 → 1280×720 | 1196 |

这里有一个只靠「3.75 MP」会踩的坑：3456×2234 按像素面积缩到 2408×1556（3,746,848 px，确实小于 3.75 MP），视觉 token 却是 ⌈2408/28⌉×⌈1556/28⌉ = 86×56 = 4816，比 4784 多 32 个。官方文档因此特别写明「高分辨率档按视觉 token 限额而不是像素总数来定尺寸」。复算也印证了 1280×720 的推荐值：921,600 px 约占 1.15 MP 的 80%，1196 个 token，两档都不越界。

另一个值得算的数是小目标：最佳实践页举例，3840×2160 原生画面上 16 px 的复选框，压到 1280×720 后只有 16 × 1280 / 3840 ≈ 5.33 px（复算）。这不是模型「看不懂复选框」，而是像素先被抹掉了；官方给的对策是 zoom 局部放大、使用 1080p/720p 起步分辨率、或增大被测 UI 的点击目标，并明确「给截图叠坐标网格」没有稳定收益。

## 六、安全边界：沙箱、提示注入与人对后果的确认

官方文档把 computer use 的风险定义为「不同于标准 API 功能，联网时进一步放大」，列出的防线是四条：用**权限最小化的专用虚拟机或容器**，防止直接系统攻击或误操作；避免让模型接触账户登录信息等敏感数据；把互联网访问限制在**域名白名单**；对有现实后果的动作要求人工确认，原文举的例子包括接受 cookies、完成金融交易、同意服务条款。

提示注入这一层，文档写得并不乐观：某些情况下模型会遵循网页或图像内容里的指令，即便与你的指令冲突；Anthropic 对模型做了抗注入训练，并在使用 computer use 时**自动运行分类器扫描工具返回内容（含截图）**，识别到疑似注入时引导模型先核实指令是否真来自用户。该额外防护可以联系支持关闭（例如无人值守场景），但关闭或保留都不替代前面四条隔离措施。产品里启用该功能时，官方还要求告知终端用户相关风险并取得同意。

数据边界方面，computer use 是客户端工具：截图、鼠标与键盘输入、会话文件都由你的环境捕获和存储，Anthropic 不存储这些内容，只在 API 调用中实时处理；官方标为 ZDR eligible。需要强调的是，这个「不存储」针对工具执行侧，API 请求本身仍受数据保留政策约束，且沙箱隔离要靠你自己搭。

为什么要把沙箱当硬前提？可以拿 OSWorld 论文（arXiv:2404.07972，2024 年发表）当历史参照：它构建了覆盖 Ubuntu、Windows、macOS 的 369 个真实桌面与网页任务，当时人类完成率超过 **72.36%**，最好的模型只有 **12.24%**，主要失分在 GUI 定位与操作知识。这是 2024 年的基线，不是 2026 年模型能力结论，但它说明「让模型在真实桌面上自由点击」本身就该被关在可被重置的容器里。

## 七、Troubleshooting：六条真实报错与拒绝的修法

下面六条均为官方文档明确写出的错误文本或拒绝条件；括号内标明哪些在本机复现脚本里跑出了同样的结果。

1. **invalid_request_error（旧字段残留）**：入口里保留了 name / display_width_px / display_height_px / display_number / enable_zoom 任一项。修法：只留 type: "computer_toolset_20260801"，把缩放逻辑移进自己的截图与坐标映射代码，把 zoom 开关移进 configs。（5 个字段清单已在本机脚本逐项核对。）

2. **invalid_request_error（batch 有未回答块）**：agent loop 只读了第一个 tool_use 块，剩余块没有 tool_result。修法：遍历 response.content 的全部块，逐块构造结果；若暂时不支持 batch，可在 tool_choice 设 disable_parallel_tool_use: true 把每轮压到一个动作。（本机对照：3 块只回答 2 块即判拒绝。）

3. **400（fine-grained-tool-streaming-2025-05-14 与新工具集同用）**：迁移时没删旧流式 beta 头。修法：删该 header，改在需要细粒度流式输出的用户自定义工具上设 "eager_input_streaming": true；不设也不会报错，只是关闭细粒度流式。

4. **请求被拒（tool_result 缺 toolset_name 或与 tool_use 不一致）**：只回了 tool_use_id 和 content。修法：每个成员结果都补 "toolset_name": "computer"，内容只能用 text 与 image 两类块。

5. **Error: Failed to capture screenshot. Display may be locked or unavailable.**：官方给出的截图失败示例，同结构也适用于坐标越界或动作无法运行。修法：返回 is_error: true 与错误描述，并按 batch 规则给后续块补 Not executed: an earlier computer action in this turn failed.；先检查虚拟显示是否锁定、是否可访问。（本机三块 batch 复现了「首错停止 + 固定停止文本」的返回形态。）

6. **Unknown or unimplemented member: {name}**：官方处理函数对未实现成员的示例报错；声明了默认全开的 17 个成员却没有实现 zoom 时尤其常见。修法：在 configs 里关掉没实现的成员并返回 is_error: true，不要留着让它反复被调用。另有一类 **validation error**：screenshot / zoom 的 tool_result 图像超过模型上限，修法见第五节。

还有一个不抛错但会静默失效的坑：key 处理器忽略 repeat 字段。它不会报错，只会把 repeat: 50 按一次键执行；上线前要用一个可计数场景验证连按次数。

## 八、从 computer_20251124 迁移的十步检查表

官方迁移清单可以压成十条逐项打勾的顺序，前五条改请求与分发，后五条改运行与安全：

1. 删 anthropic-beta: computer-use-2025-11-24 / computer-use-2025-01-24，从 beta 命名空间改走标准 Messages API。

2. tools 入口换成 {"type": "computer_toolset_20260801"}，删 5 个旧参数。

3. 决定 zoom 去留：不实现就在 configs 关掉，实现则保留默认开启。

4. agent loop 遍历每轮全部 tool_use 块，按 (toolset_name, name) 分发，不再读 input.action。

5. 顺序执行、首错即停，给后续块回固定停止文本；每块都补齐 tool_result。

6. 每个 tool_result 回传 "toolset_name": "computer"，内容只用 text 和 image。

7. key 处理器支持 repeat 1–100；hold_key / wait 的 duration 上限 300 秒。

8. 自己缩放截图到模型限额（按视觉 token 而非仅按像素总数），并保留系数把坐标还原。

9. 入口级 defer_loading 移入 configs 按成员设置；不要把 computer_toolset_20260801 与 computer_20251124 或另一个名为 computer 的工具放同一请求。

10. 删 fine-grained-tool-streaming-2025-05-14，改用 eager_input_streaming；同时把沙箱、域名白名单、人工确认点按第六节补齐。

## 九、FAQ

**Q：旧版 computer_20250124 / computer_20251124 代码是不是立刻就不能用了？**

A：不是。官方文档写明这两版在各自对应模型上无需更改即可继续运行；只有当你要换到只接受 computer_toolset_20260801 的模型（文档举例 Claude Opus 5.6）时，才必须按第八节升级。

**Q：为什么我照着旧教程传了 display_width_px: 1024，请求直接报 invalid_request_error？**

A：新工具集不接受显示尺寸参数，官方列明的五个被拒字段就包括它。坐标基准现在是「你返回的那张截图的像素空间」，缩放与反向映射全部由你的应用完成，不再由入口参数声明。

**Q：一个 batch 里第 2 个动作失败，第 3 个还能继续执行吗？**

A：不能，也不应该。官方要求按顺序执行并在首次失败时停止，因为后面的动作通常依赖前面的状态；第 3 块不执行，但仍要返回 is_error: true 和固定文本 Not executed: an earlier computer action in this turn failed.，否则整轮会因未回答块被拒。

**Q：zoom 返回的是局部放大图，点击坐标是不是要按放大图换算？**

A：不是。zoom 只改变模型看到的画面，不改变坐标空间；模型之后给出的坐标仍基于完整显示截图。你只需要维护「完整截图 → 真实屏幕」这一层缩放系数。

**Q：声明 17 个成员会不会很贵？可以只开需要的几个吗？**

A：默认全量成员定义约增加 4,500 个输入 token（Sonnet 5 约 4,590，其他约 4,520），截图与放大图另按图像输入计费。可以按成员在 configs 里设 enabled: false 或 defer_loading: true；仅关掉 zoom 约省 410 个输入 token。

## 十、取证边界与下一步

本文所有接口字段、参数范围、阈值与错误文本均来自上述两份官方材料，未调用模型 API、未连接真实桌面；第四、五、七节的数值与分发结果来自本机 tmp/cu-probe-1223.py 的算术与伪代码复现，已在表内与段落中逐处标注「复算」「本机复现」。模型 token 成本与具体可用模型清单随官方更新变化，上线前建议回到 [官方 computer use 工具文档](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool) 与 [最佳实践页](https://claude.com/resources/articles/best-practices-for-computer-and-browser-use-with-claude) 复核；结构化输出的合同层可接着读 [strict 模式关键字边界：三家 SDK 的六个真实报错与改法](https://yaohehe.github.io/2026-12-22-strict-sdk.html)，工具定义缓存计费见 [Prompt Caching 价签与断点落位](https://yaohehe.github.io/2026-12-22-prompt-caching-125.html)，推理侧预算见 [speculative decoding 接受率：六个静默结论](https://yaohehe.github.io/2026-12-21-speculative-decoding.html)。

写这套接线层时，真正容易出错的不是某个动作的参数，而是三处默认值的错位：action 搬了家、zoom 默认开了、截图不再自动缩。把这三处当成契约而不是语法糖，batch 与坐标的其余问题基本都能在本地先测出来。
