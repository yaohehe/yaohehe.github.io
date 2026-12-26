---
title: "Windows Registry with winreg: Eight Silent Rewrites"
lang: en
slug: 2026-12-18-windows-registry-with-winreg-eight-silent-rewrites-en
published: 2026-12-18
html_url: https://yaohehe.github.io/2026-12-18-windows-registry-with-winreg-eight-silent-rewrites-en.html
kind: technical
tags: [Windows, Python, Registry]
has_affiliate_links: false
---

A lot of Windows settings end up in the registry, but Python's winreg module does not quite work the way it looks: you store a value, and what you read back is not always what you wrote. In [Windows path and filename semantics](https://yaohehe.github.io/2026-11-14-windows-paths-8-silent-divergences-from-strings-en.html) I measured how strings turn into paths; this article moves to registry values: type codes, empty values, NUL characters, name casing, and the 32/64-bit views. I tested seven scripts on CPython 3.13.14 under Windows 11 10.0.26300, all inside temporary keys under HKCU\Software\TechPassiveLab1218, then deleted the tree recursively and enumerated HKCU\Software to confirm nothing was left. No administrator rights were used, and no system key was modified.

**TL;DR**: the same SetValueEx call can come back as something else. REG_BINARY written with an empty byte string reads back as None; REG_SZ with an embedded NUL is silently cut at the NUL; REG_MULTI_SZ must be given a list and raises ValueError if given a string; writing None does not fail but stores each type's zero value. A key name of 256 characters could be created on this machine while 257 raised WinError 87, and the value-name limit is 16,383 characters. HKCU\Software is shared between both views, but HKLM\SOFTWARE\Microsoft has 265 subkeys in the 64-bit view versus 188 in the 32-bit view.

*From write to read: six checkpoints for a registry value · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Test setup and evidence boundaries

- System: Windows 11 10.0.26300. Interpreter: CPython 3.13.14, 64-bit (MSC v.1944, sys.maxsize reports 9223372036854775807).
- winreg is a built-in module (the official docs list PC/winreg.c as its source), so nothing needed installing. The account used here is a standard user: HKCU is writable, HKLM is read-only.
- Official references (fetched 2026-12-18): docs.python.org/3.13/library/winreg.html (the page labels itself Python 3.13.18 documentation), plus five Microsoft Learn pages: Registry value types, Registry element size limits, Registry Redirector, Registry Keys Affected by WOW64, and Accessing an Alternate Registry View. English quotations in this article are verbatim from those pages.
- Not tested: remote registry (ConnectRegistry), a 32-bit Python process, value data above 1 MB, or registry virtualization. Every claim here comes from this machine and this run only.
- This article contains no promotion or affiliate links. Error strings were copied verbatim; on a localized Windows the text part of a system message changes language, so match on the WinError code.

## Seven value types: what goes in and what comes back

Start with the full table. Each value was written into the same key and read back with QueryValueEx, which returns a (data, type) tuple:

| Written type | Python value passed | Read back as (data, type) | Note |
|---|---|---|---|
| REG_SZ | 'hello' | ('hello', 1) | clean round trip |
| REG_SZ | '你好 café 😀' | ('你好 café 😀', 1) | non-BMP characters survive |
| REG_SZ | 'a\x00b' | ('a', 1) | silently cut at NUL |
| REG_EXPAND_SZ | '%SystemRoot%\\Temp' | ('%SystemRoot%\\Temp', 2) | not expanded on read |
| REG_MULTI_SZ | ['a', 'b'] | (['a', 'b'], 7) | a list is required |
| REG_MULTI_SZ | ['a\x00b'] | (['a', 'b'], 7) | NUL inside an item splits it |
| REG_DWORD | 0xFFFFFFFF | (4294967295, 4) | returned unsigned |
| REG_QWORD | 9223372036854775813 | (9223372036854775813, 11) | 64-bit value intact |
| REG_BINARY | b'\x00\x01\xff' | (b'\x00\x01\xff', 3) | clean round trip |
| REG_BINARY | b'' | (None, 3) | empty bytes read back as None |
| REG_NONE | b'abc' | (b'abc', 0) | returned as bytes |
| Unknown type 0xABCD | b'xy' | (b'xy', 43981) | custom type stored and returned |

