---
title: "pytest fixture: six boundaries, six silent green lights"
lang: en
slug: 2026-12-06-pytest-fixture-six-boundaries-six-silent-green-lig-en
published: 2026-12-06
html_url: https://yaohehe.github.io/2026-12-06-pytest-fixture-six-boundaries-six-silent-green-lig-en.html
kind: technical
tags: [pytest, Python, testing]
has_affiliate_links: false
---

A green test report only says pytest did not catch the failure it was looking for. The set of things it cannot catch is larger than most people assume.

I treat a fixture as a resource factory and ask four questions: when is it built, how many times, in what order is it unwound, and what does parametrization multiply that by. Those questions break real projects far more often than "how do I write this assert" ever does. Everything below ran on this machine: Windows 11 10.0.26300, CPython 3.13.14, pytest 7.4.2. I then re-ran the key behaviours on 8.4.2 (installed into a scratch directory and mounted with PYTHONPATH, leaving the main environment alone). All six conclusions match across both versions, and the comparison block is at the end.

**TL;DR**:

- Fixtures are lazy. A session-scoped fixture may not be built until the third test asks for it, not at session start.
- Only one instance is cached per scope. Teardown mirrors setup, but the code after yield runs before callbacks registered with request.addfinalizer.
- Scope mismatch is not a warning. It fails during setup with ERROR, and the three classic tmp_path / monkeypatch mistakes all die there.
- Parametrization multiplies the instances that scope just saved, and fixture params nest in the opposite direction from stacked parametrize decorators.
- Six defaults weaken the signal: teardown errors still count as passed, non-strict xfail, empty parameter sets, python -O, a typo in a mark, and the default caplog level.

*how a fixture moves from request to teardown · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Boundary one: a fixture exists only once a test asks for it

The official docs are explicit: fixtures are created when first requested by a test, and destroyed based on their scope. I wired logging into three scopes, two test files, three tests, and this is the order that landed on disk:

```
M+      module fixture created
F+      function fixture created (depends on module)
t1      test one runs
F-      test one torn down
F+      test two created
t2      test two runs
F-      test two torn down
S+      session fixture created here, not earlier
t3      test three runs (first one to request session)
M-      module boundary reached, module torn down
S-      session boundary reached, session torn down
```

Two things surprised me. First, S+ appears immediately before the third test rather than at session start: the session fixture is just as lazy as the rest, and it did not exist while the first two tests ran. Second, M- comes before S-, so teardown runs narrow to wide while setup ran wide to narrow.

The saving is measurable. Six tests requesting one fixture, only the scope changed:

| Declaration | Times the fixture body ran |
|---|---|
| @pytest.fixture (function, the default) | 6 |
| @pytest.fixture(scope="module") | 1 |
| @pytest.fixture(scope="session") | 1 |

So the cost of "the default is function scope" is a fresh connection, file read or container per test. At six tests it is invisible; at six hundred it is the whole runtime.

## Boundary two: teardown mirrors setup, but the code after yield is not last

Mixing yield with request.addfinalizer is where the order gets misremembered. One function-scoped fixture, two finalizers registered before the yield, one print after it:

```
@pytest.fixture
def order_fx(request):
    print("yield-setup")
    request.addfinalizer(lambda: print("finalizer-1"))
    request.addfinalizer(lambda: print("finalizer-2"))
    yield "v"
    print("yield-teardown")
```

The order is yield-setup → yield-teardown → finalizer-2 → finalizer-1. The code after yield is the first cleanup to run, both addfinalizer callbacks come after it, and they run last-registered-first.

The reason is mechanical: a yield fixture's own cleanup is itself a finalizer, and pytest registers it after the fixture body has already reached the yield, which is later than the two addfinalizer calls inside the body. Because finalizers run LIFO, that implicitly registered one goes first. The docs line "For finalizers, the first fixture to run is last call to request.addfinalizer" describes ordering among the finalizers you registered, not this implicit one.

There is a second asymmetry worth remembering. If a fixture raises before its yield, the code after that yield never runs, but every fixture that already set up successfully for the same test is still torn down. The docs say the same thing: pytest will not run the teardown code after that yield statement, while for every fixture that has already run successfully it will still attempt a teardown.

## Boundary three: scope mismatch aborts during setup, it is not a warning

