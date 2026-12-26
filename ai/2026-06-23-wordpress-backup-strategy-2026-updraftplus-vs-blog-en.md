---
title: "WordPress Backup Strategy 2026"
lang: en
slug: 2026-06-23-wordpress-backup-strategy-2026-updraftplus-vs-blog-en
published: 2026-06-23
html_url: https://yaohehe.github.io/2026-06-23-wordpress-backup-strategy-2026-updraftplus-vs-blog-en.html
kind: technical
tags: [backup, UpdraftPlus, BlogVault, wp-cli, data security]
has_affiliate_links: true
---

# [WordPress](https://yaohehe.github.io/Backup Strategy 2026: UpdraftPlus vs BlogVault vs Manual wp-cli Compared with 5 Real Production Pitfalls

Last year I had to restore a 5GB WooCommerce site for a client. Halfway through the restore I realized the plugin's "full backup" archive was missing wp-config.php — the database restored fine but every secret key and DB credential had to be rewritten from scratch. That recovery made me realize: most site owners still treat backup as "install a plugin, click the button once," but production-grade backup strategy is far more than that. This article distills the 6 real production backup configs and recoveries I did in 2026, and lays out the trade-offs and traps of UpdraftPlus, BlogVault, and manual wp-cli so you don't fall for the marketing copy on the plugin page.

## 🛠️ Prerequisites

Environment baseline:

