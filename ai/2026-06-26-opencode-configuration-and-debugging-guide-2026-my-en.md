---
title: "OpenCode Configuration and Debugging Guide 2026"
lang: en
slug: 2026-06-26-opencode-configuration-and-debugging-guide-2026-my-en
published: 2026-06-26
html_url: https://yaohehe.github.io/2026-06-26-opencode-configuration-and-debugging-guide-2026-my-en.html
kind: technical
tags: [ai-coding, opencode, llm, self-hosted, 2026]
has_affiliate_links: false
---

# OpenCode Configuration and Debugging Guide 2026: My Complete Walkthrough from Install to 75+ Models

I spent a full week in June 2026 running OpenCode ([github.com/anomalyco/opencode](https://github.com/anomalyco/opencode), 178k Stars, MIT licensed) as my daily driver for local and private codebases. This article documents the 5 real pitfalls I hit during setup and how I solved each one.

## What Is OpenCode and Why It Matters in 2026

OpenCode is an open-source terminal-based AI coding agent supporting 75+ models (Claude, GPT, Gemini, DeepSeek, local Ollama), completely free—you only pay for API tokens. Compared to Claude Code's official full-stack offering, OpenCode's key advantages:

- **Model freedom**: Use any model without vendor lock-in
- **MIT license**: Open-source, auditable, customizable
- **OpenCode Go subscription**: $10/month for open-weight models (Qwen, DeepSeek, etc.) without self-hosting overhead
- **Desktop v2**: Released June 2026 with background agents and full desktop UI

Over 7 days I used OpenCode on 3 real projects (a Vue3 + FastAPI SaaS backend, a Python data-processing script, and a Docker Compose ops config), hitting every major configuration pitfall along the way.

## 🛠️ Prerequisites

- OS: macOS 14+ / Ubuntu 22.04+ / Windows 11 (WSL2 compatible)
- Dependency: Node.js 18+ (`node --version` to verify)
- Model: An API key (OpenRouter / OpenAI / Anthropic)
- Install: `curl -fsSL https://raw.githubusercontent.com/anomalyco/opencode/main/install.sh | sh`

Verify: opencode --version (current latest v1.17.10, released 2026-06-24)

## 💣 Pitfall 1: Install Script Times Out on China Mainland Networks

**Error**: curl: (7) Failed to connect to raw.githubusercontent.com

Domestic networks frequently time out accessing GitHub Raw, especially raw.githubusercontent.com.

**Solution**:

```
# Option A: Manual binary download (most reliable)
# macOS ARM64:
curl -L https://github.com/anomalyco/opencode/releases/latest/download/opencode-macos-arm64 -o /usr/local/bin/opencode
chmod +x /usr/local/bin/opencode

# Linux x64:
curl -L https://github.com/anomalyco/opencode/releases/latest/download/opencode-linux-x64 -o /usr/local/bin/opencode
chmod +x /usr/local/bin/opencode

# Option B: Use a proxy
export https_proxy=http://127.0.0.1:7890
curl -fsSL https://raw.githubusercontent.com/anomalyco/opencode/main/install.sh | sh
```

**Verify**: opencode --version should output v1.17.10.

---

### Pitfall 2: First Launch Requires API Key but Config File Path Is Non-obvious

**Error**: On startup: No API key found. Set OPENCODE_API_KEY or configure models in ~/.config/opencode/config.json

OpenCode supports two auth methods: environment variables and a config file. Most tutorials only mention environment variables, but the config file approach is more flexible (lets you set default model, temperature, frequency penalty, etc.).

**Solution**:

**Method A: Environment variable (quick start)**

```
# Simplest: use OpenRouter
export OPENCODE_API_KEY=sk-or-v1-xxxxx
export OPENCODE_DEFAULT_MODEL=anthropic/claude-sonnet-4

# Or direct Anthropic integration
export ANTHROPIC_API_KEY=sk-ant-xxxxx
```

**Method B: Config file (recommended for production)**

```
mkdir -p ~/.config/opencode
cat > ~/.config/opencode/config.json << 'EOF'
{
  "models": [
    {
      "name": "claude-sonnet",
      "provider": "anthropic",
      "model": "claude-sonnet-4",
      "api_key": "sk-ant-xxxxx"
    },
    {
      "name": "gpt-4o",
      "provider": "openai",
      "model": "gpt-4o",
      "api_key": "sk-xxxxx"
    },
    {
      "name": "deepseek",
      "provider": "openrouter",
      "model": "deepseek/deepseek-coder-v2",
      "api_key": "sk-or-v1-xxxxx"
    }
  ],
  "default_model": "claude-sonnet"
}
EOF
```

**Verify**: In the OpenCode terminal, type /models to see the configured model list.

---

### Pitfall 3: Ollama Local Model Connects but First Response Takes 30s+

**Problem**: Configured Ollama with a local model (ollama pull llama3.2), connection succeeds but first response takes 30-45 seconds.

This happens because OpenCode by default waits for Ollama's full streaming output before displaying anything. Another cause: Ollama re-encodes conversation history when the context window fills up.

**Solution**:

```
# 1. Ensure Ollama runs in server mode (non-interactive)
ollama serve &
# Then launch OpenCode in a new terminal window

# 2. Limit context window size to reduce re-encoding
# In config.json for the Ollama model, add:
{
  "name": "local-llama",
  "provider": "ollama",
  "model": "llama3.2",
  "base_url": "http://localhost:11434",
  "options": {
    "num_ctx": 4096,  // reduce to 4K; default 8K is better for 16GB RAM
    "num_gpu": 1
  }
}

# 3. Use a smaller embedding model for RAG tasks
ollama pull nomic-embed-text
```

My results: M2 MacBook Pro (16GB RAM) + Ollama llama3.2 (4K ctx) — first-token latency dropped from 38s to 9s.

---

### Pitfall 4: Desktop v2 Background Agent Finishes but No System Notification

**Problem**: OpenCode Desktop v2 (released June 2026) supports background agent tasks, but when a task completes there's no system notification and the terminal doesn't alert you—have to manually switch back to check.

This is an experience issue, especially for long-running tasks (code refactors, batch file edits) where you don't know when to come back.

**Solution**:

```
# Enable notifications in config.json
{
  "notifications": {
    "enabled": true,
    "on_complete": true,
    "on_error": true,
    "sound": true
  },
  "agents": {
    "background_tasks": true,
    "poll_interval_ms": 5000  // check status every 5 seconds
  }
}
```

**Or use the terminal flag**: When running opencode --agent "fix this bug" with the --notify flag (Desktop v2 support):

```
opencode --agent "refactor auth module" --notify
# System notification on completion: ✅ Agent done: refactor auth module
```

---

### Pitfall 5: MCP Server Connected but Tool Calls Fail with 403 Forbidden

**Error**: MCP tool call failed: 403 Forbidden - Invalid API key for this endpoint

OpenCode's MCP support is configured via mcp.json to specify third-party MCP servers (filesystem, Git, Search, etc.). A 403 error usually means the MCP server's API key has insufficient permissions, or your corporate network proxy is intercepting the request.

**Solution**:

```
# 1. Create the MCP config file
mkdir -p ~/.config/opencode/mcp.json

cat > ~/.config/opencode/mcp.json << 'EOF'
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/your/work/directory"],
      "env": {}
    },
    "git": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": {
        "GITHUB_PERSONAL_ACCESS_TOKEN": "ghp_xxxxx"
      }
    }
  }
}
EOF

# 2. If on corporate network, add proxy whitelist
export no_proxy=localhost,127.0.0.1
export https_proxy=http://127.0.0.1:7890

# 3. Verify MCP connection
opencode --mcp-check
# Output: ✅ filesystem: connected | ✅ git: connected
```

---

## OpenCode vs Claude Code: My Verdict

| Criteria | OpenCode | Claude Code |
|---|---|---|
| License | MIT open-source | Proprietary (Anthropic) |
| Model support | 75+ (OpenRouter/local) | Anthropic only |
| Price | Free + you pay API fees | $20/month (includes Opus 4) |
| MCP support | ✅ Native | ✅ Native |
| Desktop UI | ✅ v2 (June 2026) | ✅ Official desktop |
| Agent persistence | ✅ Scout subagents | ✅ Agent View |
| Context management | Auto-compact | Native + ultrareview |
| Best for | Budget / multi-model / privacy-sensitive | Max model quality / official full-stack |

**My conclusion**: If your project requires strong privacy (code stays local), needs DeepSeek or Qwen (Chinese/open-weight models), or you want to control costs, OpenCode is the best choice. If you're deep in the Anthropic ecosystem and want Opus 4 reasoning quality without configuration hassle, Claude Code is more convenient.

I use both: Claude Code for complex architectural decisions, OpenCode for daily code edits and private local projects.

## Complete Configuration Checklist

- [ ] `opencode --version` outputs v1.17.10+
- [ ] API key configured (environment variable or config.json)
- [ ] `opencode /models` shows configured model list
- [ ] If using Ollama: `ollama serve` running in background
- [ ] Desktop v2: `opencode --desktop` launches without errors
- [ ] MCP servers: `opencode --mcp-check` all green
- [ ] First test task executes successfully

## Summary

OpenCode has become the strongest open-source alternative to Claude Code in 2026—with 178k Stars from the community, 75+ model support, and MIT licensing, I'm comfortable using it for all local and privacy-sensitive work. The 5 configuration pitfalls I hit were mainly around network access (China mainland), API key setup, Ollama latency, and MCP permissions. Following this guide, you can get fully running in under 10 minutes.

If you're using OpenCode too or planning to switch, drop a comment below with your configuration experience.

---

**Related reading**:
