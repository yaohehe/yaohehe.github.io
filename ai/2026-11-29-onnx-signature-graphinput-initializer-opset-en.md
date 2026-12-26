---
title: "ONNX signature: graph.input, initializer, opset"
lang: en
slug: 2026-11-29-onnx-signature-graphinput-initializer-opset-en
published: 2026-11-29
html_url: https://yaohehe.github.io/2026-11-29-onnx-signature-graphinput-initializer-opset-en.html
kind: technical
tags: [ONNX, Local inference, Model deployment]
has_affiliate_links: false
---

Two ONNX failures keep catching me. The first: I feed an array, the runtime complains about the data type, and the file clearly says float. The second is worse. check_model returns quietly, then InferenceSession throws during construction.

Both come from the same cause. Inside one .onnx file, the input and output signature is not stored once; it is stored four times, and the checker and the runtime each validate only part of it. Which copy you read decides whether you feed the right thing. The four copies are not guaranteed to agree, and none of them is authoritative.

I actually built thirty-odd minimal models on Windows 11, each with one or two nodes, changing exactly one field per model. Then I pushed each through onnx.checker.check_model() and onnxruntime.InferenceSession() and copied down what each side said. Every number here comes from that run; every statement about the specification quotes the official ONNX IR and Versioning documents; nothing is inferred.

There are no affiliate links or sponsored placements in this article. Every version number and every error text below can be reproduced on the same setup, or traced back to the three official documents cited at the end.

*The order to check an ONNX signature · diagram drawn from this article*

## What I actually built

The environment is fixed, and every number below hangs off it: Windows 11 10.0.26300, CPython 3.13.14, onnx 1.23.2 (the release PyPI published on 2026-10-06), onnxruntime 1.32.0, numpy 2.5.5. This onnx ships IR_VERSION = 14 and ai.onnx opset 28; the release table in the official Versioning document lists ONNX 1.23.0 as IR 14 and opset 28 as well, matching what onnx.IR_VERSION and onnx.defs.onnx_opset_version() print on this machine.

The method was crude. Each model used one Add, Relu or Identity, and I changed one field: the opset, the ir_version, pushing weights into graph.input, flipping the declared output shape, zeroing one dimension. Then two calls per model: checker.check_model(m) and ort.InferenceSession(m.SerializeToString()), recording which one threw first and what it said.

The order matters. The checker only asks what the file claims about itself. The runtime also asks what version it supports and whether the operator has an implementation. Only after both pass do you get to the question of what data to feed.

## A signature is not stored once, it is stored four times

- **graph.input**: the declared entry points, with names, order, element type and rank.
- **graph.initializer**: the weights. These may also appear in graph.input, in which case each of them is semantically an input with a default value, not a constant.
- **graph.value_info**: shapes of intermediate tensors. Most exporters leave this empty, and the list defaults to empty.
- **The runtime's get_inputs() and get_outputs()**: the three copies above, merged, plus one more round of the runtime's own shape inference.

The four do not have to agree, and changing one does not update the others.

## Source one: graph.input records names, order, declared type

helper.make_tensor_value_info("x", TensorProto.FLOAT, [2, 3]) produces exactly three things: a name, an elem_type number, and a shape. The element type in the file is a number, not a string: FLOAT is 1, UINT8 is 2, INT32 is 6, INT64 is 7, STRING is 8, BOOL is 9, FLOAT16 is 10, DOUBLE is 11, BFLOAT16 is 16. Going from the number in the file to a numpy dtype means crossing that table, and getting it wrong does not fail at load time. It fails when you feed data.

Here is the first crack between the specification and the implementation. The official IR document is explicit that a top-level graph's inputs and outputs **must** carry a shape field, even when individual dimensions are unspecified, and that unknown rank is expressed by the whole shape field being absent. helper.make_tensor_value_info(name, dtype, None) produces exactly that absent-shape case, and the checker rejects it outright:

```
ValidationError: Field 'shape' of 'type' is required but missing.
```

Hand the same model to the runtime and InferenceSession builds fine, with get_inputs()[0].shape returning []. In ONNX, [] means a **scalar**. An input of unknown rank is therefore indistinguishable from a zero-dimensional scalar once you are reading it back from the runtime.

