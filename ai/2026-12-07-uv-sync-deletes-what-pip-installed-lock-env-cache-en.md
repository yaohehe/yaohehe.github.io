---
title: "uv sync Deletes What pip Installed: Lock, Env, Cache"
lang: en
slug: 2026-12-07-uv-sync-deletes-what-pip-installed-lock-env-cache-en
published: 2026-12-07
html_url: https://yaohehe.github.io/2026-12-07-uv-sync-deletes-what-pip-installed-lock-env-cache-en.html
kind: technical
tags: [uv, pip, dependency management]
has_affiliate_links: false
---

I tested this the plain way. In a project whose lock held three packages, I ran uv pip install requests==2.31.0, which added four more. Then I ran uv sync and watched four lines of Uninstalled scroll past. I repeated the same sequence with pip: install six, then install from a requirements file that lists only idna. six stayed exactly where it was.

Both tools claim to install what a file says. They disagree because they answer a different question. pip asks "is everything listed present?" uv asks "does the environment equal the lock?" Everything else in this article follows from that difference.

There are four layers, not one. pyproject.toml holds allowed ranges. uv.lock holds what resolves on every platform. .venv is that resolution projected onto the current machine. The cache holds the actual bytes. Read them as one blob and you get two familiar complaints: "I installed it, where did it go" and "I changed it, why did nothing happen". Numbers below are from my own runs on uv 0.12.10, CPython 3.12.14, Windows 11 build 10.0.26300. Documentation quotes are marked as such, and version numbers are current as of publication.

**TL;DR**: pip treats requirements.txt as a list to install and stops when the list is satisfied. uv treats uv.lock as the resolution for every platform and treats the environment as a projection of it. So uv sync is exact by default and removes distributions that are not in the lock, --frozen never checks pyproject at all, and a lockfile does not go stale when new releases appear. The cheapest check is the sha1 of uv.lock, not the text uv sync prints.

*流程示意 · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Four layers, four questions

| Layer | Artifact | Question it answers | What changes it |
|---|---|---|---|
| Requirement | pyproject.toml | which versions are allowed | a human edits it |
| Resolution | uv.lock | what resolves under all markers | uv lock |
| Projection | .venv | which distributions exist here now | uv sync |
| Bytes | cache directory | where the wheels come from | download or cache hit |

Every row has its own trigger. Treat layer four as layer three and you will delete .venv expecting a re-download. Treat layer two as layer one and you will edit pyproject expecting the environment to follow. The six measurements below are all specific shapes of those two mistakes.

## One: uv.lock records every platform, not one environment

I wrote a single line, numpy==2.1.0, into pyproject. After uv lock the file was 12,328 bytes across 59 lines. The numpy block alone carries **37 wheels plus 1 sdist**, each with a sha256: 15 for macOS, 8 manylinux, 8 musllinux, 3 win_amd64, 3 win32, spanning cp311 through cp313. Those binaries add up to roughly 467 MB. The lockfile describes all of them in 12 KB.

The docs are explicit about the design: uv.lock is a *universal* or *cross-platform* lockfile that captures the packages that would be installed across all possible Python markers, such as operating system, architecture, and Python version. A requirements file is a different species. It records name==version and lets pip pick a wheel on the target machine at install time. So one dependency expanding into dozens of wheel records is not verbosity. It is uv doing the "reproduce this elsewhere" work up front.

The cost is real: lockfile size scales with how platform-specific your dependencies are. Pure Python packages contribute one line. Packages with C extensions contribute thirty or forty. If you want to know whether a lockfile is unusually large, compare wheel entries against package count rather than against bytes.

## Two: sync is exact, pip is additive

Two runs, same starting point.

On the uv side, the lock held colorama, idna and six. I installed requests==2.31.0 with uv pip install, which pulled in certifi, charset-normalizer, requests and urllib3. Then uv sync printed Uninstalled 4 packages in 44ms and the environment went back to three.

