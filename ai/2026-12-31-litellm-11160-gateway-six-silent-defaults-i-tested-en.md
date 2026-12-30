---
title: "LiteLLM 1.116.0 Gateway: Six Silent Defaults I Tested"
lang: en
slug: 2026-12-31-litellm-11160-gateway-six-silent-defaults-i-tested-en
published: 2026-12-31
html_url: https://yaohehe.github.io/2026-12-31-litellm-11160-gateway-six-silent-defaults-i-tested-en.html
kind: technical
tags: [LiteLLM, LLM Gateway, Python]
has_affiliate_links: false
---

*Six gates where LiteLLM 1.116.0 defaults act · diagram drawn from this article*

**TL;DR**: The most expensive LiteLLM gateway mistakes are not typos in a config line; they are values that took effect without being written. I tested version 1.116.0 (released 2026-12-29) against a local fake OpenAI endpoint and reproduced six silent defaults: a 6000.0-second global request timeout, a Router that retries twice with a 5-second cooldown, drop_params operating only on the known-parameter allowlist, mock_response billing a hardcoded 10/20 tokens, two boolean parsers that disagree on the same "0", and YAML-owned keys that raise ConfigOwnedKeyError when changed at runtime. Affiliate disclosure: this is a technical methodology article with no affiliate or commission links.

*Technologies referenced · icons from Simple Icons (CC0)*

## Test setup and evidence boundary: zero credentials, one local fake endpoint

State the boundary first so nobody reads "locally tested" as "benchmarked against live provider APIs". The environment is Windows 11 10.0.26300 with CPython 3.13.14 and litellm==1.116.0 plus proxy extras installed into an isolated target directory. PyPI JSON puts that release at 2026-12-29 23:56:17 UTC with requires_python <3.16,>=3.10. Official documentation pages docs.litellm.ai/docs/proxy/config_settings, docs/routing, docs/completion/mock_requests and docs/proxy/reliability all returned HTTP 200.

I ran a fake OpenAI-compatible endpoint on 127.0.0.1 using the standard library ThreadingHTTPServer. It records every request body, can return 200, 500, or sleep 1.2 seconds, and returns a fixed usage of prompt_tokens=100, completion_tokens=200, total_tokens=300 when configured. There were zero API keys, zero real model calls and zero upstream charges. Every claim about "what actually went over the wire" comes from that local capture, not from inference.

For site-wide deduplication, I checked all 545 root HTML files in workspace/yaohehe.github.io/: litellm, self-hosted llm gateway, openrouter, dsh-go, t3code and open-code-review had zero filename or body hits. Nearby §2.2 queue entries were also ruled out: pg_wait_events already has a 2026-10-06 article, tj-actions a 2026-09-29 article, K8s PV leaks two 2026-10-02 articles, and the n8n Docker permission angle overlaps the 10-10 Task Runner piece while this machine has no Docker. Following §0 step 3, I moved to §三 blank categories and consumed §3.1 GitHub Trending candidate ④ litellm in a new decision layer: self-hosted LLM gateway configuration semantics.

## Gate 1: provider prefixes and version numbers live elsewhere

Two details can break a script on its very first line.

First, the version string. litellm.__version__ does not exist in 1.116.0: the package uses lazy __getattr__ resolution, so accessing it raises AttributeError: module 'litellm' has no attribute '__version__'. Use importlib.metadata.version("litellm"), which returns 1.116.0. This is the same deprecation pattern recorded on 11-19 for another package, just in a different library.

Second, mock_response cannot bypass provider routing. I tested model="totally-unknown-model-xyz" together with mock_response="hello" and got no fake response; instead it raised litellm.BadRequestError: LLM Provider NOT provided. Pass in the LLM provider you are trying to call. Calling litellm.get_supported_openai_params() on the same model returned None. The model name must carry an explicit provider prefix such as openai/gpt-4o-mini before the mock path builds a response.

On the other side, the bundled litellm.model_cost table holds **7,638 entries**. Its gpt-4o row includes input_cost_per_token=2.5e-06, output_cost_per_token=1e-05, max_input_tokens=128000, plus deprecation_date: 2027-01-14 and successor_model: gpt-6-luna. Those are snapshot values from the installed package, not live vendor pricing; label the snapshot date and re-check the official pricing page before relying on them.

## Gate 2: signature says None, the instance gives 2 retries and 6000 seconds

