---
title: "WordPress Multisite 2026 Complete Setup and Operations"
lang: en
slug: 2026-06-25-wordpress-multisite-2026-complete-setup-and-operat-en
published: 2026-06-25
html_url: https://yaohehe.github.io/2026-06-25-wordpress-multisite-2026-complete-setup-and-operat-en.html
kind: technical
tags: [Multisite, DevOps, Configuration, 2026, Web Hosting]
has_affiliate_links: true
---

[WordPress](https://yaohehe.github.io/7.x is the stable workhorse of 2026, and Multisite remains the go-to enterprise solution for managing multiple sub-sites under one installation. But the path from single site to Multisite is paved with 5 specific traps that can take your entire network down with 502 errors or access denials.

This is a real operations复盘 based on my actual experience. Each pitfall includes the exact error message, root cause analysis, and a copy-paste solution. After reading you'll understand: the fundamental difference between Multisite subdirectory vs subdomain mode, how to avoid Nginx rewrite configuration traps, and how to properly configure wildcard SSL certificates with domain mapping.

## [WordPress]( Multisite Two Modes: Subdirectory vs Subdomain

Before enabling Multisite, you must understand the SUBDOMAIN_INSTALL constant — pick wrong here and migration later costs triple.

### Subdirectory Mode (SUBDOMAIN_INSTALL = false)

Site structure: example.com/site1/, example.com/site2/

Pros: No extra DNS config needed, no SSL certificate issues, great for content sub-sites

Cons: URLs less clean, not ideal for brand-separated scenarios

### Subdomain Mode (SUBDOMAIN_INSTALL = true)

Site structure: site1.example.com, site2.example.com

Pros: Clean URLs, ideal for multi-brand/multi-client isolation

Cons: Requires wildcard SSL certificate, DNS must have wildcard record configured

**My decision framework**: Subdirectory for internal projects, subdomain for client-facing services needing brand isolation. In 2026, Let's Encrypt free wildcard certificates have matured — subdomain mode is no longer a headache.

## 🛠️ Step 1: Pre-work Before Enabling Multisite

### Environment Requirements

- [WordPress](https://yaohehe.github.io/7.x (current active version, released 2026-05-20)
- PHP 8.1+ (network admin pages require it)
- An existing working single-site [WordPress](https://yaohehe.github.io/installation

### Backup! Non-negotiable!

```
# Database backup (all sub-sites share the same DB)
wp db export backup_$(date +%Y%m%d).sql

# wp-content directory backup
rsync -av /var/www/html/wp-content/ /backup/wp-content_$(date +%Y%m%d)/
```

**Lesson learned**: My first Multisite enable had no full backup. The wp_options table got rewritten and all three sub-sites lost their settings. Recovery took 6 hours.

## 💣 Pitfall 1: SUBDOMAIN_INSTALL Constant in Wrong Position in wp-config.php

### Error Message

After enabling Multisite, accessing sub-site admin shows: "Sorry, you are not allowed to access this page."

### Root Cause

SUBDOMAIN_INSTALL must be defined AFTER WP_MULTISITE and BEFORE wp-settings.php is loaded. Wrong example:

```
// ❌ Wrong order: SUBDOMAIN_INSTALL before wp-settings.php
define('SUBDOMAIN_INSTALL', true);
define('WP_MULTISITE', true);
require __DIR__ . '/wp-settings.php';
```

Correct order:

```
// ✅ Correct order: WP_MULTISITE first, then SUBDOMAIN_INSTALL
define('WP_MULTISITE', true);
define('MULTISITE', true);
define('SUBDOMAIN_INSTALL', true);
define('DOMAIN_CURRENT_SITE', 'example.com');
define('PATH_CURRENT_SITE', '/');
define('SITE_ID_CURRENT_SITE', 1);
define('BLOG_ID_CURRENT_SITE', 1);
require __DIR__ . '/wp-settings.php';
```

### Solution

Edit wp-config.php, verify constant order. My rule of thumb — grep it:

```
grep -n "WP_MULTISITE\|SUBDOMAIN_INSTALL\|wp-settings" /var/www/html/wp-config.php
```

Confirm: line number of WP_MULTISITE < line number of SUBDOMAIN_INSTALL < line number of wp-settings.php.

## 💣 Pitfall 2: Nginx Wildcard DNS Not Configured for Subdomain Mode

### Error Message

Newly created sub-sites return "Welcome to nginx" default page instead of the [WordPress](https://yaohehe.github.io/site.

### Root Cause

In subdomain mode, Nginx must have wildcard DNS resolution:

```
# ❌ Wrong: only configured for www.example.com
server_name www.example.com;

# ✅ Correct: wildcard
server_name example.com *.example.com;
```

### Solution

```
# 1. Verify DNS has wildcard record
dig *.example.com +short
# Should return server IP

# 2. Nginx configuration
sudo nano /etc/nginx/sites-available/example.com

# Add *.yourdomain.com to server_name line
server_name example.com *.yourdomain.com;

# 3. Test and reload
sudo nginx -t && sudo systemctl reload nginx
```

**My war story**: My DNS provider (Aliyun) doesn't enable wildcard records by default — needed a separate quota request. The 2-hour wait made me think my Nginx config was wrong, so I reinstalled Nginx three times — pure wasted effort.

## 💣 Pitfall 3: Subdomain Mode Requires Wildcard SSL Certificate — Manual Config Is Error-Prone

### Error Message

Chrome shows "SSL_ERROR_RX_RECORD_TOO_LONG" or sub-sites display "Your connection is not private."

### Root Cause

Let's Encrypt wildcard certificates require DNS-01 challenge verification, not HTTP-01. Wrong command:

```
# ❌ Wrong: wildcard certs cannot use --standalone
certbot certonly --standalone -d "*.example.com" -d example.com
```

Correct command (DNS-01 challenge, Aliyun DNS example):

```
# ✅ Using DNS-01 challenge
certbot certonly \
  --manual \
  --preferred-challenges=dns \
  --email admin@example.com \
  --server "https://acme-v02.api.letsencrypt.org/directory" \
  --domains "*.example.com,example.com"

# Follow prompts to add TXT record in Aliyun DNS console
# Wait for propagation, press Enter to continue

# Certs generated at /etc/letsencrypt/live/example.com/fullchain.pem
```

### Nginx SSL Configuration

```
server {
    listen 443 ssl http2;
    server_name example.com *.example.com;

    ssl_certificate /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256;
    ssl_prefer_server_ciphers off;
}

# HTTP to HTTPS redirect
server {
    listen 80;
    server_name example.com *.example.com;
    return 301 https://$host$request_uri;
}
```

## 💣 Pitfall 4: Sub-site Media Upload Permission Issues

### Error Message

Uploading images in sub-sites fails: "Unable to create directory wp-content/uploads/2026/06. Is its parent directory writable by the server?"

### Root Cause

In Multisite mode, the uploads directory structure changes from wp-content/uploads/ to wp-content/uploads/sites/N/ (N = sub-site ID). The directory must be writable by the web server user (usually www-data).

### Solution

```
# 1. Create uploads directory structure
mkdir -p /var/www/html/wp-content/uploads/sites

# 2. Set ownership (Ubuntu/Debian = www-data, CentOS = apache)
chown -R www-data:www-data /var/www/html/wp-content/uploads/sites

# 3. Set permissions (755 for dirs, 644 for files)
find /var/www/html/wp-content/uploads/sites -type d -exec chmod 755 {} \;
find /var/www/html/wp-content/uploads/sites -type f -exec chmod 644 {} \;

# 4. Verify wp-config.php has correct UPLOADBLOGSDIR
grep "UPLOADBLOGSDIR" /var/www/html/wp-config.php || echo "define('UPLOADBLOGSDIR', 'wp-content/uploads');" >> /var/www/html/wp-config.php
```

**My workflow**: Upload a test image immediately after creating a new sub-site, before content team fills it with posts and discovers the permission issue.

## 💣 Pitfall 5: Network Admin Access Lost for Super Admin

### Error Message

Super Admin account cannot access Network Admin, error: "Sorry, you are not allowed to access this page."

### Root Cause

Corrupted wp_capabilities usermeta format or wp_sitemeta table data damage.

```
-- Check if current user is super admin
SELECT * FROM wp_users WHERE user_login = 'your_admin_username';
-- Note the user_id

SELECT * FROM wp_usermeta WHERE user_id = [your_user_id] AND meta_key LIKE '%capabilities%';
-- Normal should be a:1:{s:13:"administrator";b:1;} or a:1:{s:16:"superadmin";b:1;}
```

### Solution

```
-- Fix super admin permissions
UPDATE wp_usermeta
SET meta_value = 'a:1:{s:13:"administrator";b:1;s:16:"superadmin";b:1;}'
WHERE user_id = [your_user_id]
AND meta_key = 'wp_capabilities';

-- Flush WordPress capability cache (temporarily add to wp-config.php)
-- define('REPEAT_ALL_TESTS', true); visit any page, then remove
```

More aggressive fix (not recommended but sometimes necessary):

```
# Reset super admin via WP-CLI
wp super-admin list
wp super-admin add your_admin_username
```

## Complete wp-config.php Multisite Configuration Template

Here's my battle-tested optimal template after multiple pitfalls:

```
/* Multisite Configuration */
define('WP_MULTISITE', true);
define('MULTISITE', true);
define('SUBDOMAIN_INSTALL', true);  // false for subdirectory mode
define('DOMAIN_CURRENT_SITE', 'example.com');
define('PATH_CURRENT_SITE', '/');
define('SITE_ID_CURRENT_SITE', 1);
define('BLOG_ID_CURRENT_SITE', 1);

/* Fix uploads directory for sub-sites */
define('UPLOADBLOGSDIR', 'wp-content/uploads');

/* Disable file editing (security hardening) */
define('DISALLOW_FILE_EDIT', true);
define('DISALLOW_FILE_MODS', false);  // Allow plugin/theme updates for easier ops

/* Memory limit */
define('WP_MEMORY_LIMIT', '256M');
define('WP_MAX_MEMORY_LIMIT', '512M');

require __DIR__ . '/wp-settings.php';
```

## Multisite Daily Operations Command Cheat Sheet

```
# List all sub-sites
wp site list

# Create new sub-site (subdomain mode)
wp site create --slug=new-site --title="New Site" --email=admin@example.com

# Activate super admin
wp super-admin add username

# Deactivate sub-site (data preserved)
wp site deactivate site_id

# Network-wide plugin update (Network Admin or CLI)
wp plugin update --network --all

# Full network backup (all sub-sites)
wp db export network_backup_$(date +%Y%m%d).sql
rsync -av /var/www/html/ /backup/wordpress_$(date +%Y%m%d)/
```

## Summary

[WordPress](https://yaohehe.github.io/Multisite 5 pitfalls ranked by likelihood:

1. **SUBDOMAIN_INSTALL constant order** (highest probability — every newcomer hits this)

2. **Wildcard DNS not configured** (unavoidable in subdomain mode, DNS provider limitations)

3. **Wildcard SSL certificate misconfiguration** (Let's Encrypt DNS-01 is much more complex than HTTP-01)

4. **uploads directory permissions** (test uploads immediately after creating new sub-site)

5. **Network Admin access lost** (most common during data corruption or upgrades)

In 2026, Multisite is mature and stable. Avoid these 5 pitfalls and scaling from single site to multi-site cluster is straightforward. I recommend running through the full process in a staging environment first, confirming you can reproduce all 5 pitfall errors, before touching production.

---

**Related Reading**:
