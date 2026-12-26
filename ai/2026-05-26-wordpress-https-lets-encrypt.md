---
title: "WordPress HTTPS配置避坑指南：我是如何在Let's Encrypt上踩完所有坑的"
lang: zh-Hans
slug: 2026-05-26-wordpress-https-lets-encrypt
published: 2026-05-26
html_url: https://yaohehe.github.io/2026-05-26-wordpress-https-lets-encrypt.html
kind: technical
tags: [HTTPS, SSL, Let's Encrypt, Certbot]
has_affiliate_links: true
---

在给WordPress站点加装HTTPS的过程中，我前后踩了不下10个坑。从证书申请失败、到Nginx配置冲突、再到最后的混合内容问题，每一个都卡了我好几个小时。这篇文章把我踩过的坑整理出来，并给出经过验证的解决方案。

## 前置知识：HTTPS为什么重要

从2026年开始，Google明确将HTTPS作为排名信号。未加密的网站不仅搜索排名会受影响，很多现代浏览器功能也无法正常使用。更实际的问题是：没有HTTPS，你的WordPress站点无法调用很多第三方API（包括支付、社交登录等）。

## SSL证书申请失败的5个真实场景

### 坑一：Certbot standalone模式抢占80端口

**错误信息**：`

An unexpected error occurred:

The server encountered an temporary issue and may

not be able to restart the verification process.

```

**解决方案**：有两种正确做法：

做法一（推荐）：使用Nginx插件，让Certbot通过Nginx验证
```

sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com

```

做法二：临时停止Nginx，用standalone模式验证，然后再启动Nginx
```

sudo systemctl stop nginx

sudo certbot certonly --standalone -d yourdomain.com

sudo systemctl start nginx

```

**验证命令**：申请完成后，检查证书是否正确生成：
```

sudo certbot certificates

# 输出应包含：Certificate Path: /etc/letsencrypt/live/yourdomain.com/fullchain.pem

````

### 坑二：DNS TXT记录传播延迟

**错误信息**：```
The validation of your DNS TXT record is taking longer than expected.
This is usually due to slow propagation times.
````

**原因**：Let's Encrypt的DNS-01验证需要在DNS系统中发布TXT记录。由于全球DNS同步需要时间，有时候验证时会提示"记录还没传播到位"。

**解决方案**：设置TXT记录后，等待2-5分钟再重新验证。具体时间取决于你的DNS服务商：

| DNS服务商 | 典型传播时间 |
|---|---|
| Cloudflare | 30秒-2分钟 |
| 阿里云DNS | 1-5分钟 |
| DNSPod | 1-5分钟 |
| GoDaddy | 5-30分钟 |

**验证命令**：在申请证书前，手动检查TXT记录是否已生效：

```
dig TXT _acme-challenge.yourdomain.com +short
# 应该返回 Let's Encrypt 给出的随机字符串
```

### 坑三：CAA记录阻止证书签发

**错误信息**：`

CAA record prevents issuance for this domain

```

**原因**：CAA（Certification Authority Authorization）记录可以指定允许哪些CA机构为你签发证书。如果你的DNS中设置了CAA记录，但其中不包含Let's Encrypt，证书申请就会失败。

**解决方案**：在DNS中添加或修改CAA记录，允许Let's Encrypt：
```

yourdomain.com.  IN  CAA  0 issue "letsencrypt.org"

```

或者，如果你使用Cloudflare等支持自动配置的服务，也可以直接删除CAA记录（Let's Encrypt默认可以申请）。

**验证命令**：检查当前CAA记录：
```

dig CAA yourdomain.com +short

```

### 坑四：证书续期cron定时任务与Nginx冲突

**错误信息**：证书明明申请成功了，但90天后自动续期失败

**原因**：Let's Encrypt证书有效期90天，需要自动续期。很多教程给出的cron任务是：
```

0 0 ** * certbot renew --quiet

```

但如果这个任务运行时Nginx正在运行，`--standalone`模式的续期会失败。

**正确做法**：在cron中使用`--deploy-hook`确保续期后重载Nginx：
```

0 0 ** * certbot renew --quiet --deploy-hook "systemctl reload nginx"

```

**验证命令**：手动测试续期流程（不会真的续期，只是模拟）：
```

sudo certbot renew --dry-run

# 看到 "Congratulations, all renewals succeeded" 即为正常

```

### 坑五：Nginx配置中缺少HTTPS重定向

**现象**：HTTPS证书安装成功了，但访问`http://yourdomain.com`不会自动跳转到`https://yourdomain.com`

**原因**：证书申请成功不等于站点会自动使用HTTPS。需要手动在Nginx配置中添加重定向规则。

**解决方案**：在Nginx配置文件的`server`块中添加：
```

server {

    listen 80;

    server_name yourdomain.com www.yourdomain.com;

    return 301 https://$server_name$request_uri;

}

```

**验证命令**：测试Nginx配置语法并重载：
```

sudo nginx -t  # 检查配置语法

sudo systemctl reload nginx  # 重载配置

```

## WordPress HTTPS迁移后的混合内容问题

### 问题根源

即使SSL证书安装成功，很多WordPress站点在HTTPS环境下仍然显示"不安全"。这是因为页面通过HTTPS加载，但某些资源（图片、脚本、样式表）仍然通过HTTP加载。这就是"混合内容"（Mixed Content）问题。

**浏览器开发者工具中的典型错误**：
```

Mixed Content: The page at 'https://yourdomain.com' was loaded over HTTPS,

but requested an insecure script 'http://yourdomain.com/wp-content/plugins/...'.

```

### 解决方案一：数据库批量替换（推荐）

WordPress数据库中存储了大量绝对URL，需要全部从`http://`替换为`https://`。

使用WP-CLI（最干净的方式）：
```

wp search-replace 'http://yourdomain.com' 'https://yourdomain.com' --skip-plugins --skip-themes

```

使用Better Search Replace插件（适合非技术用户）：
1. 安装并激活Better Search Replace插件
2. 工具 → Better Search Replace
3. 在"搜索"框输入：`http://yourdomain.com`
4. 在"替换"框输入：`https://yourdomain.com`
5. 选择所有数据表
6. 勾选"试运行"先测试，确认无误后再取消勾选执行

### 解决方案二：WordPress后台配置

在`wp-config.php`中强制使用HTTPS：
```

define('FORCE_SSL_ADMIN', true);

define('FORCE_SSL', true);

```

在`wp-config.php`中设置站点URL：
```

define('WP_HOME', 'https://yourdomain.com');

define('WP_SITEURL', 'https://yourdomain.com');

```

### 解决方案三：检查插件和主题的硬编码URL

部分插件或主题会在代码中硬编码HTTP资源地址。检查方法：
1. 在WordPress主题编辑器中搜索`http://`字符串
2. 检查`wp-content/themes/你的主题/`目录下的`functions.php`
3. 检查常用插件目录`wp-content/plugins/`

常见需要检查的文件路径：
```

wp-content/themes/your-theme/functions.php

wp-content/themes/your-theme/header.php

wp-config.php（在require_once部分之后添加）

```

## 验证HTTPS配置是否正确

### 完整验证清单

1. **SSL证书有效性**：访问 https://www.ssllabs.com/ssltest/ 分析你的站点
2. **HTTP自动跳转**：在匿名窗口访问 http://yourdomain.com，确认自动跳转到HTTPS
3. **混合内容检查**：Chrome中按F12 → Security面板 → 查看是否有"mixed content"警告
4. **WordPress后台**：登录 wp-admin，确认浏览器地址栏显示锁图标
5. **API调用测试**：使用`curl`测试HTTPS响应：
```

curl -I https://yourdomain.com

# 应该返回 HTTP/2 200 或 HTTP/1.1 200

```

### 快速诊断命令
```

# 检查证书剩余有效期

sudo certbot certificates | grep -A2 "Your cert"

# 检查Nginx是否正确监听443端口

sudo ss -tlnp | grep -E ':443|:80'

# 检查证书文件是否存在

ls -la /etc/letsencrypt/live/yourdomain.com/

```

## 防止踩坑的最佳实践

1. **使用官方 Certbot 配置生成器**（https://certbot.eff.org/）选择你的系统和Web服务器类型，获取精确命令
2. **申请证书前先测试DNS传播**：用`dig`命令确认TXT记录已生效再继续
3. **先配置Nginx的HTTPS监听，再申请证书**：不要用standalone模式抢80端口
4. **续期cron任务要加`--deploy-hook`**：否则续期后Nginx不会重载，站点会报错
5. **数据库替换前务必备份**：使用`wp db export`备份，以防万一

## 总结

WordPress HTTPS配置的核心坑就三个：
1. **证书申请**：80端口冲突、DNS传播延迟、CAA记录
2. **自动续期**：cron任务需要加`--deploy-hook`
3. **混合内容**：数据库批量替换 + `wp-config.php`强制HTTPS

把这三个问题处理好，HTTPS配置就不再是噩梦。

👉 立即参与：
```
