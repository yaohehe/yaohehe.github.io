---
title: "Claude Code Sandbox: Six Real Errors and Fail-Open Risks"
lang: en
slug: 2026-12-28-claude-code-sandbox-six-real-errors-and-fail-open--en
published: 2026-12-28
html_url: https://yaohehe.github.io/2026-12-28-claude-code-sandbox-six-real-errors-and-fail-open--en.html
kind: technical
tags: [AI Coding, Claude Code, Sandbox Security]
has_affiliate_links: false
---

*Sandbox troubleshooting order · diagram drawn from this article*

**TL;DR:** Claude Code's Bash sandbox is not "safe because the switch is on." The official documentation explicitly says it is not a security boundary. If startup dependencies are missing or the host blocks the sandbox, default behavior can fall back to running commands outside it. Test both the normal path and the failure path.

Keep one distinction in view: permission rules decide whether a command may run; the sandbox limits what it can read, write and reach once it runs. Permissions are checked first, sandboxing second. Therefore permissions.allow is not a network allowlist, and Bash sandboxing does not replace file permissions for the built-in Read, Edit and Write tools.

*Technologies referenced · icons from Simple Icons (CC0)*

## What the sandbox actually protects

As of 2026-12-28, the current official documentation describes Bash sandboxing on macOS, Linux and WSL2. Native Windows requires WSL2. Sandboxing is off until you run /sandbox and choose a mode. Linux and WSL2 need bubblewrap and socat.

By default, commands can write the directory where Claude Code was started and a temporary directory it creates. Other locations, including parts of your home directory, can fail. On the network side, Claude Code can ask before a command reaches a website or server you have not allowed. Reads are broader than writes: many files, including some credentials, remain readable unless you explicitly deny them.

Coverage is the first audit trap. Programs started by Bash, PowerShell and Monitor inherit the sandbox. Built-in Read, Edit and Write tools do not; Claude Code executes them itself, so permission rules and permission modes control them. Hooks and local MCP servers also run outside the sandbox. Treating all of these as one isolated box creates false confidence.

## Troubleshooting: six documented errors and their fixes

Every message below comes from the official troubleshooting documentation, the official runtime repository or a public issue. These are not invented "typical errors." Each entry separates the observed symptom, the documented cause and the supported remedy.

### CONNECT tunnel failed, response 403

**Symptom:** A sandboxed request returns CONNECT tunnel failed, response 403 or Connection blocked by network allowlist.

**Cause:** The host is missing from sandbox.network.allowedDomains, matches deniedDomains or a WebFetch(domain:...) deny rule, or was not included in that auto-mode command's allowed domains. In a managed environment, only an administrator may be able to add it.

**Fix:** Add the exact hostname to the narrowest relevant allowlist. Do not respond by allowing the entire network. If the proxy still refuses it, read the reason it returns. only managed settings can add it is a policy result, not a broken client; editing a user settings file will not fix it.

```
claude --version
claude doctor
```

Inspect the resolved network settings in /sandbox, then repeat one request to that single host. The troubleshooting page also recommends Ctrl+O to open the transcript viewer and read the complete failure instead of relying on a shortened final message.

### Read-only file system

**Symptom:** A write fails with Read-only file system, commonly on Linux and WSL2. macOS may report Operation not permitted.

**Cause:** The destination is outside the writable path set. Another subtle case is treating a credential directory such as ~/.aws as an ordinary output folder. The official guidance is to run that command outside Claude Code, not to grant write access to an entire credential root just to place a temporary file.

**Fix:** Print the absolute path the command attempted to write. If it is a legitimate business directory, create it and add it to sandbox.filesystem.allowWrite. If it is a protected path such as .git, handle it outside the session as documented. Do not try to cancel a protection by layering unrelated settings.

```
pwd -P
realpath ./output
```

### setting up uid map: Permission denied

**Symptom:** Ubuntu reports Ubuntu's AppArmor restriction on user namespaces stops bubblewrap here, bwrap: setting up uid map: Permission denied, or loopback: Failed RTM_NEWADDR: Operation not permitted.

**Cause:** AppArmor's user-namespace restriction blocks bubblewrap. The runtime repository has additional reports in issues #428 and #429 where bwrap, seccomp and AppArmor interact: even when a sysctl appears open, a particular host combination can still fail. One sysctl is not a universal answer.

**Fix:** Inspect the switch and installed versions, then follow the official troubleshooting page to add an AppArmor profile for /usr/bin/bwrap. Only if the profile route still fails, and you accept a host-wide temporary relaxation, use the documented sysctl command. The effect lasts until reboot.

