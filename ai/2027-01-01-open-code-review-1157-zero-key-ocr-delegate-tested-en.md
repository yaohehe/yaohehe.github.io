---
title: "Open Code Review 1.15.7: Zero-Key ocr delegate Tested"
lang: en
slug: 2027-01-01-open-code-review-1157-zero-key-ocr-delegate-tested-en
published: 2027-01-01
html_url: https://yaohehe.github.io/2027-01-01-open-code-review-1157-zero-key-ocr-delegate-tested-en.html
kind: technical
tags: [AI coding, code review, deterministic pipelines]
has_affiliate_links: false
---

*Verifying the zero-key deterministic layer · diagram drawn from this article*

Alibaba's open-source Open Code Review (alibaba/open-code-review, 62,439 stars as of writing) describes itself as a hybrid of deterministic engineering and an AI agent. Its README names three pain points with general-purpose agents reviewing pull requests: incomplete file coverage, position drift in reported comments, and quality that swings with prompt wording. The proposed fix is not a longer prompt. It moves file selection, file grouping, rule matching, and comment positioning into an engineering layer that does not depend on a model.

That raises a concrete question: with no separate model API key, what is actually left to use? The official answer is delegation mode, where ocr delegate preview and ocr delegate rule are explicitly labeled "no LLM required". I downloaded the official v1.15.7 Windows binary released on 2026-12-31, verified it against the official sha256sum.txt, ran both subcommands on a synthetic 14-file Git repository, and cross-checked every behavior against the in-repo official documentation and Go source code. This article contains no affiliate links. Every number is either from local execution or from a primary official file, and each is labeled as one or the other.

*Technologies referenced · icons from Simple Icons (CC0)*

## Evidence Setup and Scope

The local environment was Windows 11 (build 26300), Git 2.55.0.windows.3 (meeting the documented Git 2.41+ prerequisite), and the official opencodereview-windows-amd64.exe release binary. ocr --version printed open-code-review v1.15.7 (17813688) windows/amd64 built at: 2026-12-31T14:10:38Z; GitHub Release v1.15.7 was published at 2026-12-31T14:25:58Z. The 64,500,736-byte download hashed to 2f0deadd244f4a488f94bda149310b38a52439bfcfb8fa7547a67538ee0155c4, matching the official sha256sum.txt.

I committed a baseline, then created 14 changed files on a feature branch: ordinary sources src/app.py, src/main.go, src/config.json; default-excluded src/util_test.py, src/app.min.js, src/gen.pb.go, api/vendor/pkg.go, vendor/pkg.go; credential path .env and template .env.example; binary data.bin; README.md and docs/note.txt; plus an empty src/empty.txt. No API key and no real model call was used at any point.

State the boundary first: this is black-box CLI testing cross-checked with official docs and source, not an evaluation of LLM review quality. Every "reviewable/excluded" verdict and every rule match below is output from the deterministic layer. I sent no code to any model, so I make no claim about defect-detection accuracy. The official AACR-Bench v2.1 metrics in the README (F1, precision, recall, average time, average tokens, judged by Claude Sonnet 5.5) belong to a separate evaluation path, not to the zero-key path tested here.

## First Hard Constraint: Three Modes Do Not See the Same Files

ocr delegate preview supports three target modes. With no range flags it runs in workspace mode, comparing the working tree against HEAD. With --from main it runs in range mode, comparing merge-base(from, to)..to. With -c plus a commit hash it runs in commit mode, comparing that commit against its first parent.

In the same repository, workspace mode returned total_files: 1, with new untracked src/untracked.py as its only reviewable file. Range mode with --from main returned total_files: 14 and merge_base: cbf9c72be81b13708515602ae4f1d4deeaaf99f0. Changing modes moved the input set from 1 file to 14, and range mode explicitly excludes staged, unstaged, and untracked edits. The official delegate docs state the same rule: range and commit flags are mutually exclusive, and you must pass the same range flags to both preview and rule or the two steps will target different inputs.

