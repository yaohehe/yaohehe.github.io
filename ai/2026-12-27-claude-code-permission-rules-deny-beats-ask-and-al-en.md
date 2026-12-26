---
title: "Claude Code Permission Rules: Deny Beats Ask and Allow"
lang: en
slug: 2026-12-27-claude-code-permission-rules-deny-beats-ask-and-al-en
published: 2026-12-27
html_url: https://yaohehe.github.io/2026-12-27-claude-code-permission-rules-deny-beats-ask-and-al-en.html
kind: technical
tags: [Claude Code, Permissions, AI Agent Safety]
has_affiliate_links: true
---

The most common mistake when configuring an AI coding agent is treating a mode as a rule: assuming bypassPermissions disables every check, or assuming a more specific allow command can carve an exception out of a deny rule. On 2026-12-27 I read Claude Code's official Permissions, Permission modes, and Settings files and precedence pages line by line, then wrote a minimal rule simulator in the Python standard library and turned the documented decision order into 15 executable cases (12/15 on the first run, 15/15 — 100% agreement with the documented model — after fixes). This article contains no [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links or commission promotion. Every claim traces back to the official docs or to the locally reproducible simulator; to be explicit about the boundary, the simulator reproduces the documented rule model, and no Claude Code binary is installed on this machine, so this is not black-box testing of the real client.

*流程示意 · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Two layers: mode baseline is not rule precedence

The docs separate permissions into two layers. A **permission mode** sets the default action when no rule matches; **permission rules** (allow, ask, deny) sit on top of that baseline to pre-approve, prompt for, or block specific calls. The original plan described four modes — default, acceptEdits, plan, bypassPermissions — but the current official page lists six, so the plan assumption was falsified by the primary source. Here are all six:

| Mode | Official summary | Relation to rules |
|---|---|---|
| default (labeled Manual in the CLI) | Prompts before most edits, shell commands, and network requests | Most common baseline; matching rules take priority |
| acceptEdits | Automatically accepts file edits and common filesystem commands such as mkdir, touch, mv, cp in working and additionalDirectories | Relaxes the baseline only; deny and ask still apply |
| plan | Reads files and runs shell commands to explore, as the session allows | Conservative baseline; does not reorder rules |
| auto | Runs without routine prompts; a background classifier checks actions against your request | The classifier has its own fixed decision order with exceptions |
| dontAsk | Auto-denies every call that would otherwise prompt | Turns ask results into denials; allow still approves |
| bypassPermissions | Skips permission prompts except for actions no mode auto-approves | allow has no effect; deny and explicit ask remain |

One claim is especially easy to get wrong: "bypassPermissions skips all checks." The official wording is Skips permission prompts, except for the actions no mode auto-approves, alongside Deny rules block in every mode, including bypassPermissions and Allow rules have no effect in bypassPermissions. The mode turns off prompts and the speed-up from allow rules, not the security boundary itself.

## Tier order: deny before ask, ask before allow

The Permissions page states it without ambiguity: Rules are evaluated in order: deny, then ask, then allow. The first match in that order determines the outcome, and rule specificity doesn't change the order. Decisions follow tier, not "which rule is more specific":

- A broad deny beats a narrow allow: when Bash(aws *) matches aws s3 ls, even a matching Bash(aws s3 ls) allow rule still denies. The docs put it bluntly: an allow rule can't carve an exception out of a deny rule.
- A broad ask beats a narrow allow: Bash(git push *) and Bash(git push origin main) both match git push origin main, and the result is still a prompt.
- Within a tier, the first match decides; specificity never reorders tiers.

That contradicts the "most specific rule wins" intuition from many configuration guides. To make a command prompt-free without weakening a deny, narrow the deny's match surface (for example, tighten Bash(git push *) to Bash(git push origin *)), or use allow for non-conflicting commands. A longer allow rule cannot override an existing deny.

## Bare tool names versus scoped rules: one pair of parentheses changes context

Rules follow Tool or Tool(specifier), and their deny semantics differ:

- **Bare-name deny** such as Bash or Bash(*): removes the whole tool from Claude's context. The official text says it removes the tool from Claude's context entirely, and adding such a rule mid-session takes effect from the next tool call. Bash(*) is equivalent to bare Bash as a deny rule.
- **Scoped deny** such as Bash(rm *): the tool stays in context and only matching calls are blocked.
- **EndConversation exception**: bare-name removal applies to every tool except EndConversation. While Claude still has at least one other tool it can call, a deny rule cannot remove it, and an ask rule never prompts for it.
- **Canonical names, not UI labels**: the transcript and approval card may show "Stop Task" while the canonical name is TaskStop. A rule written as Stop Task does not match and triggers a startup warning.

The bare versus (*) distinction also matters on the allow side. The docs state that Edit(*), Write(*), and NotebookEdit(*) pre-approve only within the working directories; to pre-approve paths outside them, use the bare tool name such as Edit or Read. They also warn against relying on a file tool's (*) allow rule to keep the tool inside the working directories: versions before v2.1.317 treated (*) as the bare name, and later versions can too if the working-directory limit is turned off. Real directory boundaries come from permissions.blockReadsOutsideWorkingDirectories and permissions.blockWritesOutsideWorkingDirectories.

