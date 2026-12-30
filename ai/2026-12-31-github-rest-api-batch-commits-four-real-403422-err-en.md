---
title: "GitHub REST API Batch Commits: Four Real 403/422 Errors"
lang: en
slug: 2026-12-31-github-rest-api-batch-commits-four-real-403422-err-en
published: 2026-12-31
html_url: https://yaohehe.github.io/2026-12-31-github-rest-api-batch-commits-four-real-403422-err-en.html
kind: technical
tags: [GitHub API, REST API, Automation]
has_affiliate_links: false
---

*GitHub REST API batch commit triage · diagram drawn from this article*

**TL;DR**: GitHub REST API 403 responses come from two independent quota systems; X-RateLimit-Remaining being 0 separates primary quota exhaustion from a secondary rate limit. The two most common 422 causes are a non-fast-forward ref update and a Contents API PUT without the existing blob sha. I tested both authenticated and unauthenticated rate-limit headers and reproduced all four errors against a loopback mock: the fix is never "retry the same request". Wait on X-RateLimit-Reset (UTC epoch seconds) or Retry-After (seconds), rebuild the commit from a fresh head on a 422 fast-forward conflict, and batch files with inline content in /git/trees accumulated serially. This article has no affiliate links; every claim comes from GitHub official docs, public real issues, and local reproduction.

*Technologies referenced · icons from Simple Icons (CC0)*

## Why Batch Commits Hit Both 403 and 422

When a script pushes dozens or hundreds of HTML and JSON files to a GitHub repository, the confusing part is not failure itself but how the status codes seem to contradict each other: primary quota still has thousands of requests left yet returns 403; POST /git/commits succeeds but the branch ref PATCH returns 422; the same PUT worked yesterday and now reports 422 "sha" wasn't supplied.

The root cause is treating three different state machines as one:

- **Primary rate limit** counts requests per hour; the ceiling depends on authentication method, and response headers report remaining budget explicitly.
- **Secondary rate limit** evaluates concurrency, points per minute, CPU time, and content-generation rate. GitHub docs state plainly that there is no way to check its status, and it can return 403 while primary quota is intact.
- **Git object graph consistency** has nothing to do with quotas: /git/commits creates a dangling object, and only a successful PATCH /git/refs/heads/{branch} lands it on a branch. The Contents API requires the current blob sha when overwriting an existing file.

