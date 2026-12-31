---
title: "Open Code Review 1.15.7：没有 API 密钥时 ocr delegate 决定了什么"
lang: zh-Hans
slug: 2027-01-01-open-code-review-1157-api-ocr-delegate
published: 2027-01-01
html_url: https://yaohehe.github.io/2027-01-01-open-code-review-1157-api-ocr-delegate.html
kind: technical
tags: [AI编程, 代码审查, 确定性工程]
has_affiliate_links: false
---

*零密钥确定性层实测路径 · 依据本文步骤自绘示意图*

阿里巴巴开源的 Open Code Review（GitHub 仓库 alibaba/open-code-review，截至发稿 62,439 星）把自己定位成「确定性工程 × Agent」的混合代码审查工具。官方 README 列出的三个痛点是通用 Agent 做 PR 审查时的覆盖不全、位置漂移和质量随提示词波动；它的解法不是再写一段更长的提示词，而是把文件筛选、文件分组、规则匹配和评论定位放进不依赖模型的工程层。

这引出一个很实际的问题：如果你手头没有单独的模型 API 密钥，这套工具还剩什么可用？官方给出的答案是 delegation mode（委派模式），其中 ocr delegate preview 与 ocr delegate rule 两个子命令明确标注「no LLM required」。我实际下载了 2026-12-31 发布的 v1.15.7 Windows 官方二进制，用官方 sha256sum.txt 校验后，在一个自建的 14 文件 Git 仓库上逐条跑通了这两个命令，并对照仓库内的官方文档与 Go 源码核实每一条行为。本文不含任何联盟推广链接，所有数字均来自本机实测或官方一手文件，并逐处区分标注。

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 取证环境与边界

本机环境为 Windows 11（build 26300）、Git 2.55.0.windows.3（满足官方要求的 Git 2.41 及以上）、官方发布二进制 opencodereview-windows-amd64.exe。ocr --version 输出 open-code-review v1.15.7 (17813688) windows/amd64 built at: 2026-12-31T14:10:38Z；GitHub Release v1.15.7 发布于 2026-12-31T14:25:58Z，下载文件 64,500,736 字节，实算 sha256 为 2f0deadd244f4a488f94bda149310b38a52439bfcfb8fa7547a67538ee0155c4，与官方 sha256sum.txt 一致。

合成仓库先提交基线，再在 feature 分支上构造 14 个变更文件：正常的 src/app.py、src/main.go、src/config.json；默认排除名单里的 src/util_test.py、src/app.min.js、src/gen.pb.go、api/vendor/pkg.go、vendor/pkg.go；凭证路径 .env 与模板 .env.example；二进制 data.bin；README.md、docs/note.txt；以及空文件 src/empty.txt。全程零 API 密钥、零真实模型调用。

需要先把边界说清楚：本文是 CLI 黑盒实测加官方文档、源码交叉，不是对 LLM 审查质量的评测。所有「可审/排除」与「规则命中」都是确定性层的输出；我没有把代码送给任何模型，因此不评价它找出缺陷的准确率。官方 AACR-Bench v2.1 的 F1、精确率、召回率、平均耗时与平均 token 口径写在 README 中，judge 模型为 Claude Sonnet 5.5，那属于另一套评测，与本文的零密钥路径不是一回事。

## 第一道硬约束：三种模式看到的不是同一批文件

ocr delegate preview 支持三种目标模式：不带范围参数时是 workspace 模式，只比较工作区相对 HEAD 的变化；带 --from main 是 range 模式，比较 merge-base(from, to)..to；带 -c 加提交哈希是 commit 模式，比较该提交与其父提交。

在同一个仓库里，我实际看到 workspace 模式的 JSON 输出只有 total_files: 1，唯一可审文件是新建未跟踪的 src/untracked.py；而 --from main 的 range 模式给出 total_files: 14、merge_base: cbf9c72be81b13708515602ae4f1d4deeaaf99f0。同一条命令换一个模式，输入集合从 1 个文件跳到 14 个，且 range 模式明确排除暂存、未暂存和未跟踪改动。官方 delegate 文档也把这一点写进共享参数说明：range 与 commit 互斥，且必须把同一组范围参数同时传给 preview 和 rule，否则两步看的目标不一致。