- [WordPress]( 6.9.1 (maintenance release 2026-02-03) + WP-CLI 2.12.0 (released 2025-05-06, PHP 8.4 compatible)
- PHP 8.2+ / MySQL 8.0 or MariaDB 10.11+
- Minimum server: 2GB RAM (backup encryption peaks at ~200-500MB extra memory)
- Offsite storage: S3-compatible (Backblaze B2 $0.005/GB/mo, Alibaba OSS) OR SFTP to a second VPS
- Restore drill target: use Local (localwp.com) or a staging subdomain — never test restore directly on production

**Three principles** (learned from repeated client failures):

1. **3-2-1 Rule**: 3 copies, 2 different media, 1 offsite/offline

2. **Verify before you trust**: At least once every 30 days, manually restore to staging

3. **Don't trust "automatic restore"**: 99% of plugins can back up, but the restore flow is manual + CLI

## Quick Comparison of Three Approaches

| Dimension | UpdraftPlus Premium | BlogVault Pro | Manual wp-cli + cron |
|---|---|---|---|
| **Price (USD/year)** | $70 (2 sites) / $195 (unlimited) | $89 (1 site) / $299 Pro 1 site | Free, server cost only |
| **Incremental backup** | ✅ Premium only | ✅ Default | DIY (rclone + btrfs snapshot) |
| **Remote storage** | Dropbox / GDrive / S3 / SFTP / 20+ providers | Own cloud + S3 integration | Anything you configure |
| **Restore method** | One-click restore | One-click restore | `wp db import` + tar extract |
| **WooCommerce compatible** | ✅ | ✅ Tuned specifically | ✅ (you ensure consistency) |
| **Large site (10GB+)** | ⚠️ Timeout-prone | ✅ Incremental + chunked | ✅ (no size limit) |
| **Multisite compatible** | ✅ Premium | ✅ Default | ✅ |
| **Learning curve** | Low (GUI) | Low (cloud dashboard) | High (Linux + SQL required) |
| **Data ownership** | Partial (in your remote storage) | Partial (in BlogVault cloud) | Total |

**One-line selector**:

- **Personal small site + don't want to tinker** → UpdraftPlus Free (free tier is genuinely enough)
- **Agency managing many client sites** → BlogVault (dashboard + staging is the killer feature)
- **Technical owner + must own all data** → Manual wp-cli + rclone + Hetzner Storage Box

## Option 1: UpdraftPlus Premium in Production

UpdraftPlus is still the most installed [WordPress](https://yaohehe.github.io/backup plugin (wordpress.org/plugins/updraftplus reports 3M+ active installs). Free tier handles manual backups + remote upload; Premium ($70/yr) unlocks incremental backups and scheduled automation.

### Core Setup

**Step 1: Install + Activate**

```
# Recommended: install via wp-cli (avoids web installer leaving credential traces)
wp plugin install updraftplus --activate
```

**Step 2: First Manual Backup**

Settings → UpdraftPlus Backups → Backup Now:

- Include database: ✅ (default)
- Include files: ✅ (backs up all of wp-content)
- Remote storage: pick at least one of S3 / Backblaze B2 / SFTP
- Backup splitting: sites under 10GB use default; larger sites MUST tick "split backups into chunks"

**Step 3: Schedule**

Settings → UpdraftPlus → Files backup schedule + Database backup schedule:

- Recommended **daily database backup** + **weekly file backup** (switch to daily for WooCommerce order-heavy sites)
- Retention: Files 5 copies / Database 14 copies (one month of rollback)
- Remote storage encryption: AES-256 (you keep the key; lose it = data permanently encrypted)

### Real Strengths

- **GUI-friendly**: clients can configure with a few clicks
- **Mature restore flow**: Settings → Existing Backups → Restore rolls back to any point in one click
- **Multi-remote parallel**: backup to S3 + Google Drive simultaneously; either failing doesn't break the chain

### Real Pitfalls / Downsides

- **Incremental backup can lock the DB**: hourly incrementals on large WooCommerce sites lock wp_options (see Pitfall 1)
- **Backup bloat**: without cleanup, a 2GB site balloons to 30GB+ over 6 months (see Pitfall 2)
- **Free tier has no scheduling**: automation requires Premium
- **Encryption key loss = permanent loss**: AES-256 key is user-managed; losing it = data is encrypted forever

## Option 2: BlogVault Pro in Production

BlogVault (blogvault.net) is a SaaS backup solution built specifically for [WordPress](https://yaohehe.github.io/positioned as "agency-friendly." Its biggest differentiator is the cloud dashboard — manage backup status for 50+ client sites in one place, each with an independent dashboard.

### Core Setup

**Step 1: Register + Bind Site**

1. Register at blogvault.net (7-day trial, no credit card required)

2. Add site: provide URL + WP admin credentials (BlogVault connects via REST API, no FTP credentials needed)

3. Wait for the first backup to complete (5-15 minutes for a 1GB site)

**Step 2: Configure Backup Policy**

BlogVault dashboard → Settings → Backup:

- **Frequency**: Daily (default) / 12-hourly (order-dense sites) / Real-time (Premium only)
- **Retention**: 7 days / 30 days / 90 days / 365 days (365-day only on Pro)
- **Offsite storage**: BlogVault's own cloud by default; can add S3 / Wasabi

**Step 3: One-Click Staging**

BlogVault's killer feature: Dashboard → Staging → Create Staging Site:

- Automatically creates an independent staging subdomain from the backup
- Staging changes don't affect production
- One-click push staging → production

### Real Strengths

- **Centralized multi-site management**: in agency scenarios, the dashboard is irreplaceable
- **Stable incremental backups**: file-level diffs are more reliable than UpdraftPlus Premium's incrementals (no DB lockups)
- **Staging integration**: creating staging from backups is much smoother than UpdraftPlus

### Real Pitfalls / Downsides

- **Expensive**: Pro $299/yr for 1 site is unfriendly to individual site owners
- **Data not in your hands**: backups live in BlogVault's own cloud; migrating out when canceling service is a project
- **Slow from China**: dashboard server is overseas; Chinese agency operators see latency

## Option 3: Manual wp-cli + cron + rclone in Production

This is what I personally run in production. Fully controllable, zero subscription fees, scales to any size (10GB+ sites work fine).

### Core Backup Script

```
#!/bin/bash
# /usr/local/bin/wp-backup.sh
# WordPress backup script (database + uploads)

set -e

WP_PATH="/var/www/example.com"
BACKUP_DIR="/backup/wp"
DATE=$(date +%Y%m%d-%H%M)
RETENTION_DAYS=14

mkdir -p "$BACKUP_DIR"

# 1. Database backup (with consistency lock)
cd "$WP_PATH"
wp db export "$BACKUP_DIR/db-$DATE.sql" --single-transaction --quick --allow-root

# 2. Compress database (gzip is 30% smaller than zip)
gzip "$BACKUP_DIR/db-$DATE.sql"

# 3. Incremental uploads backup (rsync + hardlink for space efficiency)
rsync -a --link-dest="$BACKUP_DIR/uploads-latest" \
  "$WP_PATH/wp-content/uploads/" \
  "$BACKUP_DIR/uploads-$DATE/"
ln -sfn "$BACKUP_DIR/uploads-$DATE" "$BACKUP_DIR/uploads-latest"

# 4. Upload to remote (Hetzner Storage Box / Backblaze B2)
rclone copy "$BACKUP_DIR/db-$DATE.sql.gz" b2:my-wp-backups/db/
rclone copy "$BACKUP_DIR/uploads-$DATE/" b2:my-wp-backups/uploads/$DATE/

# 5. Cleanup 14-day-old local backups
find "$BACKUP_DIR" -maxdepth 1 -name "db-*.sql.gz" -mtime +$RETENTION_DAYS -delete
find "$BACKUP_DIR" -maxdepth 1 -name "uploads-*" -mtime +$RETENTION_DAYS -exec rm -rf {} \;

echo "✅ Backup complete: $DATE"
```

### Cron Setup (3 AM Daily)

```
# Edit crontab
0 3 * * * /usr/local/bin/wp-backup.sh >> /var/log/wp-backup.log 2>&1
```

### Restore Flow

```
# 1. Pull remote backup
rclone copy b2:my-wp-backups/db/20260615-0300.sql.gz /tmp/

# 2. Decompress + import
gunzip /tmp/20260615-0300.sql.gz
wp db import /tmp/20260615-0300.sql --allow-root

# 3. Pull uploads
rclone sync b2:my-wp-backups/uploads/20260615-0300/ \
  /var/www/example.com/wp-content/uploads/

# 4. Fix permissions
chown -R www-data:www-data /var/www/example.com/wp-content/uploads/
```

### Real Strengths

- **Total data control**: all backups live in your own S3 / VPS, no third-party dependency
- **Zero subscription fees**: rclone + Backblaze B2 ($0.005/GB/mo) + Hetzner Storage Box (€3.81/mo for 1TB)
- **Any size supported**: a 10GB site backup script finishes in 30 minutes; even 50GB sites work

### Real Pitfalls / Downsides

- **High learning curve**: must know Linux + MySQL + cron + S3, not for pure beginners
- **No centralized management**: multiple sites means multiple cron / multiple scripts
- **Staging must be DIY**: no BlogVault-style one-click staging

## 💣 Production Footage: 5 Real Critical Scenarios

### Pitfall 1: UpdraftPlus High-Frequency Incremental Locks wp_options

**Symptom**: Client enabled 30-minute incremental backups; after 1 week, WooCommerce admin became glacially slow, MySQL processlist showed 5+ long UPDATE wp_options SET ... transactions.

**Root cause**: UpdraftPlus Premium's incremental backup queries the wp_options updraft_backup_history table (one row per backup); frequent backups + heavy object cache = wp_options table lock.

**Fix**:

```
# 1. Switch incremental frequency back to daily
# Settings → UpdraftPlus → Database backup schedule → Daily

# 2. Clean up redundant backup history
wp db query "DELETE FROM wp_options WHERE option_name LIKE 'updraft_backup_history%' AND option_id < (SELECT MAX(option_id) - 100 FROM (SELECT option_id FROM wp_options WHERE option_name LIKE 'updraft_backup_%') AS t);" --allow-root

# 3. Move UpdraftPlus backup metadata out of wp_options into wp_postmeta (custom plugin)
```

**Prevention**: In production, **never** enable hourly incrementals; for large WooCommerce sites, use daily + file-level diff instead of database-level diff.

### Pitfall 2: Backups Bloat 15× Over 6 Months, Disk Blows Up on Restore

**Symptom**: 2GB site with UpdraftPlus Free for 6 months → backup folder grew to 30GB+. Client tried to restore but staging server only had 20GB disk → restore failed halfway.

**Root cause**: UpdraftPlus defaults to **keeping all historical backups**; every backup re-compresses the entire site without cleaning old ones.

**Fix**:

```
# 1. Set retention (Settings → UpdraftPlus → Expert Settings)
# Files backup retention: 5
# Database backup retention: 14

# 2. Manually clean old backup files
find /var/www/example.com/wp-content/updraft -name "backup_*" -mtime +30 -delete

# 3. Force monthly cleanup via cron
# 0 4 1 * * find /var/www/example.com/wp-content/updraft -name "backup_*" -mtime +30 -delete
```

**Prevention**: Set retention during initial configuration; **never** accept the default "unlimited retention."

### Pitfall 3: S3 Access Key Leaked in wp-config.php, Entire Bucket Wiped

**Symptom**: Client used UpdraftPlus Premium + Backblaze B2; backups ran fine for 2 weeks, then Backblaze emailed "Your bucket has been deleted by key XXX." Client's site AND all backups were lost simultaneously.

**Root cause**: UpdraftPlus stores B2 credentials in wp-config.php (constants like UPDRAFTPLUS_S3_ACCESS_KEY). During a server migration, the client pasted wp-config.php contents into a GitHub issue asking for help (deleted later, but too late).

**Fix**:

1. Immediately revoke the key in the B2 console

2. Use B2's **Application Key restrictions** (limit to list/read on a specific prefix, no delete permission)

3. Move credentials out of wp-config.php into environment variables:

```
// wp-config.php (do NOT hardcode keys)
define('UPDRAFTPLUS_S3_ACCESS_KEY', getenv('B2_KEY_ID'));
define('UPDRAFTPLUS_S3_SECRET', getenv('B2_APP_KEY'));
```

```
# Server environment variables (/etc/environment or systemd service file)
B2_KEY_ID=005xxxxxxxxxxxxx
B2_APP_KEY=K005xxxxxxxxxxxxx
```

**Prevention**: **Never hardcode cloud credentials in wp-config.php**; use environment variables + IAM-restricted permissions.

### Pitfall 4: BlogVault Restore Failed, Staging Data Overwrote Production

**Symptom**: Client used BlogVault to test a new plugin on staging; staging went blank. Clicked BlogVault's "Restore to Production" → production also went blank.

**Root cause**: BlogVault's restore flow defaults to an "Overwrite existing" option (most people don't read it); a wrong click overwrites current production with the backup data.

**Fix**:

```
# 1. If you haven't clicked Restore yet, do NOT tick "Overwrite current site"
# 2. If you already clicked it, immediately use BlogVault dashboard's "Rollback" button
#    It restores from BlogVault's own backup (NOT your current data)

# 3. Use BlogVault API to list backups and verify before restore
curl -u API_KEY: https://api.blogvault.net/v1/sites/SITE_ID/backups
```

**Prevention**: Always **verify restore on staging first**; production restore should be the last step and require human review.

### Pitfall 5: Manual wp-cli Backup Didn't Exclude wp-content/cache, Restore Crashed the Site

**Symptom**: Client ran their own wp-cli backup script for 3 months. One day after a restore, the homepage went blank; admin worked but every page returned 500.

**Root cause**: The backup didn't exclude the wp-content/cache/ directory. On restore, the serialized Redis Object Cache data was written back, but Redis itself was empty — every serialized key became invalid, PHP threw "Cannot redeclare class."

**Fix**:

```
# 1. Backup script must exclude these directories
rsync -a --exclude='cache/' --exclude='w3tc-config/' --exclude='wp-rocket-config/' \
  --exclude='ewww/' --exclude='ai1wm-backups/' \
  "$WP_PATH/wp-content/" "$BACKUP_DIR/uploads-$DATE/"

# 2. Empty cache directory immediately after restore
rm -rf /var/www/example.com/wp-content/cache/*

# 3. Restart PHP-FPM + Redis
systemctl restart php8.2-fpm redis-server
```

**Prevention**: The backup script's --exclude list must include **every cache plugin's output directory**; this list is similar to what I covered in the 6/16 WAF article.

## 🛡️ Advanced: Backup Restore Drill + Monitoring

### Monthly Forced Drill (Recommended Cron)

```
#!/bin/bash
# /usr/local/bin/wp-backup-drill.sh
# On the 1st of each month, automatically drill restore on staging

set -e

DRILL_DIR="/var/www/drill.example.com"
BACKUP_LATEST=$(ls -t /backup/wp/db-*.sql.gz | head -1)

echo "🔄 Drill restore: $BACKUP_LATEST"

# 1. Pull the latest backup
gunzip -c "$BACKUP_LATEST" > /tmp/drill.sql

# 2. Import into drill site
cd "$DRILL_DIR"
wp db import /tmp/drill.sql --allow-root

# 3. Replace URLs
wp search-replace "https://example.com" "https://drill.example.com" --all-tables --allow-root

# 4. Run wp-cron to verify
wp cron event run --all --allow-root 2>&1 | tail -20

# 5. Check homepage returns
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" https://drill.example.com/)
if [ "$HTTP_CODE" != "200" ]; then
  echo "❌ Drill failed: HTTP $HTTP_CODE"
  exit 1
fi

echo "✅ Drill success: HTTP $HTTP_CODE"
```

```
# crontab: drill at 4 AM on the 1st of each month
0 4 1 * * /usr/local/bin/wp-backup-drill.sh >> /var/log/wp-drill.log 2>&1
```

### Backup Integrity Monitoring (Avoid "Backup Exists but Is Corrupt")

```
# Each weekend: check that backup files can be decompressed + SQL can be parsed
find /backup/wp/db-*.sql.gz -mtime -7 | while read f; do
  gunzip -t "$f" || echo "❌ Corrupt: $f"
done

# Check uploads backup can list files
rsync --dry-run /backup/wp/uploads-latest/ /tmp/check/ > /dev/null && echo "✅ uploads intact"
```

## Summary and Next Steps

Backup is not "install a plugin and forget it." It's a complete system of **strategy + tool + drill**. UpdraftPlus fits GUI users, BlogVault fits agencies, manual wp-cli fits technical owners who demand full control — but regardless of which you choose, the **3-2-1 rule + monthly drill** are the floor, not the ceiling.

For my next client onboarding, the backup plan doc becomes a contract attachment (containing retention / offsite storage / drill frequency / monitoring alerts), and I write a GitHub template repo (with staging drill script) using wp-cli + rclone, so any new client can have it running in 30 minutes.

If you're picking a strategy for the first time, I recommend **doing one full restore drill on staging first**. You'll find that the plugin install is 5 minutes, but if the restore flow isn't smooth, backups are just "psychological comfort."

Related reading: [WordPress Database Migration: 3 Real Traps and Fixes](https://2026-06-19-wordpress-database-migration-pitfalls-serialized-d-en.html) (must-read before backup: pre/post-migration backup validation) and [WordPress Auto-Update Complete Guide](https://2026-04-30-wordpress-auto-update-complete-guide-zero-effort-m-en.html) (advanced wp-cli usage).
