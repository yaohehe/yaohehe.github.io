---
title: "2026 Soldering Flux Decision Tree: Why ROL0, ROL1 and ROM1 Cannot Be Compared"
lang: en
slug: 2026-12-02-2026-soldering-flux-decision-tree-why-rol0-rol1-an-en
published: 2026-12-02
html_url: https://yaohehe.github.io/2026-12-02-2026-soldering-flux-decision-tree-why-rol0-rol1-an-en.html
kind: affiliate
tags: [soldering flux, J-STD-004, flux classification]
has_affiliate_links: true
---

Buying flux means meeting four vocabularies at once: three-part codes like ROL0 and ROM1, two-letter legacy designations like RA and RMA, purpose words like no-clean and water soluble, and a scattering of percentages. They look like different spellings of one grading system. They are not. They come from three systems that do not line up, and treating them as marks on one ruler is how people end up with a flux that is "higher grade" and still needs washing, or one labelled no-clean that leaves a conductive film behind.

I opened six listings on amazon.com one by one, then downloaded six technical data sheets from the Kester and MG Chemicals sites and copied every line that touches classification. **No soldering was performed for this article.** Everything below comes from cross-reading those documents and from arithmetic on their numbers; where I calculated something I show the calculation, and where a document is silent I say it is silent.

This article contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links. If you buy through them I earn a commission and the price you pay does not change. Prices displayed during collection came back in euros because of the access region, so no figures are quoted here; check each listing. Sources: public search and manufacturer TDS files, as of 2026-12-02.

*Choosing a flux: wash decision first, surface second · diagram drawn from this article*

## The short version: the code is three rulers, not one

The structure is fixed. One or two letters give the base (RO rosin, RE resin, OR organic, IN inorganic), a third letter gives activity (L low, M moderate, H high), and a final digit gives halide content (0 or 1). Kester's 951 data sheet reads "Classified as ORL0 per J-STD-004"; MG Chemicals' 835-P reads "Flux Classification ROM1". That is how the code is meant to be read.

The trouble is that the three parts have three different origins. The base is a formulation claim. Activity comes from three reliability tests. The halide digit comes from chemical analysis, and the **method** of that analysis changed when the standard was revised. So the same product can carry a different code with a different document, a different year, or a different test method.

That is not speculation. Warton Solder, a UK cored-wire manufacturer, publishes a reclassification table on its J-STD-004 page showing six formulations across the 1995, 2004, 2008 and 2011 revisions. One column reads ROL0 → ROL0 → ROL1* → ROM1*; another reads ROL1 → ROL1 → ROM1* → ROM1. The asterisks mark "classification changed due to an amendment to the standard". The formulation did not change. The code moved two steps.

## TL;DR

🔧 **Point-and-go rework, no washing**: Kester 951 pen. Its TDS states ORL0, halogen-free, 2.0% solids, first-day SIR 9.4×10⁹ Ω. Drawback: one-year shelf life, and the TDS requires you to apply it only where the iron will fully heat the board.

🧪 **Oxidised copper, old boards, brass**: MG Chemicals 835-P rosin pen. TDS states ROM1, 0.44% halides, 50% solids, and a copper mirror result of "partial removal", which is precisely why it lands in M rather than L. Drawback: the TDS itself lists cleaning as recommended, and it leaves visible residue.

🧴 **A paste that stays where you put it**: MG Chemicals 8341 no-clean paste. TDS states ROL1 and 99.2% solids. Drawback: the same data sheet prints two halide numbers, under 0.5% by ion chromatography and 0.81% by combustion.

🚿 **Designed on the assumption you will wash**: Kester 2331-ZX water-soluble pen. TDS states ORH1, 2.2% chloride and bromide, a silver chromate result of Fail, and residue that is "conductive and corrosive" and "must be removed". Drawback: its first-day SIR is 2.8% of the blank.

Check each listing for price; these move constantly. If you only want to know which one fits the board on your bench, jump to the decision tree.

## Part one: the base letters, and why RA is not in the same system

In ORL0 the OR is an organic acid base; in ROM1 the RO is rosin. The letters that get mixed in most often are RA and RMA, which come from the older MIL-F-14256 military standard and are not part of the J-STD-004 classification at all.

