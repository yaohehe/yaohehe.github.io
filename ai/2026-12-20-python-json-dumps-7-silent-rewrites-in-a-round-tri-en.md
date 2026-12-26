---
title: "Python json dumps: 7 Silent Rewrites in a Round-Trip"
lang: en
slug: 2026-12-20-python-json-dumps-7-silent-rewrites-in-a-round-tri-en
published: 2026-12-20
html_url: https://yaohehe.github.io/2026-12-20-python-json-dumps-7-silent-rewrites-in-a-round-tri-en.html
kind: technical
tags: [python, json, serialization]
has_affiliate_links: false
---

When Python and JavaScript exchange data as JSON, the Python side runs json.dumps, nothing raises, the file gets written — and then the other side either fails to parse or silently receives different data. I tested this handoff on three runtimes: CPython 3.13.14 on Windows 11, Python 3.12.14, and Node v22.23.4, recording every silent rewrite the json module makes in both directions — write and read. Chinese text gets escaped, lone surrogates explode one step later, NaN — a value that does not exist in RFC 8259 — is accepted by default in both directions, True keys become strings, and dumps can even emit duplicate keys by itself. Seven rewrite points, five real error messages, one copy-paste fix for each.

*One JSON handoff in six steps · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## 1. The first default: ensure_ascii escapes everything non-ASCII

json.dumps({'名': '值'}) with no arguments returns '{"\u540d": "\u503c"}':

```
import json
print(json.dumps({'名': '值'}))                     # {"\u540d": "\u503c"}
print(json.dumps({'名': '值'}, ensure_ascii=False))  # {"名": "值"}
```

The same payload is 20 bytes on disk with the default and 14 bytes with ensure_ascii=False — about 43% more for nothing. Emoji is worse: '🚀' becomes "\ud83d\ude80", a UTF-16 surrogate-pair escape. The output is still valid JSON, so reviews, diffs, and logs all look fine — it is just unreadable to humans, unsearchable by Chinese keywords, and larger than it needs to be.

This is the first default of dumps: ensure_ascii=True. To keep the file readable, two things must happen together:

```
with open('data.json', 'w', encoding='utf-8') as f:
    json.dump(obj, f, ensure_ascii=False)
```

ensure_ascii=False only controls the string content; which encoding hits the disk is decided by open() — that layer is dissected in section 7.

## 2. Lone surrogates pass dumps and explode one step later

ensure_ascii=False has a delayed-explosion side effect. When a string contains a lone surrogate (say, a hand-assembled '\ud800'):

```
json.dumps('\ud800')                          # '"\\ud800"' valid round-trip by default
s = json.dumps('\ud800', ensure_ascii=False)  # the raw surrogate stays in the str
s.encode('utf-8')                             # UnicodeEncodeError fires here
```

