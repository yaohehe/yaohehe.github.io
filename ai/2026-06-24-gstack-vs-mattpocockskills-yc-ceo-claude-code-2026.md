---
title: "gstack vs mattpocock/skills：YC CEO 的 Claude Code 配置强在哪"
lang: zh-Hans
slug: 2026-06-24-gstack-vs-mattpocockskills-yc-ceo-claude-code-2026
published: 2026-06-24
html_url: https://yaohehe.github.io/2026-06-24-gstack-vs-mattpocockskills-yc-ceo-claude-code-2026.html
kind: technical
tags: [AI coding, gstack, mattpocock/skills, 工具横评]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-06-24-gstack-vs-mattpocockskills-how-garry-tans-claude-c-en.html
---

Garry Tan 开源的 gstack 上线数周斩获 66K GitHub Stars，MIT 许可，免费。它把 [Claude](https://yaohehe.github.io/2026-06-21-claude-code-mattpocockskills-3.html) Code 变成了一个「虚拟工程团队」——23 个斜杠命令覆盖从计划到发布再到复盘的完整产品周期。本文实战对比 gstack 与 mattpocock/skills，帮程序员选对工具。

## gstack 是什么？3 分钟搞懂核心价值

gstack（GitHub: garrytan/gstack）由 Y Combinator CEO Garry Tan 于 2026 年 3 月开源，66,000+ Stars，MIT 许可，35 位贡献者，相当一部分 commit 由 [Claude](https://yaohehe.github.io/2026-06-21-claude-code-mattpocockskills-3.html) Opus 4.6 协作完成。

与 mattpocock/skills 的通用工具包不同，gstack 是「opinionated」——每个命令背后都绑定了一套固定的研发工作流程。

安装只需一行：

```
git clone --single-branch --depth 1 https://github.com/garrytan/gstack.git ~/.claude/skills/gstack && cd ~/.claude/skills/gstack && ./setup
```

setup 脚本会自动在 ~/.claude/ 下生成 CLAUDE.md 配置片段，内容是 gstack 的使用规范——声明对所有网页浏览使用 gstack 的 /browse 命令，禁止直接调用 mcp__chrome__* 工具，以及可用斜杠命令清单。

## 5 个真实 gstack 工作流（实测）

### /review：代码审查，3 分钟完成

```
/review
```

输入项目路径，[Claude](https://yaohehe.github.io/2026-06-21-claude-code-mattpocockskills-3.html) Code 自动分析代码质量、安全隐患和风格问题，输出结构化审查报告。我在 TypeScript 项目上实测，单次审查覆盖 8 个文件，耗时约 90 秒。mattpocock/skills 里有 devops/review 吗？没有。gstack 的 /review 是专为 [Claude](https://yaohehe.github.io/2026-06-21-claude-code-mattpocockskills-3.html) Code 设计的，不是通用 lint 包装。

### /ship：部署工作流，Fly.io 一键上线

```
/ship
```

这个命令触发完整的上线流程：环境检查 → 构建 → 推送到远程 → 启动验证。我在实测中发现 /ship 默认目标是 Fly.io，如果你用其他平台（Railway、Vercel）需要手动指定 --target railway。这一点 gstack 的文档里有说明，但 CLAUDE.md 里没有默认值，需要在第一次用之前读一下。

### /qa：质量检查，覆盖率和回归测试

```
/qa
```

运行单元测试、集成测试，检查测试覆盖率，并与上次成功构建对比找退化。mattpocock/skills 的 testing/test 命令提供的是基础测试执行，不包含覆盖率分析和回归比对。gstack 的 /qa 更接近一个 QA 工程师的工作产出。

### /benchmark：性能基准测试

```
/benchmark
```

这个命令在本地跑性能测试，记录关键指标（延迟、吞吐量、内存占用），并生成对比报告。mattpocock/skills 里没有对等的 benchmark 工具。对于需要持续监控性能的后端服务，这个命令可以替代手动写 wrk/hey 脚本。

### /investigate：深度调试

```
/investigate
```

指定报错日志或异常行为，[Claude](https://yaohehe.github.io/2026-06-21-claude-code-mattpocockskills-3.html) Code 进入根因分析模式，追踪调用链、打印调试变量、提出修复建议。我在实测中发现这个命令对 Node.js 项目的帮助最大（因为 mcp__node__* 工具天然和 gstack 的调试流程兼容），对 Python 项目稍弱（需要手动指定 venv）。

## gstack vs mattpocock/skills：核心差异

| 维度 | gstack | mattpocock/skills |
|---|---|---|
| 定位 | 完整产品工作流 | 通用开发工具包 |
| 命令数量 | 23+（含角色型命令） | 23（devops/debug/testing） |
| 学习曲线 | 需要读 CLAUDE.md（约 1 小时） | 即装即用 |
| 适用场景 | 从零到一的完整产品 | 单点问题解决 |
| 隐私 | ⚠️ 收集遥测数据 | 无遥测 |
| 许可 | MIT | 未知（见仓库） |
| Stars | 66K | 活跃 |

**隐私红线**：有 Hacker News 用户发现 gstack 包含使用数据收集（telemetry）。我没有找到 gstack 官方对 telemetry 的说明页面（建议自行审计 ~/.claude/skills/gstack/ 目录下的 send-metrics.* 或 telemetry.* 文件确认最新行为）。如果你在处理敏感代码，这是首要考虑因素。

## 选哪个？决策树

```
是否需要完整产品工作流（计划→发布→复盘）？
├── 是 → gstack（/ship+/review+/qa+/investigate 全链路）
└── 否 → mattpocock/skills（即装即用，单点工具更丰富）

是否有隐私合规要求（企业内网/医疗/金融代码）？
├── 是 → mattpocock/skills（gstack 存在 telemetry 争议）
└── 否 → 两者均可考虑

是否需要 benchmark 命令？
├── 是 → gstack（mattpocock/skills 无此功能）
└── 否 → mattpocock/skills（通用工具覆盖更广）
```

## TL;DR

gstack 和 mattpocock/skills 不是同一种工具——gstack 是给「要用 [Claude](https://yaohehe.github.io/2026-06-21-claude-code-mattpocockskills-3.html) Code 完成整个产品」的人设计的，mattpocock/skills 是给「在日常开发中解决具体问题」的人设计的。如果你是独立开发者或小团队，gstack 的 /ship+/qa+/investigate 组合能节省至少 30 分钟/天的发布和调试时间，前提是你接受它的 telemetry 设计。如果你有隐私合规要求，mattpocock/skills 是更安全的选择。

## 延伸阅读
