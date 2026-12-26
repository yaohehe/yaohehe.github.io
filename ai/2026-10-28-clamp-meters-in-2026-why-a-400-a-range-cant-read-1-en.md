---
title: "Clamp Meters in 2026: Why a 400 A Range Can't Read 1 A"
lang: en
slug: 2026-10-28-clamp-meters-in-2026-why-a-400-a-range-cant-read-1-en
published: 2026-10-28
html_url: https://yaohehe.github.io/2026-10-28-clamp-meters-in-2026-why-a-400-a-range-cant-read-1-en.html
kind: affiliate
tags: [clamp meter, multimeter]
has_affiliate_links: true
---

A clamp meter sells one promise: you measure current without breaking the circuit. That promise is so convenient that most people quietly assume the number on the display is the same thing a multimeter would read if you cut the wire and inserted it in series. It is not. One is the error band the manufacturer allows under stated conditions; the other is the current actually flowing.

I did not run any live-current tests for this piece. I have no adjustable AC load and no traceable current source, and writing "I measured" without either would be inventing data. What I actually did was pull the official specification tables and official instruction manuals for five clamp meters that are on sale right now, and do the arithmetic on the numbers the manufacturers publish themselves. Nothing here depends on my bench or on a seller's copy, and you can redo every calculation from the same documents.

This article contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links (amazon.com/dp/ASIN?tag=techpassive-20); I may earn a commission if you buy through them. Prices, star ratings and stock were captured on 2026-10-28, so treat the product page as the current source of truth.

## The short version: which of the five

