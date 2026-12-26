---
title: "Claude Code 权限规则优先级：deny 先于 ask 与 allow 的 15 组模型复现"
lang: zh-Hans
slug: 2026-12-27-claude-code-deny-ask-allow-15
published: 2026-12-27
html_url: https://yaohehe.github.io/2026-12-27-claude-code-deny-ask-allow-15.html
kind: technical
tags: [Claude Code, 权限规则, AI 编程安全]
has_affiliate_links: true
---

给 AI 编程 Agent 配权限时，最常见的误会是把「模式」当成「规则」：以为切到 bypassPermissions 就什么都不拦，或者以为在 allow 里写一条更具体的命令就能从 deny 里抠出例外。我在 2026-12-27 逐字核对了 Claude Code 官方的 Permissions、Permission modes 与 Settings files and precedence 三页，并用 Python 标准库写了一个最小规则模拟器，把官方文档描述的判定顺序落成 15 组可执行用例（首版 12/15，修正后 15/15，即 100% 与文档模型一致）。本文不含 [Amazon](https://www.amazon.com/?tag=techpassive-20) 联盟链接或佣金推广，全部结论可回溯到官方文档与本机可复现的模拟器；需要强调的是，模拟器复现的是文档规则模型，本机没有安装 Claude Code 二进制，因此不声称对真实客户端做过黑盒实测。

*流程示意 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 先分清两层：模式基线不是规则优先级

官方文档把权限拆成两层：先由**权限模式**决定「没有规则命中时」的默认动作，再由**权限规则**（allow / ask / deny）在这层基线上预批准、要求确认或阻断特定调用。原计划只按 default、acceptEdits、plan、bypassPermissions 四种模式写，但官方当前版本实际列出六种，属于计划假设被一手文档证伪，下面按官方口径全部列出：

| 模式 | 官方描述要点 | 与规则层的关系 |
|---|---|---|
| default（CLI 标为 Manual） | 多数编辑、Shell 命令、网络请求前询问 | 最常见基线，规则命中优先于基线 |
| acceptEdits | 自动接受工作目录及 additionalDirectories 内的文件编辑与 mkdir、touch、mv、cp 等常见文件系统命令 | 只放宽基线，deny 与 ask 仍然生效 |
| plan | 只读探索，按会话允许的范围读文件与跑 Shell 命令 | 基线偏保守，不改写规则顺序 |
| auto | 常规动作免提示，由后台分类器在执行前核对是否与请求一致 | 分类器的固定决策顺序另有例外，见下文 |
| dontAsk | 凡原本要弹提示的调用一律自动拒绝 | 把 ask 层结果转成拒绝，allow 仍可放行 |
| bypassPermissions | 跳过权限提示，但「任何模式都不自动放行」的动作除外 | allow 失效，deny 与显式 ask 不失效 |

这里有一个最容易写错的断言：「bypassPermissions 跳过所有检查」。官方文档原文是 Skips permission prompts, except for the actions no mode auto-approves，并明确写出 Deny rules block in every mode, including bypassPermissions、Allow rules have no effect in bypassPermissions。也就是说，这个模式关掉的是提示与 allow 的加速作用，不是安全边界本身。

## 三级判定顺序：deny 先于 ask，ask 先于 allow

Permissions 页给出了不含糊的原文：Rules are evaluated in order: deny, then ask, then allow. The first match in that order determines the outcome, and rule specificity doesn't change the order. 判定按层级而非按「哪条写得更细」：

- 宽 deny 压过窄 allow：Bash(aws *) 命中 aws s3 ls 时，即使 allow 里有 Bash(aws s3 ls)，结果仍是拒绝；官方明确说 an allow rule can't carve an exception out of a deny rule。
- 宽 ask 压过窄 allow：Bash(git push *) 与 Bash(git push origin main) 同时命中时，仍弹确认提示。
- 层级内按首次命中决定，规则的特殊性不参与排序。

这与很多配置手册里「越具体优先级越高」的直觉相反。若想让某条命令在不放行的前提下免提示，只能收窄 deny 的匹配面（例如把 Bash(git push *) 改成 Bash(git push origin *)），或在 deny 之外单独用 allow 放行不带冲突的命令，而不能靠写一条更长的 allow 去覆盖现有 deny。

## 裸工具名与带范围规则：差一个括号差一个上下文

规则格式是 Tool 或 Tool(specifier)，两者的 deny 语义并不相同：

- **裸名 deny**（如 Bash 或 Bash(*)）：把整个工具从 Claude 的上下文里移除。官方原文是 removes the tool from Claude's context entirely，会话中途新增也会从下一次工具调用起生效。Bash(*) 与裸 Bash 等价，作为 deny 规则时两者都移除工具。
- **带范围 deny**（如 Bash(rm *)）：工具仍留在上下文里，只在匹配调用时拦截。
- **EndConversation 例外**：裸名移除适用于除 EndConversation 之外的每个工具；只要 Claude 还有至少一个其他工具可调用，就不能用 deny 移除它，ask 规则也不会对它弹提示。
- **规范名不是界面标签**：记录与审批卡片里显示的 Stop Task，其规范名是 TaskStop；规则写 Stop Task 不会命中，启动时会给警告。

对 allow 而言，裸名与 (*) 的差别同样存在：官方文档指出 Edit(*)、Write(*)、NotebookEdit(*) 这类带星号写法只在工作目录内预批准；要预批准工作目录外的路径，得写工具裸名如 Edit 或 Read。而且官方明确提示不要依赖文件工具的 (*) allow 规则来「把工具限制在工作目录内」：v2.1.317 之前的版本把 (*) 当裸名处理，之后的版本在关闭工作目录限制时也可能如此。真正的目录边界要用 permissions.blockReadsOutsideWorkingDirectories 与 permissions.blockWritesOutsideWorkingDirectories。

## 通配符与子命令：星号放在哪决定命中面

在 Bash 规则里，* 匹配任意文本（包括空格），不带 * 则只匹配完全相同的命令。更关键的细节是：Claude Code 把第一个 * 之前的文字按字面匹配，因此「程序名 + 子命令」这段前缀决定了规则的边界。

| 规则 | 命中示例 | 不命中示例 |
|---|---|---|
| Bash(npm run build) | npm run build | npm run build --watch |
| Bash(git log * main) | git log --oneline main、git log -5 main | git log main、git push origin main |
| Bash(git *) | 所有 git 命令 | 非 git 命令 |
| Bash(* --version) | node --version | node |

Bash(git * main) 这类把星号放在子命令之前的写法，启动时会收到警告，因为前缀 git 并不能约束实际动作。参数匹配规则 Tool(param:value) 只能用于 deny 与 ask，且只能匹配工具输入的直接标量字段（字符串、数字、布尔），例如 Agent(model:opus)、Bash(run_in_background:true)；模型省略的参数永不被匹配，所以 Agent(model:*) 不会命中未传 model 的调用。对 MCP 工具，参数名与值忽略大小写、列表任一元素命中即算命中、对象是直接命中；而 Bash 的 command、Read 的 file_path、WebFetch 的 url 这些主内容字段被明确禁用，写成 Bash(command:rm *) 会被忽略并发出启动警告。

## 模式基线与规则的交叉表：15 组模拟器用例

我用 Python 标准库写了约 100 行的 tmp/w53-perm/sim.py，只实现文档明确写出的判定顺序、裸名移除、通配符、参数匹配与模式基线，再对 15 组调用跑决策。下表是完整结果；请注意它验证的是「文档规则模型是否自洽」，而非对 Claude Code 二进制的实测：

| 用例 | 输入与规则 | 期望 | 实得 |
|---|---|---|---|
| C1 | aws s3 ls；deny Bash(aws *) + allow Bash(aws s3 ls) | deny | deny |
| C2 | git push origin main；ask Bash(git push *) + allow 精确命令 | ask | ask |
| C3 | ls；deny 裸 Bash + allow Bash(ls) | tool_removed | tool_removed |
| C4 | ls；deny Bash(rm *) | ask | ask |
| C5 | echo hi；deny Bash(*) | tool_removed | tool_removed |
| C6 | git log --oneline main；allow Bash(git log * main) | allow | allow |
| C7 | git log main；allow Bash(git log * main) | ask | ask |
| C8 | npm run build；dontAsk + ask Bash(npm run *) | deny | deny |
| C9 | git push origin main；bypassPermissions + deny Bash(git push *) | deny | deny |
| C10 | git push origin main；bypassPermissions + ask Bash(git push *) | ask | ask |
| C11 | Read ./.env；bypassPermissions + allow Read(./.env) | allow | allow（allow 不起决定作用） |
| C12 | EndConversation；deny 裸 EndConversation | ask | ask |
| C13 | 工作目录内 Edit；acceptEdits 无规则 | allow | allow |
| C14 | MCP create_pull_request(repo=Acme-Private/Secret)；deny acme-private* | deny | deny |
| C15 | Agent 未传 model；deny Agent(model:*) | ask | ask |

交叉后有两处值得单列：第一，bypassPermissions 下 C9 仍被 deny 拦住、C10 仍弹 ask，只有 C11 的 allow 变成「无所谓」，这正对应官方文档「allow 在 bypassPermissions 无效果」；第二，dontAsk 只把 ask 层转为拒绝（C8），并不撤销 allow 已放行的调用。

## 配置来源合并：标量取最高，规则列表累加

Settings 页把配置来源按高到低排成五级：托管设置（managed-settings.json / MDM / 服务端管理）、命令行 --settings、项目本地 .claude/settings.local.json、项目共享 .claude/settings.json、用户 ~/.claude/settings.json。同一标量键取最高级，例如 permissions.defaultMode 由项目或托管值压过用户文件；但 permissions.allow、ask、deny 这类列表键是**合并而不是覆盖**，每个文件都能追加条目而不删掉别处的规则。这正是 Settings 页专门列出的「Permission rules combine differently than you expected」：你在本地点「Yes, and don't ask again」存下一条 allow，仍会被项目或托管文件里的 ask 规则挡住，因为跨来源的 allow 合在一起后依旧排在 ask 之后。

合并顺序之外还有两个实务细节：一是文件夹信任，allow 规则、additionalDirectories 与多数 env 值要等每个协作者信任该目录后才生效，而 deny 与 ask 规则立即生效；二是审批落盘位置，在 CLI 里选择「Yes, and don't ask again」会把规则写到 git 仓库根目录的 .claude/settings.local.json（经 worktree 解析到主检出），而**文件编辑的批准不写入规则文件**，只持续到会话结束。用 /status 看实际生效的来源，用 /permissions 看每条规则来自哪个文件，改动在下一轮工具调用即生效。

## 首版模拟器 12/15 的三个错：校验层先自查

首版运行结果是 12/15（80%），三处 FAIL 没有一处推翻官方文档，全在我自己的模拟器或用例构造上。按「报 ❌ 先怀疑校验层」的顺序逐条查：

- **C5**：Bash(*) 被解析成带 scope 的 glob 而非裸名等价形式，于是跳过「移除工具」分支，返回 deny。修法是在解析器里把 spec == "*" 归一为裸名。
- **C10**：问句用 git push 测试 Bash(git push *)，模式要求星号位置至少有一个字符，因此根本没命中，走了 bypassPermissions 基线。修法是把用例命令改为 git push origin main。
- **C12**：只跳过了裸名移除分支，却让 deny 层级继续匹配 EndConversation，漏实现「只要还有其他工具，deny 与 ask 都不作用于它」。

顺带修掉的还有一个自检启发式：我最初把警告判据写成「第一个空格前含星号」，导致 Bash(git * main) 漏报；改为检查前两个 token 是否含星号后，对 Bash(git * main) 报 True、对 Bash(git log * main) 报 False，与官方文档两条示例一致。修正后 15/15（100%）。这类自查的价值不在证明模拟器等于真客户端，而在防止把自写校验器的 bug 当成产品结论写进文章。

## 真实报错与排错清单

下面是官方文档逐字给出的启动警告与报错，每一条都对应一个具体的配置错误与修法：

- **Malformed Tool(content) rule**：Invalid permission rule "Bash(ls) x" was skipped: Malformed Tool(content) rule. Rules take the form Tool or Tool(content) and must end at the closing ")"; parentheses inside the content are literal。原因是规则尾部多了内容，右括号不是结尾。修法：删掉  x，写成 Bash(ls)；非交互 -p 运行被跳过时，用 claude doctor 查看丢掉了哪些设置。
- **主内容字段参数规则被忽略**：A rule like Bash(command:rm *) would be bypassable by a compound command, so Claude Code ignores it and emits a startup warning。复合命令能绕过单字段比对，所以官方不认这种写法。修法：改用内容通配 Bash(rm *)、路径 Read(./path) 或域名 WebFetch(domain:host)。
- **界面标签当规范名**：The label shown for a tool in the transcript and permission dialog can differ from its canonical name，典型是 Stop Task 与 TaskStop。修法：按 tools reference 的规范名写规则；deny 与 ask 写错时启动会给警告。
- **冗余的 Read(*) 规则**：启动提示 your Read(*) rule adds nothing to Read's default。修法：直接删除该条；若要把读取限制在工作目录内，应设 permissions.blockReadsOutsideWorkingDirectories，而不是靠星号范围。

另有三类「不是报错但会让人以为规则失效」的边界：auto 模式下，受保护路径写入与携带有允许域名的 Shell 命令即使命中 allow 也会转给分类器；AskUserQuestion 及标记 requiresUserInteraction 的 MCP 工具在任何模式都不自动放行；auto 模式连续拦截 3 次或累计 20 次会暂停并退回普通提示。

## 落地配置模板与自检步骤

一条最小可用配置先收紧危险动作，再预批准高频只读命令，最后显式关掉绕过模式：

```
{
  "permissions": {
    "allow": ["Bash(npm run lint)", "Bash(git log * main)"],
    "ask": ["Bash(git push *)"],
    "deny": ["Bash(rm -rf *)", "Read(./.env)", "Read(./.env.*)"],
    "disableBypassPermissionsMode": "disable",
    "disableAutoMode": "disable"
  }
}
```

注意 disableBypassPermissionsMode 与 disableAutoMode 设为 "disable" 时适合放在托管设置里，因为托管级不可被下层覆盖；permissions.denyInsteadOfPrompting 设为 true 则用于无人值守会话，把会等待提示的调用直接拒绝。落地后按三步自检：先用 /status 确认 Setting sources 与托管来源，再用 /permissions 核对 allow / ask / deny 各自来自哪个文件，最后在 -p 运行后用 claude doctor 检查有没有被跳过或丢弃的设置。规则改动从下一次工具调用起生效，不需要重启会话。

## 与已发布文章的分层边界

本文与站内三篇旧文各自回答不同问题：10-18 的 [Gemini CLI 0.6.4 vs Claude Code 2.1.302 权限与上下文模型](https://yaohehe.github.io/2026-10-18-gemini-cli-064-vs-claude-code-21302.html) 是两款产品的模型对照，本文只拆同一产品内规则命中与优先级；12-23 的 [computer_toolset_20260801 的 17 个成员与 batch 动作](https://yaohehe.github.io/2026-12-23-computer_toolset_20260801-17-batch.html) 回答工具集成员与批量执行顺序，本文回答谁批准、谁被拒；11-19 的 [JSON Schema 校验层八个放行点](https://yaohehe.github.io/2026-11-19-json-schema.html) 是声明式校验器语义，本文是运行时调用闸门。若需要把命令参数按操作系统引号规则核对，可接着看 [Windows 命令行参数七个静默改写](https://yaohehe.github.io/2026-12-26-windows-cpython-313.html)。

## FAQ

**Q：在 allow 里写一条更具体的命令，能不能覆盖 deny？**

**A：** 不能。官方规则是 deny、ask、allow 三级顺序，先命中哪一级就定结果，特异性不改写顺序；想放行只能收窄 deny 的匹配面。

**Q：bypassPermissions 是不是等于完全无限制？**

**A：** 不是。allow 在这个模式下没有效果，但 deny 规则与显式 ask 规则仍生效，AskUserQuestion 等需要用户交互的工具以及受保护路径写入等动作也仍会触发检查。

**Q：为什么我在本地点了「不再询问」，同一个工具还是弹提示？**

**A：** 本地保存的是 allow 规则，跨来源的 allow 会与项目、托管文件合并，但仍排在 ask 与 deny 之后；用 /permissions 查看那条 ask 或 deny 来自哪个文件。

**Q：为什么 Bash(git * main) 会收到启动警告？**

**A：** 第一个星号前的 git 是字面前缀，星号放在子命令之前，不能约束实际执行的子命令；把星号放到子命令之后，例如 Bash(git log * main)。
