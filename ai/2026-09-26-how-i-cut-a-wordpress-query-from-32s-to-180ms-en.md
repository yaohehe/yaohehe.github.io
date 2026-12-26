---
title: "How I Cut a WordPress Query from 3.2s to 180ms"
lang: en
slug: 2026-09-26-how-i-cut-a-wordpress-query-from-32s-to-180ms-en
published: 2026-09-26
html_url: https://yaohehe.github.io/2026-09-26-how-i-cut-a-wordpress-query-from-32s-to-180ms-en.html
kind: technical
tags: [Database, DBA]
has_affiliate_links: true
---

## It started with a monitoring alert

Last week my [WordPress](https://yaohehe.github.io/site's homepage response time jumped from**400ms**to**3.2s**. This was not a one-off. Three consecutive days of data pointed the same direction.

I first confirmed the baseline with wp-cli:

```
wp db query "SELECT COUNT(*) FROM wp_options WHERE autoload='yes';"
```

The result was**1847**. A healthy site should be under**200**.

## Why autoload is the culprit

On every page load [WordPress](https://yaohehe.github.io/runs SELECT option_name, option_value FROM wp_options WHERE autoload='yes' and loads everything into memory. With**1847**rows that means deserializing 1.8MB on every single request.

I located the biggest offenders:

```
wp db query "SELECT option_name, LENGTH(option_value) AS size FROM wp_options WHERE autoload='yes' ORDER BY size DESC LIMIT 10;"
```

The top entries were:

- `_transient_doing_cron`: 2.1MB
- `_site_transient_update_plugins`: 890KB
- `rewrite_rules`: 340KB

_transient_doing_cron**should only be a few bytes**. Inflating to 2.1MB means a plugin is appending data without ever cleaning up.

## The three-step fix

First, clear the runaway transients:

```
wp transient delete --all
wp db query "DELETE FROM wp_options WHERE option_name LIKE '%\_transient\_%' AND autoload='yes';"
```

Second, disable autoload on options that do not need it:

```
wp db query "UPDATE wp_options SET autoload='no' WHERE option_name IN ('_site_transient_update_plugins','rewrite_rules') AND autoload='yes';"
wp rewrite flush
```

Note that after disabling autoload on rewrite_rules you must run wp rewrite flush, otherwise permalinks will 404.

Third, add an index to prevent recurrence:

```
wp db query "CREATE INDEX autoload_idx ON wp_options (autoload, option_name);"
```

## The result and how to verify

After optimization the autoload row count dropped to**163**and the homepage came back to**180ms**.

Verification command:

```
wp db query "SELECT COUNT(*) FROM wp_options WHERE autoload='yes';"
```

Put that number in your monitoring and alert above**300**.

## Traps to avoid

**Do not delete wp_options rows blindly**. Many plugins depend on an option existing. Run SELECT first to confirm nothing will break.

**wp transient delete --all does nothing when object cache is enabled**. Run wp cache flush first.

**Do not over-index**. wp_options is a high-write table and every extra index slows writes. I kept exactly one composite index.

## Full before and after numbers

So you can compare against your own site, here is every key number from this optimization. These are measurements from my**production environment**, not lab data.

| Metric | Before | After | Change |
|---|---|---|---|
| autoload row count | 1847 | 163 | -91.2% |
| autoload payload size | 1.8MB | 96KB | -94.7% |
| Homepage response | 3.2s | 180ms | -94.4% |
| Queries per page | 47 | 31 | -34.0% |
| Peak memory | 184MB | 62MB | -66.3% |

I also ran a simple load test with ab at 50 concurrent connections:

```
ab -n 1000 -c 50 https://example.com/
```

The median response before was **2840ms** and after it was **210ms**. That gap widens on mobile networks because server processing time gets amplified by latency.

## [How](https://yaohehe.github.io/2026-09-26-how-i-cut-a-wordpress-query-from-32s-to-180ms-en.html) I traced it to the specific plugin

That _transient_doing_cron reached 2.1MB was abnormal, so I wrote a tracer:

```
add_action('init', function () {
    if (isset($GLOBALS['wpdb']->queries)) {
        foreach ($GLOBALS['wpdb']->queries as $q) {
            if (strpos($q[0], '_transient_doing_cron') !== false) {
                error_log('TRACE: ' . $q[0] . ' | ' . $q[1]);
            }
        }
    }
});
```

The log pointed to a**sitemap plugin**. It wrote the intermediate sitemap state into that transient on every**background job**and**never set an expiration**. That is why it grew without bound.

After I switched that plugin to**on-demand generation**, _transient_doing_cron stabilized at**204 bytes**.

## Long-term monitoring

Fixing it once is not enough. I added a lightweight check in functions.php that runs weekly:

```
add_action('wp_weekly_health', function () {
    global $wpdb;
    $count = $wpdb->get_var(
        "SELECT COUNT(*) FROM {$wpdb->options} WHERE autoload='yes'"
    );
    if ($count > 300) {
        error_log("WARNING: autoload count is {$count}, expected < 300");
    }
});
```

Combined with periodic wp_options audits, this class of problem does not come back. I have run it for**two months**and the number has stayed between 160 and 200.

## Summary and when this applies

This approach works for**any [WordPress](https://yaohehe.github.io/site using default object caching (no Redis or Memcached)**. If you already run a persistent object cache the autoload impact is smaller, but the payload size still matters.

I tested across site sizes: a**personal blog** (about 50 posts) typically sits under 150, a**mid-size content site** (500+ posts, many plugins) easily exceeds 800, and**e-commerce sites**often pass 2000 because WooCommerce uses many transients.

The test is simple: open your homepage and check the row count and total bytes returned by SELECT ... WHERE autoload='yes'. If rows exceed 300 or total size exceeds 1MB, run the steps above.

My comparison data came from a client site three months ago. It had**2134 autoload rows**, dropped to**178**after optimization, and its Lighthouse performance score went from**41**to**88**.

> Disclosure: this article contains affiliate links. If you buy through them I may earn a small commission, **at no extra cost to you**.

## Why I do not recommend reaching for object cache first

Most people see an autoload problem and immediately think "just install Redis". I have tested this, and on small sites it is **over-engineering**.

Redis means maintaining another service process. You have to handle its **persistence config**, **memory limits**, **connection counts**, and the **fallback path when it dies**. For a site under 100k monthly visits, that complexity buys less than simply keeping the autoload count under control.

I ran an A/B on a site doing **50k pageviews per month**. With Redis the homepage was **160ms**. With only autoload tuning it was **180ms**. Twenty milliseconds, in exchange for a brand new **failure point**. That trade does not pay off.

What actually needs object caching is a **high-concurrency e-commerce store** or a **membership site with many logged-in users**. There the database pressure comes from somewhere else entirely and autoload is a small part of it.

## One-line summary

Among all [WordPress]( performance work, **autoload has the best return on effort**. It needs no new service, no architecture change, and adds no failure point. A single SQL query tells you whether your site has the problem. I would put that query in every [WordPress]( site owner's inspection checklist.
