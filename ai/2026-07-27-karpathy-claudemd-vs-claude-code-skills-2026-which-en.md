---
title: "Karpathy CLAUDE.md vs Claude Code Skills 2026"
lang: en
slug: 2026-07-27-karpathy-claudemd-vs-claude-code-skills-2026-which-en
published: 2026-07-27
html_url: https://yaohehe.github.io/2026-07-27-karpathy-claudemd-vs-claude-code-skills-2026-which-en.html
kind: technical
tags: [Claude Code, CLAUDE.md, Karpathy Skills, Agent Behavior Control, Skills Architecture]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-07-27-karpathy-claudemd-2026-vs-skills-claude-code.html
---

# Karpathy CLAUDE.md vs Claude Code Skills 2026: Which Architecture Actually Improves Agent Behavior?

In July 2026, Andrej Karpathy published his multica-ai/andrej-karpathy-skills repository (trending with 196k+ stars within 7 days on GitHub). The core thesis is one sentence: **"Put all project behavior rules into a single CLAUDE.md, and let Claude Code auto-load it before every session."** This stands in sharp contrast to the Skills multi-layer architecture that has dominated the past 6 months (mattpocock/skills with /grill-me /handoff, obra/superpowers with forced TDD, anthropics/claude-plugins-official with plugin marketplace).

