---
title: "Python pickle round trip: seven silent rewrites"
lang: en
slug: 2026-12-02-python-pickle-round-trip-seven-silent-rewrites-en
published: 2026-12-02
html_url: https://yaohehe.github.io/2026-12-02-python-pickle-round-trip-seven-silent-rewrites-en.html
kind: technical
tags: [Python, pickle, serialization]
has_affiliate_links: false
---

I dumped an object, loaded it back, and every field was there with the right type. It looked like a copy. Then I renamed a class, every cache key on the box went stale at once, and the only clue was an AttributeError that named a module I had not touched in months.

So I split the round trip open and ran thirteen cases against it. The short version: pickle does not store the object. It stores instructions for rebuilding it — a module name, a class name, and a dictionary of state — and the reading side follows those instructions literally. When the instructions and the codebase drift apart, you get something that is not the object you saved, and most of the time nothing raises.

Everything below was measured locally: CPython 3.13.14, Windows 11 build 26300, stdlib pickle and pickletools. No third-party packages, no network, no credentials. What I did not test is listed in the limits section at the end.

*What happens inside one pickle round trip · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## The seven behaviours, side by side

Every row below has a minimal reproduction. Left is what people assume, right is what the interpreter actually did.

| You expect | What happened | Error raised |
|---|---|---|
| __init__ runs again | 0 calls; __setstate__ ran once | none |
| Fields survive | All lost when __getstate__ returns an empty dict | none |
| Old data still loads after a rename | AttributeError, whole stream is dead | yes, unhelpful |
| Local functions serialize | AttributeError: Can't get local object | yes |
| Renamed field is flagged | Loads fine, fails when you read the attribute | none |
| The same object stored twice costs twice | Costs once; 333x size difference measured | none |
| 2,000 levels of nesting work | RecursionError | yes |

Four of the seven raise nothing. Those four are where the hours go, because you have to believe something is wrong before you go looking.

## Default protocol is 4 on 3.13 and 5 on 3.14

Most code calls pickle.dumps(obj) with no protocol argument. That uses DEFAULT_PROTOCOL, which is not HIGHEST_PROTOCOL.

```
import pickle, sys
print(sys.version.split()[0])          # 3.13.14
print(pickle.DEFAULT_PROTOCOL)         # 4
print(pickle.HIGHEST_PROTOCOL)         # 5

class P:
    def __init__(self, x): self.x = x

for proto in range(6):
    print(proto, len(pickle.dumps(P(1), protocol=proto)))
```

Output: 0 93 / 1 87 / 2 36 / 3 36 / 4 42 / 5 42. The 42 bytes you get with no argument is protocol 4, not the highest available.

A larger sample, two thousand dicts in a list:

```
big = [{"id": i, "name": "item-%d" % i, "ok": True} for i in range(2000)]
print({p: len(pickle.dumps(big, protocol=p)) for p in range(6)})
```

0: 92702 / 1: 77909 / 2: 71911 / 3: 71911 / 4: 50663 / 5: 50663. Protocol 4 is 29.6% smaller than protocol 2 here, and that is a real saving.

But "higher protocol means smaller" is false for small objects. For {"x": 1}:

| Protocol | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Bytes | 16 | 15 | 17 | 17 | 21 | 21 |

Protocol 4 costs 21 bytes against protocol 0's 16 — 31.2% larger. Every stream from protocol 4 onward starts with a FRAME header, and a tiny object cannot amortise it. The size win is a large-object property, not a protocol property.

The real trap is the version boundary. The 3.14 documentation states it plainly:

> Changed in version 3.14: The default protocol is 5.

Same code, same machine, different interpreter, different byte format. You wrote pickle.dumps(obj); the interpreter decided the format. Protocol 5 arrived in 3.8 (Protocol version 5 was added in Python 3.8.), so caches written by a 3.14 process cannot be read by anything on 3.7 or earlier.

I pin the protocol now, which is one line:

```
PROTO = 4                      # match the oldest reader in production
blob = pickle.dumps(obj, protocol=PROTO)
obj2 = pickle.loads(blob)      # loads reads PROTO from the stream itself
```

loads needs no matching argument because the stream carries its own PROTO opcode. That is exactly why this change slips through review: the writer and the reader are frequently different machines, maintained by different people.

## __init__ does not run, the shell is built first

