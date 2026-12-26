---
title: "strict Mode Keyword Boundaries: Six Real SDK Errors"
lang: en
slug: 2026-12-22-strict-mode-keyword-boundaries-six-real-sdk-errors-en
published: 2026-12-22
html_url: https://yaohehe.github.io/2026-12-22-strict-mode-keyword-boundaries-six-real-sdk-errors-en.html
kind: technical
tags: [structured outputs, JSON Schema, troubleshooting]
has_affiliate_links: false
---

This article contains no affiliate links. It is the English version of the Chinese post on the same topic and records only strict-mode keyword boundaries I reproduced locally and cross-checked against official docs and official GitHub issues.

**TL;DR**: strict mode is not one shared JSON Schema subset. I tested the same oneOf across three SDKs and got three different outcomes: OpenAI's SDK silently skips strict recursion inside inline oneOf, Anthropic's documented API returns 400, and google-genai either raises ValueError or silently turns it into an empty Schema(). extra="allow" makes the OpenAI SDK keep additionalProperties: true, and a self-referential $ref with a sibling description raises RecursionError. All six errors below include reproduction code and a fix.

*Offline strict schema triage · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Environment, Versions, and Evidence Boundaries

Every measurement below ran on Windows 11 with CPython 3.13.14, using one isolated directory tmp/sdenv with pinned versions:

- openai 3.71.0 (openai.lib._pydantic.to_strict_json_schema and private _ensure_strict_json_schema)
- anthropic 2.22.0 (local argument check in Anthropic().messages.parse)
- google-genai 3.11.0 (types.JSONSchema / types.Schema.from_json_schema)
- pydantic 2.14.4, jsonschema 4.26.0

Install and sanity-check with copy-paste commands. No API key is needed; everything below is local construction and local validation:

```
python -m pip install "openai==3.71.0" "anthropic==2.22.0" "google-genai==3.11.0" "pydantic==2.14.4" "jsonschema==4.26.0"
python -c "from openai.lib._pydantic import to_strict_json_schema; print(to_strict_json_schema.__name__)"
```

