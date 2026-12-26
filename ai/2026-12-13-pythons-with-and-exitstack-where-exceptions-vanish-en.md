---
title: "Python's with and ExitStack: Where Exceptions Vanish"
lang: en
slug: 2026-12-13-pythons-with-and-exitstack-where-exceptions-vanish-en
published: 2026-12-13
html_url: https://yaohehe.github.io/2026-12-13-pythons-with-and-exitstack-where-exceptions-vanish-en.html
kind: technical
tags: [Python, exception handling, with statement]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-13-python-with-exitstack.html
---

Last week a batch file-export job did something I could not explain. The same with block crashed on my laptop but only skipped a few rows on the production box, with a clean log. Same code, same data format, one difference: that machine's source had a couple of dirty records. Three hours later the cause was a single line inside a context manager: return True. It had been telling the caller that every failure was "handled".

We write with a dozen times a day, but its exception path is really four independent decisions: who receives the exception, who decides whether to swallow it, what trace survives, and whether that trace gets erased during cleanup. Each layer has its own default, and together they produce the worst class of bug there is — green tests, missing data.

**TL;DR**: __exit__ is judged by truthiness alone, so return True and return "no" behave the same while return 0 does not suppress; when __enter__ raises, neither the body nor the cleanup runs; return and break hand __exit__ three Nones, indistinguishable from a normal finish; a @contextmanager generator that ends normally after receiving an exception counts as having handled it; and one failing ExitStack callback erases the original exception from the chain.

*Exception inside a with block · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## A with statement is really five steps

The official docs publish the equivalent expansion, and it is clearer than any tutorial:

```
manager = (EXPRESSION)
enter = manager.__enter__
exit = manager.__exit__
value = enter()
hit_except = False
try:
    TARGET = value
    SUITE
except:
    hit_except = True
    if not exit(*sys.exc_info()):
        raise
finally:
    if not hit_except:
        exit(None, None, None)
```

Three details hide in that template. First, __exit__ is called in the except branch or the finally branch, never both, so it runs exactly once. Second, the exception path reads if not exit(...): raise — it tests truthiness, not is True. Third, on the non-exception path the return value of exit(None, None, None) is thrown away. The docs put it plainly: "If the suite was exited for any reason other than an exception, the return value from the __exit__() is ignored."

So "return True from __exit__ and the exception is swallowed" is only half true. The accurate version: the return value matters only on the exception path, and what matters is its truthiness.

## The return value is read as truthiness, and five of nine values swallow

I tested the same ValueError under nine return values:

| __exit__ returns | What happens |
|---|---|
| True | swallowed, execution continues |
| 1 | swallowed |
| "no" | swallowed |
| [1] | swallowed |
| False | re-raised |
| None | re-raised |
| 0 | re-raised |
| "" | re-raised |
| [] | re-raised |

Two rows deserve a pause: "no" and []. One is a string that says the opposite of what it does; the other is an empty list. The string suppresses, the list does not. Somebody writing return "no exceptions swallowed" for clarity would silently disable every error in that scope. No warning, no type check.

The datamodel docs say "it should return a true value" and never require a bool. If you mean "do not suppress", the only safe form is an explicit return False.

## SystemExit and KeyboardInterrupt are not exempt

__exit__ receives every BaseException, not just Exception. The same manager that returns True will also swallow a SystemExit and a KeyboardInterrupt:

```
class Bare:
    def __enter__(self): return self
    def __exit__(self, et, ev, tb): return True

with Bare():
    raise SystemExit('injected')          # process keeps running

with Bare():
    raise KeyboardInterrupt('injected')   # Ctrl+C eaten
```

Both lines completed without propagating. In a long batch job this looks like "the interrupt key does nothing". The fix is to return a true value only for the types you actually intend to handle and return False otherwise.

## When __enter__ raises, body and cleanup are both skipped

The with docs make a conditional promise: "if the __enter__() method returns without an error, then __exit__() will always be called." Read it backwards: if __enter__ fails, __exit__ is never called.

I built a manager that raises RuntimeError inside __enter__ and logged every step:

```
log = ['enter(boom)']
body executed: False; __exit__ called: False
```

This has a direct consequence for resource handling. Put "open the file" in __enter__ and "close the file" in __exit__, and a half-finished open (permission denied, connection timeout) leaves nobody to close anything. Whatever __enter__ allocated before failing must be rolled back inside __enter__ itself.

The @contextmanager form hides the same trap one level deeper: if the generator raises before yield, even the cleanup code after the yield never runs. My trace contained a single line, the pre-check failure. The yield and the code after it never executed.

## return and break hand __exit__ three Nones

Exit the body with return or break and __exit__ receives (None, None, None), exactly what it gets when the body runs to the end:

```
[return] __exit__ args: None / None / None
[break]  __exit__ args: None / None / None
```

