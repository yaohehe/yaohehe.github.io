---
title: "Python 3.13 tempfile: Six Defaults That Leak Files"
lang: en
slug: 2026-12-24-python-313-tempfile-six-defaults-that-leak-files-en
published: 2026-12-24
html_url: https://yaohehe.github.io/2026-12-24-python-313-tempfile-six-defaults-that-leak-files-en.html
kind: technical
tags: [Python, tempfile, Windows]
has_affiliate_links: false
---

The hardest file bugs to debug are not the ones that crash. They are the ones where a with block finishes, the file is still on disk, or a line as simple as open(fp.name) is refused. I tested CPython 3.13.14 on Windows 11 (build 26300) and compared the module source, the official documentation, and Microsoft's delete semantics. Almost every surprise turned out to be one of six defaults that never appear at the call site.

Every number below comes from my local probe scripts and three primary sources: the Python 3.13 tempfile documentation, the installed Lib/tempfile.py (32,540 bytes), and Microsoft Learn's DeleteFileW reference. This article contains no affiliate links and recommends no paid tool; the checks are reproducible with the standard library alone.

*Six defaults from temp file name to cleanup · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Test environment and scope

I ran the probes on Windows 11 (10.0.26300), CPython 3.13.14, NTFS. For subprocess checks involving environment variables or default encoding, I passed a clean environment built with subprocess.run, removing PYTHONUTF8, PYTHONIOENCODING, PYTHONDONTWRITEBYTECODE, TMPDIR, TEMP and TMP so host presets could not create a false reading.

Three primary texts anchor the conclusions: the official library docs state the contract, the installed tempfile.py shows the implementation, and Microsoft Learn's DeleteFileW page explains why Windows refuses deletion while a handle is open. Where the docs and implementation diverge, I report the measured behavior and mark the boundary.

## Default one: the temp directory is chosen once

The candidate order lives in _candidate_tempdir_list(): TMPDIR, TEMP, TMP, then on Windows %USERPROFILE%\AppData\Local\Temp, %SYSTEMROOT%\Temp, c:\temp, c:\tmp, \temp and \tmp, and finally the current working directory. Each candidate gets at most TMP_MAX = 20 attempts, each creating a random name and writing 4 bytes (b'blat') to prove writability.

I created three real directories and ran three clean subprocesses: with all three variables set, TMPDIR wins; with TEMP and TMP, TEMP wins; with only TMP, TMP wins. Pointing TMPDIR at a nonexistent path while TEMP is valid falls through to TEMP. So the module picks the first directory it can actually write to, not simply the first string it reads.

The real trap is caching. The source comment on _get_default_tempdir() says This routine should be called exactly once. In one process I called gettempdir() and got C:\Users\xuany\AppData\Local\Temp, then changed os.environ['TMPDIR'] to an existing directory; both gettempdir() and mkstemp() still used the old directory. Only after setting tempfile.tempdir = None did the scan run again and pick up the new variable. The docs discourage mutating that global because it changes behavior for every library in the process, and recommend passing dir explicitly instead.

There is also a type side effect: setting tempfile.tempdir to bytes (for example b"C:\Windows\Temp") makes both mkstemp() and mkdtemp() return bytes, while gettempdir() has always returned str since 3.10. That is the "nasty side effect" called out in the docs, and in a shared process it can break string concatenation silently.

## Default two: on Windows, TemporaryFile is NamedTemporaryFile

The documentation states that on platforms which are neither POSIX nor Cygwin, TemporaryFile is an alias for NamedTemporaryFile. I tested tempfile.TemporaryFile is tempfile.NamedTemporaryFile and got True. The returned wrapper therefore has a .name attribute (str) and its underlying .file is a BufferedRandom, rather than the anonymous file POSIX creates with no directory entry or with the entry unlinked immediately.

On this machine os.O_TMPFILE is None. That means the Linux habit of assuming a temporary file has no visible name does not carry over: on Windows every TemporaryFile briefly owns a real directory entry, it just disappears too quickly to notice.

## Default three: delete=True claims delete access on Windows

NamedTemporaryFile defaults to delete=True and delete_on_close=True. With those defaults, I tested open(fp.name, 'rb') inside the with block and captured the first real error: PermissionError: [Errno 13] Permission denied: 'C:\Users\xuany\AppData\Local\Temp\tmpnqfw3afw'. Note the Errno 13 rather than the more commonly searched WinError 32.

Microsoft's DeleteFileW documentation explains why: DeleteFile marks a file for deletion on close; the file does not disappear until the last handle is closed, and subsequent CreateFile calls fail with ERROR_ACCESS_DENIED. With delete_on_close=True, Python opens the file requesting delete access, so a plain open() cannot get in. The official docs list three ways to reopen: set delete=False, open additionally with shared delete access (for example os.open with O_TEMPORARY), or keep delete=True but set delete_on_close=False.

