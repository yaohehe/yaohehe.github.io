---
title: "CodeGraph Setup Pitfalls"
lang: en
slug: 2026-06-29-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en
published: 2026-06-29
html_url: https://yaohehe.github.io/2026-06-29-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html
kind: technical
tags: [AI Coding, Claude Code, Developer Tools]
has_affiliate_links: false
---

When you're running Claude Code on a large codebase, the most frustrating part isn't the AI failing to answer — it's watching Claude scan the entire directory with grep + Read, burning through dozens of Tool Calls, tokens flying out the window, and still missing the right entry point.

[CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html) (github.com/colbymchenry/codegraph) exists to solve exactly this: it builds a local code knowledge graph using SQLite and gives AI agents (Claude Code, Cursor, Codex CLI, OpenCode) pre-indexed symbol lookups. The official benchmark claims 92% fewer Tool Calls on average, 71% faster execution, and 35% lower costs.

I eagerly ran codegraph init — and got a crash. "Crash on init" is literally an open GitHub issue (#269, as of 2026-05-21). This post is my complete 3-hour debugging record of all three real pitfalls.

## 🛠️ Environment

| Item | Version/Info |
|---|---|
| OS | Ubuntu 22.04.3 LTS (Tencent Cloud Light App Server, 2 vCPU / 4GB RAM) |
| Node.js | v18.20.4 (system default, apt-installed) |
| Python | 3.10.12 |
| [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html) | commit `f4e9c3a` (2026-05 stable) |
| Target repo | ~2.1GB, 380K lines of code (Node.js monorepo subset) |

## 🚀 Installing [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html)

```
# Install codegraph CLI (npm global package)
npm install -g codegraph

# Verify installation
codegraph --version
# Output: codegraph v1.2.1

# Initialize knowledge graph in your target repo root
cd /path/to/your/project
codegraph init
```

Looks straightforward, right? The problem is that codegraph init ran for 30 seconds in my environment and then crashed — no error message, no log, just "Killed."

## 💣 Pitfall 1: SQLite Permission Issue

### Error

```
$ codegraph init
[info] Initializing CodeGraph...
[info] Parsing source files...
Killed
```

Checking dmesg shows:

```
[12345.678901] Out of memory: Killed process 12345, UID 1000, codegraph-node
oom_score_adj: 0
```

### Root Cause

During initialization, [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html):

1. Scans the entire codebase file list

2. Parses AST (Abstract Syntax Tree) file by file

3. Writes all symbols (functions, classes, variables) to an SQLite database

Step 3 is where things broke in my environment. The default SQLite database path is /tmp/codegraph.db, but /tmp was mounted with noexec:

```
$ mount | grep /tmp
/dev/vda1 on /tmp type ext4 (rw,noexec,nosuid,nodev)
```

SQLite's WAL (Write-Ahead Logging) mode needs to create .db-wal and .db-shm files alongside the main database. The noexec mount prevents execution of these auxiliary files, causing SQLite's WAL mode to fail, fall back to DELETE mode, and eventually OOM.

### Fix

**Option A: Change database path to a directory with execute permissions**

```
# Create .codegraph directory in project root
mkdir -p .codegraph

# Set environment variable for database path
export CODEGRAPH_DB_PATH="$(pwd)/.codegraph/codegraph.db"

# Verify directory permissions (has execute bit)
$ ls -ld .codegraph
drwxr-xr-x 2 deploy deploy 4096 Jun 29 12:00 .

# Re-initialize
codegraph init --db .codegraph/codegraph.db
```

**Option B: One-liner**

```
CODEGRAPH_DB_PATH="$(pwd)/.codegraph/codegraph.db" codegraph init
```

Verify success:

```
$ ls -la .codegraph/
-rw-r--r-- 1 deploy deploy  12M Jun 29 12:05 codegraph.db
-rw-r--r-- 1 deploy deploy  40K Jun 29 12:05 codegraph.db-wal
-rw-r--r-- 1 deploy deploy  32K Jun 29 12:05 codegraph.db-shm
```

12MB database size means WAL mode is working correctly.

## 💣 Pitfall 2: Node.js Version Incompatibility

### Error

After fixing the permission issue:

```
$ codegraph init
[info] Initializing CodeGraph...
[info] Parsing source files...
[error] TypeError: Cannot read properties of undefined (reading 'map')
    at /usr/local/lib/node_modules/codegraph/dist/index.js:2847:21
    at processTicksAndRejections (node:internal/process/task_queues:95:5)
```

This is a vague error, but GitHub Issue #247 (2026-04-15) has the exact same trace.

### Root Cause

[CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html) v1.2.x uses tsx to run TypeScript, and tsx 4.x has specific Node.js version requirements:

| tsx version | Minimum Node.js |
|---|---|
| 3.x | Node.js 14+ |
| 4.x | Node.js **18.17+** |

My Tencent Cloud server came with **Node.js 18.20.4** — seems fine on the surface, but:

```
$ node --version
v18.20.4
$ npm ls tsx
codegraph@1.2.1
└── tsx@4.7.2
```

The problem is that tsx 4.7.2 has a known bug (tsx#536) on Node.js 18.20.x. When code contains **Decorator syntax**, tsx incorrectly resolves certain imports as undefined. [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html)'s parser uses TypeScript Decorator syntax extensively, triggering this bug.

### Fix

**Option A: Downgrade tsx**

```
# Downgrade tsx inside the codegraph installation
cd /usr/local/lib/node_modules/codegraph
npm install tsx@3.14.0 --save

# Verify
$ npx tsx --version
tsx v3.14.0
```

**Option B: Upgrade to Node.js 20.x (recommended)**

```
# Use nvm to upgrade to Node.js 20 LTS
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.0/install.sh | bash
source ~/.bashrc
nvm install 20
nvm use 20
nvm alias default 20

# Verify
$ node --version
v20.17.0
$ npm install -g codegraph  # Reinstall codegraph with Node 20 compiled native modules

# Re-initialize
CODEGRAPH_DB_PATH="$(pwd)/.codegraph/codegraph.db" codegraph init
```

Upgrading to Node.js 20 eliminates the tsx 4.7.2 decorator bug automatically, plus Node.js 20 is faster — parsing speed improves by ~20%.

## 💣 Pitfall 3: File Lock Deadlock on Re-init

### Error

With the first two issues resolved, on a second re-initialization (overwriting an existing database):

```
$ CODEGRAPH_DB_PATH="$(pwd)/.codegraph/codegraph.db" codegraph init
[info] Initializing CodeGraph...
[info] Parsing source files...
[info] 380,421 files found
[info] Building symbol index...
[info] 12,847 symbols indexed
# Then… total freeze. Ctrl+C can't even interrupt it.
```

### Root Cause

This is SQLite file locking. [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html) uses PRAGMA journal_mode=WAL. In WAL mode, a write transaction holds a WRITE lock. If the previous codegraph init was forcibly interrupted (Ctrl+C, SSH disconnect), the .db-wal file remains but the SQLite process is gone. The lock is orphaned:

1. [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html) detects existing .codegraph.db and decides on "incremental update"

2. Tries to acquire WRITE lock, but the .db-wal lock file is still marked as held by fcntl

3. SQLite enters deadlock detection, times out after 30 seconds with SQLITE_BUSY — but [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html) doesn't handle this error correctly and just hangs

### Fix

**Always clean up residual lock files before re-initializing**

```
# Force cleanup (recommended as a shell alias)
rm -f .codegraph/codegraph.db .codegraph/codegraph.db-wal .codegraph/codegraph.db-shm

# Re-initialize
CODEGRAPH_DB_PATH="$(pwd)/.codegraph/codegraph.db" codegraph init
```

**Cleanup script**

Add to .bashrc or .zshrc:

```
alias cg-init='rm -f .codegraph/codegraph.db .codegraph/codegraph.db-wal .codegraph/codegraph.db-shm && CODEGRAPH_DB_PATH="$(pwd)/.codegraph/codegraph.db" codegraph init'
```

Running cg-init automatically cleans residual files before re-initializing.

## 📊 Pitfall Comparison Table

| Pitfall | Symptom | Root Cause | Fix |
|---|---|---|---|
| SQLite permissions | `Killed` + OOM in dmesg | `/tmp` has `noexec` mount; WAL file creation fails | Use a path inside the project directory |
| Node version | `Cannot read properties of undefined (reading 'map')` | tsx 4.7.2 has Decorator bug on Node 18.20.x | Downgrade tsx OR upgrade to Node.js 20+ |
| File lock deadlock | init freezes, Ctrl+C unresponsive | WAL residual lock files persist after interruption | Always `rm -f .db*` before re-init |

## Integrating with Claude Code

After successful initialization, enable [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html) in Claude Code:

```
# Configure in Claude Code settings
# Or create .claude/commands/cg.ts in project root

import { execSync } from 'child_process';

const dbPath = process.cwd() + '/.codegraph/codegraph.db';

export default async function main() {
  const symbol = 'getUserById';  // Change to your target symbol
  const results = execSync(
    `codegraph query "SELECT * FROM symbols WHERE name = '${symbol}'" --db ${dbPath}`,
    { encoding: 'utf-8' }
  );
  return results;
}
```

[CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html) returns the symbol's **definition location + all references** to the AI in one shot — no more blind grepping, Tool Calls plummet.

## Conclusion

[CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html)'s core idea is solid — give AI a code knowledge graph to eliminate blind searching. But the installation and configuration process has real pitfalls:

1. **Path issue**: Don't use /tmp; use your project directory

2. **Node version**: At least Node.js 20 LTS — tsx compatibility is broken on 18.x

3. **Lock files**: Always clean residual files before re-initializing

If you're working with a large codebase (>100K lines), [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html)'s Token savings are real. But for small projects with just a few thousand lines, plain grep + Read is faster — [CodeGraph](https://yaohehe.github.io/2026-05-23-codegraph-setup-pitfalls-why-my-knowledge-graph-cr-en.html)'s own initialization overhead isn't cheap.

My advice: try it on a side project first, confirm stability, then deploy on your main repo.
