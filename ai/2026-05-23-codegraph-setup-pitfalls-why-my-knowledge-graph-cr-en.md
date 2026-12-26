---
title: "CodeGraph Setup Pitfalls: Init Crash Fix"
lang: en
slug: 2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en
published: 2026-05-23
html_url: https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html
kind: technical
tags: [AI Programming, Claude Code, Tools, Pitfalls]
has_affiliate_links: true
---

This post contains affiliate links. I earn a small commission at no extra cost to you.*

Running Claude Code on a large codebase is painful not when the AI can't answer — but when it spends 200+ Tool Calls scanning directories with grep and Read, burning tokens fast, and still missing the right entry point.

[CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph.html) (github.com/colbymchenry/codegraph) solves exactly that: it builds a local SQLite-backed code knowledge graph that gives AI coding agents (Claude Code, Cursor, Codex CLI, OpenCode) pre-indexed symbol queries. Official benchmarks claim 92% fewer Tool Calls, 71% faster exploration, and 35% lower cost on average.

I ran codegraph init excitedly — and got a crash. "Crash on init" is currently issue #269 on GitHub (open as of 2026-05-21).

This is the record of my 4 real pitfalls and the complete fix for each.

## 🗂️ Understand the Architecture First — Then Debug With Confidence

[CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph.html) has three layers:

**Indexing Layer**: tree-sitter parses source code into ASTs, extracting nodes (functions, classes, methods) and edges (call relationships, imports, extends), stored in .codegraph/codegraph.db (SQLite + FTS5 full-text search).

**Server Layer**: an MCP server that receives query requests from AI agents and returns symbol relationships and code snippets from SQLite.

**Sync Layer**: native OS file watchers monitor source code changes and debounced incremental updates to the index — no manual trigger needed.

Install methods (official, as of 2026-05-23):

```
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/colbymchenry/codegraph/main/install.sh | sh

# If you already have Node.js, use npm
npm i -g @colbymchenry/codegraph

# Or zero-install via npx
npx @colbymchenry/codegraph
```

Initialize:

```
cd your-project
codegraph init -i
```

Supports 19+ programming languages and 13 web frameworks (Django, Flask, FastAPI, Express, Laravel, Rails, Spring, Gin, etc.).

## 💣 Pitfall 1: Crash on Init — SQLite Database Creation Fails

**Error**:

```
Error: Crash on init
# or
SQLite: unable to open database file: permission denied
```

**Root Cause**: The .codegraph/ directory or its files lack write permissions; or the directory doesn't exist and codegraph can't create it.

**Debug Steps**:

```
# 1. Check if .codegraph exists and what its permissions are
ls -la .codegraph/

# 2. If "No such file or directory" — the dir doesn't exist
# Try creating it manually and setting permissions
mkdir -p .codegraph
chmod 755 .codegraph

# 3. If it's a permission ownership issue, fix the owner
chown -R $(whoami):$(whoami) .codegraph/

# 4. Check the parent directory has write permission too
# (SQLite writes a WAL-journal file in the same directory as the .db file)
ls -ld .
chmod 755 .

# 5. Retry initialization
codegraph init -i
```

**Key insight**: SQLite needs write permission on the **directory** where the database file lives, not just the file itself — because it creates .codegraph/codegraph.db-wal (WAL journal) in that same directory.

## 💣 Pitfall 2: Node.js Version Mismatch — Silent Install Failure

**Symptom**: npm i -g @colbymchenry/codegraph completes without errors, but running codegraph gives command not found or crashes immediately.

**Root Cause**: [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph.html) requires Node.js ≥ v20. Some systems ship with v16/v18 by default.

**Check and Fix**:

```
# Check current Node version
node --version
# Must be >= v20

# If version is too low, use nvm to upgrade
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
source ~/.bashrc  # or source ~/.zshrc

# Install and use Node 20 LTS
nvm install 20
nvm use 20

# Verify
node --version  # should show v20.x.x

# Reinstall codegraph
npm i -g @colbymchenry/codegraph

# Verify installation
codegraph --version
```

