---
title: "Programmer CI/CD Speed-Up: GitHub Actions Cache"
lang: en
slug: 2026-09-05-programmer-cicd-speed-up-github-actions-cache-stra-en
published: 2026-09-05
html_url: https://yaohehe.github.io/2026-09-05-programmer-cicd-speed-up-github-actions-cache-stra-en.html
kind: technical
tags: [CI/CD, GitHub Actions, Cache Optimization, DevOps, Automated Build]
has_affiliate_links: false
---

Have you ever added up how much time you spend waiting for CI/CD builds every day? I recently helped a team optimize their GitHub Actions workflow—it averaged 8 minutes 12 seconds, with over 6 minutes spent re-downloading dependencies. After fixing the cache strategy, the same pipeline dropped to 1 minute 30 seconds. This article is the complete breakdown of that optimization.

## First, figure out: why is your CI/CD so slow

Open any GitHub Actions workflow log, find the npm install or pip install step, and check how many MB it downloaded. The worst case I've seen was a Node.js project with 800MB of node_modules—CI re-downloaded everything from npm registry every single run, even when package.json hadn't changed at all.

The problem isn't slow networks—it's that you never told GitHub Actions "I'll need these files again, don't re-download them."

Caching is fundamentally trading disk space for time. GitHub Actions provides actions/cache, an official action that packs a specified directory and stores it on GitHub's CDN. On the next run, it checks for a cache hit—if found, it just decompresses and skips the download.

## npm cache: stuff node_modules into GitHub CDN

Here's a typical Node.js project without caching:

- name: Install dependencies

```
  run: npm ci
```

With caching added:

- name: Cache node_modules

- name: Install dependencies

```
  uses: actions/cache@v4
  with:
    path: node_modules
    key: npm-${{ runner.os }}-${{ hashFiles('package-lock.json') }}
    restore-keys: |
      npm-${{ runner.os }}-

  run: npm ci
```

The magic is in the key line. hashFiles('package-lock.json') computes a SHA256 of the lock file—as long as it hasn't changed, the cache hits and npm ci becomes an almost instantaneous no-op.

Real data: a React project with 1,200 dependencies, npm ci dropped from 2m15s to 8 seconds. Downloading 1,200 packages became 1 cache decompression.

But there's a trap—if your key is too broad, like just npm-${{ runner.os }}, all branches share the same cache. Branch A upgrades to React 19, branch B still uses React 18, and caches overwrite each other, causing mysterious build failures. That's why key must include the lock file hash.

## pip cache: speed boost for Python projects

Python dependency management is messier than Node.js—some use pip + requirements.txt, some use poetry, some use pdm. But the caching logic is the same: cache the downloaded wheel packages.

pip's cache directory defaults to ~/.cache/pip, Poetry uses ~/.cache/pypoetry.

- name: Cache pip packages

- name: Install dependencies

```
  uses: actions/cache@v4
  with:
    path: |
      ~/.cache/pip
      ~/.cache/pypoetry
    key: pip-${{ runner.os }}-${{ hashFiles('requirements*.txt', 'poetry.lock') }}
    restore-keys: |
      pip-${{ runner.os }}-

  run: |
    pip install --upgrade pip
    pip install -r requirements.txt
```

A Django project with 80 dependencies: pip install dropped from 45s to 6s. Doesn't sound like much, but if your CI runs 50 times a day, that's 32 minutes of pure waiting per month.

## Docker layer caching: the biggest speed win

Docker builds eat the most time and offer the biggest caching payoff. Default docker build rebuilds all layers from scratch every time, even if you only changed one line of Python code.

GitHub Actions supports two Docker caching approaches:

**Approach 1: GitHub Actions Cache (recommended)**

- name: Set up Docker Buildx

- name: Build and push

```
  uses: docker/setup-buildx-action@v3

  uses: docker/build-push-action@v5
  with:
    context: .
    push: false
    cache-from: type=gha
    cache-to: type=gha,mode=max
```

mode=max is the key—it caches all intermediate layers, not just the final image. A typical Node.js Docker build dropped from 4m20s to 35 seconds.

**Approach 2: Registry Cache**

If your image goes to Docker Hub or GHCR, you can use the registry as a cache source:

```
cache-from: type=registry,ref=ghcr.io/yourorg/yourapp:buildcache
cache-to: type=registry,ref=ghcr.io/yourorg/yourapp:buildcache,mode=max
```

This approach shares cache across workflows—if you have 3 workflows building the same image, they can all use the same layer cache.

## The combo: three caches stacked in one workflow

Putting all three caching strategies together, a complete CI workflow looks like this:

```
name: CI
on: [push, pull_request]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      # 1. Node.js cache
      - name: Cache node_modules
        uses: actions/cache@v4
        with:
          path: node_modules
          key: npm-${{ runner.os }}-${{ hashFiles('package-lock.json') }}
          restore-keys: npm-${{ runner.os }}-

      - run: npm ci

      # 2. Docker layer cache
      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Build image
        uses: docker/build-push-action@v5
        with:
          context: .
          push: false
          cache-from: type=gha
          cache-to: type=gha,mode=max

      # 3. Test result cache (optional)
      - name: Cache test results
        uses: actions/cache@v4
        with:
          path: .jest-cache
          key: jest-${{ runner.os }}-${{ hashFiles('package-lock.json') }}

      - run: npm test -- --cacheDirectory=.jest-cache
```

Real result: a medium-sized React + Docker project's full CI pipeline went from 8m12s to 1m30s. Saved 6 minutes 42 seconds, every single push.

## 5 common reasons your cache stops working

Caching isn't magic. These scenarios cause cache misses and sudden build time spikes:

1. **Lock file changed**: Any npm install or pip install updates the lock file, invalidating the key. Fix: only update dependencies when necessary, don't run npm update frequently.

2. **Cache expired**: GitHub Actions caches default to 7-day expiry after last access. If your project has no pushes for a week, cache disappears. Fix: run CI on a cron schedule too, keeping cache warm.

3. **Cross-OS cache doesn't transfer**: runner.os separates Linux/macOS/Windows—three independent caches. If your CI matrix runs three OSes, each needs its own cache.

4. **Cache size limit**: GitHub enforces a 10GB per-repo cache limit. Oldest caches get auto-deleted when exceeded. Fix: use save-always: false on actions/cache to avoid saving on failed builds.

5. **Dockerfile COPY order**: Docker layer caching matches by layer. If you put COPY . . before RUN npm ci, any file change invalidates the npm install layer. Fix: put COPY package*.json ./ first, install dependencies, then copy code.

## A trick you might not know: cache warming

If your project has main and feature/* branches, the feature branch has empty cache on first CI run—it only built on main. But restore-keys prefix matching saves you:

```
restore-keys: |
  npm-${{ runner.os }}-${{ hashFiles('package-lock.json') }}
  npm-${{ runner.os }}-
```

The second line npm-${{ runner.os }}- matches main's cache (since main's key is npm-Linux-abc123, prefix-matched by npm-Linux-). It's not an exact match (lock files might differ), but 95% of packages in node_modules are identical—npm ci only needs to install the delta.

This "fuzzy match" strategy dropped feature branch first CI from 4 minutes to 50 seconds in my tests.

## Summary: the cache optimization formula

```
Total time saved = (time saved per build) × (daily build count) × (active developers)
```

A 5-person team pushing 10 times daily, saving 6 minutes each time, recovers 15 hours of pure waiting time per month. This isn't advanced tech—it's just storing a cache in the right directory.

What you should cache isn't code—it's dependencies. Get node_modules, ~/.cache/pip, and Docker layers under control, and your CI speed takes off.