The moment a wide-scoped fixture depends on something narrower, collection turns red. These are the three I actually hit, verbatim:

```
ScopeMismatch: You tried to access the function scoped fixture fn with a session scoped request object, involved factories:
ScopeMismatch: You tried to access the function scoped fixture monkeypatch with a session scoped request object, involved factories:
ScopeMismatch: You tried to access the function scoped fixture tmp_path with a session scoped request object, involved factories:
ERROR test_scope.py::test_needs_sess - Failed: ScopeMismatch: You tried to ac...
3 errors in 0.03s
```

Note the shape: ERROR, not FAILED, counted in errors, and zero tests executed. The docs put it plainly: it is fine for fixtures to use broader scoped fixtures but not the other way round. A wide fixture outlives a narrow one, so it cannot guarantee the narrow one still exists.

Each has a standard fix, and none of them is "lower the scope of everything":

| What you want | Wrong way | Right way |
|---|---|---|
| One temp directory per session | session fixture asks for tmp_path | use tmp_path_factory, call mktemp yourself |
| Patch something session-wide | session fixture asks for monkeypatch | patch inside the fixture, or wrap a region in monkeypatch.context() |
| Reuse a function-scoped object across a session | session fixture depends on it | lift it a level, or parametrize and assemble in the test |

## Boundary four: parametrization multiplies back what scope saved

With params on a fixture, one test function becomes N tests. Two parametrized fixtures requested by one test give a cartesian product. With a=[1,2] and b=[x,y,z], the actual run order is:

```
CART 1 x     CART 1 y     CART 1 z
CART 2 x     CART 2 y     CART 2 z
```

The first fixture is the outer loop and changes slowest; the second changes fastest. Stack two parametrize decorators instead and the direction flips:

```
@pytest.mark.parametrize("p", ["A", "B"])
@pytest.mark.parametrize("q", [10, 20])
def test_stack(p, q): ...
```

That prints A 10, B 10, A 20, B 20. The decorator hugging the function (q) becomes the outer loop, while the top decorator changes fastest. Same engine, two nesting directions, which is why -k selections that look obviously correct sometimes run one extra case or skip one.

There is a cost line as well. Parametrized fixtures do get invoked repeatedly, and the docs say so: pytest only caches one instance of a fixture at a time, which means that when using a parametrized fixture, pytest may invoke a fixture more than once in the given scope. Measured, two params across two tests gave four setups. With module or session scope, pytest groups tests by parameter value so the fewest resources are alive at once:

```
SETUP p1 → test A → test B → TEARDOWN p1
SETUP p2 → test A → test B → TEARDOWN p2
```

Grouping is by parameter value, not by test. That distinction matters a lot when the fixture starts a database container or binds a port.

## Boundary five: when a parameter name collides, parametrize silently wins

This one is the quietest. I defined a fixture named user and also parametrized the same name:

```
@pytest.fixture
def user():
    print("FIXTURE user created")
    return {"name": "from-fixture"}

@pytest.mark.parametrize("user", [{"name": "from-param"}])
def test_param_overrides_fixture(user):
    print("test sees:", user)
```

The only output is test sees: {'name': 'from-param'}. The line FIXTURE user created never printed: the fixture was skipped entirely, with no warning, no note, and a passing test.

The same family has another member: giving a parameter a default value silently cancels injection.

```
def test_default_arg(tmp_path=None):
    print(type(tmp_path).__name__, tmp_path is not None)
```

That prints NoneType False. Because the argument has a default, pytest treats it as not requesting the fixture and leaves it None. Every write your test does through tmp_path then lands on None, either raising or being swallowed by your own guard clause.

## Boundary six: monkeypatch restores at the end of the test, not at the end of the statement

monkeypatch gets treated as "change it and forget it, it will be restored". It is restored, but the restore point is the end of that fixture or test, not the end of the line. Four behaviours I verified:

```
A exists('/nope') = True   env = from_fixture      # patched inside a fixture
B exists('/nope') = False  env = None              # next test, already restored
delenv missing -> KeyError 'NOPE_NOT_SET'          # deleting a missing var raises
sep now Y → sep after undo \                       # two setattr calls, undo() restores
```

The second line is the important one: cross-test contamination will not happen, but you cannot patch and un-patch "locally" inside a single test without monkeypatch.context(). And delenv is not forgiving: deleting an environment variable that does not exist raises KeyError unless you pass raising=False.

