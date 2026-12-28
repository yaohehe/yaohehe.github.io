---
title: "Claude Code 沙箱排坑：文件、网络与 fail-open 的 6 个真实报错"
lang: zh-Hans
slug: 2026-12-28-claude-code-fail-open-6
published: 2026-12-28
html_url: https://yaohehe.github.io/2026-12-28-claude-code-fail-open-6.html
kind: technical
tags: [AI 编程, Claude Code, 沙箱安全]
has_affiliate_links: false
---

*沙箱排错顺序 · 依据本文步骤自绘示意图*

**TL;DR：** Claude Code 的 Bash 沙箱不是“打开开关就自动安全”。官方文档明确说它不是安全边界；启动依赖缺失或宿主系统拦截时，默认还可能退化为沙箱外执行。真正要检查的是两件事：正常路径是否被限制，失败路径是否拒绝执行。本文只使用官方文档、官方仓库 README 和公开 issue，不冒充本机真客户端实测。

先划清一层：权限规则决定“这条命令能不能运行”，沙箱决定“运行后能读什么、写什么、连哪里”。命令先过权限，再进沙箱。因此 permissions.allow 不能替代网络白名单，沙箱也不能替代 Read / Edit 的文件权限规则。

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 先认清沙箱实际保护什么

截至 2026-12-28，官方当前文档把 Bash 沙箱描述为 macOS、Linux 和 WSL2 上的操作系统级限制；原生 Windows 需要进入 WSL2。沙箱默认关闭，直到你运行 /sandbox 并选择模式。Linux 与 WSL2 需要 bubblewrap 和 socat。

默认情况下，命令可以写当前工作目录和 Claude Code 创建的临时目录；家目录等其他位置可能写不了。网络方面，遇到未允许的网站或服务器时，Claude Code 可以询问是否放行。读取比写入宽松：很多文件默认仍可读，包括部分凭据，所以敏感路径必须显式拒绝。

最容易误判的是覆盖范围。Bash、PowerShell、Monitor 启动的程序会继承沙箱，但内置 Read、Edit、Write 不受 Bash 沙箱限制；hooks 和本地 MCP server 也跑在沙箱外。把它们当成“都在同一个盒子里”，是安全审计的第一处漏洞。

## 六个真实报错：先看原文，再改配置

以下报错全部来自官方排错文档或公开 issue。它们不是我为凑数写的“典型错误”。每条都给出官方记载的现象、原因与处理方向；涉及系统级开关时会明确风险。

### CONNECT tunnel failed, response 403

**现象：** 沙箱内请求返回 CONNECT tunnel failed, response 403，或 Connection blocked by network allowlist。

**原因：** 目标主机不在 sandbox.network.allowedDomains；也可能命中 deniedDomains、WebFetch(domain:...) 拒绝规则，或该次 auto 模式命令没有把主机放进自己的允许域。托管环境还可能只有管理员能加。

**解决：** 先把确切的 hostname 加到最小允许范围，不要直接放开全部网络。代理仍拒绝时，读取它给出的 reason；only managed settings can add it 不是客户端故障，改用户配置无效。

```
claude --version
claude doctor
```

在 /sandbox 中检查解析后的网络配置，再用一条只访问该主机的命令复验。官方排错页还建议按 Ctrl+O 打开 transcript viewer，查看失败命令的完整错误，而不是只看最后一句泛化提示。

### Read-only file system

**现象：** 写文件时出现 Read-only file system，Linux 与 WSL2 最常见；macOS 可能显示 Operation not permitted。

**原因：** 目标不在可写目录集合里。另一个容易被忽略的原因是你把 ~/.aws 这类凭据目录当成了普通输出目录；官方建议此类命令在 Claude Code 外执行，而不是为了写临时文件开放凭据根目录。

**解决：** 先打印命令试图写入的绝对路径。若确属业务目录，创建该目录并加入 sandbox.filesystem.allowWrite；若是 .git 等受保护路径，按官方要求在会话外处理。不要用 denyWrite 的相反操作去“抵消”保护。

```
pwd -P
realpath ./output
```

### setting up uid map: Permission denied

**现象：** Ubuntu 上出现 Ubuntu's AppArmor restriction on user namespaces stops bubblewrap here，或 bwrap: setting up uid map: Permission denied，也可能伴随 loopback: Failed RTM_NEWADDR: Operation not permitted。

**原因：** AppArmor 的用户命名空间限制拦住了 bubblewrap。官方运行时仓库另有 issue #428 / #429 记录更细的 seccomp 能力边界：即使 sysctl 看似已放开，特定 bwrap 与 AppArmor 组合仍可能失败，因此不能把“改一个 sysctl”当万能答案。

