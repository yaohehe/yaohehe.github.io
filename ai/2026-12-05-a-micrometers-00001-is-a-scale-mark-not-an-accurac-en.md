---
title: "A Micrometer's 0.0001 Is a Scale Mark, Not an Accuracy"
lang: en
slug: 2026-12-05-a-micrometers-00001-is-a-scale-mark-not-an-accurac-en
published: 2026-12-05
html_url: https://yaohehe.github.io/2026-12-05-a-micrometers-00001-is-a-scale-mark-not-an-accurac-en.html
kind: affiliate
tags: [micrometer, precision measurement, amazon picks]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-12-05-mitutoyo-00001.html
---

You read 12.703 mm off the sleeve, and the last digit is a 3. How much is that 3 worth? The listing tells you the graduation is 0.001 mm. The manufacturer datasheet tells you the maximum permissible error is ±0.002 mm. Both statements are true, and they are not about the same thing. The first is **how fine your eye can resolve the scale**. The second is **how much the instrument is allowed to be wrong**. Treat them as one number and you will pay for a machine labelled 0.0001 inch without getting the accuracy that phrase implies.

While putting this piece together I did something unglamorous: I put the Mitutoyo 193 series datasheets, the 192 series height gage datasheet, and the spec tables of the Fowler and Starrett listings side by side on one screen, and read only the numbers, not the adjectives. What I found is that inside a single 193 series, 0.0001 inch turns up three times and means something different each time. And the 24-inch 192-152 height gage lists a 0.001 inch graduation next to a ±0.002 inch error limit — the graduation is twice as fine as the error. That is not a typo. Those two columns were always meant to be read separately.

*What each of the four numbers governs · diagram drawn from this article*

