---
title: "One .onnx, three numbers: ir_version, opset, runtime"
lang: en
slug: 2026-11-30-one-onnx-three-numbers-ir_version-opset-runtime-en
published: 2026-11-30
html_url: https://yaohehe.github.io/2026-11-30-one-onnx-three-numbers-ir_version-opset-runtime-en.html
kind: technical
tags: [ONNX, model format, version compatibility]
has_affiliate_links: false
---

Yesterday I took apart the signature of a .onnx file: where graph.input, the initializer list, and the opset version each live, and why the same tensor can be described four different ways ([ONNX signature in four places](https://yaohehe.github.io/2026-11-29-onnx-signature-graphinput-initializer-opset-en.html)). This time I want to go one layer down, to the three version numbers inside the file: one describes the format, one describes the operators, and one is not in the file at all.

The problem showed up on a model that does nothing but add two vectors. Change the opset number, and the checker says fine while the runtime says unsupported. Change it again, and both say fine while the arithmetic comes out different. Each number guards a different gate, and no error message tells you which gate you hit.

I built a small bench on Windows 11: onnx 1.23.2 to construct and validate graphs, onnxruntime 1.32.0 plus a second install of 1.20.0 to execute them. Nothing downloads a model. Every case is a dozen lines of code, so each number below can be reproduced on the same machine.

*Four steps before trusting a .onnx · diagram drawn from this article*

## Three version numbers, three different owners

The first is ir_version, the version of the model format itself. It decides which fields are even legal in the file: functions only gained value_info at IR 10, and device_configurations only appeared at IR 11.

The second is opset_import, the operator-set version recorded per domain. The empty string domain means ai.onnx. It decides which edition of an operator definition each node is read against.

The third is not in the file: the registry of whatever program opens it. Whether that program accepts this IR, and how far its opset support goes, is entirely its own business.

Laid out, the three look like this:

| Number | Where it lives | Who enforces it | Measured ceiling here |
|---|---|---|---|
| ir_version | ModelProto.ir_version | both checker and runtime | 14 |
| opset (ai.onnx) | the opset_import list | schema lookup or runtime registry | checker: none, ORT: 28 |
| support window | not in the file | the program that opens it | ORT 1.20 is IR 10, opset 21 |

One default is easy to miss: onnx.helper.make_model() with no arguments stamps opset 28 and ir 14, both of which are the newest values in onnx 1.23.2. The official Versioning.md table agrees, listing 1.23.0 as IR 14 with opset 28. So a model exported today starts at the front edge of both numbers, while the machine that has to run it may still be two or three years behind.

## The checker validates schemas, not whether your version exists

I stamped the same Add model with 18 values between opset 1 and opset 100. The checker passed all of them, and passed them again with full_check=True. Opset 100 is not a version that exists, and it still gets a green light.

The mechanism is visible in onnx.defs.get_schema(). Ask for Softmax at version 29, 100, or 1000 and every answer comes back with since_version 13. The checker resolves "the newest schema whose version does not exceed the one you wrote", so no matter how large the number is, something matches, and there is nothing to complain about.

There is a ceiling, but almost no floor. Write ir_version 15 and the checker answers Your model ir_version 15 is higher than the checker's (14). Write ir_version 3 together with opset 23, a combination that cannot logically exist because there was no opset 23 in the IR 3 era, and the checker says nothing at all. The runtime is lenient in the opposite direction: the same file makes checker.check_model() report model with IR version < 3 cannot have opset_import specified, while ORT loads it and runs.

This is the same failure shape as the [six default encodings](https://yaohehe.github.io/2026-11-25-python-default-encoding-six-defaults-in-one-proces-en.html) I measured earlier: each component judges only its own line, so nobody judges the whole.

## Two vocabularies for the same failure

I triggered five classes of error on both sides. Most of the time they agree that something is wrong, but they arrive there by different routes.

- Operator not registered: No Op registered for Mish with domain_version of 17. I used GridSample (since 16), Mish (18), BlackmanWindow (17), and GroupNormalization (18), each stamped one version before it was introduced. All eight judgments, four operators times two checkers, agreed.
- Attribute not recognised: Unrecognized attribute: axes for operator Squeeze, because axes became an input at opset 13; and Unrecognized attribute: max for operator Clip, because min and max became inputs at opset 11. Both messages are precise enough to tell you exactly where to edit.
- Version too new: runtime only. The checker never says this. ORT's wording is Current official support for domain ai.onnx is till opset 28.
- Missing opset_import: the checker says model with IR version >= 3 must specify opset_import for ONNX, the runtime says Missing opset in the model. All ModelProtos MUST have at least one entry. Same fact, two sentences, and which one you search for decides whether you find the answer.
- Domain never imported: a node in a custom domain without a matching opset_import entry draws No opset import for domain 'com.example' from both sides, which is the one case where they are word for word identical.

## One operator the checker rejects while the runtime runs it

LayerNormalization arrived in opset 17. I stamped it as opset 16. The checker reported No Op registered for LayerNormalization with domain_version of 16, and ORT 1.32.0 opened a session anyway, producing exactly the same four numbers as the opset 17 build: -1.342, -0.447, 0.447, 1.342.

The four control operators, each pushed one version below its introduction, were rejected by both sides. So one of five is an exception, and I could not find a clause in the specification that grants it. It looks more like the runtime's own registry carries a wider version range for that name than the spec does.

The lesson is not "ORT can run it". The lesson is that a single measurement is not a rule. Run the same trick on GridSample and the runtime refuses without hesitation; conversely, a checker rejection does not prove the file cannot run. What actually decides is whether the runtime's registry has the name and accepts the version window, and that table lives neither in the .onnx file nor in the ONNX specification.

## Same node, one digit apart, different arithmetic

Softmax changed its default axis, the kind of change that propagates into both the spec and the runtime. The local schemas say it plainly: at opset 1 and opset 11 the axis default is 1, described as "when coerced to 2D"; from opset 13 the default is -1 and the description becomes "Describes the dimension Softmax will be performed on".

I ran one Softmax node, no attributes at all, on a 2 by 3 by 4 input:

- At opset 11 the trailing dimensions are flattened into 12 elements and normalised together. The first output row is 0, 0, 0.0001, 0.0002. All four values are below 0.001.
- At opset 13 only the last axis is normalised. The first row is 0.0321, 0.0871, 0.2369, 0.6439, with a maximum of 0.64 and 0% of values below 0.001.

Both runs pass checker.check_model() with no warning. That is what makes "the version number is just metadata" such a dangerous sentence: it is not metadata, it is part of the semantics. The file is unchanged, the node is unchanged, the attributes are unchanged, and only the digit moved, yet the output changed.

It is the same class of accident as the [dimension double standard in GGUF headers](https://yaohehe.github.io/2026-11-22-gguf-metadata-eight-fields-that-read-back-wrong-en.html) I measured before: you think you edited an annotation, and you actually edited who gets to interpret it.

## One graph, three outcomes: GroupNormalization across opsets

GroupNormalization is the better example, because even "once it exists it exists" turns out to be false. The same node, three stamps:

- opset 17: No Op registered for GroupNormalization with domain_version of 17.
- opset 18: Op registered for GroupNormalization is deprecated in domain_version of 18. The schema exists and is marked deprecated.
- opset 21: passes. Both the checker and ORT are happy.

One node, three opsets, three outcomes, and the middle one is "present but void". So the instinct to try opset 18 when a new operator complains is dangerous: inside a deprecated window the version is a dead end, and the message says deprecated rather than not found, which reads like "your version is too low" and invites you to keep pushing.

## Two opset entries for one domain: the last one wins

I appended a second empty-domain entry to opset_import. The checker said nothing, ORT ran the model. With 11 first and 13 second, the file is read as opset 13 and normalises along the last axis. Reverse the order, 13 first and 11 second, and the same file is read as opset 11 and normalises the flattened tensor.

Whoever is last wins, with no warning, no notice, and not even a mention from checker.check_model() that the domain appears twice. Last-one-wins is a perfectly normal way for a loader to merge configuration, but inside a file meant for long-term archiving it becomes a semantic switch anyone can flip by appending an entry at the end, while every validator stays green.

## Downgrading: the converter pins the defaults for you

I assumed version_converter was the silent semantic saboteur. The measurement says the opposite. Converting Softmax from opset 13 down to 11 makes the converter add an explicit axis=2 attribute, and the output stays identical to the opset 13 build. What it does is exactly "write down the default that used to be implicit", so the downgrade preserves behaviour.

The silent rename happens when you edit the digit by hand: change 13 to 11, add nothing, and Softmax flips from "last axis" to "flattened".

The two locks on an older runtime deserve their own paragraph. I installed onnxruntime 1.20.0 as well; the official compatibility table lists it against ONNX 1.16.1, opset 21, and IR 10. A file with ir 14 and opset 28 does not even load:

Unsupported model IR version: 14, max supported IR version: 10

Hand-edit ir_version to 10 and try again, and this time the opset check fires:

Current official support for domain ai.onnx is till opset 21.

Only after converting the opset down to 21 did the session run. Two locks, the IR one first, and its message never mentions opset, which is exactly why people see an IR error, go edit the opset, and waste a round.

## The order I read an unfamiliar .onnx

- Compare ir_version against the target runtime's IR ceiling. If it fails, stop there.
- Compare the empty-domain entry in opset_import against the runtime's opset ceiling.
- Pick a few key operators and confirm they are actually implemented at that opset, especially anything added in the last two years, and anything inside a deprecated window.
- Only then verify the output. If the first two gates fail, the output means nothing.

Reading the three numbers takes eight lines:

```
import onnx
m = onnx.load("model.onnx")
print("ir_version", m.ir_version)
for o in m.opset_import:
    print("domain", repr(o.domain), "version", o.version)
print("bytes", m.ByteSize())
```

## Troubleshooting: four errors I actually hit

- Unsupported model IR version: 14, max supported IR version: 10 — an old runtime opening a new file. Fix: lower ir_version first, then deal with opset, because both locks are engaged.
- Current official support for domain ai.onnx is till opset 28. — the file is newer than the runtime. Fix: convert down with version_converter, do not hand-edit the number.
- No Op registered for LayerNormalization with domain_version of 16 — the checker rejects it, ORT runs it, the single exception I found. Fix: trusting the runtime is fine here, but do not generalise it.
- Op registered for GroupNormalization is deprecated in domain_version of 18 — you landed in a void window. Fix: move to 21 instead of pushing further down.

## FAQ

**Q: Does a passing checker mean the model runs?** No. It validates structure against schemas. It never checks whether the runtime implements an operator, and never checks whether the version number exists at all, which is why opset 100 passes. It is a structure validator, not a compatibility validator.

**Q: Is a higher opset better?** No. The higher the number, the fewer runtimes can read it. An opset 28 model is rejected outright by ORT 1.20; the same model converted to 21 runs.

**Q: Which fails first, ir_version or opset?** ir_version. The runtime compares the IR ceiling before it reads the graph, so the opset check never executes once that fails. All five of my cases on 1.20.0 died on the IR line.

**Q: Is hand-editing ir_version safe?** No. The IR version decides which fields are legal in the file, and editing it by hand does not validate that the fields are legal. Downgrade opsets through version_converter, which materialises defaults into explicit attributes.

**Q: Why does the same opset number behave differently on two machines?** Most likely it is not the opset. Either the two runtimes are different builds, or one file carries two opset_import entries and the last one is winning. Print ir_version and the whole opset_import list before comparing anything else.

This article contains no affiliate links and recommends no hardware. Every number comes from two runtimes on one machine, and every model was built on the spot. For the official wording, see ONNX Versioning.md and IR.md, plus the ONNX Runtime compatibility page. Note that the version table on that page currently ends at 1.20, older than the 1.32 build I tested, so cite it with that lag in mind.