One schema detail trips up scripts: ocr review --preview --format json returns a files array with a will_review boolean per item, while ocr delegate preview --format json returns schema_version: "1" with reviewable_files and excluded_files, where each excluded entry carries exclude_reason. They are different schemas; parse them by their own field names.

## The 14-File Filter Bill: 3 Reviewable, 11 Excluded

In --from main range mode, only 3 of 14 changed files entered reviewable_files: src/app.py, src/config.json, and src/main.go, a 3/14 = 21.43% coverage rate. All 11 remaining files came back with an explicit exclusion reason:

| Exclude reason | Files observed | Count |
|---|---|---|
| secret_exclude | .env | 1 |
| unsupported_ext | .env.example, README.md, docs/note.txt, src/empty.txt | 4 |
| default_path | api/vendor/pkg.go, src/app.min.js, src/gen.pb.go, src/util_test.py | 4 |
| binary | data.bin | 1 |
| provider_directory | vendor/pkg.go | 1 |

Two results run against intuition. First, .env.example is listed in the official docs as an exception among credential paths (a template is not a secret), yet it was still excluded as unsupported_ext: not being a secret does not mean being allowed into review, because the extension gate comes first. Second, vendor/pkg.go and api/vendor/pkg.go both contain "vendor" but got provider_directory and default_path respectively. The official explanation is that the diff provider skips directories such as vendor at the repository root before include is evaluated, while api/vendor is merely a default-path exclusion.

## include Is Not an Allowlist: What It Rescues and What It Cannot

The official Review Rules doc is explicit that include is not an allowlist: it can admit files blocked by default extensions or default paths, but it cannot override an explicit exclude, credential paths, binary files, or directories already skipped by the diff provider. I added an include and exclude block to project-level .opencodereview/rule.json and reran the same range preview. Reviewable files rose from 3 to 6:

```
{
  "include": [
    "**/*.txt",
    "**/*.md",
    "**/.env",
    "**/util_test.py",
    "**/api/vendor/**",
    "**/vendor/**"
  ],
  "exclude": ["**/app.py"]
}
```

| File | Default result | With include / exclude | Why |
|---|---|---|---|
| README.md, docs/note.txt | unsupported_ext | reviewable | include bypasses the extension gate |
| src/util_test.py, api/vendor/pkg.go | default_path | reviewable | include overrides default-path exclusion |
| src/app.py | reviewable | user_exclude | explicit exclude wins |
| src/empty.txt | unsupported_ext | unchanged | extension admitted, no diff hunk found |
| .env | secret_exclude | still secret_exclude | credential paths cannot be overridden |
| vendor/pkg.go | provider_directory | still provider_directory | root provider runs before include |
| data.bin, src/app.min.js, src/gen.pb.go | binary / default_path | still excluded | not matched by include |

src/empty.txt changed its reason from unsupported_ext to unchanged, confirming the mechanism documented in Architecture: after filtering, selectFiles marks a Git diff without a hunk as unchanged, keeping it in the change list for context but skipping cost estimation and review. An empty added file is exactly that case.

## The Four-Layer Rule Priority Chain and Grouping Key

File selection is one pipeline; rule resolution is another. The official docs define four layers in descending priority: the --rule CLI flag, project .opencodereview/rule.json, global ~/.opencodereview/rule.json, and the embedded system_rules.json. A missing higher-layer file is silently skipped, not an error, and the first matching rules[].path within a layer wins.

To test the global layer without touching my real home directory, I launched the binary with an isolated USERPROFILE temp directory. The observed source field mapped exactly to the docs: custom for the CLI override, project for project config, global for global config, and system for built-in rules. A project rule using uppercase Go globbing still matched src/main.go with source project, confirming case-insensitive matching; when project and global both defined a JSON rule with different text, the project layer won.

