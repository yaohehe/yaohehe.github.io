---
title: "Python Enum: Nine Silent Rewrites I Measured in 3.13"
lang: en
slug: 2026-12-19-python-enum-nine-silent-rewrites-i-measured-in-313-en
published: 2026-12-19
html_url: https://yaohehe.github.io/2026-12-19-python-enum-nine-silent-rewrites-i-measured-in-313-en.html
kind: technical
tags: [Python, Enum, troubleshooting]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-19-python-enum-intenum-auto.html
---

**TL;DR**: I ran nine "wrong but no error" Enum cases on CPython 3.13.14. The three most expensive: (1) two members with the same value make the second an alias that vanishes from list(Color) and drops len() by one; (2) an IntEnum member and the equal integer share a hash, so the later dict write overwrites the earlier value; (3) auto() in 3.13 takes "highest value seen plus one", so crossing a manual value changes the result versus 3.12. This is a pure technical test with no promotional or affiliate links.

Why write about Enum at all? It looks like a tool that just names constants and can hardly go wrong. But while tracing a config-parsing bug I found an enum meant to have three members iterating with only two, and a state table keyed by IntEnum whose row count stayed flat after a third write. Neither raised, neither warned, and the exit code was 0. So I cross-checked the official docs (docs.python.org/3/library/enum.html) and What's New for 3.11/3.12/3.13 line by line, then measured each case on local CPython 3.13.14, and wrote up the nine rewrites that are easiest to miss.

*Technologies referenced · icons from Simple Icons (CC0)*

## Environment and method