The only place the distinction survives is the file: t.type.tensor_type.HasField("shape") is False for unknown rank, and True with len(dim) == 0 for a scalar.

## Source two: an initializer is a default value you can override

Writing a weight into both initializer and graph.input is a very common export result:

```
w = numpy_helper.from_array(np.zeros((2, 3), dtype=np.float32), "w")
g = helper.make_graph(
    [helper.make_node("Add", ["x", "w"], ["z"])],
    "g",
    [x, helper.make_tensor_value_info("w", TensorProto.FLOAT, [2, 3])],
    [z], [w])
```

check_model passes this. graph.input has two entries, and get_inputs() has one, x. At session construction the runtime emits a warning in a mild tone:

```
Initializer w appears in graph inputs and will not be treated as constant
value/weight. This may prevent some of the graph optimizations, like const
folding.
```

What the warning leaves out is that the value can be overridden. I fed w alongside x, set to 100 everywhere, and the output went from 1.0 to 101.0. The weight was replaced, with no error at all.

This is not an implementation quirk; the specification allows it. The IR document says: "When an initializer has the same name as a graph input, it specifies a default value for that input", and it states that a runtime **may** let a caller override it. The next sentence matters more: "Names of constants that are not meant to be overridden by the caller should appear only in the initializer list and not in the graph input list."

So one file, two readings, two conclusions. Build your feed dictionary from graph.input and you will try to feed a weight, which then gets replaced. Build it from get_inputs() and you miss the override path entirely, which means re-quantising or swapping weights requires editing the file.

The asymmetry runs the other way too. Drop ir_version to 3 (IR 3 and earlier required initializers to be listed in graph.input) and the same "weight not in inputs" model makes check_model report w in initializer but not in graph input, while the runtime accepts it and infers normally. Which side is stricter depends on which side you ask.

## Source three: dim_value, dim_param, and a dim with neither

Each dimension has three states, and they serialise very differently:

| Written as | HasField("shape") | dim count | dim_value reads |
|---|---|---|---|
| [2, 3] | True | 2 | 2, 3 |
| None (no shape) | False | 0 | nothing to read |
| [] (scalar) | True | 0 | nothing to read |
| ["batch", 3] | True | 2 | 0, 3 |
| [None, 3] | True | 2 | 0, 3 |

Those last two rows are lying to you a little. The IR document says: "A dimension MAY have neither dim_value nor dim_param set. Such a dimension represents an unknown dimension unrelated to other unknown dimensions." So a d.dim_value of 0 only means the dimension was not pinned down. It does not mean the dimension is zero. Both a symbolic batch and a purely unknown dimension read back as 0 here, and only d.dim_param being empty separates them.

And sometimes 0 really is 0. I declared an input as [0, 3], the runtime reported [0, 3], and feeding four rows was rejected:

```
InvalidArgument: Got invalid dimensions for input: x for the following indices
 index: 0 Got: 4 Expected: 0
```

The same integer 0 means "unknown" in one place and "must be zero" in another. On the Python side both are the integer 0, so the decision has to rest on whether dim_param is empty and whether dim_value was explicitly written.

The scalar side has its own trap. A zero-dimensional model must be fed with np.array(1.0, dtype=np.float32); passing np.float32(1.0) directly throws RuntimeError: Unable to handle object of type plus the class name. And when a dimension is declared symbolic as batch, get_inputs()[0].shape returns the string ['batch', 3] rather than [None, 3], so code that calls int(dim) on it crashes right there.

## Source four: the signature the runtime computes for itself

graph.value_info is empty by default. I built two nodes, Add then Relu, and read value_info: []. Only after onnx.shape_inference.infer_shapes(m) did mid: [2, 3] appear. If you want intermediate shapes from the file, you have to run that step yourself.

Worse is the fifth case: the file's declared shape is simply wrong. I declared the output as [3, 2] when the arithmetic gives [2, 3].