The evidence sits inside the documents. On the MG Chemicals 8342 data sheet, the classification row reads "RA / J-STD-004B, MIL-F-14256F" — two standard names side by side in one cell, the first a legacy designation, the second the standard it claims to meet. Next to it sit Flux Activity: Moderate and Halides: no data. **There is no three-part code anywhere on that sheet.**

Compare the same manufacturer's 835-P: Flux Classification: ROM1 / RA, followed by a string of checkable numbers. Two products, one giving a code plus a halide percentage, the other giving a legacy designation and the words "moderate activity". Ranking "RA" against "ROL0" in either direction is comparing labels from different systems.

The Italian distributor Dickmann puts it more plainly on its J-STD-004 explainer: R, RMA and RA "do not correspond exactly" to the J-STD-004 classes, RMA usually maps to low activity and RA to higher activity, but "for a reliable comparison, always read the J-STD-004 class stated on the technical data sheet."

The practical rule: **when you see RA, look for a three-part code in the same document. If there is none, that product's grade cannot be compared with anything else.**

## Part two: activity comes from three tests, not from a percentage

Here is the counter-intuitive part. L, M and H are not cut by halide content. They are cut by test results.

Put the Kester 951 and 2331-ZX data sheets side by side and both list the same four tests:

| Test | Method | Kester 951 (ORL0) | Kester 2331-ZX (ORH1) |
|---|---|---|---|
| Copper mirror | IPC-TM-650 2.3.32 | Low | High |
| Corrosion | IPC-TM-650 2.6.15 | Low | High |
| Silver chromate | IPC-TM-650 2.3.33 | Pass | Fail |
| Chloride and bromide | IPC-TM-650 2.3.35 | None detected | 2.2% |

The gap between L and H lives in those rows: copper mirror moves from Low to High, silver chromate from Pass to Fail. The halide line moves with them, but it is a consequence, not the criterion.

The 835-P sheet supplies a third point: Copper Mirror: Partial removal, Flux Activity: Moderate, halides 0.44%. Partial removal is what makes it M. If activity were cut by halide percentage instead, 0.44% would have to fall inside one band — yet it appears on a product coded ROM1, while a product coded ROL1 declares "under 0.5%". Overlapping ranges, two different activity letters.

So read in this order: **copper mirror and corrosion first to fix the activity letter, then the halide digit to see whether the formulation uses a halide activator, then the cleaning requirement.** Skipping the first two and comparing percentages is like reading blood pressure off a thermometer.

## Part three: one "under 0.5%" landing on two opposite values

Now the final digit, the least reliable of the three.

Across these six documents the halide line appears in five different shapes:

| Document | Product | Code | Halide line | Method stated |
|---|---|---|---|---|
| MG TDS | 835-P | ROM1 | 0.44% | J-STD-004B |
| MG TDS | 8341 | ROL1 | under 0.5% | IPC-TM-650 2.3.35 |
| MG TDS | 8341 | — | 0.81% | EN 14582 |
| MG TDS | 8342 | RA (no code) | no data | — |
| MG TDS | 836-P | ORL0 | under 0.5% | J-STD-004B |
| Kester TDS | 951 | ORL0 | none detected | IPC-TM-650 2.3.35 |
| Kester TDS | 2331-ZX | ORH1 | 2.2% | IPC-TM-650 2.3.35 |

Look at rows three and five. The 8341 is ROL1 with halides under 0.5%. The 836-P is ORL0 with halides under 0.5%. Same manufacturer, same declared range, same footnote claiming J-STD-004B — one lands on 1, the other on 0.

If that digit were a content threshold, both labels could not stand at once; a single line cannot put one "under 0.5%" above it and another below. What the digit actually separates is **whether the formulation uses a halide activator**: the 836-P is a halogen-free formula, the 8341 contains a halide activator whose ionic halide still measures below 0.5%.

This also explains why manufacturers and distributors define "0" differently. Dickmann's page defines 0 as halides below 0.05% by weight and 1 as above 0.05% (up to 0.5% for L1, 0.5% to 2% for M1, above 2% for H1). Warton's page defines it by formulation: a cored wire without halide activator is ROL0, and with halide activator it is either ROL1 (up to 0.5%) or ROM1 (0.5% to 2%). One cuts by percentage, the other cuts by formulation. Both are internally consistent and **they assign different digits to the same product**.

