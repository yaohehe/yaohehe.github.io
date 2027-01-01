---
title: "T3 Code 权限模式与 maxRuntimeMode 上限：四层判定实测"
lang: zh-Hans
slug: 2027-01-02-t3-code-maxruntimemode
published: 2027-01-02
html_url: https://yaohehe.github.io/2027-01-02-t3-code-maxruntimemode.html
kind: technical
tags: [T3Code, 权限模式, 托管策略]
has_affiliate_links: false
---

*T3 Code 权限判定四层链路 · 依据本文步骤自绘示意图*

跨设备控制 AI 编程代理时，最容易误判的不是「哪个工具会被批准」，而是「谁决定这一档权限能开到多大」。T3 [Code](https://yaohehe.github.io/2026-09-29-2026-6-clean-code-ai-engineering.html) 把编码代理跑在本机，让手机、网页与另一台桌面通过同一个界面发起和审批任务；它的权限并不是单一开关，而是四层依次收窄的判定：**新线程默认档 → provider 能力回落 → 托管上限 → 客户端与远程可达性**。我实际按官方四份用户文档与七份上游源码，在本机用 Python 复现了这套判定矩阵（规则模型复现，依据源码逻辑逐条转写，非 T3 Code 客户端黑盒实测），把 20 组 provider 回落、36 组可达性组合和 5 条真实报错逐项跑出来。本文是纯技术拆解，不含任何联盟推广链接。

**TL;DR**：默认档是 Full access 而不是 Supervised；provider 不认识当前档会静默退回 Supervised；托管上限既会夹住用户保存的默认档，也会在重启后恢复旧线程时直接拒绝回合；clients 不含 remote 会禁掉一切机外配对，而单独设 connect: false 并不会阻止 0.0.0.0 监听。

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 第一层：新线程默认档是 Full access，四档有明确秩

官方文档 [Permission modes](https://github.com/pingdotgg/t3code/blob/main/docs/user/permission-modes.md) 列出四档：**Supervised**（命令与文件改动都要批准）、**Auto-accept edits**（自动批准文件编辑，命令仍可能询问）、**Auto**（由 provider 自动审阅常规动作、风险动作询问）、**Full access**（命令与编辑都不弹审批）。同一文档明确写：新线程默认权限在 Settings → Threads → New threads → Permissions 配置，默认是 **Full access**，项目可以覆盖。

这不是文档措辞问题，源码把四档写成了有序秩：[providerPolicy.ts](https://github.com/pingdotgg/t3code/blob/main/packages/contracts/src/providerPolicy.ts) 中 RUNTIME_MODE_RANK 依次为 approval-required: 0、auto-accept-edits: 1、auto: 2、full-access: 3，DEFAULT_RUNTIME_MODE = "full-access"。isRuntimeModeAbove(mode, ceiling) 只做秩比较，上限缺省时全放行。我实际复现的 4×5 上限矩阵里，上限设为 auto-accept-edits 时 auto 与 full-access 判超档，其余两档不超；上限为 approval-required 时只有最低档能通过。

这一点和站内两篇 [Claude Code](https://yaohehe.github.io/2026-12-30-claude-code-pretooluse.html) 权限文章恰好互补：[Claude Code 权限规则优先级](https://yaohehe.github.io/2026-12-27-claude-code-deny-ask-allow-15.html) 答的是同一产品内 allow/deny/ask 谁先命中，[PreToolUse 钩子与托管策略](https://yaohehe.github.io/2026-12-30-claude-code-pretooluse.html) 答的是单产品审批链谁说了算；本篇问的是跨设备控制面给线程发哪一档、以及这一档到执行前会被改几次。

## 第二层：provider 不支持时静默回落到 Supervised

[RuntimePolicy.ts](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/orchestration-v2/RuntimePolicy.ts) 的 providerRuntimeMode(runtimeMode, supportedRuntimeModes) 是三分支：支持列表为 undefined、空数组，或包含请求的档位时原样放行；否则一律返回 "approval-required"。注意这里没有日志、没有报错、也没有把回落原因回传客户端。

我实际跑了 5 种支持列表 × 4 档共 20 组模型用例，共 6 组发生回落：

- supported = ["approval-required"]：另外三档全部落到 Supervised（3 组）。
- supported = ["full-access"]：只有 auto 与 auto-accept-edits 回落（2 组）。
- supported = ["auto", "auto-accept-edits"]：只有 full-access 回落（1 组）。

官方文档的 Provider differences 一节给出了同样的行为清单，但落点各异：Kiro 只支持 Supervised 与 Full access，其余档回落；fx 与 Muse Code 没有 Auto-accept edits；Grok Build 的 Supervised 行为等同 Auto；GitHub Copilot 在每一档都会不询问地读工作区文件并运行它认定的只读命令；[Claude](https://yaohehe.github.io/2026-10-18-gemini-cli-064-vs-claude-code-21302.html) 即使在 Full access 也可能阻止危险命令或发起询问，回复审批消息等于带反馈拒绝；Antigravity 在 Full access 仍可能弹原生审批。也就是说，**界面上那一档是请求值，不等于 provider 真正收到的执行值**。

## 第三层：托管上限 maxRuntimeMode 的两处拦截

管理员策略 [Managed policy](https://github.com/pingdotgg/t3code/blob/main/docs/user/managed-policy.md) 的 limits.maxRuntimeMode 给所有线程设天花板，官方示例把它压到 auto-accept-edits。源码里它不止在「新建/切换」时生效，还会在两个不同位置拦截：

- **派发前**：RuntimePolicy.layerFromProjectStore 在 resolve() 开头调用 refuseAboveCeiling，超档直接 Effect.fail(new RuntimePolicyAboveCeilingError(...))。消息模板由 [contracts-managedPolicy.ts](https://github.com/pingdotgg/t3code/blob/main/packages/contracts/src/managedPolicy.ts) 的 managedRuntimeModeCeilingMessage 给出：Example Corp limits threads to Auto-accept edits. Switch this thread's mode to continue. 源码注释点明这个 catch 针对的是「重启后恢复、线程模式早于策略」的旧线程。
- **用户默认档被夹住**：[managedSettings.ts](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/policy/managedSettings.ts) 的 clampDefaultRuntimeModes 会在用户全局默认档或某个项目的 projectSettingsOverrides 高于上限时，把有效默认档与越线项目覆盖都改成上限；**用户存储的原值保持不动，策略移除后自动回来**，而已有线程不降档、只是回合被拒。我实际复现了四组：存 full-access、上限 auto-accept-edits → 有效默认档 auto-accept-edits；存 auto 加项目覆盖 p1: full-access → p1 被单独夹到上限、全局仍是 auto；无上限则原样不变。

同一份契约还提供 clampManagedRuntimeMode(summary, mode, modes)：在允许的档位里取最宽的一档，用于把线程切换降到上限，而不是直接报错。

## 第四层：clients 与 connect 不是同一道闸

这一层最容易凭直觉写错。[ManagedPolicy.ts](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/policy/ManagedPolicy.ts) 的 summarizeLimits 会把 connect: false 写进客户端可见摘要，条件却是 allowsConnect({ document })；而 [managedLimits.ts](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/policy/managedLimits.ts) 中真正决定服务端能不能监听外部地址的是另一个函数 checkServerReachability，它只调用 allowsRemoteClients，即看 clients 是否含 remote。

三个映射关系是源码逐字给出的：CLIENT_AUTH_POLICY 把 desktop 映到 desktop-managed-local、local-browser 映到 loopback-browser、remote 映到 remote-reachable；allowsAuthPolicy 规定任何策略文件都排除 unsafe-no-auth；allowsConnect = limits.connect !== false && allowsRemoteClients。我实际跑了 4 种 clients × 4 种 authPolicy，以及 3 种策略 × 4 种 authPolicy × 3 种监听组合共 36 组，得到 14 组拒绝，其中三条反直觉：

- clients 省略 remote（例如 ["desktop", "local-browser"]）→ allowsRemoteClients 与 allowsConnect 同时为假，0.0.0.0 监听、Tailscale Serve 与 T3 Connect 全部被拒，服务端只绑定到 loopback 字面量。
- 仅设 connect: false 而不限 clients → allowsConnect 为假，摘要显示 connect: false，但 allowsRemoteClients 仍为真，所以 checkServerReachability 对 0.0.0.0 仍然放行。这条差异来自两份源码的分工：connect 关的是 T3 Connect 账号中继与解绑，clients 才管机外客户端准入。想真正封住局域网配对，必须把 remote 从 clients 拿掉。
- 任何策略文件（哪怕只写 organization）都会让 unsafe-no-auth 变成 false，拒绝消息固定为 Example Corp's policy does not allow running without authentication.

拒绝文案同样统一由 ManagedPolicyRefusedError.message 拼出，形如 Example Corp's policy does not allow remote clients, so the server cannot listen on 0.0.0.0.。并且 checkServerReachability 在绑定之前执行，注释明确写着「被拒的配置从不监听，哪怕只监听一瞬」。

## 策略失效即拒绝启动：fail-closed 的五条边界

[文档](https://github.com/pingdotgg/t3code/blob/main/docs/user/managed-policy.md) 与 ManagedPolicy.ts、contracts-managedPolicy.ts 一致把「看得出被托管但实际没管住」当成事故，因此宁可不启动：

- **只读一次**：策略在启动时加载，改完必须重启桌面端或跑 t3 service restart；t3 policy show 会用 SHA-256 摘要前 12 位作指纹，同时报告正在运行的服务是否加载了当前策略。
- **双源冲突**：同一台机器同时存在原生策略（macOS 配置描述文件 / Windows GPO 或注册表）与策略文件，T3 Code 拒绝启动。
- **未知键拒绝**：ManagedPolicyDocument 用 Schema.Struct 且拒绝多余属性，注释写明「这个版本不认识的新版本键可能是一条它执行不了的约束」。我实际复现的 6 组文档校验里，多一个 unknownFutureKey、schemaVersion: 2、以及 remote 与 limits 共存三组均判无效。
- **远程指针的退路**：remote 指向 Ed25519 签名的 JWT，本地指针不能同时带 settings 或 limits；下载失败时用上次成功的副本，没有副本则拒绝启动。文档给了一个 "required": false 的逃生门，但直言副本存在用户主目录，用户删副本并阻断 URL 即可绕过，安全管控场景不要开。
- **校验先行**：t3 policy check  在文件不存在时报 No policy file at .（源码 cli/policy.ts），而不是「未配置策略」。

## 布尔限额与退役设置：只有显式 false 才限制

deniedBy 对 webhookTasks、telemetry、previewTunnel、worktreeLayoutCommands 四项只检查 === false；我实际跑了 None / True / False 三档，前两档全部返回 None（不限制），只有显式 false 才返回组织名。契约注释还限定 telemetry 只能关掉产品分析、不能强制打开。

withRetiredSettings 负责把退役设置迁移成限额：若 linkedEnvironmentsEnabled 或 mcpGatewayEnabled 被 locked: true, value: false 锁死，会分别映射为 limits.linkedEnvironments: false 与 limits.mcpGateway: false；simlockDeviceHostsEnabled 锁死则映射成 { value: [], locked: true }。我实际复现了三组合并：当文档里已有显式 limits.linkedEnvironments: true，展开写法里 ...document.limits 在后，**显式限额覆盖由退役设置推导出的 false**；而 locked: false 的退役设置不产生任何限制。

makeManagedSettings 的校验还列出多条会令策略失效的写法：锁定路径可被另一路径覆盖时要求一起锁；非锁定默认项若往记录里「新增用户删不掉的条目」会被拒（应改为锁）；策略里含凭据直接报 a managed setting holds a credential, which every user can read in the policy; deploy credentials another way；defaultRuntimeMode 高于上限报 "defaultRuntimeMode" is above "limits.maxRuntimeMode"。

## 远程访问与外挂客户端：作用域不是项目隔离

权限档之外，还有一层「谁可以连进来、连进来能碰到什么」。[Outside agents](https://github.com/pingdotgg/t3code/blob/main/docs/user/outside-agents.md) 原文写得很直白：**A project ID selects a target without restricting access to it**——授权的外部客户端凭项目 ID 选目标，但它拿到的是整个环境权限，不是项目级沙箱；文档因此要求只授权应当看到整个环境的客户端。外部登录态有效期 **30 天**；t3_thread_launch 要带唯一 clientRequestId，回复丢失时在同一会话同一环境里先 t3_thread_list 再用原 ID 与 projectId 恢复（Scratch 改用 allProjects: true），外部代理不会被自动唤醒。

[Remote access](https://github.com/pingdotgg/t3code/blob/main/docs/user/remote-access.md) 给出的时限与边界同样是可核对的数字：新设备批准码 **10 分钟**；局域网配对 **30 天无活动**后需重新配对；访客链接 **24 小时**且无需登录，访客能看到消息、文件、推理与命令输出，但不能浏览工作区也不能回答审批；免费 T3 Connect 可连 **3 台**主机、Pro **10 台**、Premier **100 台**；电脑前进行中时手机完成通知最多压 **2 分钟**，审批与问题立即提醒；首次流式浏览器标签页下载约 **120 MB** Chromium；无项目线程迁移上限 **10,000 条目 / 50 MiB**。文档还特别提醒：**即使开了 T3 Connect，自动发现的局域网路由仍可能走未加密 HTTP**，不可信网络要关掉 Network access 或把后台服务绑到 loopback。

## Git push hooks：Full access 之下的逐次确认

[Permission modes](https://github.com/pingdotgg/t3code/blob/main/docs/user/permission-modes.md) 有一节专讲 push 钩子：低于 Full access 的线程通过内置 PR 工具推送、且会触发本地 pre-push、reference-transaction 或 hook..command 时，T3 Code 每次都弹确认，列出分支与钩子文件/命令；**没有 always allow，Plan mode 同样会弹**。拒绝即取消推送；无法展示该提示的 provider 会不运行钩子直接推送并告知代理；而直接执行 git push 或 gh pr create 走的是 provider 常规命令审批规则，不进这条钩子分支。契约 providerPolicy.ts 还保留 ProviderApprovalPushHooks 结构，把 branch、files、commands 分开传给客户端。

## Troubleshooting：五个真实报错与定位

以下报错均逐字取自上游源码，按现象定位而非猜配置：

- Example Corp limits threads to Auto-accept edits. Switch this thread's mode to continue. —— RuntimePolicyAboveCeilingError。多见于策略后装、重启后恢复旧线程；不能靠续跑绕过，必须把线程模式降到上限（clampManagedRuntimeMode 的用途）。
- Example Corp's policy does not allow remote clients, so the server cannot listen on 0.0.0.0. —— ManagedPolicyRefusedError 经 checkServerReachability 在绑定前抛出；把 T3CODE_HOST 改为 127.0.0.1，或把 remote 加回 limits.clients。
- Example Corp's policy does not allow running without authentication. —— 任何策略文件都禁用 unsafe-no-auth；检查是否用无鉴权模式启动。
- "defaultRuntimeMode" is above "limits.maxRuntimeMode" —— makeManagedSettings 在启动期判无效并拒绝服务；把策略里的默认档降到上限，或抬高 maxRuntimeMode。
- a managed setting holds a credential, which every user can read in the policy; deploy credentials another way —— 策略文件对所有本地用户可读，凭据必须走别的分发通道（如服务端环境变量）。

另有一条容易误判的非报错：t3 policy check 传入不存在的路径报 No policy file at .，这是校验器对用户草稿的提示，不代表机器上没有生效策略；查已安装策略用 t3 policy show。

## 可落地的六条核对清单

- 先把新线程默认档按威胁模型设好：它默认是 Full access，不低于 Supervised 的任意档都要有对应审批布局。
- 给 provider 配上限前先看 supportedRuntimeModes：不认识高档会静默退到 Supervised，别把「没弹窗」当成「放行了」。
- 管机外访问用 limits.clients 去掉 remote，不要只写 connect: false；单关 Connect 仍可绑 0.0.0.0。
- 策略部署前跑 t3 policy check，部署后重启并跑 t3 policy show 核指纹。
- 远程配对与访客链接按 30 天 / 24 小时做定期回收；不可信网络禁自动局域网明文路由。
- 期望代理在 push 前触发钩子时，确认线程档位低于 Full access，且 provider 能展示钩子审批。

## FAQ

**Q：T3 Code 新线程默认不是 Supervised 吗？**

A：不是。官方文档与 providerPolicy.ts 都把 full-access 定为默认（DEFAULT_RUNTIME_MODE = "full-access"），只有管理员策略或项目设置能改默认档；托管策略的 limits.maxRuntimeMode 也能把它夹到更低。

**Q：我把 connect 设为 false，为什么服务仍在监听 0.0.0.0？**

A：allowsConnect 与 allowsRemoteClients 是两套判据。checkServerReachability 只看后者，也就是 limits.clients 是否包含 remote；connect: false 关的是 T3 Connect 账号中继。要禁机外监听必须从 clients 里移除 remote。

**Q：策略把上限调低后，已经在跑的线程会立刻降档吗？**

A：不会。clampDefaultRuntimeModes 只改有效默认档与项目覆盖，用户存储值与已有线程模式都不动；超档线程在下一回合派发时被 refuseAboveCeiling 拒绝，提示切换模式。

**Q：我能在托管策略里塞 API Key 或 token 吗？**

A：不能。makeManagedSettings 会把含凭据的策略判为 Invalid 并让服务拒绝启动，因为策略文件对所有本机用户可读。凭据请用服务端环境变量或独立秘密存储。

## 本文的取证边界

本文所有版本号、字段、报错与时限取自 2027-01-02 抓取的 T3 Code 官方四份文档与七份 main 分支源码：docs/user/permission-modes.md、docs/user/managed-policy.md、docs/user/outside-agents.md、docs/user/remote-access.md，packages/contracts/src/providerPolicy.ts、packages/contracts/src/managedPolicy.ts、apps/server/src/orchestration-v2/RuntimePolicy.ts、apps/server/src/policy/ManagedPolicy.ts、apps/server/src/policy/managedLimits.ts、apps/server/src/policy/managedSettings.ts、apps/server/src/cli/policy.ts。本机复现脚本为 tmp/t3-0102/probe.py，是依源码逻辑转写的规则模型，**不是 T3 Code 客户端黑盒实测**，也未连接任何 provider 账号或真实代理；线上版本与 main 分支若有差异，以实际安装版本的 t3 policy show 与源码为准。