Look at the last three rows: an empty byte string b'' reads back as None, not b''. EnumValue shows the same entry as ('binE', None, 3). REG_NONE written with empty bytes also reads back as (None, 0). If you use data is None as your test for "never written", you will misclassify "written as empty" as "missing"; determine existence by whether QueryValueEx raises FileNotFoundError, not by looking at the data.

The Python docs describe SetValueEx's value parameter as "value is a string that specifies the new value", yet in this run it accepted four Python shapes: str, int, bytes and list. The type parameter controls the conversion, not the Python type of value.

## None is not an error: the zero value of every type

Passing None to SetValueEx succeeds for all seven types, with no exception and no warning, and stores each type's zero value:

| Type | Read back after writing None | Type code |
|---|---|---|
| REG_SZ | ('', 1) | 1 |
| REG_EXPAND_SZ | ('', 2) | 2 |
| REG_DWORD | (0, 4) | 4 |
| REG_QWORD | (0, 11) | 11 |
| REG_BINARY | (None, 3) | 3 |
| REG_MULTI_SZ | ([], 7) | 7 |
| REG_NONE | (None, 0) | 0 |

That makes unset configuration fields dangerous: a caller passes None expecting an error, and an empty string or 0 is stored instead, with the type code preserved. REG_EXPAND_SZ written with None reads back as ('', 2) and does not downgrade to REG_SZ; REG_MULTI_SZ written with None reads back as ([], 7). If "empty" and "not configured" are different business states, reject None in your own wrapper.

## Type codes decide the encoding, and mistakes fall into three error classes

When the type does not match, winreg does not guess, but the failure shapes fall into three classes worth checking first:

- **REG_SZ given an int, REG_DWORD given a str, or REG_MULTI_SZ given a str or a list containing an int**: all raise ValueError: Could not convert the data to the specified type. That message does not say which argument was wrong, so rely on the traceback.
- **REG_DWORD given -1 or 4294967296**: raises OverflowError: can't convert negative value to unsigned int and OverflowError: Python int too large to convert to C unsigned long respectively. REG_QWORD above 18446744073709551615 raises OverflowError: int too big to convert. As a side note, REG_DWORD accepts True and reads back (1, 4), because bool subclasses int.
- **REG_BINARY, REG_NONE or REG_DWORD_BIG_ENDIAN given a str or int**: raises TypeError: Objects of type 'str' can not be used as binary registry values or the same message with 'int'.

REG_DWORD_BIG_ENDIAN is type code 5 and an easy trap: despite the name it does not accept an int, only bytes. Writing b'\x00\x00\x00\x01' reads back as b'\x00\x00\x00\x01' (type 5), and you convert it yourself; passing the integer 1 raises TypeError. Only type codes 4 and 11 are converted to Python integers for you.

## Four string rewrites: NUL, surrogate pairs, trailing spaces, empty strings

Four string-level behaviors change content without raising anything:

- **NUL truncation**: writing REG_SZ 'a\x00b' reads back as ('a', 1). No exception, no warning; the second half simply disappears. If user data can contain NUL (from a C interface or a decoded binary protocol), replace or reject it first.
- **Surrogate pair merging**: writing 'x\ud800\udc00y' (4 Python code points) reads back as 'x𐀀y' (3 code points, U+10000). Conversely, a lone surrogate 'a\ud800b' survives unchanged as ('a\ud800b', 1). A string's length is not guaranteed to be the same after a trip through the registry.
- **Trailing spaces survive**: 'a  ' reads back as ('a  ', 1), untrimmed. Do not assume a value is clean when using it as a path or command-line argument.
- **Empty strings keep their type**: REG_SZ '' reads back as ('', 1), not REG_NONE; REG_EXPAND_SZ '' reads back as ('', 2).

Reading REG_EXPAND_SZ needs one more step: QueryValueEx returns the unexpanded text '%SystemRoot%\\Temp'. To expand it, call winreg.ExpandEnvironmentStrings('%SystemRoot%\\Temp'), which returned 'C:\\WINDOWS\\Temp' in this run. An unknown variable is left as-is: ExpandEnvironmentStrings('%NOPE_XYZ%\\a') returned '%NOPE_XYZ%\\a' without raising.

## Names and paths: case, backslashes, and two length limits

