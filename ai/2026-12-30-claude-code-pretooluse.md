---
title: "Claude Code 托管策略与 PreToolUse 钩子：团队审批边界谁说了算"
lang: zh-Hans
slug: 2026-12-30-claude-code-pretooluse
published: 2026-12-30
html_url: https://yaohehe.github.io/2026-12-30-claude-code-pretooluse.html
kind: technical
tags: [Claude Code, 团队安全, PreToolUse]
has_affiliate_links: false
---

团队落地 Claude Code 时，最常见的问题不是「怎么让 AI 少问几句」，而是「这次 Bash 调用到底是谁放行的」。管理员写了托管策略，开发者在项目里加了 allow，钩子又返回了一次 allow，最后调用却仍然被拦；或者反过来，管理员以为禁掉了某个文件，脚本却照样读到了。我在本机用 CPython 3.13.14 按官方文档写了 23 组规则模型用例，逐层核对后确认：审批权不在某一个文件里，而在**策略来源、工具调用钩子、凭据与会话表面**三层之间按各自规则分配，且三层的「谁优先」方向并不一致。本文只讨论这几层的判定顺序与失效边界，不提供任何绕过手段；本机未安装 claude CLI，所有客户端行为均来自截至发稿的官方页面，规则模型是依据这些页面写的本地复现，不是真实客户端黑盒实测。

*团队审批的三层判定链 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 第一层：托管策略的四条来源与默认 first-wins

