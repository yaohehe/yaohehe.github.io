---
title: "Hakko T18 tips: 34 part numbers, decoded"
lang: en
slug: 2026-12-09-hakko-t18-tips-34-part-numbers-decoded-en
published: 2026-12-09
html_url: https://yaohehe.github.io/2026-12-09-hakko-t18-tips-34-part-numbers-decoded-en.html
kind: affiliate
tags: [Hakko T18, soldering tips, part numbers]
has_affiliate_links: true
---

A soldering tip is the only part of a station that wears out, and the only part whose name is routinely read as if it were a spec sheet. Hakko's T18 line has 34 tips on the official distributor's catalogue, split into 7 shape families, and the numbering uses at least four rules that do not agree with each other: the digits after D and C are millimetres, the digits after S are just an index, the 35 in K35 is 3.5 mm times ten, and B, BL, I and SB carry no digits at all.

I actually pulled the official width, angle, plating note and list price for all 34 and compared them. Three results came out backwards from what the catalogue implies. First, seven in ten tips are bevels or chisels, and only three are true cones. Second, three of the numbers do not match the real width, by up to 0.2 mm. Third, two numbering systems are on sale side by side, and in all 11 matched pairs the old number costs more and is usually out of stock.

This post contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links. If you buy through them the site may earn a commission, and it does not change what you pay. Dimensions and prices come from Hakko's own site and the official distributor hakkousa.com. Data source: public web, as of 2026-12-09. Prices are the distributor's list price; [Amazon](https://www.amazon.com/?tag=techpassive-20)'s actual price and stock change and should be checked on the product page.

*Five checks before you buy a tip · diagram drawn from this article*

## First: T18 fits a handpiece, not a station

The first question most people ask is whether their station takes T18, and that question is already wrong. The official compatibility line for the T18 series names six handpieces: 900M-ESD, 907-ESD, 913, FX-8801, FX-8802 and FX-8803. No station model appears anywhere in that list, because the tip goes into the handpiece and the handpiece goes into the station.

The difference only hurts when you get it wrong. The FX-888D and the FX-888DX both use the FX-8801 handpiece, so both stations share all 34 T18 tips. The FX-971 uses the FX-9701 handpiece, which is not on that list. Same brand, same job, incompatible tips.

One more fact that only matters in 2026: Hakko's own product page marks the FX-888D as discontinued, dated 2024/03, with the FX-888DX as successor. The same page states that service parts and consumable parts remain available, so T18 tips do not disappear with the station. But the [Amazon](https://www.amazon.com/?tag=techpassive-20) listings that still sell on the FX-888D name are selling old stock or bundles, not current production.

## TL;DR

- **Check the handpiece first.** T18 fits 900M-ESD, 907-ESD, 913, FX-8801, FX-8802 and FX-8803. That is six handpieces, not station models.
- **The catalogue is not tip-heavy.** Of 34 tips, 15 are bevels and 10 are chisels, 73.5% together. Only 3 are cones and 2 are needles.
- **Read the number as a tier, not a size.** C2 is 2.1 mm, C3 is 3.2 mm, C4 is 4.2 mm: the digit is the width rounded down. All 8 D-family tips are exact.
- **The angle is not in the name.** C1 is 60 degrees, C2 through C5 are 45. One family, two angles.
- **CF does not cost more.** C1 and CF1 are both $7.47, and the C2/CF2, C3/CF3, C4/CF4 pairs match too. Four pairs, zero premium.
- **Do not buy the old number.** All 11 matched 900M-T pairs cost more, by 10.2% to 25.4%, and 9 of 12 old numbers are out of stock.
- **When in doubt, use the box tip.** The FX-888DX ships with a T18-D16. Solder for a week, count your joints by the six categories below, then add one or two tips.

## 25 of 34 tips are bevels or chisels; only 3 are cones

The distributor's filter panel splits the 34 tips into 7 shape groups, and those counts say more than any buying advice:

| Shape | Tips | Share | Examples |
|---|---|---|---|
| BEVEL | 15 | 44.1% | T18-C2 / C3 / CF15 |
| CHISEL | 10 | 29.4% | T18-D16 / D24 / DL32 |
| CONICAL | 3 | 8.8% | T18-B / BL / SB |
| KNIFE | 2 | 5.9% | T18-K / K35 |
| NEEDLE | 2 | 5.9% | T18-I / IS |
| BENT CONICAL | 1 | 2.9% | T18-BR02 |
| SMD | 1 | 2.9% | T18-S4 |

Bevels and chisels come to 25 tips, 73.5% of the line. That ratio is not laziness on the manufacturer's part; it is the shape of soldering work. Most joints want a face that can sit flat on a pad, not a point that can be poked into one. A fine point earns its keep on sub-0.5 mm pitch, on fly wires and on single-pin touch-ups, which are a small share of the joints on a board and a large share of the rework.

There is also a place where the catalogue disagrees with itself. T18-S4 is titled "Conical Sharp Tip" on its product page, but the filter panel files it under SMD. One tip, two categories. By geometry it does look like a needle (R0.125 mm); by purpose it is built for SMD leads. Buy by the dimension, not by the category label.

## The number in the name is the width rounded down

Write out the official description for the 7 C-family tips and compare the digit to the real width, and the rule appears immediately:

| Tip | Digit | Official width | Delta |
|---|---|---|---|
| T18-C05 | 0.5 | 0.5 | 0 |
| T18-C08 | 0.8 | 0.8 | 0 |
| T18-C1 | 1.0 | 1.0 | 0 |
| T18-C2 | 2 | 2.1 | +0.1 (+5.0%) |
| T18-C3 | 3 | 3.2 | +0.2 (+6.7%) |
| T18-C4 | 4 | 4.2 | +0.2 (+5.0%) |
| T18-C5 | 5 | 5.0 | 0 |

The rule is "take the integer part": 2.1 becomes 2, 3.2 becomes 3, 4.2 becomes 4. Widths that are already whole or half numbers get a two-digit or one-digit form instead: 05, 08, 1, 5. So the digit after C is a tier code, not a rounded millimetre figure.

Two tenths of a millimetre sounds trivial until it lands on 0.5 mm pitch, where it is 40% of the gap. You buy a 3 mm bevel to drag a 0.5 mm part, receive a 3.2 mm bevel, and sweep straight across the two neighbouring pins. This is also why the D family deserves more trust at the same price: D08 is 0.8, D12 is 1.2, D16 is 1.6, D24 is 2.4, D32 is 3.2, DL2 is 2, DL12 is 1.2 and DL32 is 3.2. All 8 are exact to 0.1 mm.

The S family runs on a different logic entirely, where the digit has nothing to do with size: S3 is 5.2 mm wide, S9 is 1.2 mm, S4 is R0.125 mm, S6 is 1.7 mm, S7 is 1.6 mm, SB is R0.2 mm. S behaves like a pool of special-order tips where the number only has to be unique. The K family is different again: K has no digits and is 5 mm, while K35 has digits and is 3.5 mm, because 35 is 3.5 times ten. BR02 follows the same pattern: 02 means R0.2 mm.

One line to remember: D digits are millimetres, C digits are millimetres rounded down, K and BR digits are millimetres times ten, and S digits are nothing at all.

## The angle is not in the name: C1 is 60 degrees, C2 is 45

A bevel's angle decides how it sits on a pad, and 45 versus 60 degrees feels completely different when you drag-solder. Yet none of the 15 bevels carries its angle in the part number. You have to look it up:

- 45 degrees, 10 tips: C05, C08, C2, C3, C4, C5, CF2, CF3, CF4, CSF25
- 60 degrees, 5 tips: C1, CF1, CF15, S6, S7

That produces a counter-intuitive pair: C1 and C2 differ by one digit in the name, 15 degrees in angle and 1.1 mm in width. Buy C1 as "a smaller C2" and you get a different contact geometry, not a smaller version of the same thing.

The same trap appears twice at the 1.6 mm tier. CF15 is 1.6 mm at 60 degrees, 13.5 mm long. S7 is 1.6 mm at 60 degrees, 14.5 mm long. The dimensions are nearly identical, and the only real difference is the line on CF15 that reads "TINNED FACE ONLY", meaning only the face is wettable. The prices are $8.67 against $6.07, a gap of $2.60, or 42.8%.

Which means: in the T18 line, the same width and the same angle do not guarantee the same tip. Plating extent is a third independent variable.

## CF is not a price tier, it is a flow restrictor

Plenty of buyers assume CF is the upgraded C and therefore costs more. Four same-size pairs kill that assumption:

| Pair | C price | CF price | Delta |
|---|---|---|---|
| 1.0 mm / 60 deg | C1 $7.47 | CF1 $7.47 | $0 |
| 2.1 mm / 45 deg | C2 $6.47 | CF2 $6.47 | $0 |
| 3.2 mm / 45 deg | C3 $6.47 | CF3 $6.47 | $0 |
| 4.2 mm / 45 deg | C4 $6.47 | CF4 $6.47 | $0 |

All four match. The CF prefix does not [mean](https://yaohehe.github.io/2026-11-14-laser-engravers-what-40w-and-class-1-really-mean-en.html) a more expensive material; it changes exactly one thing, the wettable area, narrowing it from the whole bevel to the face alone. The official "TINNED FACE ONLY" note is the entire difference.

That difference works in opposite directions on two kinds of job. Drag-soldering a multi-pin IC, a fully tinned bevel picks up a little extra solder at every pin and raises the odds of a bridge; a face-only tip keeps the solder in one small area and moves like a pen. Soldering a large pad or reflowing a thermal pad, you want the whole bevel wet, and CF becomes the handicap.

So the right way to read CF is not "upgraded" but "current-limited". It does not cost more. It does narrow the jobs it is good at.

## The L suffix costs $1.00, but B gets thinner when it grows

The line has three pairs of standard length, 14.5 mm, against long length, 22.5 mm, and the premium is tidy enough to look like a pricing rule:

| Pair | Standard | Long | Delta | Width change |
|---|---|---|---|---|
| Chisel 1.2 | D12 $6.47 | DL12 $7.47 | +$1.00 | 1.2 to 1.2 |
| Chisel 3.2 | D32 $6.47 | DL32 $7.47 | +$1.00 | 3.2 to 3.2 |
| Conical R0.5 | B $6.47 | BL $7.47 | +$1.00 | R0.5 to R0.2 |

Eight extra millimetres costs $1.00 every time, and in the D family the rule holds cleanly: DL12 and DL32 keep the exact width of the standard tip and only get longer. But when B becomes BL, length goes from 14.5 to 22.5 mm, up 55.2%, while the point radius drops from R0.5 to R0.2, down 60%.

In other words, a conical tip that grows longer must grow finer. A long, blunt cone does not exist in T18. If you need reach and some stiffness together, move to the DL chisels, or come in from the side with the bent BR02.

BR02 is the only bent tip in the 34: R0.2 mm, bent 30 degrees, 4 mm bent section, 10.5 mm overall, listed at $10.77. That is $3.10, or 40.4%, above the straight needle I at $7.67. You are paying for reach, not for soldering quality. A bent tip has a longer heat path, so at the same set temperature it struggles more on a big joint.

## The old 900M numbers: 11 pairs, all more expensive, mostly out of stock

Before T18, the same geometries were sold under 900M-T part numbers. The distributor's approach is to keep the old page and add a note that the tip "is replaced by" the new number. Put the 11 matched prices side by side and there is no exception:

| Old number | Old price | Old stock | New number | New price | Premium |
|---|---|---|---|---|---|
| 900M-T-0.2RB | $11.87 | Out | T18-BR02 | $10.77 | +10.2% |
| 900M-T-0.5C | $9.87 | In | T18-C05 | $8.67 | +13.8% |
| 900M-T-0.8C | $9.87 | Out | T18-C08 | $8.67 | +13.8% |
| 900M-T-0.8D | $8.27 | Out | T18-D08 | $7.47 | +10.7% |
| 900M-T-1.2D | $7.17 | Out | T18-D12 | $6.47 | +10.8% |
| 900M-T-1.2LD | $8.87 | Out | T18-DL12 | $7.47 | +18.7% |
| 900M-T-1.5CF | $9.87 | In | T18-CF15 | $8.67 | +13.8% |
| 900M-T-1.6D | $7.17 | Out | T18-D16 | $6.47 | +10.8% |
| 900M-T-1C | $9.37 | Out | T18-C1 | $7.47 | +25.4% |
| 900M-T-1CF | $9.37 | Backorder | T18-CF1 | $7.47 | +25.4% |
| 900M-T-2.4D | $7.17 | Out | T18-D24 | $6.47 | +10.8% |

Eleven out of eleven cost more, from 10.2% to 25.4%, median 13.8%. Of the 12 old numbers, only 2 are in stock, 9 are out and 1 is on backorder. Paying more for a scarce old number only makes sense if you still run a 936-series station that knows nothing else.

One trap hides in that table. 900M-T-1.5CF maps to T18-CF15: the old number says 1.5, the new number says 15, and the official description for CF15 says 1.6 mm. The [Amazon](https://www.amazon.com/?tag=techpassive-20) listing for that tip is titled "1.5 mm/60deg x 13.5mm", copying the old number.

One tip, four numbers: old 1.5, new 15, official spec 1.6, [Amazon](https://www.amazon.com/?tag=techpassive-20) title 1.5. Two conventions, four figures.

## The decision tree: six branches and one fallback

Collect every constraint above into a tree and ask five questions in order.

**Question one: is your handpiece on the list?** Only proceed if it is one of 900M-ESD, 907-ESD, 913, FX-8801, FX-8802 or FX-8803. If not, stop here; changing the handpiece is cheaper than changing tips.

**Question two: what shape are your joints?**

- Through-hole and pads 1.5 mm or larger: chisel D family, start at D16, go to D24 or D32 for bigger pads.
- Multi-pin SMD to drag-solder, 0.5 to 1.27 mm pitch: bevel C family, start at C2, step up to C3 as pitch tightens.
- Constant bridging and you want less solder: bevel CF family, CF2 or CF3, face-limited.
- Under 0.4 mm pitch, 0402 rework, fly wires: needle I, IS or SB, or S4 by dimension.
- Desoldering, scraping, fixing bridges, sweeping a row of SMD leads: knife K or K35.
- Tall parts blocking the joint: bent BR02.

**Question three: can you reach the joint?** If not, go long, but remember only the D family keeps its width when it lengthens. B drops from R0.5 to R0.2.

**Question four: new number or old number?** The new number is cheaper and better stocked. The old number is only for old stations.

**Question five: still unsure?** Fall back to the tip in the box. The FX-888DX ships with a T18-D16, a 1.6 mm chisel. Solder with it for a week, sort your joints into the six categories above, then add the one or two shapes you actually kept reaching for.

## Six tips, one at a time

These six cover the most common landing points in the branches above. Prices are the distributor's list price; check the [Amazon](https://www.amazon.com/?tag=techpassive-20) page for the current figure.

**Hakko FX-888DX station**: if you do not own a handpiece yet, this is the starting point. The official spec is specific: 100W at 120VAC for the station, a 50 to 480 degrees C range, plus or minus 1.0 degree C stability at idle, ESD safe, 100 by 120 by 120 mm, made in Malaysia. The bundled FX-8801 handpiece is 65W at 26VAC, with tip-to-ground resistance under 2 ohms and tip-to-ground potential under 2 mV. The box includes a T18-D16. One number gets missed here: the station says 100W, the standard handpiece draws 65W, and the higher-capacity FX-8806 handpiece (95W) is a separate purchase. That upgrade has a catch: the FX-8806 takes T32 tips, as the official accessory page states (it ships with a T32-D24), so none of your T18 tips fit it. "100W station" does not [mean](https://yaohehe.github.io/2026-11-15-document-scanners-what-ppm-and-duty-cycle-really-m-en.html) 100W at the tip, and "upgrade to 95W" does not mean your T18 tips come along. On [Amazon](https://www.amazon.com/?tag=techpassive-20): [FX-888DX station (B0F55YPC2T)](https://www.amazon.com/dp/B0F55YPC2T?tag=techpassive-20).

*Hakko FX-888DX soldering station official product photo main · Image source: official product page / brand media*

*Hakko FX-888DX soldering station official product photo detail 1 · Image source: official product page / brand media*

*Hakko FX-888DX soldering station official product photo detail 2 · Image source: official product page / brand media*

**T18-D16 chisel, 1.6 mm**: list price $6.47, the cheapest tier in the D family and the official standard tip. It is 1.6 mm wide and 14.5 mm long, and its digit matches its width exactly. This is the default answer when you do not know what to buy: through-hole, wires, pin headers and larger SMD pads all work. The [Amazon](https://www.amazon.com/?tag=techpassive-20) title says "1.6mm x 14.5mm", which matches the official description, one of the rare cases where the listing is right. Link: [T18-D16 (B004OR9BV4)](https://www.amazon.com/dp/B004OR9BV4?tag=techpassive-20).

*Hakko T18-D16 chisel tip official product photo main · Image source: official product page / brand media*

*Hakko T18-D16 chisel tip official product photo detail 1 · Image source: official product page / brand media*

*Hakko T18-D16 chisel tip official product photo detail 2 · Image source: official product page / brand media*

*Hakko T18-D16 chisel tip official product photo detail 3 · Image source: official product page / brand media*

*Hakko T18-D16 chisel tip official product photo detail 4 · Image source: official product page / brand media*

**T18-C3 bevel, 3.2 mm at 45 degrees**: list price $6.47, official description 3.2 mm, 45 degrees, 14.5 mm long. It is the middle of the C family and drags 0.65 mm SOP and 1.27 mm headers comfortably. Note that its digit says 3 while its width is 3.2, a 6.7% gap, and the [Amazon](https://www.amazon.com/?tag=techpassive-20) title rounds it away entirely with "T18-C3 (3mm)". Plan your clearance around 3.2, not 3. Link: [T18-C3 (B00744EHRW)](https://www.amazon.com/dp/B00744EHRW?tag=techpassive-20).

*Hakko T18-C3 bevel tip official product photo main · Image source: official product page / brand media*

*Hakko T18-C3 bevel tip official product photo detail 1 · Image source: official product page / brand media*

**T18-CF15 bevel, 1.6 mm at 60 degrees, face-only tinning**: list price $8.67, the larger end of the CF family. Its value is not the size but the "TINNED FACE ONLY" note: solder stays on the face, so drag-soldering is physically limited in how much it can feed. It also carries the messiest numbers in this article, with the old 900M-T-1.5CF at 1.5, the new number at 15, the official spec at 1.6 and the [Amazon](https://www.amazon.com/?tag=techpassive-20) title at 1.5. To confirm you received a CF, look for the absence of plating beyond the face. Link: [T18-CF15 (B004OR9BLO)](https://www.amazon.com/dp/B004OR9BLO?tag=techpassive-20).

*Hakko T18-CF15 bevel tip official product photo main · Image source: official product page / brand media*

*Hakko T18-CF15 bevel tip official product photo detail 1 · Image source: official product page / brand media*

*Hakko T18-CF15 bevel tip official product photo detail 2 · Image source: official product page / brand media*

*Hakko T18-CF15 bevel tip official product photo detail 3 · Image source: official product page / brand media*

*Hakko T18-CF15 bevel tip official product photo detail 4 · Image source: official product page / brand media*

**T18-SB conical, R0.2 mm**: list price $8.67, radius 0.2 mm, length 13.2 mm. This tier exists for sub-0.4 mm pitch, single-pin touch-ups and fly wires, and it is one of the few genuinely fine tips in the 34. A 0.2 mm radius means very little thermal mass, so it loses temperature the moment the pad is bigger than a pin. It should not be your only tip. Its name has no digits at all, so the size can only be looked up. Link: [T18-SB (B004OR6C2U)](https://www.amazon.com/dp/B004OR6C2U?tag=techpassive-20).

*Hakko T18-SB conical tip official product photo main · Image source: official product page / brand media*

*Hakko T18-SB conical tip official product photo detail 1 · Image source: official product page / brand media*

*Hakko T18-SB conical tip official product photo detail 2 · Image source: official product page / brand media*

*Hakko T18-SB conical tip official product photo detail 3 · Image source: official product page / brand media*

*Hakko T18-SB conical tip official product photo detail 4 · Image source: official product page / brand media*

**T18 chisel five-pack, D08 / D12 / D24 / D32 / S3**: buying five at once covers the 0.8 to 5.2 mm chisel range for less than the single-tip sum. It is positioned as "get the chisels done in one order" and suits people who already know they solder through-hole and wires. Note that S3 is not a member of the chisel size sequence: it is a special at 5.2 mm wide and 18 mm long, wider and longer than D32. Link: [T18 chisel five-pack (B013WII72Y)](https://www.amazon.com/dp/B013WII72Y?tag=techpassive-20).

*Hakko T18 chisel five-pack official product photo main · Image source: official product page / brand media*

*Hakko T18 chisel five-pack official product photo detail 1 · Image source: official product page / brand media*

## The real flaws, one per product

- **FX-888DX**: the station is rated 100W but the standard handpiece is 65W, so a large pad still pulls the temperature down. Reaching 95W means buying the FX-8806, and that handpiece switches to T32 tips, so T18 no longer applies: a power upgrade means a whole new tip family. The same official page also carries two temperature ranges: the marketing block says 50 to 450 degrees C, the spec table says 50 to 480. That is a 30 degree gap. Use the spec table, but do not expect every page to agree.
- **T18-D16**: as a standard tip it is a brick on 0.5 mm pitch, and dragging it across fine pins bridges them. It is also not universal: on a large thermal pad, a 1.6 mm contact face cannot carry the heat.
- **T18-C3**: the name says 3, the tip is 3.2, and the [Amazon](https://www.amazon.com/?tag=techpassive-20) title says 3 mm. Of the three figures only the official description is right. At 45 degrees it is still too wide for 0.4 mm pitch, so it is not the finest option.
- **T18-CF15**: the messiest numbers in the line, with 1.5, 15 and 1.6 all referring to the same tip, and face-only tinning means not enough wetted area for a large pad. At $8.67 it is 42.8% above the same-size S7 at $6.07, and what you buy is flow limitation, not better material.
- **T18-SB**: with R0.2 the thermal mass is tiny, so any pad over 1 mm pulls the temperature down, and the point deforms when it is dragged across pads repeatedly. Second tip only, never the workhorse.
- **Five-pack**: S3 sitting inside it invites the assumption that it is "the big one in the D series", when it is a 5.2 mm special in a different sequence. And a pack is sold whole, so you pay for the two you will not use.

## FAQ

**The FX-888D is discontinued. Do my T18 tips still work?**

Yes. The official note is that the station is discontinued as of 2024/03, and the same page states that service and consumable parts remain available. T18 tips fit the FX-8801 handpiece, which both the FX-888D and the FX-888DX use, so the tips are fully shared.

**Can 900M-T and T18 be swapped?**

The geometries are the same batch, and the official mapping is "this tip is replaced by" the new number, with 11 pairs matching one to one. But the new numbers are uniformly cheaper, by 10.2% to 25.4%, and better stocked, so unless you only own a 936-series station there is no reason to buy the old number.

**Is C2 2 mm or 2.1 mm?**

The official description says 2.1 mm. One [Amazon](https://www.amazon.com/?tag=techpassive-20) listing titles it 2.0 mm, which is just the part-number digit copied into the size field. Plan for 2.1.

**Does CF cost more than C?**

No. C1 and CF1, C2 and CF2, C3 and CF3, C4 and CF4 are all priced identically. The expensive one is CF15, because it is not a variant of any C tip but an independent size, and the 42.8% gap only appears when you compare it against a special like S7.

**How long does a tip last, and when should I replace it?**

Hakko does not publish an hour rating, only the direction of the criterion: the FX-888D page notes that a lower set temperature reduces oxidation, and oxidation shortens tip life. In practice the test is whether the face still holds solder. A dark patch that will not wet no matter how much solder you add, and will not wipe off, is the signal to replace.

**Why does the same official page show two temperature ranges?**

The FX-888DX marketing block says 50 to 450 degrees C and the spec table says 50 to 480. The spec table lists parameters one by one, so use it; the marketing figure is more likely carried over from an earlier model or a different one. This kind of mismatch is common on manufacturer pages, and the spec table is the tiebreaker.

## Closing

The hard part of buying a soldering tip is not memorising shapes. It is accepting that the part number is not a spec sheet. In the 34, the D digits are exact to 0.1 mm, the C digits are rounded down by up to 0.2 mm, the S digits mean nothing, and the K and BR digits need multiplying by ten. Angle, length and plating extent are all absent from the name.

So the only approach that saves time is this order: confirm the handpiece, pick the family by joint shape, look up the dimension, and only then look at the price. Skip the first three steps and buy whatever looks most versatile, and you will usually end up with a bevel that is 0.2 mm too wide, wicking solder off a fine-pitch [chip](https://yaohehe.github.io/2026-10-20-displaylink-in-2026-chip-limits-hdcp-gaps-driver-t-en.html) for the rest of the afternoon.

Data source: public web, as of 2026-12-09. Dimensions, angles, plating notes and list prices come from Hakko's own site (hakko.com) and the official distributor hakkousa.com, specifically the T18 series, 900M series and FX-888DX product pages. Prices are distributor list prices; [Amazon](https://www.amazon.com/?tag=techpassive-20)'s actual price and stock should be checked on the product page.
