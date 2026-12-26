---
title: "pydantic 2.12: 13 of 22 Inputs Pass Only at Runtime"
lang: en
slug: 2026-12-14-pydantic-212-13-of-22-inputs-pass-only-at-runtime-en
published: 2026-12-14
html_url: https://yaohehe.github.io/2026-12-14-pydantic-212-13-of-22-inputs-pass-only-at-runtime-en.html
kind: technical
tags: [pydantic, JSON Schema, structured output]
has_affiliate_links: false
---

Last week I moved an internal quote service from "the handler returns a dict" to "a pydantic model that also exports a JSON Schema for upstream". The plan was one contract shared by the producer and the consumer. On day one we shipped two incidents where the schema validation passed and the numbers were still wrong: a quantity field arrived as the string "5" and became 5, and an extra field was dropped so the reconciliation lost a line item. Neither was a crash. Both were silent.

So I took the loop apart and measured it: one model, one set of payloads, pydantic 2.12.4 on one side, jsonschema 4.26.0 on the other, validating against the schema pydantic itself exported. Of 22 payloads, **13 passed only on the pydantic side** (59.1%), and **not one passed only on the jsonschema side**. That asymmetry is the whole story: the problem is not which validator is stricter, it is that the contract and the runtime are not the same artifact.

**TL;DR**: pydantic's JSON Schema is an approximation of what the model is willing to accept, not a spec of what it will do with it. Between the schema you hand to an upstream service or an LLM and the behaviour at runtime there are at least three layers of drift: lax coercion, the validation versus serialization split, and validation logic that cannot be expressed in a schema at all. Below are nine reproducible gaps, four verbatim error texts, and three rules you can adopt today.

*The loop I measured · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Three contracts, not one

A single BaseModel actually has three different contracts:

- **The declaration**: type annotations plus Field(...) constraints, living only in your source.
- **The text**: whatever model_json_schema() emits, which is what upstream, an LLM, or a form builder actually reads.
- **The output**: the bytes model_dump_json() writes, which is what downstream actually consumes.

By default the generated schema is the validation one. The docs are explicit: "By default, the mode is set to 'validation', which produces a JSON schema corresponding to the model's validation schema." The trouble is that a validation schema only covers what comes in, not what the incoming value gets turned into, and not what goes out. The output shape lives in model_json_schema(mode="serialization"), a different file.

Environment and install:

```
python -m pip install "pydantic==2.12.4" "jsonschema==4.26.0"
python -c "import pydantic; print(pydantic.VERSION)"
```

I ran this on Windows 11 10.0.26300, CPython 3.13.14, pydantic 2.12.4 (pydantic-core 2.41.5), jsonschema 4.26.0. The model and the probe loop, both copy-pasteable:

```
import json
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, Field, ValidationError
from jsonschema import Draft202012Validator

class Order(BaseModel):
    sku: str = Field(min_length=3)
    qty: int = Field(ge=1, le=999)
    price: Decimal
    flag: bool
    score: float
    status: Literal["open", "closed"] = "open"

schema = Order.model_json_schema()
base = {"sku": "AB-1", "qty": 5, "price": "9.90", "flag": True, "score": 1.5}
cases = {
    "clean": base,
    "qty_str": {**base, "qty": "5"},
    "qty_bool": {**base, "qty": True},
    "price_exp": {**base, "price": "1e3"},
    "flag_yes": {**base, "flag": "yes"},
    "score_nan": {**base, "score": "NaN"},
    "extra_key": {**base, "vip": True},
}

for name, payload in cases.items():
    try:
        Order.model_validate(payload)
        pd_ok = True
    except ValidationError:
        pd_ok = False
    js_ok = not list(Draft202012Validator(schema).iter_errors(payload))
    print(f"{name:12s} pydantic={pd_ok} jsonschema={js_ok}")
```

Five of those lines print pydantic=True jsonschema=False: qty_str, qty_bool, price_exp, flag_yes, score_nan. Only clean and extra_key agree. Here is each gap.

## One: the contract says integer, the runtime takes "5", true, and " 5 "

qty: int exports exactly {"type": "integer"}. But pydantic defaults to lax mode, and the official conversion table spells out the leniency: for int from str, "Leading and trailing whitespace, underscores and a zero fractional part (e.g. 1.0) are allowed"; for int from bool, lax allows it and strict notes "bool is explicitly forbidden".

