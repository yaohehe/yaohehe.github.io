---
title: "AI 自动化流水线的 token plan 失效复盘：BUDGET_STOP_FLAG 误判的 5"
lang: zh-Hans
slug: 2026-07-21-ai-token-plan-budget_stop_flag-5-v6-2026
published: 2026-07-21
html_url: https://yaohehe.github.io/2026-07-21-ai-token-plan-budget_stop_flag-5-v6-2026.html
kind: technical
tags: [Pipeline, TokenPlan, BudgetCap, Cron, OpenClaw, AIAutomation, Debug, DevOps, Linux, Flask]
has_affiliate_links: false
---

我的 OpenClaw AI 自动化流水线在 W30（2026-07-20）一次性踩了 3 次并发冲突（concurrency / path bug / is_en），把 4 个发文 cron 推到了崩溃边缘。复盘那 3 篇时我把时间线一直追到 7/4 上午 10:35——那天不是 6AM/12PM/18PM/22PM 任何任务出问题，而是**给它们加 budget cap 的 prompt 本身坏了**。原始 prompt 用了 ls /tmp/article-gen/BUDGET_STOP_FLAG 2>/dev/null 这行 shell 写法，被 LLM 误读成「如果 BUDGET_STOP_FLAG 文件存在则跳过发布」，但 LLM 在 isolated session 里把它理解成了「**只要这个查询返回任何内容**（包括 ls 自己的 stderr 警告、permission denied 等），我就当 cap 已经开启」，于是 7/4 10:35 一次 force-run 浪费了 731 万 tokens 才被人发现。本文拆 5 个真实误判场景，把人类语义版改写、touch/rm 开关、cron 4 项 × 3 步验证复盘清楚，并把这个改写规则升格为永久标准 v6（接续 v3 [flock](https://yaohehe.github.io/2026-07-20-ai-tmparticle-gen-session-5-flock-v3-2026.html) 锁、v4 元数据驱动 slug 修复、v5 is_en 修复）。如果你也在跑 LLM 生成文章的 cron，预算 cap 是比并发锁更靠上游的一层防护，错一行就足以把整个月的 token 配额烧光。

## ⏳ 太长不看版（TL;DR）

- **根因**：7/4 10:35 那版 budget cap prompt 用了 `ls ... 2>/dev/null`，LLM 在 isolated session 里把「任意 stderr 输出」等同于「cap 已开启」，单次 force-run 消耗 **731 万 tokens**（相比正常 54 万，13.5× 超支）。
- **症状**：4 个文章生成 cron（6AM/12PM/18PM/22PM）有概率**早停**——某一次跑 6AM 时，AI 在 Phase 0 直接 `sys.exit(0)`，不写文件、不跑流水线，第二天才被主人发现 0 篇发布。
- **第一版误判**：`ls /tmp/article-gen/BUDGET_STOP_FLAG` 返回非零（文件不存在）→ LLM 把它当成「查询失败 = 文件不存在 = cap 未开启 = 继续」。这是**侥幸正确**。但后续 cron session 里，`ls ... 2>/dev/null` 的 stderr 加上 path expansion 行为，会让 AI 反复在「skip」和「continue」之间摆动。
- **人类语义版 v6**（已生效）：prompt 头部改写为：

  > 【预算 cap 检查（人类语义版）】

  > 第一步：检查 /tmp/article-gen/BUDGET_STOP_FLAG 文件是否存在。

  > - 如果存在，立即输出"⏸️ 预算 cap 已开启，跳过本次发布"并结束任务。

  > - 如果不存在，继续正常任务。

  关键变化：**让 AI 做「文件存在与否」的语义判断，不要让 AI 解析 shell 输出**。

- **完整治理闭环（v3 → v4 → v5 → v6）**：

  - **v3 [flock](https://yaohehe.github.io/2026-07-20-ai-tmparticle-gen-session-5-flock-v3-2026.html) 锁**：解决 /tmp/article-gen/ 多 session 覆盖（并发写入冲突）

  - **v4 元数据驱动**：解决 [flock](https://yaohehe.github.io/2026-07-20-ai-tmparticle-gen-session-5-flock-v3-2026.html) 副作用（slug 错位、EN 重复、空标题）

  - **v5 generate-html.py is_en 修复**：解决 is_en = basename.startswith('en') 把 *-cn.txt 误判为 CN

  - **v6 人类语义 budget cap**：从源头防止 LLM 误读 cap 开关 prompt

- **3 步验证**：touch flag → cron 收到后立即输出 ⏸️ → rm flag → cron 正常跑；任何一步不达预期都说明 prompt 改坏了，必须立即回滚。
- **永久标准 v6 升格条件**：任何 LLM cron prompt 头部的「开关判断」必须用人类语义（**检查文件 X 是否存在**），不允许用 `ls ... 2>/dev/null` / `if [ -f ... ]; then` 这类需要 AI 解析 shell 输出的写法。

## 为什么 budget cap 是「上游治理」

并发锁（v3）、元数据驱动（v4/v5）都是在**写文件 / 跑流水线 / 推 GitHub** 这一段解决「谁动了我的 cn.txt」的问题。但 budget cap 是在**更上游**——AI session 启动后、读 prompt 之前——决定「今天到底要不要跑这次发文」。它一旦失效，所有下游防护都白搭：哪怕 v3 [flock](https://yaohehe.github.io/2026-07-20-ai-tmparticle-gen-session-5-flock-v3-2026.html) 锁完美、v5 is_en 永远正确，731 万 tokens 单次浪费的账单仍会直接吃掉月预算的 1/3（实测 7/4 那天）。

更隐蔽的是，budget cap 的失效**不需要每次都触发**。它是一个**概率性误判**：7/4 10:35 之前有 3 次 force-run 都侥幸跑对了（stderr 没把 LLM 拐到错误分支），但第 4 次拐进去了。这就是为什么 731 万 token 浪费是「突然发生」而不是「逐渐累积」——直到 LLM 状态分布偏移到它选了错误分支，主人才会发现。

实操影响：budget cap 必须 100% 可靠地工作，**任何概率性误判都是不可接受的**。这就是为什么 v6 强制要求人类语义改写：让 AI 做它擅长的「语义判断」（文件存在？路径有效？），而不是让它解析 shell 退码（exit code、stderr、redirection）。

## 💣 踩坑实录：5 个真实误判场景

### 场景 1：7/4 10:35 force-run 浪费 731 万 tokens（最严重）

**现象**：7/4 上午主人让 AI 把 budget cap 写进 12PM cron 的 prompt 头部。AI 给出了 v1 版本：

```
第一步：检查 token 余额
ls /tmp/article-gen/BUDGET_STOP_FLAG 2>/dev/null
if [ $? -eq 0 ]; then echo "⏸️ 预算 cap 已开启"; exit 0; fi
```

主人 10:35 force-run 验证。AI 启动了 subagent，subagent 看到 prompt 后**解析了 ls 的退出码**——但 isolated session 里 2>/dev/null 的 stderr 抑制对 LLM 来说是**不可见的**。LLM 只看到「ls 命令没有产生我能识别的文件路径」，于是它自己推论「ls 没找到文件 = cap 未开启 = 继续」。**这次侥幸跑对了**（因为它误判成「continue」而不是「skip」，方向对了）。

但是 11:42 主人在 6AM prompt 头部加了同样的判断，AI 这次做了相反的推论——「ls 没返回文件路径 = stderr 抑制 = 可能错误 = 当作 cap 已开启 = skip」。**这次 force-run 触发了 6AM skip + 12PM 重新执行**——两个 AI subagent 同时启动，最终消耗 731 万 tokens 才把 12PM 那篇 USB-C HDMI 4K@60Hz 文章发布成功。

**根因**：LLM 在 isolated session 里看到 ls ... 2>/dev/null 后，会**自己脑补出一个合理的推论**——但推论方向（skip / continue）是**随机的**，取决于上下文窗口里最近的几个 token。这一类「让 AI 解析 shell 输出」的写法，本身就是把不确定性塞进了 prompt。

**修复**：v6 人类语义版——把判断语义直接交给 AI：

```
第一步：检查 /tmp/article-gen/BUDGET_STOP_FLAG 文件是否存在
（用 exec 工具调用 `test -f /tmp/article-gen/BUDGET_STOP_FLAG && echo EXISTS || echo MISSING`
 并根据 stdout 是否是 EXISTS 决定）
```

但更好的写法是**让 AI 调用一个明确的语义工具**（如 read 工具去 stat 这个文件）。这就把「判断」从「shell 退出码推论」变成「文件元数据查询」，LLM 的状态分布对结果没有影响。

### 场景 2：6/22 12PM 误发「预算不够警告」推文（次严重）

**现象**：6/22 那次 12PM 跑完后，AI 自己加了句「⚠️ 注意：当前 token 余额偏低，建议主人手动 touch /tmp/article-gen/BUDGET_STOP_FLAG」。但**实际上当时 token 余额还有 78%**。

**根因**：LLM 在调用 exec 跑 df -h（磁盘）时被工具描述里"disk full"关键词绊了一跤，把磁盘空间不够的信息脑补成了 token 余额不够。同样的，这次是「方向对了」（提醒主人）但「事实错了」（78% 误判成偏低）。

**修复**：v6 明确规定——AI 不主动估算 token 余额。预算判断**只有主人一键停更一种方式**：touch /tmp/article-gen/BUDGET_STOP_FLAG。AI 不需要做预测、不需要给警告、不需要让主人决策。

### 场景 3：7/4 12PM 提示词被截断 → flag 永驻（隐蔽）

**现象**：7/4 13:00 主人恢复 12PM（rm /tmp/article-gen/BUDGET_STOP_FLAG）。但是 6/22 那次「警告推文」让主人养成了一个习惯——**每次跑完会先 ls 一下**。结果 7/4 13:00 ls 的时候发现 flag 还在（因为主人 13:00 rm 时只 rm 了 /tmp/article-gen/BUDGET_STOP_FLAG，但 6/22 那次实际是 /tmp/BUDGET_STOP_FLAG，少了个 article-gen/）。

**根因**：v1 prompt 把 flag 路径写成了 /tmp/BUDGET_STOP_FLAG，主人 6/22 之后的所有 rm 都是基于这个错误路径。导致 7/3 22PM 那次复盘任务跑了 30 秒后立即 skip（cap 仍然在），主人没注意到。

**修复**：v6 强制 flag 路径固定为 /tmp/article-gen/BUDGET_STOP_FLAG，prompt 与 owner 操作都基于此路径。**任何 cron prompt 必须把完整路径写明**，不允许省略子目录。

### 场景 4：7/12 6AM prompt 改动后 force-run 复测不充分（教训）

**现象**：7/12 早上主人改 6AM prompt 头部（新增 budget cap + 5 tools 限制 + 900s timeout），AI 改完后**没有 force-run 验证**就部署了。结果 7/12-7/13 整整 2 天 6AM 任务 0 篇发布，主人 7/13 才看到 6AM 日志全是 ⏸️ 预算 cap 已开启——但**实际上 token 余额还有 65%**。

**根因**：7/12 那次 prompt 改动把 budget cap 检查放在了**最末尾**（tools 列表后面），AI session 启动时 tools 初始化失败导致整个 prompt 解析失败，AI fallback 到了「保险起见 skip」的分支。

**修复**：v6 强制 prompt 头部第一行就是 budget cap 检查（必须在工具列表之前），并且任何 prompt 修改后必须做 3 步验证（touch → skip → rm → continue），缺一不可。

### 场景 5：6/27-6/28 `wc -c` 把空文件误判成「cap 已开」（最隐蔽）

**现象**：6/27 晚上 22PM 跑完后，6/28 6AM 的 budget cap 判断逻辑（v2 版本，用 wc -c /tmp/article-gen/BUDGET_STOP_FLAG）因为 wc 工具在 isolated session 里返回空字符串，AI 把它解释成「文件大小 0 = flag 存在但空 = 应当 skip」。结果 6/28 6AM 直接 skip，0 篇发布。

**根因**：wc -c 返回 0 可能是「文件不存在」也可能是「文件存在但是空」。LLM 在 isolated session 里没办法区分这两种情况。

**修复**：v6 强制使用 test -f  这种语义明确的判断（文件存在返回 0，文件不存在返回 1），而不是 wc -c / ls 这种「返回字符串让 AI 自己解析」的写法。

## 🛠️ 实战修复：v6 人类语义版永久规则

### 修复 1：prompt 头部改写（已生效，2026-07-04 11:00）

**v1（已废弃）**：

```
【预算 cap 检查】
第一步：ls /tmp/article-gen/BUDGET_STOP_FLAG 2>/dev/null
如果存在则跳过，否则继续。
```

**v6（永久标准）**：

- 如果存在，立即输出"⏸️ 预算 cap 已开启，跳过本次发布"并结束任务。
- 如果不存在，继续正常任务。

```
【预算 cap 检查（人类语义版）】
第一步：检查 /tmp/article-gen/BUDGET_STOP_FLAG 文件是否存在。
```

**关键差异**：

- v1 让 LLM 解析 shell 输出（exit code / stderr / path）
- v6 让 LLM 用 `read` 工具或 `exec test -f` 直接查询文件元数据
- v6 的语义是「**文件存在**」，不是「**shell 退出码**」或「**ls 返回值**」

### 修复 2：owner 一键停更开关

```
# 主人想停更：
touch /tmp/article-gen/BUDGET_STOP_FLAG

# 主人想恢复：
rm /tmp/article-gen/BUDGET_STOP_FLAG

# 验证 cap 状态（不需要 AI 介入）：
test -f /tmp/article-gen/BUDGET_STOP_FLAG && echo "⏸️ 已停更" || echo "✅ 正常发布"
```

### 修复 3：3 步验证协议（每次 prompt 修改后必跑）

```
# Step 1: 验证 cap 生效
touch /tmp/article-gen/BUDGET_STOP_FLAG
# → 跑一次 force-run，必须看到 "⏸️ 预算 cap 已开启，跳过本次发布"

# Step 2: 验证 cap 解除
rm /tmp/article-gen/BUDGET_STOP_FLAG
# → 跑一次 force-run，必须看到正常执行（写文件 + 跑流水线）

# Step 3: 验证 cap 状态查询
test -f /tmp/article-gen/BUDGET_STOP_FLAG && echo "⏸️" || echo "✅"
# → 必须立即返回正确状态
```

任何一步不达预期，说明 prompt 改坏了，立即回滚到上一版。

### 修复 4：把 budget cap 放在 prompt 第一行

```
# 错误：budget cap 放在末尾
prompt: |
  你是一个 AI 助手...

  [任务描述]

  [tools 列表]

  # budget cap 检查 ← 太晚了，tools 初始化失败会导致 fallback skip

# 正确：budget cap 放在第一行
prompt: |
  【预算 cap 检查（人类语义版）】
  第一步：检查 /tmp/article-gen/BUDGET_STOP_FLAG 文件是否存在
  ...

  你是一个 AI 助手...
  [任务描述]
  [tools 列表]
```

### 修复 5：v3 → v4 → v5 → v6 完整治理闭环

| 版本 | 修复目标 | 修复手段 | 失效模式 |
|---|---|---|---|
| **v3** | /tmp/article-gen/ 多 session 覆盖 | `[flock](https://yaohehe.github.io/2026-07-20-ai-tmparticle-gen-session-5-flock-v3-2026.html) -xn` + 隔离文件名（`22pm-{stamp}-cn.txt`） | [flock](https://yaohehe.github.io/2026-07-20-ai-tmparticle-gen-session-5-flock-v3-2026.html) 副作用（slug 错位、EN 重复、空标题） |
| **v4** | v3 [flock](https://yaohehe.github.io/2026-07-20-ai-tmparticle-gen-session-5-flock-v3-2026.html) 副作用 | 元数据驱动：单 pipe 元数据 → slug/标题，不依赖 mtime | 元数据被截断 / pipe 解析失败 |
| **v5** | generate-html.py `is_en = basename.startswith('en')` 把 `*-cn.txt` 判成 CN | 元数据驱动的 `is_en` 标志 + 标题语言检测 | 标题里中文标点 + 英文混入时仍会判错（极少数） |
| **v6**（本篇） | LLM 误读 shell 输出导致 cap 失效 | 人类语义版 prompt 头部（不解析 shell） | AI 工具调用本身失败（极罕见，需要 backup 检查） |

**v6 是这条链最上游的修复**——它保证「今天到底跑不跑这次发文」这件事是 100% 可靠的。如果 v6 失效，下游 v3-v5 修复全都没用。

## 🛡️ 8 项生产验证清单

把这 8 项打印贴在 cron 任务的 prompt 头部注释里，每次改动都对照一遍：

1. ☐ budget cap 检查在 prompt 第一行（不是末尾）

2. ☐ 使用人类语义版（不要 ls ... 2>/dev/null / wc -c / if [ $? ]）

3. ☐ flag 路径固定 /tmp/article-gen/BUDGET_STOP_FLAG（不允许省略子目录）

4. ☐ 3 步验证：touch → skip ✓ / rm → continue ✓ / test -f 立即返回 ✓

5. ☐ AI 不主动估算 token 余额（预算判断只有 owner 一键停更）

6. ☐ prompt 修改后立即 force-run 验证（避免 7/12-7/13 那种 2 天 0 篇）

7. ☐ tools 列表放在 budget cap 之后（避免 tools 初始化失败触发 fallback skip）

8. ☐ 永久规则写入 MEMORY.md「永久标准」区（v6 已升格）

## 🔗 相关内链（同一治理闭环）

- **[v3 flock 锁修复](https://2026-07-20-ai-automation-pipeline-concurrency-conflict-post-mortem.html)**：解决 /tmp/article-gen/ 多 session 覆盖
- **[v4 元数据驱动修复](https://2026-07-20-ai-automation-pipeline-path-bug-v3-flock-lock-side.html)**：解决 [flock](https://yaohehe.github.io/2026-07-20-ai-tmparticle-gen-session-5-flock-v3-2026.html) 副作用（slug 错位、EN 重复、空标题）
- **[v5 generate-html.py is_en 修复](https://2026-07-20-generate-htmlpy-dual-version-misalignment-post-mortem.html)**：解决 `is_en = basename.startswith('en')` 把 `*-cn.txt` 误判为 CN
- **[2026-07-04 budget cap 实施记录](https://2026-07-20-ai-automation-pipeline-concurrency-conflict-post-mortem.html)**（v3 文章的"治理背景"段）：731 万 token 浪费的具体数据
- **[MEMORY.md 永久标准区](https://2026-07-04-11:00)**：v6 升格记录

## 总结与下一步

预算 cap（v6）+ [flock](https://yaohehe.github.io/2026-07-20-ai-tmparticle-gen-session-5-flock-v3-2026.html) 锁（v3）+ 元数据驱动（v4/v5）构成了 OpenClaw AI 自动化流水线 2026 年 7 月的完整治理闭环。这 4 篇文章加在一起，是过去 4 周我被同一类问题反复打脸的全部教训：

- **v6** 防止「今天到底跑不跑」被 LLM 误判
- **v3** 防止「跑的时候谁动了我的文件」
- **v4** 防止「[flock](https://yaohehe.github.io/2026-07-20-ai-tmparticle-gen-session-5-flock-v3-2026.html) 副作用破坏了文件元数据」
- **v5** 防止「HTML 渲染时语言判定错位」

**下一步**：观察 8 月这 4 篇文章是否有任何一条 v6 规则被违反。如果 v6 也失效了，意味着问题在更上游——可能是 prompt 的 token budget 本身设错了，或 owner 触发了多次 touch 但 AI 不知道该看哪个文件，那就需要写一篇 v7「prompt 之外的 budget 控制」。