Wanting a monkeypatch inside a session-scoped fixture is exactly the third ScopeMismatch above.

## Six defaults that keep a green light untrustworthy

I ran each of these separately. The common thread is either rc=0, or a red light diluted into a different counter.

**One: a teardown error still counts the test as passed.** Three tests, two fixtures raising RuntimeError after yield, one raising during setup:

```
ERROR test_td.py::test_with_boom - RuntimeError: teardown exploded
ERROR test_td.py::test_after - RuntimeError: teardown exploded
ERROR test_td.py::test_setup_fail - RuntimeError: setup exploded
5 passed, 1 skipped, 3 errors in 0.19s
```

test_with_boom appears in both passed and ERROR. The process exit code is 1, but any dashboard counting the word passed shows five. In CI, decide green by exit code, never by that summary line.

**Two: xfail is non-strict by default, so xpass is not a failure.** A test expected to fail actually passes, the summary says 1 xpassed in 0.02s, and rc is 0. Only with -o xfail_strict=true does it become 1 failed with rc=1. In other words, "the bug is fixed now" is news nobody gets by default.

**Three: an empty parameter set makes the test disappear.** @pytest.mark.parametrize("v", []) does not error, it reports:

```
SKIPPED [1] test_empty.py:2: got empty parameter set ['v'], function test_empty at ...
1 skipped in 0.01s
```

rc=0. On the day the data source returns an empty list, this test becomes a skip, and skips render the same colour as passes in most pipelines. Without -rs you cannot even see why.

**Four: python -O only strips asserts outside test modules.** This contradicts the folklore. Asserts inside test modules are rewritten by pytest and still fire under -O: my deliberately failing test still came back FAILED. What gets stripped is a helper module:

```
PytestConfigWarning: assertions not in test modules or plugins will be ignored
because assert statements are not executed by the underlying Python interpreter
(are you using python -O?)
1 passed, 1 warning in 0.01s
```

So a validation function living in helpers.py becomes a no-op under -O, the suite reports one pass with rc=0, and the only trace is a warning line.

**Five: a typo in a mark is only a warning.** I wrote @pytest.mark.smokee with an extra e. Full run: 1 passed, 2 warnings, rc=0, with two PytestUnknownMarkWarning lines. The real damage appears at selection time, where pytest -m smoke gives:

```
3 deselected, 1 warning in 0.01s
```

rc=5, no tests collected. If a pipeline treats rc=5 as "nothing matched, move on", that batch has never run. Adding --strict-markers makes the typo fail at collection.

**Six: caplog captures WARNING and above by default.** One logger emits an INFO and a WARNING line; len(caplog.records) is 1 and caplog.text has no INFO. It is not logger configuration, it is caplog's default capture level. When you assert "this message appears in the logs", INFO-level messages were never in scope.

| Symptom | rc | Summary line | What is true |
|---|---|---|---|
| teardown raised | 1 | 5 passed, 3 errors | the passed count includes errored tests |
| xpass after xfail | 0 | 1 xpassed | the known bug may be fixed |
| empty parameter set | 0 | 1 skipped | the test never ran |
| python -O with a helper assert | 0 | 1 passed, 1 warning | the assertion was stripped |
| mark typo plus -m selection | 5 | 3 deselected | nothing was selected |
| default caplog level | 1 (if asserting text) | looks normal | INFO lines were never recorded |

## Six conclusions across both local versions

The main environment is pytest 7.4.2. To rule out a version quirk, I installed 8.4.2 into a scratch directory and mounted it with PYTHONPATH, then re-ran the four behaviours that matter most:

```
7.4.2  teardown error  → 2 passed, 1 skipped, 3 errors    rc=1
8.4.2  teardown error  → 2 passed, 1 skipped, 3 errors    rc=1
7.4.2  xpass           → 1 xpassed                        rc=0
8.4.2  xpass           → 1 xpassed                        rc=0
7.4.2  python -O       → 1 passed, 1 warning              rc=0
8.4.2  python -O       → 1 passed, 1 warning              rc=0
7.4.2  finalizer order → yield-teardown, finalizer-2, finalizer-1
8.4.2  finalizer order → yield-teardown, finalizer-2, finalizer-1
```

Identical on both. So I will not write "the new version fixed this". These are long-lived design choices, not implementation slips.

