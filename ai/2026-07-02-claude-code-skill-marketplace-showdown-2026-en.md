---
title: "Claude Code Skill Marketplace Showdown 2026"
lang: en
slug: 2026-07-02-claude-code-skill-marketplace-showdown-2026-en
published: 2026-07-02
html_url: https://yaohehe.github.io/2026-07-02-claude-code-skill-marketplace-showdown-2026-en.html
kind: technical
tags: [AI tools, plugin marketplace, wshobson/agents, claude-code-plugins-plus-skills, developer productivity]
has_affiliate_links: false
---

When I was configuring [Claude](https://yaohehe.github.io/2026-06-28-claude-code-skills-showdown-2026-mattpocockskills--en.html) Code for my team, two repositories gave me serious headaches: **wshobson/agents** (multi-harness plugin marketplace) and **jeremylongshore/claude-code-plugins-plus-skills** (skills bundle collection). Both claim to be "the biggest and best," but their actual scope, philosophy, and real-world usability are completely different. I spent 3 days running both exhaustively and wrote this honest comparison.

## Core Data at a Glance

| Dimension | wshobson/agents | jeremylongshore |
|---|---|---|
| Skills | 158 skills + 106 commands | 2,769 skills |
| Plugins | 158 (grouped by harness) | 432 plugins |
| Agents | - | 297 agents |
| Multi-harness | ✅ [Claude](https://yaohehe.github.io/2026-06-28-claude-code-skills-showdown-2026-mattpocockskills--en.html)/Codex/Cursor/OpenCode/Gemini | ❌ [Claude](https://yaohehe.github.io/2026-06-28-claude-code-skills-showdown-2026-mattpocockskills--en.html) Code only |
| Install | `npx -y skills add wshobson/agents` | `/plugin marketplace add jeremylongshore/...` |
| License | Various (per plugin) | Various (per plugin) |
| Source | GitHub wshobson/agents | GitHub jeremylongshore |

**TL;DR**: Go with **wshobson/agents** if you're a solo dev who wants cross-tool flexibility. Choose **jeremylongshore** if you're a team targeting enterprise platforms like Databricks.

## wshobson/agents: The Source-of-Truth Multi-Harness Marketplace

### Why It's a "Source" Not Just a "Library"

wshobson/agents is designed as a **multi-harness native** system. The 158 skills aren't just for [Claude](https://yaohehe.github.io/2026-06-28-claude-code-skills-showdown-2026-mattpocockskills--en.html) Code—the same Markdown source files are consumed natively by OpenAI Codex CLI, Cursor, OpenCode, and Gemini CLI. See the full capability matrix at [docs/harnesses.md](https://github.com/wshobson/agents/blob/main/docs/harnesses.md).

This means: when you find a good skill in wshobson/agents, you can move it to another coding agent seamlessly. No other repository offers this.

### Real Installation Pitfalls

I tested on MacBook M3 Pro and Ubuntu 22.04 and hit 3 real issues:

**Pitfall 1: Wrong --agent flag on install**

```
# Correct
npx -y skills add wshobson/agents --agent claude-code

# My first mistake: no --agent, installed to wrong location
npx -y skills add wshobson/agents  # ❌ Claude Code couldn't find it
```

After install, check ~/.claude/skills/ for a wshobson__agents directory. If it's missing, run claude then type /skills list to verify loading.

**Pitfall 2: Cursor/OpenCode require clone + make**

Codex/Cursor/OpenCode don't support npm registry install. You need manual clone:

```
git clone https://github.com/wshobson/agents.git
cd agents
make install-harness  # choose target: codex/cursor/opencode/gemini
```

The make script auto-creates harness-specific directory structures. OpenCode compatibility confirmed on v1.17.10, but .opencode/skills/ paths sometimes differ from docs.

**Pitfall 3: Gemini CLI extension name conflict**

Gemini CLI also uses GEMINI.md as its context file. If your project already has one, it will conflict. Official recommendation: rename project-level GEMINI.md to PROJECT_GEMINI.md, then use an include directive in agents' GEMINI.md.

### My Real Results

Using **langchain-architecture** + **rag-implementation** from wshobson/agents, I built a local RAG demo (PDF Q&A) in 3 hours flat. [Claude](https://yaohehe.github.io/2026-06-28-claude-code-skills-showdown-2026-mattpocockskills--en.html) Code called these skills directly to generate code—no extra prompt engineering. Compare that to 6 hours without the skill package for equivalent functionality.

## jeremylongshore/claude-code-plugins-plus-skills: The Scale Trap

### What 432 Plugins and 2,769 Skills Actually Cost

This repo is a **skills wholesaler**. Each plugin bundle targets one platform or use case—Databricks Pack (detects $27K/month billing leaks), Kubernetes Pack, Stripe integration, etc.

The catch: 2,769 skills ≠ "2,769 high-quality skills." Many are half-baked (missing complete SKILL.md with steps and verification methods). You still need to fill in gaps yourself.

### Installation and Real Pitfalls

**Pitfall 1: Marketplace slug changed**

The README tells you to run /plugin marketplace add claude-code-plugins, but after May 2026 the slug changed to jeremylongshore/claude-code-plugins-plus-skills. Old slug returns 404.

```
# Correct
/plugin marketplace add jeremylongshore/claude-code-plugins-plus-skills

# Old写法 ❌
/plugin marketplace add claude-code-plugins  # 404
```

**Pitfall 2: Databricks Pack isn't plug-and-play**

The Databricks Pack is repo's "Killer Skill of the Week"—self-described as detecting $27K/month billing leaks. Reality: databricks-workspace-mcp control plane requires manual OAuth client setup, and Databricks permission model is complex (workspace→notebook→SQL warehouse, three layers). Took me 2 hours to get the first leak-detection demo running.

```
# Official example, but missing OAuth config steps
from databricks_workspace_mcp import detect_billing_leaks

# What you actually need first:
# 1. Databricks CLI: `databricks configure --oauth`
# 2. MCP control plane: set DATABRICKS_HOST + DATABRICKS_TOKEN
# 3. THEN import works
```

**Pitfall 3: Skill quality is wildly inconsistent**

Search "docker" with /skills search and you'll get 40+ skills—but only 3-4 have complete SKILL.md with steps, verification methods, and example outputs. The rest are one-liners. For consistent quality, use wshobson/agents instead.

### My Real Results

Installed Databricks Pack + Kubernetes Pack. Databricks Pack actually worked (found $340/month in billing leaks), but setup cost was high. K8s Pack YAML output needed human review. **Verdict**: Good for teams with specific enterprise targets, not for individual quickstarts.

## Side-by-Side: Real Use Cases

| Scenario | Recommendation |
|---|---|
| Solo dev, multi-harness switching | wshobson/agents ✅ |
| Enterprise Databricks user, bill optimization | jeremylongshore Databricks Pack ✅ |
| Kubernetes manifest generation | wshobson/agents k8s-manifest-generator ✅ (higher quality) |
| Quick LangChain/RAG setup | wshobson/agents ✅ |
| Team bulk enterprise tooling | jeremylongshore ✅ |
| Cursor/Cline/OpenCode user | wshobson/agents only ❌ |

## My Verdict

**For individual developers: wshobson/agents first**:

- Multi-harness support means you can switch tools without relearning everything
- Skill quality is consistent—every skill has a complete SKILL.md
- 158 skills cover 90% of what you need

**For enterprises/teams: jeremylongshore**:

- Databricks and similar platforms have specialized optimization packs
- 297 agents cover enterprise scenarios
- Requires a dedicated person to curate (quality varies, filtering required)

These two repos aren't mutually exclusive—my current setup uses wshobson/agents as the primary skill source and jeremylongshore's Databricks Pack for targeted bill analysis.
