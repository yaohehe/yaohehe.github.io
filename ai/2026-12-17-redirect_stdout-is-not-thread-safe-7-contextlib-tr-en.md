---
title: "redirect_stdout is not thread-safe: 7 contextlib traps"
lang: en
slug: 2026-12-17-redirect_stdout-is-not-thread-safe-7-contextlib-tr-en
published: 2026-12-17
html_url: https://yaohehe.github.io/2026-12-17-redirect_stdout-is-not-thread-safe-7-contextlib-tr-en.html
kind: technical
tags: [Python, contextlib, threading]
has_affiliate_links: false
---

Most people touch contextlib only through with open(...). The three tools that actually bite are redirect_stdout, ExitStack, and closing. In my previous article, [Python's with and ExitStack: where exceptions vanish](https://yaohehe.github.io/2026-12-13-pythons-with-and-exitstack-where-exceptions-vanish-en.html), I measured which layer of a with statement gets to swallow an exception. This one moves to resources and output: **whose global variable does redirect_stdout change, in what order does ExitStack unwind, and what exactly does closing() close**. I tested every claim in this article on Windows 11 10.0.26300 with CPython 3.13.14; the official docs page docs.python.org/3/library/contextlib.html was fetched on 2026-12-17 and every English quote below is verbatim from it; source line numbers refer to my local Lib/contextlib.py.

**TL;DR**: redirect_stdout swaps the process-wide sys.stdout. The docs say verbatim *definitely not thread safe*. I measured 10 print calls from the main thread landing in another thread's buffer - 10/10, 100% captured, 0% reaching the real stdout. ExitStack unwinds strictly LIFO and pop_all is the only sanctioned way to carry resources out of a with block alive. closing does exactly one thing: unconditionally call close() on exit - and on a StringIO that throws your data away, so getvalue() afterwards raises ValueError.

*The three boundaries I measured in this article · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Environment and evidence boundaries

- Windows 11 10.0.26300, CPython 3.13.14 (sys.version prints 3.13.14 (main, Jun 11 2026, 04:04:46)).
- Official docs: docs.python.org/3/library/contextlib.html, fetched 2026-12-17; quoted sentences are verbatim.
- Source cross-check: local Lib/contextlib.py - push at L495, enter_context at L515, callback at L534, the unwind loop at L571-619, closing.__exit__ at L363, the single-use guard at L139.
- This article contains no affiliate or promotional links. Every error message below was reproduced on my machine and copied verbatim.

## redirect_stdout: a global swap, the whole process pays

The docs draw the reentrancy-versus-thread-safety line with an unusually blunt sentence about redirect_stdout:

> being reentrant is not the same thing as being thread safe. redirect_stdout(), for example, is definitely not thread safe, as it makes a global modification to the system state by binding sys.stdout to a different stream.

In operational terms: it does not redirect the output of the current thread. It assigns a new value to the global name sys.stdout, so every yet-to-run print statement in the whole process falls into your buffer. I tested exactly that:

```
import io, threading, time
from contextlib import redirect_stdout

buf = io.StringIO()

def worker():
    with redirect_stdout(buf):
        time.sleep(1.5)          # holds the global redirect for 1.5 s

t = threading.Thread(target=worker)
t.start()
time.sleep(0.3)                  # inside the redirect window
for i in range(10):
    print("MAIN-LINE-%d" % i)    # where do these 10 lines go?
t.join()
captured = buf.getvalue()
print(sum(1 for i in range(10) if ("MAIN-LINE-%d" % i) in captured))
```

Result: the capture count is 10 - 10/10, 100% of the lines ended up in buf, and 0% reached the real stdout. I ran the mirror experiment too: the main thread holds the redirect while a worker thread prints 6 lines, and 6/6 land in the main thread's buffer. No exception, no warning anywhere - the output is not lost, it is silently moved, and the first thing you will suspect is your logging setup.

Reentrancy is real: the nested example from the docs works, the same redirect_stdout instance stacked twice writes both lines into the buffer (I measured both lines present). But reentrancy does not fix threading - no lock can, because during the window every other thread's output still lands in your buffer.

The same docs page condemns the sibling tool with the same wording pattern: chdir is described as *Non parallel-safe context manager to change the current working directory. As this changes a global state, the working directory, it is not suitable for use in most threaded or async contexts.* And redirect_stderr swaps the global sys.stderr the same way. The common trait is "global mutation"; only the name differs.

To collect output in a multithreaded process, do not redirect globally: give each thread its own buffer as a parameter, or switch to logging with per-thread handlers. The collection pitfalls are the same ones I recorded in [six real errors in Python logging](https://yaohehe.github.io/2026-10-23-python-logging-tested-6-real-errors-and-lost-recor-en.html).

## ExitStack: unwinding is strictly LIFO

The docs promise exactly one sentence about order: **. I measured a mixed registration sequence:

```
from contextlib import ExitStack

log = []

class CM:
    def __init__(self, name):
        self.name = name
    def __enter__(self):
        log.append("enter:" + self.name)
        return self
    def __exit__(self, et, ev, tb):
        log.append("exit:" + self.name)
        return False

try:
    with ExitStack() as stack:
        stack.enter_context(CM("a"))
        stack.enter_context(CM("b"))
        stack.callback(lambda: log.append("cb1"))
        stack.enter_context(CM("c"))
        raise ValueError("boom")
except ValueError as e:
    print("caught:", e)
print(log)
```

The sequence is enter:a, enter:b, enter:c, exit:c, cb1, exit:b, exit:a - strict reverse registration order, and mixing callback with enter_context does not disturb it. The source comment says it verbatim: *Callbacks are invoked in LIFO order to match the behaviour of nested context managers* (L578-579).

The more useful case is partial failure: the docs promise *All opened files will automatically be closed at the end of the with statement, even if attempts to open files later in the list raise an exception*. I opened one file successfully, then a second open raised FileNotFoundError, and after the unwind the first file's closed attribute was True - everything registered gets rolled back, and nothing unregistered is touched.

The semantic differences between the three registration entry points are the part I got wrong first:

| Entry point | Is __enter__ called? | What the exit callback receives | Can it suppress an exception? |
|---|---|---|---|
| enter_context(cm) | yes | (type, exc, tb) or (None, None, None) | yes |
| push(cm) with __exit__ | no | same as above | yes |
| push(fn) plain callable | n/a | called as a 3-argument function | yes |
| callback(fn, *args) | n/a | called with your args, no exception info | no |

The docstring of callback says *Cannot suppress exceptions*, and I verified it: a callback returning True does not stop the ValueError from propagating (the wrapper always returns False). The docstring of push says *Can suppress exceptions the same way __exit__ method can*. The two are not symmetric; source lines L534 and L495 respectively.

## pop_all: the only door that keeps resources alive

The official description of pop_all is *Preserve the context stack by transferring it to a new instance*. The implementation (L488-492) is blunt: hand the internal deque to the new instance and leave the original one empty. I measured:

```
from contextlib import ExitStack

st = ExitStack()
f3 = st.enter_context(open("data.txt", "r"))
st2 = st.pop_all()
st.close()            # original stack is empty now
print(f3.closed)      # False - the file is still open
st2.close()
print(f3.closed)      # True - only closing the new stack closes the file
```

This is the only documented channel where a with block ends and the resources stay alive. The typical scenario: assemble a batch of resources inside a helper function and hand ownership to the caller. Without pop_all, leaving the block closes everything immediately.

## closing: unconditional close, including your data

The source of closing is four lines (L361-364): __enter__ returns thing unchanged, and __exit__ calls self.thing.close() without looking at anything. The official positioning is *most useful for third party types that don't support context managers* - an exit hook for third-party objects that never implemented the with protocol. The trouble is exactly the word "unconditionally":

```
import io
from contextlib import closing

sio = io.StringIO()
with closing(sio):
    sio.write("hello")
sio.getvalue()    # ValueError: I/O operation on closed file
```

Almost everyone who wants to read the result after the block hits this. StringIO.close() discards the buffer, closing calls it for you, and the data is gone. The fix is direct: use with StringIO() as s: and read inside the block, or copy s.getvalue() into a variable before leaving the block.

Second boundary: when the object has no close method at all, the error fires in the exit phase, not on entry. I raised a ValueError("in-flight") inside with closing(NoClose()): and the exception that actually propagated was AttributeError: 'NoClose' object has no attribute 'close', with the original ValueError attached as __context__ (the traceback shows *During handling of the above exception, another exception occurred*). A broad except AttributeError handler will bury the real business error.

Third boundary: closing a generator really closes it. After the block, gi_frame became None and the next next() returned StopIteration - that is termination, not leak repair. The one-line rule: **objects that support the with protocol should be used with with directly, not wrapped in closing**. I also verified that calling close() a second time on a file passes silently - harmless, but pointless.

## Reusing a single-use instance: AttributeError, not the error you expect

What happens on the second with of a @contextmanager instance? I measured:

```
from contextlib import contextmanager

@contextmanager
def res():
    yield 1

cm = res()
with cm as v:      # first use, fine
    print(v)
with cm as v:      # second use
    pass
# AttributeError: '_GeneratorContextManager' object has no attribute 'args'
```

Not RuntimeError: generator didn't yield (that message belongs to a generator function without a yield), but a far more confusing AttributeError. The root cause is at L139:

```
del self.args, self.kwds, self.func
```

__enter__ deliberately deletes these attributes; the comment says *they are only needed for recreation, which is not possible anymore*. The single-use guard is implemented by deleting attributes, so the second entry explodes on a missing attribute. Fix: build a fresh instance each time - with res() as v: - and never store the instance for reuse.

## Troubleshooting: four real errors and their fixes

All four errors were reproduced verbatim on my machine; see the environment section above.

**Error 1 - TypeError: cb0() takes 0 positional arguments but 3 were given**

- Symptom: you pass a plain function to stack.push(), and the crash happens when the with block exits. With a zero-argument lambda the message is TypeError: <lambda>() takes 0 positional arguments but 3 were given.
- Cause: push (L495-511) treats anything without __exit__ as a callable - the docs line is *assume it's a callable* - and the unwind loop (L591-596) calls it as cb(*exc_details), a three-argument signature. callback() wraps your function and calls it with exactly the arguments you passed.
- Fix: route plain functions through stack.callback(fn, *args); if you must use push, declare the function as def fn(et, ev, tb) or add *exc_info.

```
def cb0():
    print("zero-arg ok")

with ExitStack() as st:
    st.callback(cb0)     # works

with ExitStack() as st:
    st.push(cb0)         # TypeError: cb0() takes 0 positional
                         # arguments but 3 were given
```

**Error 2 - ValueError: I/O operation on closed file**

- Symptom: you write into a StringIO inside with closing(StringIO()) and call getvalue() after the block. Pointing redirect_stdout at an already-closed StringIO and printing raises the same error (reproduced).
- Cause: closing.__exit__ (L363) calls close() unconditionally, and StringIO.close() discards the buffer.
- Fix: copy s.getvalue() into a variable inside the block, or use with StringIO() as s:.

**Error 3 - AttributeError: 'NoWrite' object has no attribute 'write'**

- Symptom: the object you passed to redirect_stdout(obj) has no write method; the first print inside the block crashes. The mirror case is closing raising 'NoClose' object has no attribute 'close' in the exit phase.
- Cause: redirect_stdout only assigns on entry and validates nothing (same for redirect_stderr and closing); the error is deferred until first real use.
- Fix: check hasattr(obj, "write") before entering, or pass an io.StringIO() / a real file object.

**Error 4 - AttributeError: '_GeneratorContextManager' object has no attribute 'args'**

- Symptom: the second with on a @contextmanager instance.
- Cause: the single-use guard at L139, del self.args, self.kwds, self.func.
- Fix: call the decorated function again to build a new instance.

## When to use which tool

- redirect_stdout: single-threaded scripts, CLI entry points, and test fixtures that capture your own code's output. In a multithreaded process, a global redirect is a trap; use logging or per-thread buffers - the concurrency trade-offs are in my [ThreadPoolExecutor vs asyncio comparison](https://yaohehe.github.io/2026-11-04-threadpoolexecutor-vs-asyncio-8-workers-beat-20-en.html).
- ExitStack: when the number of resources is unknown at write time, when registration is conditional, or when ownership moves to the caller (pop_all). For the mutex and ownership boundary, see [the file lock that threading.Lock never fixed](https://yaohehe.github.io/2026-11-16-python-file-locking-what-threadinglock-never-did-en.html).
- closing: only as a fallback for third-party objects without with support. Standard library objects - files, StringIO, sockets - go through with obj as x: directly.

## FAQ

**Q: Can a lock make redirect_stdout thread-safe?**

No. A lock only makes the swap itself mutually exclusive; it cannot change the fact that the swapped target is a global variable. During the window, any thread's print still lands in your buffer - I measured 10/10, 100% captured. The docs call it **. Use logging or per-thread buffers instead.

**Q: What is the real difference between callback and push?**

Three things. push calls a plain callable with three exception arguments (a zero-argument function raises TypeError), while callback calls yours with the arguments you passed. push can suppress an exception by returning a true value, callback never can (docstring: *Cannot suppress exceptions*). And push on an object with __exit__ registers the exit method without ever calling __enter__ - only enter_context enters.

**Q: How is closing different from using with on the object?**

closing.__enter__ returns the object unchanged and closing.__exit__ calls close() unconditionally, while the with protocol lets the object decide both steps. Wrapping a with-capable object in closing is a downgrade and also destroys the "read the result on exit" pattern (the StringIO case measured above). Reserve it for third-party objects.

**Q: What is the right way to collect output from worker threads?**

Pass each thread its own io.StringIO() or file object - whoever produces the output owns the buffer - or use logging with per-thread handlers. A global redirect_stdout window swallows the whole process's output; I measured 0% left on the real stdout.

The exception-routing layer (who may swallow an exception and where the chain breaks) is covered in my previous piece [Python's with and ExitStack: where exceptions vanish](https://yaohehe.github.io/2026-12-13-pythons-with-and-exitstack-where-exceptions-vanish-en.html); this article covers the resource and output boundary. Together the two form a complete map of with semantics.
