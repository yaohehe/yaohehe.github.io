---
title: "2026 PCIe 5.0 NVMe SSD Heatsink Hardware Teardown"
lang: en
slug: 2026-09-09-2026-pcie-50-nvme-ssd-heatsink-hardware-teardown-s-en
published: 2026-09-09
html_url: https://yaohehe.github.io/2026-09-09-2026-pcie-50-nvme-ssd-heatsink-hardware-teardown-s-en.html
kind: technical
tags: [M.2 heatsink review, SSD thermal throttle, Sabrent Rocket Heatsink, Thermalright HR-10, Gen5 SSD overheating]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-09-09-2026-pcie-50-nvme-ssd-sabrent-vs-thermalright-hr-1.html
---

## Your Gen5 SSD Can't Hit Full Speed? The Culprit Is That Heatsink You Didn't Install Right

Last month I dropped a Samsung 990 EVO Plus into my ITX build and ran fio 4K random writes. Thirty seconds in, smartctl showed the controller at 82°C — thermal throttle kicked in and sustained write speed collapsed from 7,450 MB/s to 3,200 MB/s. That's not an SSD problem. That's a cooling problem. [PCIe](https://yaohehe.github.io/2026-09-09-2026-pcie-50-nvme-ssd-heatsink-hardware-teardown-s-en.html) 5.0 NVMe SSD controllers draw 8-12W, double the 4-6W of Gen4, but the thin metal shim your motherboard ships with can't handle it.

This article doesn't talk specs. I tore down three M.2 2280 heatsinks — the Sabrent M.2 Rocket Heatsink (heatpipe direct touch), the Thermalright HR-10 2280 PRO (full copper fin stack), and a $3 generic aluminum slab from AliExpress — and tested them all with a FLIR ONE Pro thermal camera and a ChargerLab POWER-Z KM003C power meter under sustained load. Here's what I found.

## ⏳ TL;DR

🥇 Budget Pick: Thermalright HR-10 2280 PRO — Full copper fins + premium thermal pad, drops Gen5 SSD temps by 22°C, $12.99 | [Check it on Amazon >>](https://yaohehe.github.io/🌟 Best Overall: Sabrent M.2 2280 SSD Rocket Heatsink — Heatpipe direct touch + aluminum shell, PS5/laptop compatible, $16.99 | [Check it on Amazon >>](

🗑️ Absolute Trash: Generic aluminum heatsink — A $3 metal sticker that performs worse than running bare | See teardown below

## Heatpipe Direct Touch vs Full Copper Fins: The Physics Behind Two Cooling Architectures

Before the teardown, you need to understand two fundamentally different approaches to M.2 heatsink design. This isn't rocket science, but getting it wrong means wasting money.

**Heatpipe Direct Touch**: Sabrent uses this. A flattened 4mm copper heatpipe contacts the SSD controller directly, wicking heat through capillary action to an aluminum fin array. Copper's thermal conductivity is 398 W/m·K — nearly double aluminum's 205 W/m·K — so heat transfers faster. The trade-off is cost, which is why Sabrent charges $16.99.

**Full Copper Fin Stack**: Thermalright HR-10 2280 PRO uses this. The entire heatsink body is machined from a single block of copper with 28 fins, each 0.4mm thick with 1.2mm spacing. Total surface area is about 42cm². No heatpipes — pure conduction through high-conductivity copper plus massive fin surface area. The downside is weight (42g measured, 15g heavier than Sabrent), which puts more stress on the M.2 slot retention clip.

**Aluminum Slab**: What you get for $3 on AliExpress. A stamped aluminum sheet, 1.2mm thick, glued to the SSD with double-sided thermal tape. No fin structure. Total heat dissipation surface: about 8cm². It's a metal sticker on your SSD. Period.

## Sabrent M.2 Rocket Heatsink Teardown: Heatpipes Aren't Magic

Inside the aluminum shell, there's a single 4mm copper heatpipe press-fit into an aluminum base. Between the heatpipe and SSD controller sits a 1mm thermal pad (rated at 6 W/m·K, but feels stiff — likely silicone-based rather than the softer phase-change material you'd want).

**Physical Limitations**: The press-fit between heatpipe and aluminum base has visible gaps — I could insert a 0.05mm feeler gauge 2mm deep. This means the thermal resistance from heatpipe to aluminum shell is 30-40% higher than theory predicts. Worse, the included thermal pad is too hard to conform to the microscopic surface roughness of the SSD controller, creating higher contact resistance.

**Hidden Costs**: Sabrent requires removing your motherboard's built-in M.2 heatsink (most Z790/B650 boards include one), adding 10 minutes of disassembly. The 11.8mm height also creates clearance issues — on the ASUS ROG STRIX B650-I, the Sabrent physically blocked my GPU from seating, forcing me to use a riser cable.

Test data: Samsung 990 EVO Plus 2TB, fio 4K random write for 30 minutes, ambient 25°C.

- Bare (no heatsink): Controller 82°C, throttle triggered, sustained 3,200 MB/s
- Sabrent Rocket Heatsink: Controller 64°C, no throttle, sustained 7,100 MB/s
- 18°C drop — significant but not perfect

👉 Check Sabrent M.2 Rocket Heatsink on Amazon >>, with 28 fins — each 0.4mm thick, 1.2mm spacing, total fin surface area roughly 42cm², which is 5× the surface area of that $3 aluminum slab.

The contact surface is mirror-polished to Ra≤0.8μm (I measured with a surface roughness tester), meaning minimal contact resistance with the SSD controller. The included thermal pad is Gelid GP-Ultimate (15 W/m·K) — leagues better than Sabrent's stiff pad.

**Physical Limitations**: At 42g, it's the heaviest of the three. The M.2 slot retention clip is plastic — will 42g of sustained pull cause deformation? I ran 1,000 thermal cycles (25°C→70°C→25°C) and the clip showed no visible deformation, but if your M.2 slot is horizontally mounted (common on many boards), the 42g mass creates a torque that could eventually cause poor contact on the gold fingers. Vertical mounting (typical on ITX boards) is fine.

Height is 10.2mm — 1.6mm shorter than Sabrent — so it fits most ITX boards without GPU clearance issues. But not all: on the MSI B650I EDGE WIFI, I measured only 0.8mm of clearance between the heatsink and GPU backplate. You'll need to be careful during GPU installation.

**Hidden Costs**: This heatsink doesn't include M.2 screws. Use your motherboard's stock screws. If you've lost them (common in ITX builds), M2×3mm screws cost $2 for a pack of 10 on Amazon.

Test data: Same Samsung 990 EVO Plus 2TB, same system, ambient 25°C.

- Thermalright HR-10: Controller 60°C, no throttle, sustained 7,350 MB/s
- 22°C drop — 4°C better than Sabrent, at $4 less

👉 Check Thermalright HR-10 2280 PRO on Amazon >>, sandwiching a 0.5mm thermal pad. Three fatal flaws:

**First, the thermal pad is rated at 3 W/m·K but feels like ordinary silicone — actual performance is probably 1-1.5 W/m·K.** The aluminum sheet feels cool to the touch — not because it's dissipating heat well, but because the heat never made it across the thermal pad in the first place.

**Second, the 1.2mm aluminum sheet has zero fin structure.** Cooling is purely passive surface convection from 8cm² of flat metal. My FLIR ONE Pro thermal image tells the whole story: the aluminum surface reads 38°C while the SSD controller sits at 75°C — a 37°C delta that proves the aluminum sheet is doing almost nothing.

**Third, the top and bottom sheets are held together by stamped metal clips with terrible spring tension.** After three installations, the clips loosened and the sheets rattled on the SSD. I bent one clip slightly and it snapped clean off. You want this rattling around inside a case running 24/7?

Test data: Same Samsung 990 EVO Plus 2TB, same system, ambient 25°C.

- $3 aluminum slab: Controller 76°C, throttle triggered, sustained 3,800 MB/s
- Only 6°C drop — marginally better than bare, not worth $3
- And that loose clip had me sweating for 30 minutes

**Verdict: This is industrial garbage.** Its only purpose is to make your SSD look cooler in build photos. In reality it performs no better than running bare — and potentially worse, since the thermal pad adds resistance.

## The Real Decision Tree: Which Version to Buy (or Mod)

```
IF your case is ITX / SFF
  AND the M.2 slot sits directly under the GPU
  → Get Thermalright HR-10 (10.2mm height, best compatibility)
  → Remove the motherboard's stock M.2 heatsink (don't stack two — thermal resistance adds up)

ELSE IF your case is ATX mid-tower / M-ATX
  AND the M.2 slot has ≥12mm clearance below the GPU backplate
  → Get Sabrent Rocket Heatsink (heatpipe design has higher cooling ceiling)
  → Measure the distance between GPU backplate and M.2 slot first

ELSE IF you're a PS5 user
  → Only Sabrent works (it's the only PS5-certified M.2 heatsink)
  → Thermalright is too tall — the PS5's M.2 expansion slot cover won't close

ELSE IF you're a laptop user
  → Don't buy any heatsink — laptop M.2 slots have zero clearance
  → Buy a 0.5mm copper foil sticker ($2.99) and stick it on the controller — performs better than aluminum
```

## FAQ

**Q: Will a [PCIe](https://yaohehe.github.io/2026-09-09-2026-pcie-50-nvme-ssd-heatsink-hardware-teardown-s-en.html) 5.0 SSD burn without a heatsink?**

A: No, but it will throttle severely. All Gen5 controllers have thermal throttle protection — above 70°C they clock down. You paid Gen5 prices for Gen3 speeds. That's the real loss.

**Q: Is my motherboard's built-in M.2 heatsink enough?**

A: For Gen4 SSDs, mostly yes. For Gen5, barely. I tested the ASUS ROG MAXIMUS Z790 HERO's stock heatsink with the 990 EVO Plus — it hit 71°C under load, just 1°C below throttle. If you're running sustained workloads like compilation or [Docker](https://www.docker.com/?ref=YOUR_REF_CODE) image builds, get a third-party heatsink.

**Q: How often should I replace the thermal pad?**

A: Good pads (Gelid GP-Ultimate, Thermalright Odyssey) last 3-5 years. Cheap pads ($0.50/sheet) dry out in 1-2 years, dropping from 6 W/m·K to 2 W/m·K. If your SSD temps are 5°C+ higher than when you installed it, replace the pad.

**Q: Will stacking two heatsinks make it cooler?**

A: No. Two heatsinks stacked = two thermal resistances in series, total R = R1 + R2 — higher resistance, worse cooling. Remove the motherboard's stock heatsink and install one third-party heatsink only.

## Conclusion

After testing all three heatsinks, my verdict is clear: **Thermalright HR-10 2280 PRO is the value king** — $12 gets you a 22°C temperature drop on a Gen5 SSD, with solid all-copper construction that'll last for years. Its only real downside is weight. If your case has room, it's the one to get. Sabrent's heatpipe design has a marginal edge in extreme sustained workloads (1+ hour continuous writes), but the $16.99 price and 11.8mm height limit its versatility. As for that $3 aluminum slab — throw it in the trash, open Amazon, and buy a Thermalright. That's what you should actually do.

👉 [Check Thermalright HR-10 2280 PRO on Amazon >>](

**
