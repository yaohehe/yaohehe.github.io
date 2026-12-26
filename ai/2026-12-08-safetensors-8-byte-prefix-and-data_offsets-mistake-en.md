---
title: "safetensors: 8-byte prefix and data_offsets mistakes"
lang: en
slug: 2026-12-08-safetensors-8-byte-prefix-and-data_offsets-mistake-en
published: 2026-12-08
html_url: https://yaohehe.github.io/2026-12-08-safetensors-8-byte-prefix-and-data_offsets-mistake-en.html
kind: technical
tags: [safetensors, model weights, file format]
has_affiliate_links: false
---

A .safetensors file does not actually contain tensors. It contains two things: eight bytes that tell you how long the following JSON is, and that JSON, which tells you where each tensor starts and ends inside the remaining bytes. Everything after that is raw memory. Once you see it that way, every trap in this format becomes a question of what you think those numbers mean.

I built a 224-byte sample on Windows 11 with CPython 3.13.14 and safetensors 0.8.0, then took it apart byte by byte. I got all three offset conventions wrong once each, and hit something worse: saving a transposed array produces no error and reads back the wrong values.

*From bytes to tensors in five checks · diagram drawn from this article*

**TL;DR**: data_offsets is measured from the start of the data region, not from the start of the file. keys() returns names in sorted order and tells you nothing about physical layout; offset_keys() is what you want. The numpy backend silently corrupts non-C-contiguous arrays, and four upstream PRs are still open against 0.8.0.

*Technologies referenced · icons from Simple Icons (CC0)*

## The file really is just two parts