The documentation says its __init__() method is usually not invoked, then shows the equivalent implementation: create with cls.__new__(cls), then obj.__dict__.update(attributes).

The measurement:

```
calls = {"init": 0, "setstate": 0}

class C:
    def __init__(self):
        calls["init"] += 1
        self.must = "set-by-init"
    def __setstate__(self, st):
        calls["setstate"] += 1
        self.__dict__.update(st)

c0 = C()                    # one init here
blob = pickle.dumps(c0)
calls["init"] = 0
c1 = pickle.loads(blob)
print(calls)                # {'init': 0, 'setstate': 1}
print(c1.must)              # set-by-init
```

The field survived, but it was carried in a dictionary, not computed by __init__. Validation, derived defaults, connection setup — none of it runs on load.

Two failure patterns follow:

- Classes that validate in the constructor (balance must be positive, IDs must match a format) accept invalid state on load, because the check never executes.
- Classes that establish an invariant across two fields get one field populated and the other left at whatever the class default is.

I also checked the copy module: copy.copy and copy.deepcopy on the same instance are both zero __init__ calls. The documentation's own advice is to establish invariants in __new__, precisely because __init__ is skipped.

If you need the invariant, take over __setstate__:

```
class Account:
    def __init__(self, balance=0):
        if balance < 0:
            raise ValueError("balance must be non-negative")
        self.balance = balance
    def __setstate__(self, state):
        if state.get("balance", 0) < 0:
            raise ValueError("corrupt payload: negative balance")
        self.__dict__.update(state)
```

Both comparisons above use the less-than sign; in a rendered code block it has to be written as an entity, otherwise the browser reads it as the start of a tag and eats the rest of the line. I have lost paragraphs that way before.

## __getstate__ returning an empty dict means silent loss

This is the hardest of the seven, because it raises nothing at all.

Whatever __getstate__ returns is what gets stored. Return {} and an empty state is stored. On the way back, load_build in the stdlib pickle.py looks like this:

```
def load_build(self):
    stack = self.stack
    state = stack.pop()
    inst = stack[-1]
    setstate = getattr(inst, "__setstate__", _NoValue)
    if setstate is not _NoValue:
        setstate(state)
        return
    slotstate = None
    if isinstance(state, tuple) and len(state) == 2:
        state, slotstate = state
    if state:                 # an empty dict never enters here
        inst_dict = inst.__dict__
        for k, v in state.items():
            inst_dict[k] = v
    if slotstate:
        for k, v in slotstate.items():
            setattr(inst, k, v)
```

That if state: line is the whole story. An empty dict is falsy, the restore block is skipped, the function returns normally, and the caller receives an instance with nothing set on it.

```
class G:
    def __init__(self):
        self.a = 1
        self.b = 2
    def __getstate__(self):
        return {}          # or return () / return None

g = pickle.loads(pickle.dumps(G()))
print(g.__dict__)          # {}
print(hasattr(g, "a"))     # False
```

No warning, no exception. The __dict__ is empty even though it held two keys at dump time.

There is a detail here that catches people. The documentation's note reads If __reduce__() returns a state with value None at pickling, the __setstate__() method will not be called upon unpickling. — that is about None specifically. I ran the other case, where the class defines __setstate__ and __getstate__ returns an empty dict: __setstate__ was still called, exactly once, and it received the empty dict. So:

- Without __setstate__: empty state is skipped in silence.
- With __setstate__: it is called, gets {}, and has to decide what the defaults are.

## The class is looked up by name in its module

This is the root cause of the rename explosion. Look at the opcode stream first:

```
import pickletools
class Z:
    def __init__(self): self.k = 3

blob = pickle.dumps(Z(), protocol=4)
print([op.name for op, arg, pos in pickletools.genops(blob)])
```

It begins ['PROTO', 'FRAME', 'SHORT_BINUNICODE', 'MEMOIZE', 'SHORT_BINUNICODE', 'MEMOIZE', 'STACK_GLOBAL', ...] and ends ['BUILD', 'STOP']. The two strings are __main__ and Z — a module name and a class name. No code, no schema, no field types.

On load, pickle performs a getattr on that module. Three error shapes come out of it:

- Class renamed, module still there: AttributeError: Can't get attribute 'Thing' on <module 'renamable' from '...renamable.py'>
- Class defined in __main__, read from another process: AttributeError: Can't get attribute 'MainThing' on <module '__main__' (...)>
- A lambda or a function defined inside another function: AttributeError: Can't get local object 'outer.<locals>.inner'

