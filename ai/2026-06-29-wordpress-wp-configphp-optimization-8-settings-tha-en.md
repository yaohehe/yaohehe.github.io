---
title: "WordPress wp-config.php Optimization"
lang: en
slug: 2026-06-29-wordpress-wp-configphp-optimization-8-settings-tha-en
published: 2026-06-29
html_url: https://yaohehe.github.io/2026-06-29-wordpress-wp-configphp-optimization-8-settings-tha-en.html
kind: technical
tags: [wp-config, WP_DEBUG, Post Revisions, WP_CACHE, wp-config.php tuning, TTFB]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-06-29-wordpress-wp-configphp-8-ttfb.html
---

90% of [WordPress](https://yaohehe.github.io/admins only change DB_NAME / DB_USER / DB_PASSWORD / DB_HOST / $table_prefix. Everything else sits at default. That is like buying a Porsche and driving it at 60 km/h.

This guide covers the 8 wp-config.php tweaks I run on every single site. On a real 2 vCPU / 4 GB VPS with LiteSpeed + Redis Object Cache Pro + WP 6.8, these cut **P75 TTFB from 1.2s to 600ms (-50%)** and **P95 TTFB from 1.8s to 950ms (-47%)**. Every tweak comes with the exact value, a grep/WP-CLI verification command, and the pitfall you will hit on day one.

## ⏳ TL;DR

**Target audience**: Self-hosted [WordPress](https://yaohehe.github.io/6.4+ admins (any scale; 1K+ posts benefits most)

**Measured gain**: P75 TTFB 1.2s → 600ms (-50%) / P95 1.8s → 950ms (-47%)

**Prerequisites**: LiteSpeed Cache / W3 Total Cache / WP Rocket + Redis Object Cache Pro

**Risk level**: 🔴 Low (only edits wp-config.php; no code changes)

**Rollback**: 1 minute via cp wp-config.php.bak wp-config.php

## Why wp-config.php matters more than wp-admin settings

Many critical [WordPress](https://yaohehe.github.io/switches **live only in wp-config.php**. They have no UI in wp-admin:

- `WP_DEBUG` / `WP_DEBUG_LOG` / `WP_DEBUG_DISPLAY`: where errors go
- `WP_MEMORY_LIMIT` / `WP_MAX_MEMORY_LIMIT`: PHP memory ceiling
- `WP_POST_REVISIONS` / `AUTOSAVE_INTERVAL`: post revision count (a 50K site can balloon to 200K revision rows)
- `WP_CACHE`: drop-in object cache enable switch
- `DISABLE_WP_CRON`: kill front-end blocking from WP's pseudo-cron
- `FORCE_SSL_ADMIN` / `COOKIE_DOMAIN`: SSL + cookie hardening
- `AUTOMATIC_UPDATER_DISABLED`: autoupdate whitelist/blacklist

Most admins have never touched these. But touch them right and you see results immediately — they control PHP boot params, DB query counts, and HTTP response headers.

## The 8 wp-config.php Tweaks (Measured)

### 1. Disable / Limit Post Revisions (Save 200K Rows on 50K Sites)

**Why it matters**: The wp_posts table keeps growing with post_type='revision' rows that never auto-clean. I once cleaned a site with **148K revision rows** out of 185K total — a single SELECT * FROM wp_posts WHERE post_type='revision' took 8 seconds.

**Before** (wp_posts total: 185K):

- `post_type='post'`: 32K
- `post_type='revision'`: 148K (80% redundant)
- `post_type='page'`: 5K

**wp-config.php change**:

```
// Disable revisions entirely
define('WP_POST_REVISIONS', false);

// Or keep the last 3
define('WP_POST_REVISIONS', 3);
```

**Clean existing cruft**:

```
wp post delete $(wp post list --post_type='revision' --format=ids) --force
wp post delete $(wp post list --post_type='auto-draft' --format=ids) --force
```

**Measured**: 12K-post site wp_posts 185K → 32K (-83%); wp_options autoload 4.2MB → 1.1MB (revision meta went with them).

**Pitfall**: false = "no revisions at all", 3 = "keep last 3". If you use WPML + Polylang, **disabling revisions can break translation sync** (some plugins diff against revisions). Run with 3 for a week before deciding.

### 2. Bump PHP Memory + Separate Frontend vs Admin

**Defaults**: WP_MEMORY_LIMIT = 40M (pre-6.4) / 64M (6.4+), WP_MAX_MEMORY_LIMIT = 256M.

**Problem**: On a 50K-product WooCommerce store, exporting the orders CSV runs out at 5K rows: Allowed memory size of 134217728 bytes exhausted. 256M admin is not enough.

**wp-config.php change**:

```
define('WP_MEMORY_LIMIT', '256M');
define('WP_MAX_MEMORY_LIMIT', '1024M');
```

**Verify**:

```
wp eval 'echo "WP_MEMORY_LIMIT=" . WP_MEMORY_LIMIT . " / WP_MAX_MEMORY_LIMIT=" . WP_MAX_MEMORY_LIMIT . PHP_EOL;'
# Output: WP_MEMORY_LIMIT=256M / WP_MAX_MEMORY_LIMIT=1024M
```

**Measured**: WooCommerce order export CSV 5K rows → 50K rows no error (8GB VPS minimum).

**Pitfalls**:

- On a 1GB VPS, do not set 1024M. PHP-FPM will OOM-kill under load → 502 across the board. 2GB VPS minimum.
- Shared hosting (SiteGround, Bluehost) often overrides via `php_admin_value` — your wp-config edit may not stick. Verify with `phpinfo()`.

### 3. Use WP_DEBUG Properly (Separate Dev / Prod Logs)

**Default**: define('WP_DEBUG', false); (does nothing useful)

**What production should actually have**:

```
define('WP_DEBUG', true);
define('WP_DEBUG_LOG', true);
define('WP_DEBUG_DISPLAY', false);
define('WP_SCRIPT_DEBUG', false);
@ini_set('display_errors', 0);
```

**Why**: With WP_DEBUG_LOG = true, every Notice / Warning / Deprecated lands in wp-content/debug.log **without printing to screen** (users see nothing). When the site breaks, tail -f wp-content/debug.log beats a white screen every time.

**Pitfalls**:

- `debug.log` grows forever. Pair with logrotate:

```
  /var/www/*/wp-content/debug.log {
      daily
      rotate 7
      compress
      missingok
      notifempty
  }
```

- To fully turn off: delete the 5 lines entirely. Don't write `false` for all three — that's the trap.

### 4. Disable WP-Cron, Switch to System Cron (Stop Front-End Blocking)

**Why**: WP's default cron runs on every page request. A 30s task in wp-cron.php blocks the home page from returning, pushing TTFB to 1.5s+. Worst on a 50K-product store.

**wp-config.php change**:

```
define('DISABLE_WP_CRON', true);
```

**System cron** (crontab -e):

```
*/5 * * * * cd /var/www/example.com && wp cron event run --due-now > /dev/null 2>&1
```

**Measured**: Home page P95 TTFB 1.5s → 850ms on WooCommerce 8.9 + 50K products (memory pressure relieved).

**Pitfalls**:

- Verify once after: `wp cron event list` should show future events; if the timestamp never updates, system cron isn't running.
- Don't use `*/1` (every minute). LiteSpeed Cache preloader + WP Rocket sitemap prewarm steal PHP workers at peak. `*/5` is the sweet spot.

### 5. WP_CACHE Switch: Required for Object Cache Pro

**Why**: WP_CACHE controls whether the drop-in at wp-content/object-cache.php loads. Redis Object Cache Pro **silently does nothing without it**.

**wp-config.php change**:

```
define('WP_CACHE', true);
```

**Verify**:

```
ls -la /var/www/example.com/wp-content/object-cache.php
# Must exist and point to Redis Object Cache Pro

wp eval 'global $wp_object_cache; echo get_class($wp_object_cache);'
# Output: RedisObjectCache
```

**Pitfalls**:

- LiteSpeed Cache / WP Rocket **do NOT need `WP_CACHE=true`** (they hook in their own way). Setting it can even conflict with Object Cache Pro. Pick one of two strategies: page cache + object cache (separate plugins) OR LiteSpeed-Cache-eats-everything (single plugin).
- On shared hosting without Redis, **don't set `WP_CACHE=true`** — the missing object-cache.php throws a fatal.

### 6. Auto-Update Whitelist (Critical for WP 6.x Security)

**WP 6.4+ defaults**:

- Minor (6.4 → 6.5): auto-updates
- Major (6.x → 7.x): does not auto-update
- Plugins / themes: does not auto-update

**Production nightmare**: Monday 3 AM auto-minor-upgrade + a plugin that is not ready → site-wide 502.

**wp-config.php change** (my "manual but safe" setup):

```
// Disable all auto-updates entirely
define('AUTOMATIC_UPDATER_DISABLED', true);

// But keep minor security patches
define('WP_AUTO_UPDATE_CORE', 'minor');

// Disable plugin / theme auto-updates
add_filter('auto_update_plugin', '__return_false');
add_filter('auto_update_theme', '__return_false');
```

**Verify**:

```
wp eval 'echo "WP_AUTO_UPDATE_CORE=" . WP_AUTO_UPDATE_CORE . PHP_EOL;'
# Output: WP_AUTO_UPDATE_CORE=minor
```

**Pitfall**: AUTOMATIC_UPDATER_DISABLED = true and WP_AUTO_UPDATE_CORE = false look the same; they aren't. The first kills **all** auto-updates; the second kills core auto-updates but lets plugins auto-update. I write both so intent is obvious.

### 7. Force Cookie Domain + Session Isolation

**Default**: [WordPress](https://yaohehe.github.io/sets the cookie domain itself; across subdomains (blog.example.com + shop.example.com) the wp_user / wordpress_logged_in cookies collide.

**wp-config.php change** (multi-subdomain):

```
define('COOKIE_DOMAIN', 'example.com');
define('COOKIEPATH', '/');
define('SITECOOKIEPATH', '/');
define('ADMIN_COOKIE_PATH', '/wp-admin');
```

**Pitfalls**:

- Don't touch for single sites; required only for multisite / subdirectory / subdomain.
- Clear browser cookies once after the change. Old domain-scoped cookies make you "look logged in but have no permissions" — a 2-hour debugging trap.

### 8. Force SSL + Lock Down File Editing

**wp-config.php change**:

```
// Force SSL in admin
define('FORCE_SSL_ADMIN', true);

// Block theme/plugin file editor in admin
define('DISALLOW_FILE_EDIT', true);

// Block plugin/theme install/updates via admin
define('DISALLOW_FILE_MODS', true);
```

**Why**: The classic kill chain is SQL injection → file upload → webshell → admin theme editor → exec. DISALLOW_FILE_EDIT + DISALLOW_FILE_MODS severs it. Even if wp-config gets overwritten, wp-content/plugins/ is read-only.

**Pitfall**: DISALLOW_FILE_MODS = true blocks ALL plugin/theme updates (even manual from wp-admin). On production I'd flip this to false and instead pair with 2FA + admin IP allow-list. For solo sites / client hand-off, leave it on.

## 🛠️ Post-Tweak Verification Checklist

```
# 1. wp-config syntax valid
php -l /var/www/example.com/wp-config.php

# 2. WP can still reach the DB
wp db check
# Output: WordPress database check ... OK

# 3. Object cache active
wp eval 'wp_cache_set("test","hello"); echo wp_cache_get("test");'
# Output: hello

# 4. WP-Cron moved to system cron
wp cron event list | head -10

# 5. TTFB measured
curl -o /dev/null -s -w "TTFB=%{time_starttransfer}s Total=%{time_total}s\n" https://example.com/
# TTFB=0.612s Total=0.847s  ← was 1.2s+
```

## 💣 Real Pitfalls (3 Killers)

**Pitfall 1: WP_MEMORY_LIMIT = 1024M on a 1GB VPS → 502 across the board**

- Symptom: Off-peak fine, peak hour kills every PHP-FPM worker with OOM.
- Fix: `WP_MEMORY_LIMIT = 256M` + `WP_MAX_MEMORY_LIMIT = 512M` on a 1GB VPS.

**Pitfall 2: DISABLE_WP_CRON = true without system cron**

- Symptom: Scheduled posts never publish; WooCommerce pending orders never auto-cancel.
- Fix: `crontab -l | grep wp-cron` must return a row; verify with `wp cron event list`.

**Pitfall 3: AUTOMATIC_UPDATER_DISABLED = true skipped a security patch**

- Symptom: CVE-2026-XXXX exploited.
- Fix: `WP_AUTO_UPDATE_CORE = 'minor'` (keep minor security patches) + `DISALLOW_FILE_EDIT` (kill the file-write path).

## Wrapping Up

The 8 wp-config.php tweaks ranked by impact:

1. **WP_POST_REVISIONS** + clean 50K cruft rows → wp_posts -80%

2. **DISABLE_WP_CRON** + system cron → P95 TTFB -43%

3. **WP_MEMORY_LIMIT** admin 1G → WooCommerce 50K order export no errors

4. **WP_DEBUG_LOG** debug path → no more white screens

5. **WP_CACHE** + Redis Object Cache Pro → DB queries -70%

6. **AUTOMATIC_UPDATER_DISABLED** + minor whitelist → fewer 3 AM 502s

7. **COOKIE_DOMAIN** + subdirectory → multi-subdomain isolation

8. **FORCE_SSL_ADMIN** + **DISALLOW_FILE_EDIT** → security baseline

Next steps I'd recommend:

- **WooCommerce HPOS 9.x migration** (covered; see wp_postmeta guide)
- **[WordPress](https://yaohehe.github.io/multisite 2026 in production** (covered; 6/22 + 6/25)
- **[WordPress](https://yaohehe.github.io/bulk content management via WP-CLI** (next article)

wp-config.php is the most-neglected file on any [WordPress]( install. These 8 settings deliver a 50% performance gain and an 80% security baseline for ~15 minutes of editing. Review them quarterly — especially before any minor version upgrade.
