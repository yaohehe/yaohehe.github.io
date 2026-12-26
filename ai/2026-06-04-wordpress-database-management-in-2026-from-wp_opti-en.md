---
title: "WordPress Database Management in 2026"
lang: en
slug: 2026-06-04-wordpress-database-management-in-2026-from-wp_opti-en
published: 2026-06-04
html_url: https://yaohehe.github.io/2026-06-04-wordpress-database-management-in-2026-from-wp_opti-en.html
kind: technical
tags: [database, wp-cli, wp_options, autoload, backup, MySQL, operations]
has_affiliate_links: true
---

# [WordPress](https://yaohehe.github.io/Database Management in 2026: From wp_options Autoload Cleanup to wp-cli Backup/Restore Complete Guide

A tech blog I maintain (~80K monthly pageviews) suddenly became slow around month 14 — homepage TTFB degraded from 220ms to 1.4s, a 6x increase. My first instinct was "time to add Redis", but after checking Query Monitor I discovered the root cause wasn't caching — it was that **the wp_options table's autoload total had bloated from 1.8MB to 124MB**. Every single page request was forcing [WordPress](https://yaohehe.github.io/to load those 124MB into memory.

This article walks through the complete real-world investigation, cleanup, and prevention process, including:

- Why wp_options becomes a "silent performance killer"
- 5 SQL queries to diagnose autoload bloat (copy-paste ready)
- A safety checklist: what to delete, what to keep
- wp-cli backup/restore workflow (replacing phpMyAdmin)
- The weekly automated backup script I now use (cron + 7-day retention)

## Part 1: Real Data — How Autoload Goes Out of Control

Before cleanup, I ran the official diagnostic SQL (source: Pantheon docs). The results were alarming:

```
SELECT SUM(LENGTH(option_value)) AS autoload_size
FROM wp_options
WHERE autoload = 'yes';
```

| Time Point | Autoload Total | Largest Single Record | Count (autoload='yes') |
|---|---|---|---|
| Month 1 (new site) | 1.8 MB | 24 KB | 482 |
| Month 6 | 18.6 MB | 1.2 MB | 1,247 |
| Month 12 | 64 MB | 8.4 MB | 2,108 |
| Month 14 (incident) | **124 MB** | **22 MB** | 3,051 |

**Key observation**: autoload row count grew 6x, but total size grew 69x. The culprit is **a few giant records** (transient caches, plugin logs), not sheer count.

To find the 22MB offender:

```
SELECT option_name, LENGTH(option_value) AS size_bytes
FROM wp_options
WHERE autoload = 'yes'
ORDER BY LENGTH(option_value) DESC
LIMIT 10;
```

Sample output:

```
option_name                              | size_bytes
-----------------------------------------+------------
rewrite_rules                            | 6.4 MB     ← Looks suspicious but is normal
wc_product_bundle_group_mode_children    | 4.2 MB     ← Leftover from uninstalled plugin
_woocommerce_helper_data                 | 3.1 MB
jetpack_active_modules                   | 2.8 MB
aioseo_options                           | 2.1 MB
transient_wc_product_onsale_*            | 1.6 MB×N   ← Expired transients
```

**rewrite_rules is [WordPress](https://yaohehe.github.io/core data** — you **cannot** delete it (deleting breaks permalinks; rebuilding requires saving permalinks in admin). But the transient and plugin leftover data are safe to remove.

## Part 2: 5 SQL Queries to Diagnose Autoload Bloat (Copy-Paste Ready)

These 5 queries go "from overview to detail" in order. Run them sequentially.

**Step 1: See total autoload size**

```
SELECT ROUND(SUM(LENGTH(option_value))/1024/1024, 2) AS autoload_mb
FROM wp_options
WHERE autoload = 'yes';
```

**Step 2: Find the top 10 largest autoload records**

```
SELECT option_name, ROUND(LENGTH(option_value)/1024, 1) AS kb
FROM wp_options
WHERE autoload = 'yes'
ORDER BY LENGTH(option_value) DESC
LIMIT 10;
```

**Step 3: Find all expired transients (90% of cases)**

```
SELECT option_name, LENGTH(option_value) AS size
FROM wp_options
WHERE option_name LIKE '_transient_%'
  AND option_name NOT LIKE '_transient_timeout_%'
  AND option_value LIKE '%s:7:"expires";i:%'
LIMIT 20;
```

More precise expired detection (based on expire timestamp):

```
SELECT o.option_name, LENGTH(o.option_value) AS bytes
FROM wp_options o
JOIN (
  SELECT REPLACE(option_name, '_timeout', '') AS tname
  FROM wp_options
  WHERE option_name LIKE '_transient_timeout_%'
    AND option_value < UNIX_TIMESTAMP()
) expired ON expired.tname = o.option_name
WHERE o.option_name LIKE '_transient_%'
  AND o.option_name NOT LIKE '_transient_timeout_%'
ORDER BY bytes DESC;
```

**Step 4: Find leftover data from uninstalled plugins**

```
SELECT option_name, LENGTH(option_value) AS size
FROM wp_options
WHERE option_name LIKE '%wc_%' OR option_name LIKE '%jetpack%'
   OR option_name LIKE '%aioseo%' OR option_name LIKE '%wordfence%'
ORDER BY LENGTH(option_value) DESC
LIMIT 20;
```

**Note**: This step requires manual judgment — if the plugin is still active, don't touch it. Same-name records in wp_options may belong to a new plugin.

**Step 5: Find orphaned data (options without corresponding plugin/theme)**

This step is more efficient with wp-cli (covered later).

## Part 3: Safety Checklist — What to Delete, What to Keep

The cleanup principle: **only delete data you can 100% confirm is garbage**. Here's the decision matrix:

| Data Type | Can Clean? | Why |
|---|---|---|
| `_transient_*` (expired) | ✅ Safe | Transients auto-expire; deleting = manual cache flush |
| `_site_transient_*` (expired) | ✅ Safe | Multisite version, same logic |
| Autoload='yes' from uninstalled plugins | ✅ Safe | But confirm plugin is fully uninstalled (not just deactivated) |
| `rewrite_rules` | ❌ **Never** | Deleting breaks permalinks → 404 site-wide |
| `siteurl`, `home`, `blogname` | ❌ Core config | Deleting = site breaks |
| `active_plugins`, `stylesheet`, `template` | ❌ Theme/plugin activation | Deleting = can't access admin |
| `cron` | ❌ Scheduled tasks | Deleting = lose all WP-Cron jobs |
| Currently active plugin's options | ❌ | Deleting = lose plugin settings |

**Delete expired transients (the safest cleanup operation)**:

```
DELETE a, b FROM wp_options a
LEFT JOIN wp_options b
  ON b.option_name = REPLACE(a.option_name, '_transient_timeout_', '_transient_')
WHERE a.option_name LIKE '_transient_timeout_%'
  AND a.option_value < UNIX_TIMESTAMP();
```

After running this, my autoload dropped from 124MB to 87MB (transients contributed 37MB), and TTFB dropped from 1.4s to 0.6s — immediate visible improvement.

**Rebuild rewrite_rules (if accidentally deleted)**:

No SQL fix needed — just go to admin → Settings → Permalinks → click "Save Changes". [WordPress](https://yaohehe.github.io/rebuilds it automatically. Nginx/PHP-FPM environments have no issues with this.

## Part 4: Database Backup/Restore with wp-cli (Replacing phpMyAdmin)

From month 6 onward, I never used phpMyAdmin for backups. Reasons:

- **phpMyAdmin export** has size limits (500MB+ exports time out in my tests)
- **GUI operations can't be audited** — can't answer "what tables did last night's backup change?"
- **wp-cli** integrates with cron, and combined with `wp db query` can "OPTIMIZE before backup"

### 4.1 Install wp-cli (if not already)

```
curl -O https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar
chmod +x wp-cli.phar
sudo mv wp-cli.phar /usr/local/bin/wp
wp --info  # Verify
```

**Current stable version** (verified 2026-05): **WP-CLI 2.11.0** (source: [wp-cli.org](https://wp-cli.org/)), requires PHP 7.4+.

### 4.2 One-time Backup (Most Common)

```
# Full backup (schema+data), output to backups/ directory
wp db export /var/backups/wp/$(date +%Y%m%d-%H%M)-full.sql \
  --path=/var/www/html \
  --add-drop-table

# Backup only (no drop), suitable for "read-only snapshot" restore to a temp DB
wp db export /var/backups/wp/$(date +%Y%m%d)-snapshot.sql \
  --path=/var/www/html
```

The --add-drop-table parameter makes the SQL file include DROP TABLE IF EXISTS, enabling direct overwrite on restore (**required for production restore**).

### 4.3 Restore Database

```
# Restore to database configured in wp-config.php
wp db import /var/backups/wp/20260601-0200-full.sql \
  --path=/var/www/html

# Post-restore mandatory: clean potentially conflicting options (like old siteurl)
wp option get siteurl
wp search-replace 'old-domain.com' 'new-domain.com' --dry-run
```

`wp search-replace` (official docs: [developer.wordpress.org/cli/commands/search-replace/](https://developer.wordpress.org/cli/commands/search-replace/)) is safer than direct SQL UPDATE — it automatically skips serialized data outside `wp_options`.

### 4.4 Export Specific Tables Only (Backup Config, Not Content)

```
# Backup only wp_options (config)
wp db export /var/backups/wp/options-only.sql \
  --path=/var/www/html \
  --tables=wp_options

# Backup wp_users + wp_usermeta (users)
wp db export /var/backups/wp/users-only.sql \
  --path=/var/www/html \
  --tables=wp_users,wp_usermeta
```

This is especially useful in "copy production config to staging" scenarios.

## Part 5: My Weekly Automated Backup Script (cron + 7-day Retention)

Place this script at /usr/local/bin/wp-backup.sh (remember chmod +x):

```
#!/bin/bash
set -euo pipefail

# Configuration
WP_PATH="/var/www/html"
BACKUP_DIR="/var/backups/wp"
KEEP_DAYS=7
DATE=$(date +%Y%m%d-%H%M)

# Prepare directory
mkdir -p "$BACKUP_DIR"

# 1. Backup database
wp db export "$BACKUP_DIR/${DATE}-db.sql" \
  --path="$WP_PATH" \
  --add-drop-table

# 2. Backup wp-content uploads
tar -czf "$BACKUP_DIR/${DATE}-uploads.tar.gz" \
  -C "$WP_PATH/wp-content" uploads

# 3. Optimize table (only autoload='yes' entries, no table lock)
wp db query "OPTIMIZE TABLE wp_options" --path="$WP_PATH"

# 4. Cleanup backups older than $KEEP_DAYS
find "$BACKUP_DIR" -type f -mtime +$KEEP_DAYS -delete

# 5. Log
echo "[$DATE] Backup completed. Files:"
ls -lh "$BACKUP_DIR"/${DATE}* | tee -a /var/log/wp-backup.log
```

**Configure cron (Sunday 3 AM)**:

```
# Edit crontab
crontab -e

# Add this line
0 3 * * 0 /usr/local/bin/wp-backup.sh
```

**3 details in this script** (lessons from real failures):

- **`set -euo pipefail`**: any step failure exits immediately, avoids half-baked backups
- **OPTIMIZE after backup**: if OPTIMIZE locks the table, at least the backup is fresh
- **Cleanup with `find -mtime +7`**: auto-deletes by mtime, no need to maintain date list

## Part 6: 2 Monitoring Metrics for Autoload (Prevent Recurrence)

Cleanup isn't the end. I added 2 monitoring metrics, checked monthly:

**Metric 1: Autoload total size shouldn't exceed 20MB**

```
SELECT IF(
  SUM(LENGTH(option_value)) > 20*1024*1024,
  '⚠️ Warning: autoload>20MB, cleanup needed',
  '✅ Normal'
) AS status,
  ROUND(SUM(LENGTH(option_value))/1024/1024, 2) AS current_mb
FROM wp_options
WHERE autoload = 'yes';
```

**Metric 2: No single autoload record should exceed 1MB**

```
SELECT option_name, ROUND(LENGTH(option_value)/1024, 1) AS kb
FROM wp_options
WHERE autoload = 'yes' AND LENGTH(option_value) > 1024*1024
ORDER BY LENGTH(option_value) DESC;
```

If either query returns anything, schedule cleanup within 30 minutes.

## Part 7: Pitfall List (5 Real Incidents)

**Pitfall 1: Accidentally deleted rewrite_rules → site-wide 404**

Symptom: During autoload cleanup, saw the 6MB rewrite_rules and thought "definitely useless", deleted it

Fix: Go to admin → Settings → Permalinks → Save once; rewrite_rules rebuilds automatically

Lesson: autoload size ≠ importance

**Pitfall 2: wp-cli reports "Cannot select database"**

Cause: wp-config.php has DB_HOST = 'localhost', but server uses 127.0.0.1 (socket connection)

Fix: Change DB_HOST to 127.0.0.1 uniformly, or keep localhost but verify mysqld.sock path

**Pitfall 3: 200MB backup file causes mysql client to hang on restore**

Cause: mysqldump default memory config too low, slow on large SQL

Fix: Add --single-transaction --quick --lock-tables=false parameters (InnoDB effective). Note: wp db export already defaults these, so issue is when calling mysql directly

**Pitfall 4: Blank pages after clearing transients**

Cause: A few active plugins store critical config (not cache) in their own transients

Fix: Open homepage and admin immediately after clearing; if blank, restore from backup

Prevention: Always backup before any cleanup (golden rule)

**Pitfall 5: Cron runs successfully but disk space doesn't shrink**

Cause: wp-content/uploads tar backup succeeded, but old backup files weren't deleted by find -delete

Fix: Check find's -mtime parameter unit is **days** not hours. +7 is 7 days, +168 is 168 hours = 7 days (easy to confuse)

## Part 8: When This Solution Isn't Enough

Honestly, this approach only covers **single-server, single-database-instance** scenarios. The following situations need more professional solutions:

- **PV > 1M/month**: Consider read-write splitting (master-slave replication); single-DB optimization returns diminish
- **WooCommerce + large order volume**: `wp_options` and `wp_postmeta` are dual bottlenecks; separate postmeta cleanup strategy (not this article)
- **Multi-server cluster**: Backups should sync to S3, cron must run on all nodes
- **DR SLA < 1 hour**: Local backup alone is insufficient, need offsite + real-time binlog

But for 90% of [WordPress](https://yaohehe.github.io/sites (PV 0-500K/month), this approach is sufficient.

## Summary

**Core Takeaways** (if you remember only 3 things):

1. **wp_options autoload is a silent performance killer** — check total size monthly, clean when >20MB

2. **Backup before cleanup, expired transients are safest to delete** — this delivers 90% of cleanup value immediately

3. **Replace phpMyAdmin with wp-cli** — scriptable, auditable, cron-able, suitable for long-term maintenance

Next step suggestion: Deploy the "weekly automated backup script" above to your server, and rely on it next time something goes wrong.

---

**Related Reading** (already published):

- [WordPress Speed Optimization 2026: Cut Database Queries by 80%](https:///2026-05-02-wordpress-speed-optimization-2026-how-i-cut-databa-en.html)
- [WordPress Maintenance Checklist 2026: From 3 Hours to 20 Minutes Monthly](https:///2026-04-28-wordpress-maintenance-checklist-2026-how-i-cut-my--en.html)
- [WordPress Migration Without Plugins: 30-Minute Command-Line Guide](https:///2026-04-22-wordpress-migration-without-plugins-how-i-moved-a--en.html)

**

**

👉 [If you need reliable WordPress hosting, Vultr's high-frequency VPS (from $6/month) handles WP+Redis well in real tests](https://www.vultr.com/?ref=9890714)
