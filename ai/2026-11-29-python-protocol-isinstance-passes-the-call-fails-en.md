---
title: "Python Protocol: isinstance Passes, the Call Fails"
lang: en
slug: 2026-11-29-python-protocol-isinstance-passes-the-call-fails-en
published: 2026-11-29
html_url: https://yaohehe.github.io/2026-11-29-python-protocol-isinstance-passes-the-call-fails-en.html
kind: technical
tags: [Python, Type System, Static Typing]
has_affiliate_links: false
---

I added a three-line type check to a plugin system: if isinstance(obj, Runner) passes, hand the object to the caller and let it run. On the first day in production the logs filled with TypeError, and that isinstance never once returned False.

I then pointed mypy 2.4.1 at the same file. It reported Success: no issues found.

Two checkers said yes, the program still crashed. They were not answering the same question. isinstance answers "are these member names present". mypy answers "are the signatures compatible". The thing that actually broke the program was a third check neither of them performs: binding arguments at the call site.

This article separates the three: what the runtime check really inspects, where static checking silently looks away, and what kind of "double green light, guaranteed failure" combination the two produce when stacked. Every number below was measured on CPython 3.13.14 with mypy 2.4.1, and the scripts are copy-pasteable. Nothing here is a product recommendation, and this article contains no affiliate links.

*How a false green light forms · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## The short version: two checkers, two rulebooks

Here is the whole picture in one table. Every trap later maps back to a row.

| Where the check happens | What it looks at | What it ignores | How it fails |
|---|---|---|---|
| isinstance on a runtime_checkable Protocol | whether each member name can be retrieved | signatures, arity, return types, callability | returns True and says nothing |
| mypy | signatures, attribute types, variance | the real runtime object, anything inside Any | emits an error, or stays silent because it cannot see |
| the actual call | argument binding, use of the return value | nothing | TypeError / AttributeError |

The mypy documentation states the first row's limit in one sentence:

> isinstance() with protocols is not completely safe at runtime. For example, signatures of methods are not checked. The runtime implementation only checks that all protocol members exist, not that they have the correct type.

So the runtime check is semantically the same as "all these names can be found". The typing specification (originally PEP 544) puts it even more bluntly: treat isinstance(obj, Iterator) as a shorter way of writing hasattr(x, '__iter__') and hasattr(x, '__next__').

## Environment and the minimal reproduction

Windows 11 (10.0.26300) with CPython 3.13.14. mypy goes into an isolated directory so the main interpreter stays clean; uninstalling means deleting a folder.

```
python --version
# Python 3.13.14

python -m pip install --target .mypyenv mypy==2.4.1
PYTHONPATH=.mypyenv python -m mypy --version
# mypy 2.4.1 (compiled: yes)
```

The reproduction is ten lines:

```
from typing import Protocol, runtime_checkable

@runtime_checkable
class Runner(Protocol):
    def run(self, times: int) -> str: ...

class NoArgRunner:
    def run(self) -> str:
        return "ok"

print(isinstance(NoArgRunner(), Runner))
```

That prints True. The very next line, NoArgRunner().run(3), raises TypeError: NoArgRunner.run() takes 1 positional argument but 2 were given. Nothing between those two lines warned you.

## Trap 1: presence is enough, even with the wrong arity

Runner declares exactly one member name. Since 3.12 the runtime implementation walks __protocol_attrs__ and calls inspect.getattr_static for each name: found means present, missing means break. Not a single byte of the signature is compared.

So three different signature errors all pass:

```
class NoArgRunner:
    def run(self) -> str:          # one argument short
        return "ok"

class ExtraRequired:
    def run(self, times: int, force: bool) -> str:   # one required argument too many
        return "ok"

class WrongReturn:
    def run(self, times: int) -> int:                # wrong return type
        return 42
```

All three isinstance calls return True. The first raises takes 1 positional argument but 2 were given on the call, the second raises missing 1 required positional argument: 'force', and the third happily returns 42 with no complaint at all.

The third case is the dangerous one. An arity mismatch at least crashes on the first call. A wrong return type can travel for a while and only explode at some str.upper() far away from the origin, by which time the stack has lost the scene.

## Trap 2: the member can be a string, and it explodes later

If presence is all that matters, replacing a method with an attribute still passes:

```
class AttrString:
    run = "not a method"

print(isinstance(AttrString(), Runner))   # True
AttrString().run(1)                        # TypeError: 'str' object is not callable
```

