---
title: "T3 Code Permission Modes: Four Gates and Fallbacks"
lang: en
slug: 2027-01-02-t3-code-permission-modes-four-gates-and-fallbacks-en
published: 2027-01-02
html_url: https://yaohehe.github.io/2027-01-02-t3-code-permission-modes-four-gates-and-fallbacks-en.html
kind: technical
tags: [T3 Code, permission modes, managed policy]
has_affiliate_links: false
---

*Four permission gates in T3 Code · diagram drawn from this article*

When a control plane lets you start and approve coding-agent threads from a phone, a browser, or another desktop, the most dangerous assumption is that one permission switch governs everything. In T3 Code, the agents run on the host machine and approvals travel back to whichever client you are holding. What actually decides whether a command can run is a chain of four narrowing gates: **default mode for new threads, provider capability fallback, managed ceiling, and client or remote reachability**. I tested a local Python decision model transcribed line by line from four official documentation pages and seven upstream source files (a rule-model reproduction of the source logic, not a black-box run of the T3 Code client). That produced 20 provider-fallback cases, 36 reachability combinations, and five verbatim error messages. This is a technical teardown with no affiliate links.

**TL;DR**: the default is Full access, not Supervised; an unsupported provider mode quietly returns Supervised; a managed ceiling both clamps the saved default and refuses turns on resumed threads; removing remote from clients blocks off-machine pairing, whereas setting connect: false alone does not stop a 0.0.0.0 bind.

*Technologies referenced · icons from Simple Icons (CC0)*

## Gate One: New Threads Default to Full Access, With a Ranked Scale

