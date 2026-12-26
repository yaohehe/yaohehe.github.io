---
title: "2026 AI Mini PCs: What the NPU Column Does Not Buy"
lang: en
slug: 2026-12-02-2026-ai-mini-pcs-what-the-npu-column-does-not-buy-en
published: 2026-12-02
html_url: https://yaohehe.github.io/2026-12-02-2026-ai-mini-pcs-what-the-npu-column-does-not-buy-en.html
kind: affiliate
tags: [mini pc, ai pc, amazon buying guide]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-12-02-2026-ai-mini-pc-npu.html
---

The usual move when you want to run an 8B model on the desk is to open a product page and look for the compute line. Seeing "86 TOPS" it feels settled. Scroll a little further and the same processor turns out to carry a second number on the vendor's own spec page: 55.

Both figures are printed by AMD. One row reads Overall TOPS up to 86 TOPS. Two rows down, NPU TOPS reads up to 55 TOPS. That is a 31 TOPS spread, and the listing's bullet points quote the larger one. The previous generation, the HX 370, has the same shape: 80 overall, 50 NPU.

This article looks at four machines that were actually in stock, their official spec pages, and the buy-box prices on the day of writing. The question is narrow: what can the TOPS column decide for you, and what can it not.

Disclosure: this post contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links. If you buy through them the site earns a small commission at no extra cost to you. Prices and stock were read from the buy box on 2 December 2026 and will move. My network egress is in mainland China, so a few listings showed as unavailable; included here are the machines that returned a live quote that day.

*Article outline · auto-generated from section headings*

## One machine, two TOPS figures

AMD splits AI throughput into two adjacent rows on its processor pages.

For the HX 470, Overall TOPS is up to 86 TOPS and NPU TOPS is up to 55 TOPS. For the HX 370, overall is 80 and NPU is 50. The two rows mean different things. NPU TOPS counts the dedicated neural accelerator alone. Overall TOPS folds in a contribution from the CPU vector units and the integrated GPU, which makes it a whole-platform figure.

The problem is that buyers are handed one number. The AI X1 Pro-470 listing says, word for word, "delivers local AI performance of up to 86 TOPS." That is the overall row. The page never mentions 55. So the same machine is 55 on the spec sheet and 86 in the marketing copy.

The practical consequence for shopping: comparing TOPS across different pages is meaningless. You may be comparing one machine's overall figure against another machine's NPU figure. Before any comparison, confirm which row you are reading. The gap between those two rows is 30 and 31 TOPS on these chips, six times larger than the real 5 TOPS step from the 370 to the 470.

## TL;DR: pick by what you intend to run

Office work, light editing, no local models: GMKtec Nucbox M2 Pro S at $499.99. It is cheap because the chip is 11th gen. The listing contains no mention of an NPU or TOPS, the memory is DDR4 with no speed stated, and the M.2 slot is PCIe 3.0. The savings cover a 32GB memory kit.

Running 8B-class local models and planning to add memory yourself: MINISFORUM UM870 Slim at $695.00. Two DDR5 SO-DIMM slots and two M.2 2280 PCIe 4.0 positions make it the cheapest of the four to expand. The trade-offs are no OCuLink, WiFi 6E instead of 7, and an official AMD spec page for its 8745H that returned 404 when I fetched it.

You want an NPU and an external-GPU path: MINISFORUM AI X1 Pro-370 at $1,099.00. NPU 50 TOPS, OCuLink at PCIe 4.0 x4, 32GB standard, two slots.

Unless you have a specific use for those 5 TOPS, there is no reason to pay $220 for the "470" suffix. The 370 with the same chassis and the same 32GB is $1,099; the 470 is $1,319; both run DDR5-5600 in sockets, so the bandwidth is identical.

## The four, by their official numbers

| Machine | Buy-box price | Processor | NPU TOPS | Memory | Drive bays | Video out |
|---|---|---|---|---|---|---|
| GMKtec Nucbox M2 Pro S | $499.99 | Core i7-1185G7 | Not stated | 16GB DDR4, speed not stated, to 64GB | 1x M.2 2280 PCIe 3.0 + 1x M.2 2242 | 2x HDMI + 1x USB-C |
| MINISFORUM UM870 Slim | $695.00 | Ryzen 7 8745H | Not stated | 16GB DDR5 SO-DIMM, to 96GB | 2x M.2 2280 PCIe 4.0 | HDMI + DP + 1x USB4 |
| MINISFORUM AI X1 Pro-370 | $1,099.00 | Ryzen AI 9 HX 370 | 50 (overall 80) | 32GB DDR5 SO-DIMM, to 96GB | 512GB + 2 more PCIe 4.0 positions | HDMI + DP + 2x USB4 |
| MINISFORUM AI X1 Pro-470 | $1,319.00 | Ryzen AI 9 HX 470 | 55 (overall 86) | 32GB DDR5 SO-DIMM, to 128GB | 1TB, three M.2 positions, 12TB total | HDMI + DP + 2x USB4 |

