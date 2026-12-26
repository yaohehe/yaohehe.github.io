---
title: "Solder paste in 2026: Type, metal load, two shelf lives"
lang: en
slug: 2026-12-09-solder-paste-in-2026-type-metal-load-two-shelf-liv-en
published: 2026-12-09
html_url: https://yaohehe.github.io/2026-12-09-solder-paste-in-2026-type-metal-load-two-shelf-liv-en.html
kind: affiliate
tags: [solder paste, SAC305, soldering supplies]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-12-09-2026-type.html
---

A syringe of solder paste shows you three things: the millilitres on the barrel, the alloy printed on the box, and a Type number in the corner of the label. The four numbers that decide whether the paste is usable are somewhere else, in a table inside the datasheet, and the same manufacturer will give you two different answers for one of them.

I pulled MG Chemicals' category datasheet (v1.4) and the product TDS for 4900P and 4860P (v4.0), Kester's official part-number selection table and alloy temperature chart, plus the live product pages for six pastes sold on amazon.com. Four inconsistencies turned up: one paste has two official metal-load figures; the Type 5 micron band is published nowhere I could reach; two pastes both labelled no-clean differ by 8.2x in residue; and shelf life differs by 3.5x depending on where you store it.

This piece only covers how to read those four numbers, and what it costs when you read them wrong. The reflow profile itself is a different topic and is not covered here.

This post contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links. If you buy through them the site may earn a commission and it does not change what you pay. Alloy temperatures, metal loading, residue percentages and shelf life come from MG Chemicals' official TDS and category datasheet and from Kester's official selection table and alloy chart, retrieved 2026-12-09. Prices are the buybox figures shown on the product pages that day; stock and price change, so check the page before ordering.

*Four checks before buying paste · diagram drawn from this article*

## First: Type is not a flux class

The most common misread is treating Type 3 as a flux grade, or as an activity tier. The two numbers come from two different standards and answer two different questions. Type 3, 4 and 5 describe powder particle size and come from J-STD-005. REL0, ROL0 and ROM1 describe flux classification and come from J-STD-004B.

MG Chemicals' 4860P is REL0 plus Type 3; 4900P is ROL0 plus Type 3, per the category datasheet. On the same tube, one alphanumeric says how fine the powder is and the other says how active the flux is, and there is no conversion between them. I am not re-deriving the flux classes here — a separate post on this site already took ROL0, ROL1 and ROM1 apart, linked [here](https://yaohehe.github.io/2026-12-02-2026-soldering-flux-decision-tree-why-rol0-rol1-an-en.html).

The second misread is the expensive one: assuming finer is better. Finer powder prints finer stencil apertures, but the surface area of the powder rises, the oxide area rises with it, and the flux is consumed faster. Type 5 usually costs the most, and what you buy is not a better joint, it is the ability to print a smaller aperture.

## TL;DR

- **Only two types have published micron bands.** Type 3 is 25–45 µm (J-STD-005 wording: 80% minimum inside the band). Type 4 is 20–38 µm, per Kester's official selection table, which writes the same paste as both T4 and 20-38µ.
- **Type 5 has no published band.** The Chip Quik T5 page reachable this round carries the letter and the number and no microns. Do not quote a micron range for T5 as an official figure.
- **Metal loading is a weight percentage.** MG's own 4900P is 88.5% in the category datasheet and 88% in the product TDS. Both are official.
- **No-clean is not zero residue.** MG 4860P leaves 45% post-reflow residue; 4900P leaves 5.5%. A factor of 8.2, and both are called no-clean.
- **Shelf life runs on two clocks.** MG's TDS gives 3.5 years at 2–10 °C and 1 year at 20–25 °C. A factor of 3.5.
- **Storage posture is in the TDS.** Store upright, tip down, to stop flux separation and air entrapment.
- **Fallback:** start with a 25 g or 35 g syringe, use it two or three times, then decide whether you need jars or fine powder.

## Type 3 and Type 4 have official micron bands; Type 5 does not