- checker.check_model(m) with default arguments: **passes**.
- checker.check_model(m, full_check=True): InferenceError: Inferred shape and existing shape differ in dimension 0: (2) vs (3).
- ort.InferenceSession(...): builds, get_outputs()[0].shape is [None, None], and it logs Error merging shape info for output. 'z' source:{2,3} target:{3,2}. Falling back to lenient merge.

[None, None] is what the runtime produces after giving up on the conflict between what the file says and what it computed. Nothing throws, but everything downstream loses the shape information.

The weight type behaves the same way. A float64 weight next to a float input passes the default checker, fails full_check=True with B has inconsistent type tensor(double), and makes the runtime report Type parameter (T) of Optype (Add) bound to different types. Three sides, three answers.

## Two gates: one checks structure, one checks ops and versions

The checker's documentation scopes its job narrowly: validate that ir_version is legal and not higher than the checker's own, that metadata_props has no duplicate keys, and that IR 3 and above declares opset_import. The full_check parameter is described in one sentence: "If True, the function also runs shape inference check." By default it does not.

The runtime handles a different set. Three measurements:

- opset 99: the checker passes; the runtime refuses, saying "ONNX Runtime only *guarantees* support for models stamped with official released onnx opset versions. Opset 99 is under development", and states its ceiling as "Current official support for domain ai.onnx is till opset 28".
- ir_version 999: the checker reports Your model ir_version 999 is higher than the checker's (14); the runtime reports Unsupported model IR version: 999, max supported IR version: 14. Same fact, two sentences.
- A custom operator in the com.example domain: the checker passes by default, because it only validates built-in domains unless you pass check_custom_domain=True; the runtime fails with Fatal error: com.example:MyOp(-1) is not a registered function/op.

I also tested whether the checker has an opset ceiling of its own. Writing the same Add graph at opset 28, 29, 50, 99 and 1000, check_model passed every time, and toggling skip_opset_compatibility_check between True and False changed nothing. **The checker does not treat "which version do I support" as an error condition. That judgement only happens in the runtime.**

## Eight cases, and who says what

Sorting the cases by who passes and who refuses makes the pattern visible:

| Model state | checker default | full_check | runtime |
|---|---|---|---|
| Normal graph | pass | pass | runs |
| opset 99 | pass | pass | refuses |
| ir_version 999 | refuse | refuse | refuses |
| Custom-domain op | pass | pass | refuses |
| Output shape flipped | pass | refuse | runs, returns None |
| float64 weight, float input | pass | refuse | refuses |
| Nodes out of order | refuse | refuse | runs |
| IR 3, weight not in inputs | refuse | refuse | runs |

One sentence makes the table useful: **"the checker passed" means neither that the model will run nor that you will feed it correctly.** It only says the file is structurally coherent. To know whether it runs, build a session. To know whether you are feeding it right, compare get_inputs() against your arrays one by one.

## Eight real errors and what each one means

**ValidationError: No Op registered for Gelu with domain_version of 13**

The operator's introduction version was declared too low. Gelu entered ai.onnx later, so at opset 13 the checker finds no schema for it; the runtime reports INVALID_GRAPH with the same sentence. Raise the opset past the operator's introduction instead of editing the node.

**InvalidArgument: Unexpected input data type. Actual: (tensor(double)), expected: (tensor(float))**

The runtime performs no implicit casting, not even the obvious ones. An int32 model fed int64, a float16 model fed float32, a bool model fed uint8 all produce the same template with two names swapped. Calling astype once before feeding is the only fix.

**InvalidArgument: Invalid rank for input: x Got: 1 Expected: 2**

The rank is wrong, regardless of element count. (6,) and (2, 3) holding the same number of values does not help.

**ValueError: Required inputs (['y']) are missing from input feed (['x']).**

A misspelled name produces this too. Passing X instead of x gives Required inputs (['x']) are missing from input feed (['X', 'y']). Names come from get_inputs(), not from the variable name you remember.

**ValidationError: model with IR version >= 3 must specify opset_import for ONNX**

helper.make_model(g, opset_imports=[]) produces a model with no operator set declaration. IR 3 and later requires it, and an empty list serialises and deserialises as an empty list, so the error does not go away by itself.

