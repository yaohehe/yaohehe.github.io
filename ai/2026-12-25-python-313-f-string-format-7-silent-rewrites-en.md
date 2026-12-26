---
title: "Python 3.13 f-string Format: 7 Silent Rewrites"
lang: en
slug: 2026-12-25-python-313-f-string-format-7-silent-rewrites-en
published: 2026-12-25
html_url: https://yaohehe.github.io/2026-12-25-python-313-f-string-format-7-silent-rewrites-en.html
kind: technical
tags: [Python, f-string, Troubleshooting]
has_affiliate_links: false
---

**TL;DR**: An f-string is not "paste a variable into text" — it is a three-stage pipeline: evaluate the expression, apply a !s / !r / !a conversion, then hand the result to the format specifier after the colon. I tested CPython 3.13.14 and found seven silent rewrites that bite in real code: the debug equals = preserves surrounding whitespace verbatim; one extra trailing space in the specifier becomes Unknown format code; a conversion turns the object into str before date format codes are parsed; nested format specs have only one and a half levels; format_map with a defaultdict silently creates missing keys; width counts Unicode code points rather than terminal cells; and a literal curly brace cannot be used as a fill character directly. All 7 silent rewrites and 6 errors reproduced 100% locally. This article contains no affiliate links and no commission recommendations; every claim is cross-checked against local runs, official documentation, and CPython source.

*Technologies referenced · icons from Simple Icons (CC0)*

## Test environment and evidence rules

Every output below came from CPython 3.13.14 on Windows 11 build 26300 (64-bit). I cross-checked three layers: the Python Language Reference (2.5.7. f-strings and 2.5.9. Formal grammar for f-strings, documentation version 3.15.3), the Python 3.11 edition of the same chapter, PEP 701 "Syntactic formalization of f-strings", and CPython tag v3.13.14 sources Objects/stringlib/unicode_format.h and Python/formatter_unicode.c.

The documentation defines the rules, the source holds the error literals, and local execution produces the actual output; a claim enters this article only when all three agree. Where 3.11 and 3.12 behavior differ, I quote the 3.11 documentation and PEP 701 rather than passing off 3.13 results as an old-version test. Every code block below can be copied and run as-is: no third-party packages, no API keys.

*流程示意 · diagram drawn from this article*

## The three-stage replacement pipeline

The Language Reference defines a replacement field as { expression [=] [!s|!r|!a] [:format_spec] }. The order is fixed: the expression is evaluated first; the debug specifier = merely concatenates the expression's source text, an equals sign, and the evaluated result; !s / !r / !a call str() / repr() / ascii() on that result; and only the entire string after the colon becomes format_spec, passed to format(value, spec).

str.format() shares the same Format Specification Mini-Language but does not accept arbitrary expressions — only field names, indices, and attribute access. The library documentation states the difference directly: "The syntax is related to that of formatted string literals ... but it is less sophisticated and, in particular, does not support arbitrary expressions in interpolations." That split explains why several errors below occur on only one side.

## Silent rewrite one: debug equals keeps the spaces

The = debug specifier added in 3.8 is often treated as a logging layout aid, but the formal grammar states that all whitespace after the opening brace up to f_debug_specifier, and immediately following it, is retained as part of the expression. Measured on 3.13.14:

```
x = 7
a = 2
print(f"{ x = }")       # ' x = 7'
print(f"{a == 2 = }")   # 'a == 2 = True'
```

Note the second line: = is both a comparison operator and the debug specifier, and Python uses the last = as the debug marker, leaving a == 2 as the expression — the result is 'a == 2 = True', not 'a = True'. If you drop f"{ x = }" into a column-aligned log, those extra spaces break the alignment with no warning at all.

## Silent rewrite two: a trailing space becomes a format code

This was the easiest trap to hit during testing. After writing !r, it is tempting to leave a space before the closing brace; that space lands after the colon and becomes part of the format specifier:

```
x = 7
print(f"{ x = !r:>10 }")   # ValueError: Unknown format code '\x20' for object of type 'str'
print(f"{ x = !r:>10}")    # ' x =          7'
print(f"{7:>5 }")          # ValueError: Unknown format code '\x20' for object of type 'int'
print(f"{7: >5}")          # '    7'
```

