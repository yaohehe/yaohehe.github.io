---
title: "Recall Setup and Cross-Session Memory实战"
lang: en
slug: 2026-06-27-recall-setup-and-cross-session-memory-5-real-traps-en
published: 2026-06-27
html_url: https://yaohehe.github.io/2026-06-27-recall-setup-and-cross-session-memory-5-real-traps-en.html
kind: technical
tags: [Recall, memory tool, AI coding, cross-session, workflow optimization]
has_affiliate_links: true
---

## [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code Context Loss: My 47th Time Explaining the Same Project

The worst part of using [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code on large projects isn't writing code — it's starting a new session and having to say: "This project uses FastAPI + React, frontend runs on localhost:5173, backend API on 8000, PostgreSQL 15, DATABASE_URL is in .env..."

Then I installed Recall — a local offline memory tool that claims to "let [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code remember your whole project."

After configuring it across 3 projects, I can confirm: it works, but I hit 5 real traps.

> ⚠️ **Affiliate Disclosure**: This article contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links. I earn a small commission at no extra cost to you.

## What Is Recall? Problem It Solves

Recall is a [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code plugin that maintains project context across sessions through a **local summarization layer**. No cloud dependency, data stays on your machine, Python-based, MIT license.

Core mechanism:

1. First session: /recall remember triggers summary generation

2. Recall scans project files, produces structured summaries (architecture/dependencies/config/key patterns)

3. Next new session: [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code auto-loads summaries, skipping repetitive explanations

**Best for**:

- Multi-service architecture projects (frontend + backend + DB)
- Long-term maintenance projects (3-month-old decisions need traceability)
- Multi-language projects (Python + TypeScript + SQL)

**Not for**:

- Greenfield one-off script projects
- Massive monoliths (>1M lines, summarization layer bloat)
- Strict security-isolated environments (still need human review of summaries)

## 🛠️ Installation and Basic Setup

### Step 1: Install Recall

```
claude mcp add recall npx -y @raiyanyahya/recall
```

Verify installation:

```
claude
# Inside Claude Code
/recall help
```

You should see Recall's command list.

### Step 2: Initialize in Your Project

```
cd ~/projects/your-project
claude
# Input
/recall init
```

This creates .claude/recall/ directory structure:

```
.claude/recall/
├── config.json          # Project-level config
├── summaries/           # Generated summary files
│   └── architecture.md  # Project architecture summary
└── memory.log           # Memory operation log
```

### Step 3: Generate First Summary

```
/recall remember "Initial project structure"
```

Recall scans:

- `package.json` / `requirements.txt` / `pyproject.toml` (dependencies)
- `src/` / `lib/` directory structure (code organization)
- `.env.example` / `config/` (configuration)
- Git history summary (recent commit types)

After generation, next new session auto-loads these summaries.

## 💣 Pitfall Archive: 5 Real Traps

### Pitfall 1: Summarizer Token Miscalculation Causes Large Project Truncation

**Symptom**:

80K line project, /recall remember produces only 200 lines of summary. New [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code session says "I see this is a FastAPI backend" but can't answer "where is the database connection string."

**Root Cause**:

Recall's summarizer defaults to max_tokens=2000 (per GitHub README), but this limit is **hard truncation**, not semantic paragraph splitting. 80K lines → summary → 200 lines → massive context loss.

**Solution**:

Adjust in project .claude/recall/config.json:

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

**Verification**:

```
/recall status
# Check last summary's token count
# Ensure "Tokens used" < "Max tokens"
```

---

### Pitfall 2: Summaries Directory Not in .gitignore — Sensitive Info Leak

**Symptom**:

I saw .env variable names (not values, but names) in .claude/recall/summaries/architecture.md, plus partial paths to internal API keys. After pushing to GitHub, I got increasingly uncomfortable.

**Root Cause**:

Recall defaults to writing summaries in .claude/recall/summaries/, but many projects' .gitignore doesn't exclude .claude/ directory (or has no .gitignore at all).

**Solution**:

```
# Check .gitignore
cat .gitignore | grep .claude
# If missing, add
echo ".claude/" >> .gitignore

# Also exclude summaries specifically
echo "**/.claude/recall/summaries/**" >> .gitignore
```

**Verification**:

```
git status
# Ensure .claude/ is not in staged files
```

> ⚠️ **Security Note**: Even if summaries don't contain plaintext secrets, uploading project memory to public repos is risky. [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code has the same CLAUDE.md / MEMORY.md sensitive info problem — this is a shared security challenge for all AI coding tools.

---

### Pitfall 3: Multi-Project Memory Conflicts — Wrong Project's Summary Loaded

**Symptom**:

I maintain 3 projects simultaneously: A (e-commerce backend), B (blog frontend), C (internal tools). Working on project A, [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code says "I see this is a blog project" — it loaded project B's summary.

**Root Cause**:

Recall identifies projects by path by default, config stored in .claude/recall/config.json. But if 3 projects live under ~/projects/ and [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code is globally installed, **path resolution can get confused**.

**Solution**:

Use explicit project ID in each project:

```
// .claude/recall/config.json
{
  "project_id": "ecommerce-backend-prod",
  "project_name": "E-commerce Backend",
  "active": true
}
```

```
# Before switching projects, clear current session memory
/recall forget
# Then re-init in new project directory
```

---

### Pitfall 4: config.json Priority Override — Global Settings Ignored

**Symptom**:

I configured default summarizer settings in ~/.claude/recall/global-config.json, but project-level .claude/recall/config.json doesn't have the same fields. New session starts with "config key missing" error.

**Root Cause**:

Recall's config priority is: **project-level config.json > global config.json**, but certain fields (like project_id) trigger validation errors when missing at project level instead of falling back to global values.

**Solution**:

Ensure project-level config.json has all required fields:

```
{
  "project_id": "your-project-unique-id",
  "project_name": "Project Name",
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

### Pitfall 5: Recall Latency — [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code Loads Summary After Long Thinking

**Symptom**:

New session, first message asks "what test framework does this project use", [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code can't answer. Wait 10 seconds, ask the same question again — it gets it right.

**Root Cause**:

Recall's summary loading happens on **first UserPromptSubmit**, not at session start. [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code's thinking model runs first, then triggers hook to load memory — about 5-15 second delay depending on summary size.

**Solution**:

Proactively trigger load in first message of new session:

```
# session start message
/recall load
Then tell me what test framework this project uses
```

Or add startup hook in ~/.claude/settings.json:

```
{
  "hooks": {
    "OnConversationStart": [
      "recall load"
    ]
  }
}
```

## Recall vs Codex Memory MCP: Which to Choose

| Dimension | Recall | Codex Memory MCP |
|---|---|---|
| Data Storage | Local files (.claude/recall/) | Neo4j graph database |
| Token Cost | Summarization layer, token-efficient | Full knowledge graph, higher token cost |
| Config Complexity | Low (JSON config) | High (Neo4j + Docker + bolt://) |
| Project Size | Small-medium (<100K lines) | Large codebases (>500K lines) |
| Multi-language | Universal (summarization layer, language-agnostic) | 158 languages (strong code indexing) |
| Privacy | ✅ Fully local | ⚠️ Requires Neo4j local deployment |

**My choice**:

- Personal blog project (few thousand lines) → Recall ✅
- Company monolith (500K+ lines) → Codex Memory MCP ✅

## Conclusion: Should You Install Recall

**Install Recall if**:

- You maintain 3+ active projects
- Every new session requires repeating project background
- Privacy-sensitive, don't want project info on any cloud
- Project size 10K-100K lines of code

**Don't install if**:

- All your projects are greenfield
- You already have mature `CLAUDE.md` / `MEMORY.md` workflow
- Your project >500K lines, need more powerful knowledge graph

Recall isn't the ultimate solution to [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code's memory problem, but it fills the "lightweight summarization layer" gap — no Neo4j, no Docker, one command install, local file storage, very friendly for privacy-conscious developers.

---

**Related Tools Comparison**:
