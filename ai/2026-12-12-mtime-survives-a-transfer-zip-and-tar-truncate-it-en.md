---
title: "mtime Survives a Transfer; ZIP and tar Truncate It"
lang: en
slug: 2026-12-12-mtime-survives-a-transfer-zip-and-tar-truncate-it-en
published: 2026-12-12
html_url: https://yaohehe.github.io/2026-12-12-mtime-survives-a-transfer-zip-and-tar-truncate-it-en.html
kind: technical
tags: [file timestamps, ZIP, Python]
has_affiliate_links: false
---

Last week I unpacked a Python service's release archive on a fresh machine. ls -l showed every file with a modification time of one minute ago. The incremental sync script read that as "the whole tree changed" and rebuilt everything, which took two hours. Not one byte of content had changed.

The sync script was not the problem. The field it reads is called mtime, and along the chain write, copy, pack, unpack, that field keeps a different amount of precision at every stop: 100 nanoseconds when written, still 100 nanoseconds after a copy, two seconds inside a ZIP, and nothing at all after Python unpacks it. One name, four different things.

I tested every transfer path this machine allows: shutil.copy2, shutil.copyfile, zipfile write and extract, unzip extract, tarfile in both ustar and pax, os.utime, and PowerShell editing creation time. Every number below was produced on this machine, on an NTFS volume under Windows 11 (10.0.26300) with CPython 3.13.14. Source references include line numbers, and errors are quoted verbatim.

*What is left of one mtime along the chain · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Four Time Fields, and the Third Is Not What You Think

On Windows, os.stat returns four times: st_atime (access), st_mtime (modification), st_ctime, and st_birthtime (creation). Anyone coming from Linux assumes st_ctime is the metadata change time, because on Unix that name literally means inode change time. On Windows it does not.

I created a file on this machine and printed the nanosecond values immediately:

```
st_atime    1797027121.0206908
st_mtime    1797027121.0206908
st_ctime    1797027121.0206908
birthtime   1797027121.0206908
```

All four are identical, because st_ctime on Windows returns creation time. The giveaway is not the number but the type: type(st).st_ctime.__doc__ still prints time of last change, while st_ctime_ns and st_birthtime_ns were exactly equal in every run (1797027122910690700).

The official documentation is blunt about this. The change note for 3.12 reads: The st_ctime attribute of a stat result is deprecated on Windows. The file creation time is properly available as st_birthtime, and in the future st_ctime may be changed to return zero or the metadata change time, if available.

The consequence matters more than the wording: **Windows has no "when did the metadata change" field**. I renamed the file and changed its mode with os.chmod, and st_ctime stayed at 1797027121.020 both times. If you want to know who touched permissions last week, stat cannot tell you.

The field is still writable, the standard library just exposes no API for it. After setting creation time to 2019-03-04 05:06:07 from PowerShell, Python reads birth 2019-03-04T05:06:07.000000, and ctime moves with it, which also proves the two fields are one value on Windows.

## Write, Read, Rename, Copy: Who Touches Which Field

I ran six operations on one file and called os.stat after each. The table below is measured, not quoted:

| Operation | atime | mtime | birthtime | st_ctime |
|---|---|---|---|---|
| create | now | now | now | now |
| read the content once | **now** | unchanged | unchanged | unchanged |
| append | **now** | **now** | unchanged | unchanged |
| rename with os.replace | unchanged | unchanged | unchanged | unchanged |
| shutil.copy2 | **now** | **source value kept** | now | now |
| shutil.copy / copyfile | now | **now** | now | now |

Two rows deserve their own paragraph.

First, atime really does move on this machine. fsutil behavior query disablelastaccess returns 2, whose localized description is "system managed, last access updates enabled". So one read bumps atime to the present. The widely repeated claim that Windows does not update atime by default does not hold here.

Second, the copy2 row shows atime set to the copy moment rather than the source's atime. That contradicts the documentation, I reproduced it twice, and it gets its own section.

## copy2 Keeps mtime and Loses atime

I pinned a source file's atime and mtime to 2020-01-01T08:00:00.250000, then copied it three ways:

```
src      atime=2020-01-01T08:00:00.250000  mtime=2020-01-01T08:00:00.250000
copy2    atime=2026-12-12T06:12:21.571980  mtime=2020-01-01T08:00:00.250000
copyfile atime=2026-12-12T06:12:22.673483  mtime=2026-12-12T06:12:22.673483
copy     atime=2026-12-12T06:12:23.775625  mtime=2026-12-12T06:12:23.775625
```