This is the most counterintuitive finding in the package. In Router.__init__, the defaults are num_retries=None, timeout=None, allowed_fails=None, cooldown_time=None, alongside fallbacks=[], routing_strategy='simple-shuffle', retry_after=0, client_ttl=3600 and enable_pre_call_checks=False. Construct an actual Router(model_list=[...]) and the instance attributes become num_retries=2, timeout=6000.0, allowed_fails=3, cooldown_time=5 and fallbacks=None.

Official source router.py line 146 states in its docstring num_retries (Optional[int]): Number of retries for failed requests. Defaults to 2. — disagreeing with the None signature. Global litellm.request_timeout is 6000.0 seconds (100 minutes) while litellm.num_retries is None. The docs/proxy/config_settings example uses allowed_fails: 3 with cooldown_time: 30, while the router.py docstring says cooldown_time ... Defaults to 1. For one cooldown value, the signature, docstring, instance and documentation example give None, 1, 5 and 30 respectively.

To make matters worse, 1.116.0 deprecates many old attributes: reading r.routing_strategy, r.allowed_fails, r.fallbacks, r.model_list or r.get_model_list() emits DeprecationWarning and points to Router.settings() or Router.registry(). Yet r.settings() returns a RustSettings object containing default_litellm_params={'timeout': None, 'max_retries': 0, 'metadata': {'caching_groups': None}} with no num_retries or timeout attributes. Inferring configuration from the signature or old attributes easily produces a false "no retries, no timeout" conclusion.

**Practical rule**: set router_settings.num_retries, router_settings.allowed_fails, router_settings.cooldown_time and litellm_settings.request_timeout explicitly; never rely on any default layer. Cross-check effective values against both Router.settings() and instance attributes.

## Gate 3: drop_params only drops known, unsupported parameters

Official docs describe drop_params as: when true, silently drop request parameters unsupported by the target provider instead of raising, also settable via LITELLM_DROP_PARAMS=true. "Unsupported" has a specific meaning in source, though — not any stray key.

I ran two paired tests against the local endpoint. First, I sent some_unsupported_param=123 to openai/gpt-4o-mini. Whether drop_params=False or True, the wire JSON keys were ['max_tokens', 'messages', 'model', 'some_unsupported_param']: the invented key passed straight through. Setting global litellm.drop_params = True did the same. In litellm/utils.py::get_optional_params(), the drop check applies only to non_default_params entries absent from supported_params and PROVIDER_UNVALIDATED_PARAMS; completely unknown custom keys travel through the special_params passthrough channel.

The second test used a parameter the allowlist actually judges: frequency_penalty=0.5 (valid for OpenAI, rejected by Anthropic) sent to anthropic/claude-3-5-haiku-20241022. With drop_params=False, it raised litellm.UnsupportedParamsError before any HTTP request, giving wire_hits = 0. With drop_params=True, one request went out (wire_hits = 1) with only ['max_tokens', 'messages', 'model'] on the wire; frequency_penalty was silently removed.

There is also a documented caller-identity exception: docs/proxy/config_settings states that when neither setting is present, unsupported params normally raise, **except requests from Claude Code and Codex drop them by default**; v1.103.0 through v1.108.x ignored false for those callers, fixed in v1.109.0. In addition, best_effort in litellm_settings is aliased to drop_params at load time (core_helpers.py::apply_best_effort_alias). The same flag therefore depends on caller identity, config section and version.

## Gate 4: timeout applies per attempt, not to the whole call

I made the local endpoint sleep 1.2 seconds, always passed timeout=0.3, and varied only the retry count:

- num_retries omitted (effective 2): **2.638 seconds**, **3 wire hits**, ending in litellm.Timeout: APITimeoutError - Request timed out.
- num_retries=0: **0.356 seconds**, **1 wire hit**, same Timeout class.
- num_retries=1: **1.052 seconds**, **2 wire hits**, same Timeout class.

The 0.3-second value bounds a single read attempt; the default two retries turn it into three attempts and nearly three seconds before the caller sees an error. This matches the semantics documented on 12-14 for requests/httpx ("5 seconds is the gap between received bytes, not total duration"), with LiteLLM adding a Router retry layer on top.

The same multiplier appears on 500 responses: with a permanently failing local endpoint, default num_retries (2) produced **3 wire requests** and 5.18 seconds per completion(); num_retries=0 produced 1 request in 0.07 seconds; num_retries=1 produced 2 requests in 2.18 seconds. Default allowed_fails=3 and cooldown_time=5 operate on Router deployment cooldown accounting and do not cap a single call to one request. For fast failure, set num_retries=0 together with a short timeout explicitly.

