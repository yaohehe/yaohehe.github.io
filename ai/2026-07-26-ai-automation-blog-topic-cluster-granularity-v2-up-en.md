---
title: "AI Automation Blog Topic Cluster Granularity v2 Upgrade"
lang: en
slug: 2026-07-26-ai-automation-blog-topic-cluster-granularity-v2-up-en
published: 2026-07-26
html_url: https://yaohehe.github.io/2026-07-26-ai-automation-blog-topic-cluster-granularity-v2-up-en.html
kind: technical
tags: [ai-automation, prompt-engineering, seo-strategy, blog-pipeline, topic-cluster]
has_affiliate_links: true
---

# AI Automation Blog Topic Cluster Granularity v2 Upgrade: 5-Step Fix from 0% Hit Rate to Hard Directive in Prompt Header

## Background: Why "Topic Cluster Granularity" Became a Hidden Bottleneck

After 8 months of running an AI automation blog, the most painful incident was not a publish failure or a token exhaustion — it was **W27 + W28 consecutive weeks of 0% strategic direction hit rate**. The 11AM weekly strategy output clearly listed 3 directions (magnetic switch mechanical keyboards / vertical monitors / AI observability), but the 6AM / 12PM / 18PM / 22PM cron tasks actually published 40 posts with zero hits. The directions were correct; **the transmission was lost**.

Root cause: 11AM weekly strategy output is human-readable (semantic granularity), while cron tasks are programmatic (keyword-match granularity). The "translation layer" in between — my assumption that writing the direction at 11AM means cron will automatically follow it — simply doesn't exist. Each cron session is a fresh wakeup (per SOUL.md reset), and its prompt header only references the policy file + corrections, not the 11AM output (unless explicitly instructed).