The exact message: UnicodeEncodeError: 'utf-8' codec can't encode character '\ud800' in position 1: surrogates not allowed. Note where it fires: not in dumps, but in .encode(), f.write(), or socket.send() — wherever bytes are actually touched. Under the default ensure_ascii=True the same string stays legal the whole way through (escaped as "\ud800"), and loads reads the lone surrogate right back. Where surrogates come from and how to clean them is the subject of my piece on [Python's default encodings](https://yaohehe.github.io/2026-11-25-python-default-encoding-six-defaults-in-one-proces-en.html); the division of labor is what matters here: json does not guarantee byte safety, the encoding layer does.

## 3. NaN and Infinity: values RFC 8259 does not define, accepted both ways

The clearest case of "invalid but green lights everywhere in Python" is three special floats:

```
json.dumps([float('nan'), float('inf'), float('-inf')])
# '[NaN, Infinity, -Infinity]'
json.loads('[NaN, Infinity, -Infinity]')
# [nan, inf, -inf]  parses back with zero complaints
```

NaN, Infinity, and -Infinity are not legal values in RFC 8259 — the JSON number grammar has no such tokens. Yet Python's dumps writes them and loads reads them by default; only allow_nan=False raises ValueError: Out of range float values are not JSON compliant: nan. I cross-checked on Node v22.23.4: JSON.parse('[NaN]') throws SyntaxError: Unexpected token 'N', "[NaN]" is not valid JSON. A JSON file Python calls valid is a syntax error in JavaScript. To intercept on the Python side, the parse_constant hook catches all three values so you can handle or reject them.

## 4. Key rewriting: int, True, and None all become strings, and the round-trip is not reversible

dumps has exactly one path for dict keys: everything becomes a string.

```
json.dumps({1.5: 'b', None: 'c', True: 'd'})
# '{"1.5": "b", "null": "c", "true": "d"}'
```

Two facts deserve their own paragraphs.

First, the dict collapses before json ever runs. {1: 'a', True: 'd'} has len() of 1 — in Python, True == 1 with the same hash, so a dict cannot hold both keys. So "True keys get rewritten by json" splits into two cases: alone, json.dumps({True: 'd'}) gives '{"true": "d"}'; mixed with 1, the key has already collapsed to 1 and lands as "1".

Second, the round-trip is not reversible. json.loads(json.dumps({True: 'd'})) returns {'true': 'd'} — the key went from bool to str. Tuples are the same: dumps writes them as arrays, loads reads back lists, and the type information is gone for good.

## 5. The most expensive one: dumps can emit duplicate keys all by itself

This is the costliest finding of the whole test run. A dict can legally hold both 1 and '1' (int and str never collapse):

```
d = {'1': 'first', 1: 'second'}
json.dumps(d)
# '{"1": "first", "1": "second"}'   the same key written twice
```

json.dumps raises nothing when key rewriting creates a collision; it happily produces JSON with a duplicate key. Every mainstream parser then applies silent last-wins: Python's loads leaves only {'1': 'second'}, and I cross-checked JSON.parse('{"a":1,"a":2}') on Node — also {"a":2}. The value 'first' becomes permanently unreachable on the other side of the handoff, with no error anywhere in between. 1.0 with '1.0', or True with 'true', build the same collision.

Duplicate keys on the read side are equally silent: json.loads('{"a": 1, "a": 2}') returns {'a': 2} with zero warnings. There is exactly one way to detect them — object_pairs_hook:

```
def no_dupes(pairs):
    seen = set()
    for k, _ in pairs:
        if k in seen:
            raise ValueError('duplicate key: ' + k)
        seen.add(k)
    return dict(pairs)

json.loads(raw, object_pairs_hook=no_dupes)
```

## 6. Numbers: floats round-trip exactly, big integers survive Python but not JavaScript

Python writes floats with repr's shortest round-trip algorithm, so json.dumps(0.1 + 0.2) outputs 0.30000000000000004, and reading it back equals the original; 2.675 lands unchanged. For exact decimal handling, parse_float=Decimal catches everything in one line. Big integers are Python's strength: 9007199254740993 survives dumps plus loads with strict equality; the same literal through Node's JSON.stringify(9007199254740993) comes out as 9007199254740992 — one unit silently lost once past the JS safe-integer range. In a cross-language handoff, an integer that is perfectly correct on the Python side has already changed by the time the JS consumer reads it.

Type downgrade has one more silent channel: the default hook. json.dumps({'s': {1, 2}}) raises TypeError: Object of type set is not JSON serializable, while default=str rescues everything — at the price of the set becoming the string "{1, 2}" and Decimal becoming "0.1", all of which read back as str. default=str is a tourniquet, not a fix; using it signs a contract that says "type information abandoned".

## 7. json.load and encoding: delegated to open(), with binary mode the one exception

json.load(fp) does no byte decoding itself — it consumes whatever fp.read() hands over, so the encoding is whatever open() decided. I tested three files in a clean environment (no PYTHONUTF8 or similar variables, locale cp936):

- A UTF-8 JSON file opened in text mode with defaults: UnicodeDecodeError: 'gbk' codec can't decode byte 0x8d in position 4: illegal multibyte sequence
- A UTF-16 JSON file opened in text mode with defaults: UnicodeDecodeError: 'gbk' codec can't decode byte 0xff in position 0: illegal multibyte sequence — even the BOM fails
- The same UTF-16 file in binary mode: json.load(open('u16.json', 'rb')) returns {'名': '值'} directly

That third line is the one exception in the json module: in binary mode, loads sniffs UTF-8/16/32 from the BOM and null-byte patterns and decodes by itself. Compare this with the [12 silent rewrites of TOML and configparser](https://yaohehe.github.io/2026-12-18-tomllib-vs-configparser-12-silent-rewrites-en.html): all three "read config" modules behave differently — tomllib demands binary mode, configparser silently skips broken files, and json.load depends on the mode you hand it.

## 8. Troubleshooting: five real errors and how to fix them

**Error 1: TypeError: Object of type set is not JSON serializable**

Cause: sets, frozensets, datetimes, Decimals — types with no JSON counterpart. Fix: convert explicitly where you can — sorted(s), isoformat(), str(d) — instead of throwing default=str at it and downgrading types silently.

**Error 2: ValueError: Out of range float values are not JSON compliant: nan**

Cause: with allow_nan=False, dumps refuses to emit non-standard values. Fix: the flag is a switch, not a repair — filter NaN upstream with math.isnan into None or reject the record, then dumps.

**Error 3: UnicodeDecodeError: 'gbk' codec can't decode byte 0x8d in position 4: illegal multibyte sequence**

Cause: a UTF-8 file read through the locale default in text mode. Fix: json.load(open(p, 'rb')) and let json sniff, or open explicitly with encoding='utf-8'.

**Error 4: UnicodeEncodeError: 'utf-8' codec can't encode character '\ud800' in position 1: surrogates not allowed**

Cause: a string carrying a lone surrogate that ensure_ascii=False left inside the str; it explodes at write time. Fix: clean the surrogate upstream (drop it or handle it explicitly with errors='surrogatepass') instead of waiting for the disk write.

**Error 5: JSONDecodeError: Illegal trailing comma before end of object: line 1 column 8 (char 7)**

Cause: a trailing comma in {"a": 1,}. The interesting part: the wording changed. The same input on Python 3.12.14 reports Expecting property name enclosed in double quotes: line 1 column 9 (char 8) — pointing at the closing brace, which misleads your search; from 3.13 the message names the trailing comma. Do not let the old wording steer you wrong on older runtimes.

## 9. The pre-handoff checklist

The seven rewrite points condensed into one list; run through it before any cross-language handoff:

- Non-ASCII data: ensure_ascii=False plus explicit UTF-8, then glance at the bytes on disk
- Special floats: keep allow_nan=False on, so NaN explodes at the source instead of in another language
- Key types: do not use int, bool, or None keys, or accept that they become strings
- Colliding keys: keep object_pairs_hook mounted so duplicates raise on the read side
- Big integers: confirm the consumer's safe-integer range; past it, send strings
- Container types: tuples and dict keys change shape on the round-trip — do not type-assert on loads output
- Error wording: JSONDecodeError messages differ between 3.12 and 3.13; check against your version

My piece on [JSON Schema validation](https://yaohehe.github.io/2026-11-19-json-schema-validation-eight-passes-that-prove-not-en.html) covers the eight passes a schema document goes through; the [TypedDict piece](https://yaohehe.github.io/2026-12-02-typeddict-is-just-a-dict-three-declarations-26-cas-en.html) covers whether a dict has types at runtime. This article fills the middle: who rewrites what while data actually travels through serialization. Together the three layers make a complete contract.

## FAQ

**Q: Is the output of ensure_ascii=False still valid JSON?

Yes. The parameter only decides whether non-ASCII characters are escaped as \uXXXX or written as-is; both forms are accepted by RFC 8259, provided the file is written with an encoding that can represent them, such as UTF-8.

**Q: Why does my JSON file read fine in Python but JSON.parse fails in the frontend?

The most common cause is NaN and Infinity: Python's loads accepts the three non-standard tokens by default, while JavaScript's JSON.parse rejects them strictly per the RFC. Rewrite with allow_nan=False once and the problem surfaces at the source.

**Q: Can json.dumps be configured to raise on duplicate keys?

Not on the write side; yes on the read side: object_pairs_hook inspects every key-value pair during loads and can raise immediately on duplicates. dumps has no matching hook, so colliding keys must be validated before writing.

**Q: What is the standard way to hand big integers across languages?

Either confirm the consumer's type can hold them (Java long and JS BigInt both can), or convert to strings on the Python side and let the consumer convert back as needed. The JSON number grammar itself has no digit limit; precision is lost in each language's numeric type layer.

## Wrap-up

Not one of these silent rewrites is a bug — every one is a documented default; the defaults are simply all chosen to avoid raising. After I tested them end to end, the two most expensive are dumps emitting duplicate keys by itself and NaN accepted in both directions: the first silently loses data, the second defers the explosion into another language's runtime. Put the section 9 checklist into your code review and clear all seven pitfalls in one pass.