mtime travels exactly, down to the fractional second. atime does not; it lands on the copy moment.

copystat is not the culprit. Called directly, shutil.copystat(src, dst) sets both atime and mtime on the destination to the 2020 value, and they survive a later os.chmod. The difference appears only inside copy2, which writes content first and then applies copystat; the write handle's access bookkeeping on Windows lands after the explicit utime and resets atime to the present.

So the honest answer to "how many of the four times can be carried over" is: exactly one, and only if you pick the right function. The difference between shutil.copy2 and shutil.copy is not "whether it copies content" but this single field.

The shutil docs already warn about the ceiling, verbatim: Even the higher-level file copying functions (shutil.copy(), shutil.copy2()) cannot copy all file metadata. The list that follows names owner, ACLs, and alternate data streams on Windows. atime is not mentioned, yet atime is what actually goes missing.

## A ZIP Stores One Time, Rounded Down to Even Seconds

Each ZIP member has a single time slot, the six-tuple ZipInfo.date_time. On write it is packed into the DOS 16-bit date and 16-bit time fields. The two lines in Lib/zipfile/__init__.py are:

```
dosdate = (dt[0] - 1980) << 9 | dt[1] << 5 | dt[2]
dostime = dt[3] << 11 | dt[4] << 5 | (dt[5] // 2)
```

dt[5] // 2 is the seconds field halved and truncated. DOS time keeps only five bits for seconds and stores half the second count, so the resolution is two seconds and it always rounds **down**. Four measured cases:

| Source mtime | date_time in the archive | Lost |
|---|---|---|
| 06:40:01.999 | 06:40:00 | 1.999 s |
| 06:40:02.999 | 06:40:02 | 0.999 s |
| 06:40:03.000 | 06:40:02 | 1.000 s |
| 06:40:59.999 | 06:40:58 | 1.999 s |

Not rounding to nearest; chopping. Worst case drops 1.999 seconds every time.

That truncation creates real collisions. I made two files with mtimes 06:40:00.100 and 06:40:01.900, 1.8 seconds apart, and packed both:

```
a.txt (2026, 12, 12, 6, 40, 0)
b.txt (2026, 12, 12, 6, 40, 0)
```

