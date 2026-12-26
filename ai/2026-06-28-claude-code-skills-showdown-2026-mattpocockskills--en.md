---
title: "Claude Code Skills Showdown 2026"
lang: en
slug: 2026-06-28-claude-code-skills-showdown-2026-mattpocockskills--en
published: 2026-06-28
html_url: https://yaohehe.github.io/2026-06-28-claude-code-skills-showdown-2026-mattpocockskills--en.html
kind: technical
tags: [Skills, AI coding, mattpocock, obra, Anthropic]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-06-28-claude-code-skills-2026-mattpocockskills-vs-anthro.html
---

## I Installed All Three [Claude](https://yaohehe.github.io/2026-06-22-claude-code-custom-skills-mattpocockskills-install-en.html) Code Skills Frameworks at Once and Wasted 2 Hours

Here's the story: in early June I tested mattpocock/skills and obra/superpowers separately across projects, and both worked well. On May 21, 2026, Anthropic launched the official claude-plugins-official repo (GitHub Trending #1 on day one). I figured I'd install the "officially blessed" version alongside the others. The disaster: /grill-me got intercepted by superpowers' using-superpowers, mattpocock's /handoff overwrote the official plugin's feature-dev skill state, and three SKILL.md files fought each other inside .claude/skills/. It took me 2 hours to figure out who owned what. This article is that lesson learned.

## TL;DR (Skip to Here)

| Framework | Stars (verified 2026-06-27) | Latest Version | Trigger Mode | Install Command | Best For |
|---|---|---|---|---|---|
| **mattpocock/skills** | ~135k | v1.0.1 (Jun 2026) | **User-invoked** (`/grill-me`, `/handoff`, `/caveman`) | `npx skills@latest add mattpocock/skills` | Engineers who want explicit control over AI behavior |
| **anthropics/claude-plugins-official** | Trending #1 (2026-05-21) | Continuously updated | **User-invoked** (`/plugin install` + `/{plugin}:{skill}`) | `/plugin install feature-dev@claude-plugins-official` | Anyone who wants Anthropic-vetted plugins |
| **obra/superpowers** | ~239k | v6.0.3 (2026-06-18) | **Agent-auto** (auto-checks before any task) | `claude plugin install https://github.com/obra/superpowers` | Teams that want AI to enforce TDD/workflow discipline |

**Core takeaway**: These three are **not substitutes — they represent three different design philosophies**. mattpocock is the "commander" (only acts when you call), anthropic is the "official toolbox" (plugin marketplace aggregating external plugins), obra is the "automatic co-pilot" (agent self-queries skills). **Don't install all three at once** — the conflicts are real (see below).

## The Real Positioning Difference

### mattpocock/skills: Matt Pocock's personal `.claude/` directory