The Format section of the official README is short. Eight bytes hold an unsigned little-endian 64-bit integer N, the header size. The next N bytes are UTF-8 JSON that must begin with { and may be padded with whitespace. The rest of the file is the byte buffer. data_offsets points relative to the beginning of that byte buffer, with BEGIN as the start and END as one past the end, so the tensor size is END - BEGIN.

My sample holds two tensors: an int64 array of four elements and a float32 2×3 matrix. The file is 224 bytes, the first eight decode to 160, and 8 + 160 + 56 = 224. The 56 is the data: 32 plus 24.

Here is the raw header, with the four trailing spaces that pad it:

```
{"__metadata__":{"author":"x","format":"pt"},"b":{"dtype":"I64","shape":[4],"data_offsets":[0,32]},"a":{"dtype":"F32","shape":[2,3],"data_offsets":[32,56]}}
```

Three details are worth pulling out. First, __metadata__ sits at the front of the header, yet keys() returns ['a', 'b'] and does not include it. Second, the header length of 160 is a multiple of eight, padded with four spaces, which is a writer-side convention to land the data region on an 8-byte boundary. Third, I inserted a before b, but the physical order is b before a.

## Mistake 1: the 8-byte prefix is not part of the header

The easy error is reading N as the position where the header ends, counted from the start of the file. It is not. N describes only the header itself, and the eight bytes sit outside it.

I verified this with two hand-built files. In the first I set N to N + 8, folding the prefix into the length. Reading failed immediately:

```
SafetensorError: Error while deserializing header: invalid JSON in header: trailing characters at line 1 column 297
```

That column 297 is the tell. The parser pulled the first bytes of the data region into the JSON and then complained about extra characters. The length was not too small, it was too large.

The second file is more interesting. I compacted the header JSON to remove whitespace, which made it 293 bytes, not a multiple of eight, putting the data region at byte 301, also not a multiple of eight. That file **opens fine and reads tensors fine**. Eight-byte alignment is a courtesy performed by the writer; nothing on the read side enforces it. If you were counting on an alignment check to catch a damaged file, it will not.

## Mistake 2: data_offsets are relative to the data region

[0, 32] does not mean bytes 0 through 32 of the file. It means bytes 0 through 32 measured from the start of the data region, which is 8 + N, or 168 in this case.

So the correct slice is raw[168 + 0 : 168 + 32]. Slice at the absolute offset raw[0:32] and you get the first 32 bytes of the header, the string {"__metadata__":{"author":"x",". It looks like garbage and raises nothing, because frombuffer only checks that you supplied enough bytes.

I cut both tensors at 8 + N + BEGIN through 8 + N + END. The int64 one came back as alternating 1 and 0 bytes, the float32 one as 0.0 and 1.0, matching what went in. I also checked one structural invariant: the largest END across all tensors equals the file length minus the data region start, which means the byte buffer is fully indexed with no holes. The README calls this out explicitly, and the reason is to prevent polyglot files.

## Mistake 3: physical order is not keys order

I wrote a file where zeta is int64 and alpha is float32. The physical order in the header is ['zeta', 'alpha'], because the 8-byte type sorts ahead of the 4-byte one. But keys() after safe_open returns ['alpha', 'zeta'], alphabetical. To get physical order you need offset_keys(), which returns ['zeta', 'alpha'].

This bites in two places. If you are streaming in disk order for sequential IO, keys() throws the optimisation away. If you are computing per-tensor checksums or doing incremental downloads, a different order breaks comparison between two copies of the same model.

There is a counter-intuitive property worth knowing: header key order is **deterministic** and does not follow insertion order. I saved the same set of tensors in two completely different orders and the two files had identical sha256 hashes. That makes safetensors naturally suited to content addressing and cache keys, since the same weights always hash the same. It is the opposite of pickle, whose output is not stable, a different set of traps I covered in [the pickle round-trip piece](https://yaohehe.github.io/2026-12-02-python-pickle-round-trip-seven-silent-rewrites-en.html).

The README has an explicit disclaimer: "This library writes __metadata__ keys in sorted order; readers must not rely on key order." My measurement is a stronger version of the same statement: the writer does not honour your insertion order either.

## The spec demands C order, the code never checks

This is the most expensive finding in the piece.

The README's format notes include Order: 'C' or row-major. Tensor bytes in the buffer must be row-major. The numpy backend's save function does not verify that.

_flatten in safetensors/numpy.py is a handful of lines. It turns each array into a TensorSpec using data_ptr=tensor.ctypes.data and data_len=tensor.nbytes. The problem is that ctypes.data is the buffer's base address and nbytes is the logical byte count, and **both ignore strides entirely**. For a C-contiguous array that is correct. For a transposed, sliced or Fortran-ordered array it is wrong in every way.

I tested three shapes of input. None of them raised anything, none printed a warning.

First, a transpose. a is 2×3 [[0,1,2],[3,4,5]] and a.T is 3×2 [[0,3],[1,4],[2,5]]. Saved and loaded back, I got [[0,1],[2,3],[4,5]]. That is neither a.T nor a; it is the raw memory of a reinterpreted under the new [3,2] shape.

Second, a strided slice. b is 3×4 and b[:, ::2] is [[0,2],[4,6],[8,10]]. It reads back as [[0,1],[2,3],[4,5]].

Third, Fortran order. An array from np.asfortranarray also fails to round-trip.

Compare that with the documentation. The save_file docstring does say "Tensors need to be contiguous and dense." But that is a **requirement**, not a **check**. There is no is_contiguous call and no flags['C_CONTIGUOUS'] test anywhere in the function body. The doc states the rule, the code skips it, and the gap between them is silent corruption.

I am not the first to find this. The upstream repository currently has at least four open pull requests against the same defect: #826 (2026-08-12, proposing to reject non-C-contiguous input with a ValueError), #829 (preserve the layout), #870 (2026-10-05, copy to C order before saving) and #893 (2026-10-23, another implementation of the same fix). The #870 description states it plainly: "a Fortran-order array came back transposed and a strided slice came back with the wrong elements, with no error." All four are still open, and none landed in 0.8.0.

The same PR adds a useful detail: the torch binding already handles this through force_contiguous=True. So the bug is specific to the numpy backend, which explains why it survived so long without anyone shouting.

The workaround is to guarantee C order yourself before calling save_file:

```
python -c "import numpy as np; a=np.arange(6,dtype=np.float32).reshape(2,3); t=np.ascontiguousarray(a.T); print(t.flags['C_CONTIGUOUS'], t.shape)"
```

ascontiguousarray really does copy, so memory doubles for the duration. On a multi-gigabyte checkpoint that is not free. The cheaper fix is to never let the tensor become a non-contiguous view in the first place.

## One format, two sets of dtype names

In the header, dtypes are short codes: F32, I64, BF16. But if you drop to the low-level API and build a TensorSpec yourself, the dtype argument wants Python names: float32, int64, bfloat16. Passing the short code fails at construction:

```
SafetensorError: Unknown dtype "F32". Supported dtypes: bool, int8, uint8, int16, uint16, int32, uint32, int64, uint64, float16, float32, float64, bfloat16, float8_e4m3fn, float8_e4m3fnuz, float8_e5m2, float8_e5m2fnuz, float8_e8m0fnu, float4_e2m1fn_x2, complex64
```

That list has 20 entries, many more than the header codes. It includes bfloat16, five flavours of float8, and a packed float4_e2m1fn_x2. So what the format supports and what the numpy backend can read are two different questions.

The numpy backend's _TYPES dictionary maps exactly 13 codes: F64, F32, F16, I64, U64, I32, U32, I16, U16, I8, U8, BOOL, C64. There is no BF16. Reading a BF16 checkpoint gets you:

```
TypeError: data type 'bfloat16' not understood
```

That error comes from numpy, not safetensors. In 0.8.0, _getdtype is a plain return _TYPES[dtype_str], so a BF16 key should raise KeyError first, yet what you actually see is a TypeError, which means the Rust side already converted it into a dtype description numpy does not recognise. Either way the conclusion is the same: the numpy backend cannot read BF16, and most open model weights today are BF16.

To read BF16 you either install ml_dtypes and take over parsing, or switch to the PyTorch backend. I did not install ml_dtypes on this machine, so I only confirmed the failure path and did no positive read. That limitation is repeated at the end.

## The header is not free: 1000 small tensors cost 23.6%

One selling point of safetensors is controllable layout and partial reads, but header overhead becomes visible when you have many small tensors.

I generated 1000 tensors of 8×8 float32, so the data is 1000 × 256 = 256,000 bytes and the file is 335,144 bytes. The header is 79,136 bytes, or **23.6%**. That averages 79 bytes of JSON to describe each tensor.

Opening the file and listing 1000 keys took 2.26 ms; saving took 14 ms. That is irrelevant for real checkpoints, which have few large tensors, but if you plan to pack thousands of small components into one file, the header becomes the bottleneck.

There is one more behaviour worth flagging: the array returned by get_tensor reports writeable=True, and modifying it does **not** touch the file on disk. After I wrote to the array and re-read the disk, those 16 bytes were still zero. So the numpy backend hands you a writable copy, not a mapped page. The README table ticks Zero-copy for safetensors, which describes the Rust design; at the numpy layer the "edits do not persist" behaviour is documented nowhere. If you expect mutating the array to update the weights, you will spend a long evening accomplishing nothing.

## Troubleshooting: five real errors and their fixes

All five were reproduced on this machine. The error text is copied verbatim.

**Error 1: invalid JSON in header: trailing characters at line 1 column 297**

Symptom: parsing a file by hand, you read N, slice 8 + N bytes of header, and the JSON parse fails complaining about extra characters.

Cause: the 8-byte prefix was folded into the header length, so you sliced 8 bytes too many and pulled in the start of the data region.

Fix: the header slice is raw[8 : 8 + N], with N covering only the JSON. The check is 8 + N + max(END) == file size.

```
python -c "import struct,json; r=open('m.safetensors','rb').read(); n=int.from_bytes(r[:8],'little'); d=json.loads(r[8:8+n]); print(n, len(r), 8+n+max(v['data_offsets'][1] for k,v in d.items() if k!='__metadata__'))"
```

**Error 2: incomplete metadata, file not fully covered**

Symptom: the file opens but reading any tensor fails, or the open call itself raises this.

Cause: either the file was truncated (an unfinished download, a full disk) or the header declares an END beyond the actual file length. The README requires the byte buffer to be fully indexed with no holes, and that check is enforced.

Fix: compare lengths first. If the computed size differs from os.path.getsize, the file is incomplete; download it again rather than editing the header.

```
python -c "import os,struct; p='m.safetensors'; r=open(p,'rb').read(); n=int.from_bytes(r[:8],'little'); print('size',os.path.getsize(p),'need',8+n)"
```

**Error 3: TypeError: data type 'bfloat16' not understood**

Symptom: reading a BF16 checkpoint through the numpy framework and fetching a tensor raises this.

Cause: the numpy backend maps only 13 dtypes and does not include BF16; numpy itself has no native bfloat16.

Fix: switch framework backends, or install ml_dtypes and read the raw bytes as uint16 before converting. To find out quickly whether a file contains BF16, read the header directly:

```
python -c "import struct,json; r=open('m.safetensors','rb').read(); n=int.from_bytes(r[:8],'little'); d=json.loads(r[8:8+n]); print(sorted({v['dtype'] for k,v in d.items() if k!='__metadata__'}))"
```

**Error 4: SafetensorError: Unknown dtype "BF16". Supported dtypes: ...**

Symptom: building a TensorSpec by hand to write a file, you pass the short code from the header.

Cause: TensorSpec wants Python names (bfloat16) while the header stores short codes (BF16); the two naming schemes are not interchangeable.

Fix: map F32 to float32, I64 to int64, BF16 to bfloat16, F8_E4M3 to float8_e4m3fn. Run values through a table instead of copying them out of a header.

**Error 5: invalid shape, data type, or offset for tensor**

Symptom: the file will not open after you edited its header.

Cause: the product of shape times the dtype width must equal END - BEGIN. I declared four F32 values, which should be 16 bytes, and supplied [0, 8], which raised this immediately.

Fix: compute the byte count before touching offsets. Also watch for duplicate keys when writing JSON by hand: I tried two entries with the same name, the second silently replaced the first, the offsets became non-contiguous, and the error was invalid offset for tensor. The README states "Duplicate keys are disallowed. Not all parsers may respect this."

Here is a lookup table for the common mistake of opening the wrong file, all measured on the same machine:

```
pickle file    -> invalid header length
.npy file      -> header too large
empty file     -> header too small
random binary  -> header too large
plain JSON     -> header too large
```

That last row is worth remembering. A 73-byte plain JSON text file reports header too large, because its first eight bytes {"w": {" decode as a gigantic u64. So when you see header too large, do not assume the file is big; assume it is not a safetensors file at all.

## Reading a file by hand in twenty lines

You do not need the library. The standard library plus numpy unpacks a file completely. This snippet runs and matches the library output byte for byte:

```
python -c "
import struct, json, numpy as np
DT = {'F32':np.float32,'F64':np.float64,'I64':np.int64,'I32':np.int32,'I16':np.int16,'I8':np.int8,'U8':np.uint8,'F16':np.float16}
raw = open('m.safetensors','rb').read()
n = int.from_bytes(raw[:8], 'little')
hdr = json.loads(raw[8:8+n].decode('utf-8'))
base = 8 + n
print('header', n, 'data', len(raw)-base)
for k, v in hdr.items():
    if k == '__metadata__': continue
    b, e = v['data_offsets']
    arr = np.frombuffer(raw[base+b:base+e], dtype=DT[v['dtype']]).reshape(v['shape'])
    print(k, v['dtype'], v['shape'], arr.ravel()[:6])
"
```

The value is not in avoiding the library. It is that the three offset conventions appear on one screen: 8 is the prefix, n is the header, and base + b is the absolute offset. Run it next to the library once and you will stop making all three mistakes.

Two edge cases worth stating. Empty tensors are legal: a tensor with shape=[0] gets data_offsets of [0, 0] and occupies no data, while a scalar with shape=[] occupies 4 bytes. A file with metadata and no tensors is also valid, 40 bytes, with keys() returning an empty list. An empty dictionary yields a 16-byte file: the prefix plus {}.

## When to reach for it

Placed next to the two formats this site has already covered, the division of labour is clear.

[The GGUF piece](https://yaohehe.github.io/2026-11-22-gguf-metadata-eight-fields-that-read-back-wrong-en.html) answers why metadata reads back different from what was written. GGUF packs key-value metadata and quantisation parameters into the header, and the two sides drift apart. safetensors does the opposite: its header describes layout only, never semantics, so it cannot drift and it cannot help you either.

[The ONNX piece](https://yaohehe.github.io/2026-11-29-onnx-signature-graphinput-initializer-opset-en.html) answers how a computation graph is described: nodes, inputs and outputs, operator set versions. safetensors does not touch the graph; it only stores weights.

So the selection rule compresses to one line: for cross-framework weights with no deserialisation risk and per-tensor reads, use safetensors; for a single self-describing file that carries quantisation parameters and model metadata, use GGUF; for handing graph and weights to an inference engine together, use ONNX.

The costs are real too. safetensors has no checksum, no compression, and no shard index (sharding is handled by a separate index.json). The format also imposes no naming convention: I stored and read back model.layers.0.attn/权重, with dots, a slash and Chinese characters, and it worked, because nothing validates the name. On safety it does solve pickle's arbitrary code execution, which is why it exists, but that guarantee covers deserialisation only. It does not cover the data you cut out using the wrong offset.

One more measured behaviour: big-endian arrays are silently converted to little-endian on save. A >f4 array is stored with header dtype F32 and little-endian bytes, and reads back correct. The conversion happens in _flatten via byteswap(inplace=False). That is correct behaviour, but it means the bytes you stored differ from the bytes you held. If you are computing checksums, do not compare against the original array's tobytes().

## FAQ

**Q: Can I convert between .safetensors and pickle .bin files, and what do I lose?**

Yes, and you lose deserialisation safety plus lazy loading. Converting pickle to safetensors requires deserialising the whole object graph first, which already executes arbitrary code, and then writing tensor by tensor. Going the other way buys nothing and puts the risk back. If you must convert, note that non-tensor objects in the pickle (Python objects in optimiser state, custom classes) have no matching dtype and can only be dropped.

**Q: Why does my keys() order differ from what xxd shows?**

Because keys() returns sorted names, not physical order. Physical order groups tensors by dtype width, largest first, with 8-byte types ahead of 1-byte ones, and sorts by name inside each group. Use offset_keys() for physical order.

**Q: Is END in data_offsets inclusive or exclusive?**

Exclusive, one past the end. The tensor size is END - BEGIN, so [0, 32] is 32 bytes, not 33.

**Q: Can I store non-tensor things in the file, like config?**

Only in __metadata__, and it is a plain string-to-string map. I tried an integer and got TypeError: argument 'metadata': 'int' object is not an instance of 'str'. For structured config, serialise it to a JSON string and store that, or just put a config.json next to the weights.

**Q: Does the mmap versus pread backend choice matter on Windows?**

On this machine the numpy backend behaves almost identically for both: same values, 1.1 ms versus 0.7 ms on a 1 MB tensor, both still readable after deleting the file (the handle is held from open), and both reading new values after I edited bytes on disk. The docs say pread wins on Apple silicon with MPS; on Windows that premise does not exist. Any other value raises backend "bogus" is invalid (expected one of: "mmap", "pread").

---

**Scope of measurement**: Windows 11 (10.0.26300), CPython 3.13.14, safetensors 0.8.0 (released 2026-06-09, currently the latest on PyPI), numpy 2.3.1. safetensors was installed into an isolated tmp/stenv directory so the main environment stayed clean. BF16 was verified only on the failure path, with no positive read, because ml_dtypes is not installed here and no real checkpoint was downloaded (huggingface.co is unreachable from this machine, so all evidence came from pypi.org and github.com). The torch backend was not tested; there is no torch here, and the claim about force_contiguous=True comes from an upstream PR description rather than from my own run.
