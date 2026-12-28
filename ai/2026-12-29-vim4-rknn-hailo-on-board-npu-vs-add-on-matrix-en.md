---
title: "VIM4 RKNN Hailo: On-Board NPU vs Add-On Matrix"
lang: en
slug: 2026-12-29-vim4-rknn-hailo-on-board-npu-vs-add-on-matrix-en
published: 2026-12-29
html_url: https://yaohehe.github.io/2026-12-29-vim4-rknn-hailo-on-board-npu-vs-add-on-matrix-en.html
kind: technical
tags: [single-board computer, NPU driver, edge inference]
has_affiliate_links: false
---

A single-board computer product page advertises "3.2 TOPS built-in NPU". You flash the current image, pull the SDK, follow the tutorial, and only then discover that your particular board has no NPU at all. That gap is not about inflated TOPS claims. Three earlier gates decide everything: whether the hardware revision and kernel match, which generation of driver stack compiles your model, and which bus carries the weights.

Our previous article used TOPS denominators and memory bandwidth to derive a decode ceiling and answer how to read the headline number. This one moves one layer earlier and asks whether the board can run anything at all, who compiles the model, and where the data travels. I read the Khadas, BeagleBoard, Rockchip and Hailo official pages line by line on the day of writing, then recomputed weight-transfer costs with Python 3.13.14 Decimal using published bus figures. No single-board hardware was available locally, so every rate here is an official number or an arithmetic derivation, not a hardware benchmark. This article contains no affiliate links.

*Five gates for on-board vs add-on accelerators · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Previous article answered throughput; this one answers feasibility

The division of labour matters so these pieces are not confused. The 12-28 article started from "how does 3.2 TOPS turn into tokens per second", with INT8 dense versus sparse arithmetic, memory bandwidth and arithmetic intensity as the core variables. That is a spec-interpretation and Roofline layer. Here the question moves ahead of deployment:

- **Board existence**: one product name can cover two hardware revisions, one with an NPU and one without; software detection beats the box label.
- **Driver and format gate**: Arm boards, Rockchip boards and add-on PCIe cards each use their own compiler and model format, with no cross-generation compatibility.
- **Interface and residency gate**: whether weights sit in board DDR, on an M.2 card, or cross USB on every inference determines if bus bandwidth is the real bottleneck.

The evidence boundary for each official source is listed below. Where an official page gives no number, this article marks it as unspecified rather than back-solving from a secondary summary.

| Official source | Status | What it proves | What it cannot prove |
|---|---|---|---|
| docs.khadas.com (VIM4 version ID, VIM3/VIM4 NPU SDK and applications) | 200 | Board revision, kernel branch, SDK tag, model format, compile location | No measured inference frame rate |
| khadas.com/vim4 and /vim3 product pages | 200 | CPU, memory clock and width, M.2 and KBI combo interface, board TOPS claims | No measured board throughput |
| beagleboard.org/boards/beagleplay | 200 | AM625 specs, GPU compute, onboard expansion list | USB version unspecified; no NPU |
| github.com/airockchip/rknn-toolkit2 and hailo.ai Hailo-8 | 200 | SDK version and Python matrix, chip list, Hailo-8 memory and power | No cross-board performance shootout |

## Gate one: board revision and kernel date precede any TOPS figure

Khadas documentation splits VIM4 into two versions explicitly: V12 has no NPU, while V13A and later are "New VIM4 with NPU". The difference is not just a board number — the CPU changes from A311D2 to A311D2-N0D (package C, new ISP core), and the CPU ID mark changes from 360b to 360c. Two Linux commands come straight from the official page:

```
grep -ohm1 360[b|c].* /proc/cpu*
cat /sys/devices/soc0/revision
```

A 360b reading means a VIM4 without NPU; 360c means New VIM4. The CPU Revision field reads 36:b and 36:c respectively. Khadas also notes that the CPU ID label sits at the centre of the chip top and may require removing the heatsink, which makes software detection the cheaper check. Both the VIM4 NPU SDK and NPU Applications pages open with the same sentence: "Only New VIM4 supports NPU".

After the hardware check comes a kernel-date gate. The current VIM4 NPU model conversion document targets ddk-3.4.7.7 and states, "If your kernel is older than 241129, please use branch npu-ddk-1.7.5.5." The applications page requires conversion tool tag ddk-3.4.7.7 or higher. In other words, an older kernel paired with the newest SDK sits outside the official support matrix even if the build appears to succeed.