```
sysctl kernel.apparmor_restrict_unprivileged_userns
bwrap --version
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
```

Public [issue #180](https://github.com/anthropics/sandbox-runtime/issues/180) records a related but distinct failure in an unprivileged Docker container: bwrap: Creating new namespace failed: Operation not permitted. Do not merge that container evidence with a bare-metal Ubuntu diagnosis.

### Can't mount proc on /newroot/proc

**Symptom:** Starting bubblewrap in an unprivileged container produces Can't mount proc on /newroot/proc.

**Cause:** The nested environment lacks the ability needed to mount a fresh proc filesystem. If failIfUnavailable is not enabled, the command may then continue outside the sandbox. An error message and missing isolation can therefore appear together.

**Fix:** The official page points to sandbox.enableWeakerNestedSandbox. This exposes process information the sandbox would otherwise hide, so it is a weakened mode, not a lossless repair. Evaluate what isolation the outer container already provides before distributing that setting broadly.

### Sandboxed commands can't write through your symlinked home folder

**Symptom:** You allowed ~/work, but writes still fail. Claude Code v2.1.341 and later emits this explicit warning.

**Cause:** The configured ~/ path and the real home path are different mount objects when the home directory sits behind a symlink. Adding only allow entries can miss the real target; adding allows without corresponding denies can also alter the protection scope incorrectly.

**Fix:** Find the physical home path with /bin/pwd -P. Update matching deny entries, denyRead, denyWrite, credentials and permission rules before adding real-path allow entries. Absolute real paths in permission rules use two leading slashes.

```
cd ~ && /bin/pwd -P
```

### A sandboxed command cannot reach localhost

**Symptom:** A test client inside the sandbox cannot reach a server listening on the host, sometimes with Network is unreachable.

**Cause:** On Linux and WSL2, each sandboxed command gets a separate localhost. It does not automatically mean your computer's localhost. macOS has a dedicated sandbox.network.allowLocalBinding setting, which opens every localhost port.

**Fix:** Do not copy the macOS setting onto Linux. For Linux and WSL2, the documented option is adding the precise test command to sandbox.excludedCommands. That command then runs with your full file and host access, which must be an explicit accepted exception. Prefer a controlled reachable service endpoint when possible.

## A copyable WSL2 baseline

This is a configuration shape, not a magic safe file. Replace paths and domains with your actual scope. The example deliberately avoids a wildcard that permits the whole internet.

```
{
  "sandbox": {
    "enabled": true,
    "failIfUnavailable": true,
    "allowUnsandboxedCommands": false,
    "autoAllowBashIfSandboxed": false,
    "filesystem": {
      "allowWrite": ["./work", "./output"]
    },
    "network": {
      "allowedDomains": ["github.com", "registry.npmjs.org"],
      "allowLocalBinding": false
    }
  }
}
```

Install dependencies on Linux or WSL2, then restart Claude Code so the startup check reads the new environment.

```
sudo apt update
sudo apt install -y bubblewrap socat
claude --version
claude doctor
```

Inside Claude Code, run /sandbox and make sure it does not show only Dependencies. Run /status and look for Sandbox not running. The official documentation treats both as signs that startup failed and commands may run unsandboxed. A working chat interface is not evidence of isolation.

## Fail-open is the main risk

For an ordinary command failure, you see an error. For sandbox startup failure, you may see the command succeed instead. By default, when the platform is unsupported or a dependency check fails, Claude Code runs commands without sandboxing.

Setting sandbox.failIfUnavailable to true makes a failed startup check refuse to launch. If sandboxing fails later in a session, sandboxed commands are refused, but excluded commands and commands the user types after ! remain exceptions.

allowUnsandboxedCommands: false limits Claude's escape route for retrying a failed command outside the sandbox. The two keys solve different problems: the first controls what happens when no sandbox is available; the second controls whether Claude may actively leave an available sandbox. A complete policy needs both.

Native Windows is especially easy to misread. With enabled and failIfUnavailable both true, the managed policy refuses to start on native Windows because Bash sandboxing there has only the WSL2 path. Turn off failIfUnavailable, and Bash may run directly without a sandbox. Decide whether Windows machines move to WSL2 or stay outside the mandatory policy before deploying it.

## Three managed-policy checks teams miss

First, network.allowManagedDomainsOnly: true rejects hosts outside the managed list, including hosts Claude names for an individual command in auto mode. Second, repository excludedCommands entries are ignored once that restriction or the ban on unsandboxed commands is enabled, and developers may not be notified. Required exceptions belong in managed settings. Third, denying credentials affects tools: denying ~/.ssh can make sandboxed Git over SSH fail with Permission denied (publickey).

The official managed example keeps enableWeakerNestedSandbox, enableWeakerNetworkIsolation and allowAllUnixSockets set to false. This is not decorative. The runtime README warns that on Linux, enabling nested user namespaces means denyWrite can no longer be assumed to hold against commands run beneath that setting.

## Pre-deployment verification checklist

- Record the client with claude --version. The explicit version boundary in this article is the v2.1.341 symlinked-home warning.
- On Linux or WSL2, run claude doctor, then inspect /sandbox and /status inside the session.
- Probe one write inside the workspace and one outside it. Check the resulting behavior against allowWrite rather than judging by how the JSON looks.
- Request one allowed and one unallowed domain. Confirm that the 403 comes from the network policy.
- Remove a dependency or otherwise simulate startup failure. Verify that failIfUnavailable: true refuses to start; a success-path-only test cannot validate this property.
- Inventory excludedCommands, ! commands, hooks and local MCP servers as explicit exceptions.
- Audit sensitive credential paths and environment variables separately. Do not rely on an assumption that defaults already hide everything.

## How this relates to permissions and tool execution

The [December 27 permission-rules article](https://yaohehe.github.io/2026-12-27-claude-code-permission-rules-deny-beats-ask-and-al-en.html) explains deny, ask and allow matching. This article explains the operating-system limits applied after a command receives permission to run. Neither layer replaces the other.

The [computer-use toolset article](https://yaohehe.github.io/2026-12-23-computer_toolset_20260801-17-members-and-batch-act-en.html) covers tool members and batch contracts; this one covers shell subprocess boundaries. For the higher-level product comparison, see [Claude Code and Gemini CLI](https://yaohehe.github.io/2026-10-18-gemini-cli-vs-claude-code-permissions-and-context-en.html), but do not use an older comparison as a substitute for the current sandbox documentation.

## FAQ

**Q: Does enabling the sandbox also restrict Read and Edit?**

A: Not automatically. Built-in file tools execute inside Claude Code rather than inside the Bash sandbox, so control them with permission rules and permission modes. Programs such as sed launched by a shell command enter the sandbox by default.

**Q: Why can a failure look like success and become more dangerous?**

A: Sandbox startup and command execution are separate paths. With default fail-open behavior, the command may already have run outside the sandbox. Validate failure paths, not just successful runs.

**Q: How is allowedDomains different from permissions.allow?**

A: The former limits hosts a sandboxed command can reach. The latter pre-approves tool calls. Allowing the Bash tool does not approve every network destination; configure both separately.

**Q: Should I open all of localhost?**

A: On macOS, allowLocalBinding opens every local port. On Linux and WSL2, prefer a controlled service endpoint. If you exclude a command, accept explicitly that it has your full file and host access.

**Q: Is this a real Claude Code client benchmark?**

A: No. This article cross-checks official documentation, the official runtime repository and public issues. It does not claim that Claude Code was installed and exercised on the author's machine. Repeat the checklist on your own client version and host.

## Sources and scope

- [Bash sandboxing overview](https://code.claude.com/docs/en/sandboxing): coverage, permission ordering, default reads and writes, and the warning that sandboxing is not a security boundary.
- [Troubleshoot Bash sandboxing](https://code.claude.com/docs/en/sandbox-troubleshooting): the six documented errors, causes and remedies.
- [Require Bash sandboxing for your organization](https://code.claude.com/docs/en/sandbox-admin-config): managed policy, fail-open behavior and the native-Windows branch.
- [Anthropic Sandbox Runtime README](https://github.com/anthropics/sandbox-runtime): Linux dependencies, nested namespaces and glob limitations.
- [Runtime issue #180](https://github.com/anthropics/sandbox-runtime/issues/180): namespace creation failure in an unprivileged Docker container.
- [Runtime issue #428](https://github.com/anthropics/sandbox-runtime/issues/428) and [#429](https://github.com/anthropics/sandbox-runtime/issues/429): complex bwrap, seccomp and AppArmor combinations. Check each issue for its current status.

This article contains no affiliate links and recommends no products. Configuration keys and error text can change with Claude Code releases; verify the current official pages before applying a policy.
