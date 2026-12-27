---
title: "Reading 3.2 TOPS on a Board: Bandwidth Ceiling Math"
lang: en
slug: 2026-12-28-reading-32-tops-on-a-board-bandwidth-ceiling-math-en
published: 2026-12-28
html_url: https://yaohehe.github.io/2026-12-28-reading-32-tops-on-a-board-bandwidth-ceiling-math-en.html
kind: technical
tags: [single board computer, NPU, edge inference]
has_affiliate_links: false
---

Check which board revision actually lists an NPU

Multiply transfer rate by bus width for bandwidth

Divide peak ops by bandwidth for the roofline ridge

Divide bandwidth by weight plus KV bytes per token

Label the result arithmetic, not a hardware benchmark

:::

A "3.2 TOPS NPU" line on a single-board computer spec sheet invites an immediate estimate of how fast a local model will run. I tested that assumption against three official Khadas VIM4 specification PDFs, and the first thing I hit was not a performance number at all: the documents contradict each other on whether the board has an NPU in the first place. That has to be settled before any TOPS arithmetic means anything.

This article is an **official-spec reading and local arithmetic derivation**. Every hardware figure comes from a vendor file or official documentation, and the derivation script uses only the Python standard library — no model, no board attached. I tested the script locally, but **I did not run inference on a VIM4 or BeaglePlay**, so every token/s figure below is an arithmetic ceiling under a bandwidth bound, not a measured speed. This article contains no affiliate links or promoted products; all external links are official documentation or related articles on this site.

*Technologies referenced · icons from Simple Icons (CC0)*

*Article outline · auto-generated from section headings*

## Three official PDFs disagree: check whether the NPU exists

Start with the two official board pages, which show very different levels of disclosure.