Measured boundaries:

| Input | pydantic | jsonschema | Verdict |
|---|---|---|---|
| "5" | accepted, 5 | rejects '5' is not of type 'integer' | opposite |
| " 5 " | accepted, 5 | rejects | opposite |
| "0005" | accepted, 5 | rejects | opposite |
| "+5" | accepted, 5 | rejects | opposite |
| true | accepted, 1 | rejects True is not of type 'integer' | opposite |
| 5.0 | accepted, 5 | accepts | agree |
| 5.7 | rejects int_from_float | rejects | both reject, different reasons |

The last two rows matter. 5.0 passes both because in JSON Schema a mathematically integral number is an integer. 5.7 fails both, but pydantic says Input should be a valid integer, got a number with a fractional part while jsonschema says 5.7 is not of type 'integer'. If your alerting counts "any errors", those two causes collapse into one number.

The ugliest case is true becoming 1: the caller probably meant to flip a boolean and you end up with a line item of quantity 1, with no log line and no exception.

The fix is strict mode, either model-wide or per field:

```
from pydantic import BaseModel, ConfigDict, Field

class OrderStrict(BaseModel):
    model_config = ConfigDict(strict=True)
    qty: int

class OrderHalf(BaseModel):
    qty: int = Field(strict=True)
```

With strict on, both "5" and true raise int_type, with the text Input should be a valid integer [type=int_type, input_value='5', input_type=str]. Remember this for section nine: the switch does not show up in the schema at all.

## Two: the schema says number, the runtime counts "NaN" and "1_000" as numbers

score: float exports {"type": "number"}. The lax rule for float from str is "a valid float, e.g. 3.141, 1e3 or inf. Leading and trailing whitespace and underscores are allowed".

I measured {"score": "NaN"} accepted as nan, {"score": "1_000"} accepted as 1000.0, and {"score": " 2 "} accepted as 2.0. All three are rejected by jsonschema with is not of type 'number'.

Booleans are wider still. The official table lists 13 case-insensitive string values for bool: '0', 'off', 'f', 'false', 'n', 'no', '1', 'on', 't', 'true', 'y', 'yes'. I tried ten of them, and "true" / "false" / "y" / "n" / "t" / "f" / "0" / "1" / "yes" / "off" all passed pydantic while jsonschema rejected every one with is not of type 'boolean'.

If the schema is what you hand an LLM as an output constraint, this is exactly the failure you will hit: the model writes "true" as a string (very common when the prompt insists on string values), your service accepts it silently, and any client-side validator built from the same schema rejects the identical payload. Two sides, same bytes, opposite conclusions, and a debugging session that goes nowhere.

## Three: Decimal is two schemas, and the output fails both

This is the one I would put in a team standard. price: Decimal produces two different schemas:

```
print(Order.model_json_schema()["properties"]["price"])
# {'anyOf': [{'type': 'number'}, {'pattern': '^(?!^[-+.]*$)[+-]?0*\\d*\\.?\\d*$', 'type': 'string'}], 'title': 'Price'}
print(Order.model_json_schema(mode='serialization')["properties"]["price"])
# {'pattern': '^(?!^[-+.]*$)[+-]?0*\\d*\\.?\\d*$', 'title': 'Price', 'type': 'string'}
```

Validation says number or string; serialization says string only, because a Decimal serializes to a string. The docs say it in the same section: "In serialization mode, the schema is {"type": "string"}, as decimals are serialized as strings."

Two traps stack here. First, model_dump() returns a Decimal object, not a number, so handing it to json.dumps blows up:

```
TypeError: Object of type Decimal is not JSON serializable
```

Second, and quieter: the string branch carries a regex that does not accept scientific notation. Decimal("1e3") is valid input (pydantic takes it, value 1E+3), but model_dump_json() writes {"price": "1E+3"}, and that string is rejected by both exported schemas:

```
'1E+3' is not valid under any of the given schemas
'1E+3' does not match '^(?!^[-+.]*$)[+-]?0*\\d*\\.?\\d*$'
```

So in the loop "pydantic validates, serializes, then re-checks against the schema pydantic exported", pydantic emits bytes its own contract refuses. Nobody typed a bug; the regex simply only covers fixed-point decimals.

Two practical answers: store money as integer cents and sidestep both Decimal representations, or, if you must keep Decimal, do the re-check in serialization mode and add explicit range and scale constraints, because the regex will not catch exponent notation.