The official template confirms why: finally: if not hit_except: exit(None, None, None) separates "exited because of an exception" from "exited for any other reason". It does not separate "finished normally" from "returned early".

That breaks a common pattern: putting the commit inside __exit__ and treating "no exception arrived" as success. This code commits a half-processed row:

```
def process(row):
    with Transaction():        # __exit__ does: if et is None: commit()
        if not row: return     # early return still commits
```

To tell the difference you must set a flag in the body or re-check business state inside __exit__. The arguments do not carry that information.

## @contextmanager throws the exception back at the yield line

With @contextmanager, the exception is thrown into the generator at the yield, not settled at the end of the block. The generator gets to catch, convert, or pass it on. Six variants, six outcomes:

| Code inside the generator | Outcome |
|---|---|
| plain yield, no try | original object propagates |
| except ValueError: raise | original object propagates, same identity |
| except ValueError: pass | exception swallowed, execution continues |
| except ValueError: return | exception swallowed |
| except ValueError: yield 2 | RuntimeError: generator didn't stop after throw() |
| no yield at all | RuntimeError: generator didn't yield |

Rows two and three are two faces of the same trap. Re-raising passes the same object, and contextlib compares identity with is, so it lets it through. But as soon as the generator catches the exception and then finishes normally — pass counts — contextlib concludes the exception was handled and returns a true value to the with.

The docs are explicit: "If an exception is trapped merely in order to log it or to perform some action (rather than to suppress it entirely), the generator must reraise that exception." Forgetting the re-raise after logging is the single most common production bug in this pattern.

## When cleanup raises, it replaces the body exception

The most counter-intuitive rule on the normal path: an exception raised during cleanup replaces the body exception. Raise inside a hand-written __exit__ and the new exception is what escapes, with the original demoted to __context__:

```
escaped: RuntimeError: cleanup blew up
__context__ = ValueError: body boom
```

The generator form (try: yield plus finally: raise) behaves identically. That alone is fine — the chain still holds both. The real problem is in the next section.

Also, if the body returned a value and __exit__ raises, the return value is discarded:

```
def f():
    with BoomOnExit():
        return 'the value I wanted'
# measured: f() does not return, RuntimeError: cleanup failed
```

## An ExitStack callback that raises erases the original exception

ExitStack unwinds in LIFO order, which is easy to confirm — two callbacks registered in order run in reverse:

```
order = ['body', 'callback-2', 'callback-1']
```

When the body raises, the callbacks still all run, and then the original exception propagates untouched. So far, correct.

The problem appears when a callback fails. I registered a callback that always raises OSError, then raised ValueError in the body. The exception I caught was:

```
OSError: callback blew up
__context__      = None
__cause__        = None
__suppress_context__ = False
```

The original ValueError is not on the chain, not in the context, simply gone. The same scenario with a hand-written __exit__ leaves a chain of length two, original included. The reason: ExitStack stores the body exception in an arguments tuple before running callbacks, so the interpreter is not "handling" that exception while the callback runs and never attaches __context__.

This is expensive. On the server you see "failed to close connection" and the queue, transaction, or parse failure that caused it is gone. Do not raise inside ExitStack callbacks; log first, and never assume the earlier cause is still reachable.

One quieter difference: stack.push(obj) registers only __exit__ and never calls __enter__, while stack.enter_context(obj) does. My trace shows one enter missing after push — if an object initializes in __enter__, push hands the stack a half-built object.

## suppress returns a true value only for the types you listed, matched by isinstance

contextlib.suppress returns True on a match, so its matching rule is worth knowing: it uses isinstance, so subclasses match too.

```
suppress(ValueError) vs ValueError           -> swallowed
suppress(ValueError) vs KeyError             -> escapes
suppress((ValueError, KeyError)) vs KeyError -> swallowed
suppress(Exception) vs SystemExit            -> escapes
suppress(BaseException) vs SystemExit        -> swallowed
suppress(ValueError) vs MyErr(subclass)      -> swallowed
```

suppress(Exception) lets SystemExit through, suppress(BaseException) eats it — writing suppress(BaseException) means "Ctrl+C does not work".

Since 3.12 there is one more layer: when the block raises an ExceptionGroup, suppressed sub-exceptions are removed from the group and the rest are re-raised in a new group built by derive(). Measured: suppress(ValueError) against ExceptionGroup('batch failed', [ValueError, KeyError]) escaped as ExceptionGroup('batch failed', [KeyError('k1')]) with a single sub-exception; a group made entirely of ValueError was swallowed whole. For contrast, a plain try/except ValueError does not catch that group at all.

## Two more ways to lose an exception: return in finally, and truthy exits in a loop

try/finally shares the trap: return inside finally swallows the propagating exception, and the enclosing except never sees it.

```
def swallow_by_finally():
    try:
        raise ValueError('nobody will hear about this')
    finally:
        return 'finally wins'
# measured: returns 'finally wins'; the caller sees nothing
```