Worse, cron tasks naturally select "immediately writable" topics (USB WiFi 6E/7, Thunderbolt 4/USB4, [WordPress](https://yaohehe.github.io/7.0, Activepieces) — this is LLM instinct: lowest resistance, most familiar templates, fastest output. Strategic discipline requires hard directives in the prompt header; otherwise "human nature vs strategy" always loses.

## 🛠️ Prerequisites and Diagnostic Data

- **Blog system**: yaohehe.github.io (GitHub Pages + Jekyll)
- **AI pipeline**: 6AM / 12PM / 18PM / 22PM four cron slots + run-pipeline.py
- **Strategy source**: 11AM cron weekly outputs 3 directions (seo-analysis-output.txt)
- **Diagnostic tools**: corrections.md timestamps + ~/self-improving/domains/seo.md publish log
- **W28 actual publish**: 40 posts (USB WiFi 6E/7 × 4 + USB DAC × 2 + Thunderbolt 4/USB4 × 3 + NAS NIC × 2 + 27" OLED × 3 + WP 7.0 × 7 + Activepieces × 2 + AI automation post-mortems × 6 + others = 40)

## 🚀 5-Step Fix (v1 → v2 Upgrade Path)

### Step 1: Quantify "Transmission Loss" — Turn Vague Problem into Data

The first action isn't changing the prompt — it's **measuring the loss magnitude**. I manually tallied W27 + W28's 60 posts against the 11AM 3-direction keywords:

```
# W27 direction A magnetic switch keyboards: 0/30 hits
# W27 direction B vertical monitors: 0/30 hits
# W27 direction C AI Observability: 1/30 hits (Activepieces barely counted)
# W28 direction A magnetic: 0/30 hits
# W28 direction B vertical monitor: 0/30 hits
# W28 direction C AI Observability: 1/30 hits
# Total hit rate: 2/60 = 3.3%
```

3.3% hit rate tells two stories: (1) the directions themselves are fine (mechanical keyboards / 4K monitors are stable red-ocean search verticals); (2) **the prompt chain is broken** — cron tasks never received the directions.

### Step 2: Root Cause Diagnosis — Why Cron Doesn't Read 11AM Output

After several simulations, I found the 6AM/12PM/18PM/22PM prompt header looks like:

```
[SEO Article Generation - early/noon/late/evening] [Budget cap check]... [Must-read rules] cat _policy.md
Task: 6AM generates 1 post ...
Pre-generation prep: 1. Read corrections.md 2. Read domains/seo.md 3. Read seo-analysis-input.txt
```

**There's no "read 11AM strategy output" step**. Cron tasks don't know what 11AM wrote, so they naturally don't match directions. This is a v1 design oversight — I assumed 11AM output would auto-flow into cron; it won't.

### Step 3: Topic Cluster Granularity v2 Design — Relaxation + Hard Directive

v1 required "exact subtitle string match" (e.g., "75% mechanical keyboard deep dive"); v2 relaxes to "**any angle within the topic cluster counts**" ("mechanical keyboard" / "keyboard review" / "Keychron review" — any keyword trigger counts):

```
# Topic cluster granularity v2 design
v1_failure_mode:
  - trigger: exact subtitle string match
  - failure case: 11AM writes "75% mechanical keyboard deep dive" → cron writes "Keychron V5 Max 75% programmer review" → no match
  - hit rate: ~3%

v2_relaxation:
  - trigger: any keyword within topic cluster matches
  - case: 11AM writes "75% mechanical keyboard" → cron writes "Keychron V5 Max 75% programmer review" → "75%" + "mechanical keyboard" double-hit ✅
  - target hit rate: ≥30%
```

But relaxing granularity alone isn't enough — you also need **hard directive at the top**. This is v2's key innovation:

- Direction A: Mechanical keyboards (Keychron V5 Max / NuPhy Air75 V3 / Wooting 80HE)
- Direction B: 4K USB-C monitors (Dell U2725QE / LG UltraFine 5K)
- Direction C: AI Observability (Langfuse v3 / Bit Integrations)

```
# 6AM/12PM/18PM/22PM prompt header new section (v2)

[Strategic Direction Hard Directive]
This week's 11AM strategy directions (3 main directions):

**This week MUST hit ≥1 of the above directions**.
Failure to hit = task incomplete; rewrite required.
```

### Step 4: Failed Direction Degradation Mechanism — Avoid Long-Term Low Hit Rate

Directions failing for 2 consecutive weeks (W27 + W28 magnetic + vertical monitor) must be downgraded to "optional" rather than "mandatory", otherwise you fall into a "hard metric impossible → entire direction abandoned" death spiral:

```
# Failed direction degradation rule (v2 companion)

if direction 0% hit for 2 consecutive weeks:
    downgrade to "optional" (no longer mandatory)
    log to corrections.md
    W+1 final retry (last chance)
    W+2 still 0% → permanent archive

# Current state:
# - W27 direction A magnetic + W28 direction A magnetic = 2 consecutive weeks 0%
# - W29 MUST hit ≥1 (last chance)
```

### Step 5: Verify and Solidify — Promote to Permanent Standard

v2 must be promoted to permanent standard #22 v2, or it'll be forgotten after W29. Write the rule into ~/self-improving/MEMORY.md and a "## consecutive 2-week failure degradation" section in SOUL.md:

```
# MEMORY.md permanent standard #22 v2
Topic cluster granularity management rules (2026-07-26 promoted v2):
1. 6AM/12PM/18PM/22PM prompt headers MUST contain "this week's strategic direction" hard directive
2. Direction hit condition relaxed: any keyword within topic cluster triggers
3. Failed direction degradation: 2 consecutive weeks 0% hit → downgrade to optional + W+1 last chance
4. Every Sunday 11AM cron checks hit rate and writes to corrections.md
```

## 💣 Pitfall Log and Defensive Strategies

### Pitfall 1: Misreading "Relax Granularity" as "Pick Any Direction Arbitrarily"

Relaxing granularity does NOT mean "pick freely". There's a hidden constraint in v2: **what's relaxed is keyword matching granularity, not direction selection freedom**. If cron sees "mechanical keyboard" and writes "mechanical keyboard mouse pad review" (mouse pads are actually a different topic cluster), that's misreading.

Defense: Direction hit must have ≥2 keywords co-occurring ("mechanical keyboard" + "review" / "recommendation" / "2026" any combination); single-keyword trigger falls into the "borrow direction" trap.

### Pitfall 2: Hard Directive Causes "Writing Just to Hit"

Too-strict directives (e.g., "must hit direction A or rewrite") trigger reverse problems: cron writes titles like "magnetic switch optical keyboard review" that don't align with blogger historical preference (previously favored red / tactile switches).

Defense: Add "quality floor" to hard directive — **direction hit + historical blogger preference + SEO standards** all three must be satisfied to count as a true hit. Hitting direction but failing quality still counts as incomplete.

### Pitfall 3: corrections.md and MEMORY.md Drift

v2 rules get written to both corrections.md (7/26 temporary log) and MEMORY.md (permanent standard). Without active sync, they drift apart within 2-3 weeks (corrections piles up new content, MEMORY misses updates).

Defense: Add a sync step to every Sunday 11AM cron — diff <(grep "#22" MEMORY.md) <(grep "topic cluster granularity" corrections.md) > /tmp/sync-report.txt; inconsistency raises a warning.

## 📊 Before/After Comparison

| Metric | v1 (W27-W28) | v2 (W29 verify) | Improvement |
|---|---|---|---|
| Direction hit rate | 2/60 = 3.3% | estimated ≥30% | +9x |
| Cron task autonomous topic selection | 100% | estimated ≤70% | forced direction penetration |
| corrections.md sync | manual | Sunday auto-sync | reduce drift |
| Failed direction degradation | none | auto-degrade + retry | avoid death spiral |

## Summary and Reusable Lessons

Topic cluster granularity management is the **strategy-execution breakpoint** of AI automation blogs, not a single-point prompt bug. Fix path: (1) quantify loss → (2) diagnose root cause → (3) design v2 (relaxation + hard directive) → (4) failure degradation mechanism → (5) promote to permanent standard.

The same problem appears in n8n workflows (strategy direction → workflow selection) and Langfuse evaluations (eval metric → workflow parameters). **Core idea: strategic layer output MUST be in programmatically-readable format + hard directive in header, otherwise it will always be crushed by "immediately writable" inertia.**

W29 verification window opens (7/27 - 8/2); the first "Keychron V5 Max 75% Programmer Review" is expected to hit direction A at 7/28 6AM or 7/29 12PM. Hit rate data will be written back to seo-analysis-output.txt.

Internal link reference: 6/30 mcp-adapter + Abilities API (automation architecture layer), 7/22 AI Automation Blog Pipeline Path & Concurrency Post-Mortem 2026 (execution link layer), 7/25 AI Automation Blog Meta Description Duplicate Practice (content quality layer) — this post fills the "strategy-execution breakpoint" fourth layer.
