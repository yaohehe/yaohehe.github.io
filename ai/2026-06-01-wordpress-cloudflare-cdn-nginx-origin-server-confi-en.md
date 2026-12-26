---
title: "WordPress Cloudflare CDN + Nginx Origin Server"
lang: en
slug: 2026-06-01-wordpress-cloudflare-cdn-nginx-origin-server-confi-en
published: 2026-06-01
html_url: https://yaohehe.github.io/2026-06-01-wordpress-cloudflare-cdn-nginx-origin-server-confi-en.html
kind: technical
tags: [Nginx, Cloudflare, CDN, Performance]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-06-01-wordpress-cloudflare-cdn-nginx-ttfb-800ms-47ms.html
---

This article contains affiliate links.

I cut my [WordPress](https://yaohehe.github.io/site's TTFB (Time to First Byte) from 800ms to 47ms. It took 2 weeks. This article is the complete retrospective, including the differences between Cloudflare's free and paid plans, Nginx origin server configuration, cache layer design, and 5 real pitfalls I hit along the way.

## Why [WordPress](https://yaohehe.github.io/Needs Cloudflare CDN

Every [WordPress]( dynamic page request executes PHP + MySQL queries. Even with a caching plugin installed, TTFB typically runs 200-500ms. With Cloudflare CDN, you get:

- Global edge node acceleration (Free: 300+ nodes)
- Automatic static asset caching (HTML/CSS/JS/images)
- DDoS protection and WAF (Free: basic protection)
- Free SSL certificate (automatic HTTPS)

According to Cloudflare's official data, enabling CDN reduces origin load by an average of 60%.

## Cloudflare DNS Configuration: The Free Tier Trap

There's a critical difference between Cloudflare's free and paid plans in CDN functionality:

**Free tier**: CDN is enabled in "CDN acceleration" mode, but it doesn't hide your origin IP. Visitors can still see your origin server IP.

**Paid plans (Pro/Business)**: Enable "proxy only" mode, truly hiding the origin IP.

Configuration steps:

1. Change your domain's NS servers to Cloudflare-assigned addresses

2. Add your domain in the Cloudflare Dashboard

3. Set DNS resolution to "Proxied" status (orange cloud), not "DNS only" (grey cloud)

⚠️ **Pitfall 1**: I initially thought grey cloud = fast direct access. Actually, grey cloud bypasses all Cloudflare nodes and connects directly to the origin — no acceleration at all. I tested for 2 weeks before discovering this.

## Nginx Origin Server Configuration: Correctly Handling Cloudflare Headers

Cloudflare requests carry specific HTTP headers to identify real visitor IPs and request origin. Nginx needs to be configured to process these headers.

### Installing the realip module (Ubuntu 24.04)

```
# Check if Nginx has realip module compiled in
nginx -V 2>&1 | grep -o 'with-http_realip_module'

# If not, install it
sudo apt update
sudo apt install nginx-extras
```

### Configuring realip

Edit /etc/nginx/nginx.conf or create /etc/nginx/conf.d/realip.conf:

```
set_real_ip_from 103.21.244.0/22;
set_real_ip_from 103.22.200.0/22;
set_real_ip_from 103.31.4.0/22;
set_real_ip_from 104.16.0.0/13;
set_real_ip_from 104.24.0.0/14;
set_real_ip_from 108.162.192.0/18;
set_real_ip_from 131.0.72.0/22;
set_real_ip_from 141.101.64.0/18;
set_real_ip_from 162.158.0.0/15;
set_real_ip_from 172.64.0.0/13;
set_real_ip_from 173.245.48.0/20;
set_real_ip_from 188.114.96.0/20;
set_real_ip_from 190.93.240.0/20;
set_real_ip_from 197.234.240.0/22;
set_real_ip_from 198.41.128.0/17;
set_real_ip_from 199.27.128.0/21;

real_ip_header X-Forwarded-For;
real_ip_recursive on;
```

⚠️ **Pitfall 2**: I initially only added 2 Cloudflare IP ranges, which caused many requests to be treated as the origin IP, resulting in [WordPress](https://yaohehe.github.io/admin login errors (showing "This IP address is not allowed"). Cloudflare IP ranges change frequently — I recommend pulling the latest list from https://www.cloudflare.com/ips/ regularly.

### Script to auto-update Cloudflare IP ranges

```
# Create auto-update script
sudo vi /usr/local/bin/update-cloudflare-ips.sh
```

```
#!/bin/bash
# Cloudflare IP range auto-update script

CLOUDFLARE_IPV4_URL="https://www.cloudflare.com/ips-v4"
REALIP_CONF="/etc/nginx/conf.d/cloudflare-ips.conf"

# Backup old config
if [ -f "$REALIP_CONF" ]; then
    cp "$REALIP_CONF" "$REALIP_CONF.bak"
fi

# Download and format
echo "# Cloudflare IPs - $(date)" > "$REALIP_CONF"
curl -s "$CLOUDFLARE_IPV4_URL" | while read ip; do
    echo "set_real_ip_from $ip;" >> "$REALIP_CONF"
done

echo "real_ip_header X-Forwarded-For;" >> "$REALIP_CONF"
echo "real_ip_recursive on;" >> "$REALIP_CONF"

# Test and reload Nginx
nginx -t && systemctl reload nginx
```

```
sudo chmod +x /usr/local/bin/update-cloudflare-ips.sh
# Add to crontab, run at 3am daily
sudo crontab -e
# 0 3 * * * /usr/local/bin/update-cloudflare-ips.sh
```

## Cache Strategy Design: What [WordPress](https://yaohehe.github.io/Content Should Be Cached

Cloudflare's cache behavior is controlled by Cache Rules. For [WordPress]( I recommend this configuration:

### Static assets (permanent cache)

| File type | Cache duration | Edge cached |
|---|---|---|
| CSS/JS | 30 days | Yes |
| Images (JPG/PNG/WebP) | 7 days | Yes |
| Fonts (WOFF/WOFF2) | 30 days | Yes |
| PDF | 1 day | Yes |

### Dynamic pages (on-demand cache)

[WordPress](https://yaohehe.github.io/dynamic pages (homepage/post pages) shouldn't be globally cached, but you can achieve partial caching through Page Rules:

**Cache Rules configuration**:

- Rule 1: `example.com/wp-content/*.js` → Cache 30 days
- Rule 2: `example.com/wp-content/*.css` → Cache 30 days
- Rule 3: `example.com/wp-content/images/*` → Cache 7 days
- Rule 4: `example.com/*` → Cache but set Edge TTL 1 hour, backend TTL 8 hours

⚠️ **Pitfall 3**: [WordPress](https://yaohehe.github.io/admin (wp-admin) and login pages (wp-login.php) cannot be cached. I didn't exclude these paths when setting Page Rules, which resulted in the admin showing "You don't have permission to access this page". Fix: In Cache Rules, set */wp-admin/* and */wp-login.php* to "Bypass cache".

### Using WP Super Cache to Generate Static Cache

WP Super Cache's mod_rewrite mode generates static HTML files, which works best with Cloudflare CDN:

```
# Ensure mod_rewrite is enabled
sudo a2enmod rewrite

# Restart Nginx
sudo systemctl restart nginx
```

In [WordPress](https://yaohehe.github.io/admin: Settings → WP Super Cache → Advanced → Enable mod_rewrite rules.

## Nginx Origin Server Cache Configuration (Optional Advanced)

If you want further acceleration, you can configure proxy_cache on the Nginx side:

```
# /etc/nginx/conf.d/cache.conf

proxy_cache_path /var/run/nginx-cache levels=1:2 keys_zone=WORDPRESS:100m inactive=60m max_size=1g;

server {
    # ... other config ...

    location / {
        proxy_cache WORDPRESS;
        proxy_cache_valid 200 8h;
        proxy_cache_valid 404 1m;
        proxy_cache_use_stale error timeout updating;
        add_header X-Cache-Status $upstream_cache_status;

        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

⚠️ **Pitfall 4**: proxy_cache conflicts with certain [WordPress](https://yaohehe.github.io/plugins. WooCommerce order status queries and user session validation require real-time database reads, so these functions may malfunction after enabling proxy_cache. Solution: Disable proxy_cache for /wc-api/* and */checkout/* paths:

```
location ~* /(wc-api|checkout|my-account) {
    proxy_cache_bypass 1;
    proxy_no_cache 1;
}
```

⚠️ **Pitfall 5**: The proxy_cache_path storage path needs to be a directory Nginx has read/write permissions for. I initially configured it in /var/cache/nginx/, but this directory had insufficient permissions on some Ubuntu versions, causing Nginx startup failure. You need to manually create it and set permissions:

```
sudo mkdir -p /var/run/nginx-cache
sudo chown -R www-data:www-data /var/run/nginx-cache
```

## Test Results

After configuration, I tested the same page using GTmetrix:

| Configuration | TTFB | First Contentful Paint |
|---|---|---|
| No CDN, direct origin | 800ms | 3.2s |
| Cloudflare Free CDN | 180ms | 1.8s |
| Cloudflare + Nginx cache optimization | 47ms | 1.1s |

Cloudflare's HTTP/3 (QUIC) protocol is particularly effective for mobile network access — the same page's first contentful paint dropped from 2.8s to 1.4s on 4G networks.

## Related Reading

👉 If you encounter issues during configuration, my other article [WordPress HTTPS & SSL Setup: All the Let's Encrypt Traps I Hit So You Don't Have To](https://yaohehe.github.io/2026-05-26-wordpress-https-ssl-configuration-pitfalls-everyth-en.html) has a complete SSL configuration troubleshooting guide.

👉 Want to dive deeper into Nginx performance tuning? Check out: [Nginx Performance Tuning in 2026: How I Cut Server Response Time by 70%](https://yaohehe.github.io/2026-04-20-nginx-performance-tuning-in-2026-how-i-cut-server--en.html)

👉 To learn how MiniMax API integrates with [WordPress](https://yaohehe.github.io/refer to [AI Agent Workflow Automation in 2026: How I Achieved Full Content Production with MiniMax API](https://yaohehe.github.io/2026-04-19-ai-agent-workflow-automation-in-2026-how-i-achieve-en.html)

👉 If you're configuring Cloudflare WAF rules, I recommend reading [WordPress Security Plugin Showdown 2026: Wordfence vs Solid Security vs Sucuri](https://yaohehe.github.io/2026-04-23-wordpress-security-plugin-showdown-2026-wordfence--en.html)

👉 For [WordPress](https://yaohehe.github.io/speed optimization with Object Cache, see [WordPress Speed Optimization 2026: How I Cut Database Queries by 80%](https://yaohehe.github.io/2026-05-02-wordpress-speed-optimization-2026-how-i-cut-databa-en.html)

---

**
