---
title: "npm and PyPI Downloads: One Name, 62,378x Apart"
lang: en
slug: 2026-12-11-npm-and-pypi-downloads-one-name-62378x-apart-en
published: 2026-12-11
html_url: https://yaohehe.github.io/2026-12-11-npm-and-pypi-downloads-one-name-62378x-apart-en.html
kind: technical
tags: [npm, PyPI, download-stats]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-11-npm-pypi-62378.html
---

A friend asked me last week how many people actually use a certain package. I copied him three numbers: 1,492,537,770 downloads in the last 30 days on PyPI for requests, 23,927 for a package with the same name on npm, and 54,892 stars for psf/requests on GitHub. He looked at it and said, so nobody uses it on npm.

Every one of those numbers is one I pulled myself, and none of them is wrong. But the 62,378x gap only tells you one thing: the same name is not the same package. Everything else lives in the measurement rules — which days the window covers, what an unlanded date returns, what happens past the cap, and whether per-version figures can be summed.

This is not an argument about which ecosystem is bigger. I tested four APIs by hand on 2026-12-11 and laid out every response below, with the request and the check for each one, plus a five-step checklist at the end. The short version: these counters measure HTTP 200 responses for tarball files and rows in a download log. They are not user counts, and not install counts.

*Five checks before quoting a number · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Three numbers that measure three different things

| Figure | npm (requests) | PyPI (requests) | GitHub (psf/requests) |
|---|---|---|---|
| Last 30 days "downloads" | 23,927 | 1,492,537,770 | not offered |
| What is counted | HTTP 200 for a tarball | rows in a download log | nothing |
| Window | 11-10 to 12-09 (30 available days) | 11-10 to 12-09 (30 available days) | one cumulative field |
| Stars | not offered | not offered | 54,892 |

The npm registry documentation is blunt about this. Download stats are "naive by design": nothing more than "a count of the number of HTTP 200 responses we served that were tarball files". The same post lists what that includes — automated build servers, downloads by mirrors, and robots that fetch every package for analysis. On the PyPI side the matching artifact is the public BigQuery table bigquery-public-data.pypi.file_downloads, which the official docs describe as download logs streamed into BigQuery by the Linehaul project. One row, one file download.

npm's own blog post also hands out a threshold: only above 50 downloads per day, it says, are you seeing signal instead of noise. By that line the npm package here runs about 798 a day, just over it. The 625-a-month package further down averages 20.8 a day, which lands in the noise.

## The same name is not the same package

The requests on npm is not the Python HTTP client. The registry metadata says it is "An streaming XHR abstraction that works in browsers and node.js", created 2014-03-29, 13 versions, latest 0.3.0. The PyPI package is something else entirely. The monthly figures differ by 1,492,537,770 ÷ 23,927, roughly 62,378x, and that ratio is not an ecosystem gap. It is two unrelated projects sharing a string.

The reverse case is worth more attention: npm shows 908,533,126 downloads in 30 days for express, while PyPI returns 404 for the same name — no such project there at all. So even "this name exists on both sides" has to be verified before it is used.

Capitalization is the nastiest part. Requesting React gave me a 404 with the body {"error":"package React not found"}. Requesting Express returned HTTP 200 and 625 downloads. That package really exists; its registry description reads "This package was published as a result of a bug, please use the express package", published 2016-11-16, stuck at version 3.0.1. Divide 625 by 908,533,126 and you get less than one part per million. The identical mistake — a capital letter — is loud in one case and produces a perfectly plausible number in the other.

## "30 available days": the window does not end today

npm defines last-month as "the last 30 available days". For last-day the docs are explicit: "the last available day. In practice, this will usually be 'yesterday' (in GMT) but if stats for that day have not yet landed, it will be the day before".

On 2026-12-11 I measured exactly that. last-day returned start=2026-12-09, end=2026-12-09; last-week covered 12-03 to 12-09; last-month covered 11-10 to 12-09. The newest day with data was 12-09. Both 12-10 and 12-11 had not landed.

The PyPI numbers agree. recent returned last_day=56,147,334, last_week=354,998,704, last_month=1,492,537,770. Summing the daily series from overall for 12-03 through 12-09 gives exactly 354,998,704, and 11-10 through 12-09 gives exactly 1,492,537,770, to the unit. Both sides define a month as a rolling 30 available days, not a calendar month.