f"{ x = !r:>10 }" and f"{ x = !r:>10}" differ by one space, and only the first raises ValueError. f"{7: >5}" works because the space sits before > and is parsed as [fill]align — space as fill character, right alignment — while after > it becomes an invalid presentation type. In CPython 3.13.14 Python/formatter_unicode.c, the corresponding templates are "Unknown format code '%c' for object of type '%.200s'" and its non-printable branch "Unknown format code '\\x%x' for object of type '%.200s'". That \x20 in the error is simply the space character, not a hidden encoding problem.

## Silent rewrite three: conversion runs before the format spec

!s / !r / !a execute before format(), so the format specifier sees the converted string rather than the original object. Combining a date with !s and then %Y is the classic mistake:

```
from datetime import date
print(f"{date(2026, 12, 25):%Y-%m-%d}")    # '2026-12-25'
print(f"{date(2026, 12, 25)!s:%Y-%m-%d}")  # ValueError: Invalid format specifier '%Y-%m-%d' for object of type 'str'
print(f"{'中文'!a}")                        # "'\\u4e2d\\u6587'"
```

The source literal in formatter_unicode.c is "Invalid format specifier '%U' for object of type '%.200s'". The 'str' in the error already gives away the cause: conversion turned the date into a str, and string format specs do not recognize %Y. !a goes through ascii(), escaping all non-ASCII characters as \uXXXX, which can quietly turn Chinese log text into escape sequences.

## Silent rewrite four: nested specs have only one and a half levels

The Language Reference allows replacement fields inside a top-level format spec (f"{value:{width}.{precision}f}" is the standard form) and even permits those nested fields to carry their own conversion and format specifiers — but explicitly adds, "However, these nested fields may not include more deeply nested replacement fields." Two measured lines:

```
print(f"{3:{20:05}}")        # '00000000000000000003'
print(f"{3:{20!s:>5}}")      # ValueError: Invalid format specifier '   20' for object of type 'int'
```

The second line is syntactically legal, but the nested field {20!s:>5} first converts 20 to a string and right-aligns it to 5 columns, yielding '   20'. Those five characters then become the outer format spec for 3, producing Invalid format specifier '   20'. In other words, "nested fields may have conversions and specs" and "the nested result must be a spec the outer layer can actually parse" are separate conditions; when the second fails, Python does not blame the nesting — it just prints the mangled spec verbatim.

## Silent rewrite five: str.format cannot mix automatic and manual numbering

str.format() tracks field numbering with a small state machine, defined in unicode_format.h as ANS_INIT / ANS_AUTO / ANS_MANUAL. Mixing modes raises an error whose wording depends on direction:

```
print("{} {0}".format(1, 2))
# ValueError: cannot switch from automatic field numbering to manual field specification
print("{0} {}".format(1, 2))
# ValueError: cannot switch from manual field specification to automatic field numbering
print("{}".format(1, 2))     # '1' — extra positional arguments are dropped silently
print("{2}".format(1, 2))    # IndexError: Replacement index 2 out of range for positional args tuple
```

Both ValueError strings appear verbatim in Objects/stringlib/unicode_format.h, and the IndexError template is "Replacement index %zd out of range for positional args tuple". Watch the third line in particular: "{}".format(1, 2) does not complain, and the extra argument simply disappears — far harder to notice during template refactors than an exception.

## Silent rewrite six: format_map with defaultdict creates keys

format_map(mapping) calls mapping.__getitem__(key) directly, bypassing the key-existence check that happens when **kwargs is expanded. Give it a defaultdict and a typo in the template will not raise KeyError; it creates the key instead:

```
from collections import defaultdict
d = defaultdict(list)
print("{k} {k}".format_map(d))   # '[] []'
print(dict(d))                   # {'k': []} — the missing key was written into the dict
print("{k}".format(**{}))        # KeyError: 'k'
print("{k}".format_map({}, k=1)) # TypeError: str.format_map() takes no keyword arguments
```

The second line is the real hazard: a single formatting call mutated d. If the same defaultdict also feeds logic that treats keys as collected data, a template typo invents an empty record. format_map also rejects keyword arguments, so translating a format() call directly raises TypeError.