J-STD-004 is a paid standard, so I cannot quote its text. All I will do is place the two sources side by side and decline to referee. But one operational conclusion holds: **do not read that digit as a content band.** If you need the content, read the percentage printed next to it and the method attached to that percentage.

## One product, one data sheet, two halide numbers

The 8341 sheet prints the halide twice, with two different values: Halides (by weight) under 0.5% by IPC-TM-650 2.3.35, and Halogen Content 0.81% by EN 14582.

That is not a typo; they are two different quantities. Method 2.3.35 measures **ionic halide** extracted into water. EN 14582 measures **total halogen** released by combustion, which also captures halogen compounds that have not yet dissociated into ions. The 8341 uses a halide activator, so total halogen reads 0.81% while the water-extractable fraction stays under 0.5%.

The distinction has process consequences. Warton's page makes the point when describing the revisions: halogen activators "do not turn into halides until the point of use when heat is applied", so a cold extract misses them. Ion chromatography became mandatory in J-STD-004B (2008), and the 2011 amendment went further, requiring **heated extraction** under IPC-TM-650 2.3.28.1 so the activator decomposes into something measurable. Their sentence is blunt: if a data sheet does not name 2.3.28.1 as the method, the halogen will not be detected and the product does not comply with the current standard.

So a halide figure without a method is close to meaningless. EN 14582 is a total, 2.3.35 is the ionic fraction, 2.3.28.1 is the ionic fraction after heated extraction. Those three can differ by more than a factor of two while all describing "the halide in this flux".

## Read SIR across products, not down a threshold

Insulation resistance is the one row in these documents that reports measured values, and it is the one most often misread.

Both Kester data sheets give a blank board plus flux readings at day 1, day 4 and day 7. Convert them into a share of the matching blank:

| Product | Day 1 | vs blank | Day 4 | vs blank | Day 7 | vs blank |
|---|---|---|---|---|---|---|
| 951 (ORL0) | 9.4×10⁹ Ω | 41% | 7.8×10⁹ Ω | 60% | 6.3×10⁹ Ω | 64% |
| 2331-ZX (ORH1) | 3.4×10⁸ Ω | 2.8% | 1.4×10⁹ Ω | 16% | 1.8×10⁹ Ω | 21% |

(Blanks were 2.3×10¹⁰ / 1.3×10¹⁰ / 9.8×10⁹ for the 951 set and 1.2×10¹⁰ / 8.7×10⁹ / 8.6×10⁹ for the 2331 set.)

Read down a threshold column and both say "Pass" with nothing to distinguish them. Read across and the day-one gap is 27.6 to one: the 951 starts at 41% of blank, the 2331 at 2.8%.

The trend matters more than the single reading. The 2331 climbs 5.3 times between day 1 and day 7 (3.4×10⁸ to 1.8×10⁹), while the 951 set moves from 41% to 64% because the blank itself is falling faster than the flux sample. **"Measured right after washing" and "measured a week later" produce two different rankings.** If SIR numbers are part of your acceptance criteria, ask which day was read.

That low starting point is the same fact as the sentence on the water-soluble sheet: residue is conductive and corrosive and must be removed. The high activity of ORH1 is carried by those ions, and the more activity you buy, the less you can leave behind.

## Kester 951 pen: point, solder, move on

The data sheet (issue 13 May 2021) is complete: ORL0, halogen-free, 2.0% solids, acid number 14.3 mgKOH/g, copper mirror Low, corrosion Low, silver chromate Pass, chloride and bromide none detected, first-day SIR 9.4×10⁹ Ω. Cleaning is listed as residues that are non-conductive and non-corrosive and "do not require removal in most applications".

It is the most thorough "leave nothing behind" product of the six. At 2.0% solids there is almost no solid residue after soldering, which is what lets the sheet claim it eliminates the need and expense of cleaning. Single-point rework, touch-ups, remove-and-refit: this is the easy one.