Evidence comes in three layers: **official documentation** (Anthropic "Structured outputs schema rules" and "Troubleshooting structured outputs", OpenAI "Structured model outputs"), **official repository issues** (openai/openai-python#2740, #4272, googleapis/python-genai#1807), and **local reproduction**. I made no remote model calls, so every server-side 400 is explicitly labeled as quoted from an official issue rather than measured by me. That separation follows the same rule I used in [the pydantic schema contract post](https://yaohehe.github.io/2026-12-14-pydantic-212-13-of-22-inputs-pass-only-at-runtime-en.html): separate declaration, transformation, and validation before asking who let bad data through.

## Three Vendors, Three Different Subsets

The costly assumption is that strict mode is a standardized JSON Schema profile. It is not.

Anthropic's official schema rules list supported and unsupported features verbatim. Supported: all seven basic types, enum / const, anyOf / allOf, $ref / $defs / definitions, default, nine string format values, pattern, and array minItems (only 0 and 1). Returning a 400: recursive $defs, oneOf, not, anyOf alongside type or properties, conflicting allOf, complex types inside enums, external $ref, numerical constraints (minimum, maximum, multipleOf), array constraints beyond minItems 0 or 1, and additionalProperties set to anything other than false. One line matters more than the rest: **the API accepts minLength and maxLength but does not enforce them**, so string length checks belong in your own code.

OpenAI's entry point is type: "json_schema" with strict: true inside text.format (or response_format.json_schema.strict on the older endpoint). Every object needs explicit additionalProperties: false and required covering every property. The Python SDK rewrites the schema locally via to_strict_json_schema / _ensure_strict_json_schema; its source recurses into $defs, definitions, properties, items, anyOf, allOf, and $ref nodes that carry sibling keys.

Gemini in google-genai 3.11.0 exposes two different paths: response_schema goes through types.Schema (26 fields), while response_json_schema accepts raw JSON Schema. The conversion types.Schema.from_json_schema first validates against types.JSONSchema (24 fields). Its raise_error_on_unsupported_field flag defaults to False — the main source of silent rewrites.

So the difference is not "who is stricter" but **where rejection happens**: Anthropic rejects at server grammar compilation (400), OpenAI rewrites or misses fields in the local SDK transformation, and Gemini rejects unknown keywords at Pydantic model parsing. For the upstream transformation layer that produces the schemas tested here, see [how three SDKs rewrite your Pydantic schema](https://yaohehe.github.io/2026-12-17-three-sdks-rewrite-your-pydantic-schema-before-sen-en.html); for why a valid JSON Schema document still fails to validate real data, see [eight passes that prove nothing](https://yaohehe.github.io/2026-11-19-json-schema-validation-eight-passes-that-prove-not-en.html).

## Troubleshooting: Six Real Errors and Their Fixes

Each entry gives the verbatim error, the trigger, the cause, and a copyable fix. Items marked [reproduced locally] came from this machine. Items marked [official issue quote] are server-side errors I did not trigger myself, because I hold no API credentials.

### Error 1: `additionalProperties` stays true [reproduced locally + official issue]

```
from pydantic import BaseModel, ConfigDict
from openai.lib._pydantic import to_strict_json_schema

class AllowModel(BaseModel):
    model_config = ConfigDict(extra="allow")
    field: str

print(to_strict_json_schema(AllowModel))
```

The output keeps "additionalProperties": true untouched. In openai 3.71.0, _ensure_strict_json_schema only sets False when "additionalProperties" not in json_schema; an explicit True is not overwritten. Sending that schema to the API produces the verbatim 400 quoted in openai/openai-python#2740:

```
BadRequestError: Error code: 400 - {'error': {'message': "Invalid schema for response_format 'MyClass': In context=(), 'additionalProperties' is required to be supplied and to be false.", 'type': 'invalid_request_error', 'param': 'response_format', 'code': None}}
```

Fix: switch to extra="forbid" (or the default ignore), or close every object recursively before sending:

```
def close_objects(schema):
    if isinstance(schema, dict):
        if schema.get("type") == "object":
            schema["additionalProperties"] = False
        for v in schema.values():
            close_objects(v)
    elif isinstance(schema, list):
        for v in schema:
            close_objects(v)
    return schema
```

### Error 2: self-referential `$ref` with a sibling `description` overflows the stack [reproduced locally + official issue]

```
from pydantic import BaseModel, Field
from openai.lib._pydantic import to_strict_json_schema

class Tree(BaseModel):
    child: "Tree" = Field(description="a child")

Tree.model_rebuild()
to_strict_json_schema(Tree)   # RecursionError
```

Verbatim local error: RecursionError: maximum recursion depth exceeded. In the control case, replacing Tree with next: "Node | None" = Field(default=None, description="next node") puts the $ref inside anyOf with no sibling key, and the same function returns normally.

Cause: when _ensure_strict_json_schema sees $ref plus more than one key, it resolves the target definition, overwrites matching keys with the current dict, writes the result back in place, and recurses without tracking active $ref targets. A self-reference carrying a sibling key never converges. This is the first defect recorded in openai/openai-python#4272 (still open, filed 2026-11-15). Fix: move description onto the referenced model, wrap the $ref in anyOf, or write your own expansion with a seen set before strict conversion.

### Error 3: inline `oneOf` branches are silently skipped [reproduced locally + official issue]

Calling _ensure_strict_json_schema directly on a dict with inline oneOf adds "additionalProperties": false at the root, but objects inside oneOf get neither additionalProperties: false nor a completed required array. The same happens inside prefixItems. The reason is the recursion whitelist listed above: neither oneOf nor prefixItems is traversed (openai/openai-python#4272, third defect).

Anthropic is explicit instead: oneOf is listed under "Unsupported features" and returns 400, with anyOf recommended. The same oneOf is therefore **silently under-constrained** on OpenAI's SDK side and **explicitly rejected** on Anthropic's side — the silent case is more dangerous because local checks stay green. Fix: rewrite discriminated unions as a flat anyOf structure with a discriminator field, and recursively audit every object node before sending.

### Error 4: `one_of` raises ValueError in Gemini, or silently becomes an empty Schema [reproduced locally]

```
from google.genai import types

js = {"oneOf": [{"type": "string"}, {"type": "integer"}]}
obj = types.JSONSchema.model_validate(js)
types.Schema.from_json_schema(json_schema=obj, api_option="GEMINI_API",
                              raise_error_on_unsupported_field=True)
```

Verbatim local error:

```
ValueError: JSONSchema field "one_of" is not supported by the Schema object. And the "raise_error_on_unsupported_field" argument is set to True. If you still want to convert it into the Schema object, please either remove the field "one_of" from the JSONSchema object, leave the "raise_error_on_unsupported_field" unset, or try using response_json_schema instead.
```

Remove raise_error_on_unsupported_field=True and the same line **raises nothing**, returning Schema() — an empty object with every constraint gone. types.JSONSchema has 24 fields and types.Schema has 26; the difference is one_of / unique_items on the former and example / nullable / property_ordering on the latter. The docstring states that fields not included in JSONSchema are ignored. Fix: keep raise_error_on_unsupported_field=True, or pass raw JSON Schema through response_json_schema.

### Error 5: five keywords cannot even enter `JSONSchema` [reproduced locally]

I ran ten common keywords through types.JSONSchema.model_validate. Five — multipleOf, patternProperties, propertyNames, prefixItems, unevaluatedProperties — raised ValidationError: ... Extra inputs are not permitted (50%); together with oneOf from Error 4, **60% of the cases were rejected with the strict flag on**. Verbatim example:

```
1 validation error for JSONSchema
properties.a.multipleOf
  Extra inputs are not permitted [type=extra_forbidden, input_value=0.5, input_type=float]
```

This agrees with Anthropic's documented 400 on numerical constraints, but the rejection layer is completely different: Gemini refuses at Pydantic parsing before any API call. Fix: move numeric and tuple constraints into post-decode business validation; do not rely on grammar constraints for them.

### Error 6: uppercase types fed to jsonschema raise SchemaError [reproduced locally + official issue]

from_json_schema produces enum-rendered uppercase types such as <Type.INTEGER: 'INTEGER'>. Serializing that Schema into a dict and feeding it to jsonschema 4.26.0 gives:

```
SchemaError: 'INTEGER' is not valid under any of the given schemas
On schema['properties']['a']['type']: 'INTEGER'
```

Cause: jsonschema validates against the JSON Schema metaschema, which only recognizes lowercase integer. Fix: lowercase type fields before validation, or keep the original lowercase types with response_json_schema. A related real boundary appears in googleapis/python-genai#1807: complex union types behave differently on GEMINI_API and VERTEX_AI, with the Vertex side returning 400 INVALID_ARGUMENT ... schema didn't specify the schema type field. Treat api_option as an independent variable and re-verify after switching.

### Appendix: two Anthropic errors documented verbatim

Anthropic's docs state two exact cases that I quote rather than claim as local measurements. First, after migrating from the beta output_format field to output_config.format, passing a schema dict to output_format in Python SDK v1.0+ raises TypeError; on anthropic 2.22.0 my local check gave the verbatim message ` output_format must be a type; pass a schema dict as output_config={'format': ...} instead . Second, exceeding grammar complexity returns Schema is too complex for compilation. with explicit limits of 20 strict tools per request, 24 optional parameters, 16 union-typed parameters, and a 180-second compilation timeout. On models later than Claude 5.5, a response may also end with stop_reason: "schema_enforcement_failed"`; the official instruction is to discard it and never run its tool calls.

## Where Each Keyword Is Rejected

Reordering the six errors by rejection layer is more useful for triage than reordering by vendor:

| Keyword / pattern | OpenAI SDK 3.71.0 (local) | Anthropic (official docs) | google-genai 3.11.0 (local) |
|---|---|---|---|
| additionalProperties: true | Not overwritten with extra="allow" | 400, must be false | Becomes empty Schema(type=OBJECT) |
| oneOf | Inline branches not recursed | 400, use anyOf | ValueError with strict flag, Schema() otherwise |
| multipleOf | Emitted by Pydantic, server decides | 400, numeric constraints unsupported | ValidationError, never enters JSONSchema |
| prefixItems | Inline branches not recursed | Array constraints limited to minItems 0/1 | ValidationError, never enters JSONSchema |
| pattern | Passed through | Limited regex subset | pattern field retained |
| minLength / maxLength | Passed through | Accepted but not enforced | min_length / max_length retained |
| Self-referential $ref + sibling | RecursionError | Recursive $defs returns 400 | See issue #1807 for backend differences |

Watch the silent column: Gemini's default raise_error_on_unsupported_field=False turns oneOf into an empty Schema(), OpenAI's SDK does not traverse inline oneOf / prefixItems, and Anthropic accepts minLength / maxLength without enforcing them. None of the three prints a warning that a constraint was dropped, so **downstream validation is not optional**.

## A Copyable Offline Gate

This script makes no network calls and costs no tokens. Run it after editing any model; it uses the same checks as my local probes:

```
from pydantic import BaseModel, ConfigDict
from openai.lib._pydantic import to_strict_json_schema
from google.genai import types
import jsonschema

class Draft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str

def check(model_cls):
    raw = model_cls.model_json_schema()
    oa = to_strict_json_schema(model_cls)
    assert oa.get("additionalProperties") is False, "OpenAI strict: root is open"
    for node in (oa.get("$defs") or {}).values():
        if node.get("type") == "object":
            assert node.get("additionalProperties") is False, "OpenAI strict: $defs is open"
    g = types.Schema.from_json_schema(
        json_schema=types.JSONSchema.model_validate(raw),
        raise_error_on_unsupported_field=True,
    )
    jsonschema.validate({"code": "A1"}, {"type": "object", "properties": {"code": {"type": "string"}}})
    print("Local strict gate OK:", oa.get("title"), g.type)

check(Draft)
```

If this raises RecursionError or ValidationError on your Draft, do not touch API parameters first — the failure is in the local transformation layer and switching vendors will not fix it.

## When to Switch to response_json_schema

GenerateContentConfig in google-genai 3.11.0 offers both response_schema (accepting types.Schema, a Pydantic type, or a dict) and response_json_schema (Optional[Any]). The first passes through types.Schema field filtering; the second, per the SDK docstring, accepts raw JSON Schema. Two cases justify the switch:

- Your schema uses oneOf or unique_items, which exist in JSONSchema but not in Schema, and you have confirmed the target model supports native JSON Schema.
- You share one raw JSON Schema across vendors and do not want one SDK to statically trim it first.

The trade-off is that bypassing types.Schema also bypasses its local field check; server acceptance then depends on the model and backend (again, issue #1807's GEMINI_API / VERTEX_AI split). My practice is dual-track: keep response_schema plus raise_error_on_unsupported_field=True as the default local gate, and only switch to response_json_schema when native fields are required, followed by a real request check.

## Choosing a Vendor From the Keywords

Starting from your business constraints saves more patching than writing a schema first:

- Need pattern, a limited regex subset, anyOf / allOf, and $ref reuse: Anthropic's official list is clearest, but avoid recursive $defs, oneOf, and numeric constraints, and enforce lengths yourself.
- Need Pydantic-driven models with mostly flat fields: OpenAI's to_strict_json_schema is convenient, provided you avoid extra="allow" and self-referential $ref with sibling descriptions.
- Need raw JSON Schema passthrough or both Vertex and Gemini: evaluate response_json_schema and verify api_option values separately.
- Need all three: stick to the intersection — type, properties, required, additionalProperties: false, items, enum / const, description / title, with an object root. Express optionality as ["<type>", "null"] and list every key in required; keep numeric, length, and regex constraints in post-decode validation.

Note that this section covers the layer after upstream transformation, not how Pydantic models are rewritten before they reach strict conversion.

## Eleven Checks Before Shipping

- Print and pin all four versions: openai, anthropic, google-genai, pydantic.
- Every object node (including $defs and nested items) has additionalProperties: false, and no Pydantic model uses extra="allow".
- Every object's required covers all properties; optionality uses ["<type>", "null"].
- Grep for oneOf and prefixItems; rewrite to anyOf or flat arrays and complete strict fields on inline objects.
- Grep for $ref carrying sibling keys; move the sibling onto the target definition or wrap in anyOf.
- Grep for multipleOf / minimum / maximum / minItems / maxItems / uniqueItems and move them to business validation.
- Pass raise_error_on_unsupported_field=True explicitly on the Gemini path; never leave the default False.
- Do not feed uppercase types.Schema enum values to jsonschema; lowercase them or use raw JSON Schema.
- On Anthropic use output_config, not the beta output_format dict, and parse JSON only when stop_reason == "end_turn".
- On complexity errors follow the official order: fewer strict tools, fewer optional parameters, flatter nesting, split requests — not blind retries.
- Assert "syntactically valid" and "business valid" separately: strict mode only guarantees the former.

## FAQ

**Q: Can strict mode replace business-layer validation?**

A: No. Anthropic explicitly states that minLength and maxLength are accepted but not enforced, and OpenAI's docs remind applications to validate business rules the schema cannot express. Syntactic validity and business validity are separate claims.

**Q: Why does a Pydantic schema pass local checks but get a 400 from the server?**

A: Usually one of two causes. First, local SDK transformation misses a fix, such as extra="allow" leaving additionalProperties: true (#2740) or inline oneOf not being traversed (#4272). Second, the server subset is narrower than JSON Schema on keywords like oneOf, not, or numeric constraints. Always print the final schema dict you actually send, not just the model definition.

**Q: Should raise_error_on_unsupported_field stay enabled in production?**

A: On the response_schema path, yes, and put it in CI. With the default False, oneOf silently converts into an empty Schema() with no exception or log, so the problem only appears in production.

**Q: What is the smallest intersection all three vendors accept?**

A: type, properties, required, additionalProperties: false, items, enum / const, description / title, with an object root. Write optionality as a nullable union listed in required; allowed format values differ between vendors, so treat them as annotations and validate formats yourself.

## Conclusion

The real trap in strict mode is not that one vendor rejects a keyword. It is that **rejection happens at different layers, with two silent paths and one loud one**: Gemini turns oneOf into an empty Schema(), OpenAI's SDK skips inline oneOf / prefixItems, and Anthropic waits for a server 400. Pin your versions, print the final schema dict, and keep a second validation pass — that keeps all six errors out of production.