## Wildcards and subcommands: where the star sits defines the blast radius

In Bash rules, * matches any text including spaces, and a rule without * matches one exact command. The subtle part: Claude Code matches everything before the first * literally, so the program-plus-subcommand prefix sets the boundary.

| Rule | Matches | Does not match |
|---|---|---|
| Bash(npm run build) | npm run build | npm run build --watch |
| Bash(git log * main) | git log --oneline main, git log -5 main | git log main, git push origin main |
| Bash(git *) | every git command | non-git commands |
| Bash(* --version) | node --version | node |

A rule like Bash(git * main) puts the star before the subcommand and produces a startup warning, because the git prefix does not constrain the actual action. Parameter rules in the form Tool(param:value) apply only to deny and ask, and only to direct scalar fields (string, number, Boolean) of the tool input, such as Agent(model:opus) or Bash(run_in_background:true). A parameter the model omits is never matched, so Agent(model:*) does not hit a call that leaves model unset. For MCP tools, parameter names and values ignore case, any matching list element counts, and an object matches directly. Primary content fields — command for Bash, file_path for Read/Edit/Write, path for Grep/Glob, url for WebFetch — are explicitly rejected; Bash(command:rm *) is ignored with a startup warning because compound commands would bypass it.

## Crossing modes and rules: 15 simulator cases

I wrote a roughly 100-line tmp/w53-perm/sim.py using only the Python standard library. It implements just the documented decision order, bare-name removal, wildcard matching, parameter rules, and mode baselines, then runs 15 calls through it. Treat the table as a check on the internal consistency of the documented model, not as a measurement of the Claude Code binary:

| Case | Call and rules | Expected | Got |
|---|---|---|---|
| C1 | aws s3 ls; deny Bash(aws *) + allow Bash(aws s3 ls) | deny | deny |
| C2 | git push origin main; ask Bash(git push *) + exact allow | ask | ask |
| C3 | ls; bare deny Bash + allow Bash(ls) | tool_removed | tool_removed |
| C4 | ls; deny Bash(rm *) | ask | ask |
| C5 | echo hi; deny Bash(*) | tool_removed | tool_removed |
| C6 | git log --oneline main; allow Bash(git log * main) | allow | allow |
| C7 | git log main; allow Bash(git log * main) | ask | ask |
| C8 | npm run build; dontAsk + ask Bash(npm run *) | deny | deny |
| C9 | git push origin main; bypassPermissions + deny Bash(git push *) | deny | deny |
| C10 | git push origin main; bypassPermissions + ask Bash(git push *) | ask | ask |
| C11 | Read ./.env; bypassPermissions + allow Read(./.env) | allow | allow (allow is inert) |
| C12 | EndConversation; bare deny EndConversation | ask | ask |
| C13 | In-workdir Edit; acceptEdits with no rules | allow | allow |
| C14 | MCP create_pull_request(repo=Acme-Private/Secret); deny acme-private* | deny | deny |
| C15 | Agent with no model; deny Agent(model:*) | ask | ask |

Two crossings deserve attention. Under bypassPermissions, C9 is still blocked by deny and C10 still prompts via ask, while C11's allow becomes irrelevant — exactly matching the docs' statement that allow has no effect in this mode. Second, dontAsk only converts the ask tier into denial (C8); it does not revoke calls already approved by allow.

## Settings scope merging: scalars take the highest level, rule lists accumulate

The Settings page ranks sources from highest to lowest: managed settings (managed-settings.json, MDM, server-managed), command line --settings, project local .claude/settings.local.json, shared project .claude/settings.json, and user ~/.claude/settings.json. A scalar key such as permissions.defaultMode comes from the highest level that sets it. List keys such as permissions.allow, ask, and deny **merge instead of overriding**, so each file can append entries without deleting rules elsewhere. This is why the Settings page has a dedicated troubleshooting entry, "Permission rules combine differently than you expected": an allow rule saved by clicking "Yes, and don't ask again" locally still gets stopped by an ask rule from a project or managed file, because merged allow rules still rank below ask.

Two practical details sit outside the ordering. Folder trust gates allow rules, additionalDirectories, and most env values until each teammate trusts the folder, while deny and ask rules apply immediately. And approvals land in different places: in the CLI, "Yes, and don't ask again" saves a rule to .claude/settings.local.json at the git repository root (resolved through worktrees to the main checkout), whereas **file-modification approvals are not saved to a rules file** and last only until the session ends. Use /status to see which sources loaded and /permissions to see which file each rule came from; changes apply from the next tool call.

## First simulator run: 12/15, and three bugs in the checker

The first run scored 12/15 (80%). None of the three failures disproved the official docs; all three were in my simulator or test data. Following "suspect the checker first":

