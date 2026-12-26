---
title: "Solder wire specs: alloy, core, diameter, weight"
lang: en
slug: 2026-11-09-solder-wire-specs-alloy-core-diameter-weight-en
published: 2026-11-09
html_url: https://yaohehe.github.io/2026-11-09-solder-wire-specs-alloy-core-diameter-weight-en.html
kind: affiliate
tags: [solder wire, desoldering, amazon]
has_affiliate_links: true
---

Unscrew a fresh spool of solder wire and you will find four things printed on it: an alloy designation, a two- or three-digit core number, a diameter in two units, and a weight in ounces or pounds. They look like four ways of writing the same thing. They are not. Each one answers a different question, and there is no formula that converts one into another.

I actually went through Kester's official twelve-entry core-to-flux table, their fifteen-row alloy melting chart, and the hundreds of rows in their product catalogue that cross alloy with flux, diameter and core. Then I opened six live listings and checked what the title and the bullet points state, and what they leave out. The conclusion runs against intuition: the number most people read as "the spec" — the core number — is the one number that cannot be derived, only looked up.

A note on incentives first. The [Amazon](https://www.amazon.com/?tag=techpassive-20) links below are affiliate links, and I earn a commission if you buy through them. Every melting point, percentage and dimension here comes from manufacturer pages or the listing's own text, so you can re-check each one; none of it depends on the commission. I do not quote prices, because the same link shows different currencies depending on where you are.

**TL;DR**: three lines if you just want to buy the right thing.

**One, the general-purpose hand-soldering spool.** Sn63Pb37 is eutectic, so its melting point is a point — 183°C on the official chart — with no pasty range. 0.031 inch (labelled 0.80 mm) with core 66, which is 3.3% flux, covers the widest range of work: [Kester 24-6337-0027](https://www.amazon.com/dp/B00DE2QVIG?tag=techpassive-20), one-pound spool.

**Two, dirtier boards and less residue.** Same alloy, same diameter, flux dropped from 3.3% to 1.1% is a different part number: [Kester 24-6337-8800](https://www.amazon.com/dp/B005T8XC6C?tag=techpassive-20), whose bullets state "Flux %: 1.1 %" outright. Understand that this is the leanest flux in its group, not an upgrade.

**Three, when it has to be lead-free.** SAC305 melts over 217–220°C officially, 34°C above 63/37, so iron temperature and dwell time both change: [MG Chemicals 4900 SAC305](https://www.amazon.com/dp/B005T8UKL2?tag=techpassive-20), 0.032 inch, one pound.

## A spool carries four numbers, not one

Take the four apart and each answers a separate question. None substitutes for another.

**The alloy** answers when it turns liquid, and whether that is a point or a range. This decides whether you can judge a joint by feel, and what temperature the iron needs.

**The core number** answers how much flux is inside the wire. It is a catalogue code, not a percentage scale — the official table below shows why.

**The diameter** answers how much heat and how much metal you deliver per touch. At a fixed weight it also decides how long the spool is.

**The weight** answers how much metal is on the spool. Between weight and length sit density and cross-section, so the two are not one-to-one.

What you are holding is defined by all four at once, not by any single one. The thing retail pages do most often is compress all four into one title line and then drop the core number.

## Alloy: whether melting is a point or a range

A manufacturer's alloy chart writes each melting point as a single number or as a range. That difference is not a typesetting habit; it is physical.

| Alloy | Official melting range | Width |
|---|---|---|
| Sn63Pb37 | 183°C | 0°C |
| Sn60Pb40 | 183–190°C | 7°C |
| Sn50Pb50 | 183–216°C | 33°C |
| Sn40Pb60 | 183–238°C | 55°C |
| Sn35Pb65 | 183–247°C | 64°C |
| Sn62Pb36Ag2 | 179°C | 0°C |
| Sn96.5Ag3Cu0.5 (SAC305) | 217–220°C | 3°C |
| Sn99.3Cu0.7 | 227°C | 0°C |
| Sn100 | 232°C | 0°C |
| Sn95Sb5 | 232–240°C | 8°C |
| Sn42Bi57Ag1 | 138°C | 0°C |

The column worth staring at is "width". The figure 183°C appears five times, but for Sn63Pb37 it is the melting point itself, while for Sn35Pb65 it is only where melting starts — that alloy does not become fully liquid until 247°C, and everything between is a 64°C pasty range in which a joint will crack if disturbed. The same manufacturer's FAQ says it plainly: Sn60Pb40 has a plastic range, Sn63Pb37 is eutectic and has none.

That explains a common confusion. For the same 60/40 alloy you can find 183, 188 and 190. The 183 is the solidus, the 190 is the liquidus, and 188 is a single nominal figure that secondary sources keep copying. None of the three is wrong, but only the range tells you the metal is mushy between 183 and 190.

There is a second layer: **183°C is not a working temperature.** The same FAQ gives 700–800°F for lead-free hand soldering, which is 371–427°C, roughly twice 183°C. Melting is only the threshold where flow begins; the heat still has to reach the pad, the lead and the surrounding copper.

## Core number: a lookup table with no ordering

This is the counter-intuitive part. The manufacturer's FAQ publishes a core-to-flux table with twelve entries:

| Core | Flux % | Core | Flux % |
|---|---|---|---|
| #05 | 0.50% | #45 | 4.50% |
| #12 | 1.20% | #50 | 1.10% |
| #22 | 2.20% | #58 | 2.20% |
| #28 | 2.80% | #60 | 6.00% |
| #30 | 3.00% | #66 | 3.30% |
| #40 | 0.60% | #70 | 4.40% |

Read that as a scale and it breaks immediately.

**#22 and #58 are both 2.20%.** Codes 36 apart, one value.

**#60 is 6.00%, #66 is 3.30%.** The higher number carries 45% less flux. If you buy on the instinct that bigger numbers are better, you buy this one backwards.

**#40 is 0.60%, less than half of #50 at 1.10%.** Yet #40 looks like a middle rung.

**The spread is 12x.** The leanest, #05, is 0.50%; the richest, #60, is 6.00%.

So the core number has to be looked up. That matters most on a product page, because some titles bury the core inside the part number: in 24-6337-8800 the 8800 encodes "245 no-clean flux plus core 50", which is 1.1%. The 3.3% version in the same family is 24-6337-0027. Identical alloy, identical diameter, identical weight, three times the flux — and neither title prints a percentage.

I would rather read the bullet points. The 24-6337-0010 listing states "Standard core 66 (3.3 percent flux)"; the 24-6337-8800 listing states "Flux %: 1.1 %". Those two sentences are worth more than the title.

## The percentage is a ratio, not a quantity

3.3% is a fraction by weight, not "a third of this wire is flux". The manufacturer's FAQ says "use a flux content of 2-3% by weight" when discussing lead-free hand soldering, and listings say "Standard flux core percentage at 2.2 percent". Both are by weight.

Convert to milligrams of flux per metre using the official densities (about 8.4 g/cc for Sn63Pb37, about 7.3 g/cc for lead-free) and the difference between ratio and quantity shows up:

| Diameter | Flux % | Solder per metre | Flux per metre |
|---|---|---|---|
| 0.50 mm (0.020 in) | 3.3% | 1.70 g | 56 mg |
| 0.80 mm (0.031 in) | 3.3% | 4.22 g | 139 mg |
| 0.80 mm (0.031 in) | 1.1% | 4.22 g | 46 mg |
| 1.50 mm (0.062 in) | 2.2% | 14.84 g | 327 mg |
| 1.50 mm (0.062 in) | 3.3% | 14.84 g | 490 mg |
| 0.81 mm (0.032 in, lead-free) | 2.2% | 3.79 g | 83 mg |
| 0.30 mm (0.012 in, lead-free) | 3.5% | 0.52 g | 18 mg |

Read it this way: **1.50 mm at 2.2% carries more flux than 0.80 mm at 3.3% — 2.3 times more.** The lower percentage wins because the thicker wire puts more metal, and therefore more flux, into every metre.

The reverse also holds. The thinnest wire, 0.30 mm, is labelled 3.5% — higher than 3.3% — yet carries only 18 mg per metre, under one seventh of the 0.031 inch wire. Thin wire is for small pads; it is not the tool that rescues an oxidised joint.

One more detail that gets missed: at the same diameter and the same percentage, lead-free wire carries about 13% less flux by mass, simply because the density is lower and the same volume weighs less. Switching from leaded to lead-free without changing the numbers on the spool does not keep the flux quantity constant.

## Diameter: the two units are not a conversion

Listings normally give two figures: 0.031 inch and 0.80 mm. They look like the same fact written twice; the second one is nominal.

Divide the eight pairs from the official catalogue and the error distribution looks like this:

| Official (inch) | Exact conversion | Official mm | Deviation | Area deviation |
|---|---|---|---|---|
| 0.020 | 0.508 mm | 0.50 | −1.6% | −3.1% |
| 0.025 | 0.635 mm | 0.60 | −5.5% | −10.7% |
| 0.031 | 0.787 mm | 0.80 | +1.6% | +3.2% |
| 0.040 | 1.016 mm | 1.00 | −1.6% | −3.1% |
| 0.050 | 1.270 mm | 1.27 | 0.0% | 0.0% |
| 0.062 | 1.575 mm | 1.50 | −4.8% | −9.3% |
| 0.093 | 2.362 mm | 2.50 | +5.8% | +12.0% |
| 0.125 | 3.175 mm | 3.00 | −5.5% | −10.7% |

The worst deviation is ±5.8%, which becomes −10.7% to +12.0% once squared into cross-section. The manufacturer is not making an error; the mm column is rounded to the standard integer dies. But if you use the mm figure to work out how much thicker one wire is than another, you will be systematically wrong. The 0.093 / 2.50 pair is the clearest case: by the official mm value the cross-section is 12% larger than an exact inch conversion gives.

The question that actually matters is how big the pad is and how wide the tip is. 0.020 inch suits fine pitch and rework wires, 0.031 is the default for through-hole and ordinary SMD, and 0.062 and up is for ground planes, shield cans and heavy leads where the thermal mass is large.

## Ounces: weight, not length

A one-pound spool states weight. How far one pound reaches depends entirely on diameter:

| Spool | Diameter | Length from official density |
|---|---|---|
| 1 lb | 0.020 in | about 874 ft (266 m) |
| 1 lb | 0.031 in | about 352 ft (107 m) |
| 1 lb | 0.062 in | about 100 ft (31 m) |
| 1 lb (lead-free) | 0.032 in | about 393 ft (120 m) |
| 1 oz | 0.031 in | about 22 ft (6.7 m) |
| 100 g (lead-free) | 0.30 mm | about 636 ft (194 m) |

This answers a practical question: **how long will a pound last.** A pound of 0.020 inch is 874 feet; a pound of 0.062 inch is 100 feet — an 8.7x difference. Budget on "a pound lasts about a year" and coarse wire will blow the budget.

It also explains a manufacturer claim. MG's lead-free listing says "About 14% longer by weight than leaded solder wires". The cause is the density difference: 8.4 against 7.3 gives about 15% more length for the same mass. The manufacturer says 14%, I get 15.1% from the two densities, and the two numbers agree closely enough to trust.

## Six spools currently on sale, and who each is for

I checked the title and bullets on all six and mapped each part number back to the official table. Prices are not quoted, because the same link shows different currencies by region.

### Kester 24-6337-0027: the general-purpose spool at 3.3%

Sn63Pb37, 0.031 inch (labelled 0.80 mm), core 66, 3.3%, one pound. The official catalogue part number for that exact combination is 2463370027, and the "183°C" in the listing title matches the alloy chart. Link: [Kester 24-6337-0027](https://www.amazon.com/dp/B00DE2QVIG?tag=techpassive-20).

**Real drawbacks**: it contains lead, so any RoHS context rules it out. The title gives "183°C" but not the core, so the 3.3% has to be looked up. One pound at 0.031 inch is about 352 feet, more than a hobbyist will finish in years, and an opened spool needs protection from humidity and oxidation or the surface oxidises before the spool runs out.

### Kester 24-6337-8800: the same wire with 1.1% flux

Also Sn63Pb37, 0.031 inch, one pound, but core 50 and 1.1% flux. The bullets state "Flux %: 1.1 %", "Flux Type: No Clean" and "Alloy Type: Eutectic Alloys", which matches the official table. Link: [Kester 24-6337-8800](https://www.amazon.com/dp/B005T8XC6C?tag=techpassive-20).

**Real drawbacks**: this is the leanest flux in its group at 46 mg per metre, a third of the 3.3% wire. The FAQ notes that no-clean fluxes are traditionally built on weak organic acids, solder more slowly, and de-activate more readily under excessive heating. On an oxidised board or a previously desoldered pad you will need liquid flux alongside it. It contains lead as well. One more thing worth flagging on its page: the body text says "classified as ROL0 per J-STD-004", while the specification table on the same page lists "Contains Halogen" for every row. Those two fields read as contradictory. I do not have the J-STD-004 text to decide whether the "0" permits trace halides, so I am reporting the conflict rather than picking a side for you.

### Kester 24-6337-0010: 0.020 inch for fine pitch

Sn63Pb37, 0.020 inch (labelled 0.50 mm), core 66, 3.3%, one pound. Its bullets state "Standard core 66 (3.3 percent flux)" — rare in this set for naming both the core and the percentage. Link: [Kester 24-6337-0010](https://www.amazon.com/dp/B00068IJWC?tag=techpassive-20).

**Real drawbacks**: 56 mg of flux per metre, four tenths of the 0.031 inch wire. Thin wire also means low thermal capacity: on a ground pad or a shield can with a lot of copper, heat builds visibly slower than with thicker wire and you have to feed it several times. Contains lead.

### MG Chemicals 4900 SAC305: when it must be lead-free

Sn96.5Ag3Cu0.5, 0.032 inch (0.81 mm), one pound. The bullets claim "Alloy exceeds J-STD-006C and meets ASTM B 32", "Flux meets J-STD-004B" and "About 14% longer by weight than leaded solder wires". Link: [MG Chemicals 4900 SAC305](https://www.amazon.com/dp/B005T8UKL2?tag=techpassive-20).

**Real drawbacks**: the official range is 217–220°C, 34°C above 63/37 at 183°C, so iron temperature and dwell time both change and heat-sensitive parts or already-fitted plastic need care. The listing does not give a core number, only "No Clean". When I tried MG's own site this round I hit a human-verification page and could not retrieve their PDF data sheet, so for this one the percentage rests on the listing alone and I have no second manufacturer source — stated plainly rather than papered over.

### Weller WSW SAC L0: 0.3 mm, the thin-wire option

SAC305, 0.3 mm (0.012 inch), 3.5% flux, 100 g. The bullets emphasise "100% continuous flux core" and "reduced splash". Link: [Weller WSW SAC L0](https://www.amazon.com/dp/B09LDCVLBG?tag=techpassive-20).

**Real drawbacks**: 18 mg of flux per metre, under one seventh of the 0.031 inch wire, so it will not rescue an oxidised pad. 100 g is 3.5 ounces; at 0.3 mm that works out to about 636 feet, which looks generous until you notice how fast thin wire is consumed. The page showed "Only 9 left in stock" when I fetched it. The title says 0.3 mm while 0.012 inch converts to 0.3048 mm, a 1.6% gap — the nominal-value effect from the previous section.

### Kester 44 in a one-ounce tube: for trying it out

Sn63Pb37, 0.031 inch, RMA rosin, one ounce. Link: [Kester 44 one-ounce tube](https://www.amazon.com/dp/B00AVLM4SO?tag=techpassive-20).

**Real drawbacks**: this one is repackaged by a third party — the page itself says "Specially packed by TekLine Supply" — so it is not an original factory spool. The bullets render 63/37 as "67/37", a typo that still misleads. The same page gives 0.031 inch in the title and ".020 inch diameter" in the bullets, two diameters at once. And "1-ounce contains approx 24 feet" comes to about 22 feet when I run the official density, a 9% gap. It is a reasonable way to try the feel of a wire; it is not a main spool.

## A ten-minute check before you order

Four questions, in this order, and you will rarely buy wrong.

**First, fix the alloy.** Leaded or lead-free, decide before anything else. Once the alloy is fixed, the melting range is fixed and most of the iron temperature is fixed with it.

**Second, look up the melting range in the official chart.** Do not stop at a single number in a title. If you see one number, ask whether the alloy is eutectic; if it is not, that number is probably just the solidus.

**Third, translate the core number into a percentage.** Then convert the percentage into an absolute amount per metre using the diameter — a higher percentage does not mean more flux.

**Fourth, divide weight by diameter to get length.** Whether a pound is 350 feet or 100 feet is a function of diameter, and the gap is 8.7x.

For the rest of the rework bench, three posts on this site continue the thread: the [portable soldering iron showdown](https://yaohehe.github.io/2026-09-30-2026-soldering-iron-showdown-for-programmers-pinec-en.html) covers which iron to buy, [how to read fume-absorber filter specs](https://yaohehe.github.io/2026-11-02-solder-fume-absorbers-reading-hakko-and-weller-spe-en.html) covers where the smoke goes, and the [ESD mat guide](https://yaohehe.github.io/2026-11-04-esd-mat-guide-three-resistance-numbers-three-jobs-en.html) covers where the static goes. Together with this one, that is four corners of one bench.

## FAQ

Q: The spool says 183°C. Is that the temperature I should set my iron to?

A: No. 183°C is where Sn63Pb37 melts, meaning where it starts to become liquid. The manufacturer's FAQ gives 700–800°F (371–427°C) at the tip for lead-free hand soldering, roughly twice the melting point. The heat has to serve the pad, the lead and the surrounding copper, and it has to do so within a few seconds. Set 183°C and you get a blob of unmelted solder.

Q: Does a bigger core number mean more flux?

A: No. The official twelve-entry table is not monotonic. #60 is 6.00% while #66 is 3.30%; #22 and #58 are both 2.20%; #40 is 0.60%, less than #50 at 1.10%. The core number is a catalogue code and has to be looked up.

Q: If it says No Clean, do I really not have to clean the board?

A: That depends on the flux chemistry, not on those two words. The manufacturer describes 245 as producing "visually acceptable assemblies without cleaning" — a statement about appearance. The water-soluble 331 on the same site is described as leaving residue that can be removed with a heated water rinse. Those point in different directions. If you plan conformal coating, or the board will live in high humidity, follow the manufacturer's cleaning guidance rather than the label.

Q: Do I have to replace my iron to go lead-free?

A: Not necessarily the machine, but temperature, dwell time and tip condition all change. SAC305 is officially 217–220°C, 34°C above 63/37. The FAQ notes that lead-free solder has slightly higher surface tension and wets more slowly, and recommends 2–3% flux content by weight plus a higher tip temperature. If your iron has no temperature readout and only low/medium/high, then yes, replace it.

Q: How long will a one-pound spool actually last?

A: It depends on diameter. Using the official 8.4 g/cc density, one pound of 0.020 inch is about 874 feet, 0.031 inch about 352 feet, and 0.062 inch about 100 feet. For board repair, a pound of 0.031 inch lasts a long while. For small batches, a one-ounce tube is the better shape of the problem.

## What to remember

Solder wire is the consumable that looks like it has nothing to choose, yet it compresses four independent variables into one package: alloy, core number, diameter, weight. Get any one wrong and what arrives is not the wire you thought you ordered.

The line worth keeping is this: **the core number is not a scale, it is a lookup.** Across the twelve official entries the number and the percentage are not even in the same order, and the ends differ by 12x. The second thing to keep is that **whether melting is a point or a range depends on whether the alloy is eutectic, and 183°C shows up for five different alloys because it is only the solidus.**

Every figure here can be re-checked; the official pages are named in the text. If the spool in your hand has no core number printed on it, look the part number up in the manufacturer's catalogue once — that is worth more than any number of "works great" reviews.
