---
title: "Agent Framework 1.25.0: 31 packages, 10 stable, 21 beta"
lang: en
slug: 2026-11-10-agent-framework-1250-31-packages-10-stable-21-beta-en
published: 2026-11-10
html_url: https://yaohehe.github.io/2026-11-10-agent-framework-1250-31-packages-10-stable-21-beta-en.html
kind: technical
tags: [Python, Dependency Management, Agent Framework]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-11-10-agent-framework-31-10-21-beta.html
---

This article is not about wiring. It is about the question that install left open: out of those 31 packages, which ones are safe to put in a production requirements file, how do you read the version numbers, and what do you actually see when you pick wrong.

**Test environment, stated up front**: Windows 11, CPython 3.13.12 (with 3.11.3 as a control), pip 26.1.2 and 24.3.1, installed via pip install --target tmp/w46-af agent-framework. Versions and dependency metadata come from each package's *.dist-info/METADATA; release dates and requires_python were cross-checked against the PyPI JSON API, fetched 2026-11-10. **This article contains no affiliate links.**

## 31 packages, 10 stable, 21 pre-release

As of the 2026-11-10 snapshot, PyPI carries **31** distributions whose name starts with agent-framework. Ten have a version string with no a, b, or rc marker; the other 21 carry a b:

| Stable line (10) | Version |
|---|---|
| agent-framework | 1.25.0 |
| agent-framework-core | 1.25.0 |
| agent-framework-openai | 1.18.1 |
| agent-framework-foundry | 1.16.1 |
| agent-framework-ag-ui | 1.8.0 |
| agent-framework-declarative | 1.5.0 |
| agent-framework-orchestrations | 1.4.2 |
| agent-framework-github-copilot | 2.1.2 |
| agent-framework-azurefunctions | 1.0.0 |
| agent-framework-durabletask | 1.0.0 |

The remaining 21 all sit on 1.0.0b261106: anthropic, claude, gemini, mistral, ollama, bedrock, chatkit, copilotstudio, devui, mem0, redis, purview, tools, hyperlight, monty, foundry-local, foundry-hosting, a2a, azure-ai-search, azure-cosmos, azure-contentunderstanding.

## The snapshot I installed two days ago is already stale

On 8 November my local install showed **8 stable and 23 pre-release**. Checking each package against PyPI today gives **10 and 21**. The two that moved are agent-framework-azurefunctions and agent-framework-durabletask, both of which published 1.0.0 on **2026-11-09 at 17:13 UTC** (17:13:00 and 17:13:02). The graduation happened inside a window shorter than a day.

The lesson is blunt: "which package is still beta" is not knowledge you can store, it is state you have to recompute. You do not need docs for it, you need one API call per package:

```
python - <<'EOF'
import requests
from packaging.version import Version
for n in ["agent-framework-gemini", "agent-framework-openai"]:
    v = requests.get(f"https://pypi.org/pypi/{n}/json", timeout=30).json()["info"]["version"]
    print(f"{n:34s} {v:14s} prerelease={Version(v).is_prerelease}")
EOF
```

## Version numbers do not compare across packages

The table above shows **seven distinct version numbers** across ten stable packages (1.25.0 twice, then 1.18.1, 1.16.1, 1.8.0, 1.5.0, 1.4.2, 2.1.2, and 1.0.0 twice). Sorted numerically, the largest is agent-framework-github-copilot 2.1.2.

I counted .py files and lines in every package (skipping __pycache__):

| Package | Version | .py files | Lines | Size |
|---|---|---|---|---|
| agent-framework-core (module agent_framework) | 1.25.0 | 84 | 83,744 | 3.5 MB |
| agent-framework-openai | 1.18.1 | 7 | 8,065 | 380 KB |
| agent-framework-ag-ui | 1.8.0 | 27 | 17,166 | 740 KB |
| agent-framework-github-copilot | 2.1.2 | 3 | 1,967 | 82.6 KB |
| agent-framework-mem0 | 1.0.0b261106 | 3 | 344 | 14.3 KB |

2.1.2 is 1,967 lines. 1.25.0 is 83,744. That is a **42.6x** difference. The package with the larger major number carries 2.3% of the code.

