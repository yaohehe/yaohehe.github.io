---
title: "mypy 2.4.1 first run: six layers that never power on"
lang: en
slug: 2026-12-01-mypy-241-first-run-six-layers-that-never-power-on-en
published: 2026-12-01
html_url: https://yaohehe.github.io/2026-12-01-mypy-241-first-run-six-layers-that-never-power-on-en.html
kind: technical
tags: [Python, mypy, type checking]
has_affiliate_links: false
---

The week you wire mypy into CI, the easiest mistake is reading only the last line. Success: no issues found in 1 source file plus exit code 0 looks like "everything passed". It only says one thing: the places mypy actually inspected had no errors. Which places it inspects is itself configurable, ignorable, and easy to mistype into silence.

I tested mypy 2.4.1 (mypy --version prints mypy 2.4.1 (compiled: yes), installed from PyPI into an isolated directory) on CPython 3.13.14, Windows 11 10.0.26300. To keep this from turning into guesswork I built six separate minimal repositories and walked each "it looks enabled but is not" path to the end. Every claim below comes with the command and the raw output.

Same machine, same code: no flags gives 0 errors, --strict gives 11. Six gates sit in between, and all six start half open. Gate five fails in two independent ways (the file is never found, or it is found with quotes baked into the value), which is why it gets two sections below.

*The six gates inside one mypy run · diagram drawn from this article*

## Gate one: Success describes scope, not code

By default mypy only fully infers types inside functions that carry annotations. An unannotated function has its parameters and return value treated as Any, and the body is skipped outright. The default is check_untyped_defs = False, and the docs are blunt: "By default the bodies of functions without annotations are not type checked."

That maps onto a very common repository: a few core files fully annotated, half the business logic unannotated. You run mypy, it goes green, and you conclude the business logic is fine. In reality not one line of it was ever reasoned about.

The minimal case:

```
def add(a, b):
    x: int = "s"
    return 1 + "a"

add(1, 2)
```

Default run:

```
A_untyped.py:2: note: By default the bodies of untyped functions are not checked, consider using --check-untyped-defs  [annotation-unchecked]
Success: no issues found in 1 source file
```

Exit code 0. Both errors inside are invisible: assigning "s" to an int, and adding an int to a str. With --check-untyped-defs:

```
A_untyped.py:2: error: Incompatible types in assignment (expression has type "str", variable has type "int")  [assignment]
A_untyped.py:3: error: Unsupported operand types for + ("int" and "str")  [operator]
Found 2 errors in 1 file (checked 1 source file)
```

That note: line is the only hint, and it appears once per file by default. If CI greps error: or only reads the exit code, the note does not exist.

## Gate two: cross-file checking, cut by follow-imports

follow_imports takes four values; the default is normal. On the same code those four behave like four different tools.

Setup: pkgb/lib.py holds two errors (a bad assignment, a bad return), and main_b2.py imports a constant from it and misuses it once.

--follow-imports=normal:

```
pkgb\lib.py:1: error: Incompatible types in assignment (expression has type "str", variable has type "int")  [assignment]
pkgb\lib.py:5: error: Incompatible return value type (got "str", expected "int")  [return-value]
main_b2.py:3: error: Incompatible types in assignment (expression has type "int", variable has type "str")  [assignment]
Found 3 errors in 2 files (checked 1 source file)
```

--follow-imports=silent:

```
main_b2.py:3: error: Incompatible types in assignment (expression has type "int", variable has type "str")  [assignment]
Found 1 error in 1 file (checked 1 source file)
```

--follow-imports=skip:

```
Success: no issues found in 1 source file
```

Exit code 0, nothing left. skip treats every module not named on the command line as Any, so the type of pkgb.lib.VALUE evaporates, and the call-site error cannot be evaluated either. silent merely stops printing errors from the imported module while keeping its type information, so the call site still fails. The two are routinely treated as synonyms; the difference is one entire error.

One more detail hides in that output: Found 3 errors in 2 files (checked 1 source file). Two files reported errors, yet the counter says one file was checked. checked N counts only files named on the command line, not modules pulled in by following imports. Use that number as a gate, for example by requiring checked to be at least 50, and you get a confident wrong answer.

--follow-imports=error is the fourth mode and the only honest one:

```
main_b2.py:1: error: Import of "pkgb.lib" ignored  [misc]
main_b2.py:1: note: (Using --follow-imports=error, module not passed on command line)
```

## Gate three: ignore_missing_imports turns a dependency into Any

Plenty of projects silence a wall of import-not-found by writing ignore_missing_imports = True globally. The name tells half the story. It does not merely stop reporting: it declares every attribute, method signature and return value of that module to be Any.

Test module totally_missing_pkg, which does not exist on disk. Default:

```
C_missing.py:1: error: Cannot find implementation or library stub for module named "totally_missing_pkg"  [import-not-found]
C_missing.py:3: note: Revealed type is "Any"
```