**TL;DR**: If you only measure 50/60 Hz AC loads and never touch DC, get the Fluke 323 ([check the Fluke 323 on Amazon](https://www.amazon.com/dp/B00AQKIEXY?tag=techpassive-20)) — but know that its official spec sheet leaves the DC current row blank, and its single 400.0 A range means the error term alone is ±0.5 A when you read 1 A. If you need small signals under 100 A — standby draw, parasitic drain — get the UNI-T UT210E ([check the UT210E on Amazon](https://www.amazon.com/dp/B0188WD1NE?tag=techpassive-20)), whose 2.000 A range resolves 1 mA, at the cost of a 17 mm jaw and a CAT II 600 V rating. If you need both AC and DC up to 600 A, get the Klein CL800 ([check the CL800 on Amazon](https://www.amazon.com/dp/B019CY4FB4?tag=techpassive-20)) and accept that Klein's own product page now says it is out of production. For HVAC and motor startup current, get the Klein CL445 ([check the CL445 on Amazon](https://www.amazon.com/dp/B0BL42ZS1P?tag=techpassive-20)) for inrush and DC microamps — though the microamps come from the test leads, not the jaw. For VFDs, inrush capture and remote logging, get the Fluke 376 FC ([check the 376 FC on Amazon](https://www.amazon.com/dp/B017OVC2QM?tag=techpassive-20)), which costs noticeably more and still resolves only 0.1 A on its 999.9 A range.

## Three words first: range, resolution, accuracy

The biggest number on a clamp meter listing is the range — 400 A, 600 A, 1000 A. That tells you the largest thing you can clamp, not the smallest thing you can trust. Three other entries decide that:

- **Range**: the ceiling of the range. Fluke's spec sheet for the 376 FC says "AC Current via Jaw ... Range 999.9 A".
- **Resolution**: the size of the last displayed step. The same spec sheet says "Resolution 0.1 A", meaning the smallest increment the meter can show on that range is 0.1 A.
- **[Accuracy](https://yaohehe.github.io/2026-10-27-0001-g-reading-is-not-1-mg-accuracy-4-scales-compa-en.html)**: written in the two-part form "2% ±5 digits". The first part scales with the reading; the second scales with the displayed last digit.

The second part is the one that bites. One digit is one count of the last display position, so **its value in amps depends entirely on which range you are on**: on the 999.9 A range, 1 digit = 0.1 A and ±5 digits = ±0.5 A; on the UNI-T UT210E's 2.000 A range, resolution is 1 mA, so the same handful of digits is worth a few milliamps. Identical notation, two orders of magnitude apart in practice. No product page will volunteer that.

## The five candidates, by the layer they answer

| Model | What the jaw measures | Current range / published accuracy | Jaw | Safety rating |
|---|---|---|---|---|
| Fluke 323 | AC only | 400.0 A, 2% ±5 digits (45-65 Hz) / 2.5% ±5 digits (65-400 Hz) | 30 mm | CAT III 600 V / CAT IV 300 V |
| UNI-T UT210E | AC + DC | 2.000 / 20.00 / 100.0 A, DC ±(2%+8) / ±(2%+3) / ±(2%+3) | 17 mm | CAT II 600 V / CAT III 300 V |
| Klein CL800 | AC + DC | 600 A AC / 600 A DC; no accuracy figure on the official spec page | 1.38 in (3.5 cm) | CAT IV 600 V / CAT III 1000 V |
| Klein CL445 | AC + inrush | 600 A AC; the official spec page puts "See Instructions" in the accuracy field | 1.25 in (3.2 cm) per official specs | CAT IV 600 V / CAT III 750 V |
| Fluke 376 FC | AC + DC + flexible probe | Jaw 999.9 A, 2% ±5 digits (10-100 Hz); iFlex 2500 A, 3% ±5 digits | 34 mm | CAT III 1000 V / CAT IV 600 V |

The easiest row to skim past is the Fluke 323. Its official spec sheet shows a dash in the DC current row — not a zero, not an accuracy figure. A dash means the function is not there. The [Amazon](https://www.amazon.com/?tag=techpassive-20) listing says the same thing in plain words: "Does not measure DC current". Two independent sources, so treat it as settled.

## The arithmetic the manufacturer already put in the fine print

These numbers need no instruments, only the published spec. Take the Fluke 376 FC jaw range (official: Range 999.9 A, Resolution 0.1 A, Accuracy 2% ±5 digits):

- At 400 A: 2% x 400 = 8 A, plus ±0.5 A, so roughly ±8.5 A allowed — 2.1% of the reading.
- At 10 A: 2% x 10 = 0.2 A, plus ±0.5 A, so roughly ±0.7 A allowed — 7% of the reading.
- At 1.0 A: 2% x 1 = 0.02 A, plus ±0.5 A, so roughly ±0.52 A allowed — about 52% of the reading.

Same meter, same range; the measured current drops from 400 A to 1 A and the allowed error goes from 2.1% to 52%. The meter is not broken — the ±5 digits simply became the dominant term. Run the same arithmetic on the UNI-T UT210E's 2.000 A range (official manual: resolution 1 mA, DC ±(2%+8)): at 1.000 A the allowed error is about 0.02 + 0.008 = ±0.028 A, or 2.8%. Same 1 A, roughly 18x tighter. That gap is not brand premium, it is range resolution.

The 376 FC spec sheet also carries two footnotes that most buyers skip, and they define the conditions under which the accuracy figure is even valid:

- **Crest factor**: "Crest Factor (50 Hz/60 Hz) 3 @ 500 A, 2.5 @ 600 A" with "Add 2% for C.F. > 2". If the waveform is not a sine wave, add another 2%.
- **Temperature coefficient**: "Add 0.1 x specified accuracy for each degree C above 28 °C or below 18 °C". In a 38 °C switchroom — 10 °C over — that adds 1.0 times the specified accuracy, doubling the first term.

Its iFlex flexible probe goes further and publishes a position-error table: ±0.5%, ±1.0% and ±2.0% for three grades of displacement from the optimum position, with the footnote "Measurement uncertainty assumes centralized primary conductor at optimum position, no external electrical or magnetic field, and within operating temperature range". Conductor centered, no external field, inside the operating temperature — lose any one of those and the accuracy numbers above do not apply. That is the whole point of this article: a spec sheet states a conditional value, not a promise.

## AC clamps, DC clamps, flexible clamps: the physics sets the ceiling

Fluke groups clamp meters into three types: current transformer (AC) clamps, Hall Effect (AC and DC) clamps, and flexible (AC) clamps. This is not marketing segmentation; it decides what you can measure at all.

A current transformer clamp has rigid ferrite jaws individually wrapped with copper coils — a transformer, with the conductor under test as the primary. Fluke's wording is blunt: "Current transformer clamp meters only respond to ac waveforms." Steady DC flux induces nothing in the secondary, so a CT clamp cannot measure DC, full stop. The Fluke 323 is this type.

A Hall Effect clamp has no copper winding; a Hall sensor sits in a gap in the core and measures flux directly, and it covers DC as well as AC up to the kilohertz range. The cost is stated on the same official page: "Because of the dc magnetic field of the earth and the possibility of other magnetic fields near the measurement site, these clamps require the reading to be 'zeroed' before taking a measurement to eliminate offsets." The UNI-T UT210E manual gives the same instruction and adds that you should keep the meter oriented the same way during measurement as it was when you zeroed it. Two independent official sources giving the same discipline means it is not one brand's quirk.

A flexible clamp (the iFlex on the 376 FC) wraps a flexible coil around the conductor and reaches 2500 A AC, at the cost of 3% ±5 digits accuracy and coarser resolution (0.1 A up to 600 A, 1 A up to 2500 A). It solves "I cannot get the jaw in there", not "I need this to be accurate".

## One by one, with the real drawbacks

**Fluke 323** ([check the Fluke 323 on Amazon](https://www.amazon.com/dp/B00AQKIEXY?tag=techpassive-20)): 400.0 A AC current, 600 V AC/DC voltage, resistance to 4 kΩ with continuity, True-RMS, 30 mm max conductor diameter (600 MCM in Fluke's wording), CAT III 600 V / CAT IV 300 V, two-year warranty, 265 g. It is the simplest of the five and does the job it is built for: confirming that load current exists on a conductor.

**Real drawbacks**: the DC current row is blank, so DC work is out entirely. One current range only, at 400.0 A, which puts ±0.5 A of digit error on any small branch reading. The Backlight row in the same spec sheet is also a dash, so dark panels are a problem. No Min/Max and no inrush. The price field on the listing returned an obviously wrong value when I captured it — go by what you see.

**UNI-T UT210E** ([check the UT210E on Amazon](https://www.amazon.com/dp/B0188WD1NE?tag=techpassive-20)): the only one of the five that treats small current as a real function. The official manual gives it per range: DC 2.000 A range at 1 mA resolution and ±(2%+8); 20.00 A at ±(2%+3); 100.0 A at ±(2%+3). 17 mm jaw, 2000 counts, True-RMS, with a VFC mode for variable-frequency interference and NCV.

**Real drawbacks**: CAT II 600 V / CAT III 300 V, the lowest rating here — keep it out of distribution panels and service entrances. The 17 mm jaw will not swallow thick cable. The manual states accuracy is guaranteed only over 5 to 100% of range, so the 2 A range covers 0.1 A to 2 A, and it also notes that the 2 A range open-circuit can hold a residual of under 20 counts — nearly 20 mA of zero error before you clamp anything. AC current response is specified at 50 to 60 Hz only. Non-sinusoidal waveforms add error by crest factor: 3% at CF 1 to 2, 5% at 2 to 2.5, 7% at 2.5 to 3. And the product page's summary accuracy, ±(2%+3), contradicts the manual's per-range ±(2%+8); when a manufacturer disagrees with itself, take the more conservative number.

**Klein CL800** ([check the CL800 on Amazon](https://www.amazon.com/dp/B019CY4FB4?tag=techpassive-20)): 600 A AC and 600 A DC through the jaw, 1000 V AC/DC, 60 MΩ, 6000 µF, frequency from 1 Hz to 500 kHz, K-type thermocouple temperature, 6000 counts, LoZ mode for tracking down ghost voltages, IP40, 2 m drop rating, CAT IV 600 V / CAT III 1000 V. Its official Application field reads "Measures Current 10mA-600A".

**Real drawbacks**: Klein's own product page now carries the line "This product is no longer in production", so anything you buy is channel stock and warranty and accessory support should be planned for accordingly. The official spec page publishes no accuracy figure for current — it stops at "600A AC; 600A DC", so the numbers live in the manual. No inrush, no DC microamps. Around $182.65 when captured, the second most expensive here.

**Klein CL445** ([check the CL445 on Amazon](https://www.amazon.com/dp/B0BL42ZS1P?tag=techpassive-20)): 6000 counts, auto-ranging TRMS, NCVT built into the jaw, simultaneous voltage and current display, K-type thermocouple from -100 °C to 1000 °C, Min/Max and data hold, CAT IV 600 V / CAT III 750 V. Klein states plainly: "Digital clamp measures 600 A AC current and inrush current". Inrush is the reason this model exists.

**Real drawbacks**: no DC current through the jaw — the jaw does 600 A AC and inrush, and DC survives only as voltage and microamps. Those microamps (600 µA per the official specs) come from the sentence "Test leads measure ... DC micro amp", meaning you break the loop and use the leads, not the clamp. The Accuracy field on Klein's spec page literally says "See Instructions". The jaw size is listed as 1.25 in (3.2 cm) on the official page while the retail title says "1 1/2-Inch Jaw" — assume the smaller figure. Voltage limits are asymmetric too: 750 V AC, 600 V DC.

**Fluke 376 FC** ([check the 376 FC on Amazon](https://www.amazon.com/dp/B017OVC2QM?tag=techpassive-20)): 34 mm jaw, 999.9 A AC/DC, 2500 A AC with the iFlex, 1000 V AC/DC, a 500.0 mV DC range at 0.1 mV resolution, 60 kΩ, 1000 μF, Min/Max/Average and inrush recording, VFD low-pass filter, Bluetooth to Fluke Connect, CAT III 1000 V / CAT IV 600 V. Fluke describes its inrush function as capturing "motor starting current exactly as the circuit protection sees it".

**Real drawbacks**: 0.1 A resolution on the 999.9 A range, so it is no better than the much cheaper 323 at small currents — ±5 digits is ±0.5 A either way. Via the flexible probe the resolution coarsens to 1 A and accuracy to 3% ±5 digits. The temperature coefficient clause starts penalising you outside 18 to 28 °C. Bluetooth and Fluke Connect mean accepting an app dependency. Stock looked thin when captured.

## Decide from the current you need to read

- **Just confirming that current is present** (branch circuits, is the motor running): the Fluke 323 is enough. Do not pay for range you will never use.
- **Hunting standby draw, parasitic drain, tens of milliamps to a few amps**: the UT210E's 2.000 A range is the only one here in the right order of magnitude, provided you stay out of distribution equipment.
- **Both AC and DC, up to 600 A**: the CL800, accepting that it is discontinued, or move to a current Klein model in the same family.
- **HVAC, compressors, motor starting current**: the CL445, since inrush and microamps are what it is for — but find another meter for DC current.
- **Variable frequency drives, electronic ballasts and other non-linear loads, or remote logging**: the 376 FC, whose low-pass filter and inrush recording target exactly that, and which is the only one of the five to state how to read a non-sinusoidal waveform on the spec sheet.

Fix the order of your checks: AC or DC first (CT versus Hall), then whether your current falls inside the 5 to 100% band of some range (how large the digit term is), then whether the jaw fits and the CAT rating covers where you are working (whether it is safe at all). Reverse that order and you end up with a meter that has plenty of range and a reading you cannot use.

If the pattern here feels familiar, the same argument runs through two other pieces on this site: [how to read CAT ratings and fuse withstand voltage on a multimeter](https://yaohehe.github.io/2026-10-12-multimeter-cat-ratings-how-to-read-them-before-you-en.html), which covers the voltage-side safety boundary, and [digital caliper specs: resolution versus E_MPE and S_MPE](https://yaohehe.github.io/2026-10-26-digital-caliper-specs-resolution-e_mpes_mpe-and-ip-en.html), where the most prominent number on the page is likewise not the accuracy.

## FAQ

**Q: Can a clamp meter measure milliamps?**

A: Most cannot, and the ones that can do it through a dedicated small range rather than a big one. Look at resolution: 0.1 A resolution on a 999.9 A range means ±5 digits is ±0.5 A, and a milliamp signal is buried in that. For milliamps you need a dedicated low range (the UT210E resolves 1 mA on 2.000 A), or you break the loop and use test leads (that is how the CL445's 600 µA DC microamp mode works), or you buy a dedicated milliamp process clamp. Do not expect a 1000 A tool to moonlight at this.

**Q: Why does the DC current range need zeroing before every measurement?**

A: Because a Hall Effect jaw senses DC flux, and the earth's magnetic field plus whatever else is nearby is itself a DC offset. Fluke's wording is that these clamps require the reading to be zeroed to eliminate offsets; the UNI-T manual tells you to press ZERO until the display reads zero and to keep the meter oriented the same way as when you zeroed. It is not optional — skip it and part of your first digit is the planet.

**Q: Why does the reading disagree with my multimeter on a VFD or switch-mode load?**

A: Check whether the meter is true-RMS first; an average-responding meter reads noticeably low on a non-sinusoidal waveform. Even with true-RMS, manufacturers publish a crest-factor penalty: the Fluke 376 FC says "Add 2% for C.F. > 2", while the UNI-T UT210E manual adds 3% as soon as the crest factor is between 1 and 2. The two official documents disagree, so take the more conservative one. Models with a VFD low-pass filter (the 376 FC, or VFC mode on the UT210E) exist for this case.

**Q: Jaw size or CAT rating — which do I check first?**

A: CAT, because it is a safety boundary rather than a performance figure. A jaw that will not fit is an inconvenience you can work around with a flexible probe; a CAT rating that is too low means do not touch it. The UT210E's CAT II 600 V / CAT III 300 V is the lowest here and suits outlets and equipment; the 323 sits at CAT III 600 V / CAT IV 300 V; the 376 FC's CAT III 1000 V / CAT IV 600 V covers the most.

**Q: Do I need a 1000 A range for household 220 V work?**

A: Usually not, and a bigger range is actively worse for household troubleshooting. Whole-house current sits well under 400 A, and a larger range brings coarser resolution, which enlarges the digit term when you measure a branch drawing a few amps. What actually matters is whether you need DC, whether you need small currents, and whether the CAT rating covers the point you are about to touch.

## Prices, stock and links

Every product link here is an [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate link (amazon.com/dp/ASIN?tag=techpassive-20), and I may earn a commission if you buy through one. That does not change the recommendations: every conclusion comes from manufacturer spec sheets and official manuals you can check yourself. Prices and stock move by region and by day — at capture time the CL800 was about $182.65, the CL445 about $109.98 and the UT210E about $65.99, while the 323's price field returned an obviously wrong value and the 376 FC showed thin stock, so trust what the page shows you.

I ran no live-current measurements. All figures come from Fluke's official specification tables and technical articles, Klein Tools' official product pages, UNI-T's official product page and instruction manual PDF, and [Amazon](https://www.amazon.com/?tag=techpassive-20) product pages captured on 2026-10-28. If a manufacturer revises a spec sheet, the current official page wins.