The two "not stated" cells are not gaps in my notes. GMKtec's six bullet points never use the words NPU or TOPS. UM870 Slim's five bullet points do not either. When a vendor declines to publish a figure, a number someone else derived for them cannot be presented as an official specification.

## GMKtec Nucbox M2 Pro S: $499.99, and no NPU row at all

The processor is an 11th-gen Core i7-1185G7, four cores and eight threads, rated to 4.8 GHz, with Iris Xe graphics at 96EU. Memory is 16GB DDR4 across two SO-DIMM slots, listed as expandable to 64GB. Storage is a 1TB M.2 2280 NVMe drive on a PCIe 3.0 interface, plus one M.2 2242 position. Video out is two HDMI ports and one USB-C, all at 4K 60Hz. Networking is a 2.5GbE port, WiFi 6 and Bluetooth 5.2. Current pricing is on [the product page](https://www.amazon.com/dp/B0C96FR8YC?tag=techpassive-20).

*GMKtec Nucbox M2 Pro S official product image, unit · Image source: official product page / brand media*

*GMKtec Nucbox M2 Pro S official product image, front ports · Image source: official product page / brand media*

*GMKtec Nucbox M2 Pro S official product image, rear ports · Image source: official product page / brand media*

*GMKtec Nucbox M2 Pro S official product image, internal layout · Image source: official product page / brand media*

*GMKtec Nucbox M2 Pro S official product image, size comparison · Image source: official product page / brand media*

*GMKtec Nucbox M2 Pro S official product image, memory slots · Image source: official product page / brand media*

*GMKtec Nucbox M2 Pro S official product image, multi-display setup · Image source: official product page / brand media*

*GMKtec Nucbox M2 Pro S official product image, box contents · Image source: official product page / brand media*

The drawbacks deserve their own paragraph. To start with, memory is listed as DDR4 with no speed given. Of the four machines here, this is the one where even the number after the memory generation is missing, so you cannot compute its bandwidth from the page. Second, the NVMe slot is PCIe 3.0 while several machines at this price are on 4.0, which halves sequential throughput and is noticeable when installing an OS or copying large files. Third, there is no USB4, no Thunderbolt and no OCuLink, so the external-GPU route is closed. Fourth, the warranty text reads "Starting from October 2026, GMKtec provides a 3-year warranty" -- the start date is written as a forward-looking month, so confirm your own start date on the page before ordering.

## MINISFORUM UM870 Slim: $695 buys sockets, not an NPU

Inside is a Ryzen 7 8745H: eight cores, sixteen threads, up to 4.9 GHz, 16MB of L3, with a Radeon 780M at 12CU and 2600 MHz. Memory is 16GB DDR5 in two SO-DIMM slots, listed as expandable to 96GB. There are two M.2 2280 PCIe 4.0 positions with a stated 4TB total. Ports are one USB4 with Alt PD and 65W reverse power, one HDMI 2.1, one DP 1.4, one 2.5G Ethernet, two USB 3.2 Gen2 Type-A and two USB 2.0. Wireless is WiFi 6E with Bluetooth 5.3. You can [check the listing here](https://www.amazon.com/dp/B0FQTH6JR4?tag=techpassive-20).

*MINISFORUM UM870 Slim official product image, front · Image source: official product page / brand media*

*MINISFORUM UM870 Slim official product image, angled view · Image source: official product page / brand media*

*MINISFORUM UM870 Slim official product image, port layout · Image source: official product page / brand media*

*MINISFORUM UM870 Slim official product image, dual slots inside · Image source: official product page / brand media*

*MINISFORUM UM870 Slim official product image, triple display · Image source: official product page / brand media*

*MINISFORUM UM870 Slim official product image, cooling assembly · Image source: official product page / brand media*

*MINISFORUM UM870 Slim official product image, size comparison · Image source: official product page / brand media*

*MINISFORUM UM870 Slim official product image, desk setup · Image source: official product page / brand media*

The real issue with this machine is the model number. When I fetched AMD's spec page for the Ryzen 7 8745H, it returned 404. The page for the 8845HS, one digit away in the same generation, is live and lists NPU up to 16 TOPS with overall up to 38 TOPS. So whether the 8745H carries an NPU, and how much throughput it has, cannot be checked against any retail-facing official page, and MINISFORUM's copy says nothing either way. At this tier you cannot learn from any official source whether you are paying for AI hardware.

The second issue is WiFi 6E. WiFi 7 machines already appear at this price, and 6E reaches 6 GHz but lacks MLO and the 320 MHz channel, which matters for wireless streaming or large file sync. Third, there is a single USB4 port, which runs short if you want two 4K displays and an external drive at the same time. Fourth, the 16GB starting point has to become 32GB before 8B-class models are comfortable, and that cost belongs in the total.

## AI X1 Pro-370: $1,099, and the NPU is 50, not 80

The chip is a Ryzen AI 9 HX 370, twelve cores and twenty-four threads, up to 5.1 GHz, with a Radeon 890M at 16CU. AMD's page gives NPU up to 50 TOPS and overall up to 80 TOPS, with official memory support for DDR5-5600 and LPDDR5X-8000 across two channels and a 256GB maximum. This machine ships 32GB of DDR5 in two SO-DIMM slots, listed as expandable to 96GB, with a 512GB M.2 2280 PCIe 4.0 drive. Ports are generous: HDMI 2.1, DP 2.0, two USB4, dual 2.5GbE, WiFi 7, Bluetooth 5.4 and OCuLink. Current pricing is on [this listing](https://www.amazon.com/dp/B0GPX4TVNW?tag=techpassive-20).

*MINISFORUM AI X1 Pro-370 official product image, unit · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-370 official product image, front ports · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-370 official product image, rear ports · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-370 official product image, OCuLink connector · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-370 official product image, three drive bays · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-370 official product image, quad display · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-370 official product image, airflow path · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-370 official product image, desk setup · Image source: official product page / brand media*

Three flaws are worth separating out. The drive starts at 512GB, and while the page says two more PCIe 4.0 positions can take the total to 4TB, those slots are empty and the drives are extra. Second, the page says "dual SO-DIMM slot, up to 96GB" while the 470 in the same chassis says "up to 128 GB" -- two listings for one machine with two different ceilings, which I take apart further down. Third, this chip officially supports LPDDR5X-8000, but this machine uses socketed memory and lands on DDR5-5600, so the soldered 128 GB/s path is not available to you.

## AI X1 Pro-470: $220 more, 5 TOPS more

Same chassis, same 890M, with a Ryzen AI 9 HX 470: still twelve cores and twenty-four threads, boost raised from 5.1 GHz to 5.2 GHz. AMD's two rows read NPU up to 55 TOPS and overall up to 86 TOPS, with official memory support for DDR5-5600 and LPDDR5X-8533. This unit has 32GB of DDR5 and a 1TB PCIe 4.0 drive, with the page claiming 128GB of memory and three M.2 positions totalling 12TB. Ports match the 370: HDMI 2.1, DP 2.0, two USB4, dual 2.5GbE, WiFi 7 and OCuLink. Pricing is on [this page](https://www.amazon.com/dp/B0GL2PPG67?tag=techpassive-20).

*MINISFORUM AI X1 Pro-470 official product image, unit · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-470 official product image, front view · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-470 official product image, rear ports · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-470 official product image, multi-display · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-470 official product image, internal layout · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-470 official product image, phase-change cooling · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-470 official product image, size comparison · Image source: official product page / brand media*

*MINISFORUM AI X1 Pro-470 official product image, desk setup · Image source: official product page / brand media*

Its problem is that the "470" suffix costs $220. Against the $1,099 370: same 32GB, same two USB4 ports, same OCuLink, same 890M, with storage going from 512GB to 1TB. What genuinely changes is 5 TOPS of NPU and 100 MHz of boost clock. The second issue is the framing: the bullet says "up to 86 TOPS," which is the overall row, while the NPU row reads 55 and goes unmentioned. Third, the chip supports LPDDR5X-8533 officially, but this machine is socketed DDR5-5600, so the extra 533 MT/s never reaches you.

## One chassis, two listings, two sets of ceilings

This deserves a section of its own, because it decides how much memory you can add later.

The 370 page states 32GB of DDR5 preinstalled, dual SO-DIMM slots, expandable to 96GB, plus a 512GB M.2 2280 PCIe 4.0 drive expandable to 4TB with two further PCIe 4.0 positions.

The 470 page states support for up to 128GB of DDR5 and three M.2 positions totalling up to 12TB.

Same chassis, same generation of memory controller, and two pages that disagree on both the memory ceiling (96GB versus 128GB) and the storage total (4TB versus 12TB). The 370's text also keeps a grammatical stub -- "There two more PCIe4.0 SSD slots" -- which suggests it was hand-written and never proofread against the other. Trust the page for the unit you actually buy, not the sibling listing.

This kind of mismatch is common on affiliate-driven listings. The one reliable method is to copy out every sentence on the page that mentions capacity and check whether they contradict each other. When they do, assume the conservative number.

## The bandwidth arithmetic: 50 TOPS will not make your model 50x faster

Back to the opening question. Why more TOPS does not necessarily mean a faster model.

During autoregressive generation, producing each token requires reading the entire set of model weights out of memory once. So the ceiling on speed is roughly memory bandwidth divided by model size. Both X1 Pro units run DDR5-5600 in two channels: 5600 MT/s times 8 bytes times two channels equals 89.6 GB/s.

An 8B model quantised to 4 bits is about 4.9GB, and 89.6 divided by 4.9 is roughly 18.3. That is the theoretical ceiling; at a realistic sixty percent efficiency you land near 11 tokens per second. Swap in the 470 and the memory is still DDR5-5600, so not one byte of that number changes, because the bottleneck sits in data movement, not in multiply-accumulate.

The NPU's 50 TOPS is an int8 peak figure measuring matrix throughput. It is not the same bottleneck as reading every weight once per token. There are three ways to actually go faster: shrink the model, raise the bandwidth (soldered LPDDR5X designs reach beyond 120 GB/s), or add a discrete GPU. Paying for a suffix is not one of them.

One more layer gets missed: an NPU does not run anything the moment you plug it in. The model has to pass through the vendor's runtime and format conversion, and the quantisation scheme has to match, so what you can run depends on how far the software stack supports it. That is the same class of problem as ONNX graphs behaving differently under different opsets, which is [covered in this piece on opset and ir_version](https://yaohehe.github.io/2026-11-30-one-onnx-three-numbers-ir_version-opset-runtime-en.html); if the export-stage loss of signatures is what you care about, [this one on signatures and initializers](https://yaohehe.github.io/2026-11-29-onnx-signature-graphinput-initializer-opset-en.html) goes deeper.

## How to choose

No local models, just office work, video and light editing: the $499.99 unit is enough, and the saved budget is better spent on 32GB of memory. Its weak points are PCIe 3.0 and the absence of USB4, which become daily friction if you want two 4K displays and large file copies at once.

Running 8B-class models and planning to upgrade yourself: the UM870 Slim at $695 is the strongest expansion value of the four, with two sockets and two M.2 positions, so memory and storage grow without replacing the box. The conditions are WiFi 6E and a vendor that publishes no NPU number.

You want the NPU, the OCuLink port, and no fiddling: the AI X1 Pro-370 at $1,099 is the sensible landing point. Its 50 TOPS can be verified on an official page, OCuLink opens an external-GPU path, and dual USB4 with dual 2.5GbE is all present.

As for the 470, it earns its price when your software stack needs those 5 TOPS or that 100 MHz. Otherwise the same money spent on memory up to 96GB changes the experience far more.

If what you actually need is a low-power always-on box rather than a compute box for models, this class of machine may be the wrong direction from the start. Single-board computers have a completely different power and price structure, and [this five-board comparison](https://yaohehe.github.io/2026-10-02-2026-sbc-showdown-for-programmers-raspberry-pi-5-v-en.html) is a reasonable place to work out which side you are on.

## FAQ

**Q: Can an NPU run GGUF models directly?**

**A:** Not directly. An NPU needs the vendor's runtime and operator support, and the model has to be converted into a format it accepts with matching quantisation; the GGUF ecosystem mainly targets CPU and GPU backends. Before buying, confirm that the inference framework you use has an NPU backend on that platform, or those 50 TOPS stay decorative.

**Q: How large a model will 32GB hold?**

**A:** An 8B model at 4-bit quantisation is about 4.9GB, which 32GB handles with room to spare. A 30B model at 4-bit is roughly 18GB, so 32GB fits it but without much headroom once the OS and shared graphics memory take their share. The binding limit on speed is the 89.6 GB/s of bandwidth, not the capacity.

**Q: Can these machines drive an external GPU?**

**A:** Both AI X1 Pro units have OCuLink at PCIe 4.0 x4, rated 64G by the vendor. The UM870 Slim and the GMKtec unit do not. OCuLink also needs an external dock and its own power supply, so budget for that and for desk space rather than assuming it is plug and play.

**Q: The listing says 86 TOPS and the spec page says 55. Which one is real?**

**A:** Both are official, they just measure differently. The 86 is the overall figure, which folds in contributions from the CPU and integrated GPU; the 55 is the NPU alone. Both rows sit on the same page, and the marketing copy quotes the larger one. When comparing machines, read the same row across all of them.

## Bottom line

Put these four side by side and the price spans 2.6x from $499.99 to $1,319, yet the bandwidth line that governs local model speed stops moving after $695. The TOPS column moves a great deal, from absent to 55, but it does not govern how long you wait.

Invert the usual order: fix the model size up front, compute the bandwidth you need, and look at the NPU column last. Followed that way, the $1,099 370 is the more defensible landing point, and the $1,319 470 needs a specific reason from you.
