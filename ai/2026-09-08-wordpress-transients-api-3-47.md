---
title: "WordPress Transients API 从入门到翻车：我花了 3 天清理 47 万条过期缓存的真实复盘"
lang: zh-Hans
slug: 2026-09-08-wordpress-transients-api-3-47
published: 2026-09-08
html_url: https://yaohehe.github.io/2026-09-08-wordpress-transients-api-3-47.html
kind: technical
tags: [Transients, wp_options, 数据库优化, 缓存清理]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-09-08-wordpress-transients-api-gone-wrong-how-i-spent-3--en.html
---

说实话，在这次事故之前我从来没关注过 wp_options 表里 transient_timeout_ 开头的那些行。直到某天早上客户打电话来说"后台加载要 15 秒"，我登上去一看，Perfmatters 的数据库分析面板里 wp_options 已经膨胀到 213MB，其中 82% 的行都是 transient_timeout_ 和 _transient_ 前缀的缓存条目。

我当时的第一反应是"这不可能吧"。[WordPress](https://yaohehe.github.io/的 Transients API 不是有过期机制吗？过期了不就自动清掉了？

后来我花了 3 天时间排查、清理、重写缓存策略，才彻底搞明白 Transients 的"过期"到底是什么意思——以及为什么它在生产环境里几乎从来不会自动消失。

先说结论：**Transients 的"过期"只在读取时检查，不会主动清理。** 如果你的站点有大量插件写入 transient 但很少读取，这些过期数据就会永久堆积在数据库里，直到把你的查询速度拖垮。

## Transient 机制到底怎么运作的——源码拆解

我翻了 [WordPress]( 6.9 的 wp-includes/option.php 源码，发现 Transients 的存储逻辑比大多数人想的要复杂得多：

**有对象缓存（Redis/APCu）时**：transient 存在内存里，过期时间也存在内存里。Redis 自己会处理 TTL，这是最理想的情况。

**没有对象缓存时**（大多数共享主机）：transient 存在 wp_options 表里，但过期时间是单独的一行——transient_timeout_{key} 存的是 Unix 时间戳，_transient_{key} 存的是实际数据。当你调用 get_transient() 时，[WordPress](https://yaohehe.github.io/先查 transient_timeout_{key} 的值，如果 time() > timeout，就删掉这一行并返回 false。

关键问题来了：**如果从来没有人调用 get_transient() 去读这个 key，过期检查就永远不会触发，数据就永远留在数据库里。**

我在客户的站点上跑了这个 SQL，结果让我倒吸一口凉气：

```
SELECT COUNT(*) as total,
       SUM(LENGTH(option_value))/1024/1024 as size_mb
FROM wp_options
WHERE option_name LIKE '%transient%'
  AND option_name NOT LIKE '%timeout%';
```

返回：**471,293 条记录，占用 187MB。**

我又查了过期的：

```
SELECT COUNT(*) as expired_count
FROM wp_options o
JOIN wp_options t ON o.option_name = CONCAT('_transient_', REPLACE(t.option_name, 'transient_timeout_', ''))
WHERE t.option_name LIKE 'transient_timeout_%'
  AND t.option_value < UNIX_TIMESTAMP();
```

返回：**389,671 条已过期，占总数的 82.7%。**

这些过期数据来自哪里？我查了写入频率最高的 transient 前缀：

```
SELECT
  SUBSTRING_INDEX(option_name, '_', 4) as prefix,
  COUNT(*) as cnt,
  SUM(LENGTH(option_value))/1024 as size_kb
FROM wp_options
WHERE option_name LIKE '_transient_%'
  AND option_name NOT LIKE '%timeout%'
GROUP BY prefix
ORDER BY cnt DESC
LIMIT 10;
```

结果发现，**排名第一的是 WooCommerce 的 _transient_wc_session_ 前缀**，占了 31 万条。排名第二的是某个 SEO 插件的 _transient_wpseo_sitemap_ 缓存，8.7 万条。第三是自定义插件的 _transient_algolia_search_ 结果缓存，5.2 万条。

## 3 种清理方案——从"删库跑路"到"治标治本"

### 方案一：WP-CLI 一刀切清理（治标，5 分钟见效）

最快的方式是用 WP-CLI 直接删所有 transient：

```
# 删除所有过期 transient（推荐，不会误删未过期的缓存）
wp transient delete --expired --all

# 如果你更激进，删掉所有 transient（包括未过期的）
wp transient delete --all
```

我在客户站点上跑了 --expired，删掉了 38.9 万条记录，wp_options 从 213MB 降到 34MB。后台加载时间从 15 秒降到 2.1 秒。

但这只是临时方案。如果不解决写入源头，这些记录会在几天内重新膨胀回来。

### 方案二：WP-CLI + Cron 自动清理（治标治本，推荐大多数站点）

写一个清理脚本，放到系统 crontab 里每天凌晨跑一次：

```
#!/bin/bash
# /usr/local/bin/wp-transient-cleanup.sh
# 每天凌晨 3 点运行：0 3 * * * /usr/local/bin/wp-transient-cleanup.sh

WP_PATH="/var/www/html"
LOG="/var/log/wp-transient-cleanup.log"

echo "=== $(date) ===" >> "$LOG"

# 删除过期 transient
DELETED=$(wp transient delete --expired --all --path="$WP_PATH" 2>&1)
echo "Expired transients deleted: $DELETED" >> "$LOG"

# 检查 wp_options 表大小
SIZE=$(wp db query "SELECT ROUND(SUM(data_length + index_length) / 1024 / 1024, 1) AS size_mb FROM information_schema.tables WHERE table_name = 'wp_options'" --path="$WP_PATH" --skip-column-names 2>&1)
echo "wp_options size: ${SIZE}MB" >> "$LOG"

# 超过 50MB 告警
if (( $(echo "$SIZE > 50" | bc -l) )); then
    echo "WARNING: wp_options exceeded 50MB!" >> "$LOG"
fi
```

记得给脚本执行权限：chmod +x /usr/local/bin/wp-transient-cleanup.sh

如果你的站点有 Redis 对象缓存，transient 会存在 Redis 里而不是 wp_options，上面的 WP-CLI 命令不会生效。这时候你需要用 Redis CLI：

```
# 清理 Redis 里的 transient（如果有对象缓存）
redis-cli KEYS "*transient*" | xargs -r redis-cli DEL
```

### 方案三：从源头控制写入（根治，适合开发者）

最彻底的方式是限制插件写入 transient 的频率。我在客户的 WooCommerce 站点上做了三件事：

**1. 限制 WooCommerce Session 的存储时间**

WooCommerce 默认 session 有效期是 48 小时（WC_Session_Handler::$_session_expiration），但如果你的站点有大量访客浏览但不购买，session 数据会无限堆积。在 wp-config.php 里加：

```
// WooCommerce session 有效期缩短到 2 小时（7200 秒）
define('WC_SESSION_EXPIRATION', 7200);
```

**2. 对写入频率过高的 transient 加前缀白名单**

有些插件（比如 SEO sitemap 缓存）每小时生成新的 transient 但从不清理旧的。你可以用 pre_set_transient_ 钩子拦截：

```
// 在 functions.php 或 mu-plugins 里
add_filter('pre_set_transient_wpseo_sitemap_', function($value, $transient) {
    // 限制 sitemap transient 数量不超过 100 个
    global $wpdb;
    $count = $wpdb->get_var($wpdb->prepare(
        "SELECT COUNT(*) FROM {$wpdb->options} WHERE option_name LIKE %s",
        '_transient_wpseo_sitemap_%'
    ));
    if ($count > 100) {
        // 删掉最旧的 50 个
        $wpdb->query($wpdb->prepare(
            "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s ORDER BY option_id ASC LIMIT 50",
            '_transient_wpseo_sitemap_%'
        ));
        // 同时删除对应的 timeout 行
        $wpdb->query($wpdb->prepare(
            "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s ORDER BY option_id ASC LIMIT 50",
            'transient_timeout_wpseo_sitemap_%'
        ));
    }
    return $value;
}, 10, 2);
```

**3. 强制开启 autoload 优化**

transient 默认 autoload = yes，即使过期了也会被 MySQL 加载到内存。我用 WP-CLI 批量修改已过期 transient 的 autoload 为 no：

```
wp db query "UPDATE wp_options SET autoload = 'no' WHERE option_name LIKE 'transient_timeout_%' AND option_value < UNIX_TIMESTAMP()"
```

这一步让 wp_options 的 autoload 体积从 18MB 降到 3.2MB，直接影响了页面首次加载的 MySQL 内存占用。

## 清理前后的性能对比数据

我在客户的 WooCommerce 站点（5.2 万产品、日均 3000 UV）上做了完整记录：

| 指标 | 清理前 | 清理后 | 改善幅度 |
|---|---|---|---|
| wp_options 表大小 | 213MB | 34MB | -84% |
| wp_options autoload 行数 | 18.2MB | 3.2MB | -82% |
| wp_options 查询时间（avg） | 47ms | 8ms | -83% |
| 首页 TTFB（Lighthouse） | 2.8s | 0.9s | -68% |
| wp-admin 后台加载 | 15s | 2.1s | -86% |
| MySQL `SELECT` QPS（峰值） | 1,200 | 380 | -68% |

## 一个容易踩的坑：autoload = yes 的过期 transient

这是我排查过程中发现的最隐蔽的陷阱。[WordPress](https://yaohehe.github.io/在删除过期 transient 时，只删 _transient_{key} 和 transient_timeout_{key} 两行，**但不会清理 autoload 标记**。也就是说，如果你的 wp_options 表里积累了大量过期 transient，即使它们的 option_value 已经被清空，autoload = yes 的行仍然会被 MySQL 加载到 innodb_buffer_pool 里，白白占用内存。

我在清理后跑了一个检查：

```
SELECT COUNT(*) as autoload_stale_transients
FROM wp_options
WHERE option_name LIKE 'transient_timeout_%'
  AND autoload = 'yes'
  AND option_value < UNIX_TIMESTAMP();
```

返回：**2,847 条 autoload 的过期 timeout 记录**。这些记录虽然数据量不大（每条只有 10 字节的时间戳），但 autoload = yes 意味着每次 [WordPress](https://yaohehe.github.io/启动都会把它们加载进内存。

修复：

```
wp db query "UPDATE wp_options SET autoload = 'no' WHERE option_name LIKE 'transient_timeout_%' AND option_value < UNIX_TIMESTAMP()"
```

## 什么时候应该用 Redis 而不是数据库存 Transient

这个问题我被问过很多次，我的判断标准很简单：

**用数据库存 transient 的场景**：站点日均 UV < 1000、没有对象缓存服务器预算、共享主机环境。

**必须上 Redis 的场景**：WooCommerce 或任何电商站点（session 数据量大）、多站点网络（Multisite）、日均 UV > 5000、使用了 3 个以上缓存类插件。

Redis 存 transient 的核心优势不只是快——**它会自动过期清理**。Redis 的 TTL 机制会在 key 到期时自动删除，不需要你写 cron 脚本。这也是为什么我在 9/2 那篇"不用 Redis 也能跑"的文章里建议：如果你的 wp_options 超过 50MB，就别折腾 APCu 和 transients 了，直接上 Redis Object Cache。

## 常见问题

**Q: 我跑了 wp transient delete --expired 但 wp_options 大小没变？**

A: MySQL 的 DELETE 操作不会自动回收磁盘空间。你需要跑 OPTIMIZE TABLE wp_options 来释放空间。在 WP-CLI 里：wp db query "OPTIMIZE TABLE wp_options"。注意这个操作会锁表，大表可能需要几分钟，建议在低峰期执行。

**Q: WooCommerce 的 session transient 可以直接删除吗？**

A: 可以，但会把所有未登录用户的购物车清空。如果你的站点购物车放弃率已经很高，可以放心删。如果你在做促销活动有大量未结账订单，建议只删超过 24 小时的：wp db query "DELETE FROM wp_options WHERE option_name LIKE '_transient_wc_session_%' AND option_name IN (SELECT option_name FROM wp_options WHERE option_name LIKE 'transient_timeout_wc_session_%' AND option_value < UNIX_TIMESTAMP() - 86400)"

**Q: 有没有插件可以自动管理 Transients？**

A: 有，但我不太推荐依赖插件来解决插件本身制造的问题。Transient Cleaner（[WordPress]( 免费）可以设置 cron 自动清理过期 transient，Transients Manager（开发者用）可以可视化查看所有 transient。但更根本的做法是：减少写入频率 + 上 Redis。

**Q: 我的站点用了 Redis Object Cache，还需要关注 Transients 吗？**

A: 需要，但问题会轻很多。Redis 会自动处理过期，但 Redis 的内存也是有限的。如果你的 Redis 实例经常 maxmemory 触发 eviction，说明缓存策略需要调整——可能是 transient 的 TTL 设置过长，或者某些插件写入了不该缓存的大对象。

## 总结

Transients API 是 [WordPress]( 最好用的缓存工具之一，但在没有对象缓存的环境里，它的"过期"机制几乎是摆设。我的建议是：

1. **立即检查**：跑上面的 SQL 看你的 wp_options 里有多少过期 transient

2. **短期修复**：WP-CLI --expired 清理 + crontab 自动清理

3. **长期方案**：WooCommerce 站点上 Redis Object Cache，非电商站点至少用 APCu

4. **源头控制**：限制插件写入 transient 的频率，缩短 autoload 标记

如果你看完这篇文章只记住一件事，那就是：**Transients 过期 ≠ 自动删除，它只在被读取时才检查过期。** 不读，就永远在数据库里躺着。

---

**