| Board / revision | SoC and official compute claim | NPU presence | Key interface facts |
|---|---|---|---|
| VIM4 (V12) | A311D2 | None | NPU column says no in the official version table |
| New VIM4 (V13A+) | A311D2-N0D, 3.2 TOPS | Present; confirm 360c or 36:c | 8GB 64-bit 2016MHz LPDDR4X |
| VIM3 | A311D, 5.0 TOPS | Present | M.2 socket; KBI switches between PCIe and USB 3.0 |
| BeaglePlay | TI AM625, GPU >8 GFLOPs | No NPU listed in official specs | mikroBUS/Grove/QWIIC; USB version unspecified |

The BeaglePlay row deserves a note. Its official Chipset Features list ">8 GFLOPs" for a PowerVR Rogue AXE-1-16M GPU (OpenGL ES 3.1 / Vulkan 1.2), alongside a PRU subsystem up to 333MHz and a Cortex-M4F up to 400MHz. Board Features lists 2GB DDR4, 16GB eMMC, Gigabit Ethernet, HDMI and mikroBUS/Grove/QWIIC expansion — no NPU entry and no PCIe or M.2 slot. Reading a GPU's GFLOPs as an NPU's TOPS is one of the most common spec-layer mistakes.

## Gate two: model formats and driver stacks do not cross generations

Even within one vendor, two board generations do not share an NPU toolchain. VIM3 uses aml_npu_sdk plus the Acuity toolkit: the official Docker image is numbqq/npu-vim3, and conversion runs in three scripts. 0_import_model.sh accepts TensorFlow, Caffe, TensorFlow Lite, ONNX, Keras, PyTorch and Darknet; 1_quantize_model.sh supports int8, int16 and uint8; 2_export_case_code.sh requires a chip-specific optimize target — VIPNANOQI_PID0X88 for VIM3 and VIPNANOQI_PID0X99 for VIM3L. The same page states that all Linux code is now compiled locally on the device, host compilation is no longer supported, and linux_sdk has been completely removed.

VIM4 uses a different stack: the numbqq/npu-vim4 container, vim4_npu_sdk-ddk-3.4.7.7-250508.tgz and adla-toolkit-binary, producing .adla files, with example directories for Caffe, Darknet, MXNet, Paddle, Keras, PyTorch, TensorFlow, TFLite and ONNX. The applications page adds two constraints: Linux supports only OpenCV4, and the YOLO series demos run only under a desktop environment.

Other SoCs show the same fragmentation. The official airockchip/rknn-toolkit2 repository is at v2.5.0, supports Python 3.6 through 3.12, and lists RK3588, RK3576, RK3566/RK3568, RK3562, RV1103/RV1106, RV1103B/RV1106B, RV1126B and RK2118. Its README states that "RKNN-Toolkit2 is not compatible with RKNN-Toolkit" and directs RK1808, RV1109, RV1126 and RK3399Pro users to the older rknn-toolkit repositories; LLM deployment has a separate RKNN-LLM SDK. The v2.5.0 changelog also mentions fixes for dma-buf/fd and error-path memory leaks, confirming that NPU-to-host data movement goes through kernel dma-buf.

| Driver stack | Target chips / form factor | Model format and compiler | Official version or environment gate |
|---|---|---|---|
| Amlogic aml_npu_sdk | VIM3 / VIM3L on-board NPU | Acuity toolkit, export needs PID0X88 or PID0X99 | On-device compile only; linux_sdk removed |
| Amlogic adla-toolkit-binary | New VIM4 on-board NPU | Convert to .adla | Kernel 241129 boundary; demos need ddk-3.4.7.7+ |
| RKNN-Toolkit2 v2.5.0 | RK3588/RK3576/RK3568 and 8 series | PC converts to RKNN, board runs C/Python Runtime | Python 3.6–3.12; incompatible with v1 |
| Hailo AI Software Suite | Hailo-8 M.2 / PCIe card | Dataflow Compiler build, HailoRT runtime | TF/TFLite/Keras/PyTorch/ONNX, x86/ARM, Linux/Windows |

## Gate three: interface specification and weight residency

