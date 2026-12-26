---
title: "n8n-MCP + Claude Code"
lang: en
slug: 2026-05-17-n8n-mcp-claude-code-the-complete-2026-setup-guide--en
published: 2026-05-17
html_url: https://yaohehe.github.io/2026-05-17-n8n-mcp-claude-code-the-complete-2026-setup-guide--en.html
kind: affiliate
tags: [AI automation, Claude Code, MCP, workflow, 2026]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-05-17-n8n-mcp-claude-code-ai-2026.html
---

[n8n](https://n8n.io/) is an open-source workflow automation platform with 500+ nodes covering email, databases, AI, and API integrations. But configuring workflows manually is time-consuming — you need to memorize node names, configuration parameters, and expression syntax.

[n8n](https://n8n.io/)-MCP is a Model Context Protocol server that gives Claude Code and other AI assistants comprehensive access to [n8n](https://n8n.io/)'s node documentation, properties, and operations. Once installed, you describe what you need in natural language and Claude Code can:

- Create complete [n8n](https://n8n.io/) workflows from scratch
- Modify existing node configurations
- Debug expression errors
- Generate Python/JavaScript Code node code

According to [n8n](https://n8n.io/) community data, [n8n](https://n8n.io/)-MCP (czlonkowski/[n8n](https://n8n.io/)-[mcp](https://yaohehe.github.io/2026-04-24-mcp-server-setup-traps-in-2026-the-5-pitfalls-that-en.html)) has received 20.6k+ GitHub Stars as of 2026, with 154k weekly NPM downloads — making it one of the most popular [n8n](https://n8n.io/)+AI integration solutions available.

---

## Installation Steps

### Step 1: Confirm Environment Requirements

[n8n](https://n8n.io/)-MCP requires:

- Node.js 18+ (verify: `node -v`)
- npm 9+ (verify: `npm -v`)
- A running [n8n](https://n8n.io/) instance ([Docker](https://www.docker.com/) or source)
- Claude Code installed and working

### Step 2: Install [n8n](https://n8n.io/)-[mcp](https://yaohehe.github.io/2026-04-24-mcp-server-setup-traps-in-2026-the-5-pitfalls-that-en.html) Package Globally

```
npm install -g n8n-mcp
```

Verify installation:

```
npx n8n-mcp --version
```

If network is slow, use a mirror:

```
npm install -g n8n-mcp --registry=https://registry.npmmirror.com
```

### Step 3: Configure Claude Code MCP Settings

Find your Claude Code MCP configuration file, location depends on your OS:

- **macOS/Linux**: `~/.claude/projects//.[mcp](https://yaohehe.github.io/2026-04-24-mcp-server-setup-traps-in-2026-the-5-pitfalls-that-en.html).json`
- **Windows**: `%USERPROFILE%\.claude\projects\\.[mcp](https://yaohehe.github.io/2026-04-24-mcp-server-setup-traps-in-2026-the-5-pitfalls-that-en.html).json`

Add the following to your config:

```
{
  "mcpServers": {
    "n8n": {
      "command": "npx",
      "args": ["-y", "n8n-mcp", "server"],
      "env": {
        "N8N_HOST": "http://localhost:5678",
        "N8N_API_KEY": "your-n8n-api-key"
      }
    }
  }
}
```

**How to get your [n8n](https://n8n.io/) API key:**

1. Open your [n8n](https://n8n.io/) instance (default http://localhost:5678)

2. Go to Settings → API → Create API Key

3. Copy the generated key and replace "your-[n8n](https://n8n.io/)-api-key" in the config

### Step 4: Verify the Connection

Restart Claude Code (or start a new session), then test:

```
/mcp list
```

If you see [n8n](https://n8n.io/) in the list, the MCP server is connected successfully.

You can also test directly in Claude Code:

```
Create a workflow using n8n-MCP: check Gmail every 5 minutes, and if there's a new email, send the subject and sender to a Slack channel
```

---

## The 5 Real Configuration Pitfalls I Hit

### Pitfall 1: Wrong N8N_HOST Address

**Error message**: After connecting [n8n](https://n8n.io/)-MCP, Claude Code reports Connection refused to http://localhost:5678

**Root cause**: [n8n](https://n8n.io/) is running on a remote server or [Docker](https://www.docker.com/) container, and localhost points to Claude Code's local machine — not where [n8n](https://n8n.io/) actually runs.

**Solution**:

- If [n8n](https://n8n.io/) is in local [Docker](https://www.docker.com/): `http://host.docker.internal:5678` (not localhost)
- If [n8n](https://n8n.io/) is on a remote server: `http://your-server-IP:5678` (port 5678 must be open)
- If using a reverse proxy: `https://your-domain.com/api` ([n8n](https://n8n.io/) needs `N8N_PROTOCOL=https`)

**Verification method**: Test from Claude Code's machine with curl:

```
curl http://your-N8N_HOST/api/v1/users/me \
  -H "X-N8N-API-KEY: your-api-key"
```

If it returns user info, the connection is working.

---

### Pitfall 2: API Key Insufficient Permissions

**Error message**: Claude Code reports Forbidden - API key does not have the required scope when creating workflows

**Root cause**: [n8n](https://n8n.io/) API keys have read-only permission by default. Creating workflows requires write permissions.

**Solution**:

1. In [n8n](https://n8n.io/), go to Settings → API

2. Edit existing API Key or create a new one

3. Ensure these permissions are checked: workflow:read, workflow:write, execution:read

4. Update the N8N_API_KEY in your Claude Code config

**Minimum permissions [n8n](https://n8n.io/)-MCP needs**:

- `workflow:read` - Read existing workflows
- `workflow:write` - Create and modify workflows
- `execution:read` - View execution history (for debugging)

---

### Pitfall 3: [n8n](https://n8n.io/) Version Incompatibility

**Error message**: [n8n](https://n8n.io/)-[mcp](https://yaohehe.github.io/2026-04-24-mcp-server-setup-traps-in-2026-the-5-pitfalls-that-en.html): server error - [n8n](https://n8n.io/) instance is too old

**Root cause**: Some [n8n](https://n8n.io/)-MCP features depend on newer [n8n](https://n8n.io/) REST API versions. Old [n8n](https://n8n.io/) versions (like v0.x) don't support them.

**Solution**:

Check your [n8n](https://n8n.io/) version:

```
# Docker method
docker exec  n8n info | grep Version

# Source method
cd /path/to/n8n && npm info n8n version
```

Recommended to use [n8n](https://n8n.io/) v1.0+. If version is too old, upgrade:

```
# Docker upgrade
docker pull n8nio/n8n:latest
docker-compose up -d

# Source upgrade
git pull origin master
npm install
```

---

### Pitfall 4: Claude Code Doesn't Recognize MCP Tools

**Symptom**: Config file is correct but Claude Code says "I don't have access to any [n8n](https://n8n.io/) tools"

**Root cause**: Claude Code's MCP configuration is project-level, not global. You need to configure it separately for each project.

**Solution**:

1. Make sure the config file is in the correct project directory:

```
   ls ~/.claude/projects/
   # Find your project name, like default, my-project, etc.
```

2. Or create .[mcp](https://yaohehe.github.io/2026-04-24-mcp-server-setup-traps-in-2026-the-5-pitfalls-that-en.html).json in your project root (not under ~)

3. Restart Claude Code to load new config:

```
   # Exit current Claude Code session
   # Start new session with project specified
   claude --project your-project-name
```

---

### Pitfall 5: [Docker](https://www.docker.com/) Network Isolation Causes MCP Connection Failure

**Error message**: [n8n](https://n8n.io/) runs in [Docker](https://www.docker.com/), Claude Code reports ECONNREFUSED

**Root cause**: [Docker](https://www.docker.com/)'s default network mode is bridge, and localhost points to the container interior, not the host machine.

**Solution**:

**Option A: Use host.docker.internal (recommended)**

```
{
  "env": {
    "N8N_HOST": "http://host.docker.internal:5678"
  }
}
```

**Option B: Custom [Docker](https://www.docker.com/) network**

```
# docker-compose.yml
services:
  n8n:
    networks:
      - n8n-network

networks:
  n8n-network:
    driver: bridge
```

Then set N8N_HOST to http://[n8n](https://n8n.io/):5678 (service name)

**Option C: Expose ports (simple but less secure)**

```
# docker-compose.yml
ports:
  - "5678:5678"
```

Then set N8N_HOST to http://your-server-IP:5678

---

## Complete [n8n](https://n8n.io/)-MCP + Claude Code Configuration Template

Save this to your project root directory as .[mcp](https://yaohehe.github.io/2026-04-24-mcp-server-setup-traps-in-2026-the-5-pitfalls-that-en.html).json:

```
{
  "mcpServers": {
    "n8n": {
      "command": "npx",
      "args": ["-y", "n8n-mcp", "server"],
      "env": {
        "N8N_HOST": "http://localhost:5678",
        "N8N_API_KEY": "nta_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
        "N8N_LOG_LEVEL": "debug",
        "N8N_PROTOCOL": "http"
      }
    }
  }
}
```

**Configuration field reference**:

| Field | Description | Default |
|---|---|---|
| N8N_HOST | [n8n](https://n8n.io/) instance address | http://localhost:5678 |
| N8N_API_KEY | API key from [n8n](https://n8n.io/) Settings | (required) |
| N8N_LOG_LEVEL | Log level: debug/info/warn | info |
| N8N_PROTOCOL | Protocol: http or https | http |

---

## Practical Examples: Creating Your First [n8n](https://n8n.io/) Workflow with Claude Code

After starting Claude Code, try these natural language commands:

**Example 1: Gmail to Slack notification workflow**

- Trigger: Check Gmail every 5 minutes for new emails
- Condition: Filter out emails from senders not on whitelist
- Action: Send email subject and sender to Slack #alerts channel

```
Create an n8n workflow:
```

**Example 2: Database backup workflow**

- Execute every Monday at 2 AM
- Export PostgreSQL users table as CSV
- Upload to S3-compatible storage (use Alibaba Cloud OSS)
- Send execution report to DingTalk group

```
Create a workflow with n8n:
```

**Example 3: Debug existing workflow**

```
My n8n workflow "gmail-slack-forward" failed execution.
Help me check the last 5 execution records, find the failure cause, and fix it
```

---

## Advanced [n8n](https://n8n.io/)-MCP Usage

### Use [n8n](https://n8n.io/)-skills to Improve Generation Quality

The [n8n](https://n8n.io/) community provides dedicated Claude Code Skills (czlonkowski/[n8n](https://n8n.io/)-skills), which significantly improve generated workflow quality when installed:

```
git clone https://github.com/czlonkowski/n8n-skills.git
# Copy skills content to your Claude Code skills directory
```

[n8n](https://n8n.io/)-skills includes 7 specialized skills:

- **[n8n](https://n8n.io/) Expression Syntax** - Correct expression writing
- **[n8n](https://n8n.io/) MCP Tools Expert** - MCP tools efficient usage
- **JavaScript Code Nodes** - Code node JS writing
- **Python Code Nodes** - Code node Python writing

### Custom MCP Server Startup Parameters

For more granular control, you can call the server directly instead of using npx:

```
{
  "mcpServers": {
    "n8n": {
      "command": "node",
      "args": ["/usr/local/lib/node_modules/n8n-mcp/dist/server.js"],
      "env": {
        "N8N_HOST": "https://your-n8n.example.com",
        "N8N_API_KEY": "nta_xxx",
        "NODE_ENV": "production"
      }
    }
  }
}
```

---

## Troubleshooting Checklist

When encountering problems, check in order:

1. **Is [n8n](https://n8n.io/) running?** curl http://localhost:5678 returns [n8n](https://n8n.io/) page

2. **Is API key correct?** Access http://localhost:5678/api/v1/users/me directly in browser with API Key

3. **Is port accessible?** Use telnet or curl from Claude Code's machine to test [n8n](https://n8n.io/) address

4. **Is MCP config loaded?** Start a new Claude Code session and type /[mcp](https://yaohehe.github.io/2026-04-24-mcp-server-setup-traps-in-2026-the-5-pitfalls-that-en.html) list to confirm [n8n](https://n8n.io/) is in the list

5. **Is Node.js version sufficient?** 18.0+ required, older versions will cause syntax errors

---

## When to Use and When Not to Use

**Good fit for [n8n](https://n8n.io/)-MCP**:

- Need to quickly build complex workflows (10+ nodes)
- Frequently modify and iterate [n8n](https://n8n.io/) workflows
- Want to debug and fix workflows using natural language
- Need to batch create similar workflows

**Not suitable**:

- [n8n](https://n8n.io/) instance is in an isolated network with no external access
- Need extremely low-latency real-time triggers (waiting for Claude Code generation each time)
- [n8n](https://n8n.io/) version is below v1.0

---

## Summary

[n8n](https://n8n.io/)-MCP combines Claude Code's natural language capabilities with [n8n](https://n8n.io/)'s 500+ workflow nodes, letting you build automation processes through conversation. The installation itself isn't complicated, but it's easy to hit pitfalls in network configuration, permissions, and version compatibility.

Core configuration is just 3 points:

1. N8N_HOST must have the correct address (watch out for [Docker](https://www.docker.com/) networking)

2. N8N_API_KEY permissions must include workflow read/write

3. Config file must be in the correct project directory

**Recommended resources**:

- [n8n](https://n8n.io/)-MCP GitHub: github.com/czlonkowski/[n8n](https://n8n.io/)-[mcp](https://yaohehe.github.io/2026-04-24-mcp-server-setup-traps-in-2026-the-5-pitfalls-that-en.html) (20.6k⭐)
- [n8n](https://n8n.io/) official docs: docs.[n8n](https://n8n.io/).io/integrations/[mcp](https://yaohehe.github.io/2026-04-24-mcp-server-setup-traps-in-2026-the-5-pitfalls-that-en.html)
- Claude Code + [n8n](https://n8n.io/) video tutorial: [YouTube](https://www.youtube.com/) search "Claude Code [n8n](https://n8n.io/) tutorial 2026"

---

**

**Book I recommend**: [WordPress Plugin Development](https://www.amazon.com/dp/1803237263?tag=techpassive-20) — Learn how to build [WordPress]( plugins including workflow automation integrations.
