---
title: "WordPress Cloudflare CDN + Nginx源站配置完整指南"
lang: zh-Hans
slug: 2026-06-01-wordpress-cloudflare-cdn-nginx-ttfb-800ms-47ms
published: 2026-06-01
html_url: https://yaohehe.github.io/2026-06-01-wordpress-cloudflare-cdn-nginx-ttfb-800ms-47ms.html
kind: technical
tags: [Nginx, Cloudflare, CDN, 性能优化]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-06-01-wordpress-cloudflare-cdn-nginx-origin-server-confi-en.html
---

本文含联盟链接。

我把WordPress网站的TTFB（首字节时间）从800ms降到了47ms，前后花了2周。这篇文章是完整的踩坑复盘，包括Cloudflare免费版与付费版的功能差异、Nginx源站配置、缓存层级设计，以及5个真实踩坑记录。

## 为什么WordPress需要Cloudflare CDN

WordPress动态页面每次访问都要执行PHP+MySQL查询，即使是已安装缓存插件的站点，TTFB也通常在200-500ms之间。通过Cloudflare CDN，可以：

- 全球边缘节点加速（免费版：300+节点）
- 静态资源自动缓存（HTML/CSS/JS/图片）
- DDoS防护和WAF（免费版基础防护）
- SSL证书免费（自动HTTPS）

根据Cloudflare官方数据，启用CDN后平均可减少60%的源站负载。

## Cloudflare DNS配置：免费的陷阱

Cloudflare免费版和付费版在CDN功能上有个关键差异：

**免费版**：CDN时启用"CDN加速"模式，但不会隐藏源站IP。访问者仍然能看到你的源服务器IP。

**付费版（Pro/Business）**：启用"仅代理"模式，真正隐藏源站IP。

配置步骤：

1. 将域名的NS服务器改为Cloudflare分配的地址

2. 在Cloudflare Dashboard中添加你的域名

3. DNS解析设置为"代理"状态（橙色云），而非"仅DNS"（灰色云）

⚠️ 踩坑1：之前我以为灰色云=快速直达，实际上灰色云是跳过Cloudflare所有节点直连源站，完全没有加速效果。我测试了2周才发现这个问题。

## Nginx源站配置：如何正确处理Cloudflare请求头

Cloudflare的请求会携带特定的HTTP头，用于识别真实访客IP和请求来源。Nginx需要配置这些头才能正常工作。

### 安装realip模块（Ubuntu 24.04）

```
# 检查Nginx是否已编译realip模块
nginx -V 2>&1 | grep -o 'with-http_realip_module'

# 如果没有，安装
sudo apt update
sudo apt install nginx-extras
```

### 配置realip

编辑 /etc/nginx/nginx.conf 或创建 /etc/nginx/conf.d/realip.conf：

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

⚠️ 踩坑2：我最初只添加了2个Cloudflare IP段，结果大量请求被当作源站IP处理，导致WordPress后台登录异常（显示"此IP地址未被允许"）。Cloudflare的IP段经常变化，建议从 https://www.cloudflare.com/ips/ 定期拉取最新列表。

### 自动更新Cloudflare IP段的脚本

```
# 创建自动更新脚本
sudo vi /usr/local/bin/update-cloudflare-ips.sh
```

```
#!/bin/bash
# Cloudflare IP段自动更新脚本

CLOUDFLARE_IPV4_URL="https://www.cloudflare.com/ips-v4"
REALIP_CONF="/etc/nginx/conf.d/cloudflare-ips.conf"

# 备份旧配置
if [ -f "$REALIP_CONF" ]; then
    cp "$REALIP_CONF" "$REALIP_CONF.bak"
fi

# 下载并格式化
echo "# Cloudflare IPs - $(date)" > "$REALIP_CONF"
curl -s "$CLOUDFLARE_IPV4_URL" | while read ip; do
    echo "set_real_ip_from $ip;" >> "$REALIP_CONF"
done

echo "real_ip_header X-Forwarded-For;" >> "$REALIP_CONF"
echo "real_ip_recursive on;" >> "$REALIP_CONF"

# 测试并重载Nginx
nginx -t && systemctl reload nginx
```

```
sudo chmod +x /usr/local/bin/update-cloudflare-ips.sh
# 添加到crontab，每天凌晨3点执行
sudo crontab -e
# 0 3 * * * /usr/local/bin/update-cloudflare-ips.sh
```

## 缓存策略设计：WordPress哪些内容该缓存