An interface is not just about physical fit; it is about where the weights live. An on-board NPU shares memory with the SoC: Khadas lists 8GB LPDDR4X at 2016MHz and 64-bit for VIM4, which gives 2016 MT/s times 8 bytes, or a 16.128 GB/s peak. VIM3 has an M.2 socket for SSDs and extension boards, while its combo interface switches between USB 3.0 and PCIe through the Khadas KBI — you cannot use both protocols at full rate at the same time.

An add-on card follows a different path. Hailo-8 is officially rated at up to 26 TOPS with typical power consumption of 2.5W, in M.2 and PCIe form factors, and its headline states "fully integrated on-chip memory — No External DRAM Required". Weights and intermediate data stay in memory on the card while the host sends input tensors and reads results over M.2/PCIe. Supported frameworks include TensorFlow, TensorFlow Lite, Keras, PyTorch and ONNX, host architectures x86 and ARM, and operating systems Linux and Windows.

Similar connectors do not imply equivalent interfaces. M.2 or PCIe cards require a matching board slot and host driver; USB add-ons put the whole protocol stack under the host USB controller. BeaglePlay's official board feature list has neither M.2/PCIe nor a USB version number, so the honest statement is that add-on interface support is unconfirmed on the official page, not that a particular rate can be assumed.

## I ran the official numbers: how long does one weight pass take?

The following is an arithmetic derivation I actually recomputed with CPython 3.13.14 Decimal, using only the official inputs above and explicitly stated model sizes. It is not a measured inference rate for any real model. The script is at tmp/w53-1229/interface_math.py and can be rerun verbatim.

Two independent sources agree on the bus side: Microsoft's official USB FAQ gives USB 3.0 up to 5 Gbps and USB 2.0 high speed at 480 Mbps, while TI's TUSB1310 USB 3.0 PHY data manual specifies 5.0 Gbps with 8b/10b encoding and a 16-bit PIPE bus at 250MHz. USB 3.0's theoretical payload ceiling is therefore 5 Gbps times 0.8 divided by 8, or 500 MB/s; the PIPE bus independently confirms it, 16 bits times 250 MHz divided by 8 equals 500 MB/s. That is 32.256 times smaller than VIM4's on-board 16.128 GB/s peak.

| Assumed weights | On-board 16.128 GB/s scan | USB 3.0 500 MB/s ceiling scan | USB 2.0 480 Mbps gross bound |
|---|---|---|---|
| 0.5B INT4, 0.25 GB | 15.50 ms | 500.00 ms | 4166.67 ms |
| 1B INT4, 0.50 GB | 31.00 ms | 1000.00 ms | 8333.33 ms |
| 3B INT8, 3.00 GB | 186.01 ms | 6000.00 ms | 50000.00 ms |

Adding arithmetic intensity sharpens the conclusion. To keep compute fed, each byte must participate in compute divided by bandwidth operations: VIM4 on-board 3.2 TOPS needs 198.41 OP/byte, matching the ridge point from the previous article. Put the same 3.2 TOPS NPU behind USB 3.0 and the requirement jumps to 6400 OP/byte; pair 26 TOPS with 500 MB/s and it reaches 52000 OP/byte. That does not prove USB is always slow — it proves that **when weights must cross USB on every inference, the interface starves the compute units before the TOPS rating matters**.

If weights are resident on the accelerator, only activation tensors cross the link. A 224×224×3 INT8 input frame is 150528 bytes, taking just 0.3011 ms at the 500 MB/s ceiling, while 0.50 GB of 1B INT4 weights is 3321.6 times larger. That is why Hailo-8 treats "no external DRAM" as a core design claim, and why TOPS plus connector name alone cannot tell you whether add-on is slower than on-board. The USB 2.0 column is a coarse 60 MB/s bound from 480 Mbps divided by 8; real protocol overhead makes it slower, so treat it as an order-of-magnitude reference only.

## Decision matrix for three approaches

