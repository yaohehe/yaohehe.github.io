---
title: "n8n Self-Hosted Docker Deployment: 5 Real Problems"
lang: en
slug: 2026-04-27-n8n-self-hosted-docker-deployment-5-real-problems--en
published: 2026-04-27
html_url: https://yaohehe.github.io/2026-04-27-n8n-self-hosted-docker-deployment-5-real-problems--en.html
kind: technical
tags: [n8n, self-hosted, PostgreSQL, automation]
has_affiliate_links: true
---

[n8n](https://n8n.io/) is an open-source workflow automation tool with excellent [Docker](https://www.docker.com/) self-hosting support. When I deployed [n8n](https://n8n.io/) on an [Ubuntu 开发环境](https://yaohehe.github.io/archive/2026-04-21/2026-04-21-ubuntu-2404-docker-ufw-firewall-on-vps-the-3-day-n-en.html) 24.04 [VPS 配置避坑](https://yaohehe.github.io/archive/2026-05-11/2026-05-11-vps-5-ssh-ufw.html), it took me 2 full days to get a production-ready setup. This article documents the 5 traps I hit and how I resolved each one.

All information is verified against the official [n8n](https://n8n.io/) documentation (docs.[n8n](https://n8n.io/).io) and my actual test environment.

## Trap 1: SQLite to PostgreSQL Migration — Missing the Key Environment Variable

[n8n](https://n8n.io/) defaults to SQLite, storing data in a database file under /home/node/.[n8n](https://n8n.io/). When I tried switching to PostgreSQL, I configured the database connection in [docker](https://yaohehe.github.io/2026-04-21-ubuntu-2404-docker-ufw-firewall-on-vps-the-3-day-n-en.html)-compose.yml, but the container kept throwing ECONNREFUSED.

My broken configuration:

```
environment:
  - DB_TYPE=postgres
  - DB_POSTGRESDB=n8n
  - DB_POSTGRESHOST=postgres
  - DB_POSTGRESUSER=n8n
  - DB_POSTGRESPASSWORD=xxx
```

Container log error:

```
Database is locked
Cannot start n8n
```

Root cause: [n8n](https://n8n.io/)'s documentation clearly states that when using PostgreSQL, you **must** also set the DB_ADAPTER variable — otherwise [n8n](https://n8n.io/) ignores all other DB variables and continues trying to read/write SQLite, locking the database file.

Correct configuration:

```
environment:
  - DB_TYPE=postgresdb
  - DB_ADAPTER=postgres
  - DB_POSTGRESDB=n8n
  - DB_POSTGRESHOST=postgres
  - DB_POSTGRESUSER=n8n
  - DB_POSTGRESPASSWORD=${DB_PASSWORD}
  - N8N_ENCRYPTION_KEY=${ENCRYPTION_KEY}
```

**Key point**: DB_ADAPTER=postgres is a documented requirement, yet many third-party tutorials omit it entirely.

Additionally, the PostgreSQL container's startup order matters — [n8n](https://n8n.io/) must wait for PostgreSQL to be fully ready before starting. Add depends_on with a health check:

```
postgres:
  image: postgres:16-alpine
  environment:
    POSTGRES_DB: n8n
    POSTGRES_USER: n8n
    POSTGRES_PASSWORD: ${DB_PASSWORD}
  volumes:
    - n8n_pgdata:/var/lib/postgresql/data
  healthcheck:
    test: ["CMD-SHELL", "pg_isready -U n8n"]
    interval: 10s
    timeout: 5s
    retries: 5

n8n:
  image: docker.n8n.io/n8nio/n8n
  depends_on:
    postgres:
      condition: service_healthy
```

## Trap 2: Scheduled Tasks Not Running — Inconsistent Timezone Configuration

I set up a Schedule Trigger to run every morning at 9 AM, but it actually executed at 1 AM — an 8-hour offset.

The issue: [Docker](https://www.docker.com/) containers have an isolated timezone from the host. I had set Asia/Shanghai on the host machine, but the TZ environment variable wasn't properly passed into the container.

**Wrong approach**: Setting only GENERIC_TIMEZONE in [docker](https://yaohehe.github.io/2026-04-21-ubuntu-2404-docker-ufw-firewall-on-vps-the-3-day-n-en.html)-compose.yml, ignoring the container's internal system timezone.

**Correct approach** — set both environment variables:

```
environment:
  - GENERIC_TIMEZONE=Asia/Shanghai
  - TZ=Asia/Shanghai
```

GENERIC_TIMEZONE controls [n8n](https://n8n.io/)'s internal scheduler calculations. TZ controls the container system's timezone. They must match, or scheduled triggers will fire at the wrong time.

Verification method — check actual time inside the container:

```
docker exec -it n8n date
```

## Trap 3: Webhooks Not Found Behind Reverse Proxy — N8N_WEBHOOK_URL Must Be Set

Running [n8n](https://n8n.io/) on port 5678, proxied through Nginx at [n8n](https://n8n.io/).example.com. The web UI loaded fine, but creating a Webhook node and visiting the trigger URL returned 404.

Nginx configuration:

```
location / {
    proxy_pass http://127.0.0.1:5678;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
}
```

Problem: Without an explicit N8N_WEBHOOK_URL, [n8n](https://n8n.io/) defaults to http://localhost:5678, causing relative path errors when accessed through Nginx.

**Solution**: Explicitly set the Webhook URL in [docker](https://yaohehe.github.io/2026-04-21-ubuntu-2404-docker-ufw-firewall-on-vps-the-3-day-n-en.html)-compose.yml:

```
environment:
  - N8N_WEBHOOK_URL=https://n8n.example.com/
  - WEBHOOK_URL=https://n8n.example.com/
```

Note: the trailing slash on the URL matters. Restart the container after setting this:

```
docker compose down && docker compose up -d
```

## Trap 4: Workflow Execution Timeout — Long Workflows Mysteriously Die

A data sync workflow that needs 5 minutes kept dying around the 30-second mark. Log output:

```
Execution timed out after 30 seconds
```

[n8n](https://n8n.io/)'s default execution timeout is 30 seconds. Workflows processing large files or calling slow external APIs commonly hit this limit.

**Fix**: Adjust the timeout via environment variable, or override per-workflow:

```
environment:
  # Default execution timeout in milliseconds — 10 minutes here
  - N8N_DEFAULT_BINARY_DATA_MODE=filesystem
  # Disable timeout entirely (use carefully in production)
  - N8N_EXECUTIONS_TIMEOUT=0
  # Or set a specific timeout (300000ms = 5 minutes)
  - N8N_EXECUTIONS_TIMEOUT=300000
```

The safer approach is setting timeout per-workflow rather than disabling it globally. Open the workflow → Settings → Execution Settings → Custom Timeout.

## Trap 5: Credentials Lost After Restart — N8N_ENCRYPTION_KEY Must Be Persisted

[n8n](https://n8n.io/) encrypts all credentials (API keys, passwords, etc.) stored in the database using the key specified by the N8N_ENCRYPTION_KEY environment variable. After restarting the container, all previously configured API credentials stopped working.

Cause: N8N_ENCRYPTION_KEY wasn't persisted. If [docker](https://yaohehe.github.io/2026-04-21-ubuntu-2404-docker-ufw-firewall-on-vps-the-3-day-n-en.html)-compose doesn't properly pass this variable on restart, [n8n](https://n8n.io/) generates a new random key, making it impossible to decrypt existing credentials.

**Correct approach**: Store the encryption key in a .env file (keep it secure) and reference it in [docker](https://yaohehe.github.io/2026-04-21-ubuntu-2404-docker-ufw-firewall-on-vps-the-3-day-n-en.html)-compose.yml:

```
# .env file
N8N_ENCRYPTION_KEY=your-very-long-random-string-here-min-32-chars
DB_PASSWORD=your-postgres-password
ENCRYPTION_KEY=${N8N_ENCRYPTION_KEY}
```

```
environment:
  - N8N_ENCRYPTION_KEY=${N8N_ENCRYPTION_KEY}
```

Generate a strong random key:

```
openssl rand -hex 32
```

**Warning**: Changing N8N_ENCRYPTION_KEY will make all existing credentials unreadable. To rotate the key, export all credentials first and re-import after the change.

## Complete Correct [docker](https://yaohehe.github.io/2026-04-21-ubuntu-2404-docker-ufw-firewall-on-vps-the-3-day-n-en.html)-compose.yml

Here's my final production-ready configuration that addresses all traps:

```
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: n8n
      POSTGRES_USER: n8n
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - n8n_pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U n8n"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  n8n:
    image: docker.n8n.io/n8nio/n8n
    ports:
      - "127.0.0.1:5678:5678"
    environment:
      - GENERIC_TIMEZONE=Asia/Shanghai
      - TZ=Asia/Shanghai
      - N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS=true
      - N8N_RUNNERS_ENABLED=true
      - N8N_WEBHOOK_URL=https://n8n.example.com/
      - DB_TYPE=postgresdb
      - DB_ADAPTER=postgres
      - DB_POSTGRESDB=n8n
      - DB_POSTGRESHOST=postgres
      - DB_POSTGRESUSER=n8n
      - DB_POSTGRESPASSWORD=${DB_PASSWORD}
      - N8N_ENCRYPTION_KEY=${N8N_ENCRYPTION_KEY}
      - N8N_EXECUTIONS_TIMEOUT=300000
    volumes:
      - n8n_data:/home/node/.n8n
    depends_on:
      postgres:
        condition: service_healthy
    restart: unless-stopped

volumes:
  n8n_data:
  n8n_pgdata:
```

Companion Nginx reverse proxy (critical settings):

```
location / {
    proxy_pass http://127.0.0.1:5678;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    # WebSocket support — required for n8n editor real-time updates
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

## Who Is This For

**Good candidates for [n8n](https://n8n.io/) self-hosting:**

- Need to automate 50+ workflows — [Zapier](https://zapier.com/) free tier won't cut it
- Data must stay on your own servers — can't use cloud services
- Comfortable maintaining [Docker](https://www.docker.com/) and databases
- Need to integrate internal systems ([GitLab](https://gitlab.com/), ERP, private APIs)

**Not suitable:**

- Fewer than 10 workflows — [Zapier](https://zapier.com/) free plan handles this fine
- No server administration experience — expect plug-and-play
- Need SLA guarantee and 24/7 support — use [n8n](https://n8n.io/) Cloud instead

## Cost Reference

Minimum cost for self-hosted [n8n](https://n8n.io/):

| Option | Monthly Cost | Specs |
|---|---|---|
| VPS (minimum) | $6-10 | 1C1G |
| VPS (recommended) | $12-20 | 2C2G |
| Add-on: PostgreSQL | $0-5 | Built-in [Docker](https://www.docker.com/) or cloud DB |

Compared to [Zapier](https://zapier.com/) free (100 executions/month), self-hosted [n8n](https://n8n.io/) has unlimited executions, and a $12/month VPS offers far better value.

If you're using AI APIs to power [n8n](https://n8n.io/) workflows — generating content, classifying data, or processing text — the [n8n](https://n8n.io/) + MiniMax API combination is one of the most cost-effective self-hosted setups available.

## Summary: Pre-Deployment Checklist

Before deploying [n8n](https://n8n.io/) via [Docker](https://www.docker.com/), confirm each item:

- [ ] PostgreSQL configured with `DB_ADAPTER=postgres`
- [ ] PostgreSQL has `depends_on: condition: service_healthy`
- [ ] Both `GENERIC_TIMEZONE` and `TZ` are set and match
- [ ] `N8N_WEBHOOK_URL` is set (required for reverse proxy setups)
- [ ] `N8N_ENCRYPTION_KEY` is in `.env` and survives container restarts
- [ ] Nginx has WebSocket proxy configured (`proxy_http_version 1.1` + `Upgrade` header)
- [ ] Estimated workflow execution time — set a reasonable `N8N_EXECUTIONS_TIMEOUT`

If your workflows need to call AI APIs to generate content, classify data, or process text, the [n8n](https://n8n.io/) + MiniMax API combination delivers the best cost-to-performance ratio for self-hosted automation.

### 🔗 Related Tech Articles

Deep dive into related technical topics:

        [n8n Self-Hosted Docker Deployment Troubleshooting Guide](https://yaohehe.github.io/2026-04-27-n8n-self-hosted-docker-deployment-5-real-problems--en.html)

      技术标签: n8n, self-hosted

        [n8n Self-Hosted Docker Deployment Troubleshooting Guide](https://yaohehe.github.io/2026-04-27-n8n-self-hosted-docker-deployment-5-real-problems--en.html)

      技术标签: n8n, self-hosted

        [n8n Self-Hosted Configuration Pitfalls](https://yaohehe.github.io/2026-04-30-n8n-self-hosted-advanced-configuration-3-real-pitf-en.html)

      技术标签: n8n, self-hosted

        ⚡ Automation Workflow Hardware

      [查看推荐 →](
