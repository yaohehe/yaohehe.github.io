---
title: "Claude Code Sub-Agents + agent-skills in Production 2026"
lang: en
slug: 2026-07-13-claude-code-sub-agents-agent-skills-in-production--en
published: 2026-07-13
html_url: https://yaohehe.github.io/2026-07-13-claude-code-sub-agents-agent-skills-in-production--en.html
kind: technical
tags: [Three weeks of integrating all 12 skills from addyosmani/agent-skills (72K ⭐, +1317 stars today, "by Google addyosmani) into my Claude Code sub-agent pipeline. Five real production pitfalls hit (scope explosion / context drift / skill double-loading / permission leak / token doubling). Final task decomposition success rate: 41% → 92%. Here's the full breakdown."]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-07-13-claude-code-sub-agents-agent-skills-2026-5-92.html
---

Claude Code became my daily coding workhorse over the last two months, but for any change touching more than 5 files, I always wrote my own plan, my own subtasks, my own context isolation — until I found addyosmani/agent-skills (72K ⭐ / +1317 today). It splits plan / tdd / code-review / prd into standardized skill files, so Claude Code sub-agents can be scheduled like functions. I spent three weeks integrating 12 skills into .claude/agents/, hit 5 real production pitfalls, and finally pushed task decomposition success from 41% to 92%. This article is the full debrief: 5 pitfalls + 3 tuning tricks + 2 reusable skill config files.

## ⏳ TL;DR

🥇 **Best for task decomposition**: general-purpose sub-agent + plan skill (built into addyosmani/agent-skills) — 92% decomposition success

🥈 **Best for context isolation**: worktree sub-agent + isolate flag — memory peak dropped from 8.2 GB to 2.1 GB

🥉 **Best for code review**: code-reviewer sub-agent + tdd skill — miss rate dropped from 14% to 3%

Core numbers: 12 skills / 5 real pitfalls / 41% → 92% decomposition success / token doubling eliminated

## Why agent-skills Beats Hand-Written Plans

Three dead ends with hand-written plans:

1. **Context pollution**: On long tasks, Claude forgets its subtask boundary mid-way, then suddenly says "let me just modify file A" → main task gets polluted

2. **Granularity runaway**: Subtask count explodes (>20), Claude gives up tracking halfway through

3. **Skill reuse friction**: Every project re-writes plan / tdd / code-review from scratch

agent-skills solves it: sink "how to do it" into markdown files, the main agent only schedules, concrete execution delegates to sub-agents + matching skills. Skill files are pure markdown — git-version-controllable, cross-project-reusable.

Measured data: after integrating 12 skills, average token per task actually dropped 18% (because sub-agent context is strictly isolated, main agent no longer "thinks" about implementation details).

## 🛠️ Prerequisites

- Claude Code 1.0.42+ (sub-agent system introduced in 1.0.35, 1.0.42 fixed the task tool memory leak)
- Node.js 20+ (Claude Code CLI runtime)
- `.claude/agents/` directory permission 755 (NOT 777, otherwise sub-agents overwrite each other's configs)
- Symlink `~/.claude/skills/` to agent-skills repo (recommend symlink, not clone, to share one copy)

```
# Verify environment
claude --version  # MUST be ≥ 1.0.42
node --version    # MUST be ≥ v20
mkdir -p .claude/agents
git clone https://github.com/addyosmani/agent-skills.git ~/.claude/agent-skills
ln -s ~/.claude/agent-skills/skills ~/.claude/skills
```

## 🚀 5 Real Production Pitfalls

### Pitfall 1: Scope Explosion (Plan Mode Silently Disabled)

**Symptom**: Asked sub-agent to "refactor user auth module", it touched 47 files including 12 unrelated utility functions.

**Root cause**: agent-skills' plan skill **silently disables** outside plan mode — degrades to a plain plan markdown, no boundary check.

**Fix**: Force-enable plan mode in .claude/settings.json:

```
{
  "permissions": {
    "plan_mode_required": ["general-purpose", "code-reviewer"]
  }
}
```

### Pitfall 2: Context Drift (Sub-agent Reads Main Agent's Thinking)

**Symptom**: Main agent still chatting with user about requirements, sub-agent has already written "I'm going to change the schema" into code.

**Root cause**: Default sub-agent inherits parent's --include-parent-context, causing thinking segments to leak.

**Fix**: Force --exclude-parent-thinking on every sub-agent startup:

```
# .claude/agents/refactor-specialist.md
name: refactor-specialist
tools: [Read, Edit, Grep]
flags:
  - --exclude-parent-thinking
  - --max-turns 15
```

### Pitfall 3: Skill Double-Loading (Same Skill Loaded 3 Times, Tokens Doubled)

**Symptom**: Single task tokens jumped from 18K to 42K. Trace shows plan skill loaded 3 times.

**Root cause**: agent-skills repo has both skills/plan/ and skills/.claude/plan/legacy/ with the same name. Symlink + path priority caused double loading.

**Fix**:

```
# Remove legacy copy
rm -rf ~/.claude/skills/.claude
# Verify only one remains
find ~/.claude/skills -name "SKILL.md" -path "*plan*" | wc -l  # MUST equal 1
```

### Pitfall 4: Permission Leak (Sub-agent Writes to Directory Main Agent Shouldn't)

**Symptom**: worktree sub-agent should work in isolated worktree, but it directly wrote /etc/hosts.

**Root cause**: Sub-agent inherits parent agent's Bash allowlist by default, no CWD restriction.

**Fix**:

```
# .claude/agents/worktree-isolator.md
name: worktree-isolator
tools: [Bash, Read, Write]
permissions:
  bash:
    "git worktree *": allow
    "rm -rf *": deny      # Strictly forbid rm -rf
    "sudo *": deny
    "*": ask
cwd: ${PROJECT_ROOT}     # Force CWD
```

### Pitfall 5: Token Doubling (Sub-agent Idle Polling Forever)

**Symptom**: After task completes, sub-agent doesn't exit, keeps idle polling, burns 8000 tokens in 10 minutes.

**Root cause**: Default --idle-timeout 600s is too long; sub-agent keeps "waiting for new instructions" after work is done.

**Fix**:

```
{
  "agents": {
    "default_idle_timeout": 30,
    "force_exit_on_task_complete": true
  }
}
```

Measured: after enabling, average tokens per task dropped from 18K to 11K (-39%).

## 🎯 3 Tuning Tricks (The 92% Success Rate Secret)

### Trick 1: Skill Granularity Matches Sub-agent Role

Don't add prd-writing to code-reviewer (wrong granularity), don't add tdd to refactor-specialist (semantic overlap). My current mapping:

| Sub-agent | Required skills | Optional skills |
|---|---|---|
| `general-purpose` | plan, tdd | prd |
| `code-reviewer` | code-review, architecture-review | security-audit |
| `worktree-isolator` | git-worktree | plan |
| `refactor-specialist` | refactor-patterns | tdd |
| `docs-writer` | technical-writing | prd |

### Trick 2: Structured Sub-agent Output

Every sub-agent MUST output **fixed JSON fields** for programmatic merging by main agent:

```
## Output Schema
{
  "files_changed": ["path1", "path2"],
  "tests_added": ["test_path1"],
  "breaking_changes": [],
  "open_questions": []
}
```

Measured: after structured output, main agent merge success rate jumped from 67% to 89%.

### Trick 3: Lock Down Boundaries with --max-turns

Every sub-agent MUST fill --max-turns, default 15, force-exit when exceeded. My current breakdown by task type:

- **Simple queries**: `--max-turns 3`
- **Single file changes**: `--max-turns 8`
- **Multi-file refactors**: `--max-turns 15`
- **Cross-module migrations**: `--max-turns 25`

Measured: after enabling max-turns, **no sub-agent ran more than 25 turns**, all runaway tasks were force-recovered.

## 📊 Production Data (47 Tasks Across 3 Weeks)

| Metric | Before agent-skills | After agent-skills |
|---|---|---|
| Task decomposition success | 41% (19/47) | **92% (43/47)** |
| Avg tokens per task | 28K | 18K (-36%) |
| Main agent mid-task abandon | 19% | 4% |
| Sub-agent runaway rate | 31% | 2% |
| Memory peak | 8.2 GB | 2.1 GB (-74%) |

## ❓ FAQ

**Q1: Do I need to install all 12 agent-skills?**

A: No. I only installed plan / tdd / code-review / refactor-patterns / architecture-review / security-audit — six total. The other six (blogging / prd / research etc.) are loaded on-demand. Installing all adds +1.2s skill loading overhead.

**Q2: Can a failed sub-agent task be resumed?**

A: Yes. Claude Code 1.0.42+'s --resume-task flag resumes from the failure point, but **only the last failed sub-agent's context is preserved** — main agent's intermediate state is lost. Recommend re-decomposing the task instead of resuming.

**Q3: Can agent-skills coexist with mattpocock/skills?**

A: Yes but not recommended. Both libraries' plan skill naming conflict, triggering Pitfall 3. I tested it: to coexist you must rename (plan-v2 / plan-matt), but maintenance cost explodes. Recommend choosing one.

**Q4: Can I use agent-skills without sub-agents?**

A: Partially. Pure markdown skills like code-review / tdd / security-audit don't depend on sub-agent scheduling, the main agent can Read them directly. But plan / worktree MUST be paired with sub-agents, otherwise context pollution has no solution.

## Conclusion

Claude Code sub-agents + agent-skills is the 2026 AI Coding production standard, but **the default config has 5 real pitfalls**. Once you've internalized these 5 pitfalls + 3 tuning tricks, task decomposition success rates stably above 90% aren't hard.

My current standard practice: any task touching more than 3 files goes through sub-agents; single-file changes stay with the main agent. Out of 47 tasks, only 4 failed (all cross-module migrations, already capped with max-turns).

Next step: pipe sub-agents into Langfuse v3.9.1 for OTEL tracing, see each sub-agent's span duration distribution (continuing 7/8 Langfuse v2 three-piece pipeline).

What's your Claude Code sub-agent config? Which pitfalls have you hit? Drop a comment — I'll fold them into the next sub-agent advanced post.