## Gate 5: mock_response bills a hardcoded 10/20 tokens

Cost numbers are the easiest thing to trust wrongly in unit tests. I tested two calls: one to the local fake endpoint returning usage = 100 prompt + 200 completion, and one with mock_response="hello" that made no network request.

The local response gave completion_cost() = 0.00013499999999999997 (about $0.000135), while the mock response gave 1.35e-05 (about $0.0000135) — **exactly 10 times apart**. The difference is not in the pricing formula: the mock path hardcodes Usage(completion_tokens=20, prompt_tokens=10, total_tokens=30), regardless of prompt length or reply length. Official docs/proxy/config_settings lists the same defaults as DEFAULT_MOCK_RESPONSE_COMPLETION_TOKEN_COUNT = 20 and DEFAULT_MOCK_RESPONSE_PROMPT_TOKEN_COUNT = 10, matching the local probe.

There is a subtler trap in completion_cost()'s model argument. Passing the same local response with model="gpt-4o-mini", model="gpt-4o" and model="totally-unknown-model-xyz" returned 0.000135 all three times: it prefers _hidden_params.response_cost on the response object and does not re-look-up the table using the model argument. Directly indexing litellm.model_cost["totally-unknown-model-xyz"] raises KeyError. In short, **using mock_response to validate budgets, rate limits or billing produces fake numbers unrelated to traffic**; to test pricing, have the fake endpoint return explicit usage and assert on real response fields.

## Gate 6: two boolean parsers and YAML key ownership

One package ships two boolean parsers whose failure modes point in opposite directions.

The first is litellm.get_secret_bool(), which ends in secret_managers/main.py::str_to_bool() with true_values = {"true"} and false_values = {"false"} (case-insensitive, surrounding whitespace stripped). Across 11 strings I tested, only "true" returned True and "false" returned False; "0", "1", "no", "off", "yes", "" and "maybe" all returned None, not False. Writing 0 or no in an environment switch is therefore equivalent to "unset" and falls back to the default.

The second is core_helpers.py::env_flag(), used by LITELLM_DROP_PARAMS / LITELLM_BEST_EFFORT, built on Pydantic TypeAdapter(bool) via lax_bool(). It accepts 12 values: true/false/1/0/yes/no/on/off/t/f/y/n. More importantly, on an unrecognized value such as "maybe" it logs a single warning and **treats the flag as on (True)**; only the empty string is False. The same "0" means "unset" in the first parser and explicit False in the second; the same "maybe" means "unset" in the first and True in the second.

Configuration ownership adds another silent gate. ProxyConfig splits configuration into four SettingsStore sections: general_settings, router_settings, litellm_settings and environment_variables. Once a key appears in YAML, SettingsStore.owned_by_config() is true and a runtime assignment such as st["drop_params"] = False raises ConfigOwnedKeyError: litellm_settings.drop_params is set in the config file, so the config file owns it and it cannot be changed here.. If a management API swallows that exception, the symptom looks like "changed it, nothing happened", when in fact YAML owns the key.

## Exception tree: budget errors are not under openai.APIError

Exception handling has its own default trap. I printed the MRO of ten common litellm.exceptions classes:

- BadRequestError, NotFoundError, AuthenticationError and RateLimitError use dual same-name inheritance and ultimately sit under openai.APIStatusError → openai.APIError → openai.OpenAIError.
- ContextWindowExceededError, ContentPolicyViolationError and UnsupportedParamsError inherit litellm.BadRequestError, so except openai.APIStatusError catches them.
- Timeout inherits APITimeoutError → APIConnectionError → APIError; APIConnectionError itself is **not** an APIStatusError.
- BudgetExceededError inherits directly from built-in Exception and has no relation to openai.APIError.

A blanket except openai.APIError misses budget-exceeded errors, while except openai.APIStatusError alone misses timeouts and connection errors. Gateway error classification should list litellm.BudgetExceededError and litellm.Timeout explicitly, then use openai.APIStatusError for HTTP-status failures.

## Troubleshooting: five real errors and where to look

All five messages below are verbatim from this local run, with symptom, cause and fix.

**Error 1**: AttributeError: module 'litellm' has no attribute '__version__'

Cause: 1.116.0's lazy attribute table has no __version__. Fix: use importlib.metadata.version("litellm") and pin litellm==1.116.0 in CI dependency declarations.