The BeagleBoard BeaglePlay page (https://www.beagleboard.org/boards/beagleplay, checked 2026-12-28, HTTP 200) lists "Memory 2GB DDR4, 16GB eMMC flash, microSD socket" under Board Features and a TI SimpleLink CC1352P7 wireless MCU among the processors. The page has no NPU TOPS column and no DDR4 clock rate or bus width. That is not proof of zero compute; it means **the official page does not provide the number**. Under a strict evidence rule, the only honest wording is "not stated officially; consult the board-level documentation," never a TOPS figure inferred from a chip name.

Khadas VIM4 goes the other way: its official files give three statements that do not fully agree.

| Official file | NPU wording | Memory wording |
|---|---|---|
| new-vim4-specs.pdf, page 1 | Build-in 3.2 TOPS Performance NPU | RAM 8GB LPDDR4X 2016MHz, 64bit |
| vim4-specs.pdf, page 2 footnote [8] | The current version of VIM4 does not include an NPU, future refresh version might include an NPU. | 8GB LPDDR4X 2016MHz, 64bit |
| vim4-comparisons.pdf, page 1 | VIM3 Pro 5 TOPS, VIM4 3.2 TOPS | VIM3 Pro 4GB LPDDR4/X 1608MHz, 32bit; VIM4 8GB LPDDR4X 2016MHz, 64bit |

All three live on the official Khadas download host dl.khadas.com, returned HTTP 200 on 2026-12-28, and were extracted page by page with pypdf. The https://www.khadas.com/vim4 product page also states "up to 3.2 TOPS of neural network processing" and "8GB LPDDR4X 2016MHz, 64bit."

The takeaway is not that one file is certainly wrong. It is that **a specification line must be tied to a hardware revision**: the newer spec sheet and comparison table credit the A311D2 with 3.2 TOPS, while the older spec sheet footnote says the shipping version then had no NPU. Secondary summaries routinely copy the "3.2 TOPS" bullet and drop the footnote, so the same board appears with an NPU in one article and without one in another. The first question in reading specs is not "how many TOPS," but "which revision does this line describe."

## Bandwidth is not printed: derive 16.128 GB/s from rate and bus width

Khadas prints "2016MHz, 64bit" and never prints a GB/s figure. To compute one, fix the units first.

Vendors casually write MHz for DDR transfer rate, but the real unit is transfers per second (MT/s). Each transfer moves 8 bytes across a 64-bit bus:

2016 MT/s × 8 B = 16,128 MB/s = 16.128 GB/s (decimal, 1 GB = 10⁹ B)

The same calculation for the VIM3 Pro in the comparison table uses a 32-bit bus, or 4 bytes: 1608 MT/s × 4 B = 6,432 MB/s = 6.432 GB/s. That produces a revealing reversal: VIM4's NPU rating of 3.2 TOPS is 0.64 times the VIM3 Pro's 5 TOPS, yet its theoretical memory bandwidth is 2.507 times larger. **Comparing TOPS alone calls VIM4 weaker; comparing bandwidth alone calls it stronger.** The two columns answer different questions.

BeaglePlay cannot enter the bandwidth table at all. "2GB DDR4" is a capacity, not a rate or bus width, because the official page gives neither a DDR4 speed grade nor channel width. Filling in a guessed frequency would be fabrication.

One boundary matters: 16.128 GB/s is the **theoretical bus peak**, not achievable effective bandwidth. On-chip caches, contention with the CPU and display controller, and memory-controller efficiency all reduce it. I have no board here and ran neither STREAM nor mbw, so I will not invent an efficiency percentage.

## The roofline ridge: 3.2 TOPS divided by 16.128 GB/s is 198.4 OP/byte

Why does decode speed so often ignore TOPS? NVIDIA's engineering post "Co-Designing AI Model Attention for Fast, Interactive Long-Context Inference" (https://developer.nvidia.com/blog/co-designing-ai-model-attention-for-fast-interactive-long-context-inference/) tabulates prefill as compute-bound and decode as bound by HBM bandwidth, and gives the roofline test: arithmetic intensity = total FLOPs / total bytes accessed, with the ridge point separating the memory-bound ramp from the compute-bound plateau. A second NVIDIA post, "Mastering LLM Techniques: Inference Optimization" (https://developer.nvidia.com/blog/mastering-llm-techniques-inference-optimization/), states verbatim of decode: "The speed at which the data (weights, keys, values, activations) is transferred to the GPU from memory dominates the latency, not how fast the computation actually happens. In other words, this is a memory-bound operation."

An independent source is Hugging Face's engineering breakdown "1.5: Decode — Computational Deep Dive" (https://huggingface.co/blog/atharv6f/decode-computational-deep-dive): a single decode step of LLaMA-7B on an A100 has an arithmetic intensity of about 0.5 FLOPs/byte, 312 times below the roughly 156 FLOPs/byte needed to saturate the A100, and streams about 14 GB of weights per token at bytes ÷ memory bandwidth.

Apply the same ruler to VIM4. Ridge point = peak operations ÷ peak bandwidth. If 3.2 TOPS is treated as a dense INT8 peak:

3200 GOPS ÷ 16.128 GB/s ≈ 198.41 OP/byte

🔴 None of the three Khadas files states whether 3.2 TOPS is INT8 or FP16, dense or sparse. So the following three rows are **conditional assumptions**, not official figures:

| Assumed precision / sparsity | Peak ops | Ridge (OP/byte) |
|---|---|---|
| INT8 dense (full 3.2) | 3.2 TOPS | 198.41 |
| INT8 with 2x sparse bonus | 6.4 TOPS | 396.83 |
| FP16 at roughly half INT8 | 1.6 TOPS | 99.21 |

At batch size 1, INT8 decoding performs roughly 2 operations per weight byte read, so arithmetic intensity is about 2 OP/byte. Against a 198.41 OP/byte ridge, that is about 1.008% of peak compute; reaching the compute-bound side, ceil(198.41 ÷ 2), takes roughly 100 concurrent sequences. Switch to the assumed FP16 case and both sides halve together: weights take 2 bytes per parameter (1 OP/byte) and the ridge drops to 99.21, so ceil(99.21 ÷ 1) is still 100. Precision and ridge scale together, matching what a community RK3588 roofline write-up (https://guyuehome.com/detail?id=2115988326080081922, community field data rather than vendor specification) observed about INT8 and FP16 keeping nearly the same relative position on the roofline.

## Local stdlib derivation: bytes per token and the decode ceiling

I tested a pure-standard-library derivation script, tmp/w53-spec/roofline.py, on CPython 3.13.14 (Windows 11 10.0.26300). It computes bandwidth, ridge, weight footprint, KV cache and ceilings in one place, with assert statements locking the decimal convention (script and output in tmp/w53-spec/result.txt). I also verified the official version baselines — the Python 3.14.0 release page (https://www.python.org/downloads/release/python-3140/) and "What's New in Python 3.14" (https://docs.python.org/3.14/whatsnew/3.14.html), both HTTP 200 — while stating clearly that the local run used 3.13.14, not 3.14.

For single-stream autoregressive decoding, the ceiling has one denominator: the bytes read to emit one token.

ceiling(tok/s) = theoretical bandwidth (GB/s) ÷ (weight bytes + KV bytes per token × current context length)

Ignoring KV first, and using common quantization footprints of about 0.5 byte/parameter for INT4, 1 byte/parameter for INT8 and 2 bytes/parameter for FP16 (excluding scale tables and other metadata, so these are optimistic upper bounds):

| Parameters | Precision | Weights | VIM4 at 16.128 GB/s | VIM3 Pro at 6.432 GB/s |
|---|---|---|---|---|
| 0.5B | INT4 | 0.250 GB | 64.51 tok/s | 25.73 tok/s |
| 0.5B | INT8 | 0.500 GB | 32.26 tok/s | 12.86 tok/s |
| 1.0B | INT4 | 0.500 GB | 32.26 tok/s | 12.86 tok/s |
| 1.0B | INT8 | 1.000 GB | 16.13 tok/s | 6.43 tok/s |
| 3.0B | INT4 | 1.500 GB | 10.75 tok/s | 4.29 tok/s |
| 3.0B | FP16 | 6.000 GB | 2.69 tok/s | 1.07 tok/s |

Adding the KV cache reveals the real cost of long context. Take an **illustrative configuration** (not a VIM4 official model config): 24 layers, 4 KV heads, head dimension 64, FP16 K and V at 2 bytes each. That gives 2 × 24 × 4 × 64 × 2 = 24,576 B per token.

| Context length | KV bytes | 0.5B INT4 ceiling | 1.0B INT8 ceiling |
|---|---|---|---|
| 512 | 0.0126 GB | 61.42 tok/s | 15.93 tok/s |
| 2048 | 0.0503 GB | 53.70 tok/s | 15.36 tok/s |
| 8192 | 0.2013 GB | 35.73 tok/s | 13.43 tok/s |
| 32768 | 0.8053 GB | 15.28 tok/s | 8.93 tok/s |

The script finds two crossover points: for 0.5B INT4, KV exceeds the 0.250 GB weights at about 10,173 tokens; for 1.0B INT8, at about 40,691 tokens. Past that point, shaving weight bits stops buying much, and the levers move to KV head count, head dimension, KV quantization or the context window. This is the same bandwidth ledger as [speculative decoding's acceptance rate and cost ratio](https://yaohehe.github.io/2026-12-21-speculative-decoding-acceptance-rate-and-cost-rati-en.html) and [what the NPU column on an AI mini PC does not buy](https://yaohehe.github.io/2026-12-02-2026-ai-mini-pcs-what-the-npu-column-does-not-buy-en.html): the first spreads weight reads over a multi-token verify window, while the second runs the same formula on an x86 machine with DDR5-5600 dual channel at 89.6 GB/s, 5.55 times the VIM4 figure on this page.

## Using the formula: three checks and one unit trap

- **Revision first, precision second, bandwidth third.** VIM4's 3.2 TOPS must be read with its spec revision attached; when official files omit precision and sparsity, the ridge is a conditional hypothesis only.
- **Single-stream decode is governed by bytes per token.** Compressing a 0.5B model from FP16 (1.000 GB) to INT4 (0.250 GB) raises the arithmetic ceiling from 16.13 to 64.51 tok/s — exactly 4x — while the NPU's advertised TOPS does not move.
- **Treat KV as a first-class term.** It grows linearly with context: a rounding error at short context, and larger than the weights at long context.
- **Do not mix GB and GiB.** 16,128 MB/s is 16.128 GB/s in decimal, or 15.75 GiB/s in binary — about a 2.4% difference. This article uses decimal throughout, and the script asserts 16.128 and 6.432 to hold that line.

Set against the [single-board computer comparison](https://yaohehe.github.io/2026-10-02-2026-sbc-showdown-for-programmers-raspberry-pi-5-v-en.html) and the [ONNX model file metadata layer](https://yaohehe.github.io/2026-11-29-onnx-signature-graphinput-initializer-opset-en.html), the division of labor is clear: those answer which board and which file format, while this one answers which denominators must be filled in before a TOPS line can be translated into generation speed.

## Troubleshooting: four real failures during evidence collection and recomputation

- **Downloading an official PDF produced a 0-byte file and curl: (35) schannel: next InitializeSecurityContext failed: CRYPT_E_REVOCATION_OFFLINE (0x80092013).** This was Windows schannel failing certificate revocation checks, not dl.khadas.com returning 404 or blocking access. Fix: retry with --ssl-no-revoke; all three PDFs then returned 200 at 66,973 / 46,025 / 76,722 bytes. Treating 0 bytes as "withdrawn by the vendor" would produce a false conclusion.
- **A cross-document consistency assertion raised AssertionError: spec TOPS consistent (reproduced locally).** My checker assumed both spec PDFs contained 3.2 TOPS, while vim4-specs.pdf page 2 footnote [8] explicitly says the current version has no NPU. Fix: check the subject before changing the criterion — print contains 3.2 TOPS and contains footnote per file (True/False and False/True), confirming a genuine vendor revision difference rather than a pypdf parsing failure or corrupted download.
- **Reading 2016MHz as 2016 MB/s.** That understates bandwidth by 8x and turns the 0.5B INT4 ceiling from 64.51 into a bogus 8.06 tok/s. Fix: always write MT/s × (bits/8) explicitly and keep unit comments next to every constant in the script.
- **Treating the bus peak as measured throughput.** 16.128 GB/s is only a theoretical peak; without an achievable bandwidth figure there is no real tok/s. Fix: label the result "arithmetic, not a hardware benchmark" and list what would have to be measured on real hardware (effective bandwidth, NPU operator coverage, scheduling overhead, actual KV layout).

## FAQ

**Q: Does the Khadas VIM4 have a 3.2 TOPS NPU or not?**

A: As of 2026-12-28, Khadas official material carries two positions: new-vim4-specs.pdf and vim4-comparisons.pdf describe a built-in 3.2 TOPS NPU, while vim4-specs.pdf page 2 footnote [8] says the current version does not include an NPU and a future refresh might. Verify the specific hardware revision and its bundled documents before buying; do not rely on a single PDF's headline bullet.

**Q: How fast would a 1B model run at 3.2 TOPS?**

A: Under an arithmetic upper bound that assumes 100% of the 16.128 GB/s theoretical bandwidth, 1.000 GB of INT8 weights and no KV cache, about 16.13 tok/s. Real speed will be lower, and Khadas does not publish the precision or sparsity basis of the 3.2 TOPS figure, so this is a bandwidth ceiling rather than a benchmark.

**Q: Why is BeaglePlay missing from the bandwidth table?**

A: The BeagleBoard page states only "2GB DDR4" with no DDR rate or bus width, so bandwidth cannot be computed. Under the evidence rule, no value is inferred or guessed; consult official board documentation or measure memory bandwidth directly.

**Q: Does raising TOPS make single-stream decode faster?**

A: Not in this arithmetic model. At an assumed 3.2 TOPS INT8 dense peak, VIM4's ridge is about 198.41 OP/byte while single-stream INT8 decode runs at about 2 OP/byte, roughly 1.008% of peak compute. Speed comes from fewer bytes per token (quantization, KV compression), more bandwidth or higher concurrency.

## Evidence boundary and conclusion

Reading an SBC NPU spec comes down to three questions: which hardware revision owns this TOPS line, what precision and sparsity basis it uses, and how many GB/s the memory rate and bus width actually provide. Answer those, then apply two checks — bandwidth ÷ bytes per token and peak ops ÷ bandwidth — and most "more TOPS means faster inference" claims collapse without ever powering a board. Every figure here traces back to the official documents linked above and the local standard-library script output; real speed on your own board and model must be measured there.
