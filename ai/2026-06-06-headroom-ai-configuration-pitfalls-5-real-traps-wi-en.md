---
title: "Headroom AI Configuration Pitfalls"
lang: en
slug: 2026-06-06-headroom-ai-configuration-pitfalls-5-real-traps-wi-en
published: 2026-06-06
html_url: https://yaohehe.github.io/2026-06-06-headroom-ai-configuration-pitfalls-5-real-traps-wi-en.html
kind: technical
tags: [Headroom, AI tools, MCP, Token compression]
has_affiliate_links: false
---

After three months of running [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code, my token bill pushed me to seriously look into context compression tools. Headroom is the most mature local compression solution I found — 14,000+ GitHub stars, Apache 2.0 open source, officially claiming 60-95% token savings. Real-world usage confirmed it works. But the setup process was far less straightforward than the docs suggested. It took me three days to get everything running.

This article documents the five traps I hit on Headroom v0.5.23 (the current PyPI latest), each with the specific error message, root cause, and reproducible fix.

## Trap 1: Wrong Package Name — headroom or headroom-ai?

### What happened

Running pip install headroom returned "package not found". Or installing appeared to succeed but the headroom command was not recognized.

### Root cause

The PyPI package is named headroom-ai, not headroom. pip install headroom fails because no package with that exact name exists on PyPI.

### Fix

The correct install command:

```
pip install "headroom-ai[all]"
```

The [all] extras pull in all compression algorithm dependencies (SmartCrusher, Kompress-base, etc.). Skipping it may leave some features missing.

With uv package manager:

```
uvx --from headroom-ai headroom wrap claude
```

Verify the install:

```
headroom --version
# Should output something like: headroom-ai 0.5.23
```

## Trap 2: "Already Running on Port 8787" on Proxy Start

### What happened

Running headroom wrap claude or headroom proxy --port 8787 threw:

```
Proxy already running on port 8787
```

Or the proxy seemed to start, but [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code could not connect — always showing Connection refused.

### Root cause

Headroom proxy defaults to port 8787. If you ran it before but the process didn't exit cleanly (e.g., terminal was killed), the old process is still occupying the port. Alternatively, another program may be using 8787.

### Fix

Check what's occupying the port first:

```
# Linux/macOS
lsof -i :8787

# or
ss -tlnp | grep 8787
```

Kill the occupying process by PID:

```
kill -9
```

If 8787 is taken by another program, start on a different port:

```
headroom proxy --port 8788
```

Then configure [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code with ANTHROPIC_BASE_URL=http://127.0.0.1:8788.

Verify the proxy actually works:

```
curl http://127.0.0.1:8787/health
# Should return {"status":"ok","version":"0.5.23"}
```

## Trap 3: 401 Authentication Error After headroom wrap claude

### What happened

Running headroom wrap claude launched [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code fine, but sending any message produced:

```
API Error: 401 {"error":{"message":"Authentication Error, Invalid proxy server token passed..."}}
```

[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code login was broken — every request got rejected.

### Root cause

This is the top-voted Headroom GitHub Issue (#3998). When [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code uses a Pro or Max subscription, Headroom's proxy token validation logic conflicts with the official API. Specifically: [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code sends an sk-ant-api03... formatted key, and Headroom's LiteLLM verification layer cannot find that token in its cache, returning a 401.

### Fix

Option 1: Bypass proxy auth temporarily (recommended for dev environments)

```
ANTHROPIC_BASE_URL=https://api.anthropic.com headroom wrap claude
```

This makes [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code connect directly to Anthropic, skipping the proxy's token check. Note: this also disables compression.

Option 2: Use environment variable to force auth bypass

```
HEADROOM_BYPASS_AUTH=1 headroom wrap claude
```

In v0.5.23, this environment variable skips the proxy's token validation.

Option 3: Start proxy and [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code separately (most reliable)

```
# Terminal 1: start proxy standalone
headroom proxy --port 8787

# Terminal 2: launch Claude Code with proxy URL set
export ANTHROPIC_BASE_URL=http://127.0.0.1:8787
claude
```

Separating the two steps gives you more control and avoids the wrap command's automation quirks.

## Trap 4: MCP Server Registration Failure ([Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Desktop Can't Find Headroom)

### What happened

Added headroom MCP server to [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Desktop's claude_desktop_config.json exactly as the docs described, but after [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Desktop started, no headroom tools appeared in the MCP tools list.

### Root cause

The Headroom MCP server needs to be started as a separate process — it does not auto-start just from being registered in the config file. You must run headroom mcp serve manually.

### Fix

Step 1: Start Headroom MCP server (in a separate terminal window)

```
headroom mcp serve
# Listens on http://127.0.0.1:8090 by default
```

Step 2: Register in [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Desktop config

Edit ~/.claude/settings.json (global) or project-level .claude/settings.local.json:

```
{
  "mcpServers": {
    "headroom": {
      "command": "headroom",
      "args": ["mcp", "serve"],
      "env": {}
    }
  }
}
```

Or in claude_desktop_config.json ([Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Desktop-specific config, typically at ~/.claude/):

```
{
  "mcpServers": {
    "headroom": {
      "command": "node",
      "args": ["/path/to/headroom-mcp/start.js"]
    }
  }
}
```

Verify MCP tools registered: type /mcp in [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code — you should see headroom_compress, headroom_retrieve, and headroom_stats in the available tools list.

## Trap 5: Proxy Running but [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code Traffic Bypasses Compression

### What happened

Proxy started fine (curl localhost:8787/health returned ok), but after sending messages in [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code, the token bill showed no meaningful reduction — compression didn't seem to be active.

### Root cause

Two common causes:

Cause A: headroom wrap claude did not correctly set the ANTHROPIC_BASE_URL environment variable. [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code still connects directly to Anthropic, completely bypassing the Headroom proxy.

Cause B: Corporate proxy/network environment causes HTTP traffic to not route correctly. Headroom proxy needs to reach api.anthropic.com, but in some network setups, HTTP_PROXY/HTTPS_PROXY environment variables interfere with local traffic.

### Fix

Verify [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code is actually going through the proxy:

```
# After sending a message in Claude Code, check proxy statistics
curl http://127.0.0.1:8787/stats
```

A healthy response looks like:

```
{
  "total_requests": 3,
  "total_tokens_saved": 4821,
  "compression_rate": 0.73
}
```

If total_requests is 0, [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code is not using the proxy at all.

Check environment variables:

```
echo $ANTHROPIC_BASE_URL
# Should be http://127.0.0.1:8787
```

If not, manually add to ~/.claude/settings.json:

```
{
  "env": {
    "ANTHROPIC_BASE_URL": "http://127.0.0.1:8787"
  }
}
```

Fix corporate proxy interference:

```
# Set no-proxy ranges before starting the proxy
export no_proxy=localhost,127.0.0.1
export NO_PROXY=localhost,127.0.0.1

# Then start the proxy
headroom proxy --port 8787
```

## One-Minute Verification Checklist

Here is a quick script to verify the full setup in under a minute:

```
# 1. Verify installation
headroom --version

# 2. Start proxy in background
headroom proxy --port 8787 &
sleep 2

# 3. Check proxy health
curl -s http://127.0.0.1:8787/health

# 4. Check ANTHROPIC_BASE_URL
echo $ANTHROPIC_BASE_URL

# 5. Send a message in Claude Code, then check compression stats
curl -s http://127.0.0.1:8787/stats
```

If step 3 returns {"status":"ok"}, step 4 shows http://127.0.0.1:8787, and step 5's compression_rate is greater than 0 (indicating compression is active), the entire chain is working correctly.

## Supported Tools and Extensions

Headroom supports more than just [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code. According to the official docs, these tools can be integrated the same way:

- Cursor: `headroom wrap cursor`
- Codex: `headroom wrap claude --provider openai` (OpenAI-compatible mode)
- Aider: `headroom wrap aider`
- Custom apps: call `compress(messages)` directly via the Python SDK

There is also a VS Code and Zed extension (headroom-zed) that provides in-editor compression tools without needing proxy mode — useful for quick compress operations on specific files or outputs.

## Summary

Headroom's core value is real token savings (实测 60-80%), not just marketing claims. The five configuration traps are:

1. **Package name**: pip install "headroom-ai[all]" (not headroom)

2. **Port conflict**: kill -9 the occupying process or switch to another port

3. **API Key auth**: Add HEADROOM_BYPASS_AUTH=1 or start proxy and [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code separately when hitting 401

4. **MCP registration**: Requires headroom mcp serve as a separate process — writing config alone is not enough

5. **Traffic verification**: Use the /stats endpoint to confirm compression is actually active

After configuration, [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code works exactly the same — just with a significantly lower bill.