- **Origin**: TypeScript educator Matt Pocock's personal `.claude` config directory, open-sourced Jan 2026, grew from 20.4k to ~135k stars in 4 months (verified via star-history.com)
- **Notable skills**: `/grill-me` ([Claude](https://yaohehe.github.io/2026-06-22-claude-code-custom-skills-mattpocockskills-install-en.html) reverse-interrogates your requirements before coding), `/handoff` (packages context for a new session), `/caveman` (limits [Claude](https://yaohehe.github.io/2026-06-22-claude-code-custom-skills-mattpocockskills-install-en.html) to minimal terminology, great for learning new libraries), `/tdd`, `/prd`, `/architecture-review`
- **Trigger**: **User-invoked** — only fires when you type `/grill-me` etc.
- **Strengths**: Every skill has clear boundaries, no "scope creep". I already covered `/handoff` in my 6/27 Recall article.
- **Weaknesses**: Won't proactively protect you. Write bad code and mattpocock won't say "wait, shouldn't you write a test first?" — that's obra's job.

### anthropics/claude-plugins-official: Anthropic's official plugin marketplace

- **Origin**: Anthropic-managed "directory of high-quality [Claude](https://yaohehe.github.io/2026-06-22-claude-code-custom-skills-mattpocockskills-install-en.html) Code plugins" (not a single skill repo, but a marketplace), launched 2026-05-21, hit GitHub Trending #1 on day one
- **Notable plugins**: `feature-dev` (feature development pipeline), `code-review`, `security-guidance`, `frontend-design`, `context7` (library documentation lookup), etc. — roughly a dozen
- **Trigger**: After `/plugin install {plugin}@claude-plugins-official`, invoke as `/plugin-name:skill-name` (e.g., `/feature-dev:start`)
- **Strengths**: Official backing + plugin aggregation (installing `feature-dev` pulls in 5-8 related skills) + Anthropic team maintenance + solid documentation
- **Weaknesses**: It's a **marketplace, not a curated toolset** — `frontend-design` for instance is community-contributed, not Anthropic-authored. star-history shows 145.6k but the official doc list doesn't fully match the count.

### obra/superpowers: Jesse Vincent's "enforced workflow" framework

- **Origin**: Jesse Vincent's (early Atom/Twitter developer) agentic skills framework, ~239k stars (**76% higher than mattpocock**), v6.0.3 (released 2026-06-18), MIT licensed
- **Core philosophy**: **Agent MUST auto-query the skill table before any task** — `using-superpowers` is the meta-skill that forces every agent to check applicable skills before doing anything
- **Notable skills**: brainstorming → writing-plans → test-driven-development → subagent-driven-development → receiving-code-review → verification-before-completion (~100 skills, roughly double mattpocock's count)
- **Trigger**: **Agent-auto** — no command needed; agent automatically invokes `using-superpowers` before each task
- **Strengths**: Enforces TDD/code review/spec compliance → eliminates "AI just starts coding" chaos; **supports 8 harnesses** ([Claude](https://yaohehe.github.io/2026-06-22-claude-code-custom-skills-mattpocockskills-install-en.html) Code / Codex CLI / Codex App / Factory Droid / Gemini CLI / OpenCode / Cursor / GitHub Copilot CLI)
- **Weaknesses**: Forced intervention can be annoying (ask a simple question, agent runs through brainstorming first); community-contributed skills need self-curation.

## 5 Real Pitfalls (Tested Across 4 Projects)

### Pitfall 1: Installing all three → `.claude/skills/` directory conflicts

**Symptom**: /handoff (mattpocock) becomes superpowers' "write a handoff document" — name collision.

**Root cause**: Both mattpocock and obra install skills into .claude/skills/ with same-named subdirectories (e.g., skills/handoff/SKILL.md). **Last-installed wins, overwriting earlier installs**.

**Fix**: Per-project isolation. My current rule:

```
~/projects/personal-blog/.claude/    ← obra only (enforce TDD)
~/projects/work-saas/.claude/        ← mattpocock only (I drive the pace)
~/projects/experimental/.claude/     ← anthropic feature-dev only
```

### Pitfall 2: obra's `using-superpowers` intercepts mattpocock's `/grill-me`

**Symptom**: In a project with obra installed, typing /grill-me triggers using-superpowers first ("should I use brainstorming?"), then runs grill-me. Correct flow, but **~30% response latency hit**, and grill-me's output gets reshaped by superpowers' "spec first" philosophy.

**Root cause**: obra's design says "check skill table before any task", mattpocock says "user drives". Two clashing philosophies.

**Fix**: All-in on either obra (accept auto-trigger) or mattpocock (manual control). **Mixing = unpredictable behavior**.

### Pitfall 3: mattpocock v1.0.1 requires [Claude](https://yaohehe.github.io/2026-06-22-claude-code-custom-skills-mattpocockskills-install-en.html) Code ≥ 2.0

**Symptom**: Running npx skills@latest add mattpocock/skills on [Claude](https://yaohehe.github.io/2026-06-22-claude-code-custom-skills-mattpocockskills-install-en.html) Code 1.x throws Error: requires [Claude](https://yaohehe.github.io/2026-06-22-claude-code-custom-skills-mattpocockskills-install-en.html) Code >= 2.0.

**Root cause**: mattpocock v1.0.1 (June 2026) uses the /plugin marketplace interface introduced in [Claude](https://yaohehe.github.io/2026-06-22-claude-code-custom-skills-mattpocockskills-install-en.html) Code 2.0.

**Fix**:

```
# Upgrade Claude Code
claude --version  # Check current version
npm update -g @anthropic-ai/claude-code  # Upgrade to 2.0+
```

### Pitfall 4: obra v6.0.3 requires Node ≥ 18

**Symptom**: claude plugin install https://github.com/obra/superpowers throws Error: requires Node >= 18.0.0.

**Root cause**: obra v6.0.3 (2026-06-18) uses Node 18+ fetch API and ESM modules. Old Node 16 LTS environments get rejected outright.

**Fix**:

```
node --version  # Must be v18+ (v20 LTS recommended)
nvm install 20 && nvm use 20  # Switch to Node 20 via nvm
```

### Pitfall 5: anthropics marketplace's "frontend-design" is actually community-contributed

**Symptom**: I assumed frontend-design was Anthropic-authored. Turns out it's community-contributed; quality varies.

**Root cause**: claude-plugins-official README explicitly says: "See each plugin's homepage for more information" — it's a **directory**, not Anthropic's own code.

**Fix**: Check the Author field in each plugin's README before installing. Anthropic-maintained plugins are tagged @anthropic-official.

## Install Commands Cheat Sheet (2026-06 Latest)

```
# mattpocock/skills (user-invoked)
npx skills@latest add mattpocock/skills
# Verify: typing /grill-me should trigger interactive Q&A

# anthropics/claude-plugins-official (plugin marketplace)
# Inside Claude Code REPL:
/plugin install feature-dev@claude-plugins-official
# Or:
/plugin install context7@claude-plugins-official
# Verify: /plugins lists installed plugins

# obra/superpowers (agent-auto)
claude plugin install https://github.com/obra/superpowers
# Verify: ask any task; Claude should say "Using skill: brainstorming" first
```

## Selection Decision Tree

```
Do you want AI to actively constrain your workflow?
  ├─ Yes → obra/superpowers (enforce TDD/spec-first)
  └─ No
      ├─ Want Anthropic's official plugin set? → anthropics/claude-plugins-official
      └─ Want manual control of invocation timing? → mattpocock/skills
```

**My current setup** (2026-06-28):

- Personal side project: obra (enforce TDD → reduces my test-skipping)
- Work SaaS: mattpocock (clients want speed; I drive quality)
- New experiments: anthropic official `feature-dev` (see how Anthropic defines workflow)

## FAQ

**Q: What happens if I install all three at once?**

A: .claude/skills/ same-named directories overwrite each other; behavior becomes unpredictable. I've been there — **don't try it**.

**Q: obra's mandatory brainstorming is annoying. Any workaround?**

A: Add "disable-skills": ["brainstorming"] to the project's .claude/settings.json (skill-level disable supported in v6.3+).

**Q: For solo developers, mattpocock vs obra?**

A: Depends on personality. I'm mattpocock (manual control), but several friends reported "significantly better code quality" after switching to obra — they all admitted they tend to skip tests.

**Q: Are anthropics marketplace plugins safe?**

A: Check the README's Author field. Anthropic-maintained ones are tagged @anthropic-official; everything else is community-contributed and needs your own audit.

## Summary

mattpocock/skills (~135k stars), anthropics/claude-plugins-official (Trending #1), and obra/superpowers (~239k stars) are **not substitutes**. My recommendation:

1. **Newcomers**: Install anthropic's official feature-dev first — best docs, lowest friction

2. **Want enforced workflow**: obra/superpowers — agent self-queries skills, lazy-developer-friendly

3. **Want manual control**: mattpocock/skills — every skill has clear scope, no overreach

**Never install 2+ frameworks in the same project**. I'll keep tracking all three; next article will compare their output on the same CRUD API task (code quality, test coverage, time-to-ship).

## References