## Four: validators never reach the schema, so the contract goes green while the model says no

Custom validation is what most teams actually depend on, and none of it appears in the schema:

```
from pydantic import field_validator

class V(BaseModel):
    sku: str

    @field_validator("sku")
    @classmethod
    def upper_ascii(cls, v):
        if not v.isascii():
            raise ValueError("sku must be ascii")
        return v.upper()

print(V.model_json_schema())
# {'properties': {'sku': {'title': 'Sku', 'type': 'string'}}, 'required': ['sku'], 'title': 'V', 'type': 'object'}
```

The schema only says {"type": "string"}, so {"sku": "中文"} is **zero errors** for jsonschema and value_error: Value error, sku must be ascii for pydantic.

This is where the word "contract" gets misused. A schema generated from code can describe structure; it cannot describe your business rules. An upstream that generates data from the schema will produce data your model rejects, and a downstream that asserts on the schema will certify data your model refuses.

The reusable habit: **any rule you write in a validator also gets one sentence in the field description**, and an equivalent check on the upstream side. Expecting a schema to stand in for a validator is hiding the rule in a document nobody reads carefully. One step further out, declarations with no runtime validation at all are worse — I measured that ground in [TypedDict Is Just a dict: What Three Declarations Do](https://yaohehe.github.io/2026-12-02-typeddict-is-just-a-dict-three-declarations-26-cas-en.html), where nothing stops a string from arriving in a field declared as an int.

## Five: extra defaults to ignore, both layers pass, the field disappears

extra defaults to 'ignore'. The source comment reads: "Whether to ignore, allow, or forbid extra data during model initialization. Defaults to 'ignore'."

So {"n": 1, "vip": true} succeeds twice: pydantic takes it and drops vip, leaving model_dump() as {'n': 1}; jsonschema finds no additionalProperties: false in the schema and reports zero errors.

```
class Ign(BaseModel):
    n: int

class Forb(BaseModel):
    model_config = ConfigDict(extra="forbid")
    n: int

Ign.model_json_schema().get("additionalProperties")   # None
Forb.model_json_schema().get("additionalProperties")  # False
```

That is exactly why our reconciliation lost a line item: upstream added a batch_id, the model discarded it by default, and nothing anywhere logged a warning. With extra="forbid" the same payload yields extra_forbidden: Extra inputs are not permitted, and jsonschema now agrees with Additional properties are not allowed ('vip' was unexpected). Note this is **the one switch where schema and runtime line up**, because additionalProperties is a real JSON Schema keyword.

Leaving room for stray fields is leaving room for silent data loss. For any external interface, forbid should be the default.

## Six: Union's smart mode matches without kind, and matches the wrong kind

```
class Card(BaseModel):
    kind: Literal["card"] = "card"
    last4: str = "0000"

class Bank(BaseModel):
    kind: Literal["bank"] = "bank"
    iban: str = "XX"

ta = TypeAdapter(Union[Card, Bank])
ta.validate_python({"iban": "DE1"})                    # Bank(kind='bank', iban='DE1')
ta.validate_python({"kind": "card", "iban": "DE1"})    # Card(kind='card', last4='0000')
```

The first call has no kind at all; pydantic fills the default and settles on Bank without complaint. The second says kind: "card", so it settles on Card, **silently drops iban**, and fills last4 with "0000".

The exported schema is worse:

```
{"anyOf": [{"$ref": "#/$defs/Card"}, {"$ref": "#/$defs/Bank"}]}
```

Every field in both $defs branches has a default, so neither branch has required, any object matches both branches, and anyOf is a tautology. The schema carries no information here.

The fix is an explicit discriminator, turning branch selection into a lookup instead of a guess:

```
class Pay(BaseModel):
    method: Annotated[Union[Card, Bank], Field(discriminator="kind")]
```

## Seven: discriminator is not JSON Schema

That fix adds a keyword to the schema:

```
{"discriminator": {"mapping": {"bank": "#/$defs/Bank", "card": "#/$defs/Card"}, "propertyName": "kind"}, "oneOf": []}
```

discriminator is an OpenAPI extension, not a JSON Schema 2020-12 keyword. Any validator that implements the specification alone treats it as an unknown annotation and ignores it. That is what jsonschema 4.26.0 did in my run: it validated purely through oneOf and degraded the error to {'kind': 'card', 'iban': 'DE1'} is not valid under any of the given schemas, naming neither the failing branch nor the missing field. pydantic, on the same payload, says missing: Field required and points at last4.

If error text is fed back to a model for self-repair (very common in 2026), the difference is decisive: "not valid under any of the given schemas" rarely produces a correct retry, while "missing last4" does.

## Eight: NaN leaves as null

allow_inf_nan defaults to true, per the source comment: "Whether to allow infinity (+inf an -inf) and NaN values to float and decimal fields. Defaults to True."

```
class F(BaseModel):
    x: float

F.model_validate_json('{"x": NaN}').model_dump_json()   # {"x":null}
```

NaN, Infinity, and 1e400 are all accepted, and ser_json_inf_nan defaults to 'null', so the exit writes null. The schema says {"type": "number"}, the payload says null, and the re-check fails:

```
None is not of type 'number'
```

For contrast, json.dumps({"x": float("nan")}, allow_nan=False) raises ValueError: Out of range float values are not JSON compliant: nan. The standard library is stricter than pydantic here, and pydantic is looser than its own schema: one NaN, three answers.

Close both doors:

```
class F(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, ser_json_inf_nan="strings")
    x: float
```

allow_inf_nan=False rejects NaN at the entrance. ser_json_inf_nan also accepts 'constants', but that writes a bare NaN literal, which strict JSON parsers reject; do not ship it.

## Nine: strict and alias, two widths the schema cannot show

The last two are width mismatches. Nothing errors, you just misjudge how strong the contract is.

**strict is invisible.** qty: int = Field(strict=True) exports the same schema as without it: {"title": "Qty", "type": "integer"}. The contract you hand upstream cannot tell whether you accept strings. Same schema, one model rejects "5", the other accepts it.

**alias is one-directional.** With item_id: int = Field(alias="itemId") the schema only mentions itemId:

```
print(Al.model_json_schema())
# {'properties': {'itemId': {'title': 'Itemid', 'type': 'integer'}}, 'required': ['itemId'], 'title': 'Al', 'type': 'object'}
```

By default {"item_id": 1} fails with missing; only itemId is accepted. Add model_config = ConfigDict(validate_by_name=True) and the same {"item_id": 1} passes, while the schema still says itemId. The contract is narrower than the runtime, and upstream never learns the snake_case name exists.

Narrow it by allowing exactly one authority: either alias-only with validate_by_name off, or no alias at all and do the naming conversion in the serialization layer instead of the validation layer.

## Troubleshooting: four real error texts and the fix for each

**Error one: look-around, including look-ahead and look-behind, is not supported**

The traceback fires at class definition time, before any validation, and the exception is pydantic_core._pydantic_core.SchemaError, nested five levels deep:

```
Error building "model" validator:
  SchemaError: Error building "model-fields" validator:
  SchemaError: Field "code":
  SchemaError: Error building "str" validator:
  SchemaError: regex parse error:
    ^(?!x)[a-z]+$
     ^^^
error: look-around, including look-ahead and look-behind, is not supported
```

Cause: pydantic compiles pattern with the Rust regex crate by default, described in the regex_engine comment as "non-backtracking and therefore more DDoS resistant, but does not support all regex features". Negative lookahead is outside that feature set. Two fixes:

```
class R(BaseModel):
    model_config = ConfigDict(regex_engine="python-re")
    code: str = Field(pattern=r"^(?!x)[a-z]+$")
```

Or rewrite the pattern without lookaround. Remember the trade: python-re buys full features and pays with backtracking and ReDoS exposure, so do not point it at long user-controlled input.

**Error two: Unable to apply constraint 'max_length' to supplied value 999999**

Put a string constraint on an int field and the schema happily emits {"maxLength": 5, "title": "N", "type": "integer"}, while Draft202012Validator.check_schema() calls it **valid**: JSON Schema §6.3.1 only says "A string instance is valid against this keyword if its length is less than, or equal to, the value of this keyword", which constrains nothing about integers. jsonschema returns zero errors for {"n": 999999}; pydantic raises a **TypeError, not a ValidationError**:

```
builtins.TypeError: Unable to apply constraint 'max_length' to supplied value 999999
```

That line escapes except ValidationError, which in a web service means a 500. Fix it with a numeric constraint:

```
class Q(BaseModel):
    n: int = Field(ge=0, le=99999)
```

Worth generalizing: when a Field(...) constraint does not match the field type, assume it fails at runtime as something other than a ValidationError, not at class definition.

**Error three: Object of type Decimal is not JSON serializable**

model_dump() returns a Python object graph, not JSON-serializable data. Decimal, Enum, and datetime all live in it. Use JSON mode explicitly instead of wrapping json.dumps around it:

```
payload = Order.model_validate(raw).model_dump(mode="json")
text = Order.model_validate(raw).model_dump_json()
```

If you send with httpx or requests, pass model_dump(mode="json") to json= directly. Serializing to a string first and sending it as data also loses the content-type inference you wanted.

**Error four: None is not of type 'number'**

This one is not pydantic's fault; it is the re-check's. Once ser_json_inf_nan writes NaN as null, the output fails the schema that pydantic exported. Fix it as in section eight with allow_inf_nan=False plus ser_json_inf_nan="strings", and make the re-check distinguish "field missing" from "field is null". JSON Schema splits those two jobs between required and type; merging them flips conclusions.

## Three rules worth adopting now

First, **a schema must be labelled by mode and used only in that direction**. Use mode="validation" for what upstream should produce, mode="serialization" for what downstream should expect. Mix them and Decimal, temporal, and enum fields will disagree. When a framework insists on one, ConfigDict(json_schema_mode_override="validation") forces a single mode instead of letting the framework quietly generate the other file.

Second, **any rule that belongs in the contract has to be expressible in the schema**. If it is not, keep the validator, put the rule in the field description, and add an equivalent check upstream. Section four's field_validator is the canonical case: it will never appear in the schema, so "the schema passed, we are fine" is self-deception.

Third, **a default is a behaviour, so write it down**. extra="ignore", strict off, allow_inf_nan=True, ser_json_inf_nan="null", regex_engine="rust-regex": each of those five defaults accounts for one silent gap above. Putting them in a shared base model beats explaining them in a wiki page.

Two follow-ups if you want to keep digging. If you still doubt how far "validation passed" is from "data is right", I measured the validator side in [Eight Ways JSON Schema Validation Passes Bad Data](https://yaohehe.github.io/2026-11-19-json-schema-validation-eight-passes-that-prove-not-en.html). And if the pattern you care about is "the field I wrote is not the field I read back", [GGUF Metadata: Eight Fields That Read Back Wrong](https://yaohehe.github.io/2026-11-22-gguf-metadata-eight-fields-that-read-back-wrong-en.html) is the same drift in a binary format.

## FAQ

**Q: If pydantic coerces anyway, should I drop the schema and keep only validators?**

No. The schema's value is that another language or another process can read it; a validator only fires inside your own process. Keep both, and accept that the schema describes structure while the validator describes rules. Rules that cannot fit go into descriptions so whoever reads the schema knows they exist.

**Q: Does model_validate_json behave like model_validate in lax mode?**

For the types in this article, yes: the JSON string "5" and the Python string "5" both become 5, and true becomes 1 in both. The differences cluster around temporal types. In strict mode a Python string fails while a JSON string still passes, because the docs say "looser rules may apply to JSON input (for instance, the date and time types allow strings even in strict mode)". So "strict is on, we are safe" does not hold at a JSON boundary.

**Q: Which of these gaps matter most when the schema goes to an LLM for structured output?**

Ranked by what I measured: lax coercion first, because models love writing numbers as strings; extra defaulting to ignore second, because surplus fields vanish; discriminator being ignored third, because the model sees oneOf and guesses a branch; the Decimal regex fourth, because it rejects exponent notation. Conversely, additionalProperties is one of the few constraints that genuinely reaches the model side, so turn it on.

**Q: Why not maintain one schema for everything?**

Because validation and serialization describe opposite directions. Decimal is the clearest case: input accepts numbers and strings, output is strings only. Forcing one schema means keeping the intersection, and the intersection misjudges both directions. Maintaining a second file is cheaper than debugging "why does the re-check say null is not a number".

## Closing

All nine gaps share one shape: **the schema is written for humans, the validation runs for machines, and nobody owns the layer in between where values get rewritten**. Naming those three artifacts separately, validating them separately, and testing them separately beats switching to a stricter validator. If your pipeline exports a schema for someone else to consume, run the loop from the first section once: the number of disagreements it prints is the credibility gap in your current contract.