The reason is that each package keeps its own release line, so the version only counts how many times that particular package shipped. Core went from 1.0.0b251001 (the first beta, October 2025) to 1.0.0 on 2026-04-02 and to 1.25.0 on 2026-11-07, across 66 releases. github-copilot did not reach 1.0.0 until 2026-07-23, then reached 2.1.2 in about two months. Comparing 2.1.2 with 1.25.0 is comparing two different rulers.

## What a beta version looks like, and why `>=1.0.0` finds nothing

Those 21 pre-release packages are named like 1.0.0b261106. The six digits look like a date (26-11-06), but under PEP 440 it is just "beta number 261106 of 1.0.0" with no date semantics at all. It sorts by number, so 1.0.0b261106 < 1.0.0.

That has a concrete consequence. On 3.13.12 with pip 26.1.2:

```
pip install --dry-run --no-deps "agent-framework-gemini>=1.0.0"
```

Exit code 1, two lines:

```
ERROR: Could not find a version that satisfies the requirement agent-framework-gemini>=1.0.0 (from versions: 1.0.0a260421, ..., 1.0.0b261106)
ERROR: No matching distribution found for agent-framework-gemini>=1.0.0
```

Swap in >=1.0.0b1 and it resolves (exit code 0). So writing a >=1.0.0 floor for these 21 packages eliminates the entire candidate set, and pip never tells you it saw 26 candidates that all happen to end in b.