还有个格式细节容易被脚本踩到：ocr review --preview --format json 返回的是 files 数组，每项带 will_review 布尔值；ocr delegate preview --format json 返回的是 schema_version 为 1 的对象，加 reviewable_files 与 excluded_files，后者每项都有 exclude_reason。两者不是同一套 schema，不能按同一个字段名解析。

## 14 个文件的筛选账单：3 可审、11 排除

在 --from main 的 range 模式下，14 个变更文件里只有 3 个进入 reviewable_files：src/app.py、src/config.json、src/main.go，覆盖率 3/14 = 21.43%。另外 11 个文件全部带明确排除原因：

| 排除原因 | 实测文件 | 数量 |
|---|---|---|
| secret_exclude | .env | 1 |
| unsupported_ext | .env.example、README.md、docs/note.txt、src/empty.txt | 4 |
| default_path | api/vendor/pkg.go、src/app.min.js、src/gen.pb.go、src/util_test.py | 4 |
| binary | data.bin | 1 |
| provider_directory | vendor/pkg.go | 1 |

这里有两个和直觉相反的点。第一，.env.example 在官方文档里被列为凭证路径的例外（模板文件不算密钥），但它仍以 unsupported_ext 被排除——「不是密钥」不等于「允许进入审查」，扩展名闸门还在前面。第二，vendor/pkg.go 与 api/vendor/pkg.go 明明同叫 vendor，却分别得到 provider_directory 和 default_path；官方文档解释了原因：diff provider 在仓库根目录直接跳过 vendor 等目录，发生在 include 评估之前，而 api/vendor 只是普通默认排除路径。

## include 不是白名单：能救回什么、救不回什么

官方 Review Rules 文档特意强调 include 不是 allowlist：它能放行被默认扩展名或默认路径挡住的文件，但不能覆盖显式 exclude、凭证路径、二进制文件或 diff provider 已跳过的根目录。我在项目级 .opencodereview/rule.json 里写入 include 与 exclude 后重跑，结果从 3 可审变成 6 可审：

```
{
  "include": [
    "**/*.txt",
    "**/*.md",
    "**/.env",
    "**/util_test.py",
    "**/api/vendor/**",
    "**/vendor/**"
  ],
  "exclude": ["**/app.py"]
}
```

| 文件 | 默认结果 | 加 include / exclude 后 | 说明 |
|---|---|---|---|
| README.md、docs/note.txt | unsupported_ext | 进入可审 | include 放行默认扩展名闸门 |
| src/util_test.py、api/vendor/pkg.go | default_path | 进入可审 | include 覆盖默认路径排除 |
| src/app.py | 可审 | user_exclude | 显式 exclude 优先级更高 |
| src/empty.txt | unsupported_ext | unchanged | 扩展名放行后暴露「无 diff hunk」 |
| .env | secret_exclude | 仍 secret_exclude | 凭证路径不可覆盖 |
| vendor/pkg.go | provider_directory | 仍 provider_directory | 根目录 provider 先于 include |
| data.bin、src/app.min.js、src/gen.pb.go | binary / default_path | 原样排除 | 未在 include 名单内 |

src/empty.txt 的排除原因从 unsupported_ext 翻成 unchanged，正好印证官方 Architecture 文档的机制：过滤之后 selectFiles 会把没有 hunk 的 Git diff 标成 unchanged，留在变更清单里供上下文参考，但不计费也不审查。空的新增文件就是这种情形。

## 规则解析的四层优先级与分组键

文件筛选是一层，规则解析是另一层。官方文档给出四层优先级，从高到低依次是 --rule 命令行覆盖、项目 .opencodereview/rule.json、全局 ~/.opencodereview/rule.json、二进制内置 system_rules.json；高层文件不存在时静默跳过，不报错；同一层内第一条匹配的 rules[].path 生效。

我用隔离的 USERPROFILE 临时目录做全局层实验，避免触碰真实用户主目录，实测四层 source 字段与文档完全对应：命令行覆盖给 custom，项目配置给 project，全局配置给 global，内置给 system。把项目规则写成大写后缀的 Go 递归通配去匹配 src/main.go，命中结果仍是 project，证明 glob 匹配大小写不敏感；项目与全局同时给 JSON 规则写不同文本时，项目层胜出。