Product links in this piece are [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links; ordering through them may earn this site a commission at no extra cost to you. Prices and stock are buybox readings at press time.

## One 0.0001, four places on the page

Every figure below comes from Mitutoyo's own catalogue and datasheets, for model 193-211 (0-1 inch, friction thimble version):

- **Graduation 0.0001 inch** — 0.001 inch per sleeve division, with a vernier on top for the fourth digit
- **Maximum permissible error E MPE ±0.0001 inch** — the instrument's error ceiling, exactly one division
- **Variation in length V MPE 0.00012 inch** — how far repeated readings of the same part may scatter
- **Parallelism 0.00008 inch, flatness 0.000024 inch** — the geometry of the two measuring faces themselves

All four are in inches, all four run to four decimal places, and they mean resolution, accuracy, repeatability and geometry respectively. Collapse them into "0.0001 accuracy" and the only thing you can argue about at acceptance is adjectives.

One more thing about parallelism. The 193 series catalogue writes it as **(2 + R/100) µm**, where R is the maximum range in millimetres. A 0-25 mm model works out to 2.25 µm; a 100 mm model to 3 µm. **Parallelism is not a fixed number; it travels with the range.** The same is true of E MPE, which moves from ±0.0001 inch on the 0-1 inch model to ±0.00015 inch on the 3-4 inch model — a factor of 1.5, sitting one row down in the same datasheet.

## TL;DR: pick the range first, then the thimble

- Only 0-1 inch, mechanical, tight budget: Mitutoyo 103-177 at $56.19, ratchet stop, 0.001 inch graduation, plastic case.
- Same 0-1 inch, want the Starrett feel: 436.1XRL-1 at $148.30; the listing says "ratchet stop or friction thimble", so confirm which one ships before you pay.
- Want the last digit readable without batteries: Mitutoyo 193-211 at $190.00, 0.0001 inch graduation with a mechanical digit counter, friction thimble.
- Need 0-6 inch coverage plus standards: Fowler 52-215-006-1 six-piece set at $399.52, friction thimbles on the 1 and 2 inch, ratchet stops on 3 through 6.
- Layout and scribing up to 24 inches: Mitutoyo 192-152 at $1,981.99, 0.001 inch graduation against a ±0.002 inch error limit, 9.8 kg.

The five run from $56.19 to $1,981.99, a spread of 35.3×. Not one dollar of that spread buys you a smaller 0.0001. It buys range, mechanism, standards and repeatability.

## Graduation, error, repeatability, parallelism

Put three instruments next to each other and the layers separate immediately.

**193-211 (0-1 inch)**: graduation 0.0001, error ±0.0001. The error band equals one division, which means **the last digit you can resolve sits exactly at the edge of the error band**. Write down 0.0003 inch and the true value may be anywhere from 0.0002 to 0.0004.

**193-214 (3-4 inch)**: graduation still 0.0001, error now ±0.00015. Same series, same mechanism — the error band grew by half purely because the range crossed three inches. The datasheet also lists it as Class 2 under EN ISO 3611, measuring force 5-15 N, spindle pitch 0.5 mm, mass 489 g.

**192-152 (0-24 inch height gage)**: graduation 0.001, error ±0.002. **The graduation is twice as fine as the error.** It works off a twin-column design with two independently resettable up and down counters, the dial reading the last decimal fractions, 9.8 kg, carbide-tipped scriber and clamp included. Its positioning ability cannot be better than ±0.002, even though the scale lets you read to 0.001.

[Read](https://yaohehe.github.io/2026-10-21-how-to-read-cpu-cooler-specs-what-tdp-dba-mmh2o-an-en.html) together: **graduation answers "how many digits can I see", error answers "how wrong may it be", repeatability answers "how far apart are two measurements of the same part".** Those three answers can sit in completely different orders of magnitude.

## The $56.19 Mitutoyo 103-177: the mechanical ratchet one

This is the entry point: 0-1 inch, 0.001 inch graduation, ratchet stop, carbide measuring faces, hammertone baked enamel frame, fitted plastic case. The listing is [here](https://www.amazon.com/dp/B0006J429K?tag=techpassive-20).

Its weakness needs stating plainly: **the page gives the graduation and the mechanism, but no E MPE and no parallelism.** That means you cannot judge the error band from the listing; you have to go back to the 103 series catalogue and look it up by range. Two hidden costs come with it. Mitutoyo's standard-accessory line excludes a reference bar on 0-1 inch models, so nothing is included to check zero against; and this frame has no heat shield, unlike the 193 series, so holding it through a long run of measurements feeds body heat straight into the frame. We do that arithmetic in section four.

One pricing caveat: the buybox reads $56.19 while the list-price field on the same page says $142.00. That list figure is not this item's own history, so do not read it as a 60% discount.

*Mitutoyo 103-177 0-1 inch outside micrometer official product image main view · Image source: official product page / brand media*

*Mitutoyo 103-177 0-1 inch outside micrometer official product image sleeve graduations · Image source: official product page / brand media*

*Mitutoyo 103-177 0-1 inch outside micrometer official product image measuring faces · Image source: official product page / brand media*

## The $148.30 Starrett 436.1XRL-1: the one that writes "or"

Starrett's first bullet reads "with ratchet stop or friction thimble and lock nut". Notice the **or**. On the 436.1XRL-1 the letter code in the model number normally points to one specific mechanism, yet the page lists both in a single sentence. That tells you two things: the series genuinely offers both force-control styles, and **which one ships in the box you order is not settled by the listing**. Check the spec column or ask the seller before paying; do not infer it from the model number.

The rest is honest: 0-1 inch, 0.001 inch graduation, one-piece spindle, tungsten carbide faces, satin chrome finish, lock nut. Listing is [here](https://www.amazon.com/dp/B00175RTPG?tag=techpassive-20).

The same information gap applies: **graduation given, error ceiling not given, parallelism not given.** Of the three single micrometers here, only the 193-211 has a datasheet that lays out all four columns. That is not a Starrett problem so much as a category habit — the listing sells, the catalogue tells the truth, and the catalogue may not be in your language.

*Starrett 436.1XRL-1 0-1 inch micrometer official product image main view · Image source: official product page / brand media*

*Starrett 436.1XRL-1 0-1 inch micrometer official product image front · Image source: official product page / brand media*

*Starrett 436.1XRL-1 0-1 inch micrometer official product image thimble and sleeve · Image source: official product page / brand media*

*Starrett 436.1XRL-1 0-1 inch micrometer official product image ratchet end · Image source: official product page / brand media*

*Starrett 436.1XRL-1 0-1 inch micrometer official product image measuring faces · Image source: official product page / brand media*

*Starrett 436.1XRL-1 0-1 inch micrometer official product image side view · Image source: official product page / brand media*

*Starrett 436.1XRL-1 0-1 inch micrometer official product image lock nut · Image source: official product page / brand media*

*Starrett 436.1XRL-1 0-1 inch micrometer official product image case · Image source: official product page / brand media*

## The $190.00 Mitutoyo 193-211: error as wide as the graduation

This is the one machine in this piece where all four numbers are published, and the one I would read first — not because it is superior, but because its page is willing to finish the sentence. 0-1 inch, graduation 0.0001 inch, E MPE ±0.0001 inch, V MPE 0.00012 inch, flatness 0.000024 inch, parallelism 0.00008 inch, measuring force 5-15 N, spindle pitch 0.5 mm, carbide faces, mechanical digit counter with a vernier on the sleeve. Listing is [here](https://www.amazon.com/dp/B001C0XXK6?tag=techpassive-20).

Three real defects:

1. **The last valid digit lives inside the error band.** The band is ±0.0001 inch, exactly one division. Read 0.0003 and the truth may be 0.0002 or 0.0004. That is not a fault of the instrument; it is the consequence of selling "0.0001 resolution" as "0.0001 accuracy".

2. **No setting standard on the 0-1 inch model.** I assumed a missing accessory at first. The catalogue says otherwise: reference bar, one piece, except for 0-25 mm (0-1 inch) models. The logic is that a 0-1 inch micrometer closes its own faces to establish zero, so it is its own standard; from 1 inch up, without a bar you cannot zero it at all.

3. **The digit counter stops at 0.001 inch**, and the fourth digit comes from a vernier on the sleeve, which shifts with viewing angle. Mitutoyo explicitly notes that slanted barrel markings reduce parallax — an admission that the problem exists.

*Mitutoyo 193-211 0-1 inch digit micrometer official product image main view · Image source: official product page / brand media*

*Mitutoyo 193-211 0-1 inch digit micrometer official product image counter and sleeve · Image source: official product page / brand media*

## The $399.52 Fowler 52-215-006-1: six in a box, two mechanisms

A 0-6 inch set, one micrometer per inch, shipped with 1 through 5 inch standards, adjustment wrenches and a fitted case. Listing is [here](https://www.amazon.com/dp/B00B5HOU62?tag=techpassive-20).

What is worth reading here is not the price but the sentence about force control: **the 1 and 2 inch micrometers carry friction thimbles, the 3 through 6 inch ones carry ratchet thimbles.** Two force schemes in one box. The manufacturer is admitting that neither approach covers everything — small ranges want one-handed operation and a felt stop, large ranges want an audible click and protection against a heavy hand bending the frame.

The defect is a contradiction on the same page, which I checked twice: **the product description says "0.0001 inch graduation and 0.00016 inch accuracy (up to 2 inch)", while the spec table on that page says accuracy 0.0001.** Two accuracy figures for one item, 1.6× apart. Run the description number and the error band is 1.6 divisions; run the table and it equals one division. Ask about the range you actually work in rather than copying either column.

Three more: the 0-1 inch unit gets flatness 0.00003 and parallelism 0.00005, while the 3-6 inch units get neither figure; the measuring faces are 0.256 inch in diameter, chunkier than Mitutoyo's 6.35 mm spindle, so they will not reach into small bores; and the set does not include an NIST-traceable certificate as standard — the official channel's wording is that it can be added at extra cost.

*Fowler 52-215-006-1 0-6 inch micrometer set official product image main view · Image source: official product page / brand media*

*Fowler 52-215-006-1 0-6 inch micrometer set official product image set in case · Image source: official product page / brand media*

*Fowler 52-215-006-1 0-6 inch micrometer set official product image six micrometers · Image source: official product page / brand media*

*Fowler 52-215-006-1 0-6 inch micrometer set official product image standards · Image source: official product page / brand media*

*Fowler 52-215-006-1 0-6 inch micrometer set official product image friction thimble · Image source: official product page / brand media*

*Fowler 52-215-006-1 0-6 inch micrometer set official product image ratchet end · Image source: official product page / brand media*

*Fowler 52-215-006-1 0-6 inch micrometer set official product image measuring face detail · Image source: official product page / brand media*

*Fowler 52-215-006-1 0-6 inch micrometer set official product image lock and zero adjust · Image source: official product page / brand media*

*Fowler 52-215-006-1 0-6 inch micrometer set official product image scale detail · Image source: official product page / brand media*

*Fowler 52-215-006-1 0-6 inch micrometer set official product image case and accessories · Image source: official product page / brand media*

## The $1,981.99 Mitutoyo 192-152: 0.001 across 24 inches

A height gage measures something different: not a part's thickness but how high it sits above a reference surface, which is why its range starts in the tens of inches. The 192-152 covers 0-24 inch, graduation 0.001 inch, twin column, two independently resettable up and down counters, dial for the last fractions, hand wheel for coarse feed, carbide-tipped scriber and clamp included, 9.8 kg. Listing is [here](https://www.amazon.com/dp/B002SG7Q42?tag=techpassive-20).

The datasheet gives the error ceiling as **±0.002 inch / ±0.05 mm**. Graduation 0.001, error 0.002 — **the scale is twice as fine as the promise**. Over a 24-inch travel the scale lets you read to one thousandth of an inch, while the machine only guarantees two thousandths.

Three defects: it is **analog with no data output**, so no SPC capture and every reading gets written by hand; it weighs **9.8 kg**, which is not something you lift onto a bench one-handed, and the base needs a clean, flat surface; and the price field on the page is itself broken — buybox $1,981.99 against a list price of $179.99, an 11× gap that is clearly a template value. Do not read it as a discount.

*Mitutoyo 192-152 0-24 inch dial height gage official product image main view · Image source: official product page / brand media*

*Mitutoyo 192-152 0-24 inch dial height gage official product image dial and counters · Image source: official product page / brand media*

## Measuring force 5 to 15 N: what the two thimbles actually do

In the 193 series datasheet the measuring force is listed as 5-15 N. Note that it is a band, three times wide. It does not mean the tool wanders; it means that within the permitted range, how hard you turn genuinely changes the result.

The two mechanisms solve the two ends of that problem:

- **Ratchet stop**: past the set point the ratchet slips and clicks. The sound is feedback and a constraint — you hear it and stop.
- **Friction thimble**: past the set point the thimble spins without a sound. It suits one-handed work, thumb it until it slips; quiet, but in a noisy shop you get no audible cue.

Starrett writes the two as an "or"; Fowler puts both in one box (friction on 1-2 inch, ratchet on 3-6 inch). Both are saying the same thing: **this is not an upgrade path, it is a use-case split.** Quiet bench, one hand, short range — friction is comfortable. Shop floor, long range, guarding against a heavy hand — the ratchet is steadier.

## Why there is no setting standard on a 0-1 inch

This is the point I checked the most times. Mitutoyo's standard accessories line reads: reference bar, one piece, except for 0-25 mm / 0-1 inch models; spanner, one piece.

The reason is not mysterious. A 0-1 inch micrometer can close its own faces, and the closed position is zero, so no third-party reference is needed. From 1 inch up the faces no longer meet, so a bar of known length is required to zero the tool; the longer the range, the more bars — the Fowler 0-6 inch set ships five, for 1 through 5 inch.

So when you buy a single micrometer, treat this as a hard requirement: **a model whose range starts above zero must include the matching standard, or you must be able to buy one separately.** A micrometer above 1 inch without a setting standard is an instrument you cannot zero.

## Temperature hurts more than accuracy does

Steel expands at roughly 11.5 µm/(m·K), with different alloys sitting between 10 and 13. Run the arithmetic: a 100 mm steel part sitting 5 K above reference changes length by 100 × 11.5e-6 × 5 = 5.75 µm, which is 0.0058 mm, about 0.00023 inch.

Compare that with the 193-211's 0.0001 inch graduation (2.54 µm). **A 5 K difference produces 2.3× the smallest quantity the scale can resolve.** Hold a micrometer without a heat shield for ten minutes and the frame warms by a few degrees; the 0.0001 you were arguing about is gone.

Mitutoyo's own note on the 193-211 class says the heat shield preserves accuracy over extended measuring sessions. That is not marketing copy; it is the direct consequence of the line above. Three practical moves: let the part and the tool come to the same temperature (half an hour or more together), do not grip the frame, and record a zero check before measuring anything large.

## Five models, one table

| Model | Buybox | Range | Graduation | Error ceiling | Mechanism | Standard |
|---|---|---|---|---|---|---|
| Mitutoyo 103-177 | $56.19 | 0-1 inch | 0.001 inch | not on page | Ratchet stop | Not included (0-1 inch rule) |
| Starrett 436.1XRL-1 | $148.30 | 0-1 inch | 0.001 inch | not on page | Ratchet stop or friction thimble | Not included |
| Mitutoyo 193-211 | $190.00 | 0-1 inch | 0.0001 inch | ±0.0001 inch | Friction thimble | Not included (0-1 inch rule) |
| Fowler 52-215-006-1 | $399.52 | 0-6 inch (six) | 0.0001 inch | 0.00016 in description / 0.0001 in table | Friction 1-2 inch, ratchet 3-6 inch | [Five](https://yaohehe.github.io/2026-10-29-trackball-buying-guide-2026-five-numbers-you-misre-en.html), 1 through 5 inch |
| Mitutoyo 192-152 | $1,981.99 | 0-24 inch | 0.001 inch | ±0.002 inch | Dial plus two counters | Not applicable (surface plate) |

A 35.3× spread, landing on five things: range, number of mechanisms, standards, repeatability figures, and whether anyone bothers to publish the error ceiling for you.

## Four checks before you pay

1. **Fix the range before the model.** 0-1 inch and 1-2 inch are separate product lines, not options on one tool; crossing 1 inch means budgeting for a standard.

2. **Read graduation and error as two fields.** When the listing gives only one number, look up E MPE by model in the catalogue; if it is not published, assume no promise exists.

3. **Confirm the mechanism.** One model can ship with either ratchet or friction — the Starrett page is proof — so confirm what is in the box, because it decides whether you can work one-handed.

4. **Equalise temperature first.** Let part and tool sit together and keep your hand off the frame; both are cheaper than a more expensive instrument.

## FAQ

**Q: Is a 0.0001 inch micrometer ten times more accurate than a 0.001 inch one?**

No. 0.0001 is a graduation, and the error ceiling is a separate field. The 193-211 carries a ±0.0001 inch E MPE, so its band equals one division; the 192-152 has a 0.001 graduation against ±0.002 error, a scale twice as fine as its promise. Judge accuracy by E MPE alone.

**Q: Why does the error grow with range inside the same series?**

Because the error budget accumulates over travel. The 193 series writes parallelism as (2 + R/100) µm, where R is the maximum range; longer frames and longer spindle travel add geometric error. That is how 0-1 inch lands at ±0.0001 inch while 3-4 inch becomes ±0.00015 inch.

**Q: Ratchet stop or friction thimble?**

Judge by setting, not by rank. Want an audible cue and protection against a heavy hand: ratchet. Want one-handed work on a quiet bench: friction. Both sit inside the same 5-15 N force band, and neither changes that band.

**Q: Is a 0-1 inch micrometer without a setting standard defective?**

No. A 0-1 inch model closes its own faces to establish zero and needs no bar; from 1 inch up a bar becomes mandatory. The one that is missing a part is a micrometer above 1 inch shipped without its standard.

**Q: Is a set always better value than buying one?**

Only when you need the whole range. The Fowler 0-6 inch set at $399.52 works out to about $66.6 per micrometer, far below a single 193-211 at $190.00; but if you only measure 0-1 inch, the extra five micrometers, five standards and 7.92 lb are dead weight.

## Bottom line

The information asymmetry in this category is not in the mechanics — ratchets, thimbles and carbide faces are within reach of any competent factory. It is that **the listing gives you one number while the decision needs four.** The graduation tells you where your eye can reach, the error tells you what the maker will stand behind, the variation tells you whether repeats will drift, and parallelism tells you whether the two faces are true to each other. Read the four separately and the 35× price spread finally has somewhere to land.

Prices and stock are the buybox readings at the time of publication and will change; the ASIN and model on the linked page govern. Related reading: [how to read a digital caliper's E MPE and S MPE](https://yaohehe.github.io/2026-10-26-digital-caliper-specs-resolution-e_mpes_mpe-and-ip-en.html), [what 0.002 mm actually measures on a handheld 3D scanner](https://yaohehe.github.io/2026-11-19-handheld-3d-scanner-what-002-mm-actually-measures-en.html).