The side effect matters: if a day never lands, the window silently slides one day back and still calls itself "the last 30 days", with no warning. The only way to know the cutoff is to read start and end out of the response.

Volatility inside the window is not small either. Over 180 days of requests, the daily low was 26,366,967 (08-30) and the high 69,247,393 (08-05), a 2.63x spread. For express across 30 days, weekend days averaged 17,593,776 and weekdays 34,899,223, a 1.98x gap. Estimate a month from the newest single day and you get 56,147,334 × 30 = 1,684,420,020, which overshoots the real 1,492,537,770 by 12.9%.

Annual extrapolation is worse. express over the last 365 days (2025-12-10 to 2026-12-09) totalled 6,111,066,934, or 16,742,649 a day, while the last 30 days averaged 30,284,438 a day. Multiply the 30-day average by 365 and you get 11,053,819,700, which is 80.9% above the real year — because the rate grew during the year instead of holding flat.

## Unlanded dates return zero, not an error

I pulled this one out on its own because it is the easiest thing to bake into a monitoring script. Requesting the single day 2026-12-10: HTTP 200, {"downloads":0,"start":"2026-12-10","end":"2026-12-10"}. Requesting 2026-12-11: also zero.

No 404, no 400, no empty body. The field simply says 0. Every "zero means nobody downloaded it" check is wrong here; it only means the day has not landed. My fix is to compare end against the current UTC date instead of judging the value.

## The 18-month cap: quietly truncated, not rejected

The Limits section of the npm docs reads: "All other queries are limited to at most 18 months of data. The earliest date for which data will be returned is January 10, 2015."

I requested 2024-01-01:2026-12-09, which is 1,074 days. HTTP 200 came back, but start had become 2025-06-09: 549 days, 51.1% of what I asked for. The point endpoint over the same range gave 7,391,940,633, a number that looks like a three-year total but is 18 months of data, roughly half the real span.

No error, no warning, just a rewritten start. The only check is to compare the returned start and end against what you requested.

## Version-level sums do not add up to the package total

/versions/{package}/last-week is a different shape: downloads per version, documented as "only available for the previous 7 days". I summed every version for the same week and compared it with the package-level last-week:

| Package | Versions | Sum of versions | Package last-week | Difference |
|---|---|---|---|---|
| express | 290 | 247,959,851 | 225,047,261 | +10.18% |
| lodash | 120 | 257,196,296 | 219,142,734 | +17.36% |
| react | 3,043 | 315,317,339 | 290,415,869 | +8.57% |
| typescript | 3,909 | 525,541,217 | 480,265,436 | +9.43% |

All four run the same direction and all four overshoot, so this is not one odd package. I did not verify the cause — both candidate explanations lacked evidence — so I treat it purely as a constraint: when you report "this version is 12% of downloads", the denominator has to be the sum of versions, never the package total, or the share comes out inflated.

## Mirrors: one parameter gets eaten by a second series

The PyPI stats service states three rules in its docs: known mirrors are excluded by default, time series are retained for 180 days only, and everything updates once a day.

I tried recent?mirrors=true and recent?mirrors=false and got byte-identical answers — the parameter does nothing on recent. It only works on overall:

- overall?mirrors=false returns 181 rows, a single series, and the 30-day sum equals 1,492,537,770, matching recent;
- overall with no parameter defaults to mirrors=true and returns 362 rows: two 181-day series concatenated, mirrors-inclusive first, mirrors-exclusive second.

The two 30-day totals differ by 10,037,322, or 0.67%. The real problem is the shape. Sum all 362 rows and you get 18,131,628,884, more than twelve times the true 30-day figure. Build a dict keyed by date and iterate, and the second block silently overwrites the first — you may never notice two series were in there.

## Stars are stock; downloads are flow

GitHub gives one field, stargazers_count, with no window parameter. It is everything accumulated since the repository was created. For psf/requests the payload reads 54,892 stars, 10,863 forks, 1,357 watchers, 264 open issues, created 2011-02-13 — fourteen years of stock.

