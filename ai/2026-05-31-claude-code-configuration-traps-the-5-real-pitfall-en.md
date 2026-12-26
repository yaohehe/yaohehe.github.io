---
title: "Claude Code Configuration Traps"
lang: en
slug: 2026-05-31-claude-code-configuration-traps-the-5-real-pitfall-en
published: 2026-05-31
html_url: https://yaohehe.github.io/2026-05-31-claude-code-configuration-traps-the-5-real-pitfall-en.html
kind: technical
tags: [AI tools, Configuration, Authentication, Troubleshooting]
has_affiliate_links: true
---

This article contains affiliate links.

[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code is the hottest terminal coding assistant right now, but the configuration pitfalls are more numerous than most tutorials admit. Over the past 6 months, I've hit 5 real traps: ANTHROPIC_API_KEY conflicts, OAuth token failures, config.json path issues, and more. This is the complete retrospective.

## Why Is My [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code Throwing 401 Invalid Bearer Token Errors

This is the most common error I've encountered. The error looks like:

```
Error: 401 Invalid bearer token
```

There are three possible causes:

**1. Environment variable ANTHROPIC_API_KEY conflicts with your subscription account**

According to Anthropic's official documentation, when the ANTHROPIC_API_KEY environment variable is set, [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code prioritizes the API pay-as-you-go model over your subscription account. If you have a Max subscription but also have an API Key set, the system defaults to API account billing.

Solution:

```
# Check current auth status
claude /status

# Clear env var and use subscription login
unset ANTHROPIC_API_KEY
claude login
```

**2. OAuth token expiration (April 6, 2026 mass outage)**

On April 6, 2026, [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code experienced a mass OAuth token expiration event. A large number of users encountered authentication failures simultaneously. The official status page later acknowledged the problem, but it took hours from the initial reports to official confirmation.

This event exposed a critical risk: if you rely on OAuth login over an API Key, an Anthropic service outage will directly disable your [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code.

Recommendation: Configure a backup authentication method.

**3. GitHub Issue #10503: Token storage corruption**

On GitHub, users reported "Invalid bearer token persists after login" — even after re-logging in, token validation continued to fail. This is caused by corrupted client-side token storage.

Solution:

```
# Clear Claude Code local cache and re-login
rm -rf ~/.claude
claude login
```

## config.json Traps: Path, Permissions, and Environment Variable Priority

**Trap 1: Where is config.json actually located**

[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code's config folder location varies by operating system:

- macOS/Linux: `~/.claude/`
- Windows: `%USERPROFILE%\.claude\`

The main settings.json is at ~/.claude/settings.json (macOS/Linux) or %USERPROFILE%\.claude\settings.json (Windows).

But there's also a global config file: ~/.claude.json in the user root directory, and this file takes priority over ~/.claude/settings.json. If you find that editing settings.json has no effect, check if a .claude.json is interfering.

**Trap 2: Environment variables override config.json**

[Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code's environment variable priority is very clear:

- Environment variables (like `ANTHROPIC_API_KEY`) > config.json settings > defaults

This means even if you've set an API Key in config.json, an identically-named environment variable will directly override it.

Verification:

```
# Check all Claude-related environment variables
env | grep -i anthropic
env | grep -i claude
```

**Trap 3: config.json format errors cause silent failures**

If settings.json has a format error (extra comma, mismatched quotes), [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code silently ignores the entire config file without reporting an error. Common mistakes:

```
// Wrong: trailing comma
{
  "mcpServers": {},
  "hooks": {},  // ← trailing comma
}

// Correct: no trailing comma
{
  "mcpServers": {},
  "hooks": {}
}
```

## ANTHROPIC_API_KEY vs OAuth: Practical Recommendations for Choosing Auth Method

**API Key mode is suitable for:**

- Strict cost control needed (per-token billing, can set limits)
- Using [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Max ($100/month + usage) plan
- Need to connect to third-party [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) API providers

**OAuth/subscription mode is suitable for:**

- Using [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Pro/Himax subscription ($30/$100/month)
- Don't want to manually manage API quotas
- Need access to Anthropic's latest models (some models are subscription-only)

**Lessons from the April 2026 incident:**

Don't use OAuth subscription as your only authentication entry point. Recommended configuration:

```
# Primary auth: OAuth subscription
# Backup: API Key (ensure at least one is available)
export ANTHROPIC_API_KEY='sk-ant-......'
export ANTHROPIC_BASE_URL='https://api.anthropic.com'
```

## Advanced Configuration: Bedrock/Mantle Routing and Environment Variables

If you're using [Claude](https://yaohehe.github.io/2026-05-29-claude-code-plugin-complete-guide-2026-understand--en.html) Code through [AWS](https://aws.amazon.com/?tag=techpassive-20) Bedrock or Mantle, additional environment variables need to be configured:

```
# AWS Bedrock routing
export CLAUDE_CODE_USE_BEDROCK=1
export AWS_REGION='us-east-1'

# Mantle routing (v2.1.94+)
export CLAUDE_CODE_USE_MANTLE=1

# Skip Mantle auth refresh (debugging)
export CLAUDE_CODE_SKIP_MANTLE_AUTH=1
```

These routing choices affect the authentication token refresh logic. If you encounter authentication issues while using Bedrock, first check if the region is correct.

## Summary: Authentication Pitfall Prevention Checklist

- [ ] Run `claude /status` to confirm current auth status
- [ ] Check environment variables: `env | grep -i anthropic`
- [ ] Confirm config.json has no format errors (no trailing commas)
- [ ] When primary auth fails, ensure you have a backup API Key
- [ ] If you encounter persistent 401 errors, try clearing local cache: `rm -rf ~/.claude && claude login`

👉 If you're looking for a more powerful local AI coding environment, I recommend exploring MiniMax's API service. Combined with Ollama, you can build a complete local AI coding assistant ecosystem.

---

**