- **C5**: Bash(*) was parsed as a scoped glob instead of a bare-name equivalent, skipping the tool-removal branch and returning deny. Fix: normalize spec == "*" to bare in the parser.
- **C10**: the test call was git push, which cannot match Bash(git push *) because the star position needs at least one character; execution fell through to the bypassPermissions baseline. Fix: change the call to git push origin main.
- **C12**: only the bare-name removal branch exempted EndConversation; the deny tier still matched it, missing the rule that deny and ask do not apply while another tool remains.

I also fixed a self-check heuristic: my first warning detector looked for a star before the first space and missed Bash(git * main). Checking the first two tokens instead returns True for Bash(git * main) and False for Bash(git log * main), matching both official examples. The corrected run is 15/15 (100%). The point of this exercise is not to prove the simulator equals the real client, but to stop a checker bug from being published as a product conclusion.

## Real startup warnings and troubleshooting

These are verbatim startup warnings and errors from the official docs, each tied to a concrete configuration mistake and fix:

- **Malformed Tool(content) rule**: Invalid permission rule "Bash(ls) x" was skipped: Malformed Tool(content) rule. Rules take the form Tool or Tool(content) and must end at the closing ")"; parentheses inside the content are literal. Trailing text means the closing parenthesis is not the end. Fix: remove  x and write Bash(ls); after a non-interactive -p run that ignored a setting, use claude doctor to see what was dropped.
- **Primary content field parameter rule ignored**: A rule like Bash(command:rm *) would be bypassable by a compound command, so Claude Code ignores it and emits a startup warning. Fix: use content wildcards Bash(rm *), paths Read(./path), or domains WebFetch(domain:host).
- **UI label instead of canonical name**: The label shown for a tool in the transcript and permission dialog can differ from its canonical name, typically "Stop Task" versus TaskStop. Fix: write rules using canonical names from the tools reference; bad deny and ask rules trigger a startup warning.
- **Redundant Read(*) rule**: startup notice your Read(*) rule adds nothing to Read's default. Fix: delete the rule; to confine reads to working directories, set permissions.blockReadsOutsideWorkingDirectories instead.

Three non-error boundaries also make rules appear ineffective: in auto mode, writes to protected paths and shell commands carrying per-command allowed domains route to the classifier even when an allow rule matches; AskUserQuestion and MCP tools marked requiresUserInteraction are never auto-approved in any mode; and auto mode pauses back to normal prompts after 3 blocks in a row or 20 total.

## A workable config template and verification steps

A minimal configuration tightens dangerous actions, pre-approves common read-only commands, and explicitly turns off bypass paths:

```
{
  "permissions": {
    "allow": ["Bash(npm run lint)", "Bash(git log * main)"],
    "ask": ["Bash(git push *)"],
    "deny": ["Bash(rm -rf *)", "Read(./.env)", "Read(./.env.*)"],
    "disableBypassPermissionsMode": "disable",
    "disableAutoMode": "disable"
  }
}
```

Setting disableBypassPermissionsMode and disableAutoMode to "disable" belongs in managed settings so lower scopes cannot override them; permissions.denyInsteadOfPrompting set to true suits unattended sessions by refusing calls that would wait on a prompt. Verify in three steps: /status for loaded sources and managed settings, /permissions for which file each allow/ask/deny rule came from, and claude doctor after a -p run to catch skipped or dropped settings. Edits take effect on the next tool call without restarting the session.

## How this differs from related articles

Three earlier articles on this site answer different questions: [Gemini CLI 0.6.4 vs Claude Code 2.1.302 permissions and context](https://yaohehe.github.io/2026-10-18-gemini-cli-vs-claude-code-permissions-and-context-en.html) compares two products, while this article dissects rule matching and priority inside one product; [the 17 members and batch actions of computer_toolset_20260801](https://yaohehe.github.io/2026-12-23-computer_toolset_20260801-17-members-and-batch-act-en.html) covers toolset membership and batch execution order, while this article covers who approves and who is blocked; [eight passes that prove nothing in JSON Schema validation](https://yaohehe.github.io/2026-11-19-json-schema-validation-eight-passes-that-prove-not-en.html) is about a declarative validator, while this is a runtime call gate. For checking command arguments against operating-system quoting rules, see [seven silent rewrites in Windows command-line arguments](https://yaohehe.github.io/2026-12-26-windows-command-line-arguments-seven-silent-rewrit-en.html).

## FAQ

**Q: Can a more specific allow rule override a deny rule?**

**A:** No. The official evaluation order is deny, then ask, then allow; the first matching tier decides, and specificity does not change the order. To approve a call, narrow the deny rule's match surface instead.

**Q: Does bypassPermissions mean completely unrestricted?**

**A:** No. allow rules have no effect in this mode, while deny rules and explicit ask rules still apply, and interactive tools such as AskUserQuestion plus protected-path writes still trigger checks.

**Q: Why do I still get prompted after choosing "don't ask again" locally?**

**A:** That choice saves an allow rule. Allow rules merge across user, project, and managed scopes but still rank below ask and deny; use /permissions to see which file supplied the blocking rule.

**Q: Why does Bash(git * main) produce a startup warning?**

**A:** Everything before the first star is a literal prefix, and here the star sits before the subcommand, so git does not constrain the actual action. Place the star after the subcommand, as in Bash(git log * main).