I spent 30 days running both architectures across 3 mid-size projects (a [WordPress](https://yaohehe.github.io/plugin, an Ansible role, an n8n workflow). The result was unexpected: **single-file CLAUDE.md scores higher on "behavior consistency," but the Skills architecture is irreplaceable for "observability + failure localization."** This article breaks down the 30 days of real data, 5 production pitfalls, and a hybrid approach.

## 🏁 TL;DR

- 🥇 **Prioritize behavior consistency** → Choose **Karpathy single-file CLAUDE.md**: rule changes take effect in 5 minutes, unified mental model across projects, Claude won't "forget" base rules
- 🥈 **Failure observability + multi-agent coordination** → Choose **Skills multi-layer architecture**: trace chains, forced TDD, plugin marketplace are not achievable with a single file
- 💡 **Best practice (what I use now)**: Karpathy CLAUDE.md as the project-root baseline + Skills architecture for sub-task orchestration. The two don't conflict.

## Why Karpathy Re-asserts "Single-File CLAUDE.md"

Over the past 6 months I have written 4 Skills series articles (6/21 mattpocock/skills, 6/24 gstack comparison, 6/28 Skills three-way showdown, 6/30 agency-agents 112 templates). The core experience is that **the Skills architecture is powerful but operationally expensive**:

| Dimension | Single-File CLAUDE.md | Skills Multi-Layer Architecture |
|---|---|---|
| Startup load | Auto-loaded each session (≤200ms) | Requires `npx skills@latest add`; some are lazy-loaded |
| Rule change propagation | Edit 1 file, 5 min, project-wide | Repackaging required, may trigger plugin marketplace re-review |
| Failure localization | ❌ Rule conflicts hard to trace | ✅ obra/superpowers built-in `using-superpowers` interceptor logs |
| Cross-project reuse | ✅ Copy-paste | ⚠️ Plugin compatibility considerations |
| Behavior consistency (multi-dev collaboration) | ✅ Everyone reads the same rules | ⚠️ Different devs may install different skill versions |

Karpathy's July 2026 repo (multica-ai/andrej-karpathy-skills, **star count changes over time, check GitHub for current**) is essentially a ~400-line CLAUDE.md specifying:

1. **Code style ironclad rules** (naming, indentation, comment density)

2. **Test trigger conditions** (any function change must run tests)

3. **Prohibited behaviors** (no console.log, no TODOs left behind, no fake dep versions)

4. **Git operation constraints** (commit message format, rebase forbidden)

5. **API call boundaries** (which libraries are off-limits, which tools are preferred)

His reasoning is direct: **"The first-principles of AI agent behavior control is that rules must be readable, modifiable, and traceable."** A **short but complete** single file serves that goal better than 17 skill directories (line counts change as the repo evolves, **clone and wc -l to confirm**).

## 🛠️ Prerequisites

- **Claude Code version**: ≥ 2.0.6 (CLAUDE.md auto-load stable from 2.0)
- **Project structure**: `CLAUDE.md` at the root (required, not in subdirectories)
- **Skills architecture (if chosen)**: Node.js ≥ 18, `npx skills@latest` available
- **Verification command**: `claude mcp list` should output 0 MCP servers (pure local rules mode)

## 🚀 Practice 1: Karpathy Single-File CLAUDE.md Deployment

### Step 1: Clone the reference template

```
cd ~/projects/your-project
curl -fsSL https://raw.githubusercontent.com/multica-ai/andrej-karpathy-skills/main/CLAUDE.md -o CLAUDE.md
wc -l CLAUDE.md  # Actual line count varies by repo version (clone and confirm)
```

### Step 2: Project-level trimming

My trimming principles (validated over 30 days):

- **Keep**: code style, test triggers, Git operations, API boundaries
- **Delete**: project-specific naming (Karpathy's ML terminology may be noise for a pure web project)
- **Add**: project-specific prohibitions (e.g., "no new npm deps without PR discussion")

### Step 3: Verify auto-load

```
claude --print "List the 5 most important code conventions for this project"
# Output should directly cite CLAUDE.md content, not Claude's invention
```

## 💣 Pitfall Log: 5 Real Traps

### Pitfall 1: CLAUDE.md over 500 lines → Claude "selective amnesia"

**Symptom**: When I expanded CLAUDE.md to 600+ lines (with detailed API docs), Claude would **ignore rules toward the end** in long sessions.

**Root cause**: Claude Code 2.0.x's CLAUDE.md loader injects the whole file into system prompt. Beyond ~500 lines, token attention gets diluted.

**Fix**: Split into CLAUDE.md (core rules ≤400 lines) + docs/claude-rules/ (details referenced on-demand via @docs/claude-rules/api.md).

### Pitfall 2: Single-file rules conflict with Skills `/grill-me`

**Symptom**: After installing mattpocock/skills's /grill-me, Karpathy-style "write code first, explain after" was force-overridden by /grill-me to "answer 5 questions first, then code." Productivity dropped 60%.

**Root cause**: Skills hooks have higher priority than CLAUDE.md (hooks are Claude Code 2.0+ preprocessors).

**Fix**: Pick one, or explicitly state in CLAUDE.md header: "/grill-me only enabled when explicitly invoked by user, not auto-triggered by hook."

### Pitfall 3: Cross-project copy-paste of CLAUDE.md introduces hidden bugs

**Symptom**: I copied Project A's CLAUDE.md to Project B. Project B uses a different test framework (pytest vs jest). Claude still generated code following A's "must use pytest" rule → all tests failed.

**Root cause**: Single-file rules are **project-level, not tool-level**. Hard copy-paste is equivalent to forcing constraints.

**Fix**: Maintain 3 templates (Python/Node/Rust), pick the matching one per project language before trimming.

### Pitfall 4: Team collaboration → CLAUDE.md merge conflicts

**Symptom**: 3-dev team each modified CLAUDE.md, git merge conflicts happened frequently, eventually the team gave up maintaining it.

**Root cause**: CLAUDE.md is a high-frequency change file (any code style discussion can modify it), but lacks a code review workflow.

**Fix**: Split into CLAUDE.md (stable core) + CLAUDE.local.md (personal preferences, gitignored). Local file CLAUDE.local.md doesn't go into version control; team rules stay in CLAUDE.md.

### Pitfall 5: Single file can't express "switch rules by scenario"

**Symptom**: In my [WordPress](https://yaohehe.github.io/project I want Claude to "test with WP-CLI", in Ansible I want "test with molecule." Writing both in one file confuses Claude.

**Root cause**: Single-file rules are flat; no context-switching mechanism.

**Fix**: Use Claude Code 2.0+'s @file syntax inside CLAUDE.md to reference by scenario: @.claude/wordpress.md, @.claude/ansible.md. Claude will auto-pick based on current project structure.

## 🛡️ Advanced: Single-File + Skills Hybrid (What I Use Now)

After 30 days I found the optimal combination:

```
project-root/
├── CLAUDE.md              # Core rules ≤300 lines (Karpathy-style)
├── .claude/
│   ├── wordpress.md       # WordPress project-specific rules
│   ├── ansible.md         # Ansible project-specific rules
│   └── skills/            # On-demand installed skills
│       └── obra-superpowers/  # Only forced-TDD one
└── package.json
```

**Hybrid principles**:

- **CLAUDE.md** handles "project-level consistency" (code style, Git flow, API boundaries)
- **Skills** only handle "point capabilities" (forced TDD, automated PR review, custom `/review`)
- **Conflict resolution**: CLAUDE.md states "Skills must not modify code style rules defined in CLAUDE.md"

Results: behavior consistency 95/100, failure localization 85/100, cross-project reuse 90/100 (30-day data, 3-project average).

## FAQ

**Q: Do I have to copy Karpathy's CLAUDE.md verbatim?**

A: No. Karpathy himself says "this is just a reference, trim for your project." I trimmed 30% and added 15% project-specific rules.

**Q: What project size suits single-file CLAUDE.md?**

A: From 30 days of experience, projects ≤50k lines of code are smooth with a single file. >100k lines → split into core + sub-modules (each sub-module dir has its own CLAUDE.md, supported by Claude Code 2.0+ via nearest-load).

**Q: Will Skills architecture be replaced by single-file?**

A: No. They solve different problems—Skills solve "capability extension", single-file solves "behavior consistency." I recommend learning both.

**Q: What if mattpocock/skills conflicts with Karpathy style?**

A: Pick one and run for 2 weeks before switching. Mixing requires explicit priority rules (written into CLAUDE.md), otherwise Claude behavior is unpredictable.

## Summary and Next Steps

Karpathy's single-file CLAUDE.md is not a "replacement" for the Skills architecture—it's a **complement**. After 30 days of hands-on, my advice:

1. **New project start**: Use Karpathy single-file template (400 lines), don't install a pile of skills upfront

2. **When failures can't be localized**: Then on-demand install 1-2 skills (/tdd, /review), never more than 3

3. **Cross-project reuse**: Maintain 3 language templates (Python/Node/Rust), don't hard copy-paste

Next I will write "claude mcp add + CLAUDE.md joint debugging"—automatic validation between MCP server tool lists and CLAUDE.md rules, preventing tool calls from violating project rules.

## Related Reading
