---
title: "WordPress WooCommerce支付网关配置避坑指南"
lang: zh-Hans
slug: 2026-05-24-wordpress-woocommerce-stripe-vs-paypal-2026
published: 2026-05-24
html_url: https://yaohehe.github.io/2026-05-24-wordpress-woocommerce-stripe-vs-paypal-2026.html
kind: technical
tags: [WooCommerce, WordPress支付, Stripe配置, PayPal设置, 电商建站, 跨境支付]
has_affiliate_links: true
---

我在 WooCommerce 上线的第一周，就遇到了支付问题：客户结账后告诉我"付完款订单状态还是等待付款"。查了 Stripe 后台——Webhook 根本没有送达。两天后换了 PayPal，又出现"跳转到 PayPal 后购物车自动清空"的问题。

这两个问题让我损失了大约 $300 的潜在订单。我花了整整两周才把两个网关都调通。

如果你也在配置 WooCommerce 支付，这篇文章的踩坑记录能让你少走同样的弯路。

---

## 为什么大多数 WooCommerce 教程不讲支付配置的坑？

因为支付网关配置看起来简单（装插件→填 API Key→完成），但 Webhook 回调、跨_currency 结算、测试模式切换这些环节在官方文档里讲得很模糊，而且每个店的环境不同，同样的配置可能在这个店能用、在那个店就挂。

Stripe 和 PayPal 是 WooCommerce 最主流的两个选择，市场份额合计约 65%（Statista 2025 数据）。本文重点讲两者在 WooCommerce 上的配置差异和常见报错。

---

## 前置准备