Start with the two that are published. MG Chemicals' category datasheet (v1.4, 2025-11-04) states in its opening paragraph that the powder particle size distribution complies with J-STD-005 Type 3, and adds in brackets "80% min. between 25-45 µm". The 4860P product TDS lists a separate line under Features: "Type 3 (25–45 µm)".

Kester's R276 page provides a more direct form of evidence: within one selection table, the same paste appears under two notations. A syringe SKU reads "R276 Sn63Pb37 T3 87% 100g SYR", while a jar SKU reads "R276 13% Sn63Pb37 25-45µ 100g S". T3 and 25-45µ are the same thing there, and Type 4 SKUs are written as 20-38µ.

| Type | Official band | Source |
|---|---|---|
| Type 3 | 25–45 µm, 80% minimum inside the band | MG category datasheet v1.4; 4860P TDS v4.0 |
| Type 4 | 20–38 µm | Kester R276 official selection table |
| Type 5 | Not published | No band on any page retrieved this round |

One wording detail matters. J-STD-005 says 80% minimum inside the band, not that every particle is inside it. A compliant Type 3 therefore has roughly a fifth of its powder outside 25–45 µm, both coarser and finer. So "Type 3 means 45 µm" is wrong in both directions.

Type 5 is the only powder grade here without a published band. The Chip Quik NC191SNL35T5 product page says T5 plainly and gives no micron figure anywhere; neither MG nor Kester publishes a T5 band in the files reachable this round. What can be confirmed is narrower: it is finer than T4 and it costs more ($31.95 against $16.95 and $8.99). Anyone quoting an exact T5 micron range as official did not get that number from these three vendors' public documents.

## Metal loading: the same brand says 88% and 88.5%

Metal loading is the figure most often read as purity. It is a weight percentage, and the same manufacturer will give two values for it.

MG Chemicals' category datasheet (v1.4, 2025-11-04) lists Metal Loading as 4860P 88% and 4900P 88.5%. The 4900P product TDS (v4.0, 2025-10-02) lists Metal Loading 88% in its Properties table. Both documents are on the vendor's site, published a month apart, one saying 88.5% and the other 88%. Half a point does not change a process, but it does tell you the precision attached to that number is lower than it looks.

Kester's table has a different trap: within one table, syringe SKUs are named by metal content (87%) and jar SKUs by flux content (13%). 87 plus 13 is 100, and it is the same paste, only labelled from the other side. Read 13% as metal content on a shelf and you will think you are buying a diluted version.

| Product | Official metal load | How it is stated |
|---|---|---|
| MG 4860P | 88% | Category sheet and TDS agree |
| MG 4900P | 88.5% and 88% | Category sheet and TDS disagree |
| Kester R276 syringe | 87% (also 86%) | Named by metal content |
| Kester R276 jar | 13% (flux) | Named by flux content |

There is a deeper layer: this is a weight ratio, not a volume ratio. Using an alloy density of about 7.4 for SAC305 and about 1 for the flux vehicle — common engineering values, not figures from the official documents retrieved this round, so treat this as an estimate — a metal weight share of 88.5% corresponds to a metal volume share of roughly one half. Half of the volume in the tube you pay for is flux and solvent. That is why two pastes half a point apart can feel a tier apart on the squeegee.

## No-clean is not zero residue: 45% against 5.5%

Both MG pastes are labelled no-clean and their residue figures are far apart. 4860P lists Post Reflow Flux Residue at 45%; 4900P lists 5.5%, both by TGA analysis in their TDS. 45 divided by 5.5 is 8.2.

The TDS defines no-clean carefully: the residue is non-conductive, non-corrosive and not harmful to assemblies. It does not say there is no residue. 4860P uses a REL0 resin flux and leaves a transparent, medium-soft film; 4900P uses ROL0 rosin and leaves 5.5%. Both pass surface insulation resistance (2.4×10¹⁰ and 2.0×10¹⁰ ohms, SIR pass), so electrically both qualify as "no need to wash".

Whether you wash depends on what comes next. A 45% film sits on the pads and has to be dealt with before probe testing, conformal coating or a second reflow. At 5.5% you have much more room. That is the one difference worth writing on a sticky note, because it decides whether the job gains an extra step, not whether the datasheet looks better.