The second is the sneakiest. You dump in one script and load in another; both modules are called __main__, but they are different module objects. The raw text on my machine ends with (<class '_frozen_importlib.BuiltinImporter'>), which gives no hint that the problem is module identity.

The third bit me through an instance attribute: dumping one with a lambda inside raised PicklingError: Can't pickle <function <lambda> ...>: attribute lookup <lambda> on __main__ failed, and a nested function raised AttributeError: Can't get local object 'Holder.__init__.<locals>.<lambda>'.

The first shape is the one you can fix cheaply, with an alias:

```
# models.py
class UserRecordV2:
    ...

UserRecord = UserRecordV2       # the old name in stored streams points here
```

As long as the module can still getattr the old name, old streams load and come back as V2 instances. That is far cheaper than writing a migration, and the cost is a few lines of "do not delete, historical" comment at the top of the module forever.

## memo preserves identity and produces a 333x size gap

Within one stream, a repeated object is written once and referenced afterwards. That single mechanism does two jobs: identity survives the round trip, and the byte count drops.

```
shared = P(9)
bag = [shared, shared, {"k": shared}]
back = pickle.loads(pickle.dumps(bag))
print(back[0] is back[1])          # True
print(back[0] is back[2]["k"])     # True
print(back[0] is shared)           # False, this is a new object
```

True, True, False. The graph shape is preserved; the top-level object is new. That also explains the confusing case where you "passed one object" and ended up with two copies in memory: if the duplicate was not inside the same stream, memo never saw it.

The size side is easier to see. One thousand elements, each a thousand-character string of identical content — once as repeated references to one object, once as a thousand independent strings:

```
mk = lambda: chr(120) * 1000
s = mk()
dup = [s] * 1000
uniq = [mk() for _ in range(1000)]
print(len(pickle.dumps(dup, 4)))       # 3020
print(len(pickle.dumps(uniq, 4)))      # 1006151
```

3,020 bytes against 1,006,151 — a 333.2x gap, or 99.7% saved. Same payload, different object identity, two orders of magnitude.

The flip side explains a class of accidental regressions: as soon as __getstate__ returns dict(self.__dict__) or copy.deepcopy(...), the sharing relationship is broken at that moment, memo stops recognising the object, and every later occurrence is written out in full.

## Protocol 5 out-of-band buffers only accept PickleBuffer

The headline feature of protocol 5 is moving big payloads out of the main stream. The documentation says If buffer_callback is not None, then it can be called any number of times with a buffer view.

My first attempt assumed a callback was enough:

```
bufs = []
blob = pickle.dumps([b"y" * 4096], protocol=5, buffer_callback=bufs.append)
print(len(bufs))          # 0
print(len(blob))          # 4117, all four KB still in the stream
```

bufs is empty. The four kilobytes stayed inside the stream, because plain bytes is never wrapped as a PickleBuffer, and the callback only fires for PickleBuffer instances.

Wrapping it yourself works:

```
from pickle import PickleBuffer
bufs = []
blob = pickle.dumps([PickleBuffer(bytearray(b"y" * 4096))],
                    protocol=5, buffer_callback=bufs.append)
print(len(bufs))          # 1
print(len(blob))          # 16, the stream holds a marker only
print(len(pickle.loads(blob, buffers=bufs)[0].raw()))   # 4096
```

The stream drops from 4,117 bytes to 16 and the data lives in bufs. If the reading side forgets to pass buffers, the error is:

UnpicklingError: pickle stream refers to out-of-band data but no *buffers* argument was given

The other mechanism that must be paired is persistent IDs. If the writer implements persistent_id, the stream contains persistent ID opcodes; a reader without persistent_load raises:

UnpicklingError: A load persistent id instruction was encountered, but no persistent_load function was specified.

What these two share is that the pickle stream is no longer self-contained. Anything that stores pickles in Redis, in a file, or in a queue will eventually produce the "file is there, data is gone" incident if these are used without discipline.

## Old streams meeting renamed fields

This is the everyday case: same class, one field renamed.

```
class V1:
    def __init__(self):
        self.user_name = "ann"

old = pickle.dumps(V1())

class V2:
    def __init__(self):
        self.username = None

v2 = pickle.loads(old)
print(v2.__dict__)            # {'user_name': 'ann'}
print(getattr(v2, "username", "missing"))   # missing
```

