---
title: "Recall配置与跨会话记忆实战：让Claude Code记住整个项目的5个真实陷阱"
lang: zh-Hans
slug: 2026-06-27-recall-claude-code-5
published: 2026-06-27
html_url: https://yaohehe.github.io/2026-06-27-recall-claude-code-5.html
kind: technical
tags: [Recall, 记忆工具, AI编程, 跨会话, 工作流优化]
has_affiliate_links: true
---

## [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 跨会话记忆丢失：我的第 47 次重复解释

用 [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 写大项目最烦的不是代码本身，而是每次开新会话都要说："这个项目用的是 FastAPI + React，前端跑在 localhost:5173，后端 API 在 8000，数据库是 PostgreSQL 15，.env 里有 DATABASE_URL..."

直到我装了 Recall——这个 GitHub 上刚发布的本地离线记忆工具，声称能"让 [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 记住整个项目"。

配置完 3 个项目后，我发现它确实管用，但踩了 5 个真实的坑。

> ⚠️ **联盟声明**：本文含 [Amazon](https://www.amazon.com/?tag=techpassive-20) 联盟链接，购买后我能获得少量佣金，不额外增加你的成本。

## Recall 是什么？解决了什么问题

Recall 是一个 [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 插件，通过**本地摘要层**在会话之间保持项目上下文。它不依赖云端，数据全留在本地，Python 编写，MIT 许可证。

核心思路：

1. 你在项目中首次使用 /recall remember 触发摘要生成

2. Recall 扫描项目文件，生成结构化摘要（架构/依赖/配置/关键模式）

3. 下次新会话启动时，[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 自动加载这些摘要，跳过重复解释

**适用场景**：

- 多服务架构项目（前端+后端+数据库）
- 长期维护项目（3 个月前的决策需要可追溯）
- 多语言混合项目（Python + TypeScript + SQL）

**不适用场景**：

- 一次性脚本项目（每次都是 greenfield）
- 超大单体项目（>100 万行代码，摘要层也会膨胀）
- 需要严格安全隔离的环境（仍需人工审核摘要内容）

## 🛠️ 安装与基础配置

### 第一步：安装 Recall

```
claude mcp add recall npx -y @raiyanyahya/recall
```

验证安装成功：

```
claude
# 在 Claude Code 中输入
/recall help
```

应该看到 Recall 的命令列表。

### 第二步：在项目中初始化

```
cd ~/projects/your-project
claude
# 输入
/recall init
```

这会在项目根目录创建 .claude/recall/ 目录结构：

```
.claude/recall/
├── config.json          # 项目级配置
├── summaries/           # 生成的摘要文件
│   └── architecture.md  # 项目架构摘要
└── memory.log           # 记忆操作日志
```

### 第三步：生成第一个摘要

```
/recall remember "Initial project structure"
```

Recall 会扫描：

- `package.json` / `requirements.txt` / `pyproject.toml`（依赖）
- `src/` / `lib/` 目录结构（代码组织）
- `.env.example` / `config/`（配置）
- Git 历史摘要（最近的 commit 类型）

生成摘要后，下一次新会话启动时 [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 会自动读取。

## 💣 踩坑录：5 个真实陷阱

### 陷阱一：summarizer 令牌计算不准，导致大项目摘要被截断

**问题现象**：

项目有 8 万行代码，/recall remember 后摘要只有 200 行，明显被截断。[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 新会话里说"我看到项目有 FastAPI 后端"，但问它"数据库连接字符串在哪里"就答不上来。

**原因分析**：

Recall 的 summarizer 默认 max_tokens=2000（根据 GitHub README），但这个限制是**硬截断**，不是按语义段落切分。8 万行项目 → 摘要 → 200 行 → 大量上下文丢失。

**解决方案**：

在项目 .claude/recall/config.json 中调整：

```
{
  "summarizer": {
    "max_tokens": 8000,
    "chunk_overlap": 200
  },
  "scan": {
    "exclude": ["node_modules", "__pycache__", ".venv", "dist"]
  }
}
```

**验证方法**：

```
/recall status
# 查看上次摘要的 token 计数
# 确保 "Tokens used" < "Max tokens"
```

---

### 陷阱二：summaries 目录未加入 .gitignore，机密信息泄露

**问题现象**：

我在 .claude/recall/summaries/architecture.md 里看到摘要包含了 .env 的变量名（虽然不是值），还看到了内部 API 密钥的部分路径。推送到 GitHub 后越想越不对劲。

**原因分析**：

Recall 默认把摘要写入 .claude/recall/summaries/，而很多项目的 .gitignore 没有排除 .claude/ 目录（或者根本没有 .gitignore）。

**解决方案**：

```
# 检查 .gitignore
cat .gitignore | grep .claude
# 如果没有，添加
echo ".claude/" >> .gitignore

# 同时排除 summaries 目录
echo "**/.claude/recall/summaries/**" >> .gitignore
```

**验证方法**：

```
git status
# 确保 .claude/ 不在 staged 文件里
```

> ⚠️ **安全提醒**：即使摘要不包含明文密钥，也不建议把项目记忆上传到公网仓库。[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 自身也有 CLAUDE.md / MEMORY.md 敏感信息问题，这是 AI coding 工具的共同安全挑战。

---

### 陷阱三：多项目记忆混乱，[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 加载了错误项目的摘要

**问题现象**：

我同时维护 3 个项目：A（电商后端）、B（博客前端）、C（内部工具）。在项目 A 工作时，[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 说"我看到这是一个博客项目"——它加载了项目 B 的摘要。

**原因分析**：

Recall 默认按项目路径识别，配置文件存在 .claude/recall/config.json。但如果 3 个项目都在 ~/projects/ 目录下，且 [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 是全局安装的，**路径解析可能混淆**。

**解决方案**：

每个项目用显式项目 ID：

```
// .claude/recall/config.json
{
  "project_id": "ecommerce-backend-prod",
  "project_name": "A电商后端",
  "active": true
}
```

```
# 切换项目前先清理当前会话记忆
/recall forget
# 然后在新项目目录重新 init
```

---

### 陷阱四：config.json 优先级覆盖，导致全局设置失效

**问题现象**：

我在 ~/.claude/recall/global-config.json 配置了默认 summarizer 设置，但项目级 .claude/recall/config.json 没有设置相同字段，新会话启动时 Recall 报"config key missing"错误。

**原因分析**：

Recall 的配置优先级是：**项目级 config.json > 全局 config.json**，但某些字段（如 project_id）在项目级缺失时会触发验证错误，而不是回退到全局值。

**解决方案**：

确保项目级 config.json 包含所有必需字段：

```
{
  "project_id": "your-project-unique-id",
  "project_name": "项目名称",
  "active": true,
  "summarizer": {
    "max_tokens": 4000,
    "chunk_overlap": 200
  },
  "scan": {
    "exclude": ["node_modules", ".venv", "__pycache__"]
  }
}
```

---

### 陷阱五：召回延迟感知——[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 在长思考后才加载摘要

**问题现象**：

我新建会话，第一条消息问"这个项目的测试框架是什么"，[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 答不上来。等了 10 秒后再说一遍同样的问题，它就答对了。

**原因分析**：

Recall 的摘要加载发生在**首次 UserPromptSubmit 之后**，不是会话启动时。[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 的思考模型先运行，然后才触发 hook 加载记忆，有约 5-15 秒延迟（取决于项目摘要大小）。

**解决方案**：

在新会话的第一条消息里**主动触发加载**：

```
# session start message
/recall load
然后告诉我这个项目的测试框架是什么
```

或者在 ~/.claude/settings.json 里加启动钩子：

```
{
  "hooks": {
    "OnConversationStart": [
      "recall load"
    ]
  }
}
```

## Recall vs Codex Memory MCP：选哪个

| 维度 | Recall | Codex Memory MCP |
|---|---|---|
| 数据存储 | 本地文件（.claude/recall/） | Neo4j 图数据库 |
| Token 开销 | 摘要层，省 token | 完整知识图谱，token 消耗更大 |
| 配置复杂度 | 低（JSON 配置） | 高（Neo4j + Docker + bolt://） |
| 适用项目规模 | 中小项目（<10 万行） | 大型代码库（>50 万行） |
| 多语言支持 | 通用（摘要层与语言无关） | 158 语言（代码索引强） |
| 隐私 | ✅ 完全本地 | ⚠️ 需要 Neo4j 本地部署 |

**我的选择**：

- 个人博客项目（几千行）→ Recall ✅
- 公司大型单体（50 万行+）→ Codex Memory MCP ✅

## 总结：该不该装 Recall

**装 Recall 如果**：

- 你有 3 个以上正在维护的项目
- 每次开新会话都要重复解释项目背景
- 重视数据隐私，不想把项目信息上传到任何云端
- 项目规模在 1 万-10 万行代码

**不装 Recall 如果**：

- 你的项目每次都是 greenfield（全新项目）
- 你已经有成熟的 `CLAUDE.md` / `MEMORY.md` 工作流
- 你的项目 >50 万行，需要更强大的知识图谱

Recall 不是 [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code 记忆问题的终极解，但它填补了"轻量摘要层"的空白——不需要 Neo4j，不需要 Docker，一行命令安装，本地文件存储，对隐私敏感型开发者非常友好。

---

**相关工具横评**：