The grouping logic is directly verifiable in the in-repo Go source internal/delegate/rulegroup.go: GroupRules keys groups by the triple of source, pattern, and text, so two files with identical rule text but different provenance or matched patterns stay in separate groups. In my run, ocr delegate rule clustered 5 paths into 4 groups: the Python system rule at 7,592 characters, the Go system rule at 10,843 characters, the JSON system rule at 85 characters ("check spelling in JSON keys, ignore values"), and the 732-character default fallback shared by README.md and docs/note.txt.

A useful observation: README.md and docs/note.txt were excluded in preview, yet delegate rule still resolved a rule for them. The doc sentence "a path rule sets what to check, not which files to select" is a statement about two independent deterministic pipelines, not phrasing. Passing the preview reviewable list as input to rule is the intended usage.

## merge_system_rule and .m Content Sniffing: Two Easy-to-Miss Branches

A project rule replaces the system rule for the same path by default. When I set merge_system_rule to true on the Go rule and added PROJECT GO MERGED, the resolved text grew from 10,843 to 10,941 characters (a net gain of 98), assembled as "## System-Specific Rules (Mandatory)", a divider, "## User-Specific Rules (Mandatory)", and the user text. The Python rule in the same config did not enable merging and returned only the 15-character PROJECT PY RULE.

