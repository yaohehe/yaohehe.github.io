---
title: "Claude Code + ECC Harness Setup Guide"
lang: en
slug: 2026-08-05-claude-code-ecc-harness-setup-guide-how-i-integrat-en
published: 2026-08-05
html_url: https://yaohehe.github.io/2026-08-05-claude-code-ecc-harness-setup-guide-how-i-integrat-en.html
kind: technical
tags: [ECC Harness, AI Coding, agent harness, instincts, memory, research]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-08-05-claude-code-ecc-harness-237k-stars-agent-5-2026.html
---

## ⏳ TL;DR

ECC (Enhanced Coding [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html)) is by affaan-m, persistent GitHub Trending due to high sustained stars. It's **not a [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code fork** — it's a **locally installed agent harness that augments [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code / Codex / Cursor**. It provides:

- **Skills** (reusable prompt modules callable across sessions)
- **Instincts** (auto-learned "do/don't" rules abstracted from execution history)
- **Memory** (project-level factual recall across sessions)
- **Research** (multi-stage planning as a first-class capability, "analyze first, then act")

Good fit: if you want [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code to remember project preferences across sessions; if you want to share workflows across multiple AI coding CLIs ([Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code + Codex + Cursor); if you're tired of re-explaining project background every new chat.

Not a fit: if you only use [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code for one-off scripts; if your project is trivial (<5 files); if you're a purist who rejects any "agent auto-learning" mechanism.

Below are 5 real traps I hit when integrating ECC, in the order you'll hit them.

## 🚧 Trap 1: Treating ECC install like a CLI install — it's actually a home-directory bundle

My first read of the README made me assume npm install -g ecc or pip install ecc. Reality: **there's no npm or PyPI release** — the entire repo is a directory structure you git clone into ~/.local/share/ecc/ (or wherever your ECC_HOME points), then inject its env vars and PATH into your shell.

The trap I hit: I cloned it to /tmp/ecc to try it out. Close the terminal, reopen, harness can't find the INSTINCTS directory. The actual error path:

- I assumed: `cd /tmp && git clone https://github.com/affaan-m/ecc.git && bash install.sh` and done.
- Actual error: `ERROR: ECC_HOME not set` / `instincts directory not found`.
- Root cause: `install.sh` writes a shell rc block, but **it prepends (not appends) to `$HOME/.bashrc` or `$HOME/.zshrc`** — so if you previously sourced ECC, your old ECC_HOME overrides the new one, creating the illusion that "my latest config didn't take effect."
- Fix: delete the ECC block from the top of ~/.bashrc (keep your other aliases at the bottom), re-clone to a fixed path (I use `~/.local/share/ecc`), then **manually append the export block from install.sh to the END of your shell rc** (don't let install.sh prepend again).

Reproducible init commands:

```
# Recommended fixed path: ~/.local/share/ecc
mkdir -p ~/.local/share
git clone https://github.com/affaan-m/ecc.git ~/.local/share/ecc
cd ~/.local/share/ecc
./install.sh  # inspect what it appended, then move to rc end

# Append to ~/.bashrc END (not top!)
cat >> ~/.bashrc <<'EOF'

# ECC Harness — manually appended
export ECC_HOME="$HOME/.local/share/ecc"
export PATH="$ECC_HOME/bin:$PATH"
[ -f "$ECC_HOME/share/ecc.sh" ] && source "$ECC_HOME/share/ecc.sh"
EOF

source ~/.bashrc
ecc --version  # verify
```

Lesson learned: affaan-m's install.sh frequently inserts the export block above zsh's compinit for zsh users, causing command not found: ecc at shell startup. **Dry-run the rc file before sourcing.**

## 🔧 Trap 2: Registering skills to [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code, but ECC skill paths aren't recognized

The second trap is path-related. [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code recursively scans ~/.claude/skills/ for .md files as available skills (this is how mattpocock/skills works too). ECC keeps skills in $ECC_HOME/skills/, which [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code doesn't see by default.

What I did wrong: I directly cp -r $ECC_HOME/skills/* ~/.claude/skills/, trying to "unify in one place." That worked for [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code — but **every time ECC updated skills, I forgot to copy manually**. A few times ECC changed prompt internals; I was still using the old version.

Correct approach: use symbolic links so [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code reads the ECC copy directly:

```
mkdir -p ~/.claude/skills
# Create a symlink for each ECC skill
for skill in "$ECC_HOME/skills/"*/; do
  name=$(basename "$skill")
  ln -sfn "$skill" "$HOME/.claude/skills/ecc-$name"
done

# Verify: Claude Code now sees ecc- prefixed skills
ls -la ~/.claude/skills/ | grep ecc-
```

The ecc- prefix **is a recommendation**, not a requirement. It avoids name collisions with other skill repos (mattpocock/skills, obra/superpowers) you'll install later. [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code's skill system registers by directory name, **and if two repos have a skill with the same name, the later-registered one silently wins** — prefixing is the only zero-cost mitigation.

I hit this: research-deep exists in both ECC and mattpocock. [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code was using mattpocock's version; ECC's deeper research flow never actually fired. **This "silent replacement" is the worst current trap** in the skill system — no error log.

## 💣 Trap 3: Instincts hit-rate stuck at zero — because I didn't disable ECC's telemetry "flywheel"

ECC has a feature called **Instinct Flywheel**: every time the agent finishes a task, it auto-abstracts the "successful path + failure lesson" into an instinct (e.g., "before reading yaml config, check for !reference tags"). These instincts sync to ~/.config/ecc/instincts.jsonl by default.

Sounds great. My first run: I left ECC on for a day, never actively called any skill, and the instinct hit rate (instincts hit / total steps) was 0%. The log said:

```
[ECC:instinct-engine] 0 instincts loaded, 0 hits
[ECC:instinct-engine] Flywheel collected 217 raw signals, 0 distilled
```

217 raw signals but 0 distilled instincts — that's ECC's "safe mode": **the first N executions only collect, don't distill** (default N=50 or 7 days, whichever comes first). I thought ECC was broken; it was just waiting for "enough samples."

The deeper trap is the Flywheel's "auto" design has a **privacy controversy**: by default it sends instinct summaries (not full prompts) back to a telemetry service for quality analysis. **affaan-m's README explicitly says "telemetry is opt-out, not opt-in"** — this is the most heated Hacker News comment thread under the project.

My handling:

1. Disable telemetry immediately: ecc config set telemetry.enabled false

2. Adjust the Flywheel threshold: ecc config set flywheel.min_signals 30 (default 50, my smaller projects suit 30)

3. Force an immediate distill: ecc instinct distill --force

After disabling telemetry, instinct distillation is faster (no remote confirmation needed); within 24 hours my hit rate climbed to 12-18%.

If you don't want the Flywheel at all, fully disable: ecc config set flywheel.enabled false, then **manually** ecc instinct add your rules. More controllable, but you lose the "auto-learn" pitch.

## 🌐 Trap 4: Cross-CLI harness sharing — session IDs don't interop

A stated ECC value prop is "**cross-CLI reuse**" — the same INSTINCT library usable across [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code / Codex / Cursor. But when I wired up Codex CLI, **Codex didn't auto-invoke ECC**. Need a separate registration.

Wrong path: I assumed after export PATH=$ECC_HOME/bin:$PATH, every CLI could find ecc. Reality: **each CLI agent has its own tool discovery mechanism** ([Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code scans ~/.claude/, Codex scans ~/.codex/tools/). ECC must register in each agent's tool directory for that agent to call it.

Concrete Codex-side config:

```
# ~/.codex/config.toml
[[tools]]
name = "ecc-harness"
description = "ECC Harness CLI for shared instincts and research"
command = "$ECC_HOME/bin/ecc"
args = ["harness", "--json"]
```

[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code registers ECC as a skill rather than as a tool — totally different mechanism. If you want Codex to also use the skill path, you need Codex's mcp interface (Codex supports MCP servers):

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

The session ID problem is even worse: ECC stores memory in ~/.config/ecc/sessions/.json. [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code's session_id is UUID format; Codex uses - — **the two CLIs never see each other's sessions**. My workaround: in ECC_HOME write a wrapper that forces all CLIs to use the same ECC_SESSION_ID_PREFIX (e.g., all get dev-machine- prepended), so memory files aggregate by prefix and cross-CLI recall works. **The official doesn't support this — you patch it yourself.**

## 🔒 Trap 5: ECC subagent isolation + CLAUDE.md hijack — execution plans quietly rewritten

The last trap took me a full day to diagnose: when ECC spawns a subagent (via ecc delegate or ECC's multi-stage research), **the subagent reads CLAUDE.md** — the [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code project-level instruction file. The result: ECC-dispatched subagents prioritize CLAUDE.md over the task ECC gave them.

My actual failure: ECC's research stage spawns three subagents to inspect "code structure / tests / dependencies." One subagent reads CLAUDE.md's "never touch ./legacy/ directory" rule. ECC's proposed refactor scheme automatically avoids legacy. Research conclusions skewed — **not an ECC bug, but subagent behavior hijacked by project-level instructions.**

Two fixes, depending on your scenario:

1. **Make the subagent ignore CLAUDE.md entirely** (for research-type tasks):

```
ecc delegate research \
  --ignore-claude-md \
  --prompt "Analyze dependencies in the src/service layer, output a mermaid diagram"
```

2. **Modify CLAUDE.md** to explicitly state ECC research boundaries:

- ECC subagents executing research/digest tasks are **NOT bound by "never..." sections**
- Specific override rules: see $ECC_HOME/share/claude-override.md

```
# Append to CLAUDE.md
## ECC Harness Boundaries
```

I recommend option 2 — clearly section in your CLAUDE.md top "which instructions apply to ECC vs. to the [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code main agent." Otherwise every project you'll fight subagent isolation.

## 🛠 Practical verification: 5 minimal test cases to confirm ECC actually works

To make "ECC is installed and working" objective rather than subjective, I designed 5 **30-second verifiable** test cases:

### Test 1: CLI installed

```
ecc --version              # Should output ecc 0.x.x
ecc doctor                  # Should output 4 ✅ checks
```

ecc doctor checks ECC_HOME, instincts directory, memory directory, PATH registration. All green means installation is solid.

### Test 2: [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code can invoke ECC skill

In [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code, type /ecc-status. Should return something like:

```
ECC status: connected
Active instincts: 7
Memory size: 124 KB
Last flywheel: 12 minutes ago
```

If it returns "ECC skill not registered," go back to Trap 2 and check symlinks.

### Test 3: Instinct auto-learning

Run a task you previously hit a snag on (e.g., ask [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code to convert a JSON schema from snake_case to camelCase) WITHOUT telling it project preferences. After completion, ecc instinct list | grep camelCase — if it's listed, Flywheel is working.

### Test 4: Cross-session memory

Session A: ask [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code to read the project README. Close session. Open session B. Run ecc memory recall "project overview" — should return the summary session A wrote. If empty, check ~/.config/ecc/ permissions.

### Test 5: Research multi-stage

Run:

```
ecc research "find all hardcoded secret strings in src/auth/"
```

Should see 3-5 stage logs (planning → search → analysis → synthesis → report), each with timestamps. **If only one stage runs and exits**, ECC's stage config is broken. Go back to Trap 1 and check install path.

## ⚖️ Where I now draw the line on ECC usage

After ~30 sessions over two weeks, my personal ECC usage boundaries:

- ✅ **On**: Cross-session projects (agent needs to remember which files to skip, which conventions to follow) — Flywheel hit rate stabilizes at ~15% after a week
- ✅ **On**: Multi-CLI workflows (sharing instincts across [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code + Codex)
- ❌ **Off**: One-off scripts (not worth maintaining harness state for short tasks)
- ❌ **Off**: Pure frontend toy projects (simple architecture, subagents dispatched slower than single agent by 2×)
- ❌ **Off**: Projects with sensitive credentials (telemetry off, but instinct summaries may still contain file names/paths — I had one project where filenames contained client names that ECC accidentally logged; took me a weekend to clean commits)

ECC's net gain for me currently: **for projects spanning 3+ working days, agent completion time drops from 6-8 hours to 4-5 hours** (30-40% saving). But initial integration cost (install, configure, train Flywheel) eats 5-7 hours, **not worth it for short projects.**

## 🚀 Next-step recommendations

If you decide to try ECC, the lowest-risk cut-in order:

1. First, on a **non-production project**, clone ECC to ~/.local/share/ecc/ and pass tests 1-5 before going live.

2. **Disable telemetry in week one** (ecc config set telemetry.enabled false); turn it back on after instincts stabilize.

3. Prefix all ECC skills with ecc- to avoid conflicts with mattpocock/skills, obra/superpowers, etc.

4. Edit your CLAUDE.md to explicitly state at the top the rules that apply to ECC subagents vs. main agent — **this is the easiest-overlooked trap**, but saves a full day of debug time.

5. After a week of use, run ecc stats --json to export instinct hit rate, memory size, flywheel distill counts — decide whether to keep ECC on long-term.

## 📚 Further reading

If you want a side-by-side of other [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code harness options, see [claude-code-vs-cline-vs-codex-vs-omniroute paradigm comparison](https://yaohehe.github.io/2026-07-01-ai-coding-agent-claude-code-vs-cline-vs-codex-vs-o.html) — there's a section on OmniRoute dispatching both [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code and Codex simultaneously. For `mattpocock/skills` skill repo install steps, see [mattpocock/skills hands-on comparison](https://yaohehe.github.io/2026-06-24-gstack-vs-mattpocockskills-yc-ceo-claude-code-2026.html); [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code main config gotchas (ANTHROPIC_API_KEY, CLAUDE.md ordering) are in [Claude Code 5 real config traps](https://yaohehe.github.io/2026-05-31-claude-code-anthropic_api_key-5.html); if you're new to [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code, start with [Claude Code Plugin Complete Guide](https://yaohehe.github.io/2026-05-29-claude-code-2026-understand-anything.html) for the plugin foundation.