**Real drawbacks.** The processing guidelines carry a limit that is easy to skim past: the pen "should only be applied to areas that will be fully heated by the [soldering iron](https://yaohehe.github.io/2026-09-30-2026-soldering-iron-showdown-for-programmers-pinec-en.html) or other reflow tool", and you should "avoid flooding the assembly". The no-clean promise is conditional. Flux painted onto a region that never reaches soldering temperature has not been activated and neutralised, and the promise no longer applies. Shelf life is one year, the shorter end of this set (8341 is two years, 835-P and 836-P are five). Low solids also means limited sustained fluxing: on a large thermal mass, a ground plane, or a heat-sinking multilayer area, one pass may not be enough, and a second pass easily over-applies.

For current price and stock, [see the Kester 951 pen on Amazon](https://www.amazon.com/dp/B07XM9HRR7?tag=techpassive-20).

*Kester 951 no-clean flux pen official product photo main view · Image source: official product page / brand media*

## MG Chemicals 835-P rosin pen: one step up for oxidised surfaces

The data sheet (23 September 2025, Ver. 4.0) states Flux Classification ROM1 / RA, conforming to J-STD-004B and MIL-F-14256F; 50% solids, 0.9 g/mL; copper mirror Partial removal, corrosion Pass; halides 0.44%; cleaning Recommended; shelf life five years.

Its role is clear: rosin base with moderate activity, aimed at pads that have oxidised, dulled, or sat on a shelf. The 0.44% deserves a note — of these six documents it is the one that gives halides to two decimal places, while the rest print "under 0.5%" or "no data". A specific number is a number someone can check.

**Real drawbacks.** The copper mirror result is partial removal, which is both the reason it sits in M and an admission that it measurably attacks copper. That is not a defect by itself, but it explains why cleaning is "recommended" rather than "not required". At 50% solids it leaves a visible amber film that changes how the board looks. The tip is a spring-loaded felt valve, and the sheet explicitly warns against holding the tip depressed or pressing hard, which jams the valve open and floods the work — an unfriendly design the first time you use it.

It is usually sold alongside the no-clean pens from the same family; [the 835-P listing is here](https://www.amazon.com/dp/B0080X79HG?tag=techpassive-20).

*MG Chemicals 835-P rosin flux pen official product photo main view · Image source: official product page / brand media*

*MG Chemicals 835-P rosin flux pen official product photo detail 1 · Image source: official product page / brand media*

## MG Chemicals 8341 no-clean paste: 99.2% solids cuts both ways

The data sheet states ROL1, 99.2% solids, acid number 126 mgKOH/g, copper mirror Pass, corrosion Pass, SIR Pass under IPC-TM-650 2.6.3.7, electromigration Pass under Bellcore GR-78-CORE 13.1.4, cleaning Recommended, shelf life two years. The halide row appears twice, as covered above.

It carries the highest solids of the six. At 99.2%, almost everything in the jar is active material and under 1% is volatile. That viscosity is useful when the flux has to stay put: a board held vertically, a fixture you have to flip, an SMD part that must be tacked before reflow.

**Real drawbacks.** The same sheet prints Halides under 0.5% (2.3.35) and Halogen Content 0.81% (EN 14582), so it can be read two ways on its own. The manufacturer's comparison table on the listing codes a sibling no-clean pen as ORL0 while also printing "under 0.5%", which suggests this digit is not held strictly across their documentation. At 99.2% solids, over-application leaves a thick layer, and paste cannot meter itself the way a felt tip can; a 49 g jar is dispensed with a spatula or a toothpick, and how much you take is entirely by feel. Cleaning is only "recommended", but on a board headed for conformal coating that thick film has to go first.

It ships as a 50 mL jar or a 10 mL syringe; [the 8341 listing is here](https://www.amazon.com/dp/B09FWB6L5L?tag=techpassive-20).

*MG Chemicals 8341 no-clean flux paste official product photo main view · Image source: official product page / brand media*

*MG Chemicals 8341 no-clean flux paste official product photo detail 1 · Image source: official product page / brand media*

*MG Chemicals 8341 no-clean flux paste official product photo detail 2 · Image source: official product page / brand media*

*MG Chemicals 8341 no-clean flux paste official product photo detail 3 · Image source: official product page / brand media*

*MG Chemicals 8341 no-clean flux paste official product photo detail 4 · Image source: official product page / brand media*

*MG Chemicals 8341 no-clean flux paste official product photo detail 5 · Image source: official product page / brand media*

*MG Chemicals 8341 no-clean flux paste official product photo detail 6 · Image source: official product page / brand media*

*MG Chemicals 8341 no-clean flux paste official product photo detail 7 · Image source: official product page / brand media*

## MG Chemicals 8342 RA paste: a data sheet with no code

The data sheet (10 September 2025, Ver. 5.0) states Flux Classification RA with the note J-STD-004B, MIL-F-14256F, Flux Activity Moderate, 80% solids, 1.3 g/mL, viscosity 39 Pa·s, Cleaning Requirements Required, shelf life three years. The copper mirror and corrosion rows are absent, and halides read no data.

It is the rosin paste here that treats washing as a requirement rather than a suggestion. At 39 Pa·s with 80% solids the paste stands up on a pad instead of slumping, which suits place-then-heat workflows.

**Real drawbacks.** There is no three-part code on the sheet at all. Without ROL1 or ROM1 you cannot compare it with the others on the same axis; all you get is the legacy RA designation and the words "moderate activity", with halides marked no data. You are left inferring from viscosity and cleaning requirements. Washing is mandatory, so do not plan on leaving residue. And at that viscosity, dragging a spatula across pitches below 0.5 mm tends to smear.

It comes as a 50 g jar or a 10 mL syringe; [the 8342 listing is here](https://www.amazon.com/dp/B01MS04SO4?tag=techpassive-20).

*MG Chemicals 8342 RA rosin flux paste official product photo main view · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 1 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 2 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 3 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 4 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 5 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 6 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 7 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 8 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 9 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 10 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 11 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 12 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 13 · Image source: official product page / brand media*

*MG Chemicals 8342 RA rosin flux paste official product photo detail 14 · Image source: official product page / brand media*

## Kester 2331-ZX water-soluble pen: the bill arrives at the wash tank

The data sheet (issue 08 January 2021) states ORH1, 33% solids, neutral pH, copper mirror High, corrosion High, silver chromate Fail, chloride and bromide 2.2%, with SIR at 3.4×10⁸ Ω on day 1, 1.4×10⁹ Ω on day 4 and 1.8×10⁹ Ω on day 7. The cleaning section leaves no room: "Flux residues after soldering must be removed as they are conductive and corrosive."

Its job is specific: surfaces that resist wetting, pads that oxidation has ruined, blackened copper on old equipment. The sheet notes it does not attack properly cured solder mask or FR-4 laminate, which matters when you are reworking a board you cannot replace.

**Real drawbacks.** Silver chromate is Fail, and among these six documents it is the one that reports that result. Cleaning is not optional; the sheet states it flatly. The wash water needs to be 54 to 66 °C, cold water will not do the job, and water with high mineral content is not advised. Day-one SIR is 2.8% of the matching blank, the lowest starting point in this data, only returning to 21% by day 7. Measure insulation right after washing and you will see an ugly number that is still climbing.

Water-soluble pens are thin on the ground in most retail channels; [the 2331-ZX listing is here](https://www.amazon.com/dp/B07XYGKVMQ?tag=techpassive-20).

*Kester 2331-ZX water-soluble flux pen official product photo main view · Image source: official product page / brand media*

## Chip Quik SMD291NL tack flux: hold-down paste for SMD and BGA

The classification here comes from the listing title itself, which reads REL0 No-Clean Tack Flux (Lead-Free), a 10 cc manual syringe with a Luer Lock tip. RE is a synthetic resin base, L is low activity, 0 is the halide digit — the same three-part coordinate as the others.

Tack flux is used differently from a pen. It has to be sticky, holding 0402 resistors, QFN bodies and BGA spheres in place before reflow, so the consistency sits between paste and gel and does not spread after dispensing. Activity only has to be adequate here; placement accuracy and residue are the point.

**Real drawbacks.** The grade has one source only, the listing title. The manufacturer's site returned a human-verification page to automated requests on the day of collection, so no TDS was obtained and I have not verified REL0 against a formal document — confirm on the manufacturer's page before ordering. It is also built for SMD hold-down: through-hole work, drag soldering and shield-can removal are all wrong for it, and at 10 cc per syringe it is a consumable that makes repeated rework expensive per unit.

One 10 cc syringe per pack, consumed rather than refilled; [the SMD291NL listing is here](https://www.amazon.com/dp/B094151KDM?tag=techpassive-20).

*Chip Quik SMD291NL no-clean tack flux official product photo main view · Image source: official product page / brand media*

*Chip Quik SMD291NL no-clean tack flux official product photo detail 1 · Image source: official product page / brand media*

## Five branches: put your board into one of them

By now the order should be obvious: cleaning requirement first, activity second, halide digit third — and the third only matters when you are writing a process document.

**Branch one: the board will not be washed.** Stay in the low-activity band: the 951 (ORL0, halogen-free, 2.0% solids) or the 8341 (ROL1, paste). Note that the 8341 lists cleaning as recommended, so if conformal coating comes later, jump to branch four.

**Branch two: washing is fine and the pads are fresh.** The 835-P is enough. ROM1 moderate activity with a five-year shelf life is gentler than the high-activity band.

**Branch three: oxidised surfaces, old boards, brass.** Go to the 2331-ZX (ORH1) and get the wash tank ready: 54 to 66 °C, and do not measure insulation immediately afterwards.

**Branch four: conformal coating follows, or the board will be looked at.** Any no-clean residue has to be dealt with. Prefer the ones that clean easily: the 951 at 2.0% solids leaves little to begin with, and the 8341 at 99.2% leaves a thick but simple film. Avoid the 835-P here; an amber residue from a 50% solids flux is hard to remove completely.

**Branch five: unsure.** Fall back to the 951 plus a wash. A low-activity pen and one cleaning step is the combination with the most room for error — the worst case is that you washed a board that did not need it, rather than leaving a conductive film on one that did.

SMD and BGA rework does not fit any of the five branches; go straight to the tack flux section, dispense for placement, reflow, then decide on washing from the residue. One aside: the smoke from heated flux is not something to breathe, and fume extraction at the bench is a separate decision from which flux you buy. And if you already use cored solder wire, the flux inside the wire has been counted once already — added flux tops up, it does not stack, so do not push both.

## FAQ

**Q: Which of ROL0, ROL1 and ROM1 is the safer code?**

A: Do not rank by the code. Safety here comes down to three checkable things: the copper mirror and corrosion results, SIR as a share of the blank, and whether cleaning is listed as not required, recommended or required. The 8342 has no code at all and still demands washing, which does not make it more casual than a coded product.

**Q: Does a flux labelled no-clean mean I never have to wash?**

A: No. no-clean is a commercial term, not a J-STD-004 class — Dickmann's page says so explicitly, then adds that if the board is to be conformally coated, if appearance matters, or if the specification requires it, no-clean residue must also be removed. Kester's 951 sheet says residues do not require removal "in most applications". The qualifier is doing real work there.

**Q: Can water-soluble flux be left on the board?**

A: No. Kester's 2331-ZX sheet states the residue is conductive and corrosive and must be removed. Its day-one SIR of 2.8% of blank is that sentence expressed as a measurement.

**Q: Does a 0 in the halide digit mean halogen-free?**

A: No. The 836-P is coded ORL0 while declaring under 0.5%, and the 8341 is coded ROL1 while declaring the same under 0.5%; the 8341 also carries a second figure of 0.81% total halogen by EN 14582. If halogen-free matters, look for a total halogen number and the method behind it, not the last digit.

**Q: I already use flux-cored solder wire. Do I need separate flux?**

A: Depends on the job. Flux inside the wire is a percentage by weight and scales with diameter, so thin wire carries very little per unit length. Touch-ups, desoldering and reworking an oxidised joint are all better served by a pen you control. The two are measured differently, so do not read "3.3% core" as "a lot of flux".

## Closing

The order is: decide on washing, decide on the surface, and only then look at the code — and the third digit of that code is worth unpacking only when you have to write a process document or answer a customer's specification. In one line: **find the TDS before you buy, read the cleaning row first, then the copper mirror and SIR numbers, and look at the three-part code last.**

Sources: official TDS for Kester 951 and 2331-ZX; official TDS for MG Chemicals 835-P, 8341, 8342 and 836-P; Warton Solder's J-STD-004 Q&A page; Dickmann's J-STD-004 explainer. Public search as of 2026-12-02. Prices shown on listings fluctuate; check the product page.