The loop shape is more common. A __exit__ that returns True eats every failure inside the loop, and the loop runs to completion:

```
done = 9; 2 of 5 items failed silently, zero errors reported
```

done = 9 is 1+3+5; the two string items each raised ValueError and were swallowed. Only an external counter knows two items failed. In tests somebody usually eyeballs the output; in production nobody does, and the export is short by tens of thousands of rows.

## Of eight common context managers, exactly one suppresses

I ran the same ValueError under the managers people use every day:

| Manager | With a ValueError |
|---|---|
| open(...) | escapes |
| threading.Lock() | escapes |
| contextlib.closing(...) | escapes |
| contextlib.suppress(ValueError) | swallowed |
| contextlib.suppress(KeyError) | escapes |
| @contextmanager generator (plain yield) | escapes |
| ExitStack() | escapes |
| sqlite3.connect(':memory:') | escapes |

Seven of eight return False or None. The standard library's default stance is "do not interfere with exceptions"; suppressing is a decision you have to write down. When you build your own manager, follow that default: return a true value only for the types you really mean to handle.

## Troubleshooting: five real errors

**1. TypeError: 'OnlyEnter' object does not support the context manager protocol (missed __exit__ method)**

The class defines __enter__ only. with loads both methods before entering, so a missing __exit__ rejects the object. Add one, even if it only returns False.

**2. TypeError: 'OnlyExit' object does not support the context manager protocol**

The reverse case. Note the message has no "missed __enter__ method" suffix — the two errors are worded asymmetrically, so a single grep pattern will miss one.

**3. TypeError: BadSig.__exit__() takes 3 positional arguments but 4 were given**

__exit__ was declared with too few parameters (def __exit__(self, a, b)). with always passes four, and the "3" in the message counts self.

**4. RuntimeError: generator didn't stop after throw()**

The @contextmanager generator yielded again after receiving the exception. It must either finish normally (swallow) or raise (propagate); it cannot pause. Look for a yield inside the except branch.

**5. RuntimeError: generator didn't yield**

The decorated function never reached a yield — usually an if False: yield placeholder branch that actually executed. Make sure every path yields exactly once inside the try.

## A short checklist

- Return True from __exit__ only when you mean to swallow; return False explicitly otherwise, never a non-empty string or list.
- Roll back half-built resources inside __enter__; do not wait for __exit__.
- Do not hang "commit" or "mark success" solely on __exit__ receiving no exception; return and break arrive there too.
- Log, then raise inside a @contextmanager, or the exception counts as handled.
- Never raise inside an ExitStack callback; it removes the original exception from the chain.
- Do not use a truthy __exit__ in a loop unless an external failure counter exists.

## FAQ

**Q: If the body already returned, does a True from __exit__ still swallow anything?**

No. On a non-exception exit the return value is ignored and the return value of the function survives — unless __exit__ itself raises, in which case the return is discarded and the exception propagates.

**Q: Does with A(), B(): behave like two nested with statements on the exception path?**

Yes, the docs state the multi-item form is equivalent to nesting. The difference is order: A enters first, so on an exception B exits first, then A. If B returns a true value, the exception is swallowed there and A receives three Nones.

**Q: Can suppress(ValueError) swallow a subclass of ValueError?**

Yes, matching is isinstance, the same rule as except ValueError and unlike exact type equality.

**Q: Why does an ExitStack callback lose the original exception?**

Because the body exception is only an arguments tuple at that point; the interpreter is not handling it while callbacks run, so __context__ is never attached. A hand-written __exit__ raises from inside the except semantics, so the chain survives.

**Q: Can with replace try/finally?**

In most code, yes, and it is shorter. But return inside finally swallows exceptions, and __exit__'s return value is ignored on the non-exception path — the two forms are not equivalent at these edges.

Going back to that export script, the answer was plain: the source returned per-row failures, the manager treated each as handled, and only that machine was "quiet". Of the four layers in an exception path, whichever one gets taken over by a default turns a crash into a shortfall. Debugging it does not need more logging; read the return value of that __exit__ first. The same failure shape shows up in [Python file locking and cross-process mutual exclusion](https://yaohehe.github.io/2026-11-16-python-file-locking-what-threadinglock-never-did-en.html), and the other half lives in [six boundaries of pytest fixtures](https://yaohehe.github.io/2026-12-06-pytest-fixture-six-boundaries-six-silent-green-lig-en.html) and [six silent changes from pytest 7.4 to 8.4](https://yaohehe.github.io/2026-12-08-pytest-74-to-84-six-silent-changes-and-one-dud-en.html): setup succeeding never guarantees that a teardown exception surfaces. On the HTTP side, [eight defaults in Cache-Control and ETag](https://yaohehe.github.io/2026-11-17-http-cache-control-and-etag-eight-silent-defaults-en.html) is the same story — a default quietly making the decision.