- 已安装 [WordPress](https://yaohehe.github.io/6.x 以上）
- 已安装 WooCommerce（免费插件）
- 已安装 Stripe Payment Gateway for WooCommerce 或 PayPal Checkout Payment Gateway
- PHP 8.1+（Stripe 插件要求）
- SSL 证书（HTTPS 必须，Stripe 和 PayPal 都要求）

---

## Stripe 配置：Webhook 一直是 404 的根本原因

### 问题描述

Stripe 后台显示 Webhook 投递失败，错误信息：23 requests returned HTTP 404, indicating the URL doesn't exist。

### 原因一：Nginx 缓存或防火墙拦截了 /wc-api/ 路径

Stripe 的 Webhook 端点是 /wc-api/WC_Gateway_Stripe，这是一个特殊的 [WordPress]( REST 端点。如果你的 Nginx 配置里有泛泛的 404 处理（比如将所有未知路径重定向到首页），或者有缓存插件（WP Super Cache、LiteSpeed Cache）在该路径上返回了 HTML 页面而非 200 状态，Stripe 的服务器会收到 404。

**解决方案：**

在 Nginx 配置中，为 Webhook 路径添加显式排除：

```
# 在 server {} 块内添加
location = /wc-api/WC_Gateway_Stripe {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    # 禁止对该路径使用任何缓存
    proxy_cache_bypass 1;
    expires -1;
    add_header Cache-Control "no-store, no-cache, must-revalidate";
}
```

如果你使用 LiteSpeed Cache，在插件设置里将 /wc-api/* 加入缓存排除列表（LiteSpeed Cache → Cache → Excludes → Add URLs）。

### 原因二：REST API 被某些插件破坏了

有的安全插件（如 [Wordfence](https://www.wordfence.com/)、[Sucuri](https://sucuri.net/)）会把 /wp-json/ 和 /wc-api/ 路径的访问当作可疑行为屏蔽。检查 [Wordfence](https://www.wordfence.com/) → All Options →禁止访问 wp-json/* 相关的规则是否有开启。

**验证命令：**

```
# 在服务器上测试 Webhook 端点是否返回 200
curl -I https://yourdomain.com/wc-api/WC_Gateway_Stripe
# 应该返回: HTTP/2 200
# 而不是: HTTP/2 404 或 HTTP/2 302
```

### 原因三：Webhook URL 配置错误

Stripe 后台显示的 Webhook URL 格式应为：https://yourdomain.com/wc-api/WC_Gateway_Stripe

如果你的站点使用了 Cloudflare 或其他 CDN，需要在 Cloudflare 设置里将 /wc-api/* 路径设置为 "Bypass cache"，否则 CDN 可能会缓存错误的响应。

**完整配置步骤：**

1. 在 [WordPress](https://yaohehe.github.io/后台 → WooCommerce → Settings → Payments → Stripe → Settings

2. 点击 "Configure connection" → Account details → Webhook settings

3. 确认 Webhook URL 正确（检查是否多了 / 或拼写错误）

4. 在 Stripe 后台 → Developers → Webhooks → 选择你的端点 → 查看 "Recent deliveries" 状态

---

## PayPal 配置：结账后购物车清空的真实原因

### 问题描述

客户点击"用 PayPal 付款"，跳转到 PayPal 完成支付后，返回商店时购物车是空的，订单状态显示"等待付款"。

### 原因一：PayPal Return URL 与 Session 不一致

WooCommerce 在跳转到 PayPal 时会传递一个 session token，PayPal 返回时需要用这个 token 恢复购物车。如果返回 URL 中 session 参数丢失，返回后 WooCommerce 就找不到原始购物车了。

**这通常发生在以下情况：**

- 你的站点启用了 HTTPS → HTTP 混合内容（部分资源仍在 HTTP）
- 第三方主题或插件覆盖了 WooCommerce 的 return_url
- CDN 意外改变了 URL 参数

**检查方法：**

在 WooCommerce → Settings → Payments → PayPal → Settings 里，确认以下设置：

- **Enabled**: YES
- **PayPal Sandbox**: 根据需要（测试时开，上线前关）
- **Debug Log**: 开启（方便排查问题）
- **Receiver Email**: 你的 PayPal 注册邮箱

确认 Return URL 设置为：https://yourdomain.com/checkout/order-received/

### 原因二：PayPal API 凭证配置错误

如果你使用的是旧版 PayPal 插件（而非 WooCommerce 自带的 PayPal Checkout），需要手动输入：

- **Client ID** 和 **Secret**：在 https://developer.paypal.com/ 的 Dashboard → My Apps & Credentials → REST API apps 中创建
- 确保 App 的 Redirect URLs 和 Webhook URLs 在 PayPal 开发者后台正确配置

**测试方法：**

使用 PayPal Sandbox（沙盒模式）进行测试：在 WooCommerce → Settings → Payments → PayPal → Settings 中开启 "PayPal Sandbox"，然后用沙盒账号完成一次支付，观察返回后订单状态是否正确。

---

## Stripe vs PayPal：跨国电商选择哪个更划算？

这是最常见的纠结。以下是 2026 年的实际费用对比，基于公开的官方定价页面。

### 费用对比

| 维度 | Stripe | PayPal |
|---|---|---|
| 国内交易手续费 | 2.9% + $0.30 | 2.9% + $0.30 |
| 国际卡手续费 | +1.5% | +1.5%（部分情况更高） |
| 货币转换费 | +1%（结算货币不匹配时） | 较高，浮动 |
| 结账体验 | 内嵌（用户不离开你的站） | 跳转（离开站点去 PayPal 页面） |
| 移动端体验 | 更好，卡片输入体验流畅 | 跳转后依赖 PayPal 移动端体验 |

**结论：**

- 如果你的客户主要在欧美、习惯刷卡，Stripe 的内嵌支付体验更好，转化率更高（平均减少 10-23% 的结账放弃率，数据来源：Stripe 官方案例研究）
- 如果你的客户有很多 PayPal 余额或习惯用 PayPal 账户支付（比如欧洲用户），则需要 PayPal
- 两者并不互斥，**可以同时开启**，让客户自己选择

---

## 我最终的配置方案（两周踩坑后的结果）

在测试了多种组合后，我的生产环境配置如下：

- **Stripe**：开启（主要支付网关，处理美元/欧元/英镑）
- **PayPal**：开启（备用，为习惯 PayPal 的客户服务）
- **WooCommerce Payments**：不启用（功能不如 Stripe 完善）

关键配置：

1. WooCommerce → Settings → Payments → 两者都开启

2. Stripe Webhook URL 通过 Nginx 配置显式放行，排除所有缓存

3. PayPal Return URL 手动验证为 /checkout/order-received/

4. 测试模式（Sandbox）确认两者都正常工作后再切换到线上

---

## 快速故障排查表

| 问题 | 最可能的原因 | 解决方法 |
|---|---|---|
| Stripe Webhook 404 | 缓存插件拦截了 /wc-api/ | 排除缓存 + Nginx 配置 |
| PayPal 返回后购物车空 | Return URL session 丢失 | 检查 HTTPS 混合内容 |
| 支付后订单状态不变 | Webhook 未送达 | 查 Stripe 后台 deliveries |
| 客户无法付款 | API 凭证失效 | 重新生成 Client ID/Secret |
| 跨国交易费用比预期高 | 未使用本地货币结算 | 在 Stripe 设置结算货币为客户支付货币 |

---

## 推荐行动

如果你正在配置 WooCommerce 支付，按以下顺序操作：

1. **先配置 Stripe**，测试 Webhook 是否正常送达（Stripe 后台 → Webhooks → Recent deliveries 查看状态）

2. **再配置 PayPal**，测试返回后订单是否正确

3. **最后同时开启两者**，让客户自己选

---

## 总结

支付网关配置是 WooCommerce 建站中最容易被低估的一环。Webhook 不通、Session 丢失、费用计算错误——每一个问题都会直接影响你的收入。我的建议是：先用 Stripe 默认配置跑通，再加 PayPal，最后做好费用监控。跨_currency 结算时，时刻关注你的实际到账金额，而不是只看 Stripe/PayPal 公布的费率。

---

*本文信息截至 2026 年 5 月，费率以官方最新公告为准。建议配置前查阅 [Stripe 官方定价](https://stripe.com/pricing) 和 [PayPal 商家费率](https://www.paypal.com/us/business/accept-payments)。*
