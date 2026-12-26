---
title: "An 850W PSU's Gold Badge Only Covers 170W and Up"
lang: en
slug: 2026-12-12-an-850w-psus-gold-badge-only-covers-170w-and-up-en
published: 2026-12-12
html_url: https://yaohehe.github.io/2026-12-12-an-850w-psus-gold-badge-only-covers-170w-and-up-en.html
kind: affiliate
tags: [ATX 3.1, 80 PLUS, PSU]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-12-12-850w-80-plus-170w.html
---

Five 850 W power supplies, five prices, from $54.99 to $159.99. Their titles carry the same string of words: 850W, 80 PLUS Gold, ATX 3.1, 12V-2x6. If the labels decided the purchase, these five would be one unit in five housings.

I took the seven tables in Intel's ATX 3.1 design guide (document 336521, rev 2.1) and the official 80 PLUS ratings chart, and matched them line by line against the product pages. The labels are not wrong. The problem is that each one is true at exactly one point, and that point is usually not the range you actually run in. 850 W is sustained output; 200% lasts 100 microseconds. 80 PLUS Gold's lowest measured load is 20%, which on an 850 W unit is 170 W. The 17 W you draw while typing an email appears in none of those three tables.

This article contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links. If you buy through them, this site may earn a commission. Prices and stock are a snapshot taken on 2026-12-12; the order page is authoritative.

*Four checks before buying an 850 W PSU · diagram drawn from this article*

## Three labels, three different test points

These are read as one fact because the product page puts them on one line.

First, 850 W is continuous rated output. The last row of Table 3-3 says 100% / Infinite: the unit must hold 850 W indefinitely. The 200% and 180% rows above it carry time limits.

Second, 80 PLUS Gold is an efficiency grade measured at three loads: 20%, 50% and 100%. At 115 V the thresholds are 87% / 90% / 87%. It does not measure 10%, and it does not measure 2%.

Third, ATX 3.1 is a specification revision. It governs connectors, transients and hold-up time, not efficiency. A unit can be ATX 3.1 compliant and still be 70% efficient — Table 4-14 requires exactly 70%.

## TL;DR

**TL;DR**: 850 W promises sustained output only; the 200% peak holds for 100 µs at a 5% duty cycle. 80 PLUS Gold's lowest measured point is 20% load — 170 W on an 850 W unit — and your 17 W idle sits outside every table. All five units carry identical labels, so the only things that separate them are warranty length, whether a second certification exists (Cybenetics full-curve plus a noise grade), and whether the page states hold-up time at all.

Lowest price, accept a 3-year warranty: ASRock PRO 850G, about $54.99, 80 PLUS Gold, 120 mm fan.

Second certification at a mid price: ASRock Steel Legend SL-850G, about $79.99, 80 PLUS Gold plus Cybenetics Platinum and a Lambda A+ noise grade, 10-year warranty.

Fan that stops below half load: NZXT C850 Gold, about $99.99, 135 mm fan off below 50% load.

Eight years of warranty and dual ball bearings: ASUS Prime 850W Gold, about $129.00.

OptiSink and hybrid fan control: Seasonic FOCUS GX-850, about $159.99 — though its certification pair is identical to the $79.99 unit, which I list as a defect.

## 850 W is sustained; 200% lasts 100 microseconds

Table 3-3 splits the excursion requirement into two columns, divided at 450 W and at whether a 12V-2x6 connector is present. 850 W falls in the ">450 W with 12V-2x6" column:

100 µs: 200%, or 1700 W, at a 5% duty cycle

1 ms: 180%, or 1530 W, at 8%

10 ms: 160%, or 1360 W, at 12.5%

100 ms: 120%, or 1020 W, at 25%

Infinite: 100%, or 850 W

Page 28 of the guide works the same example on a 1000 W unit: 2000 W for 100 µs, balanced by 917.7 W for 1900 µs, so the RMS over the cycle returns to 1000 W. The 1700 W is not a reserve you can spend; it is a pulse with a defined length. GPU spikes land inside that window, which is why the number exists. It does not mean the unit can run at 1700 W.

## 80 PLUS Gold's lowest measured point is 170 W