**Error 2**: litellm.BadRequestError: LLM Provider NOT provided. Pass in the LLM provider you are trying to call.

Cause: the model name lacks a provider prefix; routing runs before mock_response is considered. Fix: write openai/gpt-4o-mini or anthropic/claude-3-5-haiku-20241022; for an unknown provider, litellm.get_supported_openai_params() returning None works as a pre-check.

**Error 3**: litellm.UnsupportedParamsError: anthropic does not support parameters: ['frequency_penalty'], for model=claude-3-5-haiku-20241022. ... set litellm.drop_params=True

Cause: known OpenAI parameters unsupported by the target provider are rejected before HTTP is issued by default. Fix: set litellm_settings.drop_params: true or LITELLM_DROP_PARAMS=true when compatibility is required; remember this only covers the known-parameter allowlist, not arbitrary custom keys.

**Error 4**: litellm.Timeout: APITimeoutError - Request timed out.

Cause: a single timeout=0.3 combined with default num_retries=2 produced three attempts and about 2.6 seconds. Fix: pass num_retries=0 if the total budget is 0.3 seconds; configure allowed_fails and cooldown_time explicitly for deployment-level degradation.

**Error 5**: ConfigOwnedKeyError: litellm_settings.drop_params is set in the config file, so the config file owns it and it cannot be changed here.

Cause: the YAML key is owned by the configuration file and runtime writes are rejected. Fix: edit YAML and reload, or remove the key from YAML before letting the database or runtime own it.

## Pre-deployment checklist

Compress the six gates into a checklist to run in staging before production:

- Record the exact version with importlib.metadata.version("litellm"); never read __version__.
- Give every model_list entry's litellm_params.model an explicit provider prefix so mock and real calls follow the same branch.
- Set router_settings.num_retries, allowed_fails, cooldown_time and litellm_settings.request_timeout explicitly, and log effective instance values at startup rather than signature defaults.
- When enabling drop_params for multi-provider compatibility, verify with a local fake endpoint that known params are dropped while custom keys still pass through.
- Never rely on mock_response defaults in cost, budget or quota tests; use a local fake endpoint with controlled usage.
- Write only true or false in boolean environment switches; a typo in LITELLM_DROP_PARAMS is treated as on, so add a startup warning.
- Handle litellm.BudgetExceededError and litellm.Timeout explicitly instead of relying on openai.APIError alone.

## FAQ

**Q:** Is LiteLLM's num_retries 0, None or 2?

**A:** All three appear at different layers: Router.__init__ signature is None, the router.py docstring and effective instance value are 2, and global litellm.num_retries is None. Trust the effective instance value and set router_settings.num_retries explicitly in production.

**Q:** Why are custom parameters still sent upstream after litellm.drop_params=True?

**A:** get_optional_params() only handles known OpenAI parameters that the target provider does not support. Completely unknown custom keys go through the special_params passthrough channel and are unaffected. Strip them at the call site or list them explicitly in additional_drop_params.

**Q:** Why does a budget test using mock_response never go over budget?

**A:** The mock path fixes usage at 10 prompt + 20 completion, unrelated to real message length, and completion_cost() reads the response_cost computed from those fake tokens. Use a local fake endpoint with controlled usage instead.

**Q:** Why did changing drop_params in the admin UI have no effect?

**A:** If the key is defined in YAML under litellm_settings, SettingsStore considers the config file its owner and runtime writes raise ConfigOwnedKeyError. Change the YAML and reload before the new value takes effect.

## Conclusion

LiteLLM collapses multi-provider protocol differences behind one interface, but the cost is that "defaults" are scattered across global modules, Router instances, RustSettings, YAML SettingsStore and two boolean parsers, with signatures that do not always match effective values. The most useful output of my tests was not a single number but a verification method: inspect real wire bytes through a local fake OpenAI endpoint, read instance attributes rather than function signatures, and replace mock usage with controlled usage when checking cost. The same method carries over to gateway and middleware configuration audits more broadly.

Further reading on the same defaults-and-semantics thread: [Six Defaults in requests and httpx](https://yaohehe.github.io/2026-12-14-requests-and-httpx-ship-six-defaults-you-never-wro-en.html), [Eight Cases JSON Schema Validation Lets Pass](https://yaohehe.github.io/2026-11-19-json-schema-validation-eight-passes-that-prove-not-en.html), and [Prompt Caching Pricing and Breakpoint Placement](https://yaohehe.github.io/2026-12-22-prompt-caching-125x-write-01x-read-where-to-cache-en.html).