'str' object is not callable sends most people looking for "did I pass the wrong object", while the real cause is that callability was never part of the check.

Curiously, writing None in the same slot flips the answer:

```
class AttrNone:
    run = None

print(isinstance(AttrNone(), Runner))   # False
```

CPython's typing.py has a dedicated branch for it:

```
val = getattr_static(instance, attr)
if val is None and attr not in cls.__non_callable_proto_members__:
    break
```

A method member explicitly set to None reads as "deliberately disabled", so the check fails. Data members are not covered by that exclusion, so None does not block. Same None, two opposite outcomes.

## Trap 3: None is rejected for method members and accepted for data members

Run both sides and the asymmetry is hard to miss:

```
@runtime_checkable
class WithData(Protocol):
    tag: str

class DataNone:
    tag = None

class DataMissing:
    pass

print(isinstance(DataNone(), WithData))     # True  - None still counts as present
print(isinstance(DataMissing(), WithData))  # False - the name does not exist at all
```

DataNone passes, and the moment downstream code calls obj.tag.strip() you get AttributeError: 'NoneType' object has no attribute 'strip'. Another "passes the check, fails on use" shape, and stealthier than the method case: None is a perfectly legal value, and whether static checking catches it depends on whether mypy can see where the None came from.

## Trap 4: __slots__ counts as present even when nothing was assigned

This is the one I find easiest to overlook. Declare a field with __slots__ and never assign it:

```
class SlotUnset:
    __slots__ = ("tag",)

print(isinstance(SlotUnset(), WithData))    # True
SlotUnset().tag                             # AttributeError
```

The reason is getattr_static. It does not read the instance dictionary; it looks up descriptors on the type. __slots__ creates a member_descriptor on the class, so getattr_static(instance, "tag") returns that descriptor object rather than the value, and never raises AttributeError.

In other words, a name in __slots__ means "declared equals present", and whether it holds a value is irrelevant. This trap drives the wedge between "the attribute exists" and "the attribute is usable" as far as it will go.

## Trap 5: data protocols cannot use issubclass, and class objects disagree with instances

A protocol with data members is rejected outright by issubclass:

```
@runtime_checkable
class Named(Protocol):
    name: str

class Person:
    def __init__(self):
        self.name = "ada"

print(isinstance(Person("ada"), Named))   # True
print(issubclass(Person, Named))
# TypeError: Protocols with non-method members don't support issubclass().
# Non-method members: 'name'.
```

The typing specification explains the restriction: data attributes may only be set in the constructor, and that information is not always available on the class object. So the same type yields opposite answers depending on whether you hand it an instance or the class:

```
print(isinstance(Person, Named))      # False - no name on the class
print(isinstance(Person("ada"), Named))   # True
```

If your cache key uses type(obj) for one isinstance call and reuses the result for all instances, you get a batch of false negatives. This is not theoretical; it shows up constantly in lru_cache plus isinstance generic dispatch code.

## Trap 6: after register(), isinstance is True for anything

A Protocol's metaclass is ABCMeta, so protocols inherit register(). And the first thing __instancecheck__ does is run the ABC instance check:

```
class Empty:
    pass

print(isinstance(Empty(), Runner))   # False
Runner.register(Empty)
print(isinstance(Empty(), Runner))   # True
Empty().run(1)                       # AttributeError: no attribute 'run'
```

After registration the member walk never runs. The upside is speed (an ABC cache hit); the downside is that it is process-wide, permanent for the process, and does not go away when you swap objects. Anyone who has written "just register it in the test to get past isinstance" has accepted that side effect until the process exits.

A related fact: an empty protocol is True for everything. isinstance(1, EmptyProto) and isinstance(None, EmptyProto) both return True, because the member loop never executes a single iteration.

## Trap 7: mypy does not check untyped function bodies by default

The first silent point on the static side is in the default configuration. Write this:

```
def f(n):
    x: int = "text"
    return x
```

Run python -m mypy f.py and you get exit code 0 with:

```
f.py:2: note: By default the bodies of untyped functions are not checked,
consider using --check-untyped-defs  [annotation-unchecked]
Success: no issues found in 1 source file
```

Note that it is a note, not an error, and the exit code stays 0. A CI pipeline that only reads the exit code will ignore that line forever.

Add --check-untyped-defs and you finally get Incompatible types in assignment (expression has type "str", variable has type "int"). But even that switch leaves a blind spot: an unannotated parameter is Any, and any expression involving Any stays Any, so def bad(n): return n + "1" reports nothing under either configuration. Only --strict stops it, with no-untyped-def and no-untyped-call.