If you care about the packaging layer rather than the environment layer, that is a separate story I covered in [the post about a successful pip install running old code](https://yaohehe.github.io/2026-11-19-pip-install-works-runs-old-code-6-silent-failures-en.html).

On the pip side, I made a fresh venv, installed six==1.16.0, then installed from a requirements file containing only idna==3.4. pip list showed three entries: idna, pip, six. The extra package survived.

The docs describe uv's behaviour in one sentence: uv sync performs "exact" syncing by default, which means it will remove any packages that are not selected for installation, and --inexact keeps them. The asymmetry is worth remembering: uv run is inexact by default, so it adds without removing. The same project can end in two different states depending on whether you typed uv sync or uv run.

The practical consequence is that a debug package installed by hand, or a local patch dropped into the environment, disappears on the next uv sync. That is not a defect. It is what "the environment equals the lock" means when taken literally.

## Three: exact syncing has two exceptions

The phrase "the environment equals the lock" needs two qualifiers, both measured.

The first is pip itself. In a hand-made venv carrying pip 26.1.2, I installed setuptools 84.2.1, wheel 0.48.0 and packaging 26.4, then ran uv sync. It printed Uninstalled 3 packages: setuptools, wheel and packaging went, pip stayed. pip is not in the lock, and uv leaves it alone. The accurate statement is that uv converges the environment to the lock, with pip as the single seed exception.

The second exception is loose files. I dropped a junk_module.py into site-packages and ran uv sync again. It printed Checked 6 packages and the file was still there. Exact syncing governs distributions, the things with dist-info directories, not arbitrary files sitting in the folder.

Both exceptions point at the same mechanism: uv reconciles against its own install records rather than scanning directories. That is also why it finishes in milliseconds. It compares dozens of records, not thousands of files.

## Four: --locked and --frozen differ by one check

Add idna==3.4 to pyproject, then run three modes.

Plain uv sync updates the lock, installs idna, exits 0.

uv sync --locked exits 1 and prints:

```
error: The lockfile at `uv.lock` needs to be updated, but `--locked` was provided.
```

The message ends with a hint to run uv lock. uv lock --check is the same assertion spelled differently: the text swaps in --check and the exit code is also 1.

uv sync --frozen exits 0, prints only Checked 2 packages in 0.39ms, does not install idna, and leaves the lock byte-identical. This is the silent case: you believe a check ran, but pyproject was never read.

A short way to hold the three apart. Default means "pyproject wins, update the lock on the way". --locked means "the lock wins, but prove it is current first". --frozen means "the lock wins, do not ask". The dangerous habit in CI is using --frozen where you meant --locked: someone adds a dependency and forgets to commit the lock, the build stays green, and the failure lands at import time.

## Five: a lock does not expire, constraints move it

This one is counter-intuitive. The project had six locked at 1.16.0 while PyPI already served 1.17.0. I relaxed the constraint from six==1.16.0 to six>=1.16.0 and ran uv lock. The lock stayed at 1.16.0. uv sync kept 1.16.0 in the environment. Only when the constraint excluded the locked version, as six==1.17.0 does, did the lock move. To upgrade on purpose you run uv lock --upgrade-package six, which prints Updated six v1.16.0 -> v1.17.0.

The documentation makes this a stated design: uv will not consider lockfiles outdated when new versions of packages are released, and upgrades are explicit. The benefit is that today's result equals tomorrow's result. The cost is that the lockfile will never chase a security fix for you. A project untouched for six months can sit on versions several patches behind, and nothing in this workflow will say so. Auditing is a separate tool doing a separate job, which is what [the pip-audit run](https://yaohehe.github.io/2026-11-09-pip-audit-2101-37-alerts-19-real-advisories-en.html) that condensed 37 alerts into 19 advisories was for.

## Six: platform filtering happens at install, not at lock

Write colorama; sys_platform == 'linux' and lock on Windows. colorama still appears in the lockfile with full records, three occurrences including sdist and wheel. Then run uv sync: only six gets installed. colorama does not come in.

That is the clearest illustration of the lock-versus-projection split. The lock holds the resolution under every marker. Installation filters by the markers of the current machine. Which is why the lockfile can be committed and reused across operating systems, and why a lock produced on Linux works on Windows, provided the markers it carries are complete. The inverse also holds: reading .venv to infer what is in the lock will hide every other platform's branch.

## Seven: whether the project installs depends on build-system

Same directory, two different objects.

With hatchling declared, uv sync prints + lab3==0.1.0 (from file:///D:/openclaw-blog/tmp/uv-lab/p3) and site-packages gains _editable_impl_lab3.pth. The project goes in as an editable install, so source edits take effect immediately.

Delete the [build-system] table and the project's source in the lock becomes { virtual = "." }. Now uv sync prints Uninstalled 1 package and removes the project from its own environment. uv run python -c "import lab3" then raises ModuleNotFoundError: No module named 'lab3'. The docs cover it in one line: if the project does not define a build system, it will not be installed.

This bites hardest when a script folder is being turned into a package. You add a src/ layout, add dependencies, uv sync succeeds, and the project itself never went in, so every import fails. Seeing virtual as the source is the signal to add a build system.

## Eight: the dev group is installed by default

uv add --dev pytest==8.3.4 writes a [dependency-groups] dev section into pyproject and a [package.dev-dependencies] section into the lock. Two places, recorded separately. A plain uv sync then installs the group: five packages in my run, pytest, pluggy, iniconfig, packaging and colorama. uv sync --no-dev prints Uninstalled 5 packages and all five leave together.

The docs call the dev group special-cased and synced by default. Which means a production image built with a bare uv sync ships the test framework. Conversely, a CI job that only needs tests is leaner with --only-dev, since that installs the group without the project or its runtime dependencies.

What happens after test dependencies are in the environment, the setup and teardown order of fixtures and how parametrisation expands, is a different layer. I wrote about [the six boundaries of pytest fixtures](https://yaohehe.github.io/2026-12-06-pytest-fixture-six-boundaries-six-silent-green-lig-en.html) separately and will not repeat it here.

## The cache layer: where offline stops working

uv cache dir returns C:\Users\xuany\AppData\Local\uv\cache. Delete .venv, run uv sync --offline, and three packages are back in 56 milliseconds with no network at all, because the wheel bytes are still cached.

Now point UV_CACHE_DIR at an empty directory, delete .venv, and run the same command. Exit code 1, Failed to download plus the package name, then Network connectivity is disabled, but the requested data wasn't found in the cache for: followed by the full wheel URL. One detail matters: .venv has already been created at that point, and it is empty. The failure happens while preparing distributions, not while creating the environment.

There is also a path-dependent warning. With the cache on C: and the project on D:, every sync prints warning: Failed to hardlink files; falling back to full copy. Hardlinks cannot cross volumes, so uv falls back to copying. Setting UV_LINK_MODE=copy silences the warning, and moving UV_CACHE_DIR onto the same volume removes the cause.

## The bridge to pip: what export actually produces

Teams always contain an environment that only speaks pip. uv export --format requirements-txt emits colorama==0.4.6 ; sys_platform == 'win32' on the first line, then two hash lines per package, one for the sdist and one for the wheel.

I handed that file to pip: pip install --require-hashes -r req.txt produced exactly three packages. Then I edited six==1.16.0 down to 1.15.0 and left the hashes untouched. pip refused with ERROR: THESE PACKAGES DO NOT MATCH THE HASHES FROM THE REQUIREMENTS FILE. and exited 1. So an exported file carries the lock's strength across the tool boundary, but only when pip is given --require-hashes. Without the flag it is an ordinary pinned list and verification drops to zero.

The lockfile itself is a uv-specific TOML format, and the docs say plainly that other tools cannot read it. Export is the supported crossing.

## Troubleshooting: six error messages and what to do

**Error one: stale lock with --locked**

error: The lockfile at uv.lock needs to be updated, but --locked was provided. Exit code 1. Run uv lock, commit the result, or drop the flag for that invocation. In CI keep --locked: the error is the feature.

**Error two: offline install fails**

Failed to download plus a package name, then Network connectivity is disabled, but the requested data wasn't found in the cache for: and a URL. Run uv sync once with network access to populate the cache, or remove --offline. Remember that .venv already exists and is empty, so do not read the directory's presence as success.

**Error three: hardlink across volumes**

warning: Failed to hardlink files; falling back to full copy. Set UV_LINK_MODE=copy to silence it, or move UV_CACHE_DIR to the project's volume. Nothing is broken; only time and disk usage change.

**Error four: no interpreter found**

error: No interpreter found for Python plus a version range, then in managed installations, search path, or registry. This one exits 2, unlike the earlier errors that exit 1. A script testing for non-zero is fine; one testing for a specific code is not. Fix requires-python or run uv python install.

**Error five: no solution**

No solution found when resolving dependencies: followed by ╰─▶ Because your project depends on and the two clashing requirements. Read the named pair. It is usually the same package pinned twice at different versions, or two packages whose ranges do not intersect.

**Error six: the project will not import**

ModuleNotFoundError: No module named plus your project name. Check whether the lock lists the project's source as { virtual = "." }. If it does, add [build-system] and sync again.

## Three setups, three configurations

Local development: plain uv sync, exact, environment equal to lock. Temporary packages you install by hand disappear, which is intended. Do not switch it off.

CI verification: uv lock --check or uv sync --locked, so a stale lock turns red. Using --frozen here hides the entire class of problem.

Deployment and handoff: in an image, uv sync --frozen trusts only the lock and is fastest. For an external pip environment, use uv export with --require-hashes so the verification travels with the file.

One last detail that is easy to miss: a rewritten lockfile always uses LF. I converted an entire lock to CRLF, 47 lines, then changed a dependency to force a rewrite. Afterwards all 47 lines were bare LF and no CRLF remained. On a repository with autocrlf enabled the checkout is CRLF while uv writes LF, so git reports the whole file as modified. Pinning uv.lock to LF in .gitattributes settles it, an approach I worked through in [the post on the three byte layers of line endings](https://yaohehe.github.io/2026-11-26-git-stores-your-file-three-times-where-crlf-change-en.html).