## Troubleshooting: four errors you can reproduce in a minute

**Error one: a fixture asks for something narrower, and you get ScopeMismatch.**

```
ScopeMismatch: You tried to access the function scoped fixture tmp_path with a
session scoped request object, involved factories:
```

Fix: switch to tmp_path_factory and create the directory with tmp_path_factory.mktemp("data"). Do not lower the scope to escape it, that just reruns the setup for every test.

**Error two: two fixtures depend on each other.**

```
E       recursive dependency involving fixture 'a' detected
ERROR test_rec.py::test_x
```

Fix: extract the shared part into a third fixture both of them depend on. pytest does not try to break the cycle, it errors out immediately.

**Error three: a misspelled fixture name.**

```
E       fixture 'no_such_fixture' not found
>       available fixtures: cache, capfd, caplog, capsys, monkeypatch, request, tmp_path, ...
```

Fix: scan available fixtures for a near match, then confirm which conftest.py defines it. A conftest.py in a subdirectory applies only to that directory and below, never upward, which is the usual cause of "but I did define it".

**Error four: the summary says passed while teardown turned red.**

```
ERROR test_td.py::test_after - RuntimeError: teardown exploded
5 passed, 1 skipped, 3 errors in 0.19s
```

Fix: put the cleanup in try/finally, or split the fixture so the fragile step owns its own teardown. A test that errors at teardown did succeed in its body, so judge the batch by the ERROR count, not the passed count.

## The order I check things in: print the layers first

For "the fixture is not taking effect" or "the order is wrong", my first move is now --setup-show, which prints every SETUP and TEARDOWN with its scope letter and the fixtures it served:

```
SETUP    S s
    SETUP    M m (fixtures used: s)
        SETUP    F f (fixtures used: m)
        test_diag.py::test_one (fixtures used: f, m, s)
        TEARDOWN F f
```

S, M and F are session, module and function; indentation is nesting depth. Once you see who is built before whom, most "I assumed the scope was different" problems evaporate. The order I use: --setup-show for layers, -rs for skip reasons, --strict-markers to kill the spelling silence, and only then the traceback.

If you want the neighbouring layers of the same theme, [TypedDict at runtime](https://yaohehe.github.io/2026-12-02-typeddict-is-just-a-dict-three-declarations-26-cas-en.html) is the case where nothing is checked at all, and [where Python's default encoding comes from](https://yaohehe.github.io/2026-11-25-python-default-encoding-six-defaults-in-one-proces-en.html) is the same question about invisible defaults. For the "thought it was exclusive, it was not" family, [Python file locking](https://yaohehe.github.io/2026-11-16-python-file-locking-what-threadinglock-never-did-en.html) covers the cross-process side. And if your suite is green while the service is still wrong, [HTTP message framing](https://yaohehe.github.io/2026-12-05-http-framing-one-content-length-two-boundaries-en.html) walks the same locate-by-boundary reasoning.

## FAQ

**Q: What is a fixture's default scope?**

Function. Without scope, every test builds it and tears it down. Saying module or session is a deliberate choice, there is no auto-detection.

**Q: Why did my session fixture not run for the first test?**

Because it is lazy. pytest builds it when a test first requests it. If the first test does not, there is no creation record to find, and nothing is broken.

**Q: The suite is green but production is wrong. What do I check first?**

The teardown ERROR lines, then the skips from -rs. The first hides errored tests inside the passed count, the second removes tests entirely, and neither changes the "no red FAILED" impression.

**Q: Should cleanup go after yield, or in addfinalizer?**

For one resource, yield reads better. For ordering-sensitive cleanup registered in several places during setup, use addfinalizer. When you mix them, remember the measured order: the code after yield runs first, then the registered callbacks, last-registered-first.

**Q: Does a parametrized fixture double the setup cost?**

Yes. With function scope the fixture runs once per parameter value per test, and higher scopes group tests by parameter value so the number of live resources stays minimal, while total setups remain parameters times the number of test groups using it.

## Closing

None of these six boundaries requires reading pytest source. They require asking, once, at which step the thing actually happens. The green light a test runner gives you covers only the failures it was built to recognise; the rest needs --setup-show, -rs, --strict-markers and the exit code together.

This post contains no affiliate links and no commission arrangements. Every command, error string and count above is from a local run and can be reproduced as written.