Loads without complaint. The dictionary holds the old key, the new code reads the new key, and the lookup misses. If downstream uses getattr(obj, "username", None) you get a None travelling quietly; if it uses obj.username you get AttributeError: 'V2' object has no attribute 'username', which mentions neither pickle nor the rename.

A related behaviour: class-level defaults are not stored.

```
class D:
    limit = 10
    def __init__(self): self.name = "x"

d = D()
blob = pickle.dumps(d)
D.limit = 99
d2 = pickle.loads(blob)
print(d2.limit)               # 99
print(sorted(d2.__dict__))    # ['name']
```

The stream contains {'name': 'x'} and nothing else. d2.limit resolves through the class at read time, so it returns whatever the class says today. "The object came back exactly as it was" is true for instance state only; class state always follows the current code.

The robust pattern is a version field plus an explicit failure when something is missing:

```
class V3:
    _version = 3
    def __setstate__(self, state):
        if "user_name" in state and "username" not in state:
            state["username"] = state.pop("user_name")
        missing = {"username", "_version"} - set(state)
        if missing:
            raise ValueError("incompatible pickle: missing %s" % sorted(missing))
        self.__dict__.update(state)
```

## Error shapes are inconsistent and will mislead you

The same "cannot read this" symptom arrives as five different exception types. This table is raw output from my run.

| Input | Exception | Message |
|---|---|---|
| Empty bytes | EOFError | Ran out of input |
| First three bytes | UnpicklingError | pickle data was truncated |
| Arbitrary text | UnpicklingError | Memo value not found at index 101 |
| File opened in text mode | UnicodeDecodeError | 'utf-8' codec can't decode byte 0x80 in position 0 |
| Instance attribute holding a file handle | TypeError | cannot pickle 'BufferedReader' instances |
| 2,000 levels of nesting | RecursionError | maximum recursion depth exceeded while pickling an object |

Row four deserves its own note. pickle.load needs a handle opened in binary mode; give it text mode and you get a codec error that has nothing to do with pickle. I spent half an hour on encoding problems the first time I hit it.

The sixth row has a moving boundary: five hundred levels was fine, two thousand raised. The threshold follows the interpreter's recursion limit, not a pickle constant, so do not memorise a number for it.

## Troubleshooting: five real errors and their fixes

All five below are verbatim from my machine, not "typical errors" collected from search results.

### Can't get attribute 'Thing' on module renamable

Symptom: after a rename or a module move, loading old data kills the whole stream.

Cause: the stream stores a module name and a class name and resolves them with getattr.

Fix: keep the old name as an alias in the same module.

```
class UserRecordV2: ...
UserRecord = UserRecordV2
```

### Can't get local object 'outer.locals.inner'

Symptom: pickle.dumps fails immediately on a closure or a lambda.

Cause: local objects have no module-level name, so there is nothing to look up.

Fix: move the callable to module level, or spell out the rebuild with __reduce__.

```
class Doubler:
    def __init__(self, n): self.n = n
    def __reduce__(self):
        return (Doubler, (self.n,))   # rebuild through a module-level class
```

### A load persistent id instruction was encountered

Symptom: the reader raises this even though the blob looks complete.

Cause: the writer used persistent_id to swap objects for external IDs, and the reader has no persistent_load.

Fix: implement both ends. Either the reader resolves IDs, or the writer stops using the mechanism.

### cannot pickle 'BufferedReader' instances

Symptom: as soon as an instance holds an open file, socket, or lock, dumping fails.

Cause: those objects are not serializable, and the default __getstate__ hands over the entire __dict__.

Fix: strip them in __getstate__ and rebuild them on load.

```
class Loader:
    def __init__(self, path):
        self.path = path
        self.fh = open(path, "rb")
    def __getstate__(self):
        st = self.__dict__.copy()
        st.pop("fh", None)          # handle never enters the stream
        return st
    def __setstate__(self, st):
        self.__dict__.update(st)
        self.fh = open(self.path, "rb")   # rebuilt on load
```

### pickle stream refers to out-of-band data

Symptom: a protocol 5 stream written with buffer_callback cannot be read.

Cause: the payload lives outside the stream and the reader passed no buffers.

Fix: change both ends together, loads(blob, buffers=bufs).