I tested five flag combinations on the same files and got anywhere from zero to two errors. The question is not whether mypy ran. It is which flags it ran with.

## Trap 8: once isinstance narrows the type, mypy stops looking inside

This is the one worth remembering, because it ties the previous seven into a complete false green light.

```
@runtime_checkable
class Runner(Protocol):
    def run(self, times: int) -> str: ...

class NoArgRunner:
    def run(self) -> str:
        return "ok"

def handle(x: object) -> str:
    if isinstance(x, Runner):
        return x.run(3)
    return ""
```

After the isinstance check, mypy narrows x from object to Runner, so x.run(3) is perfectly legal at the type level. I ran this file under four mypy 2.4.1 configurations - default, --check-untyped-defs, --strict, --warn-unused-ignores - and all four reported 0 errors.

At runtime, handle(NoArgRunner()) raises TypeError: NoArgRunner.run() takes 1 positional argument but 2 were given.

That is the full shape of the double green light: the runtime check approves, the static check approves, and both rest on the same wrong premise - that "member exists" implies "signature compatible". The typing specification admits the premise does not hold (instance checks are not 100% reliable statically), which is why the behaviour is opt-in in the first place.

The only way out is to upgrade the criterion from "exists" to "works". Practically: after narrowing, immediately exercise one real call, or stop using isinstance for dispatch at all.

## Why 3.10 and 3.12 disagree

The same object can produce opposite isinstance results on 3.11 and 3.13. I went through Lib/typing.py in each CPython release and found two generations of __instancecheck__:

- 3.10 and 3.11 use all(hasattr(instance, attr) and ...), which goes through getattr and therefore triggers __getattr__ and executes properties;
- 3.12 and 3.13 switched to inspect.getattr_static(instance, attr), which only inspects the descriptor and never invokes any value-producing logic.

That yields two verifiable differences. First, a catch-all object with __getattr__ satisfies any protocol on 3.11 - a deduction from source, since hasattr must reach __getattr__ - and fails on 3.13, where I measured it:

```
class Anything:
    def __getattr__(self, item):
        return lambda *args: None

print(isinstance(Anything(), Runner))   # measured False on 3.13
```

Second, on 3.11 the check executes property getters, so a pure type test can carry side effects; from 3.12 it cannot. I derived that second point by reading source rather than running 3.11, and I flag it as such: the version boundary is real, but treat the side-effect claim as a source-level reading to re-verify rather than a measurement.

## What isinstance actually costs compared with hasattr

The mypy docs call isinstance with protocols "surprisingly slow". I timed it: 300,000 calls, median of three runs, baseline being isinstance against the object's own concrete type.

| Members | Defined in the class body | Assigned only in init | Equivalent hasattr loop |
|---|---|---|---|
| 1 | 7.2x | 66.1x | 199 ms |
| 3 | 6.2x | 131.6x | 273 ms |
| 6 | 6.3x | 220.8x | 417 ms |

The gap between the two middle columns comes from the decision path. When members are defined in the class body, super().__instancecheck__ hits __subclasshook__ (that is, _proto_hook), scans the class dictionaries along __mro__, and returns True, at a roughly constant cost. When members are only assigned in __init__, the ABC path returns NotImplemented and execution falls into the getattr_static loop, one inspect lookup per member.

The result: for protocols whose attributes live in __init__, cost grows linearly with member count, and at six members it is 18.4x slower than the equivalent hasattr loop (7,693 ms versus 417 ms). On a hot dispatch path that number will show up in your profiler.

## Troubleshooting: five real errors

All five below are verbatim from my machine, ordered by where they appear.

**One - the most common failure at check time**

```
TypeError: Instance and class checks can only be used with @runtime_checkable protocols
```

Symptom: isinstance(x, MyProto) raises instead of returning False. Cause: the protocol has no decorator. The typing specification says the default semantics is that these checks fail, so you must opt in.

Fix: add @runtime_checkable to the protocol. The marker travels with inheritance: once a parent protocol is decorated, sub-protocols need nothing extra, and decorating only the child of an undecorated parent works too. I tested all three combinations; only the case where neither level is decorated raises.

**Two - decorator applied to the wrong thing**

```
TypeError: @runtime_checkable can be only applied to protocol classes, got <class '__main__.NotAProtocol'>
```