The name layer also rewrites what you wrote:

- Reads are case-insensitive. After writing the name 'MixedCase', QueryValueEx(k, 'mixedcase') reads it. Overwriting through the lowercase name with value 2 makes QueryValueEx(k, 'MIXEDCASE') return (2, 4), while EnumValue still reports the original spelling 'MixedCase'. The first spelling sticks.
- A value name may contain a backslash: a value named 'a\\b' writes and reads normally. Backslash is a separator only in key paths.
- Key paths are created level by level: with no p1 under the parent, CreateKeyEx(k, 'p1\\p2\\p3', ...) created all three in one call, no pre-creation needed. On an existing key, CreateKeyEx opens it; it does not clear it.
- Key name length: on this machine both 255 and 256 characters could be created; 257 characters raised OSError: [WinError 87] The parameter is incorrect. Microsoft Learn's Registry element size limits says "Key name: 255 characters", so the measured boundary is one character wider than the doc.
- Value name length: 16,383 characters wrote successfully and EnumValue showed a name of length 16,383; 16,384 characters raised OSError: [WinError 87] The parameter is incorrect., matching the documented 16,383.

Deletion has its own trap: DeleteKey on a non-empty key (one with subkeys) raises PermissionError: [WinError 5] Access is denied.; the docs state "This method can not delete keys with subkeys." Deleting an empty key succeeds, and deleting a missing key raises FileNotFoundError: [WinError 2] The system cannot find the file specified. DeleteKeyEx defaults to access = KEY_WOW64_64KEY, also cannot delete a key with subkeys, and recursive deletion is left to you.

## A handle mask stops value writes but not key creation

The Python docs are explicit about access masks: SetValueEx requires KEY_SET_VALUE, QueryValueEx requires KEY_QUERY_VALUE (which KEY_READ includes). Measured:

- A key handle opened with KEY_READ raises PermissionError: [WinError 5] Access is denied. on SetValueEx.
- A handle opened with KEY_QUERY_VALUE likewise fails on a value write.
- A handle opened with KEY_SET_VALUE writes successfully, but reading through the same handle raises PermissionError; a separate KEY_READ handle was needed to read the new value 'changed'.
- A standard user creating a temporary key under HKLM\SOFTWARE raises PermissionError: [WinError 5] Access is denied.; HKCU is writable.

The counterintuitive part is subkeys. With a handle opened only with KEY_QUERY_VALUE, CreateKeyEx(h, 'c1', 0, KEY_ALL_ACCESS) created subkey c1 on this machine, and the new handle could enumerate it. Deleting a subkey through a KEY_READ handle with DeleteKey also succeeded. The missing KEY_CREATE_SUB_KEY on the handle did not prevent creating a subkey: the mask blocks value writes, not key creation or deletion. Do not treat a KEY_READ handle as a sandbox for untrusted code; restrict the account or the key's DACL instead.

## The 32-bit and 64-bit views: which keys are shared and which are not

64-bit Python operates on the 64-bit view by default; adding KEY_WOW64_32KEY to the access mask selects the 32-bit view, and KEY_WOW64_64KEY selects the 64-bit view explicitly (both constants are ignored on 32-bit Windows, per the docs). Microsoft Learn summarizes it this way: redirected keys map to two physical locations across the views, while shared keys map one physical copy into both logical views.

I counted subkeys at four locations:

| Key path | Default 64-bit view | With KEY_WOW64_32KEY | Verdict |
|---|---|---|---|
| HKCU\Software | 83 | 83 | shared |
| HKCU\Software\Classes | 4799 | 4799 | shared |
| HKLM\SOFTWARE\Microsoft | 265 | 188 | redirected, 77 fewer (29.1%) |
| HKLM\SOFTWARE\Classes | 4799 | 4799 | shared |

Reading HKLM\SOFTWARE\Microsoft with the 32-bit flag returned 188 subkeys, and opening HKLM\SOFTWARE\WOW6432Node\Microsoft directly also returned 188, so WOW6432Node is the physical location behind the 32-bit view. Now go one level deeper: in the official table HKCU\SOFTWARE\Classes is Shared, but its subkey CLSID is Redirected. I created the temporary key HKCU\Software\Classes\CLSID\TechPassiveLab1218Clsid, wrote it in the 64-bit view; the 64-bit view read ('v', 1), while the 32-bit view opening the same path raised FileNotFoundError: [WinError 2] The system cannot find the file specified. A temporary key created directly under HKCU\Software\Classes read ('v', 1) from both views. A shared parent does not imply shared children; check the official row-by-row table for the exact path.