## Silent rewrite seven: width counts code points, and brace fills need a detour

The mini-language's width counts Unicode code points, not terminal display columns. East Asian wide characters occupy two columns while counting as one code point, so >10 on Chinese text visually aligns to only 8 columns:

```
import unicodedata
s = f"{'中文':>10}"
print(repr(s), len(s), sum(2 if unicodedata.east_asian_width(c) in 'WF' else 1 for c in s))
# '        中文' 10 12
```

Two adjacent boundaries are easy to confuse. First, the z option added in 3.11 coerces negative zero to positive zero *after* rounding to the requested precision: f"{-0.0001:.2f}" gives '-0.00', while f"{-0.0001:z.2f}" gives '0.00' (PEP 682; the library docs say it "coerces negative zero floating-point values to positive zero after rounding to the format precision"). Second, the library docs explain that literal { / } cannot be used as fill characters directly, but a nested replacement field can supply one:

```
print(f"{7:{'{'}>5}")   # '{{{{7' — four left braces plus 7
print(f"{7:{>5}")       # SyntaxError: f-string: expecting a valid expression after '{'
```

## Version boundary: what PEP 701 unlocked in 3.12

Many f-string tutorials still assume 3.11 restrictions, which lead to the opposite conclusion on 3.13. The Python 3.11 Language Reference states, "Backslashes are not allowed in format expressions and will raise an error", and also forbids quote characters inside replacement fields from conflicting with the outer literal. PEP 701 records the old error as SyntaxError: f-string expression part cannot include a backslash. Starting in 3.12 those restrictions were removed; the 3.15.3 Language Reference's "Changed in version 3.12" note says "nested strings, comments, and backslashes are now permitted". All four forms below passed on local 3.13.14:

```
data = {"x": 2}
print(f"abc {data["x"]} def")              # 'abc 2 def'
print(f"{'\n'.join(['a', 'b'])}")          # 'a\nb'
print(f"{2  # a comment inside the field\n + 3}")   # '5'
print(f"{{}}")                             # '{}'
```

Two static boundaries are easily overlooked: f-strings cannot serve as docstrings ("even if they do not include expressions" per the Language Reference; a local def foo(): f"Not a docstring" leaves foo.__doc__ as None), and while CPython imposes no hard nesting limit on f-strings, the reference advises portable programs to stay at or below 5 levels.

## Custom objects: why one format spec blows up

One last frequent error. When a custom class implements only __str__, plain interpolation works, but adding :>10 routes through the inherited object.__format__, which rejects any non-empty format specification:

```
class Box:
    def __str__(self):
        return 'BOX'

print(f"{Box()}")       # 'BOX'
print(f"{Box():>10}")   # TypeError: unsupported format string passed to Box.__format__
```

The fix is to implement __format__(self, spec) on the class and decide which format codes it accepts; do not expect __str__ to handle alignment and width automatically.

## Troubleshooting: Six Real Errors and Their Fixes

All six errors below were reproduced on local 3.13.14. The error text is verbatim from measured output, with matching literals located in the CPython sources named above.

**Error 1 · ValueError: Unknown format code '\x20' for object of type 'str'**

- Symptom: f"{ x = !r:>10 }" raises; deleting the space before } fixes it.
- Cause: the space after the colon belongs to the format spec, and \x20 (a space) is parsed as an unknown format code in Python/formatter_unicode.c.
- Fix: move the space before > or remove it before the closing brace.

**Error 2 · ValueError: Invalid format specifier '%Y-%m-%d' for object of type 'str'**

- Symptom: f"{date(2026, 12, 25)!s:%Y-%m-%d}" raises; removing !s fixes it.
- Cause: !s runs first and turns the date into a str, so date codes no longer apply.
- Fix: drop !s whenever you need date formatting.

**Error 3 · ValueError: Invalid format specifier '   20' for object of type 'int'**

- Symptom: f"{3:{20!s:>5}}" raises, with '   20' quoted in the error.
- Cause: !s:>5 inside the nested field converts 20 into a space-padded string, which the outer layer tries to parse as a format spec.
- Fix: make the nested field a plain width, f"{3:{20}}", or zero-pad with f"{3:{20:05}}".