Two distinct mtimes become one. Any logic that compares mtimes to decide "same version or not" loses resolution at the ZIP layer. This is structurally the same weakness I documented for HTTP ETags in [the caching article](https://yaohehe.github.io/2026-11-17-http-cache-control-and-etag-eight-silent-defaults-en.html): second-level fields plus unchanged size collide, except the ZIP slot is even narrower.

## Asymmetric Bounds: 1970 Raises ValueError, 2108 Raises struct.error

The 1980 floor is a hard limit and it fails politely:

```
ValueError: ZIP does not support timestamps before 1980
```

That comes from a single if date_time[0] < 1980: raise ValueError(...) in ZipInfo.__init__, around line 427. Note that only the lower bound is checked.

Nobody checks the ceiling. Setting mtime to 2108-06-01 and packing produces this:

```
error: 'H' format requires 0 <= number <= 65535
```

A struct.error, with no mention of time anywhere. The year is stored as (year - 1980) << 9 inside an unsigned 16-bit field; 2108 minus 1980 is 128, shifted left nine bits gives 65536, exactly one past 65535. The documentation sentence about files newer than 2107-12-31 applies only when strict_timestamps=False is passed; then the member is clamped, and I measured (2107, 12, 31, 23, 59, 59). With the default True, the two directions raise different exception types.

That hurts build systems in a specific way. Artifacts whose mtimes were flattened to epoch zero raise ValueError; artifacts stamped with a future date raise struct.error. Both send the first person who hits them searching in the wrong direction.

## Extraction Is Where It Collapses: zipfile Restores Nothing

Packing only degrades precision from 100 nanoseconds to two seconds. Extraction is worse: **zipfile never restores mtime at all**.

One archive, one member f_in.txt stored as (2026, 12, 12, 6, 40, 2), extracted twice into different directories:

```
zipfile  extracted mtime 2026-12-12T06:13:24.458880
unzip    extracted mtime 2026-12-12T06:40:02.000000
```

zipfile stamps the extraction moment. shutil.unpack_archive takes the same path and gives the same result. Why? Search Lib/zipfile/__init__.py for utime and you get zero hits; _extract_member() only creates directories and writes bytes, then returns. unzip reads the DOS field and calls the equivalent of utime, so it lands back on those two seconds.

Which means 100% of members extracted with zipfile.extractall() or shutil.unpack_archive() end up with mtime equal to the unpack time. Extract 300 files and all 300 mtimes fall within the same second or two, completely detached from the source order.

That is exactly what caused the rebuild in the opening paragraph. The comparison logic was not wrong; its input had been rewritten by the extractor.

## tar's pax and ustar: Whole Seconds, Milliseconds, and a Field Full of Zeros

tar looks tidier, but the same tarfile code yields different precision per format. Source mtime set to 06:40:01.999:

| Format | TarInfo.mtime | Extracted mtime | Raw bytes at header offset 136 |
|---|---|---|---|
| ustar | 1797028802 (int) | 06:40:01.000000 | b'15307075702\x00' |
| pax | 1797028802.999 (float) | 06:40:01.999000 | b'00000000000\x00' |
| gnu | 1797028802 (int) | 06:40:01.000000 | same as ustar |

ustar and gnu use an octal integer field, so seconds are all you get. pax writes a float into an extended header and keeps the milliseconds. Since 3.8 the DEFAULT_FORMAT is PAX_FORMAT, so the default path is also the most precise one.

The last column hides a trap: in a pax archive that header position contains 00000000000. If you parse tar headers yourself by offset 136, a pax archive gives you zero, meaning 1970-01-01, while the real value sits in the pax extended record that follows. Extractors read it; hand-rolled parsers do not.

## Set TZ and ZIP Times Silently Shift Eight Hours

A ZIP stores wall-clock time, not a timestamp; there is no timezone field, only year, month, day, hour, minute, second. zipfile fills those fields from time.localtime(), so the result depends on the process TZ. The same mtime (1797028800, local 06:40) written under four environments:

| TZ | datetime.now() | date_time written |
|---|---|---|
| unset | 06:12 | (2026, 12, 12, **6**, 40, 0) |
| UTC | 22:12 (previous day) | (2026, 12, 11, **22**, 40, 0) |
| CST-8 | 06:12 | (2026, 12, 12, **6**, 40, 0) |
| Asia/Shanghai | 22:12 (previous day) | (2026, 12, 11, **22**, 40, 0) |

The last row is the most valuable finding here. Asia/Shanghai is an IANA name; the Windows C runtime does not accept that syntax (it wants a POSIX form such as CST-8), and an unparseable TZ is **silently treated as UTC**, with no error and no warning. ENV TZ=Asia/Shanghai is extremely common in Dockerfiles and CI, and on a Windows host running Python packaging it produces timestamps exactly eight hours off.

The shift also goes backwards in time: a file stamped 06:40 locally is recorded as 22:40 the previous day. If mtime then drives a freshness check after extraction, a batch of files appears eight hours old. Nothing throws; the incremental logic just makes the wrong call.

## The Precision Ladder: 100 Nanoseconds, 1 Second, 2 Seconds, Nothing

Collecting every measurement gives the amount of mtime that survives at each stop:

| Layer | Precision | Evidence from this machine |
|---|---|---|
| NTFS timestamp | 100 ns | wrote ...123456789, read back ...123456700, lost 89 ns |
| Python st_mtime_ns | lossless | integer returned unchanged |
| Python st_mtime (float) | ~100 ns error | int(st.st_mtime * 1e9) differs from st_mtime_ns by 68 ns |
| tar pax | millisecond level | 1797028802.999 round-trips |
| tar ustar / gnu | 1 s (truncated) | ...01.999 becomes ...01.000 |
| ZIP | 2 s (rounded down to even) | ...01.999 becomes ...00 |
| zipfile extraction | none | mtime set to unpack time |

Two details are easy to miss. NTFS's 100 nanoseconds is a hard granularity: writing ...000000001 reads back ...000000000. And the float field itself is not precise enough, because epoch seconds in 2026 sit near 1.79 billion, where a double's spacing is about 2.4e-7 seconds; one sample differed by 68 nanoseconds. Compare with st_mtime_ns, not st_mtime.

One display-layer fact as well: ls -l shows only mtime, and only down to the minute (Jan 1 2020 on this machine). ls -l --time-style=full-iso prints nanoseconds (2020-01-01 08:00:00.000000000 +0800). Of four fields, the default command line shows exactly one.

## Who Treats mtime as a Version Number

The trouble is not the field itself but how many things depend on it as a version. At least three on this machine:

- **Bytecode caches.** CPython stores int(st['mtime']) plus the source size in the pyc header. Edit a file within the same second without changing its length and the cache cannot tell. I reproduced that end to end in [eight traps in Python module imports](https://yaohehe.github.io/2026-11-13-python-imports-8-ways-you-get-the-wrong-file-en.html).
- **Static-site ETags.** This site's own ETag is hex(mtime)-hex(size), second-granular. That is documented in [the HTTP caching piece](https://yaohehe.github.io/2026-11-17-http-cache-control-and-etag-eight-silent-defaults-en.html).
- **Incremental deploys and sync.** rsync -t, make, and every hand-written "compare mtime, decide whether to upload" script.

All three inherit their strength from how well mtime survived the transfer. Files copied with copy2 satisfy all three checks. Files unpacked through zipfile break all three at once, because every mtime was rewritten to the unpack moment, milliseconds apart from each other.

One more historical layer: FAT and exFAT also have two-second resolution, since the DOS time field is the ancestor of the ZIP field. Files copied from a USB stick already lost that precision before they reached you. I did not test this (no writable FAT volume on this machine), so I treat it as inference from the shared field layout rather than a measured result. The timezone side of the same problem is covered separately in [six silent DST errors](https://yaohehe.github.io/2026-11-06-python-zoneinfo-tested-6-silent-dst-errors-en.html), which is about comparisons and conversions of the same numbers.

## A Five-Minute Checklist

If mtime carries any decision weight in your system, these five steps close every gap above.

- To carry time with a copy, use shutil.copy2, never copyfile or copy; those do not keep mtime at all.
- Do not extract ZIPs with zipfile.extractall(). Use unzip, or call os.utime yourself afterwards, converting from ZipInfo.date_time.
- Compare with st_mtime_ns, not the float st_mtime, and never truncate to seconds.
- Set TZ on packers to a POSIX form such as UTC or CST-8, never an IANA name. Prefer one shared UTC over hosts writing different wall clocks.
- Before packing, look for mtimes in 1970 or decades ahead: the first raises ValueError, the second raises struct.error, and neither message contains the word "time".

## Troubleshooting: Three Real Errors

**Error one**: ValueError: ZIP does not support timestamps before 1980

Symptom: a batch pack of build artifacts fails on the first matching file. A file's mtime was flattened to zero (1970-01-01), which Docker layers, touch -d @0, and some extraction tools all do. Fix: pass zipfile.ZipFile(..., strict_timestamps=False), which clamps that member to 1980-01-01, or normalize mtimes with os.utime before packing.

**Error two**: error: 'H' format requires 0 <= number <= 65535

Symptom: mtime was set to a year like 2108, and the error talks about formats and structs, not time. The year field is seven bits wide with 1980 as its base; 2108 minus 1980 is 128, and shifting left nine bits overflows. Fix: the same strict_timestamps=False (clamped to 2107-12-31 23:59:59), or correct the source timestamp.

**Error three** (3.13 onward):

```
DeprecationWarning: Python 3.14 will, by default, filter extracted tar archives
and reject files or modify their metadata. Use the filter argument to control this behavior.
```

Symptom: tarfile.extractall() without filter warns. Fix: pass filter="data" explicitly. Note that the data filter governs paths and ownership, **not mtime**: I measured it, and mtime is still restored to the format's precision after filtering. The warning is unrelated to time, but it is loud enough to bury the real tar time issue.

## Scope

Everything above was measured on Windows 11 (10.0.26300) with NTFS and CPython 3.13.14. None of the following was tested, so none of it is a conclusion: st_ctime on Linux and macOS is a genuine change time, and st_birthtime does not exist on Linux at all; the two-second FAT/exFAT claim is inferred from the shared DOS field; SMB shares, read-only mounts, and container overlayfs were not touched; and the ZIP64 and 0x5455 extended timestamp fields (some tools write a second Unix time to escape the two-second limit) did not appear in any archive I produced, nor does zipfile read them.

This article contains no affiliate links. Every number comes from a measurement on this machine or from official documentation.

One sentence to close: of a file's four times, only mtime is treated as a version, and the amount of it that survives depends entirely on how the file travelled. No check can be stronger than the number it reads.
