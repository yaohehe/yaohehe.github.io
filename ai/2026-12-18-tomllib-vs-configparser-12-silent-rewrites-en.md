---
title: "tomllib vs configparser: 12 Silent Rewrites"
lang: en
slug: 2026-12-18-tomllib-vs-configparser-12-silent-rewrites-en
published: 2026-12-18
html_url: https://yaohehe.github.io/2026-12-18-tomllib-vs-configparser-12-silent-rewrites-en.html
kind: technical
tags: [Python, Config, Toml]
has_affiliate_links: false
---

Reading a config file feels like it should be a round trip: what you write is what you get. In a previous piece on [YAML's type assignment](https://yaohehe.github.io/2026-11-16-yaml-safe_load-rewrites-eight-values-silently-en.html) I measured how one literal becomes different types under different loaders. This article turns to the two config modules that show up together most often in the Python standard library: tomllib (reads TOML, built in since 3.11) and configparser (reads INI). They take opposite paths. tomllib refuses to guess until it raises; configparser is so forgiving that it silently lowercases keys, inherits defaults, and guesses booleans for you. I ran two batches of scripts on CPython 3.13.14 under Windows 11 10.0.26300 and pinned every divergence down with a real error string and the value actually read back. All data is from this machine; no third-party library was needed.

**TL;DR**: tomllib is strict and read-only. load() needs a binary-mode file object, duplicate keys raise TOMLDecodeError, and there is no dump() / dumps() at all. configparser silently rewrites: keys are lowercased by default, [DEFAULT] values are inherited by every section and take precedence over fallback, getboolean() treats yes/on/true/1 as true, inline comments are not stripped by default, and read() returns an empty list for a missing file instead of raising. Twelve real errors with fixes are listed below, all reproducible by copy and paste.

*The checkpoints a config value passes on its way from file t · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Test setup and evidence boundaries

- Interpreter: CPython 3.13.14, 64-bit (MSC v.1944; the first line of sys.version is 3.13.14 (main, Jun 11 2026, 04:04:46)). Both modules are standard library: tomllib source lives in Lib/tomllib, configparser in Lib/configparser.py, nothing to install.
- Official references (fetched 2026-12-18): docs.python.org/3.13/library/tomllib.html (the page labels itself Python 3.13.18 documentation) and docs.python.org/3.13/library/configparser.html. English quotations are verbatim from those pages; error strings are verbatim from this machine, and each source is noted.
- One version boundary first: the official docs page labels itself **3.13.18**, while the local interpreter is **3.13.14**. Every "measured" claim here applies to 3.13.14 only; where I quote documented behavior I say so.
- Boundary with related articles: the 11-16 YAML piece answers "what type does one literal load into", and [pip install that still runs old code](https://yaohehe.github.io/2026-11-19-pip-install-works-runs-old-code-6-silent-failures-en.html) answers "what ends up inside a build artifact". This piece answers "**for one config intent, what does each parser add, what does it rewrite, and where does it flatly refuse**".
- This article contains no promotion or affiliate links. Error strings were copied verbatim; wording changes across versions, so match on the exception class and the key phrase.

## The fundamental split: one has types, the other has only strings

The deepest difference is not the API names but whether values carry a type. tomllib converts text to Python objects using the TOML 1.0.0 type table; configparser reads everything as str by design, and you must call getint() / getfloat() / getboolean() yourself to get a type.

I read one config through each library; local results (groups A1 and C1) follow:

| TOML source | tomllib reads | Python type | INI source | configparser reads |
|---|---|---|---|---|
| i = 1_000 | 1000 | int | i = 42 | '42' (str) |
| h = 0xDEAD_BEEF | 3735928559 | int | f = 3.14 | '3.14' (str) |
| o = 0o755 | 493 | int | flag = true | 'true' (str) |
| b = 0b1010 | 10 | int | — | — |
| f = 1e3 | 1000.0 | float | getfloat() | 3.14 (float) |
| inf / nan | inf / nan | float | — | — |
| flag = true | True | bool | getboolean() | True (bool) |
| d = 1979-05-27 | date(1979,5,27) | date | — | — |
| dt = 1979-05-27T07:32:00Z | datetime(..., tzinfo=utc) | datetime | — | — |
| lt = 07:32:00 | time(7,32) | time | — | — |
| arr = [1,2,3] | [1,2,3] | list | — | — |
| inline = { x=1, y="z" } | {'x':1,'y':'z'} | dict | — | — |

The takeaway: in tomllib, 1_000, 0xDEAD_BEEF, 0o755 and 0b1010 are all just integers, and dates and times become datetime-family objects with no conversion needed. In configparser, 42, 3.14 and true are all strings; comparing or computing on them without conversion is the easiest bug to plant. Getting types means calling getint() / getfloat() explicitly; the docs call these convenience methods, not the default.

## tomllib's four strict behaviors: it would rather raise than guess

### Error one: opening with text mode

Symptom: passing a file object opened with open(path, "r") to tomllib.load() produced, on this machine:

```
TypeError: File must be opened in binary mode, e.g. use `open('foo.toml', 'rb')`
```

Cause: the docs say *The first argument should be a readable and binary file object*; the byte-level decode happens inside the module, so it will not accept an already-decoded text stream. Fix: use rb; the same file then read back {'x': 1}:

```
import tomllib
with open("pyproject.toml", "rb") as f:
    data = tomllib.load(f)
```

### Error two: a duplicate key raises TOMLDecodeError

Symptom: tomllib.loads("a = 1\na = 2\n") produced:

```
TOMLDecodeError: Cannot overwrite a value (at line 2, column 6)
```

Cause: TOML 1.0.0 forbids redefining a key in the same table. The docs: *A TOMLDecodeError will be raised on an invalid TOML document*, and TOMLDecodeError is a subclass of ValueError (locally, issubclass(tomllib.TOMLDecodeError, ValueError) returned True). A sibling case is an unclosed array: tomllib.loads("arr = [1, 2\n") raises TOMLDecodeError: Unclosed array (at end of document). Fix: catching ValueError covers this whole structural class, and a TOML linter in your editor catches duplicates earlier.

### Error three: parse_float returning a container is rejected

Symptom: using Decimal for floats is allowed — tomllib.loads("x = 1.15", parse_float=Decimal)["x"] gave Decimal('1.15') locally. But if the callback returns a dict or list:

```
ValueError: parse_float must not return dicts or lists
```

Cause: the docs state *The callable must not return a dict or a list, else a ValueError is raised*. Fix: return a scalar only (Decimal, a float subclass, etc.).

### Error four: there is no write API at all

Symptom: both hasattr(tomllib, "dump") and hasattr(tomllib, "dumps") returned False locally. Cause: the docs open with *This module does not support writing TOML*. Fix: write with the recommended tomli-w, or preserve comments and formatting with tomlkit; do not hunt for a tomllib.dumps() that does not exist.

## configparser's six silent rewrites

Where tomllib refuses, configparser rewrites without raising — which is exactly why it is harder to diagnose.

### Rewrite one: keys are lowercased by default

Locally, under [Server], HostName = example.com and PORT = 443 read back through cfg.options("Server") as ['hostname', 'port']. Yet lookup is case-insensitive: cfg.get("Server", "HOSTNAME") still returns example.com, and both "HostName" in cfg["Server"] and "hostname" in cfg["Server"] are True. The docs: *keys in sections are case-insensitive and stored in lowercase*, the mechanism being optionxform(), *The default converts the name to lowercase*. Writing the file back lowercases every key too. Fix: set cfg.optionxform = str when case matters; locally that read back as ['HostName']. This explains programs that read a config and act as if they did not: you look for HostName, the parser stored hostname. Like [argparse's silent argv divergences](https://yaohehe.github.io/2026-11-18-python-argparse-8-silent-divergences-in-argv-parsi-en.html), a command-line argument or a config value can be filled in by a layer you did not write.

### Rewrite two: DEFAULT is inherited and beats fallback

Locally, [DEFAULT] held Timeout = 30 and Retries = 3, while [Web] only had Host = a.example. Yet cfg.options("Web") returned a longer list (host, timeout, retries), and cfg.get("Web", "Timeout") returned 30 — a line never written under [Web]. If [DB] itself sets Retries = 9, then cfg.get("DB", "Retries") returns 9 (local overrides default). More subtle: cfg.get("Web", "Timeout", fallback=999) still returns 30; the docs say *default values have precedence over fallback values*. You expect the fallback to save you, but DEFAULT matched first.

Deletion is also surprising: del cfg["Web"]["Timeout"] raises KeyError: "'Timeout'", because the docs note *default values cannot be deleted from the section (because technically they are not there)*.

### Rewrite three: booleans are guessed, and whitespace is swallowed

getboolean() accepts 1/yes/true/on as true and 0/no/false/off as false, case-insensitively — verified locally: 1/yes/true/on/YES/True all True, 0/no/false/off all False. An invalid value raises ValueError: Not a boolean: maybe; the docs example is ValueError: Not a boolean: nope.

The counterfactual positive/negative sample is worth recording. I fed seven negative values: '', '2', 'enabled', 'None' and '0.0' all raised as expected — but '  yes  ' and 'TRUE ', with surrounding spaces, **did not raise and both returned True**. getboolean() strips surrounding whitespace before deciding, so the string you wrote and the string it judged are not the same. If your validation relies on "invalid booleans must raise", a padded valid value slips through; strip it yourself first.

### Rewrite four: percent interpolation, with two distinct errors

ConfigParser enables BasicInterpolation by default, using %(name)s to reference values in the same section or in DEFAULT. Locally, home: /Users plus dir: %(home)s/app read dir back as /Users/app; a literal percent must be doubled, so pct: 80%% reads back as 80%, while get(..., raw=True) returns the original 80%%.

Two real errors, verbatim:

```
InterpolationMissingOptionError: Bad value substitution: option 'missing' in section 'Paths' contains an interpolation key 'nope' which is not a valid option name. Raw value: '%(nope)s'
InterpolationSyntaxError: '%' must be followed by '%' or '(', found: '% done'
```

The second has a timing trap: cfg.set("Paths", "badsyntax", "100% done") raised ValueError: invalid interpolation syntax in '100% done' at position 3 at **set time**, while the same 100% done read through read_string() raised InterpolationSyntaxError only at **get time**. One bad value, two entry paths, two exception types and two timings. Fix: always double literal percent signs as %%; when you need no interpolation, use ConfigParser(interpolation=None) or RawConfigParser (the docs: *It has interpolation disabled by default*).

### Rewrite five: inline comments are not stripped, and read is silent on missing files

Locally, key = value  # trailing comment read back as 'value  # trailing comment' — the text after the hash became part of the value; likewise semi = x ; inline read back as 'x ; inline'. The default is inline_comment_prefixes=None, meaning **only whole-line comments are ignored**. Fix: construct with ConfigParser(inline_comment_prefixes=("#", ";")); locally those two values became 'value' and 'x'.

The more dangerous silence is elsewhere: cfg.read(["tmp/definitely_missing.ini"]) returned [], cfg.sections() was empty, and nothing raised. The docs: *If a file named in filenames cannot be opened, that file will be ignored*; the intent is to try several candidate paths in order. But if your one required config path is misspelled, the program keeps running with an empty config. Fix: open the required file with read_file(open(path, encoding="utf-8")) — locally a missing file there raises FileNotFoundError: [Errno 2] No such file or directory: ...; layer optional files on with read().

### Rewrite six: strict mode and duplicate sections or keys

The default is strict=True. Locally, a string containing [S] twice raised:

```
DuplicateSectionError: While reading from '<string>' [line  3]: section 'S' already exists
```

A section with a = 1 followed by a = 2 raised:

```
DuplicateOptionError: While reading from '<string>' [line  3]: option 'a' in section 'S' already exists
```

With strict=False, the later value silently wins: locally cfg.get("S", "a") returned '2' with no error. The docs: *strict, default value: True*, with the advice *It is recommended to use strict parsers in new applications*. Fix: keep strict=True so repeated config surfaces at read time.

## Troubleshooting: five real errors, located and fixed

The errors most likely to be searched, each with symptom, cause and a reproducible fix.

**Error 1 · TypeError: File must be opened in binary mode**: tomllib.load() was given a text-mode file. Cause: the docs' *readable and binary file object*. Fix: open(path, "rb").

**Error 2 · TOMLDecodeError: Cannot overwrite a value**: a TOML key was defined twice. Cause: TOML 1.0.0 forbids duplicate keys in one table. Fix: remove the duplicate; catch ValueError as a backstop (TOMLDecodeError is a subclass).

**Error 3 · ValueError: Not a boolean: maybe**: getboolean() got a string outside the eight accepted values. Cause: a strict whitelist, case-insensitive but nothing else. Fix: change the value to one of yes/no/true/false/on/off/1/0; if it may carry whitespace, call value.strip() first.

**Error 4 · InterpolationSyntaxError: '%' must be followed by '%' or '('**: a lone % appeared in a value. Cause: default interpolation treats % as special. Fix: write a literal percent as %%, or use ConfigParser(interpolation=None). set() may first raise ValueError: invalid interpolation syntax in ... at position 3; count percent signs from that position.

**Error 5 · no exception, but the config is empty**: read() was used and the path was wrong. Cause: read() silently skips files it cannot open, returning an empty success list. Fix: load the required file with read_file(open(path, encoding="utf-8")) so a missing file raises FileNotFoundError.

Two more "no error, wrong value" entry points: if a key seems missing but is not, print cfg.options(section) and check whether it was lowercased; if a default appears from nowhere, check whether the key sits in [DEFAULT], which is inherited by every section and outranks fallback.

## How to choose: a decision checklist

- The config is **one you author**, carries types (dates, arrays, inline tables) and must be strict — choose tomllib. It is read-only, so pair it with tomli-w or tomlkit for writing.
- The config is **legacy INI** and must interoperate with old tools — choose configparser, but set optionxform = str when case matters, inline_comment_prefixes=("#", ";"), strict=True, and load the main file with read_file().
- Either way: **assert types at the boundary**. In INI especially, do not feed cfg.get() strings into arithmetic or comparisons; call getint() / getfloat() / getboolean() as needed.
- For untrusted input, heed the docs' warning to limit size — tomllib explicitly notes a malicious TOML string can consume considerable CPU and memory.

## FAQ

**Q: Can configparser read TOML, or tomllib read INI?**

No. configparser parses INI sections and options; tomllib parses TOML 1.0.0. Their grammars and type systems are incompatible. To read TOML, use tomllib (or third-party tomli on older Python).

**Q: Why do I edit the config but the program reads the old value?**

Two common causes: an INI key changed case (stored lowercase internally), or the value lives in [DEFAULT] and is inherited by every section without your local override taking effect. Print cfg.options(section) and cfg[section].items() to see the key/value pairs actually in force.

**Q: Can tomllib write parsed data back to a file?**

No — it has no dump() / dumps() (both hasattr checks were False locally). Use the docs' recommended tomli-w, or tomlkit to keep comments and layout.

**Q: What values does getboolean() accept?**

1/yes/true/on are true, 0/no/false/off are false, case-insensitive, with surrounding whitespace stripped. Anything else raises ValueError: Not a boolean: <value>.

**Q: strict or lenient mode?**

The default strict=True raises on a repeated section or key, which the docs recommend for new applications. strict=False lets the later value silently win, suitable only when you knowingly merge multiple sources.

## Closing thought

tomllib and configparser sit at two ends of a spectrum. One buys certainty by refusing — repeated keys, bad structure, or a write request all get rejected. The other buys leniency by rewriting — keys, defaults, comments, booleans and interpolation all change behind your back. The ones that really hurt are not the raised exceptions but the silent divergences in configparser: a string where you expected a number, yes becoming True, a missing file becoming an empty dict, DEFAULT filling in a value. Make defaults explicit, assert types at the boundary, and load the required file with read_file(); those three habits keep almost every silent rewrite out of production.
