---
title: "Claude Code PreToolUse Hooks and Policy: Who Wins"
lang: en
slug: 2026-12-30-claude-code-pretooluse-hooks-and-policy-who-wins-en
published: 2026-12-30
html_url: https://yaohehe.github.io/2026-12-30-claude-code-pretooluse-hooks-and-policy-who-wins-en.html
kind: technical
tags: [Claude Code, Team Security, PreToolUse]
has_affiliate_links: false
---

When teams roll out Claude Code, the practical question is rarely "how do I make it ask fewer questions". It is "who actually let that Bash call run". An administrator writes managed policy, a developer adds an allow rule in the project, a hook returns allow, and the call is still blocked; or the administrator believes a file is denied while a script reads it anyway. I ran 23 local rule-model cases on CPython 3.13.14 against the official documentation and found that approval authority is split across three layers: **policy sources, tool-call hooks, and credentials plus session surface**. Each layer has its own precedence rule, and the three do not point in the same direction. This article covers those decision orders and failure boundaries, not bypass techniques. No claude CLI is installed on this machine (shutil.which('claude') is None), so every client behavior quoted here comes from official pages verified as of this writing, and the rule model is a local reproduction of those written rules, not a real client black-box test.

*Three layers of team approval · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Layer one: four managed sources and default first-wins