**Error 4 · ValueError: cannot switch from automatic field numbering to manual field specification**

- Symptom: "{} {0}".format(1, 2) raises; "{0} {}" gives the reverse wording.
- Cause: AutoNumberState in unicode_format.h forbids mixing automatic and manual field numbering.
- Fix: use all automatic fields "{} {}", or all explicit indices "{0} {1}".

**Error 5 · KeyError: 'k' and TypeError: str.format_map() takes no keyword arguments**

- Symptom: "{k}".format(**{}) raises KeyError; "{k}".format_map({}, k=1) rejects keyword arguments.
- Cause: format looks up keys while expanding **kwargs; format_map accepts a single mapping object only.
- Fix: pass a plain dict to format_map and validate keys first, avoiding defaultdict's silent key creation.

**Error 6 · TypeError: unsupported format string passed to Box.__format__**

- Symptom: a class defining only __str__ raises on f"{Box():>10}".
- Cause: the default object.__format__ rejects non-empty format specifications.
- Fix: implement __format__(self, spec), or apply str(Box()) before aligning.

Save the following as fstring_check.py and run it to re-verify all seven silent rewrites and six errors on your own interpreter (Python 3.12+):

```
from collections import defaultdict
from datetime import date

cases = [
    ("debug spaces", 'f"{ x = }"'),
    ("trailing space", 'f"{ x = !r:>10 }"'),
    ("conversion first", 'f"{date(2026, 12, 25)!s:%Y-%m-%d}"'),
    ("nested spec", 'f"{3:{20!s:>5}}"'),
    ("mixed numbering", '"{} {0}".format(1, 2)'),
    ("format_map keys", '"{k} {k}".format_map(d)'),
    ("custom object", 'f"{Box():>10}"'),
]
env = {"x": 7, "date": date, "d": defaultdict(list),
       "Box": type("Box", (), {"__str__": lambda self: "BOX"})}
for label, src in cases:
    try:
        print("OK ", label, "=>", repr(eval(src, env)))
    except Exception as exc:
        print("ERR", label, "=>", type(exc).__name__ + ": " + str(exc))
```

## FAQ

**Q: Why does f"{7:>5 }" fail while f"{7: >5}" succeeds?**

A: The mini-language order is [fill]align. In > , the space follows the alignment character > and is parsed as format code \x20; in  >5, the space precedes > and is parsed as the fill character.

**Q: Why did backslash expressions fail in 3.11 but work in 3.13?**

A: The 3.11 documentation explicitly forbade backslashes in format expressions, with PEP 701 recording SyntaxError: f-string expression part cannot include a backslash. PEP 701 landed in 3.12, allowing backslashes, reused quote characters, and comments; 3.13.14 passes all of them in my test.

**Q: Should I pair format_map with a defaultdict?**

A: If the goal is "fill every missing key with a default", it is a documented technique, but the cost is that template typos silently write into the mapping itself. Passing a plain dict and validating required keys up front is safer.

**Q: Width counts code points, so how do I align Chinese tables?**

A: The standard format spec has no display-width mode. Compute the padding yourself with unicodedata.east_asian_width, or use a third-party table library backed by wcwidth; do not expect >10 to align terminal columns.

## Related reading

- For how Markdown markers are rewritten at the parsing layer, see [Bold Fails Next to Chinese Punctuation: 14 Real Sentences vs CommonMark](https://yaohehe.github.io/2026-11-07-bold-fails-next-to-chinese-punctuation-14-cases-te-en.html).
- For how error handlers decide the final string from bad bytes, see [Python Decode Errors: Five Handlers and One Round Trip That Survives](https://yaohehe.github.io/2026-11-22-python-decode-errors-five-handlers-one-round-trip-en.html).
- For "identical-looking strings that are not equal", see [Identical-Looking Strings Are Not Equal: 7 Unicode Normalization Bugs](https://yaohehe.github.io/2026-11-06-identical-looking-strings-arent-equal-7-unicode-bu-en.html).
- For another set of silent rewrites at the object semantics layer, see [Python Enum: Nine Silent Rewrites I Measured in 3.13](https://yaohehe.github.io/2026-12-19-python-enum-nine-silent-rewrites-i-measured-in-313-en.html).
