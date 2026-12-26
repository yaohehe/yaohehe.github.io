---
title: "Python 3.13 shutil.copytree: Eight Silent Gaps"
lang: en
slug: 2026-12-25-python-313-shutilcopytree-eight-silent-gaps-en
published: 2026-12-25
html_url: https://yaohehe.github.io/2026-12-25-python-313-shutilcopytree-eight-silent-gaps-en.html
kind: technical
tags: [Python, shutil, Windows]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-25-python-313-shutil.html
---

**TL;DR**: shutil.copytree is neither a sync command nor a backup command. I tested CPython 3.13.14 on Windows 11 build 26300 and found eight ways it fails silently: dirs_exist_ok=True only merges and overwrites, never deleting extra files in the destination; swapping copy_function to copy or copyfile drops nanosecond timestamps and NTFS alternate data streams; Windows directory junctions are still recursed even with symlinks=True; the official docs warning that Windows does not copy alternate data streams contradicts what copy2 actually did on this machine; shutil.Error is raised after partial files have already landed; rmtree silently swallows FileNotFoundError; ignore_errors=True overrides onexc; and hidden files, empty directories, and intermediate directories are copied by default. This article contains no affiliate links and no commission recommendations.

*Technologies referenced · icons from Simple Icons (CC0)*

## Test environment and evidence rules

Every number below comes from three reproducible probes on CPython 3.13.14, Windows 11 build 26300, NTFS, with the standard library shutil.py at 57,130 bytes. To keep a host sitecustomize wrapper around shutil.rmtree from distorting the results, every probe ran under python.exe -S against the native module. Documentation quotes come from the Python 3.13 shutil reference; source line numbers refer to the local Lib/shutil.py.

One environment boundary needs stating up front. This machine lacks the privilege to create symbolic links: Path.symlink_to raised OSError: [WinError 1314] A required privilege is not held by the client. So symbolic-link cases are not measured here — wherever symlinks appear, I cite the official documentation and source rather than claiming a test result. Directory junctions, by contrast, are created with mklink /J at exit code 0 without administrator rights, which is the basis of section four.

*流程示意 · diagram drawn from this article*

## Gap one: dirs_exist_ok is a merge, not a sync

The documentation is deliberately narrow: "If dirs_exist_ok is true, the copying operation will continue if it encounters existing directories, and files within the dst tree will be overwritten by corresponding files from the src tree." It promises overwriting of matching files and nothing about removing files that exist only in the destination.

In my test, the source held top.txt and sub/deep.txt, while the destination already held an extra.txt and an older top.txt. The default call raised FileExistsError: [WinError 183] Cannot create a file when that file already exists. and touched nothing. With dirs_exist_ok=True, top.txt took the source content, sub/deep.txt was copied, and extra.txt stayed untouched. The final destination had four entries, not the source's three.

Treating copytree(src, dst, dirs_exist_ok=True) as "sync this folder" is one of the quietest errors in backup scripts: files deleted on the source accumulate on the destination with 0% chance of a warning. A real mirror requires enumerating destination differences and deleting them yourself, or switching to a tool that explicitly declares sync semantics.

## Gap two: copy_function decides timestamps and metadata

The signature is copytree(src, dst, symlinks=False, ignore=None, copy_function=copy2, ignore_dangling_symlinks=False, dirs_exist_ok=False). The default copy2 attempts to preserve metadata; in my test, st_mtime_ns and mode 0o444 matched between source and copy, and the empty directory's 0o777 mode matched too.

Switch copy_function to shutil.copyfile and st_mtime_ns immediately diverges — the measured difference was -98,151,039.2 seconds (the copy took the current time while the source timestamp stayed in November 2023). shutil.copy preserves mode 0o444 but still loses the timestamp. I wrote both epoch time 1700000000 and a :meta alternate data stream onto a.txt and ran three comparisons: default copy2 kept nanosecond mtime, mode, and the stream; copy_function=shutil.copy kept the mode but lost mtime and the stream; copy_function=shutil.copyfile lost all three.

A performance detail hides at Lib/shutil.py line 493: use_srcentry = copy_function is copy2 or copy_function is copy. Only when you pass those two built-ins directly does _copytree hand the os.scandir DirEntry to the copy function, avoiding an extra stat. With my custom wrapper function, the callback received str arguments every time. A custom copy_function therefore changes semantics and also gives up the DirEntry fast path.

## Gap three: the official ADS warning contradicts my test

The Python 3.13 docs carry a prominent top-level warning: "On Windows, file owners, ACLs and alternate data streams are not copied." Read literally, NTFS alternate data streams (ADS) should disappear under shutil copying.

My measured results say otherwise. After writing ADS-TREE through open(str(f) + ":meta", "w"), a default shutil.copytree returned a copy that read back ADS-TREE, with equal st_mtime_ns and mode. Single-file shutil.copy2 likewise read back STREAM-VALUE; PowerShell Get-Item -Stream * independently confirmed a 12-byte meta stream on the copy, matching the source. shutil.copyfile, by contrast, raised FileNotFoundError when reading that stream from the copy.