The ordering rules and ~= digit behaviour were verified separately in an earlier piece ([PEP 440 constraints: ~= digits, == zero padding, and a false pip claim](https://yaohehe.github.io/2026-10-21-pep-440-pinning-digits-after-and-a-false-pip-claim-en.html)). This article is about what that rule does to a real dependency tree.

## The only exact pin in the tree

Exactly one of the 31 packages uses ==, and it is the meta package. Its 1.25.0 Requires-Dist is a single line:

```
agent-framework-core[all]==1.25.0
```

The other 30 use ranges, almost always agent-framework-core>=X,<2. The one exception is agent-framework-github-copilot with >=2.1.2,<3, because it already lives on a 2.x line.

That single == matters more than it looks: **the ceiling on core is set by the meta package**. If your requirements file says agent-framework==1.25.0, then any sub-package that later wants agent-framework-core>=1.26 becomes unresolvable, and the failure surfaces on the sub-package, not on the pin. You will spend the first ten minutes debugging the provider adapter instead of the pin.

Right now four packages sit exactly on >=1.25.0 (ag-ui, declarative, foundry-hosting, openai), so they are in the same boat as the meta pin and everything resolves. The boat starts leaking the moment one of those four wants 1.26.

## Thirty packages, eight different core floors

Flatten the core requirements of the 30 sub-packages and you get a distribution worth looking at:

| Core floor | Packages | Examples |
|---|---|---|
| >=1.13.0 | 3 | chatkit, mem0, azure-contentunderstanding |
| >=1.18.0 | 1 | azure-ai-search |
| >=1.19.0 | 6 | durabletask, hyperlight, monty, redis, tools, azurefunctions |
| >=1.21.0 | 1 | purview |
| >=1.22.0 | 4 | a2a, claude, copilotstudio, github-copilot |
| >=1.23.0 | 2 | devui, orchestrations |
| >=1.24.0 | 8 | anthropic, bedrock, azure-cosmos, foundry, foundry-local, gemini, mistral, ollama |
| >=1.25.0 | 4 | ag-ui, declarative, foundry-hosting, openai |

The three loosest (chatkit, mem0, azure-contentunderstanding) claim to work on a core 12 minor versions old. But **the real compatibility floor is the strictest one, not the loosest**: once you install the openai adapter (>=1.25.0), chatkit's >=1.13.0 is decoration, because both have to share one core.

So "does this provider support my core version" cannot be answered from that provider's own METADATA. It is max() over everything installed. In practice the cheaper rule is to follow core: bump core, bump every sub-package with it.

## One command, two different versions on 3.11 and 3.13

This is the finding worth keeping. agent-framework-azurefunctions moved its requires_python at the end of October:

| Version | requires_python | Uploaded |
|---|---|---|
| 1.0.0b260922 | >=3.10 | 2026-09-25 |
| 1.0.0b261029 | >=3.13 | 2026-10-30 |
| 1.0.0 | >=3.13 | 2026-11-09 |

One jump, three minor versions. Now the same package name and the same command:

```
pip install --dry-run --no-deps agent-framework-azurefunctions
```

- On **Python 3.11.3** (pip 24.3.1): Would install agent-framework-azurefunctions-1.0.0b260922
- On **Python 3.13.12** (pip 26.1.2): Would install agent-framework-azurefunctions-1.0.0

On 3.11 you get the 2026-09-25 beta, **45 days** and a full graduation milestone behind, with no warning. It holds at the meta level too: on 3.11, pip install --dry-run agent-framework exits 0 and resolves **173 packages**, still 31 of them agent-framework*, but azurefunctions pinned at 1.0.0b260922 while durabletask lands on 1.0.0. Not one line of output mentions it.

Meanwhile the meta and core metadata both declare requires_python >=3.11. Neither number is wrong; they describe different things. **>=3.11 is "we tested on this interpreter"; requires_python is "should the resolver hand you this file at all"**. The second one silently deletes candidates.

The only defence is boring: print what actually landed.

```
pip install agent-framework
python -m pip list --format=freeze | grep -i "^agent-framework"
```

## `[all]` is not all, on every platform

The meta package pulls everything in through agent-framework-core[all], which reads like a one-command bundle. But two of the extras carry platform markers. From core's metadata, verbatim:

- agent-framework-foundry-local: python_version >= '3.11' and python_version < '3.15', plus darwin arm64 / linux x86_64 and aarch64 / win32 AMD64, ARM64, x86_64, aarch64
- agent-framework-hyperlight: linux x86_64 or win32 AMD64 only

Evaluating those markers with packaging 26.3:

| Environment | foundry-local | hyperlight |
|---|---|---|
| win32 AMD64, py3.13 | yes | yes |
| win32 ARM64, py3.13 | yes | **no** |
| darwin arm64, py3.13 | yes | **no** |
| win32 AMD64, py3.10 | **no** | yes |

So "I installed [all], therefore I have every provider" is false on Windows on ARM and on Apple Silicon (both miss hyperlight), and false on Python 3.10 (misses foundry-local). This is not an oversight in the markers, it is what they say; the one-line pip install agent-framework in the docs just does not show you the difference.

For scale: that install on this machine is **208 dist-info folders, 1,046 MB**. If all you need is one OpenAI client, agent-framework-core plus agent-framework-openai is enough and skips the other 1 GB.

## Import paths: docs use nesting, the wheel is flat, and the top level can be empty

The Python sample on the official overview page reads:

```
from agent_framework import Agent
from agent_framework.foundry import FoundryChatClient
```

That is the **nested** path agent_framework.foundry, while the package on PyPI is agent-framework-foundry. Both import fine, but they are **not the same module object**:

```
agent_framework.openai is agent_framework_openai                                    -> False
agent_framework_openai.OpenAIChatClient is agent_framework.openai.OpenAIChatClient  -> True
```

Different module objects, same class objects. So isinstance checks are not fooled by the path you chose (good), but sys.modules ends up holding two keys for one library (visible when you profile import time or chase oddities in hot reload).

agent-framework-tools is stranger. Its top-level __init__.py has exactly one entry in __all__:

```
__all__ = ["__version__"]
```

The actual API lives in the agent_framework_tools/shell/ subpackage (15 .py files, 2,830 lines, exporting LocalShellTool, DockerShellTool, ShellPolicy, and more). And the nested path agent_framework.tools does expose LocalShellTool directly. **The flat package name is the empty shell; the nested path is the full one**, which is the opposite of what the naming suggests.

One more pair worth separating: agent_framework_anthropic and agent_framework_claude share version 1.0.0b261106 and share almost nothing else. The first is a Messages API client with Bedrock, Vertex, and Foundry variants; the second wraps claude_agent_sdk and exports ClaudeAgent. One word apart, and installing the wrong one buys you nothing.

## Troubleshooting: three real errors

### Error 1: `Could not find a version that satisfies the requirement agent-framework-gemini>=1.0.0`

Verbatim, pip 26.1.2, exit code 1:

```
ERROR: Could not find a version that satisfies the requirement agent-framework-gemini>=1.0.0 (from versions: 1.0.0a260421, 1.0.0a260423, ..., 1.0.0b261106)
ERROR: No matching distribution found for agent-framework-gemini>=1.0.0
```

Cause: the package only has alpha and beta releases, and >=1.0.0 does not match a pre-release under PEP 440. Fix: write >=1.0.0b1, or pass --pre.

### Error 2: `ImportError: cannot import name 'LocalShellTool' from 'agent_framework_tools'`

```
File "D:\openclaw-blog\tmp\_ti.py", line 3, in
    from agent_framework_tools import LocalShellTool
ImportError: cannot import name 'LocalShellTool' from 'agent_framework_tools' (D:\openclaw-blog\tmp\w46-af\agent_framework_tools\__init__.py)
```

Cause: the top-level __init__.py exports __version__ and nothing else; the API is in the shell subpackage. Fix: from agent_framework_tools.shell import LocalShellTool, or use the nested path from agent_framework.tools import LocalShellTool.

### Error 3: `ModuleNotFoundError: No module named 'pywintypes'` on Windows with `--target`

import agent_framework_claude fails at import time. The chain runs all the way into MCP's Windows branch:

```
File "...\agent_framework_claude\__init__.py", line 5, in
    from ._agent import ClaudeAgent, ClaudeAgentOptions, ClaudeAgentSettings, RawClaudeAgent
File "...\agent_framework_claude\_agent.py", line 37, in
    from claude_agent_sdk import (...)
File "...\claude_agent_sdk\__init__.py", line 29, in
    from mcp.types import CallToolResult, Tool
...
File "...\mcp\os\win32\utilities.py", line 22, in
    import pywintypes
ModuleNotFoundError: No module named 'pywintypes'
```

Cause: pywintypes is not a plain module. pywin32 relies on a pywin32.pth file written at install time to put win32/lib on sys.path. In my isolated directory all three pieces exist (the .pth, win32/lib/pywintypes.py, and pywin32_system32/), but pip install --target **does not process .pth files**, so the path never gets added and the import fails.

Fix: use a venv instead of --target, or add win32/lib to PYTHONPATH yourself. **I only reproduced this in a --target install and did not reproduce it in a normal venv**, so the honest claim is "this bites --target installs", not "the Claude adapter is broken on Windows".

## A checklist you can copy

```
# 1. Check the interpreter before installing (meta says >=3.11, one package wants 3.13)
python -V

# 2. After installing, print what actually landed instead of trusting a list
python -m pip list --format=freeze | grep -i "^agent-framework" | sort

# 3. Confirm pre-release status package by package (21 of them are)
python -c "from packaging.version import Version as V; print(V('1.0.0b261106').is_prerelease)"

# 4. Never write >=1.0.0 for these; write >=1.0.0b1
grep -n "agent-framework" requirements.txt

# 5. Smoke-test imports, because at least claude dies at import time under --target on Windows
python -c "import agent_framework_openai, agent_framework_gemini, agent_framework_ollama"
```

## Where this stops

- Every version and dependency fact is the 2026-11-10 snapshot, and that snapshot changed once inside two days (8+23 to 10+21). Copying the list will age badly; copying the check commands will not.
- The pywintypes failure was reproduced only under --target; a normal venv was not tested and the article says so.
- This machine has no LLM credentials. Every provider was smoke-tested for import only, so there is no latency, throughput, or quality claim anywhere in this piece.
- Division of labour with the earlier article: that one answers "how do executors and edges wire up, and where do docs disagree with the implementation" ([Agent Framework workflows: six silent traps](https://yaohehe.github.io/2026-11-08-agent-framework-workflows-6-silent-traps-4-errors-en.html)). This one answers "which of the 31 packages do I install, and why does the import fail afterwards". For the other half of dependency risk, an earlier audit piece covers what is already installed ([pip-audit: 37 alerts, 19 advisories](https://yaohehe.github.io/2026-11-09-pip-audit-2101-37-alerts-19-real-advisories-en.html)); this one is about choosing versions in the first place.