I checked the second route: while the default NamedTemporaryFile was still open, os.open(fp.name, os.O_RDONLY | os.O_TEMPORARY) returned b'abc'. After the with block, os.path.exists(fp.name) was False, so automatic cleanup did happen.

## Default four: delete_on_close=False moves unlink to exit

Added in Python 3.12, delete_on_close=False is the officially recommended way to write, close, and reopen a file by name. I measured fp.close() leaving the file on disk, open(fp.name, 'rb') returning b'world', and the with block then unlinking it. That works cleanly with a single handle.

It also moves the deletion from "delete access held at creation" to "os.unlink at context exit", and the risk moves with it. If the with block opens a second handle with a plain open() that does not share delete access and leaves it open, the exit unlink hits a second real error: PermissionError: [WinError 32] 另一个程序正在使用此文件，进程无法访问。: '...tmp_yd_pwf3'. The file stays behind; nothing retries the cleanup. The docs state this condition explicitly and add that if the directory itself lacks delete permission, delete_on_close=False also raises PermissionError at exit, whereas delete_on_close=True requests delete access at creation and fails immediately instead.

In short, delete_on_close=False answers "I want to reopen it myself", not "let someone else hold it open at the same time". That distinction is why turning the flag on can appear to fix a Windows lock bug and still leave piles of files in batch jobs.

## Default five: mkstemp returns a fd and a 37-character name space

mkstemp() returns a (fd, absolute path) tuple, not a file object. I verified that even when dir is relative, the returned path is absolute (mkdtemp has done the same since 3.12). Taking only the path without calling os.close(fd) leaves an OS handle open, which on Windows blocks deleting the same path later.

Names come from _RandomNameSequence: 37 characters (lowercase letters, digits and underscore), 8 picks per name, or 37 to the 8th power = 3,512,479,453,921 combinations. With the default tmp prefix, a typical basename is 11 characters long. I called mkstemp 1000 times in a row and got 1000 distinct names (100% unique). The rng property also rebuilds the generator when the PID changes, avoiding repeated sequences after fork.

The deprecated mktemp() deserves a warning of its own: it returns only a name that did not exist at the moment of the call and never creates the file. It has been deprecated since 2.3, and the official docs warn about the TOCTOU race. In CPython 3.13.14, I found the RuntimeWarning in mktemp's source commented out (two lines starting with ##), and warnings.catch_warnings captured zero warnings on a real call. Using the wrong API produces no diagnostic at all. Use mkstemp() or NamedTemporaryFile(delete=False) instead.

## Default six: SpooledTemporaryFile max_size is not a buffer cap

With SpooledTemporaryFile(max_size=5), writing 5 bytes leaves _file as io.BytesIO and _rolled as False; writing the 6th byte switches _file to _TemporaryFileWrapper and _rolled to True. The condition is strictly greater than max_size, not greater than or equal.

The second trigger is less obvious: calling fileno() rolls over to an on-disk file immediately, even with only 3 bytes written and max_size=1024. In that test _rolled was True and .name was already a usable temporary filename. fileno() must return an OS file descriptor, which an in-memory object cannot provide. The related boundary error is ValueError: I/O operation on closed file. when fileno() is called after close.

## TemporaryDirectory: two switches and one rmtree retry

TemporaryDirectory removes the whole directory on exit through _rmtree(), which handles PermissionError by resetting permissions and retrying recursively, then giving up if the root still fails.

I tested three combinations. First, an unclosed hold.bin handle inside the directory caused WinError 32 on context exit, leaving both the directory and the file on disk. Second, adding ignore_cleanup_errors=True swallowed the error but still left hold.bin behind: silence is not cleanup, and the docs call this best-effort. Third, delete=False left the directory as expected, and calling cleanup() twice produced no error.

On Windows, cleanup failures come down to an open handle or insufficient directory permission. ignore_cleanup_errors only quiets the log; it cannot close a handle for you.

## Two more silent type defaults

Text mode follows the locale encoding. In a clean subprocess with PYTHONUTF8 and PYTHONIOENCODING removed, NamedTemporaryFile(mode='w') reported .encoding = cp936 and locale.getpreferredencoding(False) = cp936, while the host's UTF-8 mode produced utf-8. This matches what I measured for Python's default encoding: binary w+b is unaffected, text mode inherits the environment.

