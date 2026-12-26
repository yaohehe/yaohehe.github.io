---
title: "WordPress 7.0 PHP-FPM 8.4 OPcache JIT"
lang: en
slug: 2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en
published: 2026-09-01
html_url: https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html
kind: technical
tags: [OPcache, JIT, Performance]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-4.html
---

## 2AM, 502 Everywhere

At 2:17 AM my phone wouldn't stop buzzing. UptimeRobot was screaming: HTTP 502 Bad Gateway across all seven monitoring endpoints. My first instinct was "Redis died again" — I'd just dealt with a Redis Object Cache meltdown the week before (see my previous article). But systemctl status redis came back clean. Redis was sitting at 230MB memory, totally fine.

The real culprit was in nginx error.log: upstream prematurely closed connection while reading response header flooding the screen. That error points straight at [PHP](https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html)-FPM.

My stack at the time: nginx 1.25 + [PHP](https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html)-FPM 8.4 + MySQL 8.0 + Redis 7, running [WordPress](https://yaohehe.github.io/7.0 on a 4-core 8GB VPS. Normal QPS hovered around 50-80, with homepage TTFB stable at 180ms. That night, Googlebot decided to go on a crawling rampage (probably hit a new sitemap submission), QPS spiked to 300+, and [PHP](https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html)-FPM just gave up.

## Trap #1: pm.max_children Exhaustion — The Pool Drowned

My FPM config was copy-pasted from some "[WordPress](https://yaohehe.github.io/best practices" blog:

```
[www]
pm = dynamic
pm.max_children = 5
pm.start_servers = 2
pm.min_spare_servers = 1
pm.max_spare_servers = 3
```

pm.max_children = 5. Five worker processes. I remember looking at this config and thinking "that's enough, I'm not a big site."

Reality slapped me hard. A single [WordPress]( 7.0 homepage render with OPcache enabled eats 60-80MB of [PHP](https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html)-FPM worker memory. Turn OPcache off (and I'll explain why I temporarily did that later), and it jumps to 120-150MB per worker. Five workers = 300-750MB. Doesn't sound terrible, but here's the thing: [WordPress](https://yaohehe.github.io/7.0's REST API calls (Block Editor previews, Heartbeat API, WP-Cron triggers) each grab a worker. Add WooCommerce AJAX requests (add-to-cart, stock checks), and those five workers are gone in seconds.

When pm.max_children is exhausted, the symptoms are sneaky. Nginx doesn't immediately return 502 — it starts queuing. FPM's request_terminate_timeout defaults to 0 (never timeout), so requests just hang there until nginx's proxy_read_timeout (default 60s) expires. The 502 users see actually happened 60 seconds ago.

My debugging process:

```
# Check FPM connection status
curl -s http://127.0.0.1:9000/status 2>/dev/null || echo "status page not enabled"

# More direct: count processes
ps aux | grep php-fpm | grep -v grep | wc -l

# Check FPM pool log (needs log_level = notice in php-fpm.conf)
tail -50 /var/log/php-fpm/www-error.log | grep "max_children"
```

With log_level = notice, FPM logs: [pool www] server reached max_children setting (5), consider raising it. But I had log_level = alert, so this line was swallowed.

The fix is straightforward, but there's a hidden math problem:

```
; Formula to estimate max_children
; max_children = (total RAM - OS reserve - MySQL - Redis - nginx) / per-worker memory
; My 8GB machine: (8192 - 1024 - 1024 - 256 - 128) / 80 ≈ 72
; But peak memory per worker hits 150MB, so conservatively: 40

pm = ondemand          ; Switch to ondemand — no pre-allocation
pm.max_children = 40
pm.process_idle_timeout = 10s  ; Kill idle workers after 10 seconds
pm.max_requests = 500   ; Restart each worker after 500 requests (prevent memory leaks)
```

pm = ondemand beats dynamic for "burst traffic" scenarios — nearly zero memory at idle, workers spawn on demand. The tradeoff is cold-start latency on the first request (roughly 20-50ms), but for SEO that's infinitely better than a 502.

## Trap #2: OPcache Invalidation — White Screen After Deploy

[WordPress](https://yaohehe.github.io/7.0 changed how Block Editor rendering works. Many [PHP](https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html) classes load lazily at runtime. I once deployed a new version and users reported "white screen" — the login page worked fine, but every frontend page was blank.

The log showed: [PHP](https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html) Fatal error: Class 'WP_Block_Bindings_Registry' not found. But this class is literally in [WordPress](https://yaohehe.github.io/7.0 core. The problem was OPcache.

OPcache works by caching compiled [PHP](https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html) opcodes in shared memory. When you update a [PHP](https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html) file (like a [WordPress](https://yaohehe.github.io/core upgrade), OPcache doesn't necessarily know. Its revalidate_freq defaults to 2 seconds, but with enable_file_override = 0, it thinks "file inode didn't change, don't recompile." [WordPress](https://yaohehe.github.io/update-core.php extracts to a temp directory then renames — the inode changes, but OPcache may have already cached the old opcodes.

Worse, opcache.consistency_checks (default 1, enables validation) is usually disabled in production for performance. Once disabled, OPcache fully trusts the cache and never checks if files were modified.

I tried the approach that 90% of articles recommend:

```
# Approach 1: Restart PHP-FPM (works, but overkill)
systemctl restart php-fpm

# Approach 2: Call opcache_reset() (works, but be careful)
# Drop a reset.php in WordPress root, visit it, delete immediately
```

Approach 1 kills all in-progress requests (users editing posts get kicked out). Approach 2 is a security risk if you forget to delete the file.

The real solution was adding one line to my deploy script:

```
# In deploy.sh
# Approach 3: Graceful FPM reload (zero downtime)
kill -USR2 $(cat /run/php-fpm/www.pid)
```

kill -USR2 is [PHP](https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html)-FPM's "graceful reload" signal: it spawns a new FPM master process, new requests go to the new process (fresh OPcache), and old processes finish their current requests before exiting. Zero downtime, zero white screen.

One catch: kill -USR2 sometimes doesn't work with ondemand mode (because there's no persistent master process). My fix was switching back to dynamic with pm.start_servers = 2:

```
pm = dynamic
pm.max_children = 40
pm.start_servers = 2
pm.min_spare_servers = 1
pm.max_spare_servers = 5
pm.max_requests = 500
```

Now kill -USR2 works reliably.

## Trap #3: JIT Buffer Overflow — Performance Actually Got Worse

[PHP](https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html) 8.0 introduced the JIT compiler, and by 8.4 it's pretty mature. Every "[PHP](https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html) 8.x performance optimization" article tells you to enable JIT:

```
opcache.jit_buffer_size = 256M
opcache.jit = 1255
```

I did exactly that. Result? The [WordPress](https://yaohehe.github.io/"Plugins" admin page took 8 seconds to load. Previously, without JIT, it took 2 seconds.

I enabled opcache.jit_debug=1 and checked the logs. Found the issue: tracing mode (1255's last digit 5) generates massive amounts of "side exits" when processing [WordPress](https://yaohehe.github.io/eval() and dynamic include statements. [WordPress](https://yaohehe.github.io/7.0's Block Editor and REST API heavily use do_action() and apply_filters() — these hook mechanisms look like "unpredictable branches" to the JIT compiler.

[WordPress](https://yaohehe.github.io/WP_Hook class internally uses SplPriorityQueue. The JIT compiler optimizes this queue poorly because priority queue operations have data-dependent branching patterns that JIT can't compile ahead of time.

My final configuration:

```
; JIT config — WordPress-specific
opcache.jit_buffer_size = 64M      ; Bigger isn't better! 64M is enough for WordPress
opcache.jit = 1235                  ; 1=enabled, 2=on, 3=hot, 5=register (NOT tracing)
; Mode 5 (register) works much better for WordPress than mode 4 (tracing)
; WordPress's hook mechanism causes too many side exits in tracing mode

; This next line is crucial: limit JIT's max recursion depth
; WordPress's apply_filters can nest 20+ levels deep
opcache.jit_max_recursive_calls = 64   ; Default is 256, WordPress doesn't need that much
```

Results: homepage TTFB dropped from 180ms to 110ms (-39%), admin Plugins page from 8 seconds to 1.2 seconds. opcache.jit = 1235 register mode is significantly more [WordPress](https://yaohehe.github.io/than tracing mode for hook-heavy applications.

## Trap #4: real_children Misidentification — Monitoring Thought FPM Was Dead

This one is subtle. I monitor FPM with Zabbix, and the graphs kept showing active processes hitting 40 (my max_children), even though actual traffic was low.

Turns out I was misreading the FPM status page. There are three fields:

```
idle processes: 35
active processes: 5
total processes: 40
```

total processes = idle + active + idle but about to be killed. I was monitoring total processes, but total includes "zombie workers" that have received SIGTERM but haven't exited yet. With pm.max_requests = 500, a worker gets SIGTERM after 500 requests, then re-forks. During the fork moment, total processes briefly exceeds pm.max_children (old process hasn't exited, new one has started).

Even worse, ondemand mode's pm.process_idle_timeout = 10s means idle workers get killed after 10 seconds. If you sample every 5 seconds, you'll see total processes bouncing like a heart monitor.

The fix: monitor active processes instead of total processes, and set alert thresholds at max_children * 0.8:

```
# Correct monitoring approach
active=$(curl -s http://127.0.0.1:9000/status?html | grep "Active processes" | awk -F'>|<' '{print $3}')
max=40
threshold=$((max * 80 / 100))
if [ "$active" -gt "$threshold" ]; then
    echo "WARNING: FPM active processes ($active) exceeds 80% of max_children ($max)"
fi
```

## My Final Configuration

After fixing all four traps, here's my [WordPress](https://yaohehe.github.io/7.0 [PHP](https://yaohehe.github.io/2026-09-01-wordpress-70-php-fpm-84-opcache-jit-4-production-t-en.html)-FPM setup:

```
; /etc/php-fpm.d/www.conf — WordPress 7.0 + PHP 8.4 production config
[www]
user = nginx
group = nginx
listen = /run/php-fpm/www.sock
listen.owner = nginx
listen.group = nginx
listen.mode = 0660

; Process management — dynamic mode (USR2 graceful reload needs it)
pm = dynamic
pm.max_children = 40
pm.start_servers = 2
pm.min_spare_servers = 1
pm.max_spare_servers = 5
pm.max_requests = 500
pm.process_idle_timeout = 10s

; Timeouts — prevent slow requests from hogging workers
request_terminate_timeout = 30s
request_slowlog_timeout = 5s
slowlog = /var/log/php-fpm/www-slow.log

; Status page (for monitoring)
pm.status_path = /status
ping.path = /ping
ping.response = pong
```

```
; /etc/php.d/10-opcache.ini — OPcache + JIT config
zend_extension = opcache

; Basic OPcache
opcache.enable = 1
opcache.enable_cli = 0
opcache.memory_consumption = 256
opcache.interned_strings_buffer = 32
opcache.max_accelerated_files = 20000
opcache.revalidate_freq = 0         ; Validate every request in production (fast with JIT)
opcache.validate_timestamps = 1     ; Keep enabled or get white screens after deploys
opcache.save_comments = 1           ; WordPress needs this (some plugins read comments)

; JIT — register mode, WordPress-optimized
opcache.jit = 1235
opcache.jit_buffer_size = 64M
opcache.jit_max_recursive_calls = 64
```

## Verify Your Config Actually Works

```
# 1. Check OPcache status
php -r "print_r(opcache_get_status());" | grep -E "enabled|memory|hits|misses"

# 2. Verify JIT is working
php -r "print_r(opcache_get_status()['jit']);"
# Should show: [buffer_size] => 67108864 (64MB)

# 3. Load test comparison (wrk or ab)
wrk -t4 -c100 -d10s https://your-site.com/
# Target: P99 < 200ms, zero 502s

# 4. Check FPM slow log (confirm no timeout requests)
tail -20 /var/log/php-fpm/www-slow.log
```

## My Performance Numbers

| Metric | Before | After | Change |
|---|---|---|---|
| Homepage TTFB (P50) | 180ms | 110ms | -39% |
| Homepage TTFB (P99) | 420ms | 165ms | -61% |
| Admin Plugins page | 8s | 1.2s | -85% |
| 502 error rate | 3.2% | 0.01% | -99.7% |
| FPM worker memory (avg) | 120MB | 75MB | -37% |
| OPcache hit rate | 89% | 97.3% | +8.3pp |

**

## Further Reading

- [WordPress Object Cache Pro vs Redis Object Cache Showdown 2026](https:///2026-06-11-wordpress-object-cache-showdown2026-object-cache-p-en.html) — Cache layer comparison
- [WordPress wp_postmeta Composite Index Optimization 50K WooCommerce 4s→50ms](https:///2026-06-09-wordpress-wp_postmeta-index-optimization-2026-from-en.html) — Database layer optimization
- [WordPress Performance Monitoring 2026: Query Monitor vs Debug Bar vs New Relic](https:///2026-08-30-wordpress-performance-monitoring-2026-query-monito-en.html) — Monitoring tool selection
- [WordPress Redis Object Cache 5 Real Pitfalls](https:///2026-08-31-wordpress-redis-object-cache-pitfalls-5-real-traps-en.html) — Redis cache traps

---

**