The second branch is .m content sniffing. The official Review Rules doc notes that .m is shared by MATLAB and Objective-C, so the tool peeks at the first non-blank line to disambiguate. I passed src/matlab.m (x = [1 2 3];) and src/objc.m (#import <Foundation/Foundation.h>) together to delegate rule. Both matched the same .m pattern yet landed in group 1 (14,206 characters) and group 2 (18,918 characters), both from source system. Defining an explicit project rule for .m bypasses this content-driven split.

## From preview to Review Spec: What delegate Actually Hands Off

The official delegate docs break the host agent's workflow into five steps: preview supplies mode, ref metadata, reviewable paths, and exclusion reasons; rule groups resolved rules by content; the host fetches diffs with Git (range uses git --no-pager diff --no-ext-diff --no-textconv --no-color <merge_base>..<to>, commit uses git show, workspace uses git diff HEAD plus cat for untracked files); each previewed (path, status) is recorded as reviewed or skipped with coverage_rate; findings are finally graded Critical/High, Medium, and Low, with Low discarded unless clearly valuable.

The docs also draw the mode boundary: delegation mode needs no model configuration inside OCR, but the host agent's own subscription, usage limits, and fees still apply, and a host subscription is not an API credential for OCR's native mode. In other words, zero keys buys the deterministic skeleton of which files, which rules, and how coverage is counted — not a model-free complete review.

I also tested background precedence by passing both -b and -B: the JSON background came from the file, and stderr printed [ocr] both --background and --background-file were provided; --background-file takes precedence and --background is ignored. Warnings that change behavior without changing the exit code are exactly why the deterministic layer must be checked via stderr as well as return status.

## Official Defaults (Not Stress-Tested Locally)

The following values come from the in-repo official docs and ocr review --help. I checked the wording but did not trigger a real review loop locally, so they are labeled documented defaults rather than measurements:

- delegate uses --max-git-procs 16 by default and accepts only text or json for --format; sarif is supported only by native review.
- Native review defaults to --concurrency 8 and --effort medium (low/medium/high allow 1/2/3 rounds).
- --timeout defaults to 15 minutes and multiplies by effort rounds to 15/30/45 minutes; the per-request timeout is separately controlled by OCR_LLM_TIMEOUT or provider timeout_sec, default 300 seconds.
- A group holds at most 10 files; cross-group read-only evidence is capped at 800 tokens and 10% of the prompt budget.
- Untracked files over 8 MiB are not captured in the workspace snapshot (snapshot_size_limit); a single diff over 80% of max_tokens is marked too_large.

Separating local measurements from documented claims avoids presenting a threshold from the docs as something I ran myself.

## Troubleshooting: Five Real Errors and Fixes

Every line below is verbatim stderr from v1.15.7 on this machine; all exited with code 1:

**Error 1**: Error: only one review mode allowed (--from/--to or --commit)

Passing --from main together with -c and a commit hash. Pick one mode: --from (optionally with --to) for range comparison, -c for a single commit, and pass the same flags to both preview and rule.

**Error 2**: Error: invalid --format value "sarif": must be 'text' or 'json'

Requesting --format sarif in delegate preview. Delegation mode emits only spec text or JSON for the host agent; use native ocr review --format sarif for SARIF output.

**Error 3**: Error: "ocr delegate rule" requires at least 1 argument(s) (<path...>)

delegate rule does not read an implicit file list from stdin or from preview; pass explicit paths, expanding reviewable_files[].path from the preview output into arguments.

**Error 4**: Error: load rules: read rule file does-not-exist.json: open does-not-exist.json: The system cannot find the file specified.

A nonexistent --rule file is a hard failure, while missing project-level and global rule.json files are silently skipped. Point --rule at a readable absolute path or a path valid relative to the repository root.

**Error 5**: Error: --from value "no-such-ref" is not a valid commit ref: fatal: Needed a single revision

Range mode validates ref resolution before starting. Confirm the branch name or commit hash with git rev-parse --verify before calling delegate.

## FAQ

**Q: Can I get a complete code review with only the ocr CLI and no model configured?**

**A**: No. The zero-key path emits a deterministic spec: file selection, exclusion reasons, rule groups, and ref metadata. Actual defect judgment still comes from the host agent or a model in native mode. The README explicitly routes "no separate key" users to delegation mode and notes that host subscription limits and fees still apply.

**Q: Should I use ocr review --preview or ocr delegate preview?**

**A**: Neither calls a model, but their output schemas differ. The former gives files[].will_review for checking the native review entry point; the latter gives schema_version, reviewable_files, and excluded_files[].exclude_reason, designed for a host agent assembling a review workflow. Choose by the fields your script needs and do not share a parser between them.

**Q: Why is a file still excluded after I put .env or vendor in include?**

**A**: Filtering has an order. include overrides default extensions and default paths only; it cannot override credential paths (secret_exclude), an explicit exclude (user_exclude), binary files, or directories skipped by the diff provider at the repository root (provider_directory). For root vendor behavior, first determine whether the provider layer or the default-path layer matched, because they are handled at different points.

**Q: Why are rule groups keyed by source, pattern, and text instead of text alone?**

**A**: The comment in internal/delegate/rulegroup.go explains that grouping by text alone would make group metadata Source and Pattern inaccurate for some files when different provenance or patterns resolve to the same rule text. Only files with an identical triple share a group.

## Wrap-Up

Open Code Review's deterministic layer does something worth unpacking: it takes "which files, why excluded, which rules, what coverage" out of the prompt and turns it into engineering steps you can assert on in JSON and verify through exit codes. On a 14-file repository I tested, 3/14 files were reviewable and 11 were excluded with five distinct reasons, while include boundaries, the four-layer rule priority chain, and .m content sniffing all matched between the CLI and the Go source.

If you are building an AI code review workflow, compare these earlier posts on the same "hard constraints before free text" theme: [JSON Schema validation: eight passes that prove nothing](https://yaohehe.github.io/2026-11-19-json-schema-validation-eight-passes-that-prove-not-en.html) covers whether assertions actually execute, [Claude Code permission rule precedence](https://yaohehe.github.io/2026-12-27-claude-code-permission-rules-deny-beats-ask-and-al-en.html) covers rule hit ordering, and [LiteLLM 1.116.0 gateway defaults](https://yaohehe.github.io/2026-12-31-litellm-11160-gateway-six-silent-defaults-i-tested-en.html) covers what configuration decides before your business code runs; [GitHub REST API batch commit errors](https://yaohehe.github.io/2026-12-31-github-rest-api-batch-commits-four-real-403422-err-en.html) shows the same habit of checking status codes and headers before prose. All CLI outputs and rule lengths here are from local v1.15.7 runs on 2027-01-01; documented defaults are labeled separately, and rerunning the same probe is advisable after a version upgrade.