Symptom: a plain class got the decorator. Cause: it only accepts classes where _is_protocol is true. Fix: inherit Protocol first. Also worth knowing: a subclass that inherits a protocol without naming Protocol as a base is no longer a protocol, so isinstance falls back to nominal subtyping and structural matching silently stops working.

**Three - parameterised protocols**

```
TypeError: Subscripted generics cannot be used with class and instance checks
```

Symptom: isinstance(obj, Repo[int]) raises. Cause: type arguments are unavailable at runtime, so no reliable answer exists; PEP 544 states such checks always fail. Fix: use the bare protocol name isinstance(obj, Repo) and let static checking handle the parameter.

**Four - issubclass on a data protocol**

```
TypeError: Protocols with non-method members don't support issubclass(). Non-method members: 'name'.
```

Symptom: issubclass(Person, Named) raises. Cause: data attributes may exist only on instances. Fix: test instances one by one with isinstance, or convert the member to a read-only property and accept that it is still a data protocol, so issubclass remains unavailable.

**Five - at the call site**

```
TypeError: NoArgRunner.run() takes 1 positional argument but 2 were given
```

Symptom: every check passed, the first call crashed. Cause: the signature was never compared. Fix: stop using isinstance for capability dispatch. Either declare only the minimal signature you truly call and exercise it on a real path immediately, or use try: obj.run(n) except AttributeError and move the failure point to the call itself.

## A checklist for shipping

Six items to run through in review:

- every protocol member must be genuinely called on at least one real path, not merely covered by isinstance;
- wherever isinstance gates dispatch, confirm the call that follows matches the declaration exactly (arity, required arguments, use of the return value);
- never call issubclass on a data protocol, and never cache a verdict computed from type(obj);
- on hot paths, measure hasattr or a direct call against the protocol check before choosing;
- mypy in CI must run with --check-untyped-defs, and new Any entry points need a fence, otherwise exit code 0 does not mean it checked anything;
- when bumping a Python minor version, re-run every protocol check that relies on __getattr__ or properties, since the 3.11 to 3.12 implementation change flips results.

## FAQ

**Q: Does @runtime_checkable make isinstance check signatures?**

No. At runtime it only confirms that member names can be retrieved; signatures, arity and return types are never compared. Both the mypy docs and the typing specification say so, and all three signature errors I tested passed the check.

**Q: Can mypy replace isinstance then?**

No, they solve different problems. mypy finds signature conflicts where it has type information, but Any, untyped function bodies, and code after an isinstance narrowing are all blind spots. The narrowing case I tested reported 0 errors under four configurations and still crashed at runtime.

**Q: Why does the same object pass on 3.11 and fail on 3.13?**

Because __instancecheck__ changed implementation. 3.10 and 3.11 use hasattr, which triggers __getattr__ and properties; from 3.12 it uses inspect.getattr_static, which only inspects descriptors. An object with __getattr__ therefore satisfies any protocol on the older versions.

**Q: How slow does it have to be before I rewrite it as hasattr?**

It depends on where the attributes live. With members in the class body it is about 6 to 7 times a nominal isinstance, at a near-constant cost. With members assigned in __init__, it is 66x at one member and 220x at six, which is 7 to 18 times slower than the equivalent hasattr loop. Measure before deciding, especially on hot paths.

## Closing

Protocol earns its keep in the static layer: it teaches a type checker to understand duck typing. runtime_checkable adds a thin runtime convenience, thin enough to answer exactly one question - is the name there.

The only thing that answers "can I use this object this way" is the call itself. So I removed isinstance from the dispatch path, switched to call-first-then-degrade, and moved static checking into CI with --check-untyped-defs covering unannotated bodies. Two lines of defence, each holding one segment. The gap between them - the member exists, the signature does not match - can only be filled by one real call.

If you write this kind of plugin dispatch too, the [dataclass rewrites that silently change your class](https://yaohehe.github.io/2026-11-26-dataclasses-nine-silent-rewrites-i-measured-en.html) and the [seven things urlparse changes when you split and rebuild a URL](https://yaohehe.github.io/2026-11-28-seven-silent-url-rewrites-in-urllibparse-en.html) share the same theme: two things look identical, and the program disagrees. For the opposite direction, see [pip install succeeding while running old code](https://yaohehe.github.io/2026-11-19-pip-install-works-runs-old-code-6-silent-failures-en.html) and [where ONNX keeps its signature](https://yaohehe.github.io/2026-11-29-onnx-signature-graphinput-initializer-opset-en.html).