The official [Permission modes](https://github.com/pingdotgg/t3code/blob/main/docs/user/permission-modes.md) page lists four modes: **Supervised** (approval for commands and file changes), **Auto-accept edits** (file edits approved automatically, commands may still ask), **Auto** (provider auto-review for routine work, questions for risky work), and **Full access** (commands and edits without approval prompts). It states that the default for new threads is configured under Settings → Threads → New threads → Permissions and is **Full access**, overridable per project.

This is encoded, not merely described. In [providerPolicy.ts](https://github.com/pingdotgg/t3code/blob/main/packages/contracts/src/providerPolicy.ts), RUNTIME_MODE_RANK assigns approval-required: 0, auto-accept-edits: 1, auto: 2, full-access: 3, and DEFAULT_RUNTIME_MODE = "full-access". isRuntimeModeAbove(mode, ceiling) is a pure rank comparison with no ceiling meaning all modes pass. In my reproduced 4×5 ceiling matrix, a ceiling of auto-accept-edits marks auto and full-access above the limit while the lower two pass; at approval-required, only the lowest mode passes.

This complements rather than repeats two earlier articles on [Claude Code](https://yaohehe.github.io/2026-10-18-gemini-cli-vs-claude-code-permissions-and-context-en.html): [permission rule precedence](https://yaohehe.github.io/2026-12-27-claude-code-deny-ask-allow-15.html) covers which allow/deny/ask rule wins inside one product, and [PreToolUse hooks and policy](https://yaohehe.github.io/2026-12-30-claude-code-pretooluse.html) covers who wins inside one approval chain. Here the question is which mode a cross-device control plane hands to a thread, and how many times that mode is rewritten before execution.

## Gate Two: Unsupported Provider Modes Silently Fall Back to Supervised

providerRuntimeMode(runtimeMode, supportedRuntimeModes) in [RuntimePolicy.ts](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/orchestration-v2/RuntimePolicy.ts) has three branches: if the supported list is undefined, empty, or contains the requested mode, pass the mode through unchanged; otherwise return "approval-required". There is no log entry, no exception, and no reason sent back to the client.

I ran five supported-list variants across four modes, 20 cases total, with six downgrades:

- supported = ["approval-required"]: all three other modes fall to Supervised (3 cases).
- supported = ["full-access"]: only auto and auto-accept-edits fall back (2 cases).
- supported = ["auto", "auto-accept-edits"]: only full-access falls back (1 case).

The Provider differences section of the docs gives matching per-provider behavior, with distinct consequences: Kiro supports only Supervised and Full access, so the middle modes fall back; fx and Muse Code have no Auto-accept edits; Grok Build treats Supervised like Auto; GitHub Copilot reads workspace files and runs commands it considers read-only without asking in every mode; Claude can still block dangerous commands or ask even in Full access, and replying during an approval declines it with your feedback; Antigravity may still emit native prompts in Full access. **The mode shown in the UI is a request value, not the value the provider actually executes.**

## Gate Three: The maxRuntimeMode Ceiling Intercepts in Two Places

The administrator [Managed policy](https://github.com/pingdotgg/t3code/blob/main/docs/user/managed-policy.md) sets limits.maxRuntimeMode as a ceiling for every thread; the official sample lowers it to auto-accept-edits. In source, it acts at two distinct points:

- **Before dispatch**: RuntimePolicy.layerFromProjectStore calls refuseAboveCeiling at the start of resolve() and fails with RuntimePolicyAboveCeilingError. The message comes from managedRuntimeModeCeilingMessage in [contracts-managedPolicy.ts](https://github.com/pingdotgg/t3code/blob/main/packages/contracts/src/managedPolicy.ts): Example Corp limits threads to Auto-accept edits. Switch this thread's mode to continue. The source comment explains that this catches runs resumed after a restart on a thread whose mode predates the policy.
- **Clamping the stored default**: clampDefaultRuntimeModes in [managedSettings.ts](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/policy/managedSettings.ts) replaces the effective global default and any project projectSettingsOverrides above the ceiling with the ceiling. **The stored user value is left untouched and returns when the policy is removed**, while existing threads keep their modes and simply have turns refused. I reproduced four cases: stored full-access with ceiling auto-accept-edits gives an effective default of auto-accept-edits; stored auto plus project override p1: full-access clamps only p1; with no ceiling, nothing changes.

The same contract also provides clampManagedRuntimeMode(summary, mode, modes), which picks the broadest allowed mode for a downgrade instead of failing the request.

## Gate Four: clients and connect Are Not the Same Gate

This is where intuition most often fails. summarizeLimits in [ManagedPolicy.ts](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/policy/ManagedPolicy.ts) includes connect: false in the client-visible summary when allowsConnect({ document }) is false. But the function that actually decides whether the server may listen on external addresses is checkServerReachability in [managedLimits.ts](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/policy/managedLimits.ts), and it calls allowsRemoteClients — which looks only at whether clients includes remote.

The mappings are explicit in source: CLIENT_AUTH_POLICY maps desktop to desktop-managed-local, local-browser to loopback-browser, and remote to remote-reachable; allowsAuthPolicy rules out unsafe-no-auth whenever any policy file exists; allowsConnect equals limits.connect !== false && allowsRemoteClients. I ran four client sets × four auth policies and 36 reachability combinations (three policies × four auth policies × three bind scenarios), with 14 refusals. Three results are counterintuitive:

- Omitting remote from clients (for example ["desktop", "local-browser"]) makes both allowsRemoteClients and allowsConnect false; 0.0.0.0 binds, Tailscale Serve, and T3 Connect are all refused, and the server binds only to a loopback literal.
- Setting connect: false alone while leaving clients unrestricted makes allowsConnect false and shows connect: false in the summary, but allowsRemoteClients stays true, so checkServerReachability still permits a 0.0.0.0 bind. The split is intentional across the two files: connect turns off the T3 Connect account relay and unlinks the machine, while clients governs off-machine client admission. To actually close LAN pairing, remove remote from clients.
- Any policy file, even one containing only organization, sets unsafe-no-auth to false, producing Example Corp's policy does not allow running without authentication.

Refusal text is built by ManagedPolicyRefusedError.message, for example Example Corp's policy does not allow remote clients, so the server cannot listen on 0.0.0.0. checkServerReachability runs before binding; its comment states that a refused configuration never listens, not even briefly.

## Fail-Closed Startup: Five Boundaries

The [documentation](https://github.com/pingdotgg/t3code/blob/main/docs/user/managed-policy.md), ManagedPolicy.ts, and contracts-managedPolicy.ts all treat "looks managed but is not enforced" as a failure worse than not starting:

- **Loaded once**: policies load at startup; after changes you must restart the desktop app or run t3 service restart. t3 policy show prints a fingerprint (first 12 hex characters of a SHA-256 digest) and whether the running server loaded the installed policy.
- **Conflicting sources**: a native policy (macOS configuration profile, Windows GPO or registry) plus a policy file on the same machine prevents T3 Code from starting.
- **Unknown keys rejected**: ManagedPolicyDocument is a Schema.Struct that rejects excess properties, because a key from a newer build might encode a restriction this build cannot enforce. Of six document-validation cases I reproduced, an extra unknownFutureKey, schemaVersion: 2, and remote coexisting with limits all failed.
- **Remote pointer fallback**: remote points to an Ed25519-signed JWT; the local pointer cannot also carry settings or limits. If download or use fails, the last working copy applies; with no copy, startup is refused. The docs offer a "required": false escape hatch but warn that the saved copy lives in the user's home folder, so deleting it and blocking the URL bypasses the policy — do not use it as a security control.
- **Validate first**: t3 policy check  reports No policy file at . for a missing draft path (see cli/policy.ts), which is not the same as "no policy installed"; use t3 policy show for that.

## Boolean Limits and Retired Settings: Only Explicit false Restricts

deniedBy checks === false for webhookTasks, telemetry, previewTunnel, and worktreeLayoutCommands. Across None / True / False in my reproduced model, the first two returned no denial and only explicit false returned the organization name. The contract further notes that telemetry can only be switched off, never forced on.

withRetiredSettings migrates retired settings into limits: linkedEnvironmentsEnabled and mcpGatewayEnabled locked with locked: true, value: false map to limits.linkedEnvironments: false and limits.mcpGateway: false; simlockDeviceHostsEnabled locked off maps to { value: [], locked: true }. In three reproduced merge cases, an explicit limits.linkedEnvironments: true wins over the derived false because ...document.limits is spread last, while locked: false retired settings produce no restriction.

makeManagedSettings also rejects several policy shapes at startup: a locked path that another path can override unless that other path is locked too; a non-locked default that adds entries users cannot remove (lock it instead); any credential in a policy, which yields a managed setting holds a credential, which every user can read in the policy; deploy credentials another way; and a defaultRuntimeMode above the ceiling, which yields "defaultRuntimeMode" is above "limits.maxRuntimeMode".

## Remote Access and Outside Agents: Scope Is Not Project Isolation

Beyond mode selection sits a separate question: who can connect, and what can they reach once connected. [Outside agents](https://github.com/pingdotgg/t3code/blob/main/docs/user/outside-agents.md) is blunt: **A project ID selects a target without restricting access to it.** An authorized outside client picks a target by project ID but receives the whole environment's permissions, not a project sandbox; the docs therefore tell you not to authorize a client that should only see one project. Outside sign-ins last **30 days**. t3_thread_launch requires a unique clientRequestId; if the reply is lost, call t3_thread_list in the same session and environment first, then retry with the original ID and projectId (use allProjects: true for Scratch). Outside agents are never woken automatically.

[Remote access](https://github.com/pingdotgg/t3code/blob/main/docs/user/remote-access.md) supplies further checkable numbers: new-device approval codes expire in **10 minutes**; LAN pairings require re-pairing after **30 idle days**; guest links work for **24 hours** without sign-in and show messages, files, reasoning, and command output while forbidding workspace browsing and approval answers; free T3 Connect accounts link **3** hosts, Pro **10**, and Premier **100**; while you are at a computer, a finished turn waits up to **2 minutes** before your phone alerts, while approvals, questions, and failures alert immediately; the first streamed browser tab downloads about **120 MB** of Chromium; and a no-project thread transfer is capped at **10,000 entries / 50 MiB**. The docs also warn that **even with T3 Connect, an automatically discovered LAN route can use unencrypted HTTP** — turn off Network access or bind the background service to loopback on untrusted networks.

## Git Push Hooks: Per-Push Confirmation Below Full Access

The [Permission modes](https://github.com/pingdotgg/t3code/blob/main/docs/user/permission-modes.md) page has a dedicated section on push hooks: when an agent below Full access opens a PR through T3 Code's built-in pull request tool and the push would run local Git hooks (pre-push, reference-transaction, or hook..command), T3 Code prompts every time, naming the branch and hook files or commands. **There is no "always allow" option, and Plan mode prompts too.** Declining cancels the push; providers unable to show the prompt push without running hooks and inform the agent; direct git push or gh pr create shell commands follow normal provider command approval rules instead. The ProviderApprovalPushHooks structure in providerPolicy.ts carries branch, files, and commands separately to clients.

## Troubleshooting: Five Real Errors and Where They Come From

Every message below is verbatim from upstream source; diagnose by mechanism rather than guessing at config:

- Example Corp limits threads to Auto-accept edits. Switch this thread's mode to continue. — RuntimePolicyAboveCeilingError. Common after a policy is deployed and an old thread resumes; continuing will not bypass it, you must switch the thread down to the ceiling (the job of clampManagedRuntimeMode).
- Example Corp's policy does not allow remote clients, so the server cannot listen on 0.0.0.0. — ManagedPolicyRefusedError from checkServerReachability before bind; set T3CODE_HOST=127.0.0.1 or add remote back to limits.clients.
- Example Corp's policy does not allow running without authentication. — any policy file disables unsafe-no-auth; check whether the server was started in no-auth mode.
- "defaultRuntimeMode" is above "limits.maxRuntimeMode" — makeManagedSettings marks the policy Invalid at startup and refuses service; lower the policy's default or raise the ceiling.
- a managed setting holds a credential, which every user can read in the policy; deploy credentials another way — policy files are readable by every local user; distribute credentials via server-side environment variables or a separate secret store.

One non-error that is easy to misread: t3 policy check on a nonexistent path prints No policy file at .. That is the validator rejecting a draft path, not a statement that no policy is installed; use t3 policy show to inspect the installed policy.

## A Six-Point Checklist

- Set the new-thread default to match your threat model: it starts at Full access, and any mode at or above Supervised needs a matching approval workflow.
- Inspect supportedRuntimeModes before assuming a provider will honor a high mode; an unrecognized mode silently becomes Supervised, so "no prompt appeared" is not proof of permission.
- Use limits.clients without remote to block off-machine access; connect: false alone still allows a 0.0.0.0 bind.
- Run t3 policy check before deploying, then restart and run t3 policy show to compare the fingerprint.
- Recycle LAN pairings and guest links on 30-day / 24-hour cycles, and disable automatic plaintext LAN routes on untrusted networks.
- If you expect agents to trigger push hooks, keep the thread below Full access and verify that the provider can display the hook prompt.

## FAQ

**Q: Does T3 Code default new threads to Supervised?**

A: No. Both the docs and providerPolicy.ts set DEFAULT_RUNTIME_MODE = "full-access". Only administrator policy or project settings change the default, and limits.maxRuntimeMode can clamp it lower.

**Q: I set connect to false, so why is the server still listening on 0.0.0.0?**

A: allowsConnect and allowsRemoteClients are separate predicates. checkServerReachability checks only the latter — whether limits.clients includes remote. connect: false turns off the T3 Connect account relay. Remove remote from clients to block off-machine listeners.

**Q: Does lowering the ceiling immediately downgrade running threads?**

A: No. clampDefaultRuntimeModes changes only the effective default and project overrides; stored user values and existing thread modes stay put. An over-limit thread is refused at dispatch by refuseAboveCeiling and told to switch modes.

**Q: Can I put an API key or token inside the managed policy?**

A: No. makeManagedSettings rejects a policy containing a credential and refuses startup, because the policy file is readable by every local user. Use server-side environment variables or a dedicated secret store.

## Evidence Boundary

All versions, fields, messages, and time limits come from T3 Code official docs and main-branch source fetched on 2027-01-02: docs/user/permission-modes.md, docs/user/managed-policy.md, docs/user/outside-agents.md, docs/user/remote-access.md, packages/contracts/src/providerPolicy.ts, packages/contracts/src/managedPolicy.ts, apps/server/src/orchestration-v2/RuntimePolicy.ts, apps/server/src/policy/ManagedPolicy.ts, apps/server/src/policy/managedLimits.ts, apps/server/src/policy/managedSettings.ts, and apps/server/src/cli/policy.ts. The local harness tmp/t3-0102/probe.py transcribes the upstream decision logic as a rule model; it is **not a black-box run of the T3 Code client**, and no provider account or live agent was connected. Where a released build differs from main, trust t3 policy show and the source shipped with your installed version.
