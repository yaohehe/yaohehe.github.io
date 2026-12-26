---
title: "Three SDKs Rewrite Your Pydantic Schema Before Sending"
lang: en
slug: 2026-12-17-three-sdks-rewrite-your-pydantic-schema-before-sen-en
published: 2026-12-17
html_url: https://yaohehe.github.io/2026-12-17-three-sdks-rewrite-your-pydantic-schema-before-sen-en.html
kind: technical
tags: [pydantic, JSON Schema, structured outputs]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-17-pydantic-schema-sdk.html
---

The JSON Schema that Model.model_json_schema() prints is often not the one the SDK sends. Between the two sits a local transform function: it rewrites the schema before any request leaves the machine. Some add keys, some delete keywords, and one of them throws before the network is even touched.

In an earlier piece I measured how far the [pydantic 2.12 schema contract drifts from runtime validation](https://yaohehe.github.io/2026-12-14-pydantic-212-13-of-22-inputs-pass-only-at-runtime-en.html); before that, [eight passes in a JSON Schema validator](https://yaohehe.github.io/2026-11-19-json-schema-validation-eight-passes-that-prove-not-en.html) measured whether an assertion actually runs when the validator says pass. This article moves one step earlier: **what your schema becomes after the SDK has edited it, before it is sent**.

I tested 13 pydantic models, ran each through the local transform of three SDKs, and used jsonschema 4.26.0 to validate the same payloads against both the original and the transformed schemas. The environment was Windows 11 10.0.26300, CPython 3.13.14, pydantic 2.14.4, openai 3.71.0, anthropic 2.22.0 and google-genai 3.11.0. There were no API credentials and not a single real request was sent: everything measured here is the local state before sending, not the quality of model output.

One boundary up front: of the three vendor doc sites I could only retrieve Anthropic's (the full text in docs.anthropic.com llms-full.txt). platform.openai.com and developers.openai.com returned 403 on this machine, ai.google.dev returned 000, so for OpenAI and Gemini I quote only the docstrings and source shipped in the SDK distributions, and I do not invent a whitelist on their behalf.

**TL;DR**: ① All three SDKs rewrite the schema before sending, but differently. OpenAI only adds or rewrites (it fills in additionalProperties, rewrites required to every property, and strips only null defaults). Anthropic keeps a keyword whitelist and moves everything else into the description as {...} prose. Gemini targets an OpenAPI 3.0 subset and throws on 5 of the 13 models locally. ② After Anthropic moves constraints away, jsonschema returns PASS on out-of-range payloads, yet the SDK's parse_text still raises ValidationError through pydantic — the constraint moved from the server to the client. ③ Anthropic turns dict[str, int] into an object with empty properties and additionalProperties false, so a valid payload is rejected; the official docs tell you to use an array of key/value pairs instead. ④ Gemini accepts an IntEnum class directly (as a string enum) but raises ValidationError when the same enum is a BaseModel field; for a recursive model the expanded children.items becomes an empty schema {}, so any child type passes. ⑤ OpenAI writes fields with defaults into required, so a payload that omits defaults fails the strict schema; a list of models only gets its $defs filled in when you pass TypeAdapter(list[Item]).

*Three local transform paths for one schema · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## 1. Three transform paths and their entry points

None of this rewriting happens in a black box on the server. Each SDK ships a plain function you can call:

| Vendor | Entry point | What it does inside |
|---|---|---|
| OpenAI | openai.lib._pydantic.to_strict_json_schema(model) | runs _ensure_strict_json_schema(schema, path=(), root=schema) over model_json_schema() |
| Anthropic | anthropic.lib._parse._transform.transform_schema(schema) | called by to_json_output_format() inside parse(), producing {"type": "json_schema", "schema": ...} |
| Gemini | google.genai._transformers.t_schema(client, origin) | model_json_schema(), then process_schema(), then types.Schema.model_validate() |

Anthropic's official documentation spells the steps out (the "How SDK transformation works" section of the structured outputs page): remove unsupported constraints such as minimum, maximum, minLength, maxLength; add each unsupported constraint to the field's description as {minimum: 100}; add additionalProperties: false to all objects; filter string formats to the supported list; and finally, if the helper validates responses, validate against your original schema and all its constraints. The page summarises it in one line: **Claude receives a simplified schema, but a helper that validates responses still enforces every constraint in your code.**

OpenAI's official wording is a single sentence in the SDK field description: Only a subset of JSON Schema is supported when strict is true. (openai/types/shared/response_format_json_schema.py). Which subset, the doc site could not tell me from this machine, so everything about OpenAI below is measured from SDK source rather than paraphrased from docs.

Gemini's Schema model says it Represents a select subset of an OpenAPI 3.0 schema object; at the same time a newer comment in types.py notes that JSON Schema is now natively supported by both Gemini platforms and recommends passing response_json_schema directly. So the SDK carries two roads at once: the old Schema subset and the new native JSON Schema. This article measures the old road, response_schema.

## 2. Setup: 13 models, checked vendor by vendor

The 13 models cover what people actually write: MDefault with defaults, MPlainNested with $defs, the string enum MEnumStr, IntEnum and integer Literal (MEnumInt, MLitInt), four constraint families in MConstraints, uuid and date-time formats in MFormat, dict[str, int] in MDict, extra="forbid" in MExtraForbid, the self-referencing MRecursive, the pair MTuple, the union MUnion, and MArrayBound with min/max items.

Two steps per model: first compare the transform output with the source schema key by key and record rewritten or raised; then validate the same payloads with jsonschema 4.26.0 to see whether the constraint still exists. The 13 results:

| Model | OpenAI | Anthropic | Gemini |
|---|---|---|---|
| MDefault | rewritten | rewritten | rewritten |
| MPlainNested | rewritten | rewritten | rewritten |
| MEnumStr | rewritten | rewritten | rewritten |
| MEnumInt | rewritten | rewritten | **raised** |
| MLitInt | rewritten | rewritten | **raised** |
| MConstraints | rewritten | rewritten | **raised** |
| MFormat | rewritten | rewritten | rewritten |
| MDict | rewritten | rewritten | **raised** |
| MExtraForbid | unchanged | unchanged | rewritten |
| MRecursive | rewritten | rewritten | rewritten |
| MTuple | rewritten | rewritten | **raised** |
| MUnion | rewritten | rewritten | rewritten |
| MArrayBound | rewritten | rewritten | rewritten |

The tally: OpenAI and Anthropic raised 0 times and rewrote 12 models each (the only unchanged one is MExtraForbid, which already declared extra="forbid"). Gemini raised on 5 of 13, or 38.5%. That is not an exotic corner; the failures land on the most ordinary things: a range constraint, a tuple, an IntEnum enum.

## 3. OpenAI: required becomes every field, only null defaults are stripped

MDefault declares a: int, b: str = "x", c: int | None = None, and the source schema has required: ["a"]. After to_strict_json_schema:

```
{
 "properties": {
  "a": {"title": "A", "type": "integer"},
  "b": {"default": "x", "title": "B", "type": "string"},
  "c": {"anyOf": [{"type": "integer"}, {"type": "null"}], "title": "C"}
 },
 "required": ["a", "b", "c"],
 "title": "MDefault",
 "type": "object",
 "additionalProperties": false
}
```

Three changes: required goes from ["a"] to ["a", "b", "c"]; the "default": null on c is removed; the object gains "additionalProperties": false. But the "default": "x" on b stays, because the source comment says strip None defaults, so only null is affected.

The consequence shows up the moment jsonschema runs: the payload {"a": 1} passes the source schema (b and c have defaults) and fails the transformed schema with 'b' is a required property. MRecursive behaves the same way: children has default: [], so required becomes ["value", "children"], and the root $ref is unravelled and inlined while the $defs entry for MRecursive is still there.

The same rule applies to nested models. Give a field a description, addr: Addr = Field(description="shipping address"), and the $ref now has a sibling key; the SDK inlines all of Addr into properties.addr, while the $defs.Addr copy stays at the root unused. That is a literal reading of the comment in the source: we can't use $refs if there are also other properties defined.

One entry-point difference worth knowing: passing a model directly and passing TypeAdapter(list[Item]) do not produce the same structure. The latter adds $defs.Item plus items.$ref, and writes qty (default 1) into required: ["sku", "qty"] as well.

## 4. Anthropic: constraints are not lost, they become prose in the description

Each of the four fields in MConstraints carries a constraint, and the source schema uses the standard minimum, maximum, minLength, maxLength, pattern and multipleOf. After transform_schema, none of them sits at a keyword position any more; each is appended to the description:

| Field | Source schema | After Anthropic transform |
|---|---|---|
| count | minimum: 1, maximum: 10 | description: "{maximum: 10, minimum: 1}" |
| title | minLength: 2, maxLength: 8 | description: "{maxLength: 8, minLength: 2}" |
| code | pattern: ^\d{3}$ | description: "{pattern: ^\d{3}$}" |
| ratio | multipleOf: 0.01 | description: "{multipleOf: 0.01}" |

If the field already had a description, the two are joined with a blank line: "stock count\n\n{maximum: 5, minimum: 1}". String formats go through a whitelist (date-time, time, date, duration, email, hostname, uri, ipv4, ipv6, uuid, ten in total); a format outside it such as credit-card is pushed into the description too. enum keeps only primitive values (strings and integers survive, but the type key is dropped).

Arrays have a finer rule: minItems only accepts 0 and 1. In MArrayBound, minItems: 1 survives while maxItems: 3 moves into the description as {maxItems: 3}. For the pair, prefixItems turns into the string "{maxItems: 2, prefixItems: [{'type': 'integer'}, {'type': 'string'}], minItems: 2}", and the item constraints of that array are gone.

So do the constraints still hold? Validating out-of-range payloads against the transformed schema with jsonschema gives this:

| Violating payload | Source schema | After Anthropic transform | SDK parse_text |
|---|---|---|---|
| count=0 (below minimum 1) | FAIL | **PASS** | raises ValidationError |
| title of 11 chars (over maxLength 8) | FAIL | **PASS** | - |
| code="12a" (pattern mismatch) | FAIL | **PASS** | - |
| tags with 5 items (over maxItems 3) | FAIL | **PASS** | - |
| pair=["s", 7] (member types swapped) | FAIL | **PASS** | - |
| extra key extra_key | FAIL | FAIL | - |

In other words: **the schema the server sees can no longer block out-of-range values, but parse_text on the client still validates with pydantic after the response arrives, so the bad value raises locally**. Running parse_text('{"count": 0, ...}', MConstraints) raises:

```
pydantic_core._pydantic_core.ValidationError
1 validation error for MConstraints
count
  Input should be greater than or equal to 1 [type=greater_than_equal, input_value=0, input_type=int]
```

So this is not a silent wrong value; it is a constraint that moved from the server to the client. The model may emit a 0 first, and your program crashes at parse time. With the SDK helper there is that safety net; if you pass a raw dict straight into output_config.format, the net is gone.

Also, additionalProperties: false is added to every object unconditionally (12 of 13 rewritten, and every object that was built carries false). Testing a stray key extra_key: pydantic ignores extra fields by default so it passes, while both the Anthropic and OpenAI transformed schemas fail.

## 5. An Anthropic side effect: a dict becomes an empty object

MDict has one field, scores: dict[str, int]. After the transform it becomes:

```
"scores": {"type": "object", "title": "Scores", "properties": {}, "additionalProperties": false}
```

additionalProperties used to be {"type": "integer"}; the SDK deletes it and replaces it with false. So any normal dictionary payload, {"scores": {"math": 90}}, fails the transformed schema with Additional properties are not allowed ('math' was unexpected): valid data rejected by your own schema.

This is by design, not a bug. Anthropic's "Objects with arbitrary keys" section explains that because additionalProperties must be false, Claude can only return the keys you list; and "A map, dictionary, or record type lists no keys, so the Python and TypeScript SDKs send it as an object with empty properties". The page names Pydantic's dict fields and suggests a nested model instead. To keep arbitrary keys, the official answer is an array of objects with fixed key and value fields.

The runtime emptiness of declared types was measured before in [TypedDict is just a dict: three declarations, 26 cases](https://yaohehe.github.io/2026-12-02-typeddict-is-just-a-dict-three-declarations-26-cas-en.html); this section measures the other side: a declaration that holds locally and then gets narrowed into a smaller object by the SDK's transform layer.

## 6. Gemini: 5 of 13 models fail on this machine

On Gemini the outcome is not a rewrite but an exception. The types.Schema model is configured with extra='forbid' (the BaseModel.model_config in _common.py), so any key outside the Schema field table becomes a pydantic ValidationError. The five failures fall into three groups:

| Model | Trigger | Exception |
|---|---|---|
| MConstraints | multipleOf | ValidationError, extra_forbidden |
| MTuple | prefixItems | ValidationError, extra_forbidden |
| MEnumInt | enum: [1, 2] | ValidationError, string_type |
| MLitInt | enum: [1, 2] | ValidationError, string_type |
| MDict | additionalProperties: {"type": "integer"} | ValueError (Developer API mode only) |

The first two are gaps in the field table: Schema has minimum, maximum, minLength, maxLength and pattern, but no multipleOf and no prefixItems. The third is more interesting: Schema.enum is typed list[str], so integer enums are rejected outright.

Inside that sits a contradiction: the same IntEnum succeeds when passed directly. t_schema(client, Level) returns {'enum': ['1', '2'], 'title': 'Level', 'type': STRING} because the SDK goes through _process_enum, which stringifies integer values. But as a BaseModel field (MLevel.level: Level) it goes through model_json_schema() instead, the enum still holds integers, and ValidationError is raised. **Same enum: the class passes, the field fails.**

The fourth group depends on the mode. For the same dict[str, int], genai.Client(api_key=...) (Developer API, vertexai is False) makes t_schema raise ValueError, while genai.Client(vertexai=True, project=..., location=...) lets additionalProperties: {"type": "integer"} through unchanged. The SDK's other road, types.Schema.from_json_schema(), fails at the same place: the JSONSchema model itself has no multipleOf or prefixItems field.

## 7. Gemini's other three rewrites: $ref expansion, nullable, uppercase types

The eight survivors are not sent untouched either.

**$ref expansion.** MPlainNested declares addr as {"$ref": "#/$defs/Addr"} with the Addr definition in $defs. After the transform, $defs is gone and the Addr properties are inlined into addr. Objects with more than one property also get a propertyOrdering: ["name", "addr"] key, which is a field of Schema, not a JSON Schema keyword.

**Null rewriting.** MDefault.c had anyOf: [{"type": "integer"}, {"type": "null"}]; it collapses into {"type": "INTEGER", "nullable": true} with anyOf removed entirely. On this road, "nullable" is a flag rather than a union type.

**Uppercase types.** Output uses "type": "INTEGER", "STRING", "OBJECT". Feed that straight into jsonschema.validate and validation cannot even start: check_schema raises SchemaError: 'INTEGER' is not valid under any of the given schemas. In other words the old Gemini road emits an OpenAPI 3.0 dialect, no longer standard JSON Schema, and cannot be dropped back into JSON Schema tooling.

**Recursive models lose their constraints.** This is the dangerous one. MRecursive had children.items as {"$ref": "#/$defs/MRecursive"}; the SDK's visited_refs returns None for a self-reference, and _recurse writes the resulting {} into items. In the measured output, children.items is an empty {}. The consequence: the payload {"value": 1, "children": [{"value": "not-int", "children": []}]} fails the source schema and passes the Gemini transformed schema, so a string in a child's value is no longer caught. The doc site was unreachable, so this one is reported as measured only.

## 8. What each vendor keeps of the same constraint

Condensed from the 13 models (✅ keyword kept, 🟡 rewritten or downgraded, ❌ raises):

| Keyword | Source schema | OpenAI | Anthropic | Gemini |
|---|---|---|---|---|
| additionalProperties (false) | per model | ✅ filled as false | ✅ filled as false | ✅ only where already present |
| additionalProperties (dict) | {"type":"integer"} | ✅ kept as is | 🟡 turned into false, field becomes empty object | ❌ ValueError in Developer API |
| fields with defaults in required | no | 🟡 forced required | ✅ unchanged | ✅ unchanged |
| default | kept | 🟡 only null stripped | 🟡 moved to description | ✅ kept (except nullable fields) |
| pattern | kept | ✅ kept | 🟡 moved to description | ✅ kept |
| minimum / maximum | kept | ✅ kept | 🟡 moved to description | ✅ kept |
| minLength / maxLength | kept | ✅ kept | 🟡 moved to description | ✅ kept |
| multipleOf | kept | ✅ kept | 🟡 moved to description | ❌ extra_forbidden |
| minItems | kept | ✅ kept | 🟡 only 0 / 1 survive | ✅ kept |
| maxItems | kept | ✅ kept | 🟡 moved to description | ✅ kept |
| prefixItems (tuple) | kept | ✅ kept | 🟡 moved to description | ❌ extra_forbidden |
| integer enum | kept | ✅ kept | ✅ kept (type dropped) | ❌ string_type; class directly works |
| $defs / $ref | kept | ✅ kept (inlined with sibling keys) | ✅ kept | 🟡 fully expanded |
| self-recursive schema | kept | ✅ kept | ✅ kept (listed as unsupported) | 🟡 items degrades to {} |
| custom format | kept | ✅ kept | 🟡 10-format whitelist only | ✅ passed as string |
| unknown keyword handling | - | untouched | moved to description | raises ValidationError |

Two rows deserve a note. "Kept" for OpenAI only means the SDK did not delete it; whether the server accepts those keywords cannot be checked here — the official statement is only that a subset is supported under strict, and the list belongs to their Structured Outputs guide. Anthropic's docs, by contrast, explicitly list numeric constraints, string constraints, array constraints beyond minItems 0 or 1, and recursive schemas under Not supported, and say a raw schema using them gets a 400. "Kept" for Gemini means only that the Schema model accepts it.

## 9. Six real errors, quoted verbatim

**1. Gemini additionalProperties error** (MDict, Developer API mode; yes, the double comma is in the original):

```
ValueError: additionalProperties is only supported in Gemini Enterprise Agent Platform mode, , not in Gemini Developer API mode.
```

**2. Gemini multipleOf error** (MConstraints):

```
ValidationError: 1 validation error for Schema
properties.ratio.multipleOf
  Extra inputs are not permitted [type=extra_forbidden, input_value=0.01, input_type=float]
```

**3. Gemini prefixItems error** (MTuple):

```
ValidationError: 1 validation error for Schema
properties.pair.prefixItems
  Extra inputs are not permitted [type=extra_forbidden, input_value=[{'type': 'integer'}, {'type': 'string'}], input_type=list]
```

**4. Gemini integer enum error** (MLitInt, same shape for MEnumInt):

```
ValidationError: 2 validation errors for Schema
properties.n.enum.0
  Input should be a valid string [type=string_type, input_value=1, input_type=int]
properties.n.enum.1
  Input should be a valid string [type=string_type, input_value=2, input_type=int]
```

**5. Gemini output fed back into jsonschema** (uppercase types):

```
jsonschema.exceptions.SchemaError: 'INTEGER' is not valid under any of the given schemas
```

The sixth belongs to Anthropic and is the client-side safety net: pydantic_core._pydantic_core.ValidationError: 1 validation error for MConstraints, with count reporting Input should be greater than or equal to 1 [type=greater_than_equal, input_value=0, input_type=int].

## 10. What to change: writing one model for three vendors

1. **OpenAI side**: write fields with defaults out explicitly, or switch to Optional[...] = None; do not expect strict to preserve "may be omitted". Run to_strict_json_schema(Model) before sending and assert the required set is what you meant. For dict[str, int], OpenAI leaves your additionalProperties: {"type": "integer"} alone (it fills gaps, it does not overwrite), so either rewrite it as a nested model or accept that this rule is not expressed in the schema.

2. **Anthropic side**: keeping constraints on the pydantic model is fine, but know that the net only exists when you call parse(); a raw dict passed to output_config.format has none. Replace every dict field, using the documented array of [{"key": ..., "value": ...}]; extra keys are blocked by additionalProperties: false, which differs from pydantic's default of ignoring them.

3. **Gemini side**: rewrite multipleOf as minimum/maximum plus your own business check; replace tuple[int, str] with two named fields or list[Union[...]]; convert integer enums to string enums in the model, or pass only the enum class directly to response_schema; dict fields are unusable in Developer API mode, so use arrays or fixed keys; do not expect children.items to carry constraints for self-referencing trees. Longer term, the SDK comment already points at response_json_schema, the native JSON Schema road.

4. **One for all three**: print the three transform outputs in a test and snapshot them. This rewriting is a local pure function with no credentials and no network, which makes it a good CI assertion: did required change, was additionalProperties filled in, did a description gain braces — one assertion tells you.

## 11. What this article did not measure

No API credentials, no real request, so whether a server answers 400 to a transformed schema is untested throughout. The OpenAI and Gemini doc sites were unreachable from this machine, so I could not read their official supported-keyword lists and relied on the SDK distributions only. Only the Python SDKs of three versions were tested; the TypeScript, Java and Ruby SDKs were not, nor streaming, nor the strict branch of tool calling, nor Anthropic's stream() helpers. The 13 models cover common constructs but not colder keywords like const, oneOf, allOf or patternProperties. Version numbers move; before upgrading an SDK, re-print the three transforms as described in section 10 item 4.

## 12. FAQ

**Q: Why did my b: str = "x" become required on OpenAI?**

In strict mode the SDK rewrites each object's required to all property names. A default only affects local pydantic parsing, not the schema that is sent. Either provide the field every time, or use Optional to say explicitly that it may be absent.

**Q: Anthropic removed minimum. Does that mean the constraint no longer applies?**

Two layers. The schema sent to Claude indeed no longer carries it, so the server no longer enforces it. But the SDK's parse() validates the response with your original pydantic model afterwards, so an out-of-range value raises ValidationError locally instead of passing silently. Pass a raw dict to output_config.format and even that net disappears.

**Q: Why does Gemini reject even multipleOf?**

response_schema goes through the types.Schema subset of OpenAPI 3.0: the field table has minimum, maximum and pattern, but no multipleOf and no prefixItems; and with extra='forbid' one extra field is one ValidationError. Switch to the native response_json_schema road, or move the constraint into your own validation.

**Q: Does dict[str, int] work on all three?**

None of them is painless. OpenAI's SDK keeps your additionalProperties: {"type": "integer"} (it does not rewrite it to false as strict would want). Anthropic turns it into false with empty properties, so only {} can come back. Gemini raises ValueError in Developer API mode. Enumerate the keys, or follow the official advice and use an array of key/value pairs.
