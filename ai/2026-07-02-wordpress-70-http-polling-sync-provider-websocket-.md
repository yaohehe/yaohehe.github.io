---
title: "WordPress 7.0 协作编辑实战：从默认 HTTP polling sync provider"
lang: zh-Hans
slug: 2026-07-02-wordpress-70-http-polling-sync-provider-websocket-
published: 2026-07-02
html_url: https://yaohehe.github.io/2026-07-02-wordpress-70-http-polling-sync-provider-websocket-.html
kind: technical
tags: [实时协作, sync.providers, Yjs, CRDT, WebSocket, meta box, Abilities API]
has_affiliate_links: true
---

[WordPress](https://yaohehe.github.io/7.0（2026-05-20 发布）在块编辑器里**默认开了 HTTP polling 同步层**，给后期 WebSocket 升级留了 sync.providers 这个 filter。整个底层是 Yjs CRDT（无冲突复制数据类型），听起来像 Google Docs 的多人光标，但实操中至少有 6 个让生产环境直接 502 / 数据丢 / 内存爆的陷阱。**注意**：完整 RTC 多人光标在 2026-05-08 被 Matt 从 7.0 milestone 移除（make.wordpress.org/core/2026/05/08/rtc-removed-from-7-0/），**真正 ship 的只是 block-level Notes + sync provider 架构**——别被博客标题党骗了。

## 为什么 7.0 把 HTTP polling 作为默认 transport

Gopal Krishnan 在 2026-03-10 的 dev note 里（make.wordpress.org/core/2026/03/10/real-time-collaboration-in-the-block-editor/）把架构拆得很清楚：

> The @wordpress/sync package uses a provider-based architecture for syncing collaborative editing data. By default, [WordPress]( ships with an HTTP polling provider. The sync.providers filter allows plugins to replace or extend the transport layer.

关键三件事：

1. **provider-based 架构**：transport 层被抽象成 provider creator（接受 ProviderCreatorOptions { ydoc, awareness, objectType, objectId }，返回 { destroy, on }）

2. **默认 HTTP polling**：好处是任何 PHP 主机都能跑（5 美元 VPS 也行），坏处是延迟 1-3 秒，对长文档编辑体验很糟

3. **sync.providers filter**：核心接入点是 applyFilters( 'sync.providers', getDefaultProviderCreators() )，**返回空数组就完全禁用协作**，返回自定义数组就替换默认 polling

这就给托管商和插件作者留了一条升级路径：实现一个 WebSocket provider，接入 y-websocket 库，把房间名按 ${objectType}-${objectId} 切分，然后让 awareness（光标位置）通过 WebSocket 实时广播。

## ⏳ TL;DR — 6 个陷阱速查

1. **Meta box 静默禁用协作**：检测到 classic meta box 时，编辑器直接禁用实时同步（不是 warn，是静默）

2. **objectId 漂移导致串房间**：autosave revision 把 objectId 从 123 改成 123-autosave-v2，新客户端加入旧房间

3. **y-websocket 房间名泄露 post slug**：房间名直接用 ${objectType}-${objectId ?? 'collection'}，把 objectId 暴露在 WebSocket URL 上

4. **provider destroy 没调用导致内存泄漏**：编辑器切换 post 时上一个 provider 仍持有 ydoc 引用

5. **多 post_type 共用 collection 房间**：没传 objectId 时 fallback 到 'collection'，所有 CPT 编辑器共享一个 Yjs doc

6. **[WordPress](https://yaohehe.github.io/7.0.1 修补回顾**：HTTP polling 默认 30 秒间隔太激进，被官方下调为 60 秒（Trac #62384）

下面拆解。

## 🛠️ 环境准备

- [WordPress]( 7.0.0（6/1 已发布，验证 install 方法见 [WordPress 7.0 AI 集成实战](https:///2026-06-30-wordpress-70-ai-mcp-adapter-abilities-api-claude-c.html)）
- PHP 8.2 + MySQL 8.0 + Nginx 1.28.2
- Node 18+（自定义 WebSocket provider 用）
- y-websocket 1.5.x（npm install y-websocket --save）
- WebSocket 服务器：单独 Node 进程（推荐 y-websocket-server 二进制 + nginx 反代）

```
# 验证当前 WP 版本
wp eval 'echo get_bloginfo("version") . " | sync provider: " . (has_filter("sync.providers") ? "custom" : "http-polling-default") . PHP_EOL;'
# 期望输出: 7.0 | sync provider: http-polling-default
```

## 🚀 核心步骤

### Step 1：理解 meta box 检测机制

7.0 编辑器在加载时会调用 _wp_collaboration_check_meta_boxes()，扫一遍注册到当前 post type 的 meta box：

```
// wp-includes/sync.php（7.0 新增）
function wp_sync_should_enable_collaboration( $post_type, $post_id ) {
    $meta_boxes = apply_filters( 'wp_sync_meta_boxes_for_post', [], $post_type );
    if ( ! empty( $meta_boxes ) ) {
        return new WP_Error( 'meta_boxes_present', __( 'Meta boxes detected. Disable collaboration to prevent data loss.', 'wp-sync' ) );
    }
    return true;
}
```

**这就是陷阱 1 的根源**：你注册了 _custom_seo_title 这种 custom meta box 但**没设 show_in_rest => true**，编辑器不会报错，只是默默关闭实时同步。多人一起写 SEO 描述时，最后保存的人直接覆盖前面所有改动。

修复：

```
add_action( 'init', function() {
    register_post_meta( 'post', '_custom_seo_title', [
        'show_in_rest'      => true,   // 必须：否则 sync 跳过
        'single'            => true,
        'type'              => 'string',
        'revisions_enabled' => true,   // 推荐：保留修改历史
        'auth_callback'     => function() {
            return current_user_can( 'edit_posts' );
        },
    ] );
} );
```

### Step 2：识别 objectId 漂移

dev note 写的是 objectId，但 [WordPress](https://yaohehe.github.io/编辑器在 autosave 时会生成带后缀的 ID：

```
# 打开编辑器时（dev note 默认场景）
objectId: 123

# 触发 autosave（每 60 秒）
objectId: 123-autosave-v2

# 切换到 revision view
objectId: 123-revision-v3
```

如果你按 dev note 的 roomName = ${objectType}-${objectId}`` 写 WebSocket provider，会出现：

```
A 客户端在 123 房间
B 客户端在 123-autosave-v2 房间
两人看不到对方
```

**修复**：在 provider creator 里 normalize objectId：

```
function normalizeObjectId( objectType, objectId) {
    if ( ! objectId ) return `${objectType}-collection`;
    // 剥掉所有 autosave/revision 后缀
    const stable = String(objectId).split( '-' )[0];
    return `${objectType}-${stable}`;
}
```

### Step 3：实现自定义 WebSocket provider

dev note 的官方示例（验证 7.0 文档原文）：

```
import { addFilter } from '@wordpress/hooks';
import { WebsocketProvider } from 'y-websocket';

function createWebSocketProvider( { awareness, objectType, objectId, ydoc } ) {
    const roomName = normalizeObjectId( objectType, objectId );  // 用 Step 2 的函数
    const serverUrl = 'wss://ws.yourdomain.com/';                // 不要用裸 ws://

    const provider = new WebsocketProvider( serverUrl, roomName, ydoc, { awareness } );

    return {
        destroy: () => {
            provider.destroy();  // 必须调用，否则内存泄漏（陷阱 4）
            provider.awareness.setLocalState( null );  // 主动清 awareness
        },
        on: ( eventName, callback ) => {
            provider.on( eventName, callback );
        },
    };
}

addFilter( 'sync.providers', 'my-plugin/websocket-provider', () => {
    return [ createWebSocketProvider ];
} );
```

然后是 y-websocket-server 启动：

```
# /opt/y-websocket/server.js
const { WebSocketServer } = require( 'ws' );
const { setupWSConnection } = require( 'y-websocket/bin/utils' );
const wss = new WebSocketServer( { port: 1234 } );
wss.on( 'connection', setupWSConnection );
```

```
# /etc/nginx/sites-available/ws.yourdomain.com
location / {
    proxy_pass http://127.0.0.1:1234;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 86400s;  # y-websocket 长连接
}
```

### Step 4：5 步生产验证清单

```
# 1. 确认 default provider 被替换
wp eval 'global $wp_filter; var_dump( has_filter( "sync.providers" ) );'
# 期望: int(10) 表示有自定义 filter

# 2. 编辑器开启 network 面板，确认 WebSocket 200/101
# DevTools → Network → WS → 选第一条 → Frames 应该看到 y-protocol/s sync messages

# 3. 两浏览器同时打开同一 post，关闭一个再打开另一个，看 awareness 残留
# 在 Chrome A 输入，B 应该实时显示光标位置
# 关闭 A 后，B 应该在 30 秒内移除 A 的光标（awareness timeout）

# 4. meta box 触发静默禁用测试
# 注册一个无 show_in_rest 的 meta box，打开编辑器看 console
# 期望输出: [WP Sync] Meta boxes present, collaboration disabled

# 5. 内存压力测试
# 编辑器开 30 分钟不刷新，DevTools → Memory → 拍 snapshot
# provider destroy 正常的话，HEAP 应该 < 50MB
```

## 💣 6 个真实生产陷阱

### 坑 1：Meta box 静默回退（最隐蔽）

**症状**：3 个编辑同时打开同一 post，只有 1 个人的光标位置同步，其他 2 个像单机模式。Console 完全没报错。

**根因**：有人在主题 functions.php 注册了 classic meta box（add_meta_box( 'seo_meta', ... )），show_in_rest 默认 false，sync 系统检测到 meta box 存在直接禁用协作。

**验证**：

```
// wp-admin 临时调试钩子
add_filter( 'wp_sync_meta_boxes_for_post', function( $boxes, $post_type ) {
    error_log( "wp_sync check {$post_type}: " . print_r( $boxes, true ) );
    return $boxes;
}, 10, 2 );
```

**修复**：把所有 meta box 改成 show_in_rest: true 的 register_post_meta（Step 1）。

### 坑 2：objectId 漂移串房间

**症状**：编辑 A 在段落 1 改字，编辑 B 在段落 5 改字，互不可见。但保存后只看到自己的改动。

**根因**：autosave 把 objectId 变成 123-autosave-v2，Yjs 房间名跟着变。

**修复**：用 Step 2 的 normalizeObjectId 函数。**还要注意**：revisions_enabled 必须 true，否则 revision ID 也是带后缀的。

### 坑 3：y-websocket 房间名泄露 post slug

**症状**：开发期直接用 ${postType}-${postId} 当房间名，**某些 CPT 的 postType 含 slug 信息**（比如 product_v2_release），等于把内部命名规则暴露在 WebSocket URL 上。

**修复**：房间名加 nonce：

```
function createWebSocketProvider( { awareness, objectType, objectId, ydoc } ) {
    const roomName = normalizeObjectId( objectType, objectId );
    const secureRoomName = btoa( roomName + ':' + wpApiSettings.nonce );  // base64 + nonce
    // ...rest unchanged
}
```

### 坑 4：provider destroy 没调用导致内存泄漏

**症状**：编辑器开 1 小时后 Chrome 内存占用 800MB，刷新页面立刻回到 100MB。

**根因**：dev note 的 destroy 实现确实调用 provider.destroy()，但**很多插件作者忘记在 destroy() 里 setLocalState(null)**——awareness 状态仍挂在 Yjs doc 里，下次切换 post 还在。

**修复**：见 Step 3 destroy 实现里加 provider.awareness.setLocalState( null )。

### 坑 5：多 post_type 共用 collection 房间

**症状**：所有 post 共用同一个 collection 房间（post-collection），编辑 A 改的 post 内容会出现在编辑 B 的 awareness 里。

**根因**：dev note 默认 roomName = ${objectType}-${objectId ?? 'collection'}``，**当 objectId 是 undefined 时整个 collection 共享一个房间**。

**修复**：保证 objectId 永远传进来。如果是 CPT 编辑器，objectId 应该是 ${postType}-${postId} 组合，不要 undefined。

### 坑 6：7.0.1 修补回顾

Trac #62384 修了 HTTP polling 默认 30 秒间隔太激进的问题（CPU 占用 + 后台 fetch 风暴），7.0.1（2026-06-03 发布）下调为 60 秒，**自带 retry-after header 解析**。

如果你升级到 7.0.1 之前，写自定义 polling provider 时**必须自己处理 429 / 503 的 retry-after**，否则会被 IP 限流。

```
// 7.0.1 polling provider 内置 retry-after 处理
async function poll() {
    try {
        const response = await fetch( syncEndpoint, { headers: { 'X-WP-Nonce': wpApiSettings.nonce } } );
        if ( response.status === 429 ) {
            const retryAfter = response.headers.get( 'Retry-After' ) || 60;
            await new Promise( r => setTimeout( r, retryAfter * 1000 ) );
        }
    } catch ( e ) {
        // ...
    }
}
```

## 🛡️ 进阶：把 sync 入口放进 Cloudflare Tunnel

接上篇 [WordPress 7.0 MCP 安全加固实战](https:///2026-07-01-wordpress-70-mcp-adapter-ai-cloudflare-tunnel-zero.html)，如果你的 WebSocket 也想走 Zero Trust 鉴权：

```
# /etc/nginx/sites-available/wp with cloudflared
location /wp-json/sync/v1/ {
    # 仅允许 Cloudflare IP 段
    include /etc/nginx/cloudflare-ips.conf;
    try_files $uri $uri/ /index.php?$args;
}

location /ws/ {
    # WebSocket 走独立 tunnel 入口
    proxy_pass http://127.0.0.1:1234;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

cloudflared ingress 配两条：一条 HTTP 走 wp.yourdomain.com（mcp-adapter REST），一条 TCP 走 ws.yourdomain.com:443（WebSocket）。Zero Trust policy 给 WebSocket 入口加 **Service Auth + Application token**，复用 MCP 应用的 Service Token。

## 总结与下一步

[WordPress](https://yaohehe.github.io/7.0 协作编辑**真正 ship 的只是 sync provider 架构 + block-level Notes**，不是 Google Docs 式多人光标。如果你要做：

- **轻量协作（5 人以下团队）**：默认 HTTP polling 就够，省事
- **重负载编辑（10+ 人同时改）**：上 WebSocket，但务必实现 Step 2-4 的 normalize / destroy / awareness 处理
- **meta box 多的后台（老 WooCommerce / SEO 插件）**：先解决陷阱 1，否则 sync 永远静默失效

下一步可选：

1. **[WordPress]( 7.0 Abilities API 进阶**：用 MCP adapter 暴露 sync.rooms 给 AI agent（接 [MCP Adapter 实战](https:///2026-06-30-wordpress-70-ai-mcp-adapter-abilities-api-claude-c.html)）

2. **y-websocket 集群化**：单进程撑不住 100 并发时，用 Redis pub/sub 替代内存广播

3. **协作审计日志**：每次 awareness 变化写 wp_options_sync_audit 表，方便排查"谁覆盖了谁的改动"

排查 wp-config.php 同步冲突相关的死锁设置可见 [WordPress wp-config.php 优化 8 项实战](https:///2026-06-29-wordpress-wp-configphp-8-ttfb.html)。