Every result comes from one machine: Windows 11 10.0.26300, CPython 3.13.14 (enum.py in the interpreter's Lib/enum.py). I used three probe scripts to build minimal cases, printing the real return value or the exact exception text of each expression, then cross-checked against the official docs and What's New version notes. Wherever a version boundary matters, I state that this is what 3.13.14 does and that older versions differ.

One note on data: every number below (a len() going from 3 to 2, a dict going from two keys to one, auto() yielding 11 instead of 3) is read from a local run, not copied from the docs.

*Six checks a value passes from definition to read · diagram drawn from this article*

## Trap 1: equal-value members become aliases and vanish from iteration

This one bit me the hardest. Define two members with the same value:

```
from enum import Enum

class Color(Enum):
    RED = 1
    CRIMSON = 1
    GREEN = 2

print(list(Color))              # [<Color.RED: 1>, <Color.GREEN: 2>]
print(len(Color))               # 2
print(list(Color.__members__))  # ['RED', 'CRIMSON', 'GREEN']
print(Color.CRIMSON is Color.RED)  # True
print(Color.CRIMSON.name)       # 'RED'
```

CRIMSON did not disappear — it became an alias of RED. The official docs say an enum "can be iterated over to return its canonical (i.e. non-alias) members in definition order": iteration skips aliases. But __members__ is "a mapping of every enum name to its member, including aliases" — the alias is still there.

**Why it is dangerous**: if a backend builds a dropdown of "all statuses" with list(Status), an alias status never appears as an option. Yet when a user submits that alias value, Status(value) accepts it — producing a "not in the list but accepted on input" inconsistency.

**Fix**: to iterate every name including aliases, use Color.__members__; to make a duplicate value raise, add the @unique decorator (see trap 7).

## Trap 2: value lookup and name lookup are two interfaces

Enum has two entry points that both look like "get me a member", but their lookup spaces and failure modes differ:

```
class Color(Enum):
    RED = 1
    GREEN = 2

Color['RED']     # <Color.RED: 1>  by name, brackets
Color(1)         # <Color.RED: 1>  by value, parens
Color('RED')     # ValueError: 'RED' is not a valid Color
Color['NOPE']    # KeyError: 'NOPE'
Color(99)        # ValueError: 99 is not a valid Color
```

I confirmed by measurement: value lookup (Color('red'), Color(99)) raises ValueError, name lookup (Color['NOPE']) raises KeyError — different exception types. Many people pass a member-name string into the parens, get ValueError: 'RED' is not a valid Color, and assume it is a capitalization problem.

**Fix**: if the config stores names, use Color[name] and catch KeyError; if it stores values, use Color(value) and catch ValueError. Do not mix them.

## Trap 3: IntEnum hash collisions overwrite dict keys

This is the trap that kept the row count of the state table I was tracing flat:

```
from enum import IntEnum

class Num(IntEnum):
    ONE = 1
    TWO = 2

d = {Num.ONE: 'enum', 1: 'int'}
print(d)    # {<Num.ONE: 1>: 'int'}

print(Num.ONE == 1)              # True
print(hash(Num.ONE) == hash(1))  # True
print(set([Num.ONE, 1, True]))   # {<Num.ONE: 1>}
```

An IntEnum member and the equal integer are "equal with the same hash", so a dict and a set treat them as one key. In {Num.ONE: 'enum', 1: 'int'}, the later 'int' overwrites the earlier 'enum'; the key object stays as the first-inserted Num.ONE but its value is now the latter — **it looks like an enum key whose value was silently changed by the integer row, the hardest kind to spot**.

set([Num.ONE, 1, True]) collapses three into one, because True also equals 1 and hashes to 1.

The official docs state IntEnum "members are also integers", and What's New 3.11 says " __str__() is now int.__str__() to better support the replacement of existing constants use-case". That deliberate "act like an integer" design is the root of the collision.

**Fix**: keep one type for table keys — either all IntEnum or all int, never mixed. When the type must be distinguished, use a plain Enum instead of IntEnum.

## Trap 4: StrEnum str and format differ from a plain Enum

StrEnum, added in 3.11, makes members "also strings", but the output behavior needs care:

```
from enum import Enum, StrEnum

class HTTP(StrEnum):
    GET = "get"

class Plain(Enum):
    A = "a"

print(str(HTTP.GET))     # 'get'
print(f'{HTTP.GET}')     # 'get'
print(HTTP.GET.upper())  # 'GET'
print(str(Plain.A))      # 'Plain.A'
```

str() of a StrEnum returns the member's value ('get'); a plain Enum returns 'Plain.A'. The docs say StrEnum "members are also strings" and with auto "defaults to the lower-cased version of the member name". The docs also warn that some places still need an explicit str(MyStrEnum.MY_MEMBER) — do not assume a string everywhere.

**Fix**: when building URLs, writing logs, or serializing, take .value explicitly from a plain Enum; StrEnum saves that step, but verify any isinstance(x, str) check by measurement.

## Trap 5: auto() takes the highest value in 3.13

This version boundary deserves its own section. I built a minimal case that tells the old and new behavior apart — the last manual value is not the maximum:

```
from enum import Enum, auto

class MixOrder(Enum):
    A = auto()   # 1
    B = 10       # manual, highest so far
    C = 2        # manual, last seen value is 2
    D = auto()   # 3.13 gives 11; 3.12 would give 3

print([(m.name, m.value) for m in MixOrder])
# [('A', 1), ('B', 10), ('C', 2), ('D', 11)]
```

The official docs are explicit: "Changed in version 3.13: Prior versions would use the last seen value instead of the highest value." Before 3.13, "last seen value" was used; from 3.13, "highest value seen".

I read the local Lib/enum.py source of _generate_next_value_ to confirm the mechanism: last_value = sorted(last_values).pop() — sort and take the maximum, then add 1. Measured MixOrder.D == 11 (not 2+1=3 from the last seen value), matching the docs.

auto() also follows different rules per enum type. The docs: for Enum/IntEnum it is "highest value seen plus one"; for Flag/IntFlag "the first power-of-two greater than the highest value seen"; for StrEnum "the lower-cased version of the member's name". I measured the Flag auto sequence as 1/2/4 and StrEnum's HTTP_GET as 'http_get', both matching the docs.

**Fix**: wherever auto() is mixed with manual values, do not assume contiguous numbers across Python versions. To be stable, write every value by hand and assert member values in tests.

## Trap 6: Flag combos, aliases and out-of-range values

A Flag also creates aliases through bit combinations, and an out-of-range value raises by default:

```
from enum import Flag

class Perm(Flag):
    R = 4
    W = 2
    X = 1
    RW = R | W

combo = Perm.R | Perm.W
print(combo)              # Perm.RW
print(combo.value)        # 6
print(list(Perm))         # [Perm.R, Perm.W, Perm.X]  RW is an alias, not iterated
print(Perm(6) is Perm.RW)  # True
```

Perm.R | Perm.W returns the defined combination member RW (value 6), and Perm(6) looks up the same one. RW is an alias of R|W, so it is absent from list(Perm) — the same mechanism as trap 1.

An out-of-range value raises ValueError by default; here is the exact text (angle brackets written as entities so the code renders on a web page):

```
Perm(8)
# ValueError: <flag 'Perm'> invalid value 8
#   given 0b0 1000
#   allowed 0b0 0111
```

**Fix**: to tolerate unknown bits, use a FlagBoundary strategy such as boundary=KEEP; What's New 3.11 confirms the boundary parameter and FlagBoundary were added in 3.11.

## Trap 7: @unique and duplicate names turn silent aliases into loud errors

@unique is the guard against trap 1. Two measured errors:

```
from enum import Enum, unique

class Color(Enum):
    RED = 1
    CRIMSON = 1

unique(Color)
# ValueError: duplicate values found in <enum 'Color'>: CRIMSON -> RED

@unique
class Bad(Enum):
    A = 1
    A = 2
# TypeError: 'A' already defined as 1
```

The first is a duplicate value (alias), for which @unique raises ValueError; the second is a duplicate member name, which raises TypeError at class-definition time. The docs also show verify(UNIQUE), whose error is ValueError: aliases found in <enum 'Color'>: CRIMSON -> RED — different wording from @unique.

**Fix**: add @unique to important enums in production so that "I thought these were different members but they share a value" blows up at startup instead of quietly losing one at iteration time.

## Trap 8: name clashes and members that cannot be re-instantiated

Two errors tied to "members are singletons" that come up often in troubleshooting:

```
Color.RED()       # TypeError: 'Color' object is not callable
```

A member is created at class-definition time; it is not a callable class, so calling it again raises TypeError.

```
class Child(Color):
    YELLOW = 3
# TypeError: <enum 'Child'> cannot extend <enum 'Color'>
```

An enum with members cannot be subclassed (the docs say so explicitly); to reuse behavior, define a member-free mixin instead.

## Trap 9: _missing_ dynamic members and JSON serialization

_missing_ can fall back when a value lookup fails, but the member it returns does not enter iteration:

```
from enum import IntEnum
import json
from enum import Enum, StrEnum

class Coerce(IntEnum):
    ONE = 1
    TWO = 2
    @classmethod
    def _missing_(cls, value):
        if isinstance(value, str) and value.isdigit():
            return cls(int(value))

x = Coerce('2')
print(x)                         # Coerce.TWO
print(x is Coerce.TWO)           # True
print([m.name for m in Coerce])  # ['ONE', 'TWO']
```

Coerce('2') returns the existing TWO, not a new member, so the iteration list is unchanged. But if _missing_ dynamically creates a new value, that value will not appear in list(), and deserializing it can yield an object "not in the enum" — an edge case worth a test.

The serialization difference is also worth recording:

```
class HTTP(StrEnum):
    GET = "get"

class Plain(Enum):
    A = "a"

json.dumps(HTTP.GET)   # '"get"'   StrEnum member serializes directly
json.dumps(Plain.A)    # TypeError: Object of type Plain is not JSON serializable
```

A plain Enum member cannot be json.dumps-ed directly; take .value first. A StrEnum can, because it is a string subclass.

## Troubleshooting: three real errors and their fixes

These three errors really fired during my measurement; I copied the exact text and give each as symptom, cause, and fix.

**Error one: ValueError: 'RED' is not a valid Color.** Symptom: passing the member-name string 'RED' into the parens Color('RED') expecting a member, but it raises. Cause: parens are value lookup and only recognize 1; 'RED' is not a defined value. Fix: use brackets Color['RED'] for name lookup, or map the string to a value first.

**Error two: ValueError: duplicate values found in <enum 'Color'>: CRIMSON -> RED.** Symptom: calling unique(Color) on an alias-bearing class (or adding @unique) raises at startup. Cause: two members share a value, the second is an alias, and @unique forbids aliases. Fix: delete the duplicate member, or accept that it is an alias, drop @unique, and iterate via __members__.

**Error three: ValueError: 99 is not a valid Num (the str(Num(99)) case).** Symptom: converting an external integer into an IntEnum raises when the value is out of range, and the log looks like str() is to blame. Cause: Num(99) fails value lookup first; str() never runs. Fix: check 99 in Num.__members__.values() before converting, or catch ValueError and report the legal values.

## A decision list: which Enum to use when

- Just a fixed set of constants with one-to-one name/value → plain Enum, iterate with list(), use __members__ for all names.
- Constants are really integers and must mix with existing integer constants → IntEnum, but **never mix them with integers as dict keys** (trap 3).
- Constants are really strings, to be put in URLs or serialized → StrEnum (3.11+), mind the format/str difference (trap 4).
- Bits are switches to combine → Flag / IntFlag, set an explicit boundary policy for out-of-range values (trap 6).
- Values should be assigned automatically → auto(), but write values by hand and assert them across versions; do not rely on 3.13's "highest plus one" (trap 5).

## FAQ

**Q: Why is len(Color) smaller than the number of names in __members__?**

A: Equal-value members become aliases; len() and iteration count only canonical members, while aliases live only in __members__. @unique makes a duplicate value raise.

**Q: Do IntEnum members and integers really break dict keys when mixed?**

A: Yes. They are equal with the same hash, hence one key, and the later write wins. Keep one key type, or use a plain Enum.

**Q: auto() differs between 3.12 and 3.13 — how do I stay compatible?**

A: 3.13 takes the highest value seen plus one; 3.12 takes the last seen value plus one. For stable values, write all of them by hand, avoid mixing auto() with manual values, and assert the numbers in tests.

**Q: Why can't a plain Enum member be json.dumps-ed?**

A: It is not a string or number subclass, so json does not recognize it. Take .value, or switch to StrEnum / IntEnum.

**Q: Is the ValueError from @unique the same as from verify(UNIQUE)?**

A: The wording differs: @unique says duplicate values found in ..., verify(UNIQUE) says aliases found in .... Both intercept aliases; pick one.

## Wrap-up

The nine Enum rewrites come from three design choices: the alias mechanism (traps 1/6/7), "acting like a native type" in IntEnum/StrEnum (traps 3/4), and default-value changes across versions (trap 5). None raises, so reading the code rarely reveals them; you have to run the cases and look at the real return values. My advice is simple: add @unique to important enums, be deliberate about aliases when iterating, and never depend on the exact number from auto() across versions.

For more measured "silent rewrites" in the standard library, see my hands-on pieces on [Protocol's isinstance checks: what passes the call and what fails](https://yaohehe.github.io/2026-11-29-python-protocol-isinstance-passes-the-call-fails-en.html), [seven silent rewrites in a pickle round-trip](https://yaohehe.github.io/2026-12-02-python-pickle-round-trip-seven-silent-rewrites-en.html), and [six cache-key hits you did not expect in lru_cache](https://yaohehe.github.io/2026-12-19-python-lru_cache-cache-keys-six-hits-you-did-not-e-en.html) — all measured locally with the same method.
