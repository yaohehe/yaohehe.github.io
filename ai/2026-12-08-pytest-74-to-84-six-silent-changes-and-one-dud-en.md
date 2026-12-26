---
title: "pytest 7.4 to 8.4: six silent changes and one dud"
lang: en
slug: 2026-12-08-pytest-74-to-84-six-silent-changes-and-one-dud-en
published: 2026-12-08
html_url: https://yaohehe.github.io/2026-12-08-pytest-74-to-84-six-silent-changes-and-one-dud-en.html
kind: technical
tags: [pytest, test toolchain, version upgrade]
has_affiliate_links: false
---

So I installed both versions into separate virtual environments and ran them against the same tree. Conditions: Windows 11 10.0.26300, CPython 3.13.14, pytest 7.4.2 and 8.4.2, two environments, one project directory, one set of test files. The six silent changes below all come from that single comparison, and the commands and output are quoted as they printed.

*Checking a pytest upgrade · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## The comparison conditions, stated up front

--collect-only -q only collects and never runs; -p no:cacheprovider disables the cache so .pytest_cache cannot carry last run's nodeid order into this one; -W appears only in the fifth case. Every result was produced twice, once per version.

There are no affiliate links in this article and no commercial test service is recommended. Every version number, command and output below came from my own machine, and each claim about upstream behavior carries an issue number you can check.

The tree contained a root-level test_zzz_file.py, a directory aaa_dir/test_zzz.py, and a package pkg/ whose __init__.py defines test_in_init plus a sibling test_inner.py, along with four dedicated cases for warns, return, yield and async.

## One: files and directories stop taking turns

A plain collection with no arguments does not produce the same order in both versions:

```
# 7.4.2
test_ret.py::test_ret
test_w.py::test_w
test_zzz_file.py::test_zzz_file
aaa_dir/test_zzz.py::test_aaa_dir
pkg/test_inner.py::test_inner
```

```
# 8.4.2
aaa_dir/test_zzz.py::test_aaa_dir
pkg/test_inner.py::test_inner
test_ret.py::test_ret
test_w.py::test_w
test_zzz_file.py::test_zzz_file
```

7.4.2 exhausts every root-level file before it touches a directory. 8.4.2 mixes files and directories together and sorts by name, which lifts aaa_dir and pkg to the front. The 8.0.0 changelog is blunt about it, issue #7777: Files and directories are now collected in alphabetical order jointly, unless changed by a plugin. Previously, files were collected before directories.

This is not cosmetic. I made both files fail and ran the identical pytest -q --maxfail=1:

```
# 7.4.2 → 1 failed, 2 passed
FAILED test_zzz_file.py::test_zzz_file - AssertionError: root-file

# 8.4.2 → 1 failed
FAILED aaa_dir/test_zzz.py::test_aaa_dir - AssertionError: in-dir
```

Same command, a different failure reported, and the count of tests that passed before the stop drops from 2 to 0. If your CI locates a problem by the first failure, or a script pulls logs from the captured nodeid, this change silently rewrites the entire entry point to your investigation.

## Two: point at __init__.py and you run someone else

pytest pkg/__init__.py is unusual, but it appears in CI setups that dispatch tests per file. Results:

```
# 7.4.2
pkg/test_inner.py::test_inner
1 test collected

# 8.4.2
pkg/__init__.py::test_in_init
1 test collected
```

Both print 1 test collected, both return 0, both run exactly one test, and they are not the same test. 7.4.2 ignores the test defined in __init__.py entirely and collects the rest of the package instead; 8.4.2 collects only __init__.py itself. Official wording, #8976: Running pytest pkg/__init__.py now collects the pkg/__init__.py file (module) only. Previously, it collected the entire pkg package.

One side finding: with pytest pkg (the directory form), both versions collect only pkg/test_inner.py::test_inner. The test inside __init__.py is collected by neither. Writing tests into __init__.py was never a supported arrangement, so that should be fixed on its own.

## Three: session.name becomes an empty string

Printing session.name from pytest_sessionstart:

```
# 7.4.2 → SESSION_NAME='proj'    the rootdir directory name
# 8.4.2 → SESSION_NAME=''
```

Same #7777 entry again: session.name is now ""; previously it was the rootdir directory name. Any in-house plugin that builds report filenames, log directories or shard names from session.name will now get an empty path segment. On Windows you get something like reports\\\\.xml, on Linux reports//.xml, and neither raises anything, the filename is simply wrong.

## Four: one more node in the parent chain

The inheritance chain of pytest.Package differs:

```
# 7.4.2  Package → Module → File → FSCollector → PyCollector → PyobjMixin → Collector → Node
# 8.4.2  Package → Directory → FSCollector → Collector → Node → ABC
```

The immediate consequence: isinstance(node, pytest.Module) flips from true to false on package nodes, and so does isinstance(node, pytest.File). The second consequence is depth. For the same pkg/test_inner.py::test_inner, 7.4.2 gives the chain Module/Package/Session while 8.4.2 gives Module/Package/Dir/Session; inside a nested package 7.4.2 has two hops and 8.4.2 has four (Module/Package/Package/Dir/Session).

A plugin that reaches for node.parent.parent to get the module's session now lands on a Dir. Nothing raises. The classification result just comes back one bucket short, or entirely empty.

Worth checking one changelog line that sounds worse than it is: 8.0's #7777 says pytest.Package now only collects files in its own directory; previously it collected recursively. I built an outer/ package with __init__.py and test_top.py, plus a nested inner/ with its own test file, and both versions collected 2 tests. The collection surface did not shrink; recursion moved into the new Dir node. Only the order changed: 7.4.2 starts with outer/test_top.py, 8.4.2 starts with outer/inner/test_deep.py.

## Five: warns re-emits what it did not match

```
def test_w():
    with pytest.warns(UserWarning, match="wanted"):
        warnings.warn("noise", DeprecationWarning)
        warnings.warn("wanted", UserWarning)
```

Under 7.4.2 this test is a clean 1 passed. Under 8.4.2 with -W error::DeprecationWarning it turns red:

```
>       with pytest.warns(UserWarning, match='wanted'):
             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
E       DeprecationWarning: noise
FAILED test_w.py::test_w - DeprecationWarning: noise
```

The #9288 wording: warns() now re-emits unmatched warnings when the context closes, previously it would consume all warnings, hiding those that were not matched by the function. In plain terms, pytest.warns used to be a vacuum cleaner that swallowed every warning inside the block. Now it swallows only the category you named and lets the rest back out when the context exits.

What cost me the most time is the error location. The caret sits on the with line, not on the warnings.warn line. Your first instinct is that match= is wrong. What actually happened is that an unrelated warning from the same block got released.

## Six: an old warning class name stops the session

With this left in an ini file:

```
[pytest]
filterwarnings =
    ignore::pytest.PytestRemovedIn8Warning
```

7.4.2 runs normally and returns 0. 8.4.2 returns 4 and dumps a traceback:

```
ERROR: while parsing the following warning configuration:
  ignore::pytest.PytestRemovedIn8Warning
AttributeError: module 'pytest' has no attribute 'PytestRemovedIn8Warning'. Did you mean: 'PytestRemovedIn9Warning'?
```

The class itself is gone. hasattr(pytest, "PytestRemovedIn8Warning") is true on 7.4.2 and false on 8.4.2, which carries PytestRemovedIn9Warning instead. 8.0 promoted the old warning from notice to error, then 8.1 deleted the class outright, so the filter cannot resolve its target during parsing.

Note the exit code is 4, not 1. Most CI only checks for non-zero, which is fine. If your scripts branch on 1/2/4, meaning failed tests, interrupted, usage error, the first trigger after upgrading takes the wrong branch.

## The entry that says fail and still passes

The 8.4.0 changelog, #12346, reads: Tests will now fail, instead of raising a warning, if they return any value other than None. Taken literally, a test that returns something should turn red.

Measured on 8.4.2, clean directory, no ini, no -W:

```
test_ret.py::test_ret returned <class 'int'>
1 passed, 1 warning
```

Still passing. The source agrees. Around line 161 of _pytest/python.py the code still calls warnings.warn(PytestReturnNotNoneWarning(...)), and no default filter in the package promotes that warning to an error. I grepped the whole _pytest tree: PytestReturnNotNoneWarning appears in exactly three places, the class definition in warning_types.py, and the import plus the call in python.py. Only an explicit -W error::pytest.PytestReturnNotNoneWarning produces FAILED, and the reported location is python.py:161, pytest's own source line.

There is also an information regression. The 7.4.2 message says Expected None, but ... returned 42, which will be an error in a future version of pytest, which names the value. 8.4.2 says returned <class 'int'>, which only names the type. Same assertion-fixing task, less information from the newer version.

One conclusion: do not let a changelog set your upgrade priorities. This entry turns nothing red on 8.4.2, and handling it first is wasted effort.

## Two that really turn from yellow to red

These two do flip.

Yield. 7.4.2 recorded a test function containing yield as xfailed and emitted PytestCollectionWarning: yield tests were removed in pytest 4.0, returning 0. 8.4.2 errors during collection:

```
ERROR collecting test_y.py
'yield' keyword is allowed in fixtures, but not in tests (test_y)
!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!
```

And Interrupted stops the other files in the same batch from running. An xfail case that never actually executed can now block the entire collection. Official 8.4.0, #12960.

Async. 7.4.2 recorded skipped with PytestUnhandledCoroutineWarning and returned 0. 8.4.2 fails outright:

```
async def functions are not natively supported.
You need to install a suitable plugin for your async framework
```

Official 8.4.0, #11372. Projects without pytest-asyncio or anyio see those tests move from skipped to failed, and the coverage number follows.

One counter-example worth knowing. 8.2.0 #12089 says unittest.TestCase subclasses must be instantiable as MyTestCase('runTest'), which sounds threatening. I wrote a TestCase with an argument-free def __init__(self) and measured it: both versions ERROR. 7.4.2 blows up while building the item (unittest.py:201), 8.4.2 blows up earlier, during collection, inside newinstance() at unittest.py:83. Both print TypeError: MyTestCase.__init__() takes 1 positional argument but 2 were given. The outcome is unchanged; the explosion simply arrives earlier.

## Troubleshooting: three real errors and what to do

AttributeError: module 'pytest' has no attribute 'PytestRemovedIn8Warning', exit code 4. Root cause: a warning class name in an ini file or in -W points at a class that no longer exists. Fix: rename it to PytestRemovedIn9Warning, or delete the line. On 8.x it can no longer be raised, so keeping it is pure liability.

Failed: 'yield' keyword is allowed in fixtures, but not in tests (test_y), a collection ERROR with Interrupted. Root cause: yield inside a test function. Fix: yield belongs in fixtures only. To validate in stages inside a test, use a pytest.warns or pytest.raises block, or move the intermediate state into a fixture.

E DeprecationWarning: noise pointing at the with pytest.warns(...) line. Root cause: 8.x re-emits unmatched warnings from inside the block. Fix: either capture the unrelated warnings in a warnings.catch_warnings() block of their own, or narrow the pytest.warns block down to the single line that emits the target warning.

## Upgrade order

Collect first, execute later. That is the only ordering I would hard-code after this round:

- Before upgrading, run pytest --collect-only -q -p no:cacheprovider > old.txt
- After upgrading, produce new.txt with the same command, diff the sets (who appeared, who vanished), then diff the order (a reordering with an identical set counts too)
- Grep filterwarnings for the old warning class name
- Grep plugins and conftest for session.name, parent.parent, isinstance(.*pytest.Module)
- Grep with pytest.warns( and confirm no third-party warning sits inside the block
- Only then handle the return, yield and async cases

Any failure in the first four steps is silent: the suite stays green while the result changes. The last two are loud failures, and loud is easier.

## FAQ

**Q: If pytest -q is green, is the upgrade safe?**

No. Five of the six silent changes here are invisible in -q output: collection order, the collection set for __init__.py, session.name, parent hop count, and when warns releases what it did not match. They surface only during an early stop, or only inside a plugin.

**Q: Is --strict still usable?**

Usable, but not worth using. 7.4.2 emits PytestRemovedIn8Warning: The --strict option is deprecated, use --strict-markers instead. when you pass it; 8.4.2 emits nothing and only labels it in --help as (Deprecated) alias to --strict-markers. The warning disappearing is not the same as support returning. Write --strict-markers everywhere instead.

**Q: What should I look at before moving on to 9.x?**

PytestRemovedIn9Warning. The 9.0 changelog, #13779, states that these warnings become errors by default. The marks-on-fixtures case in this article is currently only a single PytestRemovedIn9Warning: Marks applied to fixtures have no effect on 8.4.2, and it will genuinely break on 9.x.

## Closing

Same code, same command, two versions, and the answers can differ while almost nothing raises. The most valuable first step in a pytest upgrade is not editing code. Save the old nodeid list and an old junit report, then diff both after the upgrade.

For the same tool at a deeper layer, [pytest fixtures: six boundaries and six silent green lights](https://yaohehe.github.io/2026-12-06-pytest-fixture-six-boundaries-six-silent-green-lig-en.html) covers lifecycle semantics on 7.4.2. On the environment side, [uv sync deletes what pip installed](https://yaohehe.github.io/2026-12-07-uv-sync-deletes-what-pip-installed-lock-env-cache-en.html) covers which of the three layers decides. On the static-check side, [mypy 2.4.1 first run: six layers that never power on](https://yaohehe.github.io/2026-12-01-mypy-241-first-run-six-layers-that-never-power-on-en.html) is the same family of silent green.