| Dimension | On-board NPU (VIM3 / New VIM4 / RK3588) | M.2 or PCIe add-on (Hailo-8 class) | USB add-on |
|---|---|---|---|
| Compute claim | VIM3 5.0 / New VIM4 3.2 TOPS; RKNN platforms have no single shared figure | Hailo-8 up to 26 TOPS, 2.5W typical | Comes from the add-on card; host USB adds no compute |
| Driver entry | Board SDK and kernel driver; VIM4 kernel 241129 boundary; RKNN kernel driver | Hailo Dataflow Compiler and HailoRT | Requires host OS and USB runtime support |
| Model format | .adla, Acuity PID export, RKNN — mutually incompatible | Dataflow compiled binary | Depends on the card ecosystem |
| Data path | Shares board DDR (VIM4 16.128 GB/s peak) | M.2/PCIe; weights can reside in card on-chip memory | USB 3.0 500 MB/s theoretical bound or slower USB 2.0 |
| Main failure mode | Wrong board revision, kernel/SDK mismatch, wrong PID | No matching slot or unsupported host OS | Plugged into USB 2.0, or weights not resident |

## Troubleshooting: four failure conditions written explicitly in official docs

All four items below are documented failure conditions or hard constraints quoted from official documentation, not crash logs reproduced on local hardware. Each includes how to determine whether it applies and what to do next.

**Error one: "Only New VIM4 supports NPU"**

It opens both the VIM4 NPU SDK and NPU Applications pages. V12 boards with A311D2 have no NPU; only V13A and later A311D2-N0D boards do. Run grep -ohm1 360[b|c].* /proc/cpu* and cat /sys/devices/soc0/revision first. Continue only on 360c or 36:c; stop on 360b or 36:b instead of reflashing repeatedly.

**Error two: "If your kernel is older than 241129, please use branch npu-ddk-1.7.5.5."**

Verbatim from the VIM4 NPU model conversion document. The newer ddk-3.4.7.7 converter does not match an older kernel, while the demo applications require ddk-3.4.7.7 or higher. Check the kernel date first and switch older systems to the npu-ddk-1.7.5.5 branch; to run the newer demos, upgrade the kernel to a matching build before aligning the tool version.

**Error three: "RKNN-Toolkit2 is not compatible with RKNN-Toolkit"**

From the Notes section of airockchip/rknn-toolkit2 README. RK1808, RV1109, RV1126 and RK3399Pro remain in the older rknn-toolkit repositories, so deploying a model converted by v2.5.0 directly onto those chips fails. Select the stack by chip family: Toolkit2 v2.5.0 (Python 3.6–3.12) for newer platforms, v1 repositories for legacy chips, and RKNN-LLM for large-language-model deployment.

**Error four: "host compilation is no longer supported. Therefore, the contents of linux_sdk have been completely removed."**

From the SDK Structure section of the VIM3 NPU SDK document. Following an old tutorial to find linux_sdk for x86 cross-compilation now fails because the directory is gone. Convert models inside the official numbqq/npu-vim3 Docker container with acuity-toolkit, compile applications locally on the board, and set VIPNANOQI_PID0X88 for VIM3 or VIPNANOQI_PID0X99 for VIM3L when exporting.

Two additional environment limits come from the same official pages: VIM4 NPU applications state Linux "Only supports OpenCV4" and "Yolo series only support running under the desktop environment", so minimal headless images will miss dependencies for those demos.

## Four questions before buying a board

Four answerable questions are more useful than comparing TOPS first:

- **Hardware**: is the CPU ID 360b or 360c, and Revision 36:b or 36:c? Only the latter VIM4 revision has an NPU.
- **Kernel and tool**: is the kernel dated at least 241129, and is the SDK tag ddk-3.4.7.7 or npu-ddk-1.7.5.5? The two must be paired.
- **Model format**: does the target need .adla, an Acuity PID export, or RKNN? Cross-generation outputs from the same vendor are not interchangeable; check whether conversion runs in Docker, on the board, or on a PC.
- **Interface and residency**: does the board expose M.2 or PCIe, which side is KBI switched to, and is USB 3.0 or 2.0? Do weights reside in accelerator on-chip memory, or move from host DDR on every inference?

## Evidence boundary and source list

Every primary source below was opened and checked against its body text on 2026-12-29:

- https://docs.khadas.com/products/sbc/vim4/configurations/identify-version (200): V12 / V13A, A311D2-N0D, 360b/360c, both detection commands.
- https://docs.khadas.com/products/sbc/vim4/npu/npu-sdk and /products/sbc/vim4/npu/npu-applications (200): "Only New VIM4 supports NPU", kernel 241129 boundary, .adla, OpenCV4 and desktop-environment limits.
- https://docs.khadas.com/products/sbc/vim3/npu/npu-sdk (200): three Acuity scripts, PID0X88/PID0X99, linux_sdk removal.
- https://www.khadas.com/vim4 and https://www.khadas.com/vim3 (200): 8GB 2016MHz 64-bit LPDDR4X, M.2, KBI combo interface, A311D 5.0 TOPS.
- https://www.beagleboard.org/boards/beagleplay (200): AM625, GPU >8 GFLOPs, board expansion ports, no NPU/PCIe/M.2 entry.
- https://github.com/airockchip/rknn-toolkit2 (raw README 200): v2.5.0, Python 3.6–3.12, chip list and v1 incompatibility.
- https://hailo.ai/products/ai-accelerators/hailo-8-ai-accelerator/ (200): 26 TOPS, 2.5W typical, on-chip memory with no external DRAM, M.2/PCIe, framework and OS support.
- https://learn.microsoft.com/en-us/windows-hardware/drivers/usbcon/usb-faq--introductory-level (200) and https://www.ti.com/lit/ds/symlink/tusb1310.pdf (200): USB 3.0 5 Gbps, USB 2.0 480 Mbps, 8b/10b, PIPE 16-bit × 250MHz.

Two boundaries are worth stating. First, Coral's product pages redirect on this machine to a domain that cannot be reached, so no Coral model-specific TOPS or interface claims are used here. Second, board bandwidth and USB payload rates are official figures or theoretical bus ceilings, and the weight-transfer table is an arithmetic derivation, not measured inference latency on any board. For the full TOPS-denominator and decode-ceiling derivation, see the preceding single-board-computer article.

## FAQ

**Q:** The VIM4 product page says 3.2 TOPS, so why does my board show no NPU?

**A:** Only New VIM4 (V13A and later, A311D2-N0D) includes an NPU; V12 boards with A311D2 do not. Run grep -ohm1 360[b|c].* /proc/cpu* and check for 360c, or cat /sys/devices/soc0/revision and check for 36:c. A 360b or 36:b result means no NPU.

**Q:** Can VIM3 use its M.2 socket and USB 3.0 at full speed simultaneously?

**A:** The official product page describes USB 3.0 and PCIe as a combo interface switched through Khadas KBI, so they are alternatives; the M.2 socket is separately described for SSDs and extension boards. Concurrent behaviour depends on the specific carrier board and should be checked against its official documentation rather than inferred here.

**Q:** Is an external M.2 accelerator always slower than an on-board NPU?

**A:** Not necessarily. Hailo-8 pairs 26 TOPS with on-chip memory and no external DRAM; when weights stay resident on the card, the host sends only inputs and outputs over M.2/PCIe. By the arithmetic derivation above, one 224×224×3 INT8 frame is just 0.3011 ms at the 500 MB/s USB 3.0 ceiling. The real question is whether weights must be streamed from the host on every inference, and whether the driver stack supports your board and OS.

**Q:** Can RKNN-Toolkit2 v2.5.0 deploy directly to RK3399Pro?

**A:** No. The official README directs RK3399Pro, RK1808, RV1109 and RV1126 to the older rknn-toolkit repositories and states that Toolkit2 is incompatible with Toolkit. The v2.5.0 supported list starts with the RK3562/RK3566/RK3568 families.

## Related reading and conclusion

- [What 3.2 TOPS on a Single-Board Computer Actually Means: VIM4 Conflicts and the Decode Ceiling](https://yaohehe.github.io/2026-12-28-reading-32-tops-on-a-board-bandwidth-ceiling-math-en.html)
- [What the NPU Column on an AI Mini PC Does Not Buy You](https://yaohehe.github.io/2026-12-02-2026-ai-mini-pcs-what-the-npu-column-does-not-buy-en.html)
- [Four Sources of an ONNX Input and Output Signature](https://yaohehe.github.io/2026-11-29-onnx-signature-graphinput-initializer-opset-en.html)
- [SBC Showdown for Programmers: Raspberry Pi 5 vs Orange Pi 5 vs Radxa Rock 5](https://yaohehe.github.io/2026-10-02-2026-sbc-showdown-for-programmers-raspberry-pi-5-v-en.html)

The TOPS number is an outcome, not a starting point. Identify the board revision with official commands, align the kernel, SDK branch and model format, and only then evaluate the interface and weight residency. Miss any of those gates and no amount of advertised TOPS turns into inference speed.