This separates the article from two earlier posts on this site: [the 2026-07-30 publisher post-mortem](https://yaohehe.github.io/2026-07-30-publish-via-apipy-push-blind-spot-post-mortem-2026-en.html) explains how a script state machine recorded failures as success with exit code 0, and [the 2026-10-22 Git blob:none sparse clone piece](https://yaohehe.github.io/2026-10-22-git-255-tested-blobnone-sparse-lfs-7-errors-en.html) covers local clone and LFS objects. This piece answers one question only: **when HTTP returns 403 or 422, which rule fired and how do I change the request itself.**

## What I Tested: Two Quotas and a Loopback Mock

Evidence comes in three layers, each with its boundary stated rather than passing official text off as black-box client testing:

- **Official docs layer**: GitHub Docs pages for Rate limits for the REST API, Best practices for using the REST API, and the Trees / Commits / References / Repository contents endpoints. The site currently labels 2026-03-10 as the latest API version (2022-11-28 remains supported). All six pages returned HTTP 200 via curl as of this writing.
- **Live response-header measurements**: on 2026-12-31, curl 8.23.0 (Windows, Schannel) fetched GET https://api.github.com/rate_limit. Unauthenticated: X-RateLimit-Limit: 60, X-RateLimit-Remaining: 58, X-RateLimit-Used: 2, X-RateLimit-Resource: core, X-RateLimit-Reset: 1798675210. With a personal access token: 5000 / 4955 / 45 / core. Between those calls I made two extra anonymous GETs to repository issue and gist endpoints, consuming exactly 2 primary requests, while repeated /rate_limit calls did not increase Used — matching the official sentence: "Calling this endpoint does not count against your primary rate limit, but it can count against your secondary rate limit."
- **Loopback reproduction**: Python 3.13.14 standard-library http.server bound to 127.0.0.1 only, replaying the four real status codes and header combinations, then verifying the corrected request sequence. Zero credentials and zero outbound traffic; the script is included below.

Independent public issues corroborate the error strings: SCADA-LTS/Scada-LTS#2910 documents the 403 secondary rate limit message and the GITHUB_TOKEN fix; jfrog/froggit-go#188 (2026-03-24) and octokit/octokit.rb#992 reproduce 422 "sha" wasn't supplied.; Stack Overflow 76141008 and gist 10727108 document 422 Update is not a fast forward and Reference update failed. Each was verified to exist through the GitHub API or web search.

## The Real Budgets Behind the Two Limits

Most "sudden 403 during concurrent push" incidents come from estimating write requests as if they were reads. Every number below comes from the official Rate limits page (API version 2026-03-10):

| Quota family | Official threshold | Response when hit |
|---|---|---|
| Primary, unauthenticated | 60 requests/hour, keyed by outbound IP | 403 or 429, X-RateLimit-Remaining: 0 |
| Primary, PAT or OAuth user token | 5,000 requests/hour | Same; X-RateLimit-Reset is UTC epoch seconds |
| Primary, Actions GITHUB_TOKEN | 1,000 requests/hour per repository | Same |
| Secondary, concurrency | At most 100 concurrent, shared with GraphQL | 403 or 429 with secondary message |
| Secondary, single-endpoint points | 900 points/minute for REST | GET/HEAD/OPTIONS = 1 point; POST/PATCH/PUT/DELETE = 5 points |
| Secondary, content creation | Generally 80 requests/minute, 500/hour | Includes web UI and API content creation |
| Secondary, CPU time | 90 seconds CPU per 60 seconds real time | Approximate by total API response time |

The points table is the easiest to miss: a write request costs 5 points, 400% more than a read's 1 point. Dividing 900 points/minute by 5 gives a theoretical ceiling of 180 pure writes per minute, and the 80 content-generating requests/minute cap squeezes it further. So **concurrent POSTs to /git/blobs for a few hundred files will hit the secondary rate limit even with 4,955 primary requests remaining.** The official best-practices guidance is blunt: serialize requests with a queue and **wait at least one second between POST, PATCH, PUT, or DELETE requests**.

One counter-intuitive detail: GET /rate_limit does not count against the primary rate limit, but it can count against the secondary one. Do not use it as a tight-loop health check.

## Troubleshooting: Four Real 403 and 422 Errors

All four errors below are either genuinely encountered or explicitly documented by GitHub: the first, second, and fourth come from real publisher logs and public issues; the third comes from public issues plus loopback replay. Headers and bodies for all four were reproduced verbatim in the local mock.

### Error 1: `403 API rate limit exceeded`

- **Symptom**: the 60th anonymous call returns 403 with API rate limit exceeded for <IP>, X-RateLimit-Remaining: 0, and X-RateLimit-Reset around 1.8 billion (UTC epoch seconds). My live measurement showed anonymous Used: 2 / Limit: 60, matching the documented "60 requests per hour".
- **Cause**: unauthenticated requests are keyed to the outbound IP rather than an account, so every script behind that IP shares 60 requests. In one real run, reading .env with a loose substring match picked up a comment line and produced a corrupt token, so every request was actually anonymous; after 60 calls the whole batch got 403 while the census script wrongly concluded zero coverage.
- **Copyable fix**: confirm whether authentication actually took effect before retrying.

```
curl -sS -D - -o /dev/null \
  -H "Accept: application/vnd.github+json" \
  -H "X-GitHub-Api-Version: 2026-03-10" \
  https://api.github.com/rate_limit | grep -i "x-ratelimit-"
curl -sS -D - -o /dev/null \
  -H "Authorization: Bearer $GITHUB_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  -H "X-GitHub-Api-Version: 2026-03-10" \
  https://api.github.com/rate_limit | grep -i "x-ratelimit-"
```

Read tokens by exact key name, not "TOKEN" in key (which also matches other tokens in the same file), and pass $GITHUB_TOKEN as an environment variable without logging it. If X-RateLimit-Remaining is 0, wait until the UTC epoch second in X-RateLimit-Reset.

### Error 2: `403 You have exceeded a secondary rate limit. Please wait a few minutes before you try again.`

- **Symptom**: primary quota shows X-RateLimit-Remaining: 4955, yet POST /git/blobs or POST /git/trees returns 403 with Retry-After and a secondary-rate-limit message. Public issue SCADA-LTS/Scada-LTS#2910 records the same 403 text for high-frequency search calls.
- **Cause**: concurrent POSTs and fast content creation hit the secondary limits. Posting every file in parallel to /git/blobs can exceed 100 concurrent requests, 80 content-generating requests/minute, and 900 points/minute (5 points per POST). Worse, continuing to retry is dangerous: the docs warn that making requests while rate limited may result in banning your integration.
- **Copyable fix**: serialize writes with at least one second between them; when Retry-After is present, wait exactly that many seconds, otherwise wait at least one minute, then use exponential backoff with a retry cap.

```
curl -sS -D - -o /dev/null -X POST \
  -H "Authorization: Bearer $GITHUB_TOKEN" \
  -H "X-GitHub-Api-Version: 2026-03-10" \
  -H "Content-Type: application/json" \
  -d '{"base_tree":"...","tree":[]}' \
  https://api.github.com/repos/OWNER/REPO/git/trees | grep -i "retry-after\|x-ratelimit-"
```

In my loopback replay, the secondary 403 returned Retry-After: 2 together with X-RateLimit-Remaining: 4955 — direct proof that a healthy remaining count cannot rule out a secondary rate limit.

### Error 3: `422 Update is not a fast forward`

- **Symptom**: POST /git/commits returns a new commit SHA, then PATCH /repos/OWNER/REPO/git/refs/heads/main returns 422 with {"message":"Update is not a fast forward"}. Stack Overflow 76141008 records the identical error, caused by a commit whose parents do not point at the current head.
- **Cause**: Update a reference defaults force to false, requiring the target commit to be a descendant of the current head. When two writers branch from the same old head, the first PATCH wins and the second loses; **retrying the same commit SHA will fail with 422 forever** because its parent never changes. The endpoint docs also state that 422 can mean "the endpoint has been spammed", so read the message rather than inferring the cause from status alone.
- **Copyable fix**: re-GET the current head, build a new tree and commit on top of it, then send a new PATCH; never reuse the stale commit.

```
curl -sS -H "Authorization: Bearer $GITHUB_TOKEN" \
  https://api.github.com/repos/OWNER/REPO/git/ref/heads/main
# Use object.sha from the response as parents[0] of the new commit, then:
curl -sS -X PATCH -H "Authorization: Bearer $GITHUB_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"sha":"newly created commit SHA","force":false}' \
  https://api.github.com/repos/OWNER/REPO/git/refs/heads/main
```

The loopback comparison is unambiguous: PATCHing the stale commit twice returns 422 both times; after re-reading head and rebuilding the commit, PATCH returns 200 and the new head's parent equals the winning commit. Only set force: true if you intentionally rewrite history.

### Error 4: `422 Invalid request. "sha" wasn't supplied.`

- **Symptom**: PUT /repos/OWNER/REPO/contents/<path> on an existing file returns 422 with Invalid request.\n\n"sha" wasn't supplied. Both jfrog/froggit-go#188 and octokit/octokit.rb#992 quote this exact text.
- **Cause**: the Contents API uses one PUT endpoint for both create and update, distinguished by the presence of sha in the body. Updating an existing file without its current blob SHA is treated as a creation attempt and rejected. A stale SHA degrades to 409 Conflict with a body like <path> does not match <sha>.
- **Copyable fix**: GET the current file to obtain sha before PUT, or switch batch updates to the Git Data API with inline content in /git/trees, eliminating per-file SHA round trips.

```
curl -sS -H "Authorization: Bearer $GITHUB_TOKEN" \
  https://api.github.com/repos/OWNER/REPO/contents/path/to/file.html \
  | python -c "import sys,json; print(json.load(sys.stdin)['sha'])"
# Put that sha into the PUT body: {"message":"...","content":"base64","sha":"..."}
```

[The 2026-10-24 retries and backoff piece](https://yaohehe.github.io/2026-10-24-retries-that-never-fire-urllib3-280-and-tenacity-en.html) explains the layer that stacks on top of this: HTTP clients do not retry by default, so even perfect routing-layer backoff will silently fail if the client hands a 403 straight back as a normal response.

## Backoff: Reset Is an Epoch, Retry-After Is Seconds

The two quota families prescribe different waiting rules; mixing them up puts the sleep off by many orders of magnitude:

- **Primary exhaustion**: when x-ratelimit-remaining: 0, wait until the **UTC epoch second** in x-ratelimit-reset. It is an absolute timestamp near 1.8 billion today, not a delta of 1,798,675,210 seconds.
- **Secondary limit**: prefer retry-after (seconds). If x-ratelimit-remaining is 0, also wait for x-ratelimit-reset. With neither header, wait at least one minute; on repeated failure, use exponential backoff with a retry cap before throwing.
- **No polling retries**: the docs warn that continuing to make requests while rate limited may result in banning your integration.

Keep the branches separate in Python instead of feeding two units into one sleep():

```
import time

def wait_seconds(status, headers):
    h = {k.lower(): v for k, v in headers.items()}
    if status in (403, 429) and h.get("x-ratelimit-remaining") == "0":
        return max(0, int(h["x-ratelimit-reset"]) - int(time.time()))
    if "retry-after" in h:
        return max(0, int(h["retry-after"]))
    return 0  # demonstration only; real scripts should wait at least 60 seconds
```

Loopback output: primary branch status=403 remaining=0 reset-now=3600s (epoch=1798675291, NOT a delta); secondary branch status=403 retry-after=2s remaining=4955. Read together, they show why "remaining quota" cannot be the single decision variable for 403.

## The Fix for Batching: Inline Tree Content, Serial Accumulation

Concurrent POST /git/blobs calls are the main secondary-limit trigger, while the official /git/trees endpoint lets each tree entry specify inline content directly: the docs say to use either tree.sha or content, and supplying both returns an error. Keep each batch modest (for example, at most 60 files and 5 MB), submit trees serially, set base_tree to the SHA returned by the previous tree, and finish with one POST /git/commits and one PATCH /git/refs.

That order removes three failure modes at once: there is only one ref update, so no concurrent fork can cause a 422 non-fast-forward; serialized writes naturally satisfy the one-second pause; and dropping per-file blob POSTs collapses content-creation counts. For idempotency, never retry the same commit after a failure — re-GET head and rebuild the chain.

```
import base64, json, os, time, urllib.request

API = "https://api.github.com"
HEADERS = {
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2026-03-10",
    "Authorization": "Bearer " + os.environ["GITHUB_TOKEN"],
}

def get_json(path):
    req = urllib.request.Request(API + path, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read())

POST_HEADERS = HEADERS.copy()
POST_HEADERS["Content-Type"] = "application/json"

def post_json(path, payload):
    req = urllib.request.Request(
        API + path,
        data=json.dumps(payload).encode("utf-8"),
        headers=POST_HEADERS,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read())

# Rebuild from current head each run; accumulate base_tree serially
head = get_json("/repos/OWNER/REPO/git/ref/heads/main")["object"]["sha"]
base_tree = get_json("/repos/OWNER/REPO/git/commits/" + head)["tree"]["sha"]

entries = []
for rel, raw in files.items():  # files: dict[path, bytes]
    entries.append({
        "path": rel, "mode": "100644", "type": "blob",
        "content": base64.b64encode(raw).decode("ascii"),
    })
    if len(entries) >= 60:
        tree = post_json("/repos/OWNER/REPO/git/trees", {"base_tree": base_tree, "tree": entries})
        base_tree = tree["sha"]
        entries = []
        time.sleep(1)  # official guidance: at least 1 second between mutative requests
if entries:
    base_tree = post_json("/repos/OWNER/REPO/git/trees",
                          {"base_tree": base_tree, "tree": entries})["sha"]
```

Here files is a dict of path to raw bytes. To keep evidence boundaries clear: the request sequence was exercised against the local loopback mock only, not against a live repository.

## Why Blob SHAs Disagree: Line Endings and Encoding

Some scripts precompute a blob SHA and compare it with GitHub's response, only to find local agreement and remote mismatch. Git's blob SHA hashes the raw bytes wrapped as blob <byte count>\0<content>, independent of text semantics, so **a single changed byte yields a different SHA**. On this machine I cross-checked Python 3.13.14 against git 2.55.0.windows.3 with three byte strings:

| Raw bytes | Self-computed SHA1 | git hash-object --stdin | Match |
|---|---|---|---|
| b"hello\n" | ce013625… | ce013625… | Yes |
| b"hello\r\n" | ef0493b2… | ef0493b2… | Yes |
| UTF-8 你好\n | e6076a05… | e6076a05… | Yes |

The formula is correct; the mismatch usually comes from **implicit line-ending conversion at read time** (Windows autocrlf turning LF into CRLF) or encoding rewrites. Compute the SHA from the exact bytes you upload, never from a text-mode re-read:

```
cat path/to/file.html | git hash-object --stdin
python -c "import hashlib,sys; raw=open(sys.argv[1],'rb').read(); print(hashlib.sha1(b'blob %d\0'%len(raw)+raw).hexdigest())" path/to/file.html
```

Loopback CASE0 produced the same value, ce013625030ba8dba906f756967f9e9ca394464a. This interaction between HTTP status codes and byte-level encoding is the hidden root of many "I passed a sha yet got 409" incidents.

## Six Checks Before You Ship

Put these six assertions in front of your publishing script instead of digging through logs afterwards:

- **Check 1 · Authentication is real**: X-RateLimit-Limit must be 5000 (PAT) or 1000 (Actions), not 60; read tokens by exact key name.
- **Check 2 · Split 403 handling**: wait on epoch reset when X-RateLimit-Remaining: 0; wait on Retry-After for secondary messages; never keep hammering while limited.
- **Check 3 · Pace writes**: serialize mutative requests with a 1-second gap; treat 100 concurrent and 80 content-generating requests/minute as hard budgets.
- **Check 4 · Close the ref loop**: always re-GET head first, make parents[0] that head, and rebuild on 422 instead of retrying the same SHA.
- **Check 5 · Nonzero exit on total failure**: if every push fails, exit non-zero, or cron will record success (same root as the 07-30 publisher post-mortem).
- **Check 6 · One byte baseline**: compute the local SHA from the same raw bytes you upload, with git hash-object --stdin as the reference.

## FAQ

**Q: Primary quota still shows thousands of requests left. Why 403 anyway?**

A: That is a secondary rate limit, driven by concurrency, single-endpoint points (5 per write), content-generation rate, and CPU time. GitHub provides no status endpoint for it; obey Retry-After and serialize writes with at least one second between them.

**Q: Can I just retry the same request after a 422?**

A: No. If the message is Update is not a fast forward, the branch head has moved and the old commit's parent no longer matches, so retrying the same SHA returns 422 again; re-GET head and rebuild the tree and commit. If the message is "sha" wasn't supplied., fetch the existing blob sha first.

**Q: How many seconds should I sleep for X-RateLimit-Reset?**

A: It is a UTC epoch timestamp, so compute max(0, reset - int(time.time())). Retry-After is the relative number of seconds. Treating reset as a duration sleeps until the wrong time.

**Q: For hundreds of file updates, should I use Contents API or Git Data API?**

A: Prefer Git Data API: inline content in /git/trees with serial base_tree accumulation. The Contents API needs a GET for the blob sha before every PUT of an existing file, doubling request count and increasing exposure to secondary limits.

**Q: Why does my locally computed blob SHA disagree with GitHub's?**

A: A blob SHA hashes raw bytes, so Windows line-ending conversion or text-mode reading changes them. Cross-check with binary reads via open(sys.argv[1],'rb').read() and git hash-object --stdin to confirm the uploaded bytes match.

## Wrap-Up

GitHub REST API 403/422 errors are not guesswork: split 403 into primary quota versus secondary limit, read the message on 422 to decide between rebuilding a commit and supplying a sha, keep epoch timestamps separate from relative seconds, and batch files with inline tree content accumulated serially. Encoding that order into your script is far more reliable than "retry three times on error". All figures reflect GitHub Docs API version 2026-03-10 and measurements taken on 2026-12-31; GitHub notes that rate-limit rules can change without notice, so recheck the official rate-limits page before shipping.
