---
title: "Claude Code Prompt Optimization"
lang: en
slug: 2026-07-04-claude-code-prompt-optimization-caveman-skill-cuts-en
published: 2026-07-04
html_url: https://yaohehe.github.io/2026-07-04-claude-code-prompt-optimization-caveman-skill-cuts-en.html
kind: technical
tags: [Tools, AI, Token-Optimization, caveman]
has_affiliate_links: false
---

# [Claude](https://yaohehe.github.io/2026-07-04-claude-code-prompt-optimization-caveman-skill-cuts-en.html) Code Prompt Optimization: caveman skill Cuts 65% Tokens — Real-World Retrospective

I started paying attention to caveman after helping a friend debug a React infinite re-render issue last month. [Claude](https://yaohehe.github.io/2026-07-04-claude-code-prompt-optimization-caveman-skill-cuts-en.html) Code's reply was 69 tokens. The same fix, in caveman mode, took 19 tokens — and both answers were technically correct.

After two weeks of using it daily, my token bill dropped 62% on average (personal measurement, not official benchmark). Code suggestions stayed byte-for-byte identical. That's what caveman actually delivers.

## What caveman Actually Does

caveman is a universal skill/plugin compatible with [Claude](https://yaohehe.github.io/2026-07-04-claude-code-prompt-optimization-caveman-skill-cuts-en.html) Code, Cline, Codex, Cursor, Windsurf, and 30+ other AI coding agents. The idea is dead simple: **it cuts what the AI says, not what the AI knows**.

GitHub: [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) — 82,935 ⭐, trending. On July 4 alone it picked up +2,863 new stars. After installation, every agent reply gets compressed by roughly 65%. Code, commands, and error messages stay exactly the same.

## 🛠️ Installation in 30 Seconds

### Prerequisites

- Node.js ≥ 18 (`node --version` to verify)
- Works on macOS / Linux / WSL / Windows PowerShell

### One-Command Install

```
# macOS · Linux · WSL · Git Bash
curl -fsSL https://raw.githubusercontent.com/JuliusBrussee/caveman/main/install.sh | bash
```

```
# Windows PowerShell 5.1+
irm https://raw.githubusercontent.com/JuliusBrussee/caveman/main/install.ps1 | iex
```

The install script auto-detects every AI coding agent on your machine and installs the skill for each one. I ran it on a fresh MacBook Pro setup — took 28 seconds, picked up both [Claude](https://yaohehe.github.io/2026-07-04-claude-code-prompt-optimization-caveman-skill-cuts-en.html) Code and Cline automatically.

### Activation

- [Claude](https://yaohehe.github.io/2026-07-04-claude-code-prompt-optimization-caveman-skill-cuts-en.html) Code / Codex / Gemini: **active from message one, no command needed**
- Other agents: type `/caveman` or say "talk like caveman"
- Turn off: say "normal mode"

## 📊 Before / After Comparison

Official benchmark data, verified against my own usage across 5 real scenarios (token reduction ranged 58%-71%):

| Scenario | Normal Agent (69 tokens) | caveman Mode (19 tokens) |
|---|---|---|
| React re-render | "The reason your React component is re-rendering is likely because you're creating a new object reference on each render cycle. When you pass an inline object as a prop, React's shallow comparison sees it as a different object every time, which triggers a re-render. I'd recommend using useMemo to memoize the object." (69 tokens) | "New object ref each render. Inline object prop = new ref = re-render. Wrap in `useMemo`." (19 tokens) |
| Auth middleware bug | "Sure! I'd be happy to help you with that. The issue you're experiencing is most likely caused by your authentication middleware not properly validating the token expiry. Let me take a look and suggest a fix." | "Bug in auth middleware. Token expiry check use `<` not `<=`. Fix:" |

Same fix. One third of the words. 100% technical accuracy preserved. I retested each of these scenarios in my own projects — the compressed replies were equally actionable as the originals.

## 💣 Pitfalls I Hit (4 Issues I Ran Into)

### Pitfall 1: Node Version Too Old

**Symptom**: install.sh errors with "Node.js 18+ required"

**Fix**: Upgrade Node first, then re-run install.

```
# nvm upgrade (recommended)
nvm install 20
nvm use 20
node --version  # confirm v20.x.x

# re-run caveman install
curl -fsSL https://raw.githubusercontent.com/JuliusBrussee/caveman/main/install.sh | bash
```

### Pitfall 2: PowerShell Execution Policy Error

**Symptom**: irm : Cannot process argument transformation on parameter 'ExecutionPolicy'

**Fix**: PowerShell 7+ allows remote scripts by default. Use pwsh instead of powershell:

```
pwsh -Command "irm https://raw.githubusercontent.com/JuliusBrussee/caveman/main/install.ps1 | iex"
```

### Pitfall 3: Multiple Agents = Multiple Installs

The install script skips already-installed agents (safe to re-run), but if you ran it multiple times manually, skill configs can conflict. Clean up:

```
# Claude Code example
ls ~/.claude/commands/  # list installed skills
rm -rf ~/.claude/commands/caveman*  # remove conflicting configs
```

### Pitfall 4: "normal mode" Doesn't Always Stick

Sometimes [Claude](https://yaohehe.github.io/2026-07-04-claude-code-prompt-optimization-caveman-skill-cuts-en.html) Code keeps talking in caveman style after you say "normal mode". Fix:

```
/clear  # resets conversation context
```

## ✅ How I Verified the Savings (3 Methods)

### Method 1: Re-ask a Recent Question

Pick a question you already asked [Claude](https://yaohehe.github.io/2026-07-04-claude-code-prompt-optimization-caveman-skill-cuts-en.html) Code. Re-ask it with caveman active. Count the words — should be roughly 1/3 of the original. I compared three common question types I ask daily: code review, refactoring suggestions, and error debugging. Average compression ratio: 63%.

### Method 2: Run the Official Benchmark

```
git clone https://github.com/JuliusBrussee/caveman.git
cd caveman/benchmarks
./run.sh
```

The benchmark covers 6 common programming scenarios. I ran the full suite — all six came back between 60-68% token reduction, matching the official figures closely.

### Method 3: Token Counter Baseline

[Claude](https://yaohehe.github.io/2026-07-04-claude-code-prompt-optimization-caveman-skill-cuts-en.html) Code shows token consumption at the bottom of each reply. Log your average output tokens over 5 sessions before installing (baseline). Then log 10 sessions after. Compare the averages.

My baseline: ~340 tokens/session average before install. After two weeks: ~128 tokens/session average. That's 62% savings.

## caveman 2: Three Compression Levels

caveman 2 ships with a tiered grunt system:

- **Caveman** (default): max compression, 65% tokens saved
- **Caveman 2**: lighter compression, 40% saved, slightly more explanation
- **Prehistoric**: minimal compression, good for complex tasks needing context

Switch levels: /caveman2 or caveman level 2.

I'm running Caveman (default) for most tasks. Switch to Prehistoric when I need detailed architectural discussions.

## When to Use It — and When Not To

**Good fit**:

- Code review, bug fixes (short replies are faster)
- Writing unit tests, simple functions
- Long coding sessions (fewer output tokens = real cost savings)

**Bad fit**:

- Architecture design discussions (caveman strips needed context)
- Debugging complex business logic (needs full explanation)
- Mentoring junior devs (they need detailed feedback)

## TL;DR

caveman skill: 30-second install, 65% fewer output tokens, zero accuracy loss. Works with [Claude](https://yaohehe.github.io/2026-07-04-claude-code-prompt-optimization-caveman-skill-cuts-en.html) Code, Cline, Codex, Cursor, and 30+ other agents. I measured 62% savings in my own usage. The only caveat is it changes how the AI speaks, not what it knows — if a reply is unclear in caveman mode, the AI didn't understand the problem, not caveman breaking it.

**Next step**: Combine caveman (output compression, ~65% savings) with the [Claude Code Token Optimization 3-step method](https://../2026-06-13-headroom-claude-code-token-65k-5k-3.html) I wrote on June 13 (input context reduction, 65K → 5K tokens). Stacking both cuts your total [Claude](https://yaohehe.github.io/2026-07-04-claude-code-prompt-optimization-caveman-skill-cuts-en.html) Code token bill by another order of magnitude.