**Fail: Fatal error: com.example:MyOp(-1) is not a registered function/op**

Custom operators must be registered on the runtime side, which is outside the checker's scope. This is unrelated to check_custom_domain: even when the checker inspects custom domains, it verifies that the domain is declared, not that the runtime implements anything.

**Fail: External data path validation failed for initializer: w. ... External data path for model loaded from bytes escapes working directory.**

Once weights above the threshold live in an external file, building a session from in-memory bytes removes the relative path's reference point. Either load from a file path, or call onnx.load(..., load_external_data=False) and resolve tensors yourself with numpy_helper.to_array(t, base_dir=...).

**ValidationError: Graph must be in single static assignment (SSA) form, however 'x' has been used as graph input names multiple times.**

The same name is defined twice. Three variants share the first half of that sentence and differ at the end: duplicate inputs, two nodes producing the same output, a node output shadowing a graph input.

## Five things to check on any .onnx

- Read ir_version and opset_import and confirm the runtime's ceilings sit above both. Note that opset_import can hold several entries, and [0] is not necessarily the empty domain; in one of my models it was ai.onnx.ml.
- Separate graph.input from graph.initializer and pull out the names that appear in both. Those are weights a caller may override.
- For each axis, check whether dim_param is empty before deciding whether that 0 means unknown or zero. Separate scalars from unknown rank with HasField("shape").
- Build a session and compare names, types and shapes from get_inputs() against the table above. Any difference means the file and the runtime disagree about what this model is.
- Want shapes? Turn on full_check=True or run infer_shapes yourself. Under default arguments the checker keeps one eye closed on shapes.

One pattern worth naming: this split between a declaration layer and an execution layer is not specific to ONNX. When I took apart [GGUF header fields](https://yaohehe.github.io/2026-11-22-gguf-metadata-eight-fields-that-read-back-wrong-en.html), the same shape appeared, with three values that can disagree: what the file says, what reading returns, and what the computation actually uses. [The JSON Schema validation layer](https://yaohehe.github.io/2026-11-19-json-schema-validation-eight-passes-that-prove-not-en.html) checks only what it can check, and in [the TLS chain article](https://yaohehe.github.io/2026-11-23-tls-verify-six-failures-and-one-silent-downgrade-en.html) "the handshake succeeded" and "verification passed" were two different facts. Whenever you judge whether a format is usable, ask which layer produced the answer.

## FAQ

**Q: After check_model passes, do I still need to build a session?**

Yes. The checker makes no judgement about which opset version it supports and does not check whether a custom operator has an implementation. In my run, both opset 99 and a com.example operator passed the check and both failed at InferenceSession.

**Q: Should an initializer stay in graph.input?**

No, unless you genuinely want callers to override it. The specification's own advice is that constants belong only in the initializer list. Leaving them in inputs also makes graph.input disagree with get_inputs() and disables some constant folding.

**Q: Is a 0 in a shape unknown or zero?**

Neither automatically. A non-empty dim_param is a symbolic dimension; both fields empty is an unknown dimension; an explicit 0 is a literal zero. The single attribute d.dim_value cannot separate the first two, because it returns 0 for both.

**Q: Why is get_outputs()[0].shape all None?**

When the declared shape conflicts with the inferred one, the runtime abandons the merge, falls back to lenient mode, and leaves the uncertain dimensions as None. Use full_check=True to locate it, since it names the dimension that disagrees.

**Q: Should a model's opset follow the onnx library version?**

No. Upgrading onnx only teaches the checker about higher opsets; the opset_import already written into a file does not change. What matters is the runtime, whose ceiling decides whether the file can build a session. onnx.defs.onnx_opset_version() tells you how much the checker knows, which is a different number.

Sources: the ONNX IR specification (onnx.ai/onnx/repo-docs/IR.html), the release table in the ONNX Versioning document (onnx.ai/onnx/repo-docs/Versioning.html), the onnx.checker API documentation (onnx.ai/onnx/api/checker.html), and this machine's measurements. Versions and support ranges reflect onnx 1.23.2 and onnxruntime 1.32.0 as of publication; rerun the checks on a different version rather than treating these conclusions as constants.