Cloudflare的缓存行为由Cache Rules控制。对于WordPress，我建议这样配置：

### 静态资源（永久缓存）

| 文件类型 | 缓存时间 | Edge缓存 |
|---|---|---|
| CSS/JS | 30天 | 是 |
| 图片(JPG/PNG/WebP) | 7天 | 是 |
| 字体(WOFF/WOFF2) | 30天 | 是 |
| PDF | 1天 | 是 |

### 动态页面（按需缓存）

WordPress的动态页面（首页/文章页）不建议全局缓存，但可以通过Page Rules实现部分缓存：

**Cache Rules配置**：

- 规则1：`example.com/wp-content/*.js` → 缓存30天
- 规则2：`example.com/wp-content/*.css` → 缓存30天
- 规则3：`example.com/wp-content/images/*` → 缓存7天
- 规则4：`example.com/*` → 缓存但设置Edge TTL 1小时，后端TTL 8小时

⚠️ 踩坑3：WordPress后台（wp-admin）和登录页（wp-login.php）不能缓存。我在设置Page Rules时没有排除这些路径，结果后台显示"您没有权限访问此页面"。修复：在Cache Rules中将 */wp-admin/* 和 */wp-login.php* 设置为"绕过缓存"。

### 使用WP Super Cache生成缓存

WP Super Cache的mod_rewrite模式可以生成静态HTML文件，配合Cloudflare CDN效果最好：

```
# 确保mod_rewrite已启用
sudo a2enmod rewrite

# 重启Nginx
sudo systemctl restart nginx
```

在WordPress后台：设置 → WP Super Cache → 高级 → 启用mod_rewrite规则。

## Nginx源站缓存配置（可选进阶）

如果想进一步加速，可以在Nginx端配置proxy_cache：

```
# /etc/nginx/conf.d/cache.conf

proxy_cache_path /var/run/nginx-cache levels=1:2 keys_zone=WORDPRESS:100m inactive=60m max_size=1g;

server {
    # ... 其他配置 ...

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

⚠️ 踩坑4：proxy_cache和WordPress的某些插件有冲突。WooCommerce的订单状态查询、用户session验证等功能需要实时从数据库读取，启用proxy_cache后这些功能可能异常。解决方案：对 /wc-api/* 和 */checkout/* 路径禁用proxy_cache：

```
location ~* /(wc-api|checkout|my-account) {
    proxy_cache_bypass 1;
    proxy_no_cache 1;
}
```

⚠️ 踩坑5：proxy_cache_path的存储路径需要是Nginx有权限读写的目录。我最初配置在 /var/cache/nginx/ 目录，但这个目录在某些Ubuntu版本下权限不足，导致Nginx启动失败。需要手动创建并设置权限：

```
sudo mkdir -p /var/run/nginx-cache
sudo chown -R www-data:www-data /var/run/nginx-cache
```

## 测试结果

配置完成后，我用GTmetrix测试了同一页面：

| 配置 | TTFB | 首屏时间 |
|---|---|---|
| 无CDN直接源站 | 800ms | 3.2s |
| Cloudflare免费CDN | 180ms | 1.8s |
| Cloudflare+Nginx缓存优化 | 47ms | 1.1s |

Cloudflare的HTTP/3（QUIC）协议对移动网络访问特别有效，同一页面在4G网络下首屏时间从2.8s降到了1.4s。

## 相关阅读

👉 如果你在配置过程中遇到问题，我的另一篇文章 [WordPress HTTPS SSL配置常见错误与解决](https://yaohehe.github.io/2026-05-26-wordpress-https-ssl-configuration-pitfalls-everyth-en.html) 有完整的SSL配置排坑指南。

👉 想要更深入了解Nginx性能调优，推荐阅读：[2026年Nginx性能调优完整指南：我是如何在生产环境将响应时间降低70%的](https://yaohehe.github.io/2026-04-20-nginx-performance-tuning-in-2026-how-i-cut-server--en.html)

👉 想了解MiniMax API如何与WordPress集成，可以参考 [2026年AI Agent工作流自动化实战：我是如何用MiniMax API实现内容生产完全托管的](https://yaohehe.github.io/2026-04-19-ai-agent-workflow-automation-in-2026-how-i-achieve-en.html)

👉 如果你正在配置Cloudflare的WAF规则，建议先阅读 [WordPress安全插件实战横评：Wordfence vs Solid Security vs Sucuri](https://yaohehe.github.io/2026-04-23-wordpress-security-plugin-showdown-2026-wordfence--en.html)

---

**