Add --ignore-missing-imports and the error goes away while the Any stays. Now add two obviously wrong lines:

```
x: int = m.no_such_attribute
y: str = m.anything.call(1, 2, 3)
```

With the flag: Success: no issues found in 1 source file, exit code 0. A nonexistent attribute and a call with an arbitrary argument count both pass.

Narrow it per module instead of globally:

```
[mypy-requests.*]
ignore_missing_imports = True
```

Your own modules still fail when a stub is missing, while the third-party gap is absorbed locally. The test is simple: if you never intend to use a package's types, opt it out by name; if it will be annotated eventually, do not.

## Gate four: three traps in type: ignore

# type: ignore is the thing most often treated as a mute button. It has three traps, all reproducible.

Trap one: a bare ignore swallows everything and never expires. A bare # type: ignore suppresses every error code on that line. Once the code changes and the line no longer suppresses anything, nothing says so. warn_unused_ignores is off by default. Measured:

```
D_ignore.py:3: error: Incompatible types in assignment (expression has type "str", variable has type "int")  [assignment]
D_ignore.py:3: note: Error code "assignment" not covered by "type: ignore[operator]" comment
```

Adding --warn-unused-ignores surfaces an extra line:

```
D_ignore.py:4: error: Unused "type: ignore" comment  [unused-ignore]
```

That unused-ignore means "this line no longer needs suppressing". It is off by default, so a hundred ignores accumulated over three years will never be dug out.

Trap two: the code tag does not match. Put # type: ignore[operator] on an [assignment] error and the error is not suppressed; you only get note: Error code "assignment" not covered by "type: ignore[operator]" comment. That is the good case, because it speaks. If the note is filtered by log level, what you see is "I added an ignore and it still fails", followed by doubting mypy.

Trap three: wrong line. Two measurements:

- An ignore on the def line does not cover errors in the body. Put # type: ignore after def one(), and x: int = "s" inside still reports.
- In a multi-line expression the error is reported on the operand line, not the line where you wrote the ignore. In a three-line addition the error lands on the "s") line (Unsupported operand types for + ("int" and "str")  [operator]); an ignore on line one or two changes nothing.

## Gate five, part one: the config file may never be read

Lookup starts at the current working directory and walks upward through mypy.ini, .mypy.ini, pyproject.toml, setup.cfg, with no merging at all: "there is no merging of configuration files". When a directory holds both mypy.ini and pyproject.toml, the ini wins.

Two measured failures:

- Running from the repository root with the config in nested/mypy.ini finds nothing, falls back to defaults, prints Success and exits 0. check_untyped_defs = True never applied.
- The reverse works: a config in a parent directory is found when running from a subdirectory, because the walk goes up. It never goes down.

That is the classic CI mismatch: config in backend/mypy.ini, CI does cd to the repo root, runs mypy backend/, goes green. To see which file was read, check the first line of mypy -v, or pass --config-file backend/mypy.ini explicitly. The explicit form is safer because a wrong path errors out instead of silently degrading.

## Gate five, part two: quoted regexes in mypy.ini match nothing

This one cost me the most time. exclude in an ini file is a bare value, not a string literal. Write exclude = "skip" in mypy.ini and those two quote characters become part of the regex, so it looks for a skip wrapped in quotes, never matches, and warns about nothing.

The same value, three spellings:

- mypy.ini with exclude = skip gives Found 1 error in 1 file (checked 1 source file); skip/c.py is excluded.
- mypy.ini with exclude = "skip" gives Found 2 errors in 2 files (checked 2 source files); exclusion is dead.
- pyproject.toml with exclude = "skip" works, because TOML strips the quotes for you.

One regex, one place, a different file format, one works and one does not. This is what "the config is written but does nothing" looks like: no error, no hint, the scan scope just quietly widens or narrows.

files takes the same damage, more loudly. files = "skip" in mypy.ini produces

```
"skip": error: Cannot read file: Invalid argument
Found 1 error in 1 file (errors prevented further checking)
```

Exit code 2. At least it shouts; exclude does not.

## Gate six: module opt-outs and misspelled sections nobody reports

ignore_errors is a module-level switch that swallows every error in a module:

```
[mypy-mod.*]
ignore_errors = True
```

With v: int = "s" inside mod/m.py, the run prints Success: no issues found in 1 source file, exit code 0. These sections usually get added to keep a freshly adopted subsystem from blocking CI, then forgotten. Nothing marks them as expired.

There is a matching switch that is also off by default: warn_unused_configs, default False. A misspelled section such as [mypy-nonexistent.*] produces nothing at all. With --warn-unused-configs you get one note:

```
mypy.ini: note: unused section(s): [mypy-nonexistent.*]
Success: no issues found in 1 source file
```

Still a note, still exit code 0. A misspelled section name, or a wildcard that never matches, can ride along through the entire CI history.

## From 0 to 11: the strict ladder, measured

Take a 40-line sample that looks like real code: an unannotated class, a function returning Any from json.load, a few bare dict and list generics, one stale ignore. Add flags step by step and count:

| Level | Errors |
|---|---|
| Default | 0 |
| --check-untyped-defs | 0 |
| plus --disallow-untyped-defs | 4 |
| plus --disallow-any-generics | 7 |
| plus --warn-return-any | 9 |
| plus --warn-unused-ignores | 10 |
| --strict | 11 |

The first two rows are both 0, and that is the line worth remembering: check_untyped_defs alone reports nothing when the untyped bodies contain no "annotated variable assigned the wrong type" style errors. What makes it bite is disallow_untyped_defs, which forces annotations first. Many teams enable check_untyped_defs as step one, see no change, and conclude the flag is useless.

--strict equals 13 flags, listed in the docs: --disallow-any-generics, --disallow-subclassing-any, --disallow-untyped-calls, --disallow-untyped-defs, --disallow-incomplete-defs, --check-untyped-defs, --disallow-untyped-decorators, --warn-redundant-casts, --warn-unused-ignores, --warn-return-any, --no-implicit-reexport, --strict-equality, --extra-checks.

It is not the highest priority either. The docs state that a directly specified flag overrides the strict equivalent regardless of order. I measured --strict --allow-untyped-defs and --allow-untyped-defs --strict: both report 8 errors, identical. "Put strict last so it wins" is wrong.

One more default is easy to miss: the target Python version defaults to the interpreter running mypy. Running on 3.13.14, type Alias = int (3.12 syntax) passes. Adding --python-version 3.10 exposes it:

```
V_ver.py:1: error: "type" statements: requires Python 3.12 or newer (current target: Python 3.10)  [syntax]
```

If your project targets 3.9 or 3.10 while CI runs mypy on 3.13, a whole class of "this syntax does not exist on your target" problems is waved through. Set python_version explicitly.

## Troubleshooting: four real errors

First, No module named mypy:

```
C:\Users\xuany\.workbuddy\binaries\python\versions\3.13.12\python.exe: No module named mypy
```

Cause: invoking -m mypy while mypy lives in another environment, which is what happened when I installed it into an isolated directory. Check python -m mypy --version first, then confirm the interpreter path matches CI. The script found by which mypy may be bound to a completely different interpreter.

Second, "skip": error: Cannot read file: Invalid argument:

```
"skip": error: Cannot read file: Invalid argument
Found 1 error in 1 file (errors prevented further checking)
```

Exit code 2. The files value in mypy.ini was quoted. Drop the quotes. Note the quotes appear verbatim in the message, which is the clue: a path starting with a quote means the config value really contains quote characters.

Third, mypy: error: Invalid error code(s): no-such-code:

```
mypy: error: Invalid error code(s): no-such-code
Found 1 error in 1 file (errors prevented further checking)
```

Exit code 2, from passing a nonexistent code to --disable-error-code. That validation is good news, since a misspelled error code is caught. A misspelled section name in the same file gets no such treatment.

Fourth, There are no .py[i] files in directory '.':

```
There are no .py[i] files in directory '.'
```

Exit code 2. exclude removed every file and mypy found nothing to check. CI often reads this as a failure, while it actually means "nothing was checked". The dangerous version is the opposite: half the files excluded, a few left, exit 0, checked 3 source files, and no way to see the missing half.

## A checklist you can run today

- Confirm which config was read: first line of mypy -v, or pass --config-file explicitly.
- Confirm scope: checked N source files counts only command-line files. Do not use it as coverage.
- Turn on warn_unused_configs so misspelled sections speak up.
- Turn on warn_unused_ignores to dig out three-year-old ignores.
- Change follow_imports only when you know the consequences; skip and silent are not synonyms.
- Opt out of ignore_missing_imports per module, never globally.
- Set python_version explicitly instead of inheriting the runtime interpreter.
- Never quote regexes or paths in an ini file.

This blog has met the same "defaults silently change behaviour" theme before: [typing.Protocol runtime checks that verify attributes but not signatures](https://yaohehe.github.io/2026-11-29-python-protocol-isinstance-passes-the-call-fails-en.html), [nine silent rewrites in dataclasses](https://yaohehe.github.io/2026-11-26-dataclasses-nine-silent-rewrites-i-measured-en.html), and [six default encodings inside one process](https://yaohehe.github.io/2026-11-25-python-default-encoding-six-defaults-in-one-proces-en.html). mypy moves the same problem one layer up: it never changes what your program does, only who can see the problem.

Everything here comes from local runs: mypy 2.4.1, CPython 3.13.14, Windows 11 10.0.26300, six isolated repositories and 20-plus cases. The official wording is from the mypy 2.4.1 [command line](https://mypy.readthedocs.io/en/stable/command_line.html) and [config file](https://mypy.readthedocs.io/en/stable/config_file.html) pages, plus mypy/main.py, mypy/config_parser.py and mypy/checkexpr.py in the installed package. Versions and defaults drift, so re-check with mypy --version and mypy --help before you rely on any of this.
