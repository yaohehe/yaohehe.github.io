---
title: "WordPress Core Web Vitals 2026 实战"
lang: zh-Hans
slug: 2026-06-12-wordpress-core-web-vitals-2026-lcpinpcls
published: 2026-06-12
html_url: https://yaohehe.github.io/2026-06-12-wordpress-core-web-vitals-2026-lcpinpcls.html
kind: technical
tags: [Core Web Vitals, LCP, INP, CLS, Speculation Rules API, Perfmatters, 性能优化]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-06-12-wordpress-core-web-vitals-2026-the-smallest-fix-se-en.html
---

声明：本文包含 Amazon 联盟链接，通过它购买我可能获得佣金。它不影响我对工具的真实评价——下文会同时给出"不用付费插件"和"用付费插件"两套方案，你自己挑。

## 为什么要现在修 Core Web Vitals

Google 在 2024 年 3 月把 INP（Interaction to Next Paint）正式纳入 Core Web Vitals，替代了 FID。截至 2025 年末，根据 corewebvitals.io 基于 CrUX 数据的报告，**只有约 44% 的 [WordPress](https://yaohehe.github.io/站点在 mobile 端能同时通过 LCP/INP/CLS 三项**——也就是说，超过一半的 [WordPress]( 站在 Google 眼里"用户体验不达标"。

三项指标的"Good"阈值（基于 75% 访客的真实数据）：

- **LCP（Largest Contentful Paint）**：< 2.5 秒。衡量首屏最大元素（通常是首图或 H1 块）渲染完成的时间。
- **INP（Interaction to Next Paint）**：< 200 毫秒。衡量用户点击/输入/滚动后到浏览器给出视觉反馈的延迟。
- **CLS（Cumulative Layout Shift）**：< 0.1。衡量页面元素的意外位移（图片/广告/字体加载时把内容顶下去）。

这三个数字对**真实用户**意味着：LCP 决定"我点开链接看到内容要等多久"，INP 决定"我点了按钮它多久才响应"，CLS 决定"我正在看的内容会不会突然被推下去"。

## 先定位问题：用 PageSpeed Insights 抓真实数据

不要凭感觉改。打开 https://pagespeed.web.dev/，输入你的 URL，分别跑 Mobile 和 Desktop 各一次。重点看三块：

1. **"Discover what your real users are experiencing"** —— 这是 CrUX 真实用户数据，28 天滚动平均值。如果这块三项都是绿色，恭喜你，**真实用户体验已经达标**，剩下的优化只是锦上添花。

2. **"Diagnose performance issues"** —— 这是 Lighthouse 模拟数据。它会告诉你具体哪个元素拖慢了 LCP、哪个 JS 阻塞了 INP、哪个图片没设置宽高造成 CLS。

3. **"Audits" 列表** —— 找红色和橙色的项，按"修改成本"排序：

最容易修的（几乎零成本）：

- Serve images in next-gen formats（用 WebP/AVIF）
- Efficiently encode images（图片压缩）
- Properly size images（图片尺寸匹配）
- Defer offscreen images（首屏外图片懒加载）
- Eliminate render-blocking resources（CSS/JS 异步化）

需要改配置的（中等成本）：

- Reduce unused CSS
- Reduce unused JavaScript
- Minimize main-thread work（主线程任务长任务）
- Third-party usage（第三方脚本阻塞）

几乎要重写的（高成本）：

- Avoid an excessive DOM size（DOM 节点 > 1500）
- Avoid large layout shifts（CLS 根本性问题）
- Avoid non-composited animations

下面这套"最小修复集"只解决前两类，**不动 PHP 主题代码**，适合 90% 的 [WordPress]( 站。

## LCP 不达标的 4 个最常见根因

### 根因 1：首图没有 preload，浏览器发现得太晚

现象：PageSpeed 里"LCP element"是一个  或 ，旁边写着"LCP image was not preloaded"。

修复：在 functions.php 或主题 header.php 的  里加 preload hint。

```

```

fetchpriority="high" 是关键——它告诉浏览器"这张图比其他资源都优先"。如果你的首图是 [WordPress]( 特色图片（featured image），可以用主题钩子动态注入：

```
add_action('wp_head', function() {
    if (is_singular() && has_post_thumbnail()) {
        $img = wp_get_attachment_image_src(get_post_thumbnail_id(), 'full');
        if ($img && $img[0]) {
            echo '';
        }
    }
});
```

注意：preload 不要滥用，**只对 LCP 元素那张图 preload**。preload 5 张图 = 把带宽全占满，反而拖慢首屏。

### 根因 2：首图是 PNG/JPG，没用 WebP/AVIF

现象：PageSpeed 里"Serve images in next-gen formats" 报警。

修复：用 [ShortPixel](https://shortpixel.com/)、Imagify 或 [WordPress](https://yaohehe.github.io/自带（5.8+）的图片格式转换。WebP 比 JPG 小 25-35%，AVIF 比 JPG 小 40-50%。我自己在用的工作流是：上传原图 → Imagify 自动转 WebP + 压缩 80% 质量 → 前端通过  标签按浏览器支持度降级。

### 根因 3：响应式图片没设置 srcset

现象：手机端加载了一张 1920px 宽的桌面图，浪费带宽。

修复：[WordPress]( 4.4+ 自动给上传到媒体库的图加 srcset。**检查你的主题是否在 img 标签上输出了 srcset 属性**——很多自定义主题为了"控制图片渲染"把 srcset 删了。找回它的方法是在 functions.php 里：

```
add_filter('wp_calculate_image_srcset', '__return_true');
remove_filter('wp_calculate_image_srcset', '__return_false');
```

或者用 Perfmatters 的"Remove Unused Image Sizes" 配合 "Responsive Images" 选项。

### 根因 4：渲染阻塞 CSS 在  里同步加载

现象：PageSpeed 里"Eliminate render-blocking resources" 报警，CSS 文件在  里同步加载。

修复：把非首屏 CSS（评论区样式、联系表单样式、页脚样式）移到  底部异步加载。

最直接的方法是用 Perfmatters 的 "CSS" 选项卡，勾选 "Remove Unused CSS"（基于 Chrome Coverage 数据生成 critical CSS），把非首屏 CSS defer 加载。或者用 Autoptimize 的"聚合+异步"功能。

## INP 不达标的 3 个最常见根因

INP 拖后腿的最大元凶是 **JavaScript 主线程长任务**。PageSpeed 报告会指出具体哪个 JS 文件阻塞了多少毫秒。

### 根因 1：第三方脚本直接塞在

现象：Google Analytics、Facebook Pixel、Hotjar、广告脚本都在  里同步加载，每个 50-200ms 阻塞主线程。

修复：用 async 或 defer 属性。async 是下载完就执行（不保证顺序），defer 是下载完等 HTML 解析完再执行（保证顺序）。**对 INP 来说，defer 通常更好**——它让出主线程给首屏渲染。

在 functions.php 里批量加 defer：

```
add_filter('script_loader_tag', function($tag, $handle) {
    // 排除 jQuery 和你自己的核心脚本
    if (is_admin()) return $tag;
    $scripts_to_defer = ['ga', 'gtag', 'fbevents', 'hotjar'];
    foreach ($scripts_to_defer as $s) {
        if (strpos($handle, $s) !== false) {
            return str_replace(' src', ' defer src', $tag);
        }
    }
    return $tag;
}, 10, 2);
```

### 根因 2：主题或页面构建器自带臃肿 JS

[Elementor](https://elementor.com/)、[Divi](https://www.elegantthemes.com/)、Avada 这些页面构建器在每个页面都加载 200-500KB 的 JS，即使你没用它们的组件。

修复方案，按推荐度排序：

- **生成器换成 [GeneratePress](https://generatepress.com/) / [Kadence](https://www.kadencewp.com/) / Blocksy** —— 这些主题的 frontend JS < 50KB。
- **或者用 Perfmatters 的 "Script Manager"** —— 按页面/文章类型禁用不必要的 JS。比如在"关于我"页面禁用 WooCommerce JS、在普通文章页禁用 Contact Form 7 JS。
- **或者用 Plugin Organizer** —— 按 URL 模式禁用插件。功能类似 Script Manager，免费。

### 根因 3：[WordPress](https://yaohehe.github.io/6.8+ 的 Speculation Rules API 没用上

[WordPress]( 6.8（2025 年 4 月发布）把 Chrome 的 Speculation Rules API 集成进 core，**默认启用 prefetch 模式**——浏览器会在用户悬停链接时预取下一页的 HTML/数据。这样用户真的点击时，目标页几乎是即时的。

```

{
  "prerender": [{
    "where": { "and": [{"href_matches": "/*"}] },
    "eagerness": "moderate"
  }]
}
```

eagerness: moderate 是关键——浏览器在用户悬停链接 200ms 后才 prerender，不会在用户快速滑动时浪费资源。eagerness: conservative（点击时才 prerender）更保守，资源占用更少，但即时感没那么强。

注意：Speculation Rules API **只支持 Chromium 内核**（Chrome 109+、Edge 109+、Opera 95+），Firefox 和 Safari 暂不支持。但你的访客如果 70% 以上在 Chrome 上，这个 API 能直接让 LCP 和 INP 都改善，因为"下一页已经在内存里"了。

## CLS 不达标的 3 个最常见根因

CLS 的本质是"页面元素加载晚了，把它前面的内容挤下去"。

### 根因 1：图片/视频/iframe 没设置 width/height

现象：图片加载前，浏览器不知道它多大，加载完突然把后面的内容顶下去。

修复：HTML5 时代，**给所有  加 width 和 height 属性**（CSS 的 width/height 不算数，必须是 HTML 属性）：

```

```

[WordPress]( 上传的图默认会自动加 width/height，但**注意检查你的主题是否输出了它们**——有些"懒加载优化"插件会移除 width/height。

### 根因 2：Web 字体加载造成 FOIT/FOUT

现象：浏览器先用 fallback 字体渲染文字，等 Web 字体下载完再切换，字号/行高突然变化，把下面的内容顶下去。

修复：用 font-display: optional 或 font-display: swap + size-adjust：

```
@font-face {
  font-family: 'Inter';
  src: url('inter.woff2') format('woff2');
  font-display: swap;
  size-adjust: 100%;
  ascent-override: 90%;
  descent-override: 22%;
  line-gap-override: 0%;
}
```

size-adjust 和 override 属性是 2026 年字体优化的最佳实践——它让 fallback 字体在视觉上**尽量接近** Web 字体，切换时不产生位移。

### 根因 3：广告/嵌入内容没有预留空间

现象：广告位是空的（高度 0），广告加载后突然把内容顶下去。

修复：给广告容器写死 height：

```

```

## 把"下次访问"也加速：Speculation Rules 实战配置

Speculation Rules API 完整的"中等激进"配置（推荐放在主题的 header.php 或子主题的 functions.php 注入）：

```

{
  "prerender": [{
    "where": {
      "and": [
        {"href_matches": "/*"},
        {"not": {"href_matches": ["/wp-admin/*", "/cart", "/checkout", "/my-account*"]}}
      ]
    },
    "eagerness": "moderate"
  }],
  "prefetch": [{
    "where": {
      "and": [
        {"href_matches": "/*"},
        {"not": {"href_matches": ["/wp-admin/*"]}}
      ]
    },
    "eagerness": "conservative"
  }]
}
```

这段配置：

- 对**文章页**启用 prerender（用户读完一篇可能点下一篇，prerender 让下一篇瞬间打开）
- 对**所有页面**启用 prefetch 作为兜底（即使浏览器不支持 prerender 也至少预取 HTML）
- **排除 wp-admin/购物车/结账/账户页**——这些页 prerender 会浪费资源（购物车是动态的）

## 30 分钟最小修复清单

按"成本从低到高"排序，每条 5-10 分钟，30 分钟搞定：

1. **生成器主题切换**（如果你是 [Elementor](https://elementor.com/)/[Divi](https://www.elegantthemes.com/)/Avada 用户）—— 一次性最大收益。

2. **图片转 WebP**（用 [ShortPixel](https://shortpixel.com/)/Imagify 批量处理 media library）—— 一次处理，受益永久。

3. **加 Speculation Rules 脚本**（按上面代码直接粘贴）—— 一行 JS，立刻让跨页跳转变快。

4. **第三方脚本加 defer**（GA/Pixel/Hotjar）—— 5 行 PHP。

5. **Web 字体 size-adjust**（按上面 CSS）—— 10 行 CSS。

6. **图片 width/height 属性**（检查主题输出）—— 可能要改主题。

7. **广告位预留空间**（写死 height）—— 3 分钟。

8. **Perfmatters 启用 Remove Unused CSS + Script Manager**（付费插件，一次配置）—— 1 小时但收益最大。

## 验证

改完后做两件事：

1. **30 天后再看 CrUX 数据** —— PageSpeed Insights 顶部的"Real Users"标签是 28 天滚动平均，刚改完看不到效果。要给 Google 留时间收集新数据。

2. **Search Console → Experience → Core Web Vitals** —— 这里能看到 Google 把你每个 URL 分到"Good/Needs Improvement/Poor"三档，按"Poor"清单逐个修。

## 这套方案的成本

- **时间**：30 分钟（不用插件）到 2 小时（用 Perfmatters 全套）
- **金钱**：免费方案完全够用。Perfmatters 标准版 $59.50/年（https://perfmatters.io/），Plus 版 $124.50/年，包含 Script Manager 的全部能力。
- **风险**：极低。所有修改都是加法（preload/speculation rules/width-height）或者外部 JS 异步化，不动核心 PHP。

如果你想用 Perfmatters 节省配置时间，👉 [在 Perfmatters 官网查看（联盟链接）](https://perfmatters.io/) 首年有折扣。

## 你可能也想看

- 上一篇文章：[LiteSpeed Cache vs W3 Total Cache 横评（2026）](https://yaohehe.github.io/2026-06-08-wordpress-2026-litespeed-cache-vs-w3-total-cache-v.html) —— 后端缓存怎么选
- 数据库优化：[WordPress meta_query 慢查询优化实战（2026）](https://yaohehe.github.io/2026-06-10-wordpress-meta_query-wp_query-2026.html) —— wp_postmeta 索引 + meta_query 写法
- 数据库系列：[wp_options autoload 清理（2026）](https://yaohehe.github.io/2026-06-11-wordpress-wp_options-autoload-2026.html) —— autoload < 1MB 阈值

把这三块（后端缓存 + 数据库 + 前端 Core Web Vitals）合起来，[WordPress]( 性能优化的"前后端闭环"就齐了。
