---
title: "TypedDict Is Just a dict: Three Declarations, 26 Cases"
lang: en
slug: 2026-12-02-typeddict-is-just-a-dict-three-declarations-26-cas-en
published: 2026-12-02
html_url: https://yaohehe.github.io/2026-12-02-typeddict-is-just-a-dict-three-declarations-26-cas-en.html
kind: technical
tags: [Python, Type Hints, JSON]
has_affiliate_links: false
---

The API returned JSON. I had written a TypedDict with every field named and typed. Then an upstream version shipped an extra field, dropped another one, and turned an integer into a string. Nothing complained. The failure surfaced two functions later: can only concatenate str (not "int") to str.

That is not a misconfiguration. That is what the declaration is. The official documentation is blunt about it: At runtime "TypedDict instances" are simply dicts., followed by This expectation is not checked at runtime but is only enforced by type checkers. So I actually put three common declarations in one script, fed them the same broken payloads, and recorded which wall each one actually is.

Everything below was measured: CPython 3.13.14, Windows 11 10.0.26300, mypy 2.4.1 (compiled). Nine runtime combinations were called one by one; 26 constructs went through mypy. Error strings are copied from the output, not paraphrased.

*One payload, three declarations · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Nine Combinations, Five Silent Passes

All three declarations describe the same two fields, x: int and y: int. Three broken payloads: one key missing, one key extra, both values as strings.

| Payload | TypedDict | dataclass | NamedTuple |
|---|---|---|---|
| missing key {"x": 1} | accepted | missing 1 required positional argument: 'y' | same missing error |
| extra key {"x": 1, "y": 2, "z": true} | accepted, z kept | unexpected keyword argument 'z' | same unexpected error |
| wrong value types {"x": "1", "y": "2"} | accepted | accepted | accepted |

Five of the nine cells are green. Two of the four red cells are red only because a function call got the wrong number of arguments — that is Python's call machinery, not type checking. The one column that is actually about types, values arriving as strings, is green in all three rows.

That is the whole problem. You believe the declaration is guarding the data. Only dataclass and NamedTuple happen to guard the argument count on the way in.

## TypedDict Is a dict at Runtime

Same declaration, what comes out:

```
from typing import TypedDict

class Point(TypedDict):
    x: int
    y: int

p = Point(x=1, y=2)
print(type(p).__name__)        # dict
print(p.__class__ is Point)    # False
print(isinstance(p, dict))     # True
```

type(p).__name__ is dict. p.__class__ is Point is False. No custom class instance was created; it is a dict.

The consequences follow in a line:

- Point(x=1) with a key missing: accepted, returns {'x': 1}.
- Point(x=1, y=2, z=3) with an extra key: accepted, z stays and json.dumps will happily send it downstream.
- Point(x="1", y="2") with wrong types: accepted.
- p.x raises AttributeError: 'dict' object has no attribute 'x'.
- Point(x=1)["y"] raises KeyError: 'y' — the first time you read it.

One detail settles the question of what is underneath: Point(1, 2) raises TypeError: dict expected at most 1 argument, got 2. The error names dict, not Point, because the call goes straight to the dict constructor.

So the value of a TypedDict lives entirely between the moment you save the file and the moment the program starts. At runtime it is a fence with no posts. A missing key stays missing until some function reaches for it.

## isinstance Raises, and is_typeddict Is All You Get

The obvious defence fails immediately:

```
isinstance(Point(x=1, y=2), Point)
# TypeError: TypedDict does not support instance and class checks
```

No instance or class checks. issubclass(Point, dict) is True, since it is a dict subclass, but that tells you nothing about the data. The only working introspection is typing.is_typeddict(Point), which returns True here and False for both NamedTuple and dataclass. It answers "is this a TypedDict declaration", not "does this payload match it".

## The Static Layer: 26 Cases, 15 Errors

I ran 26 cases through mypy: the runtime constructs plus the usual misuses. mypy 2.4.1 reported 15 errors and stayed silent on the other 11.

Six of the errors, verbatim:

```
error: Missing key "y" for TypedDict "Point"  [typeddict-item]
error: Extra key "z" for TypedDict "Point"  [typeddict-unknown-key]
error: Incompatible types (expression has type "str", TypedDict item "x" has type "int")  [typeddict-item]
error: Cannot use isinstance() with TypedDict type  [misc]
error: TypedDict "Point" has no key "z"  [typeddict-item]
error: Invalid statement in TypedDict definition; expected "field_name: field_type"  [misc]
```

The last one deserves its own paragraph. Put a method inside a TypedDict class and mypy refuses it with Invalid statement in TypedDict definition, while CPython builds the class without a single complaint. Static layer rejects, runtime accepts — the disagreement runs in the opposite direction from everything else in this article.

Among the 11 silent cases, one matters more than the rest:

```
raw = '{"x": "1"}'
p: Point = json.loads(raw)   # mypy: no error
```

json.loads returns Any, and Any is assignable to everything. At the actual data boundary, the static layer is silent too. Type checking only gets a say once you narrow that Any yourself or add runtime validation.

Another silent case hides in .get(). On a fully required TypedDict, p.get("x") returns int, not int | None, so n: int = p.get("x") passes. Switch the key to total=False or NotRequired and the same line becomes Incompatible types in assignment (expression has type "int | None", variable has type "int"). That difference bites during refactors: promote an optional key to required, forget to delete the null check, and nothing warns you that the check is now dead code.

## total=False and the Keys That Vanish

total=False makes every key optional; Required marks the exceptions. The runtime metadata looks right:

```
class Plain(TypedDict, total=False):
    req: Required[int]
    opt: int

print(Plain.__required_keys__)   # frozenset({'req'})
print(Plain.__optional_keys__)   # frozenset({'opt'})
```

And yet Plain() builds an empty dict with no complaint. __required_keys__ is introspection, not enforcement.

ReadOnly, added in 3.13, is the same story. __readonly_keys__ lists the marked keys correctly, while the documentation states plainly: There is no runtime checking for this property. I assigned r["id"] = 99 and the dict changed on the spot.

## Postponed Annotations Make the Check Lie

This is the one most likely to sit quietly in a codebase. Add from __future__ import annotations to the same class:

```
from __future__ import annotations
from typing import TypedDict, Required

class Mixed(TypedDict, total=False):
    req: Required[int]
    opt: int

print(Mixed.__required_keys__)   # frozenset()
```

The required key disappears from the set; every key is now considered optional. Writing the annotation as a string, req: "Required[int]", produces the same empty frozenset.

The documentation has a note explaining why: with postponed evaluation, annotations are not evaluated when the TypedDict is defined, so the runtime introspection behind __required_keys__ and __optional_keys__ may not work, and the values may be incorrect.

The damage compounds. A self-check function written the natural way —

```
missing = td.__required_keys__ - data.keys()
```

— returns an empty set forever in a project using postponed annotations. The gate you built reports zero problems on every payload. And nothing in CPython 3.13 warns you, even though the __future__ import is still common.

The way around it is typing.get_type_hints(Mixed, include_extras=True). There, req comes back as typing.Required[int] and opt as the bare int class object, so you have to strip the wrapper yourself. Without include_extras=True, Required and NotRequired are removed and you cannot tell which key was required.

## NamedTuple's Two Silences

A NamedTuple is a real tuple subclass: isinstance works, issubclass(NP, tuple) is True. The price is the entire tuple semantics:

```
print(NP(1, 2) == (1, 2))     # True
print(NP(1, 2) == NP2(1, 2))  # True — two different NamedTuple types
```

The second line is the trap. Two NamedTuples with entirely different field names and types compare equal whenever their values match, because equality is tuple equality. As dict keys it gets worse:

```
{NP(1, 2): "namedtuple", (1, 2): "tuple"}
# {'NP(x=1, y=2)': 'tuple'} — one key, second write wins
```

Same hash, so the later entry overwrites the earlier one, silently. If a cache key is a NamedTuple in one place and a bare tuple in another, they collide.

The rest of the behaviour: NP(1, 2)[0] returns 1, indexing around the field names (the static layer catches it — n: str = p[0] errors); NP(1) raises NP.__new__() missing 1 required positional argument: 'y'; an extra keyword raises unexpected keyword argument 'z'. Arity is enforced. Value types are not: NP(x="1", y="2") succeeds.

## dataclass Guards Arity, Not Values

The generated __init__ is strict about argument count:

```
DC(x=1, y=2, z=3)  -> TypeError: DC.__init__() got an unexpected keyword argument 'z'
DC(1)              -> TypeError: DC.__init__() missing 1 required positional argument: 'y'
```

But DC(x="1", y="2") is accepted, and the failure only appears at + 1. DC(1, 2) == (1, 2) is False, which is cleaner than NamedTuple: no accidental equality with a plain tuple.

For metadata, dataclasses.fields(DC) works, while fields(Point) raises TypeError: must be called with a dataclass type or instance. On the NamedTuple side, the old _field_types attribute is gone in 3.13 (hasattr returns False); use __annotations__ or get_type_hints instead.

## A Twelve-Line Validator That Actually Runs

Since none of the three holds at runtime, validate at the boundary. This version handles parameterised generics, nested TypedDicts, missing and extra keys:

```
import typing
from typing import get_type_hints

def check(td, data, path=""):
    types = get_type_hints(td)
    problems = []
    for k in sorted(td.__required_keys__ - data.keys()):
        problems.append(f"{path}{k}: missing")
    for k in sorted(data.keys() - types.keys()):
        problems.append(f"{path}{k}: extra")
    for k, t in types.items():
        if k not in data:
            continue
        v = data[k]
        if typing.is_typeddict(t):
            if not isinstance(v, dict):
                problems.append(f"{path}{k}: expected object")
            else:
                problems.extend(check(t, v, path + k + "."))
            continue
        origin = typing.get_origin(t)
        if origin is list:
            if not isinstance(v, list):
                problems.append(f"{path}{k}: expected list")
                continue
            inner = typing.get_args(t)[0]
            for i, x in enumerate(v):
                if not isinstance(x, inner):
                    problems.append(f"{path}{k}[{i}]: expected {inner.__name__}")
            continue
        if not isinstance(v, t):
            problems.append(f"{path}{k}: expected {t.__name__}, got {type(v).__name__}")
    return problems
```

Six payloads through it:

- complete and correctly typed → empty list, accepted;
- id missing → ['id: missing'];
- an extra note → ['note: extra'];
- total as a string → ['total: expected int, got str'];
- a string inside items → ['items[1]: expected int'];
- nested object missing qty → ['ship.qty: missing'].

One hole it does not close: total set to True passes, because isinstance(True, int) is True. Catching booleans posing as integers needs an explicit type(v) is bool branch. I am writing that down so you do not treat this as a silver bullet.

Why not collapse it into one isinstance(v, t) call? Because a single list[int] in any annotation makes that call raise TypeError: isinstance() argument 2 cannot be a parameterized generic. My first version did exactly that and rejected all six payloads, including the correct one.

## Troubleshooting: Four Real Errors

### TypedDict does not support instance and class checks

You tried isinstance(data, Point) to validate a payload at runtime. A TypedDict is not a real class and does not support the check. Fix: use typing.is_typeddict when you need to branch on declaration kind, treat the payload as a dict, and validate fields yourself or hand the job to a library such as Pydantic.

### isinstance() argument 2 cannot be a parameterized generic

Your validator called isinstance directly on list[int] or dict[str, int]. Fix: check the outer type with typing.get_origin(t) first, pull the inner type with typing.get_args(t), then test elements one at a time.

### must be called with a dataclass type or instance

You passed a TypedDict or NamedTuple to dataclasses.fields(). Fix: TypedDict takes get_type_hints() plus __required_keys__; NamedTuple takes _fields plus __annotations__; only dataclass takes fields().

### TypedDict() got an unexpected keyword argument 'closed'

You copied a "closed TypedDict" recipe that passes closed=True. On 3.13.14 the argument does not exist. Fix: drop it. Extra keys cannot be forbidden at runtime, so reject them in your boundary validator instead.

## Which Layer Each Declaration Belongs To

- To stop bad data in production: runtime validation only. Write it or adopt a library; the declaration will not do it.
- To stop mistakes before commit: mypy helps, but it caught 15 of 26 constructs here, and it cannot see through the json.loads path because the result is Any.
- To express structure in code: TypedDict when the data already is a dict (HTTP headers, JSON bodies); dataclass when you want methods, defaults and a strict constructor; NamedTuple for small, stable, hashable return values — remembering that it equals a plain tuple.

I started with TypedDict because the API hands back a dict. I later moved the outer object to a dataclass, purely because it complains the moment I forget a field, and kept TypedDict for the key names that vary, with a validator in front. All three earn their place, each on its own layer.

## FAQ

**Q: Can a TypedDict be used as the second argument to isinstance?**

No. It raises TypeError: TypedDict does not support instance and class checks. There is no instance to check: type(Point(x=1, y=2)) is dict.

**Q: Why is __required_keys__ empty?**

Check for from __future__ import annotations, or annotations written as strings. Under either, annotations are not evaluated at class definition, so the attributes can be wrong — the documentation says so explicitly. Use get_type_hints(..., include_extras=True) and strip Required yourself.

**Q: NamedTuple versus dataclass: which do I choose?**

NamedTuple when you need hashability, tuple unpacking, and a small stable field set — but remember it equals any tuple with the same values, which matters for cache keys. dataclass when you need defaults, methods, and a constructor that rejects the wrong number of arguments.

## Related Reading

- [dataclass in Python 3.13: what the decorator generates at class creation](https://yaohehe.github.io/2026-11-26-dataclasses-nine-silent-rewrites-i-measured-en.html) — that piece measures the generation layer; this one measures what a declaration leaves behind at runtime.
- [mypy 2.4.1 first run: six layers that never power on](https://yaohehe.github.io/2026-12-01-mypy-241-first-run-six-layers-that-never-power-on-en.html) — why the checked scope shrinks, which is the same family as the invisible Any above.
- [runtime_checkable protocols: isinstance passes, the call still fails](https://yaohehe.github.io/2026-11-29-python-protocol-isinstance-passes-the-call-fails-en.html) — another path where only presence is checked, never the signature.