Type mixing has hard limits too: prefix='a' with suffix=b'.txt' raises TypeError: Can't mix bytes and non-bytes in path components., and mode='w' with buffering=0 plus encoding='utf-8' raises ValueError: can't have unbuffered text I/O. Both reduce to one rule: keep every name component in the same type family, and reserve unbuffered I/O for binary mode.

## Troubleshooting: five real errors and their fixes

All five messages below were captured verbatim from the probe scripts, ordered by the fix they require.

- PermissionError: [Errno 13] Permission denied: 'C:\Users\xuany\AppData\Local\Temp\tmpnqfw3afw' — trying to reopen the default NamedTemporaryFile by name while it is open. Fix: create it with delete_on_close=False, reopen only after fp.close(), and let the with block clean up; if another process must share it, use delete=False and call os.unlink yourself.
- PermissionError: [WinError 32] 另一个程序正在使用此文件，进程无法访问。: '...tmp_yd_pwf3' — with delete_on_close=False, an extra open() handle was not closed before context exit. Fix: wrap the reopen in with open(fp.name, 'rb') so it closes before the outer with, or open with shared delete access via os.O_TEMPORARY.
- PermissionError: [WinError 32] 另一个程序正在使用此文件，进程无法访问。: '...\hold.bin' — TemporaryDirectory cleanup found an open file inside. Fix: close every holder before leaving the context; do not hide it with ignore_cleanup_errors=True, which only leaves a stray directory.
- TypeError: Can't mix bytes and non-bytes in path components. — prefix and suffix mixed str with bytes. Fix: use one type on both sides, or omit both and let the module use its default template.
- ValueError: can't have unbuffered text I/O — buffering=0 combined with text mode. Fix: drop buffering=0 or switch to mode='wb' for unbuffered binary writes.

## Pick one line per scenario

| Scenario | Pattern | Default that matters |
|---|---|---|
| Write and read privately, no name needed | with tempfile.TemporaryFile() as f: | Alias of NamedTemporaryFile on Windows |
| Close, then reopen by name in the same task | with tempfile.NamedTemporaryFile(delete_on_close=False) as f: f.close(); open(f.name, 'rb') | Closing does not unlink; exit does |
| Hand a path to a subprocess or another process | with tempfile.NamedTemporaryFile(delete=False) as f: ... then os.unlink(f.name) | Caller owns cleanup |
| Raw OS descriptor needed | fd, path = tempfile.mkstemp() then os.close(fd) | Not closing fd holds a handle |
| Small payload in memory, spill to disk | with tempfile.SpooledTemporaryFile(max_size=1024) as f: | Size or fileno() triggers rollover |
| Many files in one group | with tempfile.TemporaryDirectory() as d: | rmtree on context exit |

## FAQ

**Q: Why does with NamedTemporaryFile() still leave me unable to read the file?**

A: With delete=True and delete_on_close=True, Windows opens the file with delete access and removes it when the with block ends. Use delete_on_close=False plus an explicit fp.close() before reopening, or delete=False when you must pass the path across processes.

**Q: Does delete_on_close=False let two processes open the same temp file?**

A: No. It only delays deletion by this wrapper object. Another process using plain open() does not share delete access, so the outer with block raises WinError 32 on exit and leaves the file behind. Shared delete access requires an explicit flag such as os.O_TEMPORARY.

**Q: TMPDIR is set, so why does tempfile still write to the C drive?**

A: gettempdir() caches its result in the global tempfile.tempdir, so changing the environment inside a running process has no effect. Verify the directory exists and is writable, then set tempfile.tempdir = None to rescan, or preferably pass dir explicitly on each call.

**Q: mktemp() only returns a name, so why is it unsafe?**

A: Between returning the name and creating the file, another process can claim the same path (TOCTOU). In CPython 3.13.14 the RuntimeWarning is commented out of the source, so the call emits no warning at all. Use mkstemp() or NamedTemporaryFile(delete=False).

## Scope and further reading

These measurements cover Windows 11 and CPython 3.13.14 only. POSIX O_TMPFILE anonymous files, SIGKILL leftovers, and Unix permission-bit behavior were not reproduced here and are not generalized. All test files and directories were cleaned up.

For adjacent layers, see [Windows paths and filename semantics](https://yaohehe.github.io/2026-11-14-windows-paths-8-silent-divergences-from-strings-en.html), [Python file locking across processes](https://yaohehe.github.io/2026-11-16-python-file-locking-what-threadinglock-never-did-en.html), [how file timestamps survive a transfer](https://yaohehe.github.io/2026-12-12-mtime-survives-a-transfer-zip-and-tar-truncate-it-en.html) and [where Python's default encoding comes from](https://yaohehe.github.io/2026-11-25-python-default-encoding-six-defaults-in-one-proces-en.html).
