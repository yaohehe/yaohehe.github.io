---
title: "WordPress 7.0 Real-Time Collaboration Hands-On"
lang: en
slug: 2026-07-02-wordpress-70-real-time-collaboration-hands-on-from-en
published: 2026-07-02
html_url: https://yaohehe.github.io/2026-07-02-wordpress-70-real-time-collaboration-hands-on-from-en.html
kind: technical
tags: [real-time collaboration, sync.providers, Yjs, CRDT, WebSocket, meta box, Abilities API]
has_affiliate_links: true
---

[WordPress](https://yaohehe.github.io/7.0 (released 2026-05-20) ships an HTTP polling sync layer by default in the block editor and exposes the sync.providers filter for WebSocket upgrades. The data layer is Yjs CRDT (Conflict-free Replicated Data Type), which sounds like Google Docs multi-cursor, but at least 6 real production pitfalls will 502 / lose data / blow up memory. **Important caveat**: full RTC (real-time collaboration) was removed by Matt from the 7.0 milestone on 2026-05-08 (make.wordpress.org/core/2026/05/08/rtc-removed-from-7-0/), **what actually shipped is block-level Notes + sync provider architecture**—don't get fooled by blog headlines.

## Why 7.0 Picks HTTP Polling as the Default Transport

Gopal Krishnan's dev note on 2026-03-10 (make.wordpress.org/core/2026/03/10/real-time-collaboration-in-the-block-editor/) tears down the architecture cleanly:

> The @wordpress/sync package uses a provider-based architecture for syncing collaborative editing data. By default, [WordPress](https://yaohehe.github.io/ships with an HTTP polling provider. The sync.providers filter allows plugins to replace or extend the transport layer.

Three key points:

1. **Provider-based architecture**: the transport layer is abstracted into a provider creator (takes ProviderCreatorOptions { ydoc, awareness, objectType, objectId }, returns { destroy, on })

2. **HTTP polling default**: works on any PHP host (even a $5 VPS), but the latency is 1-3s which feels terrible for long-document editing

3. **sync.providers filter**: the integration entry point is applyFilters( 'sync.providers', getDefaultProviderCreators() ), **returning an empty array disables collaboration entirely**, returning a custom array replaces the default polling

This leaves hosts and plugin authors an upgrade path: implement a WebSocket provider, hook up the y-websocket library, shard rooms by ${objectType}-${objectId}, then broadcast awareness (cursor positions) via WebSocket in real time.

## ⏳ TL;DR — 6 Pitfalls Cheat Sheet

1. **Meta box silently disables collaboration**: when classic meta boxes are detected, the editor disables real-time sync without warning

2. **objectId drift splits rooms**: autosave revisions change objectId from 123 to 123-autosave-v2, new clients join the wrong room

3. **y-websocket room name leaks post slug**: room name uses ${objectType}-${objectId ?? 'collection'}, exposing objectId in the WebSocket URL

4. **provider destroy never called → memory leak**: when the editor switches posts the previous provider still holds a ydoc reference

5. **Multiple post_types share the collection room**: when objectId is missing it falls back to 'collection', all CPT editors share one Yjs doc

6. **[WordPress](https://yaohehe.github.io/7.0.1 patch retrospective**: the HTTP polling default 30s interval was too aggressive, officially relaxed to 60s (Trac #62384)

Breakdown below.

## 🛠️ Prerequisites

- [WordPress](https://yaohehe.github.io/7.0.0 (released 2026-05-20, install method verified in [WordPress 7.0 AI Integration](https:///2026-06-30-wordpress-70-ai-integration-hands-on-connect-claud-en.html))
- PHP 8.2 + MySQL 8.0 + Nginx 1.28.2
- Node 18+ (for custom WebSocket provider)
- y-websocket 1.5.x (`npm install y-websocket --save`)
- WebSocket server: separate Node process (recommend y-websocket-server binary + nginx reverse proxy)

```
# Verify current WP version
wp eval 'echo get_bloginfo("version") . " | sync provider: " . (has_filter("sync.providers") ? "custom" : "http-polling-default") . PHP_EOL;'
# Expected: 7.0 | sync provider: http-polling-default
```

## 🚀 Core Steps

### Step 1: Understand the Meta Box Detection Mechanism

The 7.0 editor calls _wp_collaboration_check_meta_boxes() on load, scanning meta boxes registered to the current post type:

```
// wp-includes/sync.php (added in 7.0)
function wp_sync_should_enable_collaboration( $post_type, $post_id ) {
    $meta_boxes = apply_filters( 'wp_sync_meta_boxes_for_post', [], $post_type );
    if ( ! empty( $meta_boxes ) ) {
        return new WP_Error( 'meta_boxes_present', __( 'Meta boxes detected. Disable collaboration to prevent data loss.', 'wp-sync' ) );
    }
    return true;
}
```

**This is the root of pitfall 1**: you register a custom meta box like _custom_seo_title but **don't set show_in_rest => true**. The editor doesn't error, it silently turns off real-time sync. When multiple people write SEO descriptions, the last saver simply overwrites everyone else's work.

Fix:

```
add_action( 'init', function() {
    register_post_meta( 'post', '_custom_seo_title', [
        'show_in_rest'      => true,   // required, otherwise sync skips
        'single'            => true,
        'type'              => 'string',
        'revisions_enabled' => true,   // recommended: keep revision history
        'auth_callback'     => function() {
            return current_user_can( 'edit_posts' );
        },
    ] );
} );
```

### Step 2: Spot objectId Drift

The dev note documents objectId, but the [WordPress](https://yaohehe.github.io/editor generates suffixed IDs on autosave:

```
# when opening the editor (default dev note scenario)
objectId: 123

# autosave fires (every 60s)
objectId: 123-autosave-v2

# switching to revision view
objectId: 123-revision-v3
```

If you naively write roomName = ${objectType}-${objectId}`` like the dev note says, you get:

```
Client A is in room 123
Client B is in room 123-autosave-v2
They can't see each other
```

**Fix**: normalize objectId inside the provider creator:

```
function normalizeObjectId( objectType, objectId ) {
    if ( ! objectId ) return `${objectType}-collection`;
    // strip all autosave/revision suffixes
    const stable = String(objectId).split( '-' )[0];
    return `${objectType}-${stable}`;
}
```

### Step 3: Implement a Custom WebSocket Provider

The official example from the dev note (verified against 7.0 docs):

```
import { addFilter } from '@wordpress/hooks';
import { WebsocketProvider } from 'y-websocket';

function createWebSocketProvider( { awareness, objectType, objectId, ydoc } ) {
    const roomName = normalizeObjectId( objectType, objectId );  // use Step 2's function
    const serverUrl = 'wss://ws.yourdomain.com/';                // don't use bare ws://

    const provider = new WebsocketProvider( serverUrl, roomName, ydoc, { awareness } );

    return {
        destroy: () => {
            provider.destroy();  // required, otherwise memory leak (pitfall 4)
            provider.awareness.setLocalState( null );  // explicitly clear awareness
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

Then start the y-websocket-server:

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
    proxy_read_timeout 86400s;  # y-websocket long-lived connection
}
```

### Step 4: 5-Step Production Verification Checklist

```
# 1. confirm default provider is replaced
wp eval 'global $wp_filter; var_dump( has_filter( "sync.providers" ) );'
# Expected: int(10) means a custom filter is hooked

# 2. open editor with Network panel, confirm WebSocket 200/101
# DevTools → Network → WS → click first entry → Frames should show y-protocol/s sync messages

# 3. two browsers open the same post, close one and reopen the other, watch awareness residue
# type in Chrome A, B should display A's cursor in real time
# after closing A, B should drop A's cursor within 30s (awareness timeout)

# 4. trigger silent-disable with a meta box
# register a meta box without show_in_rest, open editor, watch console
# Expected: [WP Sync] Meta boxes present, collaboration disabled

# 5. memory pressure test
# keep editor open for 30min without reload, DevTools → Memory → take snapshot
# with proper destroy, HEAP should stay < 50MB
```

## 💣 6 Real Production Pitfalls

### Pitfall 1: Meta Box Silent Fallback (Most Insidious)

**Symptom**: 3 editors open the same post, only one person's cursor syncs, the other 2 act like single-player. Console shows zero errors.

**Root cause**: someone registered a classic meta box in theme functions.php (add_meta_box( 'seo_meta', ... )), show_in_rest defaults to false, the sync system detects meta boxes and disables collaboration.

**Verify**:

```
// wp-admin temp debug hook
add_filter( 'wp_sync_meta_boxes_for_post', function( $boxes, $post_type ) {
    error_log( "wp_sync check {$post_type}: " . print_r( $boxes, true ) );
    return $boxes;
}, 10, 2 );
```

**Fix**: convert all meta boxes to show_in_rest: true via register_post_meta (Step 1).

### Pitfall 2: objectId Drift Splits Rooms

**Symptom**: Editor A edits paragraph 1, Editor B edits paragraph 5, they can't see each other. After save, only their own changes appear.

**Root cause**: autosave changes objectId to 123-autosave-v2, Yjs room name changes with it.

**Fix**: use Step 2's normalizeObjectId. **Also note**: revisions_enabled must be true, otherwise revision IDs are also suffixed.

### Pitfall 3: y-websocket Room Name Leaks Post Slug

**Symptom**: during development, using ${postType}-${postId} as the room name directly, **some CPTs include slug info in postType** (e.g. product_v2_release), exposing internal naming conventions in the WebSocket URL.

**Fix**: add a nonce to the room name:

```
function createWebSocketProvider( { awareness, objectType, objectId, ydoc } ) {
    const roomName = normalizeObjectId( objectType, objectId );
    const secureRoomName = btoa( roomName + ':' + wpApiSettings.nonce );  // base64 + nonce
    // ...rest unchanged
}
```

### Pitfall 4: provider destroy Never Called → Memory Leak

**Symptom**: after 1h of editing, Chrome uses 800MB RAM, refresh instantly drops it back to 100MB.

**Root cause**: the dev note's destroy implementation calls provider.destroy(), but **many plugin authors forget to setLocalState(null) inside destroy()**—awareness state stays attached to the Yjs doc, and next post switch it's still there.

**Fix**: see Step 3's destroy implementation which adds provider.awareness.setLocalState( null ).

### Pitfall 5: Multiple post_types Share the Collection Room

**Symptom**: all posts share one collection room (post-collection), edits from post A appear in post B's awareness.

**Root cause**: the dev note defaults roomName = ${objectType}-${objectId ?? 'collection'}``, **when objectId is undefined the entire collection shares one room**.

**Fix**: always pass objectId. For CPT editors, objectId should be ${postType}-${postId}, never undefined.

### Pitfall 6: 7.0.1 Patch Retrospective

Trac #62384 fixed the HTTP polling default 30s interval being too aggressive (CPU usage + background fetch storms). 7.0.1 (released 2026-06-03) relaxed it to 60s, **with built-in retry-after header parsing**.

If you upgrade before 7.0.1, **your custom polling provider must handle 429 / 503 retry-after on its own**, or you'll get IP rate-limited.

```
// 7.0.1 polling provider has built-in retry-after handling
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

## 🛡️ Advanced: Put the Sync Endpoint Behind Cloudflare Tunnel

Continuing from [WordPress 7.0 MCP Adapter Hardening](https:///2026-07-01-hardening-wordpress-70-mcp-adapter-in-production-6-en.html), if you also want WebSocket to go through Zero Trust auth:

```
# /etc/nginx/sites-available/wp with cloudflared
location /wp-json/sync/v1/ {
    # only allow Cloudflare IP ranges
    include /etc/nginx/cloudflare-ips.conf;
    try_files $uri $uri/ /index.php?$args;
}

location /ws/ {
    # WebSocket uses a separate tunnel entry
    proxy_pass http://127.0.0.1:1234;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

cloudflared ingress configures two routes: one HTTP for wp.yourdomain.com (mcp-adapter REST), one TCP for ws.yourdomain.com:443 (WebSocket). Add **Service Auth + Application token** to the WebSocket Zero Trust policy, reusing the MCP app's Service Token.

## Summary & Next Steps

[WordPress](https://yaohehe.github.io/7.0 collaboration **actually shipped only sync provider architecture + block-level Notes**, not Google Docs-style multi-cursor. If you want:

- **Light collaboration (≤5 people)**: default HTTP polling is enough, low effort
- **Heavy editing (10+ people simultaneously)**: go WebSocket, but implement Step 2-4 normalize / destroy / awareness handling
- **Meta-box-heavy admin (old WooCommerce / SEO plugins)**: fix pitfall 1 first, otherwise sync stays silently broken

Next options:

1. **[WordPress](https://yaohehe.github.io/7.0 Abilities API advanced**: expose sync.rooms to AI agents via MCP adapter (continuing [MCP Adapter](https:///2026-06-30-wordpress-70-ai-integration-hands-on-connect-claud-en.html))

2. **y-websocket clustering**: when one process can't handle 100 concurrent connections, use Redis pub/sub instead of in-memory broadcast

3. **Collaboration audit log**: write every awareness change to wp_options_sync_audit table, helps diagnose "who overwrote whose change"

For dead-lock configuration conflicts in wp-config.php, see [WordPress wp-config.php Optimization: 8 Settings](https:///2026-06-29-wordpress-wp-configphp-optimization-8-settings-tha-en.html).
