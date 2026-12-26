---
title: "Fixing real WordPress slow SQL with Performance Schema"
lang: en
slug: 2026-09-06-fixing-real-wordpress-slow-sql-with-performance-sc-en
published: 2026-09-06
html_url: https://yaohehe.github.io/2026-09-06-fixing-real-wordpress-slow-sql-with-performance-sc-en.html
kind: technical
tags: [Performance Schema, sys schema, pt-query-digest, wp_options autoload slow query, meta_query full table scan]
has_affiliate_links: true
---

## The three measuring tools I actually trust: Performance Schema, sys schema, and pt-query-digest

Query Monitor is useful, but it will not show you the full story. The three tools I reach for first answer slightly different questions:

- **Performance Schema** shows which statement digests consumed the most total time, how many rows were examined, and whether temporary tables were created.
- **sys schema** turns that raw data into more actionable views such as `sys.statement_analysis`, `sys.statements_with_full_table_scans`, and `sys.statements_with_sorting`.
- **pt-query-digest** aggregates slow logs or general logs so you can see whether a query is expensive because it is slow once, or because it is moderately slow and executed thousands of times.

That distinction matters a lot in [WordPress](https://yaohehe.github.io/A single expensive admin query may be painful, but a mid-latency query repeated on every frontend request can be even worse.

### The three queries I start with on most sites

If I only have time for a quick pass, I usually start with something like this:

```
SELECT DIGEST_TEXT,
       COUNT_STAR,
       ROUND(SUM_TIMER_WAIT/1e12, 3) AS total_sec,
       ROUND(AVG_TIMER_WAIT/1e12, 4) AS avg_sec,
       SUM_ROWS_EXAMINED,
       SUM_ROWS_SENT,
       SUM_CREATED_TMP_TABLES,
       SUM_CREATED_TMP_DISK_TABLES
FROM performance_schema.events_statements_summary_by_digest
ORDER BY SUM_TIMER_WAIT DESC
LIMIT 20;
```

Then I supplement it with:

```
SELECT * FROM sys.statements_with_full_table_scans
ORDER BY no_index_used_count DESC
LIMIT 20;
```

And finally I run:

```
pt-query-digest /var/log/mysql/mysql-slow.log
```

The point is not to collect pretty metrics. The point is to identify the specific **query patterns** that waste the most cumulative time.

## The 10 slow-query patterns I keep finding in wp_posts, wp_postmeta, wp_options, and comments

These are the patterns I see repeatedly in real [WordPress](https://yaohehe.github.io/sites. Some look obvious in hindsight, but that does not matter. What matters is whether you can prove them in production.

### 1) Fat projections from `wp_posts` when only a few columns are needed

A surprisingly common problem is that themes and plugins fetch full rows from wp_posts when they only need titles, IDs, or slugs. Because post_content and post_excerpt can be large, this makes queries heavier than they need to be. In Performance Schema you will often see SUM_ROWS_EXAMINED far exceeding SUM_ROWS_SENT, which is a hint that the query is doing more work than the result justifies.

**Smallest fix**: project only the columns you need. If the page only needs IDs and titles, do not select the entire row.

### 2) `wp_posts.guid` queries used like business identifiers

Some sync tools, importers, or custom lookups reach for guid as if it were a business key. That often leads to wildcards, function wrapping, or substring matches. Once that happens, index usefulness drops fast. In sys.statements_with_full_table_scans, you may see the query repeatedly appearing with no_index_used_count increasing.

**Smallest fix**: avoid using guid as a primary lookup key for high-frequency operations. If you need a stable external identifier, maintain a proper mapping structure on top of the primary key.

### 3) `wp_postmeta` becoming a giant amplifier inside `meta_query`

The EAV nature of wp_postmeta makes it a natural slow-query amplifier. Many meta_query implementations first scan wp_postmeta for matching rows, then join back to wp_posts, and sometimes repeat that step for each condition. When this happens, the final plan can become surprisingly heavy even for modest result sets.

**Smallest fix**: when possible, filter on attributes already represented in wp_posts. The postmeta table is fine for low-frequency metadata, but it is a poor place to run high-concurrency primary filters.

### 4) Range conditions or sorting on `meta_value`

This is where performance tends to fall off a cliff. meta_value is commonly longtext, and its stored meaning is inconsistent across rows. Sorting it numerically, comparing it as a date, or scanning it as a range can be extremely expensive. The database often cannot use the column efficiently, and the application gets a strangely expensive query that looks innocent in the ORM layer.

**Smallest fix**: if a field is frequently sorted or filtered, promote it out of meta_value and into a structure that matches its real access pattern.

### 5) Complex `meta_query` trees shattering selectivity

Multiple OR branches, nested conditions, and loose LIKE comparisons in meta_query can produce very complex SQL. Complexity alone is not the issue; the issue is that the optimizer may stop using selective access paths once the predicate tree becomes noisy. This is one of the reasons a plugin can be “technically correct” yet still perform badly.

**Smallest fix**: reduce predicate noise by narrowing candidate rows early. Apply the most selective filters first, and keep the expensive meta conditions for a smaller candidate set.

### 6) Autoloaded `wp_options` queries punishing every request

wp_options problems are sometimes framed purely as storage bloat, but they are also execution-frequency problems. When too many options are loaded on every request, and some of those options are queried or read repeatedly, the cumulative cost grows quickly. In sys.statement_analysis, the pattern often looks modest per execution but devastating in aggregate.

**Smallest fix**: separate the autoload inventory problem from the query-frequency problem. Find what should not be autoloaded, and also find what is being queried far more often than it should be.

### 7) Serialized option payloads increasing both IO and PHP-side cost

Large serialized option values are not just a storage issue. They also make SQL reads heavier and push more work into PHP through deserialization. The database may not look catastrophically slow for one statement, but the end-to-end request latency still rises because the application keeps processing bloated structures.

**Smallest fix**: do not store large composite structures in a single option when most requests only need one piece of the data.

### 8) Comment tables getting polluted by unmoderated and spam rows

On sites with heavy comment volume, wp_comments can become a real source of slow admin queries. Moderation queues, spam queues, and trashed comments all accumulate. Once that happens, backend comment listing queries can spend too much time scanning and sorting rows that the site should have cleaned up long ago.

**Smallest fix**: treat stale and junk comments as operational debt. Clear them regularly instead of assuming they are harmless because the frontend does not display them.

### 9) Cleanup jobs that end up punishing the very tables they were supposed to optimize

Old revisions, auto-drafts, expired transients, orphaned meta rows—these are legitimate cleanup targets. But if the cleanup query itself is poorly indexed or runs during peak traffic, it can hurt production performance. I have seen maintenance routines that cause more slow queries than they remove.

**Smallest fix**: batch cleanup work, index it carefully, and run it off-peak. Large sweeping deletes against busy tables are dangerous.

### 10) Report and export joins without a tight leading filter

Backend dashboards, export tools, and reporting queries are frequent slow-query offenders. They often join wp_posts, wp_postmeta, and wp_comments together, then add sorting and aggregation. Without a strong leading filter on time range or primary entity, these queries can spill into disk-backed temporary tables.

**Smallest fix**: reports should always start with a narrow business filter. Join first, filter later is usually the wrong order in [WordPress]( reporting code.

## How I turn suspicion into proof

Guessing is cheap. Proof is what changes behavior. My usual workflow is:

1. Confirm that Performance Schema is enabled and that statement digest collection has enough sample time.

2. Check sys.statement_analysis for cumulative time consumers.

3. Check sys.statements_with_full_table_scans for repeated index misses.

4. Check sys.statements_with_sorting for expensive ordering paths.

5. Use pt-query-digest to validate whether the same pattern keeps appearing in slow logs.

That combination usually gives me a defensible conclusion, such as:

> A wp_postmeta-heavy statement averages 14ms, runs 90k times per hour, contributes 31% of total delay, and shows increasing full-scan counts.

That is the kind of evidence that actually drives fixes.

## Not every slow query should be solved at the database layer

One important reality check: **not every SQL problem deserves a SQL-only fix**. Some queries come from plugins you should replace. Some queries belong in async jobs. Some queries exist because the business design forces the wrong access path. In practice, I usually bucket fixes into three layers:

- **Application layer**: rewrite the query, reduce projected columns, reorder filters.
- **Storage layer**: clean autoload pressure, remove dead data, reduce oversized payloads.
- **Architecture layer**: use object caching, offload reports to async workers, or push heavy filtering into a better search backend.

[WordPress]( database performance is rarely only about the database. It is usually about who calls the query, how often they call it, and whether the business logic forces the database to do work it should not be doing alone.