In CLEAResult's official chart, the 115 V internal non-redundant column reads: Gold 87% at 20%, 90% at 50%, 87% at 100%; Platinum 90% / 92% / 89%; Titanium adds a 10% row at 90%. Gold and Platinum have no 10% row at all.

20% of 850 W is 170 W; 50% is 425 W. So a Gold 850 W unit has been verified only above 170 W. Below 170 W the badge promises nothing.

Worth doing the arithmetic, because "better Gold" is often used to justify a higher price: if two units really differed by 90% and 92%, at 850 W output the input power would be 944.4 W and 923.9 W, a gap of 20.5 W. At 8 hours a day for a year (2920 hours) that is 59.9 kWh, about $9 at $0.15/kWh. The cheapest and most expensive units here differ by $80, so the payback takes 8.9 years — and their certification pairs are in fact identical. You are not buying efficiency.

## The first 17 W after boot: Intel asks for 60%

Table 4-14 gives minimum efficiency: 70% at 100% load, 72% at 50%, 65% at 20%. Table 4-15 handles low load separately: at 10 W / 2%, 60% is required and 70% recommended. The guide also states: "A PSU above 500 watts will use the Low Load Efficiency set at the 2% level."

2% of 850 W is 17 W. On an afternoon of browsers and an editor, a Gold-rated 850 W unit can sit near 60% efficiency, and that 60% is Intel's floor, not 80 PLUS's. This is the arithmetic behind "a big PSU is not efficient at light load": losses are magnified at low output, and the Gold badge has nothing to say about it.

## The 600 W on a 12V-2x6 is a connector ceiling

Table 3-5 assigns sustained power per connector: 75 W on 2x3, 150 W on 2x4, and 150 / 300 / 450 / 600 W on 12V-2x6, corresponding to 13.75 / 27.5 / 41.25 / 55 A maximum RMS, with a +5% / -8% voltage window and a current slew rate no higher than 5.0 A/µs.

850 W divided by 12 V is 70.8 A. The GPU connector takes 55 A, leaving 15.8 A — 190 W — for CPU, board, drives and fans. With a 600 W-class card, that 190 W is the whole margin on an 850 W unit. It is enough, but it is thin, and it is the reason a 1000 W unit feels calmer: what you buy is steady-state headroom, not peak.

Two more lines that product pages almost never print: Table 4-6 caps ripple at 120 mV peak-to-peak on +12V and 50 mV on +5V and +3.3V; Table 4-8 sets hold-up time at 12 ms at 100% load, with 17 ms recommended at 80%. The guide itself moved that figure down from the 17 ms hard line of ATX 3.0, so 17 ms is now a recommendation. You cannot read hold-up time off a product page; only third-party testing shows it.