分组逻辑可以从仓库内 Go 源码 internal/delegate/rulegroup.go 直接核对：GroupRules 的分组键是 source、pattern、text 三元组拼接，也就是规则文本相同但来源或匹配模式不同的两个文件，仍会被拆成不同组。实测 ocr delegate rule 把 5 个路径聚成 4 组：Python 系统规则 7,592 字符、Go 系统规则 10,843 字符、JSON 系统规则 85 字符（内容为「检查 JSON 键拼写，忽略值」）、以及 default 兜底规则 732 字符，README.md 与 docs/note.txt 同属兜底组。

一个关键观察：README.md 和 docs/note.txt 在 preview 里是被排除的，但把它俩传给 delegate rule 时依然拿到了规则。官方文档那句「路径规则决定查什么，不决定选哪些文件」不是措辞，而是两条彼此独立的确定性管线；把 preview 的可审清单直接当成 rule 的输入才是正确用法。

## merge_system_rule 与 .m 内容嗅探：两条容易漏掉的分支

项目规则默认替换同路径的系统规则。我在项目配置里给 Go 规则设 merge_system_rule 为 true 并写入 PROJECT GO MERGED，实测输出的规则长度从系统 Go 的 10,843 字符涨到 10,941 字符（净增 98 字符），前后拼接成 "## System-Specific Rules (Mandatory)"、分隔线、"## User-Specific Rules (Mandatory)" 与用户文本。而同配置里的 Python 规则未开合并，输出就只剩 15 字符的 PROJECT PY RULE。

第二条分支是 .m 文件内容嗅探。官方 Review Rules 文档写明 .m 同时属于 MATLAB 与 Objective-C，工具会读首个非空行判别；我把 src/matlab.m（x = [1 2 3];）和 src/objc.m（#import <Foundation/Foundation.h>）一起交给 delegate rule，两者都匹配同一条 .m 规则，却被分成 group 1（14,206 字符）和 group 2（18,918 字符），来源都是 system。如果在规则里显式给 .m 定义项目规则，就能绕过这种按内容分裂的分组。

## 从 preview 到评审清单：delegate 究竟交出了什么

官方 delegate 文档把宿主 Agent 的工作流拆成五步：preview 拿模式、引用元信息、可审清单与排除原因；rule 按规则内容分组；宿主用 Git 命令取 diff（range 用 git --no-pager diff --no-ext-diff --no-textconv --no-color <merge_base>..<to>，commit 用 git show，workspace 用 git diff HEAD 加 cat 读未跟踪文件）；逐文件记录 reviewed 或 skipped 并计算 coverage_rate；最后按 Critical/High、Medium、Low 分级报告，Low 级若无明显价值直接丢弃。

文档同时划清了模式边界：委派模式不需要在 OCR 里配置模型，但宿主 Agent 自身的订阅、用量上限与费用照常生效；宿主订阅不等于 OCR 原生模式的 API 凭据。也就是说，零密钥能拿到的是「选哪些文件、按哪套规则、覆盖率怎么算」这套确定性骨架，不是免模型的完整审查。

背景信息方面，我同时传 -b 与 -B 测了一次优先级：JSON 输出里的 background 取自文件，stderr 给出 [ocr] both --background and --background-file were provided; --background-file takes precedence and --background is ignored。这种「不报错但改了行为」的提示，正是确定性层需要用 stderr 而不是只看退出码核对的原因。

## 官方默认值清单（未在本机逐项压测）

以下数值来自仓库内官方文档与 ocr review --help，我逐字核对但没有在本机触发真实评审循环，因此标为官方默认值而非实测值：

- delegate 的 --max-git-procs 默认 16，--format 只接受 text 或 json，sarif 仅原生 review 支持；
- 原生 review 的 --concurrency 默认 8，--effort 默认 medium（low/medium/high 分别允许 1/2/3 轮）；
- --timeout 默认 15 分钟，按 effort 轮数乘成 15/30/45 分钟；单请求超时另由 OCR_LLM_TIMEOUT 或 provider 的 timeout_sec 控制，默认 300 秒；
- 分组上限每组 10 个文件；跨组只读证据块上限 800 token 且不超过提示词预算 10%；
- 未跟踪文件超过 8 MiB 不进入工作区快照（snapshot_size_limit）；单个 diff 超过 max_tokens 的 80% 判 too_large。

把「本机实测」与「官方声明」分开列，是为了避免把文档里的阈值误写成自己跑出来的数字。

## Troubleshooting：五个真实报错与处置

以下五条均为本机 v1.15.7 实际返回的 stderr 原文，退出码全是 1：

