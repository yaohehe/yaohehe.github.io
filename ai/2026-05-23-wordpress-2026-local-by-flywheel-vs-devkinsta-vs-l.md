---
title: "WordPress本地开发环境完全指南2026：Local by Flywheel vs DevKinsta"
lang: zh-Hans
slug: 2026-05-23-wordpress-2026-local-by-flywheel-vs-devkinsta-vs-l
published: 2026-05-23
html_url: https://yaohehe.github.io/2026-05-23-wordpress-2026-local-by-flywheel-vs-devkinsta-vs-l.html
kind: affiliate
tags: [Local by Flywheel, DevKinsta, Docker, 开发环境]
has_affiliate_links: true
---

# 背景

我需要本地开发环境来测试主题、插件和WordPress核心更新。踩过无数坑后，我把主流方案都实测了一遍：Local by Flywheel（免费，⭐45K+）、DevKinsta（Kinsta出品，免费但限Kinst用户）、手动Lnmp（最灵活但最费时间）、[Docker](https://www.docker.com/?ref=YOUR_REF_CODE)（我之前写过Docker安装WordPress的文章，这次重点对比本地开发场景）。

这篇文章说透一个事：**什么场景下该选什么工具**。

## 为什么本地开发环境重要

线上直接改代码等于自杀。测试环境让你的改动在上线前暴露所有问题。

三个核心需求：

1. **快速起站**：5分钟内一个全新的WordPress站点

2. **多版本兼容**：测试PHP 7.4/8.0/8.3不同版本兼容性

3. **数据隔离**：每个项目独立数据库，互不干扰

## Local by Flywheel：免费首选

### 谁该用

个人开发者、学生、主题开发者，需要快速建站且不想花钱。

### 核心优势

- **一键创建**：点击几下，WordPress就起来了
- **Live Link分享**：生成本地URL发给客户预览，不需要配置Ngrok
- **多站点支持**：一个面板管多个WordPress站点
- **免费**：基础功能完全免费，Mac/Win/Linux全平台

### 实际操作

官网下载安装后：

1. 点击「+」创建新站点

2. 输入站点名，选择PHP版本（推荐8.2）和WordPress版本

3. 点击「创建」，等待3分钟

4. 站点出现在左侧列表，点击「Admin」进入后台

### 踩坑记录

**坑1：macOS Big Sur之后，Local需要关闭System Integrity Protection才能使用Spinning Horse**

解决方案：改用「Fast CGI」而非「Spinning Horse」即可

**坑2：站点启动失败，显示「Port 443 already in use」**

原因：其他服务占用了443端口（常见Apache或VMWare）

解决：sudo lsof -i :443查找进程，kill掉后再试

### 数据

- 官网：localwp.com
- GitHub stars：45,000+（官方仓库wpdv火热度）
- 支持系统：macOS、Windows、Linux（beta）

## DevKinsta：Kinsta用户必备

### 谁该用

已在使用Kinsta托管的用户，或者想用高质量WordPress托管的用户。

### 核心优势

- **Kinsta生态**：直接从DevKinsta一键推送到Kinsta生产环境
- **Nginx + PHP 8.3**：生产环境配置完全一致
- **免费**：对所有用户免费（即使不用Kinsta）
- **SSL自动配置**：HTTPS开箱即用

### 实际操作

1. 下载DevKinsta（kinsta.com/devkinsta）

2. 创建新站点，选择「[WordPress](https://yaohehe.github.io/Multisite」

3. 选择PHP版本（最高8.3）和数据库引擎（MySQL或MariaDB）

4. 点击「Create」，等待3分钟

5. WordPress后台地址：https://localhost:10002/

### 踩坑记录

**坑1：卸载后残留MySQL进程，端口3306被占用**

解决：Mac上brew services stop kinsta-mysql，Windows上管理员运行sc delete KinstaMySQL

**坑2：多站点模式下，子目录站点无法访问**

原因：Nginx配置默认不支持PATHINFO

解决：在DevKinsta配置中开启「Pretty Permalinks」

### 数据

- 官网：kinsta.com/devkinsta
- 最低硬件要求：4GB RAM，10GB磁盘
- PHP版本：7.4/8.0/8.1/8.2/8.3

## 手动Lnmp/[Docker](https://www.docker.com/?ref=YOUR_REF_CODE)：追求控制权的选择

### 谁该用

有Linux运维经验，需要完整控制服务器配置，或者已经在用Docker做其他服务的开发者。

### Local [Docker](https://www.docker.com/?ref=YOUR_REF_CODE) + [WordPress](https://yaohehe.github.io/我之前写过Docker安装WordPress的完整指南（2026-04-25），这次直接复用：

```
# docker-compose.yml（关键配置）
services:
  wordpress:
    image: wordpress:6.9-php8.3-fpm
    ports:
      - "8080:80"
    environment:
      WORDPRESS_DB_HOST: db
      WORDPRESS_DB_USER: wpuser
      WORDPRESS_DB_PASSWORD: wppass
      WORDPRESS_DB_NAME: wpdb
    volumes:
      - ./wp-data:/var/www/html
    depends_on:
      db:
        condition: service_healthy

  db:
    image: mysql:8.0
    environment:
      MYSQL_DATABASE: wpdb
      MYSQL_USER: wpuser
      MYSQL_PASSWORD: wppass
    volumes:
      - mysql-data:/var/lib/mysql
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost"]
      retries: 10

volumes:
  mysql-data:
```

```
docker compose up -d
# 等待30秒后访问 http://localhost:8080
```

**适合场景**：已经在用Docker做开发环境，需要跟其他服务（[n8n](https://n8n.io/?ref=YOUR_REF_CODE)、PostgreSQL等）统一管理。

### 手动Lnmp（最高控制权）

适合需要深度定制Nginx配置、PHP-FPM进程数、超详细日志的场景：

```
# Ubuntu 24.04 LTS 最小安装
sudo apt update && sudo apt upgrade -y

# 安装Nginx
sudo apt install nginx -y

# 安装PHP 8.3 FPM + 常用扩展
sudo apt install php8.3-fpm php8.3-mysql php8.3-curl \
  php8.3-gd php8.3-mbstring php8.3-xml php8.3-zip \
  php8.3-imagick php8.3-redis -y

# 安装MySQL 8.0
sudo apt install mysql-server -y

# 启动服务
sudo systemctl start php8.3-fpm
sudo systemctl start nginx
sudo systemctl start mysql

# 创建WordPress数据库
sudo mysql
# > CREATE DATABASE wpdb CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
# > CREATE USER 'wpuser'@'localhost' IDENTIFIED BY 'wppass';
# > GRANT ALL PRIVILEGES ON wpdb.* TO 'wpuser'@'localhost';
# > FLUSH PRIVILEGES;
```

Nginx配置（/etc/nginx/sites-available/wordpress）：

```
server {
    listen 80;
    root /var/www/wordpress;
    index index.php;
    server_name localhost;

    client_max_body_size 100M;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ~ \.php$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        include fastcgi_params;
    }

    location ~ /\.ht {
        deny all;
    }
}
```

```
sudo ln -s /etc/nginx/sites-available/wordpress \
  /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# 下载WordPress
cd /var/www
sudo wget https://wordpress.org/wordpress-6.9.4.tar.gz
sudo tar -xzf wordpress-6.9.4.tar.gz
sudo chown -R www-data:www-data /var/www/wordpress
```

**适合场景**：VPS生产环境的镜像配置，本地开发环境跟生产环境100%一致。

### 踩坑记录（手动Lnmp）

**坑1：PHP 8.3 socket路径变更**

Ubuntu 24.04的PHP 8.3 FPM socket路径是/run/php/php8.3-fpm.sock，不是旧版本的/run/php/php7.sock

解决：确认/etc/nginx/snippets/fastcgi-php.conf中的socket路径，或手动修改

**坑2：MySQL 8.0的caching_sha2_password认证**

某些旧版WordPress插件不兼容caching_sha2_password，需要改为mysql_native_password：

```
ALTER USER 'wpuser'@'localhost' \
  IDENTIFIED WITH mysql_native_password BY 'wppass';
```

**坑3：Nginx 403 Forbidden**

检查：/var/www/wordpress目录权限是否是www-data

解决：sudo chown -R www-data:www-data /var/www/wordpress

## 三方案横向对比

| 维度 | Local by Flywheel | DevKinsta | 手动Lnmp/[Docker](https://www.docker.com/?ref=YOUR_REF_CODE) |
|---|---|---|---|
| 费用 | 免费 | 免费（限Kinsta用户功能完整） | 免费 |
| 上手难度 | ⭐⭐（5分钟） | ⭐⭐（5分钟） | ⭐⭐⭐⭐⭐（1小时+） |
| 多站点支持 | ✅ | ✅ | ✅（手动配置） |
| PHP版本切换 | ✅（UI点击） | ✅（UI点击） | ❌（需重装） |
| SSL自动配置 | ✅ | ✅ | ❌（手动配置certbot） |
| Live Link分享 | ✅（独有） | ❌ | ❌ |
| 生产推送 | ❌ | ✅（Kinsta一键部署） | ❌ |
| 系统占用 | ~500MB | ~2GB | 取决于配置 |

## 适用人群决策树

```
需要快速建站测试插件/主题？
├─ 是 → 需要Live Link分享给客户？
│    ├─ 是 → Local by Flywheel ✅
│    └─ 否 → Local by Flywheel ✅
└─ 否 → 使用Kinsta托管？
     ├─ 是 → DevKinsta ✅（一键推送到生产）
     └─ 否 → 需要完全控制Nginx/PHP配置？
          ├─ 是 → 手动Lnmp ✅
          └─ 否 → Docker ✅（跟n8n等服务统一管理）
```

## 总结

**Local by Flywheel**：个人开发者首选，5分钟起站，免费，Live Link是杀手功能。

**DevKinsta**：Kinsta用户必备，一键推送到生产环境省去部署麻烦。

**手动Lnmp/[Docker](https://www.docker.com/?ref=YOUR_REF_CODE)**：适合有运维经验、需要跟其他Docker服务集成的开发者，或者想本地复现VPS生产环境的场景。

## 相关阅读

- [WordPress Docker安装完整指南：Lnmp之外的另一种选择](https://2026-04-25-wordpress-docker-installation-complete-guide-an-al)
- [WordPress HTTPS配置与SSL证书：踩坑全记录](https://2026-04-26-wordpress-https-ssl-setup-all-the-lets-encrypt-tra)
- [n8n自托管Docker部署踩坑全记录](https://2026-04-27-n8n自托管docker部署踩坑全记录postgresql时区反向代理的5个真实问题)

## [WordPress](https://yaohehe.github.io/开发推荐书籍

如果你想深入学习 [WordPress]( 插件和主题开发，我强烈推荐这本 **[WordPress Plugin Development](https://www.amazon.com/dp/1803237263?tag=techpassive-20)**（ISBN 1803237263），我自己在项目中参考过。
