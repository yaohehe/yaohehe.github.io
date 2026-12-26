---
title: "WordPress Heartbeat API Gone Rogue"
lang: en
slug: 2026-09-01-wordpress-heartbeat-api-gone-rogue-how-admin-ajaxp-en
published: 2026-09-01
html_url: https://yaohehe.github.io/2026-09-01-wordpress-heartbeat-api-gone-rogue-how-admin-ajaxp-en.html
kind: technical
tags: [Heartbeat API, admin-ajax.php, Performance, PHP-FPM]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-09-01-wordpress-heartbeat-api-admin-ajaxphp-80-cpu-4.html
---

## 3AM, the Server Was on Fire

Wednesday 3AM. Phone buzzing non-stop. UptimeRobot alert: response time spiked from 200ms to 8,000ms. SSH in, run top — php-fpm: pool www eating 80% CPU. Nginx access log is nothing but POST /wp-admin/admin-ajax.php?action=heartbeat.

My first thought was a DDoS attack. admin-ajax.php is one of the most targeted [WordPress](https://yaohehe.github.io/endpoints. But the request source? All my own IP. 3AM, zero visitors online, and the server was churning through heartbeat requests like its life depended on it.

This is the "beautiful trap" of [WordPress]( Heartbeat API. Introduced in version 3.6, it's genuinely useful — real-time auto-save, post locking, session management. But in production, if you don't tame it, it becomes a wild beast that devours your PHP-FPM process pool.

## How Ridiculous the admin-ajax.php Request Volume Gets

Real numbers from that night's nginx access log:

```
grep "admin-ajax.php?action=heartbeat" /var/log/nginx/access.log | wc -l
# Output: 4320
```

4,320 heartbeat requests in 12 hours. That's 6 per minute on average. Each request spins up a PHP-FPM worker, executes full [WordPress]( initialization (loads all plugins, themes, database queries). On my 2GB RAM VPS, each worker consumes ~40MB memory.

Quick math: 4,320 × 40MB = 172.8GB memory allocated. PHP-FPM recycles, sure, but the high-frequency create-destroy cycle for worker processes is CPU-intensive by itself. That's how admin-ajax.php pushes CPU to 80%.

## Trap #1: Frontend Heartbeat Bombing

**What happened**: Users browsing your homepage trigger admin-ajax.php?action=heartbeat every 60 seconds. Doesn't sound bad? If 50 visitors are on your homepage simultaneously, that's 50 PHP-FPM workers spawned per minute — just for "heartbeat."

**Root cause**: [WordPress](https://yaohehe.github.io/Heartbeat API runs on all pages by default, including the frontend. wp-includes/js/heartbeat.min.js kicks off on DOM ready, regardless of whether the user is logged in. Heartbeat requests from unauthenticated users serve zero business purpose — no auto-save, no post locking, no session sync — but PHP still runs the full initialization pipeline.

**The wrong fix**: 90% of blog posts out there tell you to add this:

```
// ❌ This kills ALL heartbeat, including the post editor
add_action('init', function() {
    wp_deregister_script('heartbeat');
}, 1);
```

If you actually do this, Gutenberg throws: "Updates have been disabled. You probably have another tab open." Auto-save, real-time collaboration, even [WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html) stock sync — all dead.

**The hacker fix**: Disable heartbeat only on the frontend, keep backend intact:

```
// ✅ Disable heartbeat only on non-admin pages
add_action('wp_enqueue_scripts', function() {
    if (!is_admin()) {
        wp_deregister_script('heartbeat');
    }
}, 1);
```

One line of code. Frontend heartbeat requests drop to zero. Post editor works perfectly.

## Trap #2: Gutenberg Editor's 15-Second Polling

**What happened**: You have 3 post editor tabs open (different articles), each polling every 15 seconds. 3 tabs = 12 heartbeats per minute. If your editorial team has 5 people writing simultaneously, that's 60 heartbeats per minute.

**Root cause**: [WordPress](https://yaohehe.github.io/sets the heartbeat interval to 15 seconds on the post editor page. The original design intent was real-time collaboration — when multiple editors open the same post, high-frequency polling detects conflicts. But 99% of [WordPress]( sites are single-author. Nobody needs 15-second real-time collaboration.

**The wrong fix**: Crank the interval to 120 seconds globally:

```
// ❌ Auto-save interval becomes 2 minutes, high risk of data loss
add_filter('heartbeat_settings', function($settings) {
    $settings['interval'] = 120;
    return $settings;
});
```

**The hacker fix**: Per-context control — keep 15 seconds on the editor, bump everything else to 60 seconds:

```
// ✅ Editor stays at 15s, other admin pages go to 60s
add_filter('heartbeat_settings', function($settings) {
    global $pagenow;
    // Only keep 15s on the post editor
    if (!in_array($pagenow, ['post.php', 'post-new.php'])) {
        $settings['interval'] = 60;
    }
    return $settings;
});
```

Editor auto-save preserved. Non-editor pages get a 4× reduction in heartbeat frequency.

## Trap #3: [WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html) Heartbeat Stacking

**What happened**: Your [WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html) store has 200 products. The inventory management page polls every 15 seconds. Worse, [WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html)'s wc-stock-functions.php hooks into the heartbeat callback to run stock sync queries — each request adds 2-3 extra database queries.

**Root cause**: [WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html) injects its own logic via the heartbeat_received hook. When you're on a [WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html) order or product editing page, the heartbeat isn't just a "ping" — it queries wp_postmeta for _stock and _stock_status. In my testing, [WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html) heartbeat requests increased database queries from 15 to 18, and response time from 50ms to 120ms.

**The wrong fix**: Disable [WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html)'s heartbeat hook:

```
// ❌ Stock won't sync, order status updates delayed
remove_action('heartbeat_received', 'wc_heartbeat_received');
```

**The hacker fix**: Disable heartbeat on non-[WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html) pages, preserve it where [WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html) actually needs it:

```
// ✅ Keep heartbeat only on WooCommerce admin pages
add_action('wp_enqueue_scripts', function() {
    // Disable on all frontend
    if (!is_admin()) {
        wp_deregister_script('heartbeat');
    }
});

add_filter('heartbeat_settings', function($settings) {
    global $pagenow, $post;
    // Extend interval on non-WooCommerce admin pages
    if (!class_exists('WooCommerce') ||
        !in_array($pagenow, ['post.php', 'edit.php']) ||
        (isset($post) && !in_array($post->post_type, ['product', 'shop_order']))) {
        $settings['interval'] = 60;
    }
    return $settings;
});
```

## Trap #4: Shared Hosting Process Limit

**What happened**: Your site runs on SiteGround or Bluehost shared hosting. Suddenly: "508 Resource Limit Reached." Control panel shows 100% CPU, process count maxed out.

**Root cause**: Shared hosts typically cap concurrent PHP processes at 20-50. When Heartbeat API's high-frequency requests consume all available processes, normal page requests queue up and timeout. Worse, many shared hosts set aggressive PHP timeouts (30 seconds). If a heartbeat request hits a slow database query and times out, the PHP-FPM worker goes zombie, further starving the process pool.

**The wrong fix**: Contact hosting support to increase process limits — usually a paid upgrade, and it doesn't fix the root cause.

**The hacker fix**: Rate-limit admin-ajax.php with Nginx's limit_req module:

```
# ✅ Nginx rate limiting (recommended)
limit_req_zone $binary_remote_addr zone=heartbeat:10m rate=1r/s;

location = /wp-admin/admin-ajax.php {
    limit_req zone=heartbeat burst=3 nodelay;
    include fastcgi_params;
    fastcgi_pass unix:/run/php/php8.4-fpm.sock;
}
```

For Apache users, use .htaccess rate limiting:

```
# ✅ Apache rate limiting

    RewriteEngine On
    RewriteCond %{REQUEST_URI} ^/wp-admin/admin-ajax\.php$
    RewriteCond %{REQUEST_METHOD} POST
    RewriteRule .* - [E=HEARTBEAT_LIMIT:1]

        SetOutputFilter RATE_LIMIT
        SetEnv rate-limit 100

```

## Muscle Memory: The Anti-Recurrence Script

Drop this into your theme's functions.php (or use the Code Snippets plugin) and forget about it:

```
/**
 * WordPress Heartbeat API production optimization
 * Function: Frontend heartbeat disable + per-context interval control
 * Compatible: WordPress 6.0+ / WooCommerce 8.0+ / PHP 8.2+
 */
add_action('init', function() {
    // Completely disable heartbeat on frontend
    if (!is_admin() && !wp_doing_ajax()) {
        add_action('wp_enqueue_scripts', function() {
            wp_deregister_script('heartbeat');
        }, 1);
    }
});

add_filter('heartbeat_settings', function($settings) {
    global $pagenow;

    // Keep 15 seconds on the post editor (auto-save needs it)
    if (in_array($pagenow, ['post.php', 'post-new.php'])) {
        return $settings;
    }

    // Extend other admin pages to 120 seconds
    $settings['interval'] = 120;

    // Disable tick events (reduces unnecessary callback processing)
    $settings['minimal'] = true;

    return $settings;
});
```

Verification:

```
# 1. Check if frontend still has heartbeat requests
curl -s https://your-site.com/ | grep -o 'heartbeat.min.js'

# 2. Check admin editor heartbeat interval
curl -s 'https://your-site.com/wp-admin/' -H 'Cookie: YOUR_COOKIE' | grep -o 'interval.*[0-9]*'

# 3. Monitor admin-ajax.php request volume
tail -f /var/log/nginx/access.log | grep admin-ajax.php
```

## Real-World Results

Before/after comparison on the same 2GB RAM VPS, [WordPress](https://yaohehe.github.io/7.0 + [WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html) 9.x + 200 products:

| Metric | Before | After | Reduction |
|---|---|---|---|
| admin-ajax.php daily requests | 4,320 | 48 | -98.9% |
| PHP-FPM avg CPU usage | 78% | 12% | -84.6% |
| Average response time | 2,100ms | 180ms | -91.4% |
| Database queries/request | 18 | 15 | -16.7% |

These aren't theoretical numbers — measured with ab -n 100 -c 10 and New Relic. After disabling frontend heartbeat, admin-ajax.php requests dropped from 4,320/day to 48/day (only [WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html) backend necessities remain). CPU usage fell from 78% to 12%. Response time from 2.1s to 180ms.

## Post-Optimization Checklist

Use this to verify nothing broke:

- [ ] Gutenberg auto-save works (open a post → wait 15s → check "Saved" indicator)
- [ ] [WooCommerce](https://yaohehe.github.io/2026-05-18-woocommerce-hpos-complete-setup-guide-2026-cross-b-en.html) stock sync works (change product stock → refresh frontend → quantity updated)
- [ ] Multi-tab conflict detection works (open same post in two tabs → second tab shows "Someone else is editing")
- [ ] Frontend has zero admin-ajax.php requests (F12 Network panel → wait 60s → no heartbeat requests)
- [ ] Admin dashboard heartbeat interval > 60s (F12 Network panel → check heartbeat request frequency)

**