## Shelf life runs on two clocks: 3.5 years cold, 1 year warm

Shelf life is not one number, it is two, depending on where you keep the paste. The 4900P and 4860P TDS give the same pair under Storage and Handling: unopened, 3.5 years at 2–10 °C, 1 year at 20–25 °C. A factor of 3.5.

The same section carries a requirement almost nobody reads: store upright with the tip down, to prevent flux separation and air entrapment. If a refrigerated syringe is left on its side while warming, separated flux reaches the tip first and the first bead you dispense is thin.

Warming time deserves its own note. MG's TDS says only to let the paste reach room temperature before use, with no number of hours. The widely repeated "must warm for two hours" has no source in that document. When a number is not published, judge by state instead: no condensation on the barrel, and paste that dispenses as a continuous bead without springing back.

## Viscosity uses two units: poise and cP differ by 100

Viscosity is the one physical quantity outside those four numbers that directly affects printing, and its unit is not consistent within one brand. MG's TDS uses poise (P): 850–1100 P for 4860P, 1600–1900 P for 4900P. The category datasheet gives 4902P as 153,000 cP.

1 P is 100 cP, so 153,000 cP is 1,530 P: about 1.5x 4860P and under 2x 4900P. Compare 153,000 against 1,600 as if they were the same unit and you get "4902P is 96 times more viscous than 4900P" — wrong by a factor of 100.

Neither high nor low is right on its own: dispensing wants lower viscosity, stencil printing wants higher, and fine powder needs higher viscosity to hold its printed shape. The only rule worth remembering is to check the unit first, because poise and cP are two orders of magnitude apart.

## Six pastes, one at a time

All six were opened on amazon.com this round and had their title and offer parsed. Where a buybox price existed it is quoted; "see options" means the listing had no single offer at the time and, by this site's rule, no price is quoted.