## Six checks before this goes to production

I run these before adding any new place where a pickle gets persisted.

- Pin the protocol: pass protocol= explicitly. The default moved from 4 to 5 in 3.14, so the default itself is a moving target.
- Version the payload: put _version in the state and check it first in __setstate__.
- Re-run validation: anything the constructor validates must be validated again on load.
- Strip handles: remove files, sockets, locks and threads in __getstate__, rebuild them in __setstate__.
- Read a real sample: do not only test the dump path. Load an actual old payload and read a few key fields.
- Trust nothing external: the documentation says The pickle module is not secure. Only unpickle data you trust. and the same page notes that malicious data can execute arbitrary code during unpickling. I confirmed the mechanism with a __reduce__ that returned (benign, ("from-blob",)) — the function really ran during loads. Bytes from a queue, an upload, or a third-party API must never be loaded directly.

A short audit helper covers the basics:

```
import pickle, pickletools

def audit(blob):
    ops = [op.name for op, _a, _p in pickletools.genops(blob)]
    print("protocol", ops[0], "| has GLOBAL", "STACK_GLOBAL" in ops,
          "| size", len(blob))

audit(pickle.dumps({"k": 1}, protocol=4))
print("runtime default", pickle.DEFAULT_PROTOCOL, "highest", pickle.HIGHEST_PROTOCOL)
```

## FAQ

**Q: Can I store pickles in Redis as a cache value?**

Yes, provided three things are fixed together: the protocol number, a version field inside the payload, and a read path that dispatches on that version. The part people skip is not mixing interpreter versions on the same key — 3.13 writes protocol 4 by default, 3.14 writes protocol 5.

**Q: After upgrading to 3.14, can I still read my old cache?**

Yes. The protocol is in the stream and loads reads it, so readers need no matching argument. The change affects writing: 3.14 defaults to protocol 5, which only exists from 3.8 onward, so processes on 3.7 or earlier cannot read what a 3.14 process writes. If any old interpreter is still serving traffic, pin protocol=4 before you upgrade.

**Q: My __getstate__ returns a dict and fields still disappear. Why?**

Check whether the dict is empty first. An empty dict is falsy and load_build skips the entire restore without an error. Then check which keys you actually put in it — the default implementation returns self.__dict__, but a hand-written one only stores what you selected.

**Q: pickle or json?**

json when you need another language, human-readable payloads, or signatures. pickle when the object graph matters — shared references, custom classes, bytes, tuple keys. My own rule: pickle inside a process or a homogeneous cluster, json plus validation across any trust or language boundary.

**Q: Why are two dumps of the same object byte-identical?**

Nothing random is added, and dicts keep insertion order. Two dumps calls produced identical bytes in my run, and {"b": 1, "a": 2} came back as ['b', 'a']. That is useful for cache keys and idempotency checks, as long as the protocol is pinned too.

## Limits of this test

One machine, Windows 11, CPython 3.13.14. I did not measure an actual 3.14 stream — there is no 3.14 here, so the 4-to-5 default change is supported by the official 3.14 documentation entry and by the local DEFAULT_PROTOCOL reading on 3.13, checked against each other. I did not test PyPy, nor the boundary between the C _pickle accelerator and the pure-Python implementation quoted above. No objects larger than memory, no multiprocessing shared memory. None of that changes the seven findings, but do not reuse these numbers for capacity planning without re-measuring.

## Related reading

- [Python imports: eight ways you get the wrong file](https://yaohehe.github.io/2026-11-13-python-imports-8-ways-you-get-the-wrong-file-en.html) — section four here is downstream of that piece, because pickle resolves a class through the same import machinery.
- [dataclasses: nine silent rewrites I measured](https://yaohehe.github.io/2026-11-26-dataclasses-nine-silent-rewrites-i-measured-en.html) — if your class is a dataclass, the default __getstate__ behaviour changes with it.
- [json vs orjson vs msgspec: nine defaults](https://yaohehe.github.io/2026-10-28-json-vs-orjson-vs-msgspec-nine-defaults-tested-en.html) — before replacing pickle with a text format, note that its defaults are not honest either.
- [tarfile: five ways files escape the destination](https://yaohehe.github.io/2026-10-29-python-tarfile-5-ways-files-escape-the-destination-en.html) — the same "parse untrusted bytes" problem, where the risk is a path instead of code execution.