**解决：** 先读取开关与版本，再按官方排错页为 /usr/bin/bwrap 添加 AppArmor profile。只有 profile 路线仍失败，且你接受全机范围暂时放宽时，才使用文档给出的 sysctl 命令。它会一直影响到重启。

```
sysctl kernel.apparmor_restrict_unprivileged_userns
bwrap --version
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
```

公开 issue [#180](https://github.com/anthropics/sandbox-runtime/issues/180) 还记录了非特权 Docker 容器里的 bwrap: Creating new namespace failed: Operation not permitted。那不是同一台裸机 Ubuntu 的证据，不要混成同一个根因。

### Can't mount proc on /newroot/proc

**现象：** 在无特权容器中启动 bubblewrap，报 Can't mount proc on /newroot/proc。

**原因：** 嵌套环境没有足够能力挂载新的 proc。沙箱失败后，若 failIfUnavailable 未开启，命令可能在沙箱外继续跑；于是“报错”与“没隔离”会同时出现。

**解决：** 官方指向 sandbox.enableWeakerNestedSandbox。但它会暴露沙箱原本隐藏的进程信息，是弱化选项，不是无损修复。团队策略应同时评估外层容器是否已提供所需隔离；不要把弱化开关批量铺给所有项目。

### Sandboxed commands can't write through your symlinked home folder

**现象：** 已允许 ~/work，写它仍失败；Claude Code v2.1.341 及以后会给出这条明确警告。

**原因：** 家目录经过符号链接，配置里的 ~/ 路径与真实路径不是同一个挂载对象。只添加 allow 路径可能仍不生效；更危险的是只补 allow 不补对应 deny，可能改变保护范围。

**解决：** 用 /bin/pwd -P 找到真实家目录，先为 deny、denyRead、denyWrite、凭据与权限规则补真实路径，再为 allowWrite、allowRead 和 Edit 规则补真实路径。权限规则里的绝对真实路径使用双前导斜杠。

```
cd ~ && /bin/pwd -P
```

### localhost 连不上

**现象：** 沙箱内测试客户端连不上宿主机正在监听的服务，可能出现 Network is unreachable。

**原因：** Linux 与 WSL2 上每个沙箱命令拿到的是独立的 localhost，并不自动等于你电脑的 localhost。macOS 则有专门的 sandbox.network.allowLocalBinding 开关，且会开放所有本地端口。

**解决：** 不要把 macOS 的开关照搬到 Linux。Linux 与 WSL2 的官方处理方式是把确切的测试命令加入 sandbox.excludedCommands，并接受它以你的完整文件和主机权限在沙箱外运行。更安全的替代是让测试流量走一个受控、可访问的服务端点。

## 一套可复制的 WSL2 最小配置

下面只展示配置结构，不是“抄完就安全”的魔法文件。路径和域名必须替换成你的实际业务范围；示例故意不添加通配全网的允许项。

```
{
  "sandbox": {
    "enabled": true,
    "failIfUnavailable": true,
    "allowUnsandboxedCommands": false,
    "autoAllowBashIfSandboxed": false,
    "filesystem": {
      "allowWrite": ["./work", "./output"]
    },
    "network": {
      "allowedDomains": ["github.com", "registry.npmjs.org"],
      "allowLocalBinding": false
    }
  }
}
```

Linux 与 WSL2 先安装依赖，然后重新启动 Claude Code，让启动检查重新读取环境。

```
sudo apt update
sudo apt install -y bubblewrap socat
claude --version
claude doctor
```

在 Claude Code 内运行 /sandbox，确认不是只显示 Dependencies；再运行 /status 检查是否有 Sandbox not running。官方把这两种状态视为启动失败、命令可能在沙箱外执行的信号，不能因为界面能聊天就判安全。

## fail-open 才是这篇文章的主线

普通命令失败，你看到的是错误；沙箱启动失败，你看到的可能是命令照常成功。默认情况下，平台不支持或依赖检查失败时，Claude Code 会在沙箱外运行命令。把 sandbox.failIfUnavailable 设为 true，才能让启动检查失败时拒绝启动；会话中途失败时也会拒绝沙箱命令，但 excluded commands 与用户输入的 ! 命令仍是例外。

allowUnsandboxedCommands: false 则限制 Claude 在命令失败后请求沙箱外重试的逃生通道。两者需要配合：前者管“沙箱没起来时是否拒绝”，后者管“起来后是否允许主动离开”。只写其中一个，策略都不完整。

原生 Windows 尤其容易误判：开启 enabled 又开启 failIfUnavailable 时，官方策略会在原生 Windows 启动失败，因为 Bash 沙箱在那里只有 WSL2 路径；若关掉 failIfUnavailable，Bash 可能直接裸跑。团队下发策略前必须先决定 Windows 机器是迁 WSL2，还是不纳入该强制策略。

## 团队托管策略还要多查三处

第一，network.allowManagedDomainsOnly: true 会让未列入托管清单的主机被拒绝，包括 auto 模式为单条命令临时申请的主机。第二，仓库里的 excludedCommands 在启用该限制或禁用沙箱外命令后会被忽略，而且开发者可能收不到通知；确实需要的例外必须进 managed settings。第三，拒绝凭据会影响工具：拒绝 ~/.ssh 后，沙箱内 Git over SSH 可能报 Permission denied (publickey)。

官方托管策略示例还把 enableWeakerNestedSandbox、enableWeakerNetworkIsolation、allowAllUnixSockets 等放宽项保持为 false。这不是形式主义：运行时 README 明确说，Linux 上开启嵌套用户命名空间后，不能再把 denyWrite 当成对子命令仍然成立的保证。

## 上线前的验证清单

- 运行 claude --version 记录客户端版本；本文涉及的明确版本边界是 v2.1.341 起的符号链接家目录警告。
- 在 Linux 或 WSL2 运行 claude doctor，再在会话内看 /sandbox 与 /status。
- 用一个工作区内文件和一个工作区外路径分别做写入探针，确认结果符合 allowWrite，而不是凭配置文件外观判断。
- 用允许域名与未允许域名各做一次请求，确认 403 来自网络策略。
- 临时移走依赖或模拟启动失败，验证 failIfUnavailable: true 确实拒绝启动；不要只在成功路径上验收。
- 检查 excludedCommands、! 命令、hooks 与本地 MCP server，把它们列为显式例外，而不是假装不存在。
- 把敏感凭据作为 deny 路径与环境变量单独审计，不要只靠“默认读不到”的假设。

## 与权限规则、工具执行篇的分工

[12-27 的权限规则篇](https://yaohehe.github.io/2026-12-27-claude-code-deny-ask-allow-15.html)回答 deny、ask、allow 的匹配顺序；本文回答命令获得运行许可之后，操作系统在哪一层限制它。两者不能互相替代。

[computer use 工具集篇](https://yaohehe.github.io/2026-12-23-computer_toolset_20260801-17-batch.html)讨论工具成员与 batch 合同；本文讨论 shell 子进程的边界。再往上一层，[Claude Code 与 Gemini CLI 对照篇](https://yaohehe.github.io/2026-10-18-gemini-cli-064-vs-claude-code-21302.html)比较产品模型，不建议用那篇的旧结论代替当前沙箱文档。

## FAQ

**Q：开了沙箱，Read 和 Edit 也会被限制吗？**

A：不会自动受 Bash 沙箱限制。内置文件工具由 Claude Code 自己执行，需要权限规则与权限模式单独控制；shell 里的 sed 等程序才默认进入沙箱。

**Q：为什么命令失败后反而 success，看起来更危险？**

A：沙箱启动失败与业务命令成功是两条路径。默认 fail-open 时，命令可能已在沙箱外执行。验收必须包含失败路径，不能只测成功路径。

**Q：allowedDomains 和 permissions.allow 有什么区别？**

A：前者限制沙箱命令能连接的主机；后者预先批准工具调用。允许 Bash 工具不代表批准所有网络目的地，两者要分别配置。

**Q：可以把 localhost 整个开放吗？**

A：macOS 的 allowLocalBinding 会开放所有本地端口。Linux 与 WSL2 应优先使用受控服务端点；确需排除命令时，要承认它拥有你的完整文件和主机访问权。

**Q：这些结论是真实客户端实测吗？**

A：不是。本文明确采用官方文档、官方运行时仓库和公开 issue 的交叉证据；没有声称在本机安装并运行 Claude Code。读者应在自己的版本与宿主系统上按清单复验。

## 来源与适用边界

- [Bash sandboxing overview](https://code.claude.com/docs/en/sandboxing)：覆盖范围、权限先后、默认读写与“不是安全边界”。
- [Troubleshoot Bash sandboxing](https://code.claude.com/docs/en/sandbox-troubleshooting)：六类报错、原因与处理方式。
- [Require Bash sandboxing for your organization](https://code.claude.com/docs/en/sandbox-admin-config)：托管策略、fail-open 与原生 Windows 分支。
- [Anthropic Sandbox Runtime README](https://github.com/anthropics/sandbox-runtime)：Linux 依赖、嵌套命名空间与 glob 限制。
- [运行时 issue #180](https://github.com/anthropics/sandbox-runtime/issues/180)：非特权 Docker 中 namespace 创建失败。
- [运行时 issue #428](https://github.com/anthropics/sandbox-runtime/issues/428) 与 [#429](https://github.com/anthropics/sandbox-runtime/issues/429)：bwrap / seccomp / AppArmor 的复杂组合，状态以 issue 当前页面为准。

本文无联盟链接，也不推荐商品。配置键与错误文案会随 Claude Code 版本变化；执行前请以官方页面当前正文为准。