The source explains why. At Lib/shutil.py lines 446-454, Windows copy2 prefers _winapi.CopyFile2 with COPY_FILE_ALLOW_DECRYPTED_DESTINATION (plus COPY_FILE_COPY_SYMLINK when follow_symlinks=False) and returns directly, never reaching the copystat() branch. Win32 CopyFile2 copies named streams, so the docs' blanket warning does not match 3.13.14 behavior on this machine.

Worth recording separately: an earlier Windows path article on this site (2026-11-14) noted that shutil.copy2 left the stream absent from the copy, the opposite of what I reproduced here with the same Python major version and machine. I treat neither result as a universal law — both keep their environment and stream-writing method explicit. The actionable conclusion is that **ADS copying depends on the underlying API branch and is not a stable guarantee across versions or Python implementations**; do not let shutil's defaults decide whether sensitive stream content travels with a file.

## Gap four: junctions bypass symlinks=True

A directory junction created by mklink /J looks like an ordinary directory to os.path.islink() but carries the IO_REPARSE_TAG_MOUNT_POINT reparse tag. Lib/shutil.py lines 502-508 handle this explicitly: on Windows, when st_reparse_tag == stat.IO_REPARSE_TAG_MOUNT_POINT, is_symlink is reset to False so the code recurses into the junction.

I tested a source containing my_junction pointing at junction_target. copytree with symlinks=False and with symlinks=True produced identical listings: the my_junction directory, inside.txt, and target.txt inside my_junction. In other words, symlinks=True does not preserve a Windows directory junction as a link; it copies the target's entire contents into the destination.

rmtree is asymmetric. Lines 598-602 define _rmtree_islink to treat that same IO_REPARSE_TAG_MOUNT_POINT as a link, so deletion does not follow the junction into the external target. Copying descends; deleting refuses to descend. On this machine rmtree.avoids_symlink_attacks is False and os.supports_follow_symlinks contains only ['chmod', 'stat'], so never rely on parameter flags alone as a security boundary around reparse points.

## Gap five: shutil.Error arrives after partial files land

copytree collects OSError instances as it walks and raises shutil.Error at the end. Its measured MRO is Error → OSError → Exception → BaseException → object, so except OSError catches it.

Holding locked.txt open with open(..., "rb") during copytree raised shutil.Error with a single item in args[0], yet first.txt and z_last.txt were already copied into the destination. The exception is not an atomic rollback; retrying without cleanup mixes old files with newly copied ones.

The ignore callback is a different case. Because ValueError is not an OSError, it is not collected: a callback raising ValueError: ignore blew up propagated immediately and the destination directory was never created. Two further edge cases are easy to misread: with dirs_exist_ok=True, if the destination has a file named item and the source has a directory named item, shutil.Error is raised and the destination item remains a file; and if the copytree source is a single file, it raises NotADirectoryError: [WinError 267] The directory name is invalid.

## Gap six: rmtree silently swallows FileNotFoundError

_rmtree_unsafe skips FileNotFoundError at Lib/shutil.py lines 610, 618, 626, and 632, and the fd-based version continues at line 691. When I made the target path vanish mid-deletion, shutil.rmtree returned without raising anything.

That is convenient for idempotent cleanup scripts, but it also means a wrong path or a directory moved away by another process produces the same quiet success. A successful return carries no information about whether anything was actually removed. If you need to distinguish "did not exist" from "deleted N files", check existence and keep your own accounting before calling rmtree.

## Gap seven: ignore_errors overrides onexc, and onerror is deprecated

The documented signature is rmtree(path, ignore_errors=False, onerror=None, *, onexc=None, dir_fd=None), with "Changed in version 3.12: Added the onexc parameter, deprecated onerror." The third argument differs: I measured onexc receiving an exception instance (PermissionError, with isinstance(exc, BaseException) True), while onerror received a sys.exc_info() tuple.

Precedence is another trap. Passing ignore_errors=True together with a custom onexc meant the callback was never called at all and the deletion failure was ignored. And copytree has no onerror parameter: passing one raises TypeError: copytree() got an unexpected keyword argument 'onerror'. The two functions' error-handling parameters are not interchangeable.

## Gap eight: hidden files, empty directories, and move semantics

With ignore=None, copytree takes everything: my test confirmed that a zero-byte .hidden file and an empty directory both appeared in the copy, and copytree created missing intermediate directories automatically (for example copying straight into x/y/z). If your source contains .env, caches, or editor scratch files, the default brings them along.

shutil.move branches on the destination form. When the source is a file and the destination is an existing directory, it moves the file inside that directory and returns the new path; in my test move_src.txt landed at move_dir/move_src.txt with contents b'M' unchanged. This shares its root with copy2's "destination directory means place inside" rule, but move degrades to copy-plus-delete across devices, so a mid-way failure can leave two copies.