Start with "who can write the rules". The official Deploy managed settings page ranks four sources: remote settings from the claude.ai admin console or a Claude apps gateway; MDM or OS-level policy (macOS com.anthropic.claudecode plist, Windows HKLM\SOFTWARE\Policies\ClaudeCode); system-directory files (managed-settings.json plus managed-settings.d/*.json); and finally the user-writable Windows HKCU\SOFTWARE\Policies\ClaudeCode. File locations are /Library/Application Support/ClaudeCode/ on macOS, /etc/claude-code/ on Linux and WSL, and C:\Program Files\ClaudeCode\ on Windows; the legacy C:\ProgramData\ClaudeCode\managed-settings.json path is no longer read.

Refresh cadence differs too. Remote settings are fetched at startup and polled hourly; MDM and HKLM are read at startup and checked every 30 minutes; files are read at startup and reloaded on change. A file edit takes effect immediately while a console edit waits for the next poll, so mixed deployments pass through a window where machines disagree.

The trap is the default combination rule. managedSourcesBehavior defaults to "first-wins": Claude Code picks the highest-ranked source that delivers at least one policy key and **ignores the rest entirely, with no warning**. status names only the selected source; from v2.1.242 onward, Skipped sources names the ones that lost. If an administrator puts permissions.defaultMode in remote settings and writes permissions.deny plus disableBypassPermissionsMode in a managed file, that file never enters the policy at all. Conversely, a file setting permissions.defaultMode: "bypassPermissions" is not overwritten by a remote default, because first-wins selects a whole source rather than merging individual keys.

Two categories do cross sources under first-wins. Security locks such as allowManagedDomainsOnly, allowManagedMcpServersOnly and sandbox.filesystem.disabled turn on when any admin source sets them to true. And env merges per variable: the highest-priority source that defines a variable wins, while lower admin sources fill in variables it leaves unset. In my simulator, remote sets env: {"A": "1"} and file sets env: {"A": "9", "B": "2"}, with permissions.defaultMode default on remote and bypassPermissions on file. The result is env = {"A": "1", "B": "2"} and mode default — two keys in the same file meet opposite fates.

## Merge mode is not a simple union: five kinds of keys

To let multiple admin sources contribute, set managedSourcesBehavior: "merge" in the **highest-ranked source** (v2.1.242 or later). The official guidance says to enable it only when every lower-ranked source is also administrator-controlled. The user-writable HKCU registry never joins the merge.

Even in merge mode, keys combine by kind. Lists (permissions.allow, permissions.deny, hooks, sandbox.network.allowedDomains, and others) union with duplicates removed. Locks (allowManagedHooksOnly, permissions.disableBypassPermissionsMode, and similar) take the strictest value, with a looser value honored only from the highest-ranked source. Restriction allowlists (availableModels, allowedMcpServers, strictKnownMarketplaces) are taken whole from the highest-ranked source that defines them, without absorbing lower entries. modelPicker, permissions.defaultMode and credential helpers such as apiKeyHelper are read only from the highest-ranked source, even when that source leaves the key unset. env merges per variable. Login keys (forceLoginOrgUUID, forceLoginMethod, and gateway login keys) come from MDM or file ahead of remote settings under either behavior.

A further layer is parent settings: parentSettingsBehavior defaults to ignoring managedSettings passed by an embedding host such as an IDE, Claude Desktop or an Agent SDK app. Setting it to "merge" admits only restrictive host values, but unless an allowManaged*Only lock is set, host-supplied allow rules still apply.

## Stricter lower scopes override managed values

"Managed beats everything" only holds when comparing one key at a single level. The official Settings precedence page lists security-sensitive keys where a stricter lower-scope value **beats** a looser managed value. disableClaudeAiConnectors: true, disableRemoteControl: true (v2.1.339+), isolatePeerMachines: true, permissions.blockReadsOutsideWorkingDirectories: true (v2.1.257+) and permissions.blockWritesOutsideWorkingDirectories: true (v2.1.314+) are honored from any scope even when managed sets false. permissions.denyInsteadOfPrompting: true (v2.1.319+) and autoMode.classifyAllShell: true are honored from user settings or --settings against a managed false. maxEffortLevel takes the lowest cap from any scope, including --settings; nobody can raise a cap the developer set lower.

The operational consequence is simple: treat managed policy as a maximum-permissiveness ceiling, not as the single source of truth. An audit that reads false in the console and concludes connectors are enabled will miss a single true in a project or user file. In the simulator, managed disableClaudeAiConnectors: false plus project true yields effective true with one recorded override.

## When parsing fails: fail-closed and three exceptions

Broken configuration behaves differently by source. A managed settings file, drop-in file, MDM plist or HKLM value that exists but cannot be parsed as a JSON object makes Claude Code **refuse to start**, naming the source; a second valid admin source does not rescue it. By contrast, an absent file is normal, an empty file equals {}, and a malformed user-writable HKCU value **never blocks launch** — it produces a notice in status and claude doctor. The same malformed bytes therefore produce a hard refusal in one source and a notice in another.

At the individual-key level there is also fail-closed behavior. Single-restrictive-value keys such as allowManagedPermissionRulesOnly, disableAutoMode and skipDangerousModePermissionPrompt read as their restrictive value when unreadable; an unreadable permissions.defaultMode reads as default. From v2.1.282 onward, if a permissions.deny or ask list cannot be read at all, Claude Code withholds allow and additionalDirectories so grants never apply without the restrictions written beside them. In contrast, a quoted disableAllHooks: "true" in deployed settings is dropped with a warning, because enforcing it would also unload the administrator's own hooks.

Managed policy has explicit governance limits. A developer with local admin rights can edit the managed source itself, which is why MDM needs scheduled redeployment. The server-managed cache can be edited locally. Launching with a Console API key from a repository's settings can lose server-managed settings. Managed settings bind Claude Code only, not other tools calling the API. Even with allowManagedPermissionRulesOnly, developers can still add WebFetch(domain:...) allow rules unless allowManagedDomainsOnly: true is set, and Edit rules in user settings or --settings cannot be fully locked out.

## Layer two: four PreToolUse decisions and denial order

After rules permit a call, hooks get a vote. The official Hooks reference states that PreToolUse does not use the top-level decision field; it returns hookSpecificOutput.permissionDecision with four outcomes: allow skips the permission prompt, deny blocks the call, ask prompts the user, and defer ends the turn (only in non-interactive -p runs, so the tool can resume later). When multiple hooks disagree, precedence is **deny > defer > ask > allow**. A command hook that exits with code 2 routes the same way as deny, with its stderr shown as the denial reason.

The easy mistake is assuming allow is absolute. The documentation lists what it cannot skip: actions no mode auto-approves, reads from network paths, tools an Agent SDK app marks always_ask (unless the permission mode approves the call), and AskUserQuestion or ExitPlanMode, which require updatedInput paired with allow. One sentence matters more than the rest: **deny and ask rules are still evaluated regardless of what the hook returns**. A hook returning allow cannot override permissions.deny. In the simulator, "hook allow plus a matching deny rule" returns deny, and "hook allow plus a network path read" returns a prompt.

updatedInput is the second counterintuitive point. A hook replaces the entire input object, and permission rules are evaluated against the **returned** input, so rewriting arguments cannot slip past a rule. In auto mode, if the server-side classifier reviewed the original input, the changed call is denied with the exact text a hook changed this call's input after auto mode reviewed it; when Claude resends the changed call, any updatedInput the hook returns is dropped and only the reviewed version runs.

Hooks are themselves governed. allowManagedHooksOnly blocks user, project, local and plugin hooks, with an exemption for plugins force-enabled in managed settings enabledPlugins. disableAllHooks in user, project or local settings cannot disable managed hooks; only the managed level can. HTTP hooks have two additional allowlists, allowedHttpHookUrls and httpHookAllowedEnvVars.

## What ConfigChange can and cannot block

Teams often use ConfigChange hooks to audit settings edits, but their veto is partial. The official event table defines five source values: user_settings, project_settings, local_settings, policy_settings and skills. For the first three and for skills, exit code 2 or decision: "block" skips the reload that follows the change. For **policy_settings, the blocking decision is ignored**: the hook still fires so the edit can be logged, but enterprise-managed settings always take effect. When server-managed settings arrive or refresh, ConfigChange does not fire at all.

Rules saved inside the same session via "Yes, and don't ask again", /permissions or /model also bypass the hook (another open session loading the same file will trigger it). To discard an applied change, the official remedy is to undo it on disk and restart each running session, not to rely on a hook to roll back.

## Layer three: where credentials live and which of seven wins

The end of the approval chain is "whose identity ran this call". The official Authentication page gives storage by OS: macOS uses the encrypted Keychain, falling back to ~/.claude/.credentials.json with mode 0600 when Keychain writes are rejected, such as a locked Keychain over SSH; Linux uses the same 0600 file; Windows stores credentials at %USERPROFILE%\.claude\.credentials.json, inheriting the user profile directory's access controls. Setting CLAUDE_CONFIG_DIR changes both the credentials file path and the macOS Keychain entry key, so switching directories means switching logins.

Authentication precedence has seven levels: cloud provider environment variables (CLAUDE_CODE_USE_BEDROCK, VERTEX, FOUNDRY) > ANTHROPIC_AUTH_TOKEN > ANTHROPIC_API_KEY > apiKeyHelper output > CLAUDE_CODE_OAUTH_TOKEN > ant profile and federation credentials > /login subscription OAuth. A Claude apps gateway sign-in replaces all seven with the gateway token. An apiKeyHelper taking longer than 10 seconds shows a slow-helper notice; when the script errors, times out or prints nothing, requests fail with Your apiKeyHelper script is failing within three attempts.

Managed login restrictions cut off three of those credentials: with forceLoginMethod or forceLoginOrgUUID set, sessions authenticated by ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN or apiKeyHelper are blocked at startup. Cloud provider sessions are affected only if one of those credentials, or a Console API key saved by an earlier login, is also present. The official page also warns that forceLoginMethod values claudeai or console should not be relied on to block the interactive /login screen, and that forceLoginOrgUUID is not checked for gateway sign-in.

## Cloud sessions and local devices do not share one policy

The same managed policy travels two different paths. The official Settings precedence page states that cloud sessions in an Anthropic-hosted environment **do not read device MDM profiles or managed-settings.json**; they receive server-managed settings only. A self-hosted environment additionally reads the managed settings file in its runner image, by default only when server-managed settings deliver no policy key. Repository .claude/settings.json permission rules, hooks and env also do not apply in cloud threads; a cloud session started with one repository reads shared project settings, while a multi-repository session reads only enabledPlugins and extraKnownMarketplaces from each repository.

Credential boundaries change with the surface. The official Security page states that in Anthropic-hosted cloud sessions GitHub credentials are stored encrypted on Anthropic's servers and never enter the session VM; the VM holds a short-lived credential scoped to that session, and GitHub traffic goes through a proxy that attaches the GitHub credential server-side. The proxy rejects branch deletions and pushes of anything other than a branch; repository branch protection rules apply to that access, but a rule that access can bypass does not block the session. In a self-hosted environment, isolation, network egress and Git credentials are the deployer's responsibility.

Windows and WSL are another common mismatch. By default WSL reads only /etc/claude-code and does not inherit Windows HKLM or C:\Program Files\ClaudeCode policy unless wslInheritsWindowsSettings: true is deployed from an admin-level Windows source. Claude Desktop disables WSL sessions on devices where C:\Program Files\ClaudeCode\managed-settings.json exists; to enable them, set disableWslSessions to the string false or REG_DWORD 0 under HKLM\SOFTWARE\Policies\Claude (an HKCU value does not work).

## 23 local rule-model cases, and two bugs in the checker

I implemented the three layers in pure standard library Python at tmp/w53-1230/approval_model.py and ran 23 cases on CPython 3.13.14. Selected outputs:

| Layer | Case | Model output |
|---|---|---|
| Policy | first-wins selection | remote chosen, file and hkcu skipped, mode default |
| Policy | first-wins env union | {"A": "1", "B": "2"} |
| Policy | merge selection | mode default, both env vars present, HKCU excluded |
| Policy | cross-source lock allowManagedDomainsOnly | remote false + file true -> true |
| Policy | stricter lower scope | managed false + project true -> true |
| Policy | four parse states | bad file JSON refuse_startup / empty {} / bad HKCU notice_only / absent absent |
| Hook | four decisions together | deny > defer > ask > allow -> deny |
| Hook | exit code 2 | equivalent to deny |
| Hook | allow versus permissions.deny | deny; deny rules still evaluated |
| Hook | allow versus network path read | prompt; cannot skip |
| Hook | ConfigChange four sources | user_settings / project_settings blocked; policy_settings block ignored; server_managed_refresh no hook |
| Credential | gateway and auth order | gateway replaces seven levels; ANTHROPIC_API_KEY blocked at startup under forceLoginOrgUUID |

All 23 cases passed on the first run, yet **two conclusions contradicted the official text**: the first-wins branch returned the selected source's whole dict, missing per-variable env union; and the cross-source lock was only written when the key was absent, so a remote false masked a file true. Checking the checker first showed both were my model bugs, not documentation conflicts; after the fix, 23/23 agree with the official wording. Be clear about the evidence class: this reproduces documented rules, and no real Claude Code client was run locally. Verify on your own version with the checklist below.

## Troubleshooting: five documented errors and their fixes

**Error 1: Your apiKeyHelper script is failing within three attempts.** The helper errored, timed out, or printed nothing. Run the script by hand first and confirm it prints only the API key with exit code 0. If it takes over 10 seconds, the prompt bar shows a slow-helper notice; switch to a local cache or shorten the fetch chain before retrying.

**Error 2: a hook changed this call's input after auto mode reviewed it** Auto mode only: a hook returned updatedInput without permissionDecision, so the classifier reviewed the original input. Give the hook an explicit permissionDecision, or let Claude resend the changed call, in which case further updatedInput from the hook is discarded.

**Error 3: Managed settings document could not be parsed** A managed file, plist or HKLM value is not a valid JSON object, and Claude Code refuses to start rather than falling back to another valid admin source. Validate with python -m json.tool and check the top-level type, symlink target, file permissions, and whether the HKLM Settings value is a non-empty string. An empty {} file is legal.

**Error 4: [wslPolicyGate] denying WSL session (cli-file-present)** Logged in Claude Desktop's main.log when C:\Program Files\ClaudeCode\managed-settings.json triggers the default WSL session shutdown. Set disableWslSessions to false (REG_SZ) or 0 (REG_DWORD) under HKLM\SOFTWARE\Policies\Claude, never HKCU, then confirm the policy source with /status inside WSL.

**Error 5: Login reached its time limit or Login expired** The stored login expired and cannot be refreshed. Check the Sign-in ends: line with claude auth status --text (v2.1.318+ also prints expiry warnings) and run /login to renew. Unattended sessions need renewal before the earlier of the two end dates; using Claude Code does not extend a login.

## Pre-deployment checklist and layer boundaries

Do six checks in order. First, run /status on a developer machine and read the Setting sources line to see which managed source won and whether Skipped sources or Partly applied sources appear. Second, run claude doctor for dropped entries and remote fetch outcome. Third, audit live rules with /permissions, especially stricter lower-scope overrides. Fourth, test one call that should be denied and one that should be allowed, confirming both hook deny and permissions.deny actually block instead of trusting file appearance. Fifth, compare credential source and policy between a terminal session and a cloud session. Sixth, verify that HTTP hook URL allowlists ship alongside allowManaged*Only locks.

Keep the layer boundaries straight: the [permission precedence article](https://yaohehe.github.io/2026-12-27-claude-code-permission-rules-deny-beats-ask-and-al-en.html) answers how deny, ask and allow match inside one settings stack; the [sandbox fail-open article](https://yaohehe.github.io/2026-12-28-claude-code-sandbox-six-real-errors-and-fail-open--en.html) answers where the OS restricts a command after it is approved; the [computer use toolset article](https://yaohehe.github.io/2026-12-23-computer_toolset_20260801-17-members-and-batch-act-en.html) covers tool members and batch contracts; the [Claude Code versus Gemini CLI comparison](https://yaohehe.github.io/2026-10-18-gemini-cli-vs-claude-code-permissions-and-context-en.html) compares two products' permission models. This article answers only who may approve, who may veto and who fails closed across policy sources, hooks and credentials.

## FAQ

**Q: Managed settings set permissions.deny, so why does an allow in a file still get through?**

**A**: Read Setting sources in /status first. Under default first-wins, if management comes from remote settings, the whole file may be skipped; even when the file is in force, allow cannot override permissions.deny. Managed settings also let developers append to lists by default, so closing that gap requires allowManagedPermissionRulesOnly plus putting the critical deny rules in the managed source itself.

**Q: Is managedSourcesBehavior: "merge" always the safer choice?**

**A**: Not necessarily. Merge requires v2.1.242+, must be set in the highest-ranked source, and excludes HKCU; it also folds lower-ranked lists and hooks into the policy, which is why the official docs require every lower-ranked source to be administrator-controlled first. First-wins is more conservative at the cost of silently skipping lower sources.

**Q: Can a ConfigChange hook stop an administrator from editing managed settings?**

**A**: No. For policy_settings file edits the hook still fires for auditing, but decision: "block" or exit code 2 is ignored; a server-managed refresh does not fire ConfigChange at all. Blocking unauthorized edits requires file permissions and MDM delivery controls.

**Q: Why does managed-settings.json on my laptop have no effect in a cloud session?**

**A**: Anthropic-hosted cloud sessions do not read device files or MDM policy; they receive server-managed settings only. A self-hosted runner may read the managed file in its image, by default only when server-managed delivers no policy key. Repository .claude/settings.json rules and hooks also do not apply in cloud threads, and shared project settings are read only in sessions started with a single repository.

**Sources and scope**: this article checked the official Security, Settings files and precedence, Deploy managed settings, Hooks reference, Authentication, and Set up Claude Code for your organization pages paragraph by paragraph (all returned HTTP 200 on 2026-12-30). Every version threshold and error string above comes from those pages. The 23 cases are a local rule-model reproduction, not a real Claude Code client test. Setting keys evolve by version; verify against the current official pages and your machine's /status and claude doctor output before deployment. This article has no affiliate links and recommends no products.