This is the same scoping idea as cookies, where one name keeps a separate copy per scope and the read picks the copy by request domain and path. I measured those six scope gates in [Cookie scope, six gates](https://yaohehe.github.io/2026-11-27-cookie-scope-six-gates-a-set-cookie-has-to-pass-en.html).

## QueryValue is a legacy call that only reads a REG_SZ default

In QueryValue(key, sub_key), the second argument is a subkey path, not a value name; it reads that subkey's unnamed (default) value. Measured across three defaults:

- When the default is REG_SZ, QueryValue(k, 'sub_sz') returned 'sub-default'; for its own default, both QueryValue(k, None) and QueryValue(k, '') returned 'plain'.
- When the default is REG_EXPAND_SZ, QueryValue raised OSError: [WinError 13] The data is invalid. even though this is a string type.
- When the default is REG_DWORD, it raised the same OSError: [WinError 13] The data is invalid.; a missing subkey raised FileNotFoundError.

The Python docs say "the underlying API call doesn't return the type, so always use QueryValueEx() if possible." The measurement is worse than expected: it cannot even read the string variant REG_EXPAND_SZ. Also, use an empty string for the default value: QueryValueEx(k, None) does not read it and raises FileNotFoundError: [WinError 2] The system cannot find the file specified. EnumValue lists the default value with an empty name ''.

## The fix: a thin read/write wrapper and four rules

The only way to keep all of the above out of business code is a thin wrapper that passes the type explicitly and checks the type code on read. This snippet ran on this machine:

```
import winreg

def reg_write(hkey, path, name, value, typ):
    with winreg.CreateKeyEx(hkey, path, 0, winreg.KEY_WRITE) as k:
        winreg.SetValueEx(k, name, 0, typ, value)

def reg_read(hkey, path, name, expect_type):
    with winreg.OpenKey(hkey, path, 0, winreg.KEY_READ) as k:
        data, typ = winreg.QueryValueEx(k, name)
    if typ != expect_type:
        raise TypeError("type %d != %d" % (typ, expect_type))
    return data
```

Four rules:

- Treat type as part of the write interface and pass it explicitly instead of inferring it from the Python value; on read, verify the type code and do not discard it from (data, type).
- Normalize None and empty values in your own layer: reject None or map it to an explicit default, never let winreg store a zero value for you.
- Check strings for NUL first: reject or truncate input containing \x00 before writing instead of discovering it on read.
- For data shared across 32/64-bit processes, write both views or place the data under a Shared key from the official list, and pass KEY_WOW64_32KEY or KEY_WOW64_64KEY explicitly when reading.

One more proxy configuration on this machine comes from the registry: urllib's getproxies reads ProxyEnable and ProxyServer under HKCU. I measured that chain in [one hostname, five judges](https://yaohehe.github.io/2026-12-05-one-hostname-five-judges-three-answers-en.html) and in [the six defaults of requests and httpx](https://yaohehe.github.io/2026-12-14-requests-and-httpx-ship-six-defaults-you-never-wro-en.html). The registry is not "only the keys you write"; system components read the same tree.

## Troubleshooting: six real errors and their fixes

**1. ValueError: Could not convert the data to the specified type.**

Symptom: SetValueEx writing REG_MULTI_SZ with the string 'a\x00b\x00'; or REG_SZ given the integer 123; or REG_DWORD given the string '1'. Cause: the type code and the Python value shape do not match, and winreg does not coerce across shapes. Fix: pass a list for REG_MULTI_SZ such as ['a', 'b'], an int for numeric types, and a str for string types.

**2. OverflowError: Python int too large to convert to C unsigned long**

Symptom: writing 4294967296 (2 to the 32nd power) to REG_DWORD. Writing -1 instead raises OverflowError: can't convert negative value to unsigned int; writing 2 to the 64th power to REG_QWORD raises OverflowError: int too big to convert. Cause: the type code fixes the width, and Python integers are not truncated, they overflow. Fix: range-check first and switch to REG_QWORD or REG_BINARY for large values.

**3. PermissionError: [WinError 5] Access is denied.**

Symptom: DeleteKey on a key containing subkeys; SetValueEx on a handle opened with KEY_READ; or CreateKeyEx under HKLM\SOFTWARE as a standard user. Cause: the key is non-empty, the handle lacks KEY_SET_VALUE, or the account lacks HKLM write access (this account is not an administrator). Fix: delete subkeys recursively, request the right mask (KEY_READ for reads, KEY_WRITE for writes), and leave machine-wide configuration to an installer or an elevated process.

**4. OSError: [WinError 87] The parameter is incorrect.**

Symptom: CreateKeyEx with a 257-character key name; or SetValueEx with a 16,384-character value name. Cause: the measured limits on this machine are 256 characters for a key name and 16,383 for a value name. Fix: shorten or hash the name. Treat 255 as the documented reference, but note that 256 still worked here.

**5. OSError: [WinError 13] The data is invalid.**

Symptom: QueryValue reading a key whose default is REG_EXPAND_SZ or REG_DWORD. Cause: the legacy call carries no type information and accepts only REG_SZ. Fix: use QueryValueEx and inspect the type, and expand environment-variable strings yourself with ExpandEnvironmentStrings.

**6. TypeError: Objects of type 'int' can not be used as binary registry values**

Symptom: REG_DWORD_BIG_ENDIAN given the integer 1; or REG_BINARY and REG_NONE given a string. Cause: type codes 5, 3 and 0 take the byte path, and winreg requires bytes. Fix: pack big-endian yourself (for example (1).to_bytes(4, 'big')) or pass bytes, and unpack on read.

## FAQ

**Q: Why does SetValueEx accept None without an error?**

Because winreg treats None as empty data and stores each type's zero value: REG_SZ and REG_EXPAND_SZ become an empty string, REG_DWORD and REG_QWORD become 0, REG_BINARY and REG_NONE become None, and REG_MULTI_SZ becomes an empty list. The type code is preserved. If you need to distinguish "not set" from "empty", reject None in the wrapper.

**Q: I wrote a string and got back only its first half. Is that an encoding problem?**

Check the input for NUL first. I tested REG_SZ 'a\x00b' and read back ('a', 1): the second half was truncated at write time, not lost while decoding. Trailing spaces are preserved. Non-BMP characters such as emoji and a lone surrogate survive a round trip, but a pair of surrogate code points merges into one non-BMP character on read, shrinking the length from 4 to 3.

**Q: Can a 32-bit program miss values written by a 64-bit program under HKCU\Software?**

No. HKCU\Software is Shared in the official table, and both views showed 83 subkeys on this machine, sharing one physical copy. But its child HKCU\Software\Classes\CLSID is Redirected: the temporary key I created in the 64-bit view raised FileNotFoundError when opened from the 32-bit view. HKLM\SOFTWARE is redirected as a whole, with 265 vs 188 subkeys under Microsoft. Check the official list for each level; do not infer from the parent.

**Q: Why does QueryValueEx(k, None) fail while QueryValueEx(k, '') reads the default?**

The default value's name in the registry is the empty string '', not None. QueryValueEx(k, '') returned ('默认值', 1) in my test, while QueryValueEx(k, None) raised FileNotFoundError [WinError 2]. EnumValue also shows an empty string in the name column for the default value, not None or '(Default)'.

**Q: DeleteKey cannot remove a key with subkeys. What is the standard approach?**

Delete subkeys recursively before the parent: open the key, loop EnumKey on index 0, call the helper recursively, CloseKey, then DeleteKey or DeleteKeyEx. That is how my cleanup helper was written this round, and an enumeration under HKCU\Software confirmed no leftovers. Note that DeleteKeyEx defaults its access argument to KEY_WOW64_64KEY; a copy in the 32-bit view must be deleted again with KEY_WOW64_32KEY.

Closing thought: a successful registry API call only means the value or key object was accepted, not that what you wrote is lying there unchanged. Type codes, empty values, NUL, name casing, and the 32/64-bit views rewrote my test data at every one of those five boundaries. Treating the type code as part of the contract and verifying both the type and the data on read is the cheapest safeguard.