**报错一**：Error: only one review mode allowed (--from/--to or --commit)

同时传了 --from main 与 -c 加提交哈希。改用其中一种：范围比较用 --from（可配 --to），单提交用 -c，且 preview 与 rule 传同一组。

**报错二**：Error: invalid --format value "sarif": must be 'text' or 'json'

在 delegate preview 里指定 --format sarif。委派模式只输出给宿主 Agent 的规格文本或 JSON，需要 SARIF 请走原生 ocr review --format sarif。

**报错三**：Error: "ocr delegate rule" requires at least 1 argument(s) (<path...>)

delegate rule 不接收来自 stdin 或 preview 的隐式文件列表，必须显式传入路径；正确用法是把 preview 的 reviewable_files[].path 展开成参数。

**报错四**：Error: load rules: read rule file does-not-exist.json: open does-not-exist.json: The system cannot find the file specified.

--rule 指向不存在的文件时会硬失败，而项目层与全局层 rule.json 缺失却是静默跳过。自定义规则文件路径必须用能读取到的绝对路径或相对仓库根的正确路径。

**报错五**：Error: --from value "no-such-ref" is not a valid commit ref: fatal: Needed a single revision

范围模式启动前会校验引用可解析，失败即退出。先用 git rev-parse --verify 加引用名确认分支或提交哈希存在，再调用 delegate。

## FAQ

**Q：只装 ocr CLI、不配模型，能做完整代码审查吗？**

**A**：不能。零密钥路径只输出确定性规格：文件筛选、排除原因、规则分组和引用元信息；真正的缺陷判断仍由宿主 Agent 或原生模式的模型完成。官方 README 把「无单独密钥」明确导向 delegation mode，并注明宿主订阅的额度与费用照旧。

**Q：ocr review --preview 和 ocr delegate preview 该用哪个？**

**A**：两者都不调用模型，但输出字段不同。前者给 files[].will_review，用于核对原生评审入口；后者给 schema_version、reviewable_files、excluded_files[].exclude_reason，专为宿主 Agent 组装评审流程设计。写自动化脚本时按所需字段选，不要混用解析器。

**Q：为什么我在 include 里写了 .env 或 vendor，文件还是被排除？**

**A**：过滤有顺序。include 只能覆盖默认扩展名与默认路径，不能覆盖凭证路径（secret_exclude）、显式 exclude（user_exclude）、二进制文件，以及 diff provider 在仓库根目录直接跳过的目录（provider_directory）。需要改 vendor 根目录行为时，得先确认到底是 provider 层还是默认路径层命中，两者的处理入口不同。

**Q：规则分组为什么按「来源 + 模式 + 文本」，而不是只按文本？**

**A**：internal/delegate/rulegroup.go 的注释写明，如果只按文本分组，不同来源或不同匹配模式命中同一段规则时，组元数据 Source 与 Pattern 会对组内部分文件失真。因此只把三元组完全一致的文件放进同一组。

## 结语

Open Code Review 的确定性层做了一件很值得拆开看的事：它把「审哪些文件、排除原因是什么、按哪套规则查、覆盖率怎么算」从提示词里拿出来，变成可用 JSON 断言、可用退出码验证的工程步骤。我实际在 14 文件仓库上看到 3/14 进入可审、11 个文件带 5 类原因被排除，也看到 include 的边界、四层规则优先级与 .m 内容嗅探都能用 CLI 与源码同时对上。

如果你正在搭 AI 代码审查流程，可对照本站几篇同属「硬约束先于自由文本」的文章：[JSON Schema 校验层：八处「通过」却不对的数据](https://yaohehe.github.io/2026-11-19-json-schema.html) 讲断言有没有真正执行，[Claude Code 权限规则优先级](https://yaohehe.github.io/2026-12-27-claude-code-deny-ask-allow-15.html) 讲规则命中顺序，[LiteLLM 1.116.0 网关配置层](https://yaohehe.github.io/2026-12-31-litellm-11160.html) 讲默认配置在业务代码之前决定了什么；而 [GitHub REST API 批量提交排障](https://yaohehe.github.io/2026-12-31-github-rest-api-403-422.html) 则给出同类「先看退出码与响应头、再看正文」的取证习惯。本文所有命令行输出与规则长度均为 2027-01-01 本机 v1.15.7 实测，官方默认值已单独标注，工具版本更新后建议按同样方法复跑确认。
