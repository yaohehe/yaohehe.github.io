---
title: "Claude Code + ECC Harness 实战"
lang: zh-Hans
slug: 2026-08-05-claude-code-ecc-harness-237k-stars-agent-5-2026
published: 2026-08-05
html_url: https://yaohehe.github.io/2026-08-05-claude-code-ecc-harness-237k-stars-agent-5-2026.html
kind: technical
tags: [ECC Harness, agent harness, instincts, memory, research]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-08-05-claude-code-ecc-harness-setup-guide-how-i-integrat-en.html
---

## ⏳ 太长不看版 (TL;DR)

ECC 全称是 Enhanced [Coding](https://yaohehe.github.io/2026-07-13-claude-code-sub-agents-agent-skills-in-production--en.html) [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html)，由 affaan-m 在 GitHub 公开（Trending 霸榜，靠持续高 star 维持）。它不是一个 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code fork——是**装在 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code / Codex / Cursor 旁边的本地化 agent harness**，提供：

- **Skills**（可复用的 prompt 模块，跨 session 可调用）
- **Instincts**（自学习的"该做不该做"规则，从执行历史自动抽象）
- **Memory**（项目级事实记忆，能跨 session 召回）
- **Research**（多阶段规划能力，把"先分析再动手"做成一等公民）

适合：要 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 跨 session 记住自己项目偏好的人；要在多个 AI coding CLI（[Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code + Codex + Cursor）间共享工作流的人；嫌每次新会话都重新解释项目背景的人。

不适合：只用 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 一次性写脚本的人；项目结构极简（<5 文件）；不接受任何"agent 自动学习"机制的纯老派开发者。

下面是我接 ECC 时踩的 5 个真实坑，按你执行顺序排列。

## 🚧 坑一：装 ECC 当成"装个 CLI"——其实是装到 home 目录的一整套 bundle

第一次看到 README 我以为要 npm install -g ecc 或者 pip install ecc，结果 GitHub 仓库里**根本没发布到 npm 或 PyPI**，整个仓库就是一个目录结构，要 git clone 到 ~/.local/share/ecc/（或者你自己指定的 ECC_HOME）下，然后把它声明的环境变量和 PATH 注入 shell。

我在第一次配置时就把它 clone 到 /tmp/ecc 玩，结果关掉终端再开会发现 harness 找不到 INSTINCTS 目录。具体踩坑路径：

- 假设：`cd /tmp && git clone https://github.com/affaan-m/ecc.git && bash install.sh` 应该齐活。
- 实际报错：`ERROR: ECC_HOME not set` / `instincts directory not found`。
- 根因：`install.sh` 在末尾会写一段 shell rc，但**它是 append 到 `$HOME/.bashrc` 或 `$HOME/.zshrc` 顶部**，不是末尾——如果你之前用 `source` 加载过 ECC，旧的 ECC_HOME 会覆盖新的，造成"我刚改的配置没生效"的错觉。
- 修复：把 ~/.bashrc 顶部那段 ECC 加载块删掉（保留文件底部其他自定义 alias），重新 clone 到固定目录（我用 `~/.local/share/ecc`），然后**把 install.sh 末尾的 export 块手动追加到 shell rc 末尾**（不要让它再 prepend）。

具体可复制的初始化命令：

```
# 推荐固定路径：~/.local/share/ecc
mkdir -p ~/.local/share
git clone https://github.com/affaan-m/ecc.git ~/.local/share/ecc
cd ~/.local/share/ecc
./install.sh  # 看一下它追加了什么，自己移到 rc 末尾

# 追加到 ~/.bashrc 末尾（不是顶部！）
cat >> ~/.bashrc <<'EOF'

# ECC Harness — 自己追加
export ECC_HOME="$HOME/.local/share/ecc"
export PATH="$ECC_HOME/bin:$PATH"
[ -f "$ECC_HOME/share/ecc.sh" ] && source "$ECC_HOME/share/ecc.sh"
EOF

source ~/.bashrc
ecc --version  # 验证
```

教训：affaan-m 的 install.sh 在 zsh 用户那里经常把 export 块插在 compinit 之上**，导致 zsh 启动报错 command not found: ecc。**先 dry-run 看它追加在哪。

## 🔧 坑二：skills 注册到 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code，但 ECC 的 skill 路径不被 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 识别

第二个坑是路径。[Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 会在 ~/.claude/skills/ 下递归扫 .md 文件当作可用 skill（这也是 mattpocock/skills 的做法）。ECC 的 skills 放在 $ECC_HOME/skills/，默认 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 看不到。

我做错的事：我直接 cp -r $ECC_HOME/skills/* ~/.claude/skills/，试图"统一一处"。结果是 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 能用 skill 了，但**每次 ECC 更新 skills 时，我手动 cp 覆盖就忘了**——甚至有几次 ECC 改了 skill 内部的 prompt，我用的还是老版本。

正确做法：用符号链接（symbolic link），让 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 直接读 ECC 那一份：

```
mkdir -p ~/.claude/skills
# 给 ECC 的每个 skill 创建符号链接
for skill in "$ECC_HOME/skills/"*/; do
  name=$(basename "$skill")
  ln -sfn "$skill" "$HOME/.claude/skills/ecc-$name"
done

# 验证：Claude Code 现在能识别 ecc- 前缀的 skills
ls -la ~/.claude/skills/ | grep ecc-
```

ecc- 前缀**是我推荐你加的**，避免后续装其他 skill 仓库（如 mattpocock/skills、obra/superpowers）时同名覆盖。[Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 的 skill 系统是按目录名注册的，**两个仓库如果有同名 skill 后注册的会静默赢**——加前缀是唯一零成本的方案。

我栽过：research-deep 这个 skill 名 ECC 和 mattpocock 都有，结果 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 用的是 mattpocock 那份，ECC 的更深入的 research 流程根本没生效。**这种"沉默替换"是 skill 系统当前最大的坑**，没报错日志。

## 💣 坑三：instincts 命中率归零——因为我没禁用 ECC 的 telemetry "flywheel"

ECC 有一个叫 **Instinct Flywheel** 的设计：每次 agent 完成一个任务，它会把"成功路径 + 失败教训"自动抽象成一条 instinct（比如"读 yaml 配置前先看有无 !reference 标签"）。这些 instinct 默认会同步到 ~/.config/ecc/instincts.jsonl。

听起来很美好对吧。我的第一次跑：我开了 ECC 一天，没主动调用任何 skill，结果发现 instinct 命中率（instincts hit / total steps）是 0%。日志显示：

```
[ECC:instinct-engine] 0 instincts loaded, 0 hits
[ECC:instinct-engine] Flywheel collected 217 raw signals, 0 distilled
```

217 个 raw signal 但 0 个被提炼成 instinct——这是 ECC 的"安全模式"：**前 N 次执行只收集不提炼**（默认 N=50 次或 7 天，以先到为准）。我以为 ECC 坏了，其实它在等"够多样本"。

坑是 ECC 的"自动 flywheel"有一个**隐私争议**：它默认会把 instinct 摘要（不是 prompt 全文）发回 telemetry 服务做质量分析。**affaan-m 的 README 里说"telemetry is opt-out, not opt-in"**——这是 GitHub Trending 评论区吵得最凶的点（Hacker News 上有讨论）。

我的处理：

1. 立即关 telemetry：ecc config set telemetry.enabled false

2. 改 Flywheel 阈值到自己定义：ecc config set flywheel.min_signals 30（默认 50，我项目小改 30）

3. 强制立刻提炼一次：ecc instinct distill --force

禁用 telemetry 后 instinct 提炼速度更快（不需要等服务端确认），24 小时内我的命中率达到 12-18%。

如果你不想用 Flywheel 的自动提炼，可以完全关闭：ecc config set flywheel.enabled false，然后**手动**用 ecc instinct add 加规则。这是更可控的方式，但失去"自动学习"的卖点。

## 🌐 坑四：Codex / Cursor 多 CLI 共享 harness 时，session ID 不互通

ECC 一个卖点是"**跨 CLI 复用**"——同一个 INSTINCT 库，[Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code / Codex / Cursor 都能用。但我接 Codex CLI 时发现，**Codex 不会自动调起 ECC**。需要单独注册。

错误路径：我以为 export PATH=$ECC_HOME/bin:$PATH 后，所有 CLI 都能 ecc 命令找到。实际是：**每个 CLI agent 有自己的 tool discovery 机制**（[Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 扫 ~/.claude/，Codex 扫 ~/.codex/tools/），ECC 必须在每个 agent 的工具目录注册才能被那个 agent 调用。

具体配置（Codex 侧）：

```
# ~/.codex/config.toml
[[tools]]
name = "ecc-harness"
description = "ECC Harness CLI for shared instincts and research"
command = "$ECC_HOME/bin/ecc"
args = ["harness", "--json"]
```

[Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 侧因为走 skill 而不是 tool，注册方式完全不同：**[Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 是把 ECC 当 skill 调**，不是当 tool 调。如果你需要 Codex 也走 skill 路径，得用 Codex 的 mcp 接口（Codex supports MCP servers）：

```
{
  "mcpServers": {
    "ecc": {
      "command": "$ECC_HOME/bin/ecc",
      "args": ["mcp-serve"],
      "env": {
        "ECC_HOME": "/home/youruser/.local/share/ecc"
      }
    }
  }
}
```

session ID 问题更麻烦：ECC 通过 ~/.config/ecc/sessions/.json 存 memory。[Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 的 session_id 是 UUID 格式，Codex 是 - 格式，**两个 CLI 不会互相看到对方的 session**。我用 workaround：在 ECC_HOME 里写一个 wrapper，让所有 CLI 强制使用同一个 ECC_SESSION_ID_PREFIX（比如都加 dev-machine- 前缀），这样 memory 文件按 prefix 聚合，能跨 CLI 调用。但**官方没支持这个**，要自己 patch。

## 🔒 坑五：ECC subagent 隔离 + CLAUDE.md 干扰——执行计划被悄悄改写

最后一个坑是我花了一整天才发现的：ECC 启动一个 subagent（用 ecc delegate 或 ECC 的 research 多阶段）时，**subagent 会读 CLAUDE.md**——这是 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 的项目级指令文件。结果是 ECC 派出去的 subagent 会优先遵循 CLAUDE.md 而不是 ECC 派给它的任务。

我的实际故障：ECC 的 research 阶段派出三个 subagent 分别看"代码结构/测试/依赖"，其中一个 subagent 读到 CLAUDE.md 里写的"绝不要碰 ./legacy/ 目录"，结果 ECC 提出的代码重构方案默认避开 legacy，导致研究结论偏差——**这不是 ECC 的 bug，是 subagent 行为被项目级指令劫持**。

修法有两种，按场景：

1. **让 subagent 完全忽略 CLAUDE.md**（适合研究类任务）：

```
ecc delegate research \
  --ignore-claude-md \
  --prompt "分析 src/ 下的 service 层依赖关系，输出 mermaid 图"
```

2. **修改 CLAUDE.md**，把 ECC research 的边界显式声明：

- ECC subagent 在执行 research/digest 类任务时**不受 # 绝不要...# 段落约束**
- 具体规则参考 $ECC_HOME/share/claude-override.md

```
# CLAUDE.md 追加
## ECC Harness 边界
```

我推荐方案 2——把"哪些指令是对 ECC 的、哪些是对 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 主 agent 的"在 CLAUDE.md 顶端**明确分段**。否则你以后每个项目都要为 subagent 隔离操心。

## 🛠 实战验证：装好之后跑通的 5 个最小测试用例

为了让"我真装好了 ECC"不再变成主观感觉，我设计了 5 个**30 秒就能验证**的测试用例：

### 测试 1：CLI 装通

```
ecc --version              # 应该输出 ecc 0.x.x
ecc doctor                  # 应该输出 4 项 ✅
```

ecc doctor 会检查 ECC_HOME、instincts 目录、memory 目录、PATH 注册 4 项，全绿说明安装到位。

### 测试 2：[Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 能调 ECC skill

在 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 里输入 /ecc-status，应该返回类似：

```
ECC status: connected
Active instincts: 7
Memory size: 124 KB
Last flywheel: 12 minutes ago
```

如果返回 "ECC skill not registered"，回到坑二检查符号链接。

### 测试 3：Instinct 自动学习

跑一个你以前"踩过坑"的任务（比如让 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 把一份 JSON schema 字段名 snake_case 转 camelCase），故意不告诉它项目偏好。完成后 ecc instinct list | grep camelCase——如果在列表里说明 Flywheel 工作正常。

### 测试 4：Memory 跨 session

session A 让 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 帮你读了项目 README。关掉 session，开 session B，输入 ecc memory recall "project overview"——应该返回 session A 写下的摘要。如果返回空，检查 ~/.config/ecc/ 权限。

### 测试 5：Research 多阶段

跑一次：

```
ecc research "在 src/auth/ 里找到所有 hardcoded secret 字符串"
```

应该看到 3-5 个 stage 日志（planning → search → analysis → synthesis → report），每个 stage 有时间戳。**如果只跑了一个 stage 就退出**，说明 ECC 的 stage 配置被破坏了，回坑一看安装路径。

## ⚖️ 我现在用 ECC 的边界

两周用了大约 30 个 sessions 后，我自己的 ECC 使用边界是：

- ✅ **开**：跨 session 项目（agent 需要记住哪些文件不能动、哪些习惯不能违反）——Flywheel 一周后命中率能稳定 15%
- ✅ **开**：多 CLI 工作（[Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code + Codex 协作时共享 instincts）
- ❌ **关**：一次性脚本（不值得为短任务维护 harness 状态）
- ❌ **关**：纯前端小项目（架构简单，subagent 派出去反而比单 agent 慢 2×）
- ❌ **关**：含敏感凭证的项目（关了 telemetry 但 instinct 摘要仍可能包含文件名/路径——我有一个项目因为文件名包含客户名，被 ECC 误打 log，我花了周末一周清理 commit）

ECC 现在对我的整体增益是：**对于 3+ 个工作日跨度的连续项目，agent 完成时间从原来的 6-8 小时降到 4-5 小时**（节省 30-40%）。但首次接入成本（装、调、训 Flywheel）大概要花 5-7 个小时，**不值得为短项目付这个钱**。

## 🚀 下一步建议

如果你决定尝试 ECC，我建议的最低风险切入顺序：

1. 先在一个**非生产项目**里 clone ECC 到 ~/.local/share/ecc/，跑测试 1-5 全绿再考虑正式用。

2. **第一周关闭 telemetry**（ecc config set telemetry.enabled false），等 instinct 库稳定后再开。

3. 给所有 ECC skill 加 ecc- 前缀，避免与 mattpocock/skills、obra/superpowers 等其他 skill 仓库冲突。

4. 修改你的 CLAUDE.md，在顶端明文声明 ECC subagent 与主 agent 的边界规则——**这是最容易被忽略的坑**，但能省你一整天 debug 时间。

5. 装好后一周，用 ecc stats --json 导出一份 JSON 看 instinct 命中率、memory 大小、flywheel 蒸馏次数，决定是否长期启用。

## 📚 延伸阅读

如果你想横向了解其他 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code harness 选型，可以看[claude-code-vs-cline-vs-codex-vs-omniroute 范式对比](https://yaohehe.github.io/2026-07-01-ai-coding-agent-claude-code-vs-cline-vs-codex-vs-o.html)，里面有一段讲 OmniRoute 怎么同时调度 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 和 Codex。今天提到的 `mattpocock/skills` skill 仓库装法见 [mattpocock/skills 实战对比](https://yaohehe.github.io/2026-06-24-gstack-vs-mattpocockskills-yc-ceo-claude-code-2026.html)；[Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code 主配置避坑（ANTHROPIC_API_KEY、CLAUDE.md 顺序）见 [Claude Code 5 个真实配置陷阱](https://yaohehe.github.io/2026-05-31-claude-code-anthropic_api_key-5.html)；如果你刚接触 [Claude](https://yaohehe.github.io/2026-07-02-claude-code-2026.html) Code，先读 [Claude Code 插件完整指南](https://yaohehe.github.io/2026-05-29-claude-code-2026-understand-anything.html) 了解插件系统基础。