## Five real errors and how to handle them

These five errors were captured verbatim by the probes, not invented as examples:

- FileExistsError: [WinError 183] Cannot create a file when that file already exists. — copytree destination is an existing directory and dirs_exist_ok=False. Fix: pass dirs_exist_ok=True explicitly only when merging is intended; for a mirror, delete destination extras yourself first.
- PermissionError: [WinError 5] Access is denied. — rmtree hit a read-only file a.txt (0o444). Fix: supply an onexc callback that calls os.chmod(path, 0o666) and retries fn(path); this removed the tree completely in my test.
- PermissionError: [WinError 32] The process cannot access the file because it is being used by another process. — rmtree hit locked.txt while a handle was still open, or copy2 hit Windows locking semantics on a self-copy. Fix: close or release the handle and retry; do not hide it with ignore_errors=True.
- NotADirectoryError: [WinError 267] The directory name is invalid. — a single file was passed to copytree. Fix: check Path.is_dir() at entry and route files to copy2 and directories to copytree.
- SameFileError — calling copyfile, copy, or copy2 with identical source and destination. Fix: check os.path.samefile(src, dst) first. Note also that copyfile to an existing directory raises PermissionError: [Errno 13] Permission denied, so always construct the full destination filename.

## Defensive copy and cleanup code

Here are the above rules condensed into two functions: decide merge versus mirror before copying, and handle read-only and locked files explicitly before deleting.

```
import os, shutil
from pathlib import Path

def mirror_tree(src, dst):
    src, dst = Path(src), Path(dst)
    if not src.is_dir():
        raise NotADirectoryError(src)
    # Clear destination first: unlock read-only files, let lock errors propagate
    def unlock(fn, path, exc):
        os.chmod(path, 0o666)
        fn(path)
    if dst.exists():
        shutil.rmtree(dst, onexc=unlock)
    shutil.copytree(src, dst, copy_function=shutil.copy2)
    return dst

def merge_tree(src, dst):
    # Explicitly a merge: source overwrites matches, destination extras remain
    return shutil.copytree(src, dst, dirs_exist_ok=True)
```

mirror_tree deliberately omits ignore_errors=True, because that would swallow WinError 32 and other lock errors that need human attention. Use dirs_exist_ok=True only when leftover destination files are acceptable. Where ADS matters, do not treat copy2's stream behavior as a guarantee; use explicit stream I/O or a dedicated backup tool.

## FAQ

**Q: Does dirs_exist_ok=True delete destination files that are absent from the source?**

A: No. The docs promise only overwriting matching files. My test left the extra extra.txt in place after the call. It is a merge, not a sync.

**Q: Why did my incremental backup break after switching to copy_function=shutil.copy?**

A: Because copy preserves the mode but not st_mtime_ns. In my test the copy's timestamp became the copy time, about 98,151,039 seconds away from the source. Any mtime-based incremental logic must keep the default copy2 or switch to content hashes.

**Q: The docs say Windows does not copy alternate data streams, so why did copy2 copy them for me?**

A: On Windows in Python 3.13, copy2 calls _winapi.CopyFile2 (Lib/shutil.py L446-454), which copies named streams. copyfile and copy_function=shutil.copy do not read them. The documentation warning is a blanket statement; actual behavior varies by version and API branch, so rely on neither side.

**Q: Can symlinks=True stop copytree from recursing into Windows directory junctions?**

A: No. symlinks=False and symlinks=True produced identical listings for a mklink /J junction in my test, and lines 502-508 explicitly reclassify IO_REPARSE_TAG_MOUNT_POINT as a normal directory. If your source tree may contain junctions, filter with os.lstat and st_reparse_tag before copying.

## Conclusion

shutil's defaults are built for convenience, not auditability. dirs_exist_ok governs merging rather than syncing, copy_function determines the fate of timestamps and alternate data streams, symlinks=True loses to Windows junctions, the official ADS warning diverges from 3.13.14 measurements, and shutil.Error plus rmtree each have their own silent zones. Making these eight checks explicit at your script entry point is far cheaper than debugging why a backup kept accumulating stale files.

Reference: Python 3.13 official shutil documentation https://docs.python.org/3.13/library/shutil.html . For adjacent semantic layers on this site, see [Python 3.13 tempfile: Six Defaults That Leak Files on Windows](https://yaohehe.github.io/2026-12-24-python-313-tempfile-six-defaults-that-leak-files-en.html), [Windows Paths: Eight Silent Divergences from Strings](https://yaohehe.github.io/2026-11-14-windows-paths-8-silent-divergences-from-strings-en.html), [Python File Locking: What ThreadingLock Never Did](https://yaohehe.github.io/2026-11-16-python-file-locking-what-threadinglock-never-did-en.html), and [mtime Survives a Transfer; Zip and Tar Truncate It](https://yaohehe.github.io/2026-12-12-mtime-survives-a-transfer-zip-and-tar-truncate-it-en.html).