Rank the two kinds of number in one table and they contradict each other. flask has 74,701 stars, 1.36x requests. On PyPI, flask saw 166,071,163 downloads in 30 days against 1,492,537,770 for requests, so requests is 8.99x larger. The two leaderboards point in opposite directions.

One more example of why "number one" is a fragile claim: @types/node on npm drew 2,921,572,515 downloads in 30 days, 2.48x react at 1,180,050,284, and it contains no runtime code at all, only type declarations. In the same list, lodash sits at 906,638,925 and typescript at 1,942,259,284. Any "most downloaded" statement needs the rules attached: which registry, which window, per package or per file.

## Four real failures and how to handle them

Every string below came out of my own requests today.

**Failure one** KeyError: 'downloads'. last-month/React returns HTTP 404 with the body {"error":"package React not found"}. That is valid JSON, so json.loads() succeeds and only the field access explodes. Fix: check the status code, then check for an error key, and read the field last.

**Failure two** json.decoder.JSONDecodeError: Expecting value: line 1 column 1 (char 0). The PyPI stats service answers 404 with an empty body for a package it does not know, so any code that goes straight to json.loads(resp.text) dies at position 0. Fix: branch on status first and short-circuit on an empty body.

**Failure three** HTTP 400 {"error":"invalid date"}. Triggered by passing last-century as the period; the rejection happens in date parsing, not in package lookup. Fix: stick to last-day, last-week, last-month, last-year, or YYYY-MM-DD:YYYY-MM-DD.

**Failures four and five are silent**, which is why they need guarding: an unlanded date returns 0, and a range past 18 months gets its start rewritten. The first is caught by comparing end with today; the second by comparing the returned start with the one you requested.

## A five-step checklist worth keeping

1. Confirm it is the same thing: pull registry metadata and compare the description, creation date, and latest version. Never trust the name alone.

2. Read start and end back. Trust the response over the dates you typed.

3. Probe one day: point/YYYY-MM-DD/. A zero means that day has not landed, so the window's end has to move back.

4. Pass the measurement parameter explicitly: mirrors=false on the PyPI side for a single series; on npm, keep point versus range and package versus version apart.

5. Compare totals before summing: version sums missing the package total is normal (all four packages above overshot by 8.57% to 17.36%), so pick a denominator from the same source.

## FAQ

**Q:** Does the 62,378x gap mean nobody uses that package on npm?

No. The npm requests is a different project — an XHR abstraction for browsers and Node — and it still drew 23,927 downloads a month on its own. The gap proves that identical names are not identical things, and says nothing about ecosystem activity.

**Q:** Can download counts be used to compare the two ecosystems?

No, and even leaderboards inside one ecosystem need care. All of npm served 59,095,825,039 downloads on 2026-12-09 alone, with express peaking at 39,419,007 a day, 0.067% of that; meanwhile a single PyPI package can post 2.4 billion in a month (boto3, 2,410,119,815 in 30 days). Different registry, different counted object, different window — the ratio is meaningless.

**Q:** I saw a post claiming requests gets 1.5 billion downloads a month. Is that right?

The number is right if the window lines up with 30 available days. 1,492,537,770 is the sum from 11-10 through 12-09; pull it another day, or use the mirrors-inclusive series, and it moves by 0.67% or more. Quote the window with the total and the claim becomes reusable.

## Closing

None of the three numbers lies. They answer three different questions: npm and PyPI count how often a file was fetched, GitHub counts how many people clicked a star. If the question is how many people actually use something, none of them answers it; you have to combine download trends, issue activity, and dependency references.

If you do this kind of checking regularly, two related breakdowns on this site follow the same method: [four units behind a cloud storage bill](https://yaohehe.github.io/2026-12-09-cloud-storage-bills-s3-r2-and-b2-in-four-units-en.html) covers GB-month and minimum billable objects, [one license written in four places](https://yaohehe.github.io/2026-12-10-one-license-four-texts-spdx-metadata-and-license-en.html) covers how a single license says four different things, and [the lock, the environment, and the cache](https://yaohehe.github.io/2026-12-07-uv-sync-deletes-what-pip-installed-lock-env-cache-en.html) covers three places where one dependency keeps state. The body of this article contains no affiliate links; the promo block at the bottom of the page is supplied by the site template.