**MG Chemicals 4900P: SAC305, 25 g syringe, the best-documented paste here.** Alloy Sn96.5/Ag3.0/Cu0.5, flux ROL0, metal loading published as both 88.5% (category sheet) and 88% (TDS), post-reflow residue 5.5%, viscosity 1600–1900 P. The product page is [here](https://www.amazon.com/dp/B00M1RC0IU?tag=techpassive-20); it showed "see options" with no single offer.

*MG Chemicals 4900P SAC305 solder paste official product photo main · Image source: official product page / brand media*

*MG Chemicals 4900P SAC305 solder paste official product photo detail 1 · Image source: official product page / brand media*

*MG Chemicals 4900P SAC305 solder paste official product photo detail 2 · Image source: official product page / brand media*

*MG Chemicals 4900P SAC305 solder paste official product photo detail 3 · Image source: official product page / brand media*

*MG Chemicals 4900P SAC305 solder paste official product photo detail 4 · Image source: official product page / brand media*

*MG Chemicals 4900P SAC305 solder paste official product photo detail 5 · Image source: official product page / brand media*

*MG Chemicals 4900P SAC305 solder paste official product photo detail 6 · Image source: official product page / brand media*

**Flaw:** neither the product page nor the product TDS states a powder type; Type 3 exists only in the category datasheet, so confirming what is in your hand means going back to that table. The 250 g jar in the same series is marked Discontinued on the vendor site, leaving only the 25 g syringe. And the 3.5-year shelf life assumes 2–10 °C the whole time; a household fridge with a door that opens all day is your risk to carry.

**MG Chemicals 4860P: Sn63/Pb37, leaded, 35 g syringe.** The only leaded option here: Sn63/Pb37, a single 183 °C melting point (Kester's official alloy chart agrees), flux REL0, metal loading 88%, post-reflow residue 45%, viscosity 850–1100 P, officially listed as Type 3 (25–45 µm). The product page is [here](https://www.amazon.com/dp/B00M1RC0YY?tag=techpassive-20), also showing "see options".

*MG Chemicals 4860P Sn63Pb37 solder paste official product photo main · Image source: official product page / brand media*

*MG Chemicals 4860P Sn63Pb37 solder paste official product photo detail 1 · Image source: official product page / brand media*

*MG Chemicals 4860P Sn63Pb37 solder paste official product photo detail 2 · Image source: official product page / brand media*

*MG Chemicals 4860P Sn63Pb37 solder paste official product photo detail 3 · Image source: official product page / brand media*

*MG Chemicals 4860P Sn63Pb37 solder paste official product photo detail 4 · Image source: official product page / brand media*

*MG Chemicals 4860P Sn63Pb37 solder paste official product photo detail 5 · Image source: official product page / brand media*

**Flaw:** it contains lead, and MG's page carries the Prop 65 warning text on lead and reproductive harm. It is not a paste for children, and not one for hours of work at an unventilated desk. The 45% residue is 8.2x the lead-free sibling, so if cleaning or conformal coating is coming, that step cannot be skipped.

**Chip Quik NC191SNL35T5: SAC305, Type 5 fine powder, 35 g syringe, $31.95.** The title marks it Smooth Flow, halogen-free, lead-free and RoHS compliant, with the powder grade in the part number (T5). The product page is [here](https://www.amazon.com/dp/B08KWNSWL8?tag=techpassive-20).

*Chip Quik NC191SNL35T5 SAC305 solder paste official product photo main · Image source: official product page / brand media*

*Chip Quik NC191SNL35T5 SAC305 solder paste official product photo detail 1 · Image source: official product page / brand media*

**Flaw:** you are paying for particle size, not formulation. At $31.95 it is the most expensive tube here, and the page gives no micron band, no metal loading and no residue figure, so those numbers have to come from the manufacturer's datasheet. Confirm your process needs T5 first: for ordinary rework at 0.5 mm apertures and above, the $16.95 and $8.99 T4 tubes do the same job.

**Chip Quik SMD291SNL10: SAC305, 10cc syringe, 35 g, $24.99.** The title says no-clean, lead-free, 10cc and 35 g, with no powder grade. The product page is [here](https://www.amazon.com/dp/B01185ZA46?tag=techpassive-20).

*Chip Quik SMD291SNL10 SAC305 solder paste official product photo main · Image source: official product page / brand media*

**Flaw:** no Type in the title and no particle size, metal loading or residue on the page, so the three numbers that matter most are all left off. Its positioning as general rework is fair, but if you bought it because "it is SAC305", you have bought nothing comparable.

**Chip Quik TS391SNL: SAC305, Type 4, 15 g syringe, $16.95.** The title stresses Thermally Stable, with powder grade T4 and alloy Sn96.5/Ag3.0/Cu0.5. The product page is [here](https://www.amazon.com/dp/B0937J6Z4X?tag=techpassive-20).

*Chip Quik TS391SNL SAC305 solder paste official product photo main · Image source: official product page / brand media*

**Flaw:** 15 g is the second-smallest tube here. At roughly 0.2 to 0.3 g per rework pass that is about twenty small joints, and the cheaper-per-gram jar format does not exist in this line. "Thermally Stable" is also unquantified: the page gives no temperature and no duration.

**247-SAC305-15: unbranded 15 g syringe, $8.99, claiming T4 and 87% metal.** The title is the most informative of the six: SAC305, T4, 87% Metal, 15 g, and two dispensing tips at 16G and 20G. The product page is [here](https://www.amazon.com/dp/B017RTTR14?tag=techpassive-20).

*247 SAC305 solder paste official product photo main · Image source: official product page / brand media*

**Flaw:** the bullet points claim "218C 424F Melting Point (Eutectic)", which is wrong twice. Kester's official alloy chart gives SAC305 (Sn96.5Ag3Cu0.5) as 217–220 °C, a range rather than a point, and "eutectic" in solder paste refers to a single-melting-point alloy such as 63/37; SAC305 is not eutectic. There is also no manufacturer datasheet to check, so the 87% figure cannot be compared against an official document.

## Four questions, in order

| Ask first | Answer | What it decides |
|---|---|---|
| Leaded or lead-free | Sn63/Pb37 for your own boards with no RoHS requirement; SAC305 otherwise | 183 °C single-point reflow versus a 217–220 °C range |
| How fine is the aperture | T3 or T4 above 0.5 mm; T5 only for 0.3 mm-class ultra-fine pitch | Whether to pay double for fine powder |
| Will you clean afterwards | Probe test or conformal coat means choosing low residue | 5.5% against 45% is an extra process step |
| How fast will you use it | Under three months, a small syringe; six months or more, plan around 3.5 years cold | 25 g or 35 g versus a jar |

## FAQ

**Q: How many microns apart are Type 3, 4 and 5?**

Only two are published. Type 3 is 25–45 µm, confirmed by both MG's category datasheet and the 4860P TDS (J-STD-005 wording: 80% minimum inside the band). Type 4 is 20–38 µm, per Kester's official table, which writes the same paste as both T4 and 20-38µ. Type 5 has no published band in any official file reachable this round, so any precise T5 micron figure needs a source before you use it.

**Q: Is 88% or 88.5% the correct metal loading?**

Both are correct because both are MG's own: the category datasheet v1.4 (2025-11-04) says 4900P is 88.5%, while the product TDS v4.0 (2025-10-02) says 88%. Half a point does not change a process; the lesson is not to treat that figure as a precision spec. It is also a weight ratio, and by volume the metal is only about half.

**Q: The label says no-clean. Do I still have to clean?**

Judge by residue, not by the label. MG 4860P leaves 45% post-reflow residue and 4900P leaves 5.5%, and both are sold as no-clean. The residue is neither conductive nor corrosive (both pass SIR), but if probe testing, conformal coating or a second reflow follows, the 45% film has to be dealt with first.

**Q: How long does solder paste keep, and is the fridge enough?**

Per MG's TDS, an unopened container keeps 3.5 years at 2–10 °C and 1 year at 20–25 °C. The fridge is not sufficient on its own: store upright with the tip down to prevent flux separation and air entrapment, and let it reach room temperature before use — though the official document gives no number of hours for that.

**Q: What separates the $8.99 15 g tube from the $31.95 35 g one?**

Particle size and verifiable information, not alloy. Both say SAC305. The $31.95 tube is Type 5 fine powder, halogen-free and RoHS compliant; the $8.99 tube claims T4 and 87% metal with two dispensing tips, but has no manufacturer datasheet and its page states SAC305's melting range as a single 218 °C point labelled eutectic. Per gram the cheap one is about 3.7x cheaper, and what you give up is any way to check the key parameters.

**Q: Jars are cheaper per gram. Why not just buy a jar?**

Because a jar only pays off with stencil printing or pneumatic dispensing. For hand rework a jar dries at the rim and is harder to meter. MG's 250 g 4900P jar is also marked Discontinued on the vendor site, and Chip Quik's 250 g T5 jar is $88.76 — a format aimed at people who own a printer.

## Closing

Every alloy temperature, metal loading, residue percentage, viscosity and shelf life here comes from a manufacturer's public document or a product page retrieved 2026-12-09. Two boundaries need stating. The Type 5 micron band does not exist on any official page reachable this round, so no figure is given. The two densities used to convert metal loading from weight to volume are common engineering values included only to show the difference between the two bases, not official parameters.

Prices are limited to the four buybox figures readable on the product pages ($8.99, $16.95, $24.99, $31.95). Both MG listings showed "see options" with no single offer when retrieved, so no price is quoted for them. Stock and price change; check the product page before ordering. For the same alloys in wire form, [this post](https://yaohehe.github.io/2026-11-09-solder-wire-specs-alloy-core-diameter-weight-en.html) takes apart alloy, flux core, diameter and ounces; the low-temperature rework alloys have their own piece [here](https://yaohehe.github.io/2026-11-22-chip-quik-removal-alloy-58-c-vs-79-91-c-two-kits-en.html); and the tip side of the same bench is covered in the [T18 piece](https://yaohehe.github.io/2026-12-09-hakko-t18-tips-34-part-numbers-decoded-en.html).