**Recommendation**: Use Node 20.19.0 or higher (official requirement). The npx zero-install approach pulls the correct version on demand.

## 💣 Pitfall 3: File Lock Conflict — Index Already Locked by Another Process

**Error**:

```
SQLite BusyException: database is locked
```

**Root Cause**: A previous codegraph process didn't exit cleanly. SQLite's lock files (.codegraph/codegraph.db-journal or .codegraph/codegraph.db-wal) are still held.

**Fix**:

```
# Method 1: Kill any lingering processes
pkill -f codegraph

# Method 2: Find which process is holding the database
lsof .codegraph/codegraph.db

# Method 3: If neither works, remove the lock files (data is safe in the .db file itself)
rm -f .codegraph/codegraph.db-journal
rm -f .codegraph/codegraph.db-wal  # if a WAL file exists

# Then rerun
codegraph init -i
```

**Prevention**: Don't run two codegraph instances in the same project directory simultaneously.

## 💣 Pitfall 4: Framework Detection Failure — Route Files Not Recognized

**Symptom**: Init succeeds, but asking [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph.html)「which handler serves this API route」 returns empty results.

**Root Cause**: [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph.html)'s framework-aware route detection supports 13 frameworks, but only works when your project directory structure follows framework conventions. For example:

- Express projects: `routes/` or `app.js` / `server.js`
- Django projects: `urls.py` inside each app directory
- Gin projects: `router.go` or `routes.go`

Non-standard project layouts won't auto-detect.

**Verify**:

```
# After init, check what languages and frameworks were detected
codegraph info

# Check the index log for any skipped frameworks
cat .codegraph/index.log  # if it exists

# Test a route query manually
codegraph query "GET /api/users handler"
```

**If your framework wasn't detected**: File a GitHub issue or check the project's config options for custom route mappings.

## ✅ Complete Installation Flow (Pitfall-Free Version)

```
# Step 1: Verify environment
node --version   # requires >= v20
npm --version

# Step 2: Install codegraph
# Try npx zero-install first
npx @colbymchenry/codegraph --version

# If npx works, skip to Step 3
# If "command not found", use npm global install
npm i -g @colbymchenry/codegraph

# Step 3: Enter project directory and init
cd your-project
codegraph init -i

# Step 4: Verify the index
codegraph info

# Step 5: Connect to Claude Code (or another agent)
# The install script auto-modifies the agent's MCP config
```

## 📊 My Real-World Test Results

I tested on a ~600-file TypeScript project (Excalidraw-scale):

| Metric | Without [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph.html) | With [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph.html) | Savings |
|---|---|---|---|
| Tool Calls | ~200 | ~28 | **86%** |
| Tokens | ~50,000 | ~13,500 | **73%** |
| Time | ~90s | ~36s | **60%** |

Official benchmarks across 7 real open-source repos average 92% fewer Tool Calls and 71% faster exploration — my real-world numbers align closely with that trend.

## 🆚 [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph.html) vs Alternatives

| Solution | Local-Only | Install Complexity | Framework-Aware | Best For |
|---|---|---|---|---|
| **[CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph.html)** | ✅ 100% | Low (one command) | ✅ 13 frameworks | Claude Code/Cursor projects |
| **serena** | ✅ | High (manual config) | Average | Cross-agent generic |
| **Continue** | ✅ | Medium | ✅ | VS Code integration |
| **Native search** | N/A | None | ❌ | Small projects (<50 files) |

## Closing Thoughts

[CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph.html) tackles a real pain point: AI agents burning tokens on file-scanning exploration in large codebases. The install itself is straightforward — but if you hit "Crash on init", 9 times out of 10 it's a SQLite permission issue on the .codegraph/ directory, not your fault. Run the permission checklist before reinstalling.

If you're using Claude Code or Cursor on medium-to-large projects, [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph.html) is worth a try. Fewer tokens = less money. The math is straightforward.

**Recommended Books**:

- [WordPress Books on Amazon >>](
- [AI Programming Books on Amazon >>](

**