先看「谁能写规则」。官方《Deploy managed settings》把托管来源按优先级排成四档：远端设置（claude.ai 管理台或 Claude apps gateway）、MDM 或系统级策略（macOS com.anthropic.claudecode plist、Windows HKLM\SOFTWARE\Policies\ClaudeCode）、系统目录文件（managed-settings.json 及 managed-settings.d/*.json）、最后是 Windows 用户可写的 HKCU\SOFTWARE\Policies\ClaudeCode。文件位置按系统区分：macOS 在 /Library/Application Support/ClaudeCode/，Linux 与 WSL 在 /etc/claude-code/，Windows 在 C:\Program Files\ClaudeCode\；旧路径 C:\ProgramData\ClaudeCode\managed-settings.json 已不再读取。

读它们的时机也不同：远端在启动时拉取并每小时轮询一次；MDM 与 HKLM 在启动时读取并每 30 分钟查变更；文件在启动时读取并在文件变化时重载。这意味着改完文件立刻生效、改完管理台却要等下一轮轮询，两者混用时会出现「同一条策略在不同机器上新旧不一」的中间态。

关键坑在默认组合方式。官方默认 managedSourcesBehavior: "first-wins"：Claude Code 只采用**排名最高且至少带一个策略键**的那个来源，其余来源整份忽略，而且**不给警告**；status 只会列出选中的那一个，v2.1.242 起才在 Skipped sources 里点名被跳过的来源。于是管理员在管理台放了一条 permissions.defaultMode，又在文件里写了 permissions.deny 与 disableBypassPermissionsMode，文件那一份在默认模式下根本没进策略。反过来，文件里写 permissions.defaultMode: "bypassPermissions" 也不会被远端的一条 default 覆盖，因为 first-wins 是按来源选，不是按单键合并。

不过有两类键会在 first-wins 下跨来源生效：一是安全锁，例如 allowManagedDomainsOnly、allowManagedMcpServersOnly、sandbox.filesystem.disabled，任一管理来源为 true 就把锁打开；二是 env，按变量逐个合并，高优先级来源定义了的变量归它，没定义的由低优先级管理来源补齐。我的模拟器里，远端设 env: {"A": "1"}、文件设 env: {"A": "9", "B": "2"} 且默认 permissions.defaultMode 为 default、文件为 bypassPermissions，结果是 env = {"A": "1", "B": "2"}、模式仍是 default——同一份文件里不同键的下场完全相反。

## 合并模式不是「全都叠加」：五类键的合并规则

要让多份管理来源一起生效，必须在**排名最高的那份来源**里显式设置 managedSourcesBehavior: "merge"（v2.1.242 起可用），且官方提醒只在所有低排名来源都由管理员控制时才开启。用户可写的 HKCU 注册表始终不参与合并。

合并也不是简单求并集。按官方的分类表：列表类（permissions.allow、permissions.deny、hooks、sandbox.network.allowedDomains 等）合并条目并去重；锁类（allowManagedHooksOnly、permissions.disableBypassPermissionsMode 等）取最严格值，但较松的值只在最高排名来源中生效；限制型白名单（availableModels、allowedMcpServers、strictKnownMarketplaces 等）整份取自最高排名且定义了它的来源，不吸收下层条目；modelPicker、permissions.defaultMode 与 apiKeyHelper 等凭据助手只认最高排名来源，即便它没设也不往下找；env 则按变量逐个由最高优先级来源补齐；登录键（forceLoginOrgUUID、forceLoginMethod 与网关登录键）无论哪种模式都优先取自 MDM 或文件，排在远端之前。

还有一层「父进程策略」：parentSettingsBehavior 默认为忽略，只有设为 "merge" 时，IDE、Claude Desktop 或 Agent SDK 这类宿主传入的 managedSettings 才会与管理员来源合并，且仅保留收紧型的值；若没开 allowManaged*Only 锁，宿主给的 allow 规则仍会放行。

## 严格值反向越级：下层可以比托管更严

「托管压过一切」只在单键比较时成立。官方《Settings files and precedence》列出了一组安全敏感键，下层更严的值会**反向压过**管理端的宽松值。例如 disableClaudeAiConnectors: true、disableRemoteControl: true（v2.1.339 起）、isolatePeerMachines: true、permissions.blockReadsOutsideWorkingDirectories: true（v2.1.257 起）、permissions.blockWritesOutsideWorkingDirectories: true（v2.1.314 起），任意范围都可以把托管端的 false 顶掉；permissions.denyInsteadOfPrompting: true（v2.1.319 起）与 autoMode.classifyAllShell: true 可由用户设置或 --settings 顶掉托管 false；maxEffortLevel 则取所有范围里最低的上限，开发者自己设得更低时连 --settings 都不能把它抬回去。

这条规则的实务含义很直接：把托管策略当成「最大宽松度上限」，而不是「唯一真相」。审计时若只看管理台显示 false 就断定连接器开启，会漏掉项目或用户目录里的一行 true。我的模拟器里托管 disableClaudeAiConnectors: false、项目范围给 true，有效值判为 true，并记录一次越级。

## 解析失败时谁兜底：fail-closed 与三处例外

配置写坏时的表现同样分层。官方明确：托管设置文件、drop-in 文件、MDM plist 或 HKLM 注册表值只要存在且无法解析成 JSON 对象，Claude Code **拒绝启动**并报出来源名，哪怕另一个管理来源递送了完全有效的策略也不能兜底；相对地，文件不存在属正常，空文件等价于 {}，用户可写的 HKCU 值损坏**永不阻断启动**，只在 /status 与 claude doctor 里给一条通知。同一条「不可解析」落在不同来源，结果一个是拒绝启动、一个是提示了事。

单键层面还有 fail-closed：allowManagedPermissionRulesOnly、disableAutoMode、skipDangerousModePermissionPrompt 这类只有单一收紧值的键，值不可读时按收紧值处理；permissions.defaultMode 不可读时按 default 处理；v2.1.282 起，若 permissions.deny 或 ask 列表整体不可读，Claude Code 会**扣留** allow 与 additionalDirectories，避免「授权先到、限制没到」。相对地，部署侧一个带引号的 disableAllHooks: "true" 会被丢弃并警告，因为强行生效会连管理员自己的钩子一起卸掉。

托管策略也有明确的治理边界：开发者若拥有本机管理员权限就能改掉管理端文件，所以 MDM 要按周期重部署；远端缓存可被本地编辑；用仓库里的 Console API key 启动会话可能丢失 server-managed settings；托管设置只约束 Claude Code，不约束用 API 的其他工具；即使开了 allowManagedPermissionRulesOnly，开发者仍可加 WebFetch(domain:...) 放行规则（要用 allowManagedDomainsOnly: true 才能挡住），而用户或 --settings 里的 Edit 规则无法被彻底锁死。

## 第二层：PreToolUse 钩子的四态与否决顺序

「规则放行」之后，工具调用还要过钩子这一关。官方《Hooks reference》写明，PreToolUse 与其他事件不同，不用顶层 decision，而是返回 hookSpecificOutput.permissionDecision，共四种结果：allow 跳过权限提示，deny 阻止调用，ask 弹确认，defer 结束本轮（要求 -p 非交互模式，稍后可恢复）。多个钩子给出不同结论时，优先级固定为 **deny > defer > ask > allow**；命令钩子以退出码 2 阻止时，按 deny 处理，stderr 文本作为拒绝理由回传给 Claude。

这里最容易误判的是 allow 的权力边界。官方列出四类它跳不过的情况：任何权限模式都不会自动放行的动作、网络路径读取、Agent SDK 应用标为 always_ask 的工具（除非权限模式本身批准），以及 AskUserQuestion 与 ExitPlanMode 必须配合 updatedInput 才能用 allow。更关键的一句在原文里：**deny 与 ask 规则无论钩子返回什么都会被评估**——也就是说钩子返回 allow 并不能盖过 permissions.deny。我的模拟器里，「钩子 allow + 命中 deny 规则」判为 deny，「钩子 allow + 网络路径读」判为弹确认。

updatedInput 是另一处反直觉点：钩子替换整个输入对象后，权限规则是拿**替换后的输入**重新评估的，因此改输入并不能绕开规则；在 auto 模式下，如果分类器只审过原输入，改动后的调用会被拒绝并附带原文 a hook changed this call's input after auto mode reviewed it，Claude 重发同一改动后，钩子再返回的 updatedInput 会被丢弃，只执行已审过的版本。

钩子本身也受托管约束：allowManagedHooksOnly 会拦掉用户、项目、本地与插件钩子（管理端 enabledPlugins 强制启用的插件豁免）；disableAllHooks 无法禁用来自托管策略的钩子，只有管理端自己的 disableAllHooks 能关。HTTP 钩子另有 allowedHttpHookUrls 与 httpHookAllowedEnvVars 两道白名单。

## ConfigChange 能拦什么、拦不住什么

团队常用 ConfigChange 钩子审计配置改动，但它的否决权只覆盖一部分来源。官方按 source 分成五类：user_settings、project_settings、local_settings、policy_settings、skills。前三类和 skills 发生文件改动时，钩子可用退出码 2 或 decision: "block" 阻止随后的重载；但**policy_settings 的阻断决定会被忽略**，钩子仍会触发以便记录，企业托管设置始终生效；服务端托管设置到达或刷新时，根本不触发 ConfigChange。

同一会话里通过「Yes, and don't ask again」、/permissions 或 /model 保存的规则也不触发钩子（另一个已打开的会话加载同一文件时会触发）。真要撤销一次已生效的配置改动，官方给的动作是「在磁盘上还原并重启每个运行中的会话」，而不是指望钩子回滚。

## 第三层：凭据存哪儿、七级认证谁优先

审批链的末端是「这次调用以谁的身份执行」。官方《Authentication》给出的存储位置按系统分：macOS 用加密 Keychain，Keychain 写入被拒（如 SSH 会话中锁住）时退到 ~/.claude/.credentials.json 且权限 0600；Linux 同样是该 0600 文件；Windows 是 %USERPROFILE%\.claude\.credentials.json，继承用户配置目录的访问控制。设置 CLAUDE_CONFIG_DIR 会同时改变凭据文件路径与 macOS Keychain 条目的键，因此换目录就等于换一份登录。

认证来源有七级顺序：云提供方环境变量（CLAUDE_CODE_USE_BEDROCK / VERTEX / FOUNDRY）> ANTHROPIC_AUTH_TOKEN > ANTHROPIC_API_KEY > apiKeyHelper 输出 > CLAUDE_CODE_OAUTH_TOKEN > ant 的 profile 与联邦凭据 > /login 的订阅 OAuth。若会话经 Claude apps gateway 登录，网关令牌整体替代这七级。apiKeyHelper 超过 10 秒会提示慢脚本，脚本报错、超时或空输出会让请求以 Your apiKeyHelper script is failing within three attempts. 失败。

托管登录限制会反过来切断其中三类凭据：设了 forceLoginMethod 或 forceLoginOrgUUID 时，用 ANTHROPIC_API_KEY、ANTHROPIC_AUTH_TOKEN 或 apiKeyHelper 认证的会话在启动阶段就被拦；云提供方会话只在同时带着上述凭据或旧的 Console API key 时才受影响。官方同时提醒，forceLoginMethod 不能靠 claudeai 或 console 值挡住交互式 /login 登录屏，forceLoginOrgUUID 也不检查网关登录。

## 云会话与本地设备不是同一套策略

同一条托管策略，在本地终端和云会话里走的是两条路。官方《Settings files and precedence》写明：Anthropic 托管环境的云会话**不读设备上的 MDM 文件或 managed-settings.json**，只吃 server-managed settings；自托管运行环境才额外读 runner 镜像里的 managed settings 文件，且默认仅在 server-managed 没有递送策略键时生效。云线程里仓库的 .claude/settings.json 权限规则、钩子与 env 同样不生效；单仓库启动的云会话才读共享项目设置，多仓库会话只读各仓库的 enabledPlugins 与 extraKnownMarketplaces。

凭据边界也随之改变：官方《Security》写明，Anthropic 托管云会话里 GitHub 凭据加密存放在服务端、从不进入会话 VM，VM 只拿会话级短期凭据，GitHub 流量走服务端代理附加凭据；代理拒绝删分支与推送非分支对象，而仓库分支保护规则会施加到该访问上，但「access 可绕过的规则」并不能拦住会话。自托管环境的隔离、出网与 Git 凭据归部署方自己负责。

Windows 与 WSL 是另一处常见错配：默认 WSL 只读 /etc/claude-code，不继承 Windows 的 HKLM 与 C:\Program Files\ClaudeCode 策略，除非在管理员级 Windows 来源里设 wslInheritsWindowsSettings: true。检测到 C:\Program Files\ClaudeCode\managed-settings.json 时，Claude Desktop 默认关闭 WSL 会话；要开启需在 HKLM\SOFTWARE\Policies\Claude 下设 disableWslSessions 为字符串 false 或 REG_DWORD 0，放在 HKCU 无效。

## 23 组本地规则模型复现：校验层先自查

我在 tmp/w53-1230/approval_model.py 用纯标准库实现了上述三层规则，在 CPython 3.13.14 上跑了 23 组用例，输出可逐条核对：

| 层 | 用例 | 模型输出 |
|---|---|---|
| 策略 | first-wins 选源 | 选中 remote，跳过 file 与 hkcu，模式 default |
| 策略 | first-wins 的 env 跨源合并 | {"A": "1", "B": "2"} |
| 策略 | merge 选源 | 模式 default、env 两变量齐全、HKCU 被排除 |
| 策略 | 跨来源锁 allowManagedDomainsOnly | 远端 false + 文件 true → true |
| 策略 | 严格值越级 | 托管 false + 项目 true → true |
| 策略 | 四种解析状态 | 文件坏 JSON refuse_startup / 空文件 {} / HKCU 坏 JSON notice_only / 不存在 absent |
| 钩子 | 四态同场 | deny > defer > ask > allow → deny |
| 钩子 | 退出码 2 | 等同 deny |
| 钩子 | allow 撞 permissions.deny | deny，deny 规则仍被评估 |
| 钩子 | allow 撞网络路径读 | 弹确认，不能跳过 |
| 钩子 | ConfigChange 四来源 | user_settings / project_settings 阻断；policy_settings 忽略阻断；server_managed_refresh 不触发 |
| 凭据 | 网关与实际认证优先级 | 网关令牌替代七级；forceLoginOrgUUID 下 ANTHROPIC_API_KEY 启动即拦 |

首版模拟器有 23 组用例跑通但**两处结论与官方相反**：一是 first-wins 分支直接返回选中来源的整份 dict，漏掉了 env 逐变量跨源合并；二是跨来源锁只在键不存在时写入，导致远端 false 挡住了文件 true。按「报 ❌ 先怀疑校验层」排查，两处都是我自己的模型写错，而不是官方文档矛盾；修正后重跑 23/23 与官方文字一致。这一层证据的性质必须讲清：它复现的是文档写明的规则，本机 shutil.which('claude') 为 None，没有真实客户端黑盒测试，读者应在自己的版本上按下面的清单复验。

## Troubleshooting：五个官方原文报错与处理

**报错一：Your apiKeyHelper script is failing within three attempts.** 原因是 apiKeyHelper 脚本报错、超时或标准输出为空。先单独手工执行该脚本，确认输出只有 API key、退出码为 0；若脚本耗时超过 10 秒，提示栏会先出现慢 helper 提示，应改为读取本地缓存或缩短拉取链路，再回到会话里重试。

**报错二：a hook changed this call's input after auto mode reviewed it** 只出现在 auto 模式：钩子返回 updatedInput 却没带 permissionDecision，服务端分类器审的是旧输入。处理办法是让钩子同时给出明确的 permissionDecision，或接受 Claude 重发改动后的调用（此时钩子再返回的 updatedInput 会被丢弃）。

**报错三：Managed settings document could not be parsed** 对应托管文件 / plist / HKLM 值不是合法 JSON 对象，Claude Code 拒绝启动，且不会退到另一份有效管理来源。先用 python -m json.tool 校验文件内容与顶层对象类型，再检查符号链接指向、文件权限与 HKLM Settings 值是否为非空字符串；空文件 {} 是合法的。

**报错四：[wslPolicyGate] denying WSL session (cli-file-present)** 出现在 Claude Desktop 的 main.log，表示检测到 C:\Program Files\ClaudeCode\managed-settings.json 而关闭了 WSL 会话。按官方路径在 HKLM\SOFTWARE\Policies\Claude 设 disableWslSessions 为 false（REG_SZ）或 0（REG_DWORD），不要写到 HKCU，随后在 WSL 内用 /status 确认策略来源。

**报错五：Login reached its time limit 或 Login expired** 表示存储的登录已到期且无法刷新。用 claude auth status --text 看 Sign-in ends: 行，v2.1.318 起还会打印到期警告；执行 /login 续期，无人值守会话尤其要在最早到期日之前处理，登录不会因使用而自动延长。

## 上线前验证清单与分层边界

按顺序做六件事：第一，在开发机执行 /status，读 Setting sources 一行，确认选中的是哪一个托管来源、有没有 Skipped sources 或 Partly applied sources；第二，跑 claude doctor 看丢弃了哪些条目、远端拉取是否成功；第三，用 /permissions 审计当前生效规则，尤其核对下层严格值是否反向越级；第四，拿一条本该被拒的调用与一条本该放行的调用各测一次，确认钩子 deny 与 permissions.deny 都真的拦下，而不是只看配置文件外观；第五，分别在终端与云会话核对凭据来源与策略是否同套；第六，检查 HTTP 钩子 URL 白名单与 allowManaged*Only 锁是否成对部署。

分层边界也要记牢：12-27 的[权限规则优先级篇](https://yaohehe.github.io/2026-12-27-claude-code-deny-ask-allow-15.html)回答单个配置栈里 deny、ask、allow 怎么匹配；12-28 的[沙箱 fail-open 篇](https://yaohehe.github.io/2026-12-28-claude-code-fail-open-6.html)回答命令获得许可后操作系统在哪层限制它；[computer use 工具集篇](https://yaohehe.github.io/2026-12-23-computer_toolset_20260801-17-batch.html)回答工具成员与 batch 合同；[Claude Code 与 Gemini CLI 对照篇](https://yaohehe.github.io/2026-10-18-gemini-cli-064-vs-claude-code-21302.html)比较两产品的权限模型。本文只回答「策略来源、钩子与凭据三层各自谁有权批准、谁能否决、谁在失效时兜底」，不重复上述各层结论。

## FAQ

**Q：管理端写了 permissions.deny，为什么文件里加一条 allow 还是能过？**

**A**：先看 /status 的 Setting sources。默认 first-wins 下若管理端来自远端，文件里的整份策略可能被跳过；即使文件生效，allow 也不能盖过 permissions.deny。另外，托管侧默认允许开发者往列表里追加条目，只有开了 allowManagedPermissionRulesOnly 并把关键 deny 也放进托管来源，才能收住这条口子。

**Q：把 managedSourcesBehavior 设成 merge 是不是最稳妥？**

**A**：不一定。merge 要求 v2.1.242 起，且只在最高排名来源里设置才生效，HKCU 不参与合并；它会把低排名来源的列表与钩子一起并入策略，因此官方要求先确认所有低排名来源都在管理员控制下。默认 first-wins 更保守，代价是静默跳过低排名来源。

**Q：ConfigChange 钩子能阻止管理员改托管策略吗？**

**A**：不能。对 policy_settings 文件改动，钩子仍会触发供审计，但 decision: "block" 或退出码 2 会被忽略；服务端托管设置刷新连钩子都不触发。要阻断配置被改，得从文件权限与 MDM 下发机制入手。

**Q：云会话里为什么我在机器上部署的 managed-settings.json 没生效？**

**A**：Anthropic 托管云会话不读设备文件与 MDM 策略，只接受 server-managed settings；自托管环境才可能读 runner 镜像中的托管文件，且默认仅在服务端未递送策略键时生效。仓库的 .claude/settings.json 权限规则与钩子在云线程里同样不生效，共享项目设置只在单仓库启动的会话中读取。

**来源与边界**：本文逐段核对了官方 Security、Settings files and precedence、Deploy managed settings、Hooks reference、Authentication 与 Set up Claude Code for your organization 六页（2026-12-30 均返回 200），文中所有版本号门槛与报错原文均出自这些页面；23 组用例为按文档写的本地规则模型复现，非真实 Claude Code 客户端实测。配置键随版本演进，部署前请以当前官方页与本机 /status、claude doctor 输出为准。本文无联盟链接，也不推荐商品。