If what you care about is whole-system draw and the electricity bill rather than transients, the earlier piece on [UPS capacity and watt-hour arithmetic](https://yaohehe.github.io/2026-10-19-ups-capacity-math-battery-watt-hours-not-va-en.html) covers that layer. If it is protection on the outlet side, the [surge protector teardown where the joule ratings disagree](https://yaohehe.github.io/2026-12-10-joule-ratings-that-disagree-five-surge-protectors-en.html) is closer. And on how system power gets estimated in the first place, [the mini PC piece](https://yaohehe.github.io/2026-12-02-2026-ai-mini-pcs-what-the-npu-column-does-not-buy-en.html) offers a counter-example.

## ASRock PRO 850G: $54.99 for 850 W, and a 3-year warranty

The lowest-priced unit of the five, and its title lists the configuration completely: 850 W, 80 PLUS Gold, ATX 3.1 and PCIe 5.1, native dual-color 12V-2x6, 120 mm low-noise fan, 3-year warranty. The bullet says "Delivers up to 90% energy efficiency under typical loads" — and 90% is exactly the 80 PLUS Gold threshold at 50% load, which is 425 W.

The product page is [here](https://www.amazon.com/dp/B0FSTHTLZT?tag=techpassive-20).

*ASRock PRO 850G 850W PSU official product photo, main image · Image source: official product page / brand media*

*ASRock PRO 850G 850W PSU official product photo, detail 1 · Image source: official product page / brand media*

*ASRock PRO 850G 850W PSU official product photo, detail 2 · Image source: official product page / brand media*

*ASRock PRO 850G 850W PSU official product photo, detail 3 · Image source: official product page / brand media*

*ASRock PRO 850G 850W PSU official product photo, detail 4 · Image source: official product page / brand media*

The defects are specific: 3 years is the shortest warranty here, seven years less than its own sibling; there is no Cybenetics report, so beyond the official three points there is no full-load curve and no noise grade to check; the fan is 120 mm, one size below the 135 mm used by the other four; and "up to 90%" carries no test condition, so a reader cannot tell whether it is a peak point or a range.

## ASRock Steel Legend SL-850G: $79.99, one Gold badge, two grades

$25 more than the unit above, and a completely different certification pair: 80 PLUS Gold plus Cybenetics Platinum, with Cybenetics Lambda A+ on the acoustic side — "average noise below 20 dBA" in the page's own words. Dimensions are given as 150 × 150 × 86 mm, the fan is a 135 mm FDB, capacitors are Japanese, warranty is 10 years.

The product page is [here](https://www.amazon.com/dp/B0DNLDJJ96?tag=techpassive-20).

*ASRock Steel Legend SL-850G 850W PSU official product photo, main image · Image source: official product page / brand media*

*ASRock Steel Legend SL-850G 850W PSU official product photo, detail 1 · Image source: official product page / brand media*

*ASRock Steel Legend SL-850G 850W PSU official product photo, detail 2 · Image source: official product page / brand media*

*ASRock Steel Legend SL-850G 850W PSU official product photo, detail 3 · Image source: official product page / brand media*

*ASRock Steel Legend SL-850G 850W PSU official product photo, detail 4 · Image source: official product page / brand media*

*ASRock Steel Legend SL-850G 850W PSU official product photo, detail 5 · Image source: official product page / brand media*

*ASRock Steel Legend SL-850G 850W PSU official product photo, detail 6 · Image source: official product page / brand media*

*ASRock Steel Legend SL-850G 850W PSU official product photo, detail 7 · Image source: official product page / brand media*

*ASRock Steel Legend SL-850G 850W PSU official product photo, detail 8 · Image source: official product page / brand media*

*ASRock Steel Legend SL-850G 850W PSU official product photo, detail 9 · Image source: official product page / brand media*

*ASRock Steel Legend SL-850G 850W PSU official product photo, detail 10 · Image source: official product page / brand media*

This unit is the live evidence that the two programmes measure different things: the same box is Gold to 80 PLUS and Platinum to Cybenetics. Neither is wrong. 80 PLUS samples three fixed points; Cybenetics runs a full curve and grades noise separately. So when "Gold" and "Platinum" appear in one title, it is not a typo.

Defects: the 150 mm depth is long for some compact cases, and the page itself tells you to verify chassis clearance; Lambda A+ is an average measured in a lab, not what you hear in your case with coil whine on top; and "up to 90%+ efficiency" again arrives without a test point.

## NZXT C850 Gold: $99.99, fan off below 50% load

This one states three things clearly: ATX 3.1 compliance, 12V-2x6 support up to 600 W, and certifications of 80 PLUS Gold plus Cybenetics Gold plus a Cybenetics A- noise grade. The fan is a 135 mm fluid dynamic bearing unit, and Zero Fan Mode is described as "completely silent when under 50% load"; the page also claims 100% Japanese capacitors that "improve hold-up time and minimal ripple".

The product page is [here](https://www.amazon.com/dp/B0D1VDTX8B?tag=techpassive-20).

*NZXT C850 Gold 850W PSU official product photo, main image · Image source: official product page / brand media*

*NZXT C850 Gold 850W PSU official product photo, detail 1 · Image source: official product page / brand media*

*NZXT C850 Gold 850W PSU official product photo, detail 2 · Image source: official product page / brand media*

*NZXT C850 Gold 850W PSU official product photo, detail 3 · Image source: official product page / brand media*

*NZXT C850 Gold 850W PSU official product photo, detail 4 · Image source: official product page / brand media*

*NZXT C850 Gold 850W PSU official product photo, detail 5 · Image source: official product page / brand media*

*NZXT C850 Gold 850W PSU official product photo, detail 6 · Image source: official product page / brand media*

*NZXT C850 Gold 850W PSU official product photo, detail 7 · Image source: official product page / brand media*

Defects: its second certification is Cybenetics Gold, not Platinum — one grade below the $79.99 unit, at a price $20 higher; the Zero Fan threshold is 50%, and 50% of 850 W is 425 W, so the fan only starts being audible above the load band where Gold is easiest to verify; the page cites capacitors improving hold-up time but gives no millisecond figure and no measured ripple; and "completely silent" refers to the fan, not to coil whine.

## ASUS Prime 850W Gold: $129.00, eight years

The thinnest page of the five, with two hard facts: an 8-year warranty and dual ball bearing fans, described as lasting up to twice as long as sleeve designs. The efficiency bullet reads "An 80 Plus Gold Certification is the result of low-ESR capacitors and other premium components", and the connector line says "bundled with a 16-pin PCIe cable that is compatible with PCIe Gen 5.0 graphics cards".

The product page is [here](https://www.amazon.com/dp/B0CPR29L4K?tag=techpassive-20).

*ASUS Prime 850W Gold PSU official product photo, main image · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 1 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 2 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 3 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 4 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 5 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 6 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 7 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 8 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 9 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 10 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 11 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 12 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 13 · Image source: official product page / brand media*

*ASUS Prime 850W Gold PSU official product photo, detail 14 · Image source: official product page / brand media*

Defects: the title says ATX 3.1 while the bullets fall back to 16-pin and PCIe Gen 5.0, and the string 12V-2x6 never appears on the page — yet the Intel guide asks that a PSU label state the specification revision it meets and the connector power level, and that line is missing here; there is no Cybenetics grade, and the acoustic story is a design description ("axial-tech fan") rather than a measurement; dual ball bearings usually trade noise for life, and there is no third-party noise data to check that trade.

## Seasonic FOCUS GX-850: $159.99, same grades as the $79.99 unit

The bullets are clean: ATX 3.1 / PCIe 5.1 ready, native 12V-2x6, 80 PLUS Gold and Cybenetics Platinum, OptiSink construction, a 135 mm FDB fan with hybrid fan control, closing with "NVIDIA RTX 5080 AMD RX 9000 ready".

The product page is [here](https://www.amazon.com/dp/B0DLFMTX12?tag=techpassive-20).

*Seasonic FOCUS GX-850 850W PSU official product photo, main image · Image source: official product page / brand media*

*Seasonic FOCUS GX-850 850W PSU official product photo, detail 1 · Image source: official product page / brand media*

*Seasonic FOCUS GX-850 850W PSU official product photo, detail 2 · Image source: official product page / brand media*

*Seasonic FOCUS GX-850 850W PSU official product photo, detail 3 · Image source: official product page / brand media*

*Seasonic FOCUS GX-850 850W PSU official product photo, detail 4 · Image source: official product page / brand media*

*Seasonic FOCUS GX-850 850W PSU official product photo, detail 5 · Image source: official product page / brand media*

*Seasonic FOCUS GX-850 850W PSU official product photo, detail 6 · Image source: official product page / brand media*

*Seasonic FOCUS GX-850 850W PSU official product photo, detail 7 · Image source: official product page / brand media*

*Seasonic FOCUS GX-850 850W PSU official product photo, detail 8 · Image source: official product page / brand media*

Defects: it costs twice the $79.99 ASRock SL-850G and carries an identical certification pair (80 PLUS Gold + Cybenetics Platinum), so the premium buys brand, construction and warranty terms rather than a grade; "RTX 5080 / RX 9000 ready" has no test condition and is marketing language; the page gives no noise grade and no hold-up time — the word "ready" cannot replace those two numbers.

## My four-step check

One: divide rated watts by 12 to get the 12 V current — 850 W gives 70.8 A. Two: look up the GPU connector tier — 600 W on 12V-2x6 means 55 A RMS in Table 3-5. [Three](https://yaohehe.github.io/2026-10-27-langgraph-streaming-3-entry-points-6-real-errors-en.html): subtract — the remaining 15.8 A, or 190 W, is the budget for CPU, board, drives and fans. Four: leave the label and read warranty, whether a full-curve report such as Cybenetics exists, and whether the page states hold-up time and ripple.

None of these four steps needs an instrument, and all of them can be done before checkout. None of them tells you how loud a unit actually is; that needs test equipment this article does not have.

## Scope and sourcing

There is no PSU test equipment on this machine, so this article contains no measured efficiency, ripple, hold-up time or noise. Every electrical figure comes from a document or a product page, cited to a table number.

All electrical data is taken from Intel's "ATX Version 3.1 Multi Rail Desktop Platform Power Supply Design Guide", document 336521, rev 2.1: Table 3-3 (excursions and duty cycle), Table 3-4 (the 1000 W RMS worked example), Table 3-5 (per-connector sustained power and current), Table 4-6 (ripple limits), Table 4-8 (hold-up time), Table 4-14 and Table 4-15 (efficiency and low-load requirements). Efficiency thresholds come from CLEAResult's official 80 PLUS ratings chart, 115 V internal non-redundant column. Configuration, warranty and certification wording for all five units come from their amazon.com product pages, fetched on 2026-12-12.

[Three](https://yaohehe.github.io/2026-11-11-torque-screwdriver-2026-range-graduation-accuracy-en.html) units were excluded: MSI MAG A850GL PCIE5 (B0CB9MSJ5N), both CORSAIR RM850x listings (B0DJ1JL3MK / B0FLFGG1CC) and Thermaltake Toughpower GT 850W (B0DMBBV4BD) — none had a usable featured offer at fetch time, so per this site's rule they are not priced and the count is not padded.

Prices are a snapshot fetched with a USD cookie set, not a historical low, and exclude tax. This machine's exit location renders prices in CNY by default; the USD view was forced for this fetch, but your own order page remains authoritative.

## FAQ

**Q: Is 850 W enough for a 600 W-class GPU plus a 150 W CPU?**

On steady state, yes: 600 + 150 = 750 W, plus roughly 50 W for board, drives and fans, lands near 800 W, under the 850 W rating. On transients it depends on the time slice: 200% (1700 W) holds for 100 µs at a 5% duty cycle, the 1 ms row already drops to 180% (1530 W), and the 100 ms row is only 120% (1020 W). If your load sits at full for long stretches, a 1000 W unit buys the 190 W of steady headroom, not peak.

**Q: How much electricity does Gold versus Platinum actually save?**

At 90% and 92%, at 850 W output the input gap is 20.5 W — about 59.9 kWh over 2920 full-load hours a year, roughly $9 at $0.15/kWh. That only holds if the two units really sit two grades apart; here the $79.99 and $159.99 units share one certification pair, so their $80 gap has nothing to do with efficiency.

**Q: Can an ATX 3.1 PSU use ATX 3.0 modular cables?**

Not advisable. The guide's body uses 12V-2x6 while 12VHPWR survives only in the revision history, and the two are not the same connector on the terminal side (the sideband carries SENSE0 and SENSE1, one required, one required/optional). On the PSU side, modular pinouts are vendor-specific. Borrowing a cable across brands is a common source of failures; this article cites no specific case, and simply notes: modular cables travel with their PSU.

**Q: What do 3-year and 10-year warranties tell me?**

They tell you the vendor's expectation of capacitor and fan life, and that repair cost has been priced in. That is not a quality ranking, but it is the only difference among these five that appears in the title and can be checked by a third party — the same brand gives 10 years on the SL-850G and 3 years on the PRO 850G, and their certification grades differ by exactly one step.

**Q: Why does none of the five state hold-up time?**

Because it is a compliance floor, not a selling point. ATX 3.1 requires 12 ms at 100% load and recommends 17 ms at 80%; under ATX 3.0 the 17 ms was the hard line, and 3.1 turned it into 12 ms required plus 17 ms recommended. Meeting it earns nothing in marketing, so pages omit it — which is exactly why it needs third-party testing.

## Closing

All five labels are accurate, and the prices differ by 2.9×. What actually decides the purchase is the three lines the labels leave out: how many years of warranty, whether a second full-curve certification exists, and whether peak and hold-up time are stated at all. Fill those three in, and the 850 W tier stops looking like five of the same thing.
