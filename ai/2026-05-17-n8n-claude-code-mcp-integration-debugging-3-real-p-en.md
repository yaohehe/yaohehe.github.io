---
title: "n8n + Claude Code + MCP Integration Debugging"
lang: en
slug: 2026-05-17-n8n-claude-code-mcp-integration-debugging-3-real-p-en
published: 2026-05-17
html_url: https://yaohehe.github.io/2026-05-17-n8n-claude-code-mcp-integration-debugging-3-real-p-en.html
kind: technical
tags: [MCP, Claude Code, Docker, automation]
has_affiliate_links: false
---

## Problem 1: [Docker](https://www.docker.com/?ref=YOUR_REF_CODE) Socket Mount Prevents [n8n](https://n8n.io/?ref=YOUR_REF_CODE) from Calling Claude Code CLI

### Symptoms

Both my [n8n](https://n8n.io/?ref=YOUR_REF_CODE) and Claude Code run inside [Docker](https://www.docker.com/?ref=YOUR_REF_CODE) containers. Following the official docs for MCP integration, the [n8n](https://n8n.io/?ref=YOUR_REF_CODE) workflow kept throwing Command not found: claude errors. Claude Code container logs looked fine — [n8n](https://n8n.io/?ref=YOUR_REF_CODE) just couldn't reach it.

### Debugging Process

```
# Log into n8n container to test
docker exec -it n8n_container sh
which claude  # Result: not found
echo $PATH    # Result: /usr/local/sbin:/usr/local/bin:...
```

The problem isn't PATH. [n8n](https://n8n.io/?ref=YOUR_REF_CODE) runs inside the container, but Claude Code CLI is installed on the host machine. The [n8n](https://n8n.io/?ref=YOUR_REF_CODE) container has no access to the host's claude command.

The official docs say to install Claude Code CLI as a global npm package:

```
npm install -g @anthropic-ai/claude-code
```

But after installing inside the container, Claude Code needs login authentication — and the container can't open a browser for the OAuth flow.

### Solution

The correct approach is to **mount the host's Claude Code CLI binary into the [n8n](https://n8n.io/?ref=YOUR_REF_CODE) container**, and also mount the [Docker](https://www.docker.com/?ref=YOUR_REF_CODE) socket so [n8n](https://n8n.io/?ref=YOUR_REF_CODE) can access the host's [Docker](https://www.docker.com/?ref=YOUR_REF_CODE) daemon:

```
# docker-compose.yml
services:
  n8n:
    image: n8nio/n8n:latest
    volumes:
      - /usr/local/lib/node_modules/@anthropic-ai/claude-code:/usr/local/bin/claude
      - /var/run/docker.sock:/var/run/docker.sock
    environment:
      - N8N_MCP_API_KEY=${ANTHROPIC_API_KEY}
```

The key is **mounting the compiled CLI binary path**, not the source code path. Verify:

```
docker exec -it n8n_container claude --version
# Should output: claude 1.x.x
```

---

## Problem 2: N8N_MCP_API_KEY Environment Variable Not Reaching Claude Code

### Symptoms

After configuration, [n8n](https://n8n.io/?ref=YOUR_REF_CODE) logs showed successful connection to the MCP server, but Claude Code execution returned: Error: Anthropic API key not found.

### Debugging Process

I set N8N_MCP_API_KEY in [docker](https://yaohehe.github.io/2026-04-27-n8n自托管docker部署踩坑全记录postgresql时区反向代理的5个真实问题.html)-compose.yml, but Claude Code reads from its own config file ~/.claude/config.json — not the environment variables inside the [n8n](https://n8n.io/?ref=YOUR_REF_CODE) container.

When [n8n](https://n8n.io/?ref=YOUR_REF_CODE)'s MCP Client node calls Claude Code, it actually executes the claude command on the **host machine**, not inside the [n8n](https://n8n.io/?ref=YOUR_REF_CODE) container. So the environment variable needs to be set at the **host level**, or manually passed in the [n8n](https://n8n.io/?ref=YOUR_REF_CODE) MCP Client configuration.

### Solution

**Option A: Set API key in host config file**

```
# On the host machine
export ANTHROPIC_API_KEY=sk-ant-xxxxx
# Then restart n8n container (inherits host environment variables)
docker-compose down && docker-compose up -d
```

**Option B: Manually pass in [n8n](https://n8n.io/?ref=YOUR_REF_CODE) MCP Client node**

In the [n8n](https://n8n.io/?ref=YOUR_REF_CODE) MCP Client Tool node configuration, manually specify the API key:

```
{
  "anthropic_api_key": "{{ $env.ANTHROPIC_API_KEY }}"
}
```

Test that the connection works:

```
# On host, test if Claude Code is working
claude --print "API key loaded: $(echo $ANTHROPIC_API_KEY | head -c 8)..."
```

---

## Problem 3: Webhook URL Mismatch Under Nginx Reverse Proxy

### Symptoms

After enabling [n8n](https://n8n.io/?ref=YOUR_REF_CODE)'s MCP server, calls from Claude Code resulted in [n8n](https://n8n.io/?ref=YOUR_REF_CODE) error: Webhook URL does not match configured base URL.

### Root Cause Analysis

My [n8n](https://n8n.io/?ref=YOUR_REF_CODE) is exposed via Nginx reverse proxy with this config:

```
# /etc/nginx/sites-available/n8n
server {
    listen 80;
    server_name n8n.example.com;

    location / {
        proxy_pass http://localhost:5678;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

[n8n](https://n8n.io/?ref=YOUR_REF_CODE)'s default N8N_WEBHOOK_URL is http://localhost:5678, but external requests via Nginx are forwarded as https://[n8n](https://n8n.io/?ref=YOUR_REF_CODE).example.com/webhook/.... This causes [n8n](https://n8n.io/?ref=YOUR_REF_CODE) to reject the request as the source URL doesn't match its configured base URL.

### Solution

Explicitly set N8N_WEBHOOK_URL to your public domain in [docker](https://yaohehe.github.io/2026-04-27-n8n自托管docker部署踩坑全记录postgresql时区反向代理的5个真实问题.html)-compose.yml:

```
environment:
  - N8N_WEBHOOK_URL=https://n8n.example.com/
  - N8N_PROTOCOL=https
  - WEBHOOK_URL=https://n8n.example.com/
```

Then add the correct protocol headers in Nginx config:

```
location / {
    proxy_pass http://localhost:5678;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;  # Critical: pass real protocol
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

Reload Nginx and test:

```
curl -X POST https://n8n.example.com/webhook/test -H "Content-Type: application/json" -d '{}'
# Should return 200, not 403/400
```

---

## Complete [Docker](https://www.docker.com/?ref=YOUR_REF_CODE) Compose Configuration

Here's the verified complete configuration that addresses all three problems:

```
# docker-compose.yml
services:
  n8n:
    image: n8nio/n8n:latest
    ports:
      - "5678:5678"
    volumes:
      # Mount Claude Code CLI into container
      - /usr/local/lib/node_modules/@anthropic-ai/claude-code:/usr/local/bin/claude:ro
      # Docker socket for calling host Docker
      - /var/run/docker.sock:/var/run/docker.sock
      # Persist n8n data
      - ./n8n_data:/home/node/.n8n
    environment:
      - N8N_WEBHOOK_URL=https://n8n.example.com/
      - N8N_PROTOCOL=https
      - WEBHOOK_URL=https://n8n.example.com/
      - N8N_MCP_API_KEY=${ANTHROPIC_API_KEY}
      - EXECUTIONS_TIMEOUT=300
      - EXECUTIONS_TIMEOUT_MAX=600
    restart: unless-stopped
```

---

## Verify MCP Connection Is Working

After configuration, create a test workflow in [n8n](https://n8n.io/?ref=YOUR_REF_CODE):

1. Add an "MCP Client Tool" node

2. Select the claude-code tool

3. Input test prompt: List the files in your current directory

4. Run the workflow

If it returns a file list instead of an error, the MCP integration is successful.

---

## Prevention: Ongoing Maintenance Checklist

To avoid these problems recurring after the integration is complete, do regular checks:

- **Monthly**: Check if Claude Code CLI version is updated (`claude --version` vs GitHub releases)
- **After every [n8n](https://n8n.io/?ref=YOUR_REF_CODE) update**: Verify MCP connection by running the verification test above
- **After Nginx config changes**: Confirm `X-Forwarded-Proto` header is correctly passed
- **When rotating API keys**: Update both host environment variables and [n8n](https://n8n.io/?ref=YOUR_REF_CODE) container configuration

---

## Summary

Root causes of the three problems:

| Problem | Root Cause | Key Fix |
|---|---|---|
| Claude CLI not found | Container/host isolation | Mount CLI binary |
| API key read failure | [n8n](https://n8n.io/?ref=YOUR_REF_CODE) container can't read host env vars | Choose Option A or B |
| Webhook URL mismatch | Reverse proxy loses protocol header | Set N8N_WEBHOOK_URL + X-Forwarded-Proto |

[n8n](https://n8n.io/?ref=YOUR_REF_CODE) + Claude Code + MCP integration itself isn't complex, but [Docker](https://www.docker.com/?ref=YOUR_REF_CODE) environment path isolation, network proxying, and file mounting require extra attention. The above configuration has been verified on Ubuntu 22.04 + Nginx + [Docker](https://www.docker.com/?ref=YOUR_REF_CODE) 29.x.

---
