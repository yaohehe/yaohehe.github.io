---
title: "Sound Level Meters 2026: Class 2 Is a Ceiling"
lang: en
slug: 2026-12-23-sound-level-meters-2026-class-2-is-a-ceiling-en
published: 2026-12-23
html_url: https://yaohehe.github.io/2026-12-23-sound-level-meters-2026-class-2-is-a-ceiling-en.html
kind: affiliate
tags: [sound level meter, decibel meter, noise measurement, test equipment]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-12-23-2026-class-2-db-ac.html
---

The title row of a sound level meter listing usually squeezes in three things: a 30–130 dB range, an accuracy of ±1.5 dB, and A/C weighting. Scroll down to the spec table and the three lines that decide whether two readings can be compared at all are often blank: the IEC 61672-1 class (Class 1, Class 2, or not stated), the frequency range, and the time weighting. I actually pulled the seven listings as they stood on December 23, 2026 and checked them line by line against the manufacturers' own spec pages. This post does one thing: it pulls apart four terms that get treated as if they meant the same thing — ±dB, Class 2, A/C weighting, and Fast/Slow — and then gives you an order to check them in.

The seven are RISEPRO HT-80A, TopTes TS-501B, TopTes TS-569B, ennoLogic eS528L, Extech SL510, CRYSOUND CRY2831, and Triplett SLM420BT. Where a manufacturer's page does not say something, this post writes "not listed on the official page" rather than filling it in. Every figure I calculated (weighting-curve differences, the allowed gap between two units, distance drop-off, exposure time) is marked "my calculation" and shows the arithmetic. For how a measured level turns into the time your ears are allowed to spend in it, see [2026 Hearing Protection Earplug Decision Tree: Why an NRR 33 Earplug Is Only 13 dB at Your Desk](https://yaohehe.github.io/2026-11-25-hearing-protection-2026-why-an-nrr-33-earplug-is-w-en.html); for the same dB(A) unit used on the other side of the desk, see [CPU Cooler Specs 2026: What TDP, dB(A), mmH2O and RPM Actually Mean](https://yaohehe.github.io/2026-10-21-how-to-read-cpu-cooler-specs-what-tdp-dba-mmh2o-an-en.html); for how sound pressure is quoted in meeting rooms, see [2026 Conference Speakerphone Decision Tree: Pickup Radius, Mic Count and What the Noise-Reduction Numbers Mean](https://yaohehe.github.io/2026-12-16-conference-speakerphone-decision-tree-2026-pickup--en.html).

Disclosure: this post contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links. If you buy through them, the site may earn a commission; it does not change what you pay and it does not change the flaws written up below. Prices are [Amazon](https://www.amazon.com/?tag=techpassive-20) US buybox figures in USD pulled on December 23, 2026 and move with stock and promotions as of writing; manufacturer list prices are quoted separately alongside them. Market and standards data come from public sources as of December 23, 2026; the sites are listed one by one in the evidence-boundary section at the end.

*Checking order for a sound level meter · diagram drawn from this article*

## Seven sound level meters in one table

| Model | [Amazon](https://www.amazon.com/?tag=techpassive-20) price, Dec 23 2026 | Standard stated officially | Official accuracy figure | Range | Official frequency range | Weighting | Time weighting | Power and weight |
|---|---|---|---|---|---|---|---|---|
| RISEPRO HT-80A | $16.90 | No IEC 61672 class stated on the listing | Listing ±1.5 dB; box manual ±3.5 dB (94 dB, 1 kHz) | 30–130 dB | 31.5 Hz–4 kHz | A only | Fast only (125 ms) | 9 V, 107 g |
| TopTes TS-501B | $29.99 | No class stated | ±1.5 dB | 30–130 dB | 30 Hz–8 kHz | A / C | Fast 125 ms, Slow 1 s | 3×AAA |
| TopTes TS-569B | $36.99 | No class stated | ±1.5 dB | 30–130 dB | 31.5 Hz–8 kHz | A / C plus Sone | Fast 0.125 s, Slow 1 s | 3×AAA (detail page says 2×AAAA), 7 oz |
| ennoLogic eS528L | $116.95 | IEC 61672-1:2013 Class 2 | ±1.5 dB (calibrated to 94 dB at 1 kHz, no calibration certificate) | 30–130 dB | 31.5 Hz–8 kHz | A / C | Fast 125 ms, Slow 1 s, logging 1 s–24 h | 9 V or USB, 250 g |
| Extech SL510 | $169.90 | Class 2 (listing cites IEC 61672-2013 and ANSI/ASA S1.4 Part 1) | ±1 dB at 1 kHz | 35–130 dB | Not listed on the official spec page | A / C | Fast / Slow | 3×AAA, 160 g |
| CRYSOUND CRY2831 | $169.99 | IEC 61672-1:2013 Class 2 | ±1.5 dB, noise floor below 25 dBA | 29–138 dB | 20 Hz–12.5 kHz | A / C / Z | Fast / Slow (48 kHz sampling) | 4×AA, 300 g |
| Triplett SLM420BT | $279.99 | IEC 61672-1 Class 2 | ±1.4 dB | 30–130 dB (Auto plus Low 30–80, Med 50–100, High 80–130) | 31.5 Hz–8 kHz | A / C | Fast 125 ms, Slow 1 s, 32,690 readings | 9 V, 459 g official ([Amazon](https://www.amazon.com/?tag=techpassive-20) lists 13.8 oz) |

Two columns in this table are thin. In the standard column only four of the seven name Class 2 or the matching IEC/ANSI standard; HT-80A, TS-501B and TS-569B never state a class at all. In the frequency column only the Extech SL510 page leaves the row out, so you have to open its manual to find it. The next five sections take the numbers apart one at a time, then a branch table sorts the seven by what you are actually doing.

## TL;DR

- 💵 **Under $20 and you just want a number on a screen**: RISEPRO HT-80A, about $16.90 — A weighting only, Fast only, frequency ceiling 4 kHz; the listing's ±1.5 dB and the box manual's ±3.5 dB disagree, so do not put it in a report
- 🔉 **Around $30 with A/C and both Fast and Slow**: TopTes TS-501B, about $29.99 — 30 Hz–8 kHz, 2.25-inch backlit screen; no class stated, and it shows UL below 30 dB
- 🎛️ **Same money with an extra Sone mode**: TopTes TS-569B, about $36.99 — adds Sone on top of the TS-501B; the battery is listed as 3×AAA in one place and 2×AAAA in another
- 📈 **You need a record over time**: ennoLogic eS528L, about $116.95 — 32,000 timestamped points, 1 s to 24 h, Class 2 stated; Windows-only software, no calibration certificate
- 🧰 **You want a 167 mm body and a ±1 dB claim**: Extech SL510, about $169.90 — 160 g, 35–130 dB, Class 2; the official spec page has no frequency-range row
- 📐 **You want the range and the band opened up a step**: CRYSOUND CRY2831, about $169.99 — 29–138 dB, 20 Hz–12.5 kHz, A/C/Z, factory calibration certificate included; no calibrator in the box, no logging, no octave analysis
- 📡 **You want Bluetooth and a three-range logger**: Triplett SLM420BT, about $279.99 — three ranges, USB and iOS/Android app, 32,690 points; warranty is 1 year on Triplett's site and 2 years on the [Amazon](https://www.amazon.com/?tag=techpassive-20) listing

If you cannot decide, start with one question: will this reading go into a report? If yes, pick only from the four that state a class (eS528L, SL510, CRY2831, SLM420BT). If no, the two around $30 are enough. Second question: is the source low-frequency machinery? If yes, you need C weighting and the A-only unit is out. Sections 3 and 4 explain why those two questions come in that order.

## Number one: Class 2 is a tolerance ceiling, and two units may differ by 2.8 dB

IEC 61672-1:2013 sorts sound level meters into Class 1 and Class 2. What it sets is not one "accuracy of ±X dB" but a whole table of permitted deviations across frequency, level, temperature and humidity. On the 1 kHz row, publicly available acoustics material gives two figures: Class 1 ±1.1 dB and Class 2 ±1.4 dB, and the IEC 61672 explainer pages of several acoustic-instrument makers and test labs carry the same pair. China's GB/T 3785.1-2023 writes the same idea differently: intrinsic error ±0.7 dB for class 1 and ±1.0 dB for class 2; frequency response 16 Hz–20 kHz for class 1 and 20 Hz–8 kHz for class 2; lower measurement limit ≤20 dB(A) for class 1 and ≤30 dB(A) for class 2; self-generated noise ≤13 dB(A) for class 1 and ≤25 dB(A) for class 2.

Put that next to a shop page and the first counter-intuitive result appears. The Extech SL510 claims "±1 dB at 1 kHz", which is 0.4 dB tighter than the ±1.4 dB Class 2 allows at 1 kHz. The Triplett SLM420BT claims ±1.4 dB, sitting exactly on the Class 2 limit. The eS528L, CRY2831, TS-501B and TS-569B claim ±1.5 dB, 0.1 dB looser than that limit. The first two are quoting their own design or test targets; the other four are quoting a cautious figure close to the standard limit. They are not the same quantity and they do not form an accuracy ranking.

What can be compared is a number I worked out: how far apart two units that both "pass" may read on one steady 1 kHz source. The arithmetic is simple — each unit sits at its permitted limit in opposite directions, so the gap is twice the single-unit figure.

| Specification | Per unit | Allowed gap between two units (my calculation) | Note |
|---|---|---|---|
| Class 1 (1 kHz limit) | ±1.1 dB | 2.2 dB | None of the seven claims Class 1 |
| Class 2 (1 kHz limit) | ±1.4 dB | 2.8 dB | The figure the SLM420BT quotes |
| Maker's ±1 dB | ±1.0 dB | 2.0 dB | SL510; a maker's figure, not a class |
| Maker's ±1.5 dB | ±1.5 dB | 3.0 dB | TS-501B, TS-569B, eS528L, CRY2831 |
| HT-80A box manual | ±3.5 dB | 7.0 dB | The listing separately says ±1.5 dB |

Why this reaches your ears: the NIOSH recommended exposure limit is 85 dBA over 8 hours, and every +3 dB halves the allowed time (88 dBA for 4 hours, 91 for 2, 94 for 1). Two Class 2 meters that both pass can read 2.8 dB apart at the same workstation — 0.2 dB short of 3 dB, close enough that a borderline call flips a whole step of allowed time. So a "85 or 88?" judgement resting on one uncalibrated Class 2 meter does not hold up: either use the same meter at the same spot repeatedly, or check it against a sound calibrator. The hearing-protection article linked above already worked through how the NRR becomes a much smaller number at the workstation.

One more layer is easy to miss: a Class 2 verdict covers frequency response, linearity, temperature, humidity, battery voltage and more as a package. A listing that says Class 2 does not mean you get to see that package. Of the seven, only CRYSOUND explicitly states a factory calibration certificate on its page; ennoLogic's site states that the meter is calibrated to 94 dB at 1 kHz but does not come with a calibration certificate.

## Number two: a meter that stops at 4 kHz cannot see the 4–8 kHz band

A weighting is not a microphone tuned for human hearing; it is a table that subtracts (or adds) a value at each frequency. The public octave-band A-weighting corrections, in dB, are: 31.5 Hz −39.4, 63 Hz −26.2, 125 Hz −16.1, 250 Hz −8.6, 500 Hz −3.2, 1 kHz 0, 2 kHz +1.2, 4 kHz +1.0, 8 kHz −1.1, 16 kHz −6.6. Note the +1.0 at 4 kHz: near the top of the curve, where hearing is most sensitive, A weighting adds a little rather than taking away.

Lay the seven frequency ceilings on that table:

- The HT-80A's official range is 31.5 Hz–4 kHz, stopping right where the sensitive part of the A curve begins. The 4–8 kHz stretch, where A weighting only falls from +1.0 dB to −1.1 dB, is out of its reach. Switching-supply whine, dry bearing grind and pinhole air leaks put most of their energy in exactly that stretch. To be clear: this is an inference from the weighting table, not a measurement. I had no reference sound source to test band by band, so this stays at "it cannot read that band", not "it will read X dB low".
- Most models stop at 8 kHz, which matches the 20 Hz–8 kHz frequency-response ceiling that GB/T 3785.1-2023 sets for class 2.
- The CRY2831 goes 20 Hz–12.5 kHz. Its official sampling rate is 48 kHz, so a 24 kHz Nyquist ceiling puts the 12.5 kHz claim inside the sample rate (my calculation) rather than being propped up by interpolation.

The low end runs the other way. GB/T 3785.1-2023 sets the class 2 lower limit at 20 Hz; among the seven, the TS-501B says 30 Hz and the HT-80A 31.5 Hz while others say 20 Hz or 31.5 Hz. A weighting is already down to −39.4 dB at 31.5 Hz, so a 20–31.5 Hz gap matters far less to the dBA reading than the 4–8 kHz gap does (my judgement from the tables). But if the job is low-frequency hunting, that stretch should be read with C or Z weighting anyway, and A weighting will not show it — next section.

The CRY2831's 29 dB–138 dB range and its sub-25 dBA noise floor are worth checking against the standard too. GB/T 3785.1-2023 asks class 2 for a lower measurement limit of ≤30 dB(A) and self-generated noise ≤25 dB(A); this meter puts its range floor at 29 dB and its noise floor right on the 25 dBA line, which is to say the two numbers sit on the class 2 boundary rather than comfortably past it.

## Number three: A and C are two curves, and the A-only unit reads low at the bottom

A and C weighting are both 0 dB at 1 kHz, so at 1 kHz the two meters are identical; the difference lives at the ends. Subtract the A table from the public C table (C minus A, my calculation): 36.4 dB apart at 31.5 Hz, 25.4 at 63 Hz, 15.9 at 125 Hz, 8.6 at 250 Hz, 3.2 at 500 Hz, 0 at 1 kHz, 1.4 at 2 kHz, 1.8 at 4 kHz, 1.9 at 8 kHz, 1.9 at 16 kHz.

In plain terms: for a noise dominated by 63 Hz — transformer hum, a pump, a compressor on rubber feet, the blade-pass frequency of a fan — the C-weighted reading can sit about 25 dB above the A-weighted one, and up to 36 dB for a 31.5 Hz source. That is why occupational limits are written in dBA (the ear's take) while low-frequency energy and impact peaks are read in dBC or dB peak.

That gives one hard line for buyers: the HT-80A has A weighting only and cannot give you a C reading. Its bullets say so directly — FAST (125 mS) time weighting, TYPE A frequency weighting — and the official Q&A confirms A only. A low-frequency machine reading "very low" on it does not mean the low-frequency energy is small; it means the A curve took it away.

The CRY2831 is the one model in this round that offers all three: A, C and Z. Z weighting, per Larson Davis's description, is a 10 Hz–20 kHz passband with no frequency correction, showing the raw level before weighting. Having all three lets you separate "what the ear feels" from "how much energy there is". The SL510, eS528L, TS-501B, TS-569B and SLM420BT offer A and C, enough for everyday comparison but without Z.

There is also a reading trap buried in TopTes's official Q&A: on the TS-501B, MAX/MIN under A weighting gives Lmax and Lmin, while MAX/MIN under C weighting reads Lpeak rather than Lmax. In other words, if you want Lmax with C weighting, this meter will not give it; it gives you a C-weighted peak. Reading that sentence before buying is worth more than reading the ±1.5 dB.

## Number four: Fast and Slow differ by a factor of eight, and Lmax is not Lpeak

Time weighting is three time constants: Fast has τ = 125 ms with a 34.7 dB/s decay; Slow has τ = 1 s with 4.3 dB/s; Impulse has τ = 35 ms with 2.9 dB/s (public acoustics material; Impulse is a leftover from the older IEC 651). The ratios, by my arithmetic: 125 ms against 1 s is 1 to 8; 34.7 against 4.3 is about 8.07. The two pairs scale together by eight, which says Fast and Slow are not two independent "modes" but one detector with two scales.

The consequence: a burst lasting 0.2 s never reaches its true peak on Slow, and on Fast it only gets part of the way there; short impacts (a hammer blow, a pneumatic clamp, a valve release) must be read on Lpeak, not on the Fast maximum. Larson Davis's material draws the line clearly: Lmax is the highest value read through a time weighting (Fast or Slow), while Lpeak is the true peak with no time weighting, and for the same noise Lpeak is never below Lmax.

Among the seven, the HT-80A explains this the least: Fast only, no Slow, no Lpeak mode, so impact evidence rests on a Max hold. The TS-501B, TS-569B, SL510, eS528L, CRY2831 and SLM420BT all list both Fast and Slow. The TS-569B bullets say Fast updates every 0.125 seconds and Slow every 1 second, which is the same thing as Fast 125 ms and Slow 1 s.

The TS-569B adds a Sone mode (long-press UNIT to switch). Sone is a loudness unit, not a sound pressure level, and the two do not convert directly; the official page explains only how to switch, not what reference it converts against, and gives no dB-to-Sone table. This post does not invent that table — ask the maker for the reference before comparing Sone readings.

Auto power-off also hits long measurements. Both TopTes models state a 10-minute idle shut-off; the HT-80A box manual says 15 minutes; the SLM420BT listing says auto power-off can be disabled. For an eight-hour exposure curve those three behave completely differently: the eS528L and SLM420BT log to memory, and the two TopTes units rely on someone watching the screen.

## Number five: halving distance costs 6 dB only in a free field with a point source

OSHA's technical manual (Section III, Chapter 5) and several public noise-measurement handbooks say the same thing: for a point source in a free field, doubling the distance costs 6 dB; for a line source, 3 dB; indoors, with reflecting surfaces, the real drop is less than 6 dB. Three values that often get skipped, by my calculation: 20·log10(2) = 6.02 dB, 20·log10(1.5) = 3.52 dB, 20·log10(4) = 12.04 dB.

Multiply that by the NIOSH exchange rate and it gets uncomfortable: 12 dB of measuring-position difference is four steps of 3 dB, so allowed time divides by two to the fourth — 8 hours divided by 16 leaves 30 minutes. The same machine read at 0.5 m and at 2 m can yield "how long can I stay today" answers 16 times apart. "91 dBA beside the machine — is that over the limit?" starts with where and how high you stood, and whether there is a wall nearby.

So the tripod thread matters more than the resolution: Extech lists the optional TR100 tripod mount for the SL510, and among the user reviews ennologic publishes on its own site someone complains that the tripod thread's position means removing the bracket before changing batteries. Neither the SLM420BT nor the TS-501B listing states a tripod thread explicitly in this round, so check the product page or manual before assuming one.

## Number six: 94 dB is 1 pascal, 114 dB is 10 pascals, and none of the seven ships with a calibrator

Why are the calibration points 94 dB and 114 dB? My arithmetic: with 20 µPa as 0 dB, 94 dB is 1 Pa (20·log10(1 ÷ 0.00002) = 93.98) and 114 dB is 10 Pa (20·log10(10 ÷ 0.00002) = 113.98). The round numbers fall out of the definition rather than being chosen. The CRY2831's official reference levels are listed as 94 dB at 1 kHz and 114 dB at 1 kHz, with corrections for ambient conditions; CRYSOUND's stated reference conditions are 23 °C, 101.325 kPa and 50% RH.

Not one of the seven lists a sound calibrator in the box:

- SL510: 0.5-inch condenser mic, windscreen, wrist strap, 3×AAA; the TR100 tripod mount is an option
- SLM420BT: windscreen, USB cable, software, 9 V, hard canvas case, screwdriver
- eS528L: CD, USB cable, 9 V
- TS-501B: three batteries, pouch; TS-569B: 3×AAA, pouch
- HT-80A: foam windscreen ball, pouch, gift box
- CRY2831: the product page says calibrator not included and points to CRY3012 or CRY3018

For contrast, the REED R8050 manual I read this round recommends the R8090 (94 dB at 1 kHz) calibrator and requires a small screwdriver to adjust two potentiometers inside the meter — not a push-button calibration. No ASIN for the R8050 could be verified on [Amazon](https://www.amazon.com/?tag=techpassive-20) this round, so it appears here as a reference and is not linked. Whether to buy a calibrator and how often to recalibrate varies by maker, and this post does not set a schedule for them; what is certain is that without a calibrator there is no evidence chain.

## Branch table: which column to read for seven situations

| What you are doing | Column to check first | Matching models this round | What you accept |
|---|---|---|---|
| Measuring a neighbour, renovation or AC unit at home, just want a number | Range floor and over-range behaviour | TopTes TS-501B, about $29.99 | No class stated; shows UL below 30 dB; ±1.5 dB is a maker's figure |
| Workplace walk-round, numbers go into a safety record | Standard stated must be IEC 61672-1 Class 2 | eS528L $116.95, SL510 $169.90, CRY2831 $169.99, SLM420BT $279.99 | None of the four includes a calibrator; evidence needs one added |
| Low-frequency machines: pumps, fans, compressors, transformers | Needs C weighting, Z is a bonus | CRY2831 (A/C/Z); the other four Class 2 units all have A/C | HT-80A is A only and ruled out |
| Finding squeals, pinhole leaks, electronic noise | Frequency ceiling at or above 8 kHz | CRY2831 to 12.5 kHz; six reach 8 kHz | HT-80A stops at 4 kHz and misses the band |
| Logging an 8-hour exposure curve | Memory points and logging interval | eS528L 32,000 points, 1 s–24 h; SLM420BT 32,690 points, programmable rate | eS528L software is Windows-only; SLM420BT is heavier and dearer |
| Getting readings onto a phone on site | Bluetooth and app | SLM420BT (iOS / Android app, USB) | About $279.99, 459 g official |
| Budget under $20 | Treat the reading as qualitative | RISEPRO HT-80A, about $16.90 | A only, Fast only, listing ±1.5 dB versus manual ±3.5 dB |

## RISEPRO HT-80A: $16.90, A weighting only, Fast only, ceiling 4 kHz

The listing gives 30–130 dB, ±1.5 dB, 31.5 Hz–4 kHz, A weighting, Fast (125 ms), 0.1 dB resolution, a 1/2-inch electret condenser mic, about 50 hours on a 9 V battery, 170×58×35 mm, 107 g, a 15-minute auto power-off, OL on over-range, and a foam ball and pouch in the box. The link is here: [RISEPRO HT-80A (ASIN B01EZZ8B5Q)](https://www.amazon.com/dp/B01EZZ8B5Q?tag=techpassive-20). It is the cheapest of the seven and the thinnest on specification.

*RISEPRO HT-80A official product image main · Image source: official product page / brand media*

*RISEPRO HT-80A official product image detail 1 · Image source: official product page / brand media*

*RISEPRO HT-80A official product image detail 2 · Image source: official product page / brand media*

*RISEPRO HT-80A official product image detail 3 · Image source: official product page / brand media*

*RISEPRO HT-80A official product image detail 4 · Image source: official product page / brand media*

*RISEPRO HT-80A official product image detail 5 · Image source: official product page / brand media*

*RISEPRO HT-80A official product image detail 6 · Image source: official product page / brand media*

The flaws, honestly: first, two official documents disagree on accuracy — the listing says ±1.5 dB, the box manual (same model, PDF) says ±3.5 dB at 94 dB and 1 kHz. Between numbers 2 dB apart the maker does not say which is current, so both are listed and neither is picked for them. Second, A weighting only, no C and no Z, so low-frequency machinery is out of reach (section 4). Third, Fast only, no Slow and no Lpeak mode, so impact noise rests on Max hold. Fourth, the frequency ceiling is 4 kHz and the 4–8 kHz band is missing (section 3). Fifth, the listing states no IEC 61672 class, so this is not "a cheap substitute for a Class 2 meter" — it reports no class at all.

Evidence boundary: the manual is a PDF hosted by a component-parts site, and RISEPRO has no reachable brand spec page, so which of ±1.5 and ±3.5 is current cannot be cross-checked against a manufacturer site. The manual elsewhere describes the power source as 4×AAA, at odds with the listing's 9 V; this post follows the listing.

## TopTes TS-501B: $29.99, both A/C and both Fast and Slow

Official figures: 30–130 dB, ±1.5 dB, 30–8000 Hz, A / C weighting, 2.25-inch backlit LCD, MAX/MIN, data hold, Fast 125 ms and Slow 1 s, 10-minute auto power-off, 3×AAA, pouch included, a 3-year warranty on the maker's site, factory calibrated (stated, though no calibration certificate is mentioned). Listing link: [TopTes TS-501B (ASIN B0B9BC4N2X, orange)](https://www.amazon.com/dp/B0B9BC4N2X?tag=techpassive-20).

*TopTes TS-501B official product image main · Image source: official product page / brand media*

*TopTes TS-501B official product image detail 1 · Image source: official product page / brand media*

*TopTes TS-501B official product image detail 2 · Image source: official product page / brand media*

*TopTes TS-501B official product image detail 3 · Image source: official product page / brand media*

*TopTes TS-501B official product image detail 4 · Image source: official product page / brand media*

*TopTes TS-501B official product image detail 5 · Image source: official product page / brand media*

*TopTes TS-501B official product image detail 6 · Image source: official product page / brand media*

*TopTes TS-501B official product image detail 7 · Image source: official product page / brand media*

The flaws: first, no class stated; ±1.5 dB is a maker's figure and cannot be discussed as if it were Class 2 (section 2). Second, the official Q&A says it displays "UL" below 30 dB — a bedroom at night or a quiet study already sits around 25–30 dBA, and in that band this meter gives you UL instead of a number. Third, the same Q&A says MAX/MIN under C weighting is Lpeak, not Lmax, so C-weighted Lmax needs a different model. Fourth, the 30 Hz floor is 10 Hz above the 20 Hz that GB/T 3785.1-2023 sets for class 2 (the effect sits mostly under C weighting, since A weighting is already −39.4 dB at 31.5 Hz). Fifth, the page does not say the 10-minute shut-off can be disabled, so long runs need someone present.

Evidence boundary: there is a green variant in the same family (listed with temperature and humidity), but its ASIN was not verified on its product page this round and so is not linked. The 3-year warranty comes from toptestools' product page; the [Amazon](https://www.amazon.com/?tag=techpassive-20) listing does not repeat that term.

## TopTes TS-569B: $36.99, one more Sone mode, two battery specs

Official figures: 30–130 dB, ±1.5 dB, 31.5 Hz–8 kHz, A / C weighting, dB and Sone units, Fast 0.125 s and Slow 1 s, MAX/MIN, data hold, 10-minute auto power-off, 3×AAA, 7 oz, 7.68×2.17×1.14 in. Listing link: [TopTes TS-569B (ASIN B0HFJ3GML9)](https://www.amazon.com/dp/B0HFJ3GML9?tag=techpassive-20).

*TopTes TS-569B official product image main · Image source: official product page / brand media*

*TopTes TS-569B official product image detail 1 · Image source: official product page / brand media*

*TopTes TS-569B official product image detail 2 · Image source: official product page / brand media*

*TopTes TS-569B official product image detail 3 · Image source: official product page / brand media*

*TopTes TS-569B official product image detail 4 · Image source: official product page / brand media*

*TopTes TS-569B official product image detail 5 · Image source: official product page / brand media*

*TopTes TS-569B official product image detail 6 · Image source: official product page / brand media*

The flaws: first, the battery is specified two ways — the bullets say three durable batteries are included (3×AAA), while the product-information block says 2×AAAA; go by the unit in hand, both are listed here. Second, again no class stated. Third, Sone has a switching instruction but no stated reference (section 4). Fourth, as with the TS-501B, the maker's Q&A line on C-weighted MAX/MIN reading a peak appears; the 569B page does not restate it on its own, so this paragraph draws no separate conclusion. Fifth, the page does not distinguish Lpeak from Lmax, using only MAX/MIN.

Evidence boundary: 7 oz works out to about 198 g (my calculation, 1 oz = 28.35 g); ±1.5 dB and 31.5 Hz–8 kHz are corroborated between the [Amazon](https://www.amazon.com/?tag=techpassive-20) bullets and toptestools' product page.

## ennoLogic eS528L: $116.95, 32,000 logged points, Windows-only software

Official figures: 30–130 dB, ±1.5 dB, IEC 61672-1:2013 Class 2, 31.5 Hz–8 kHz, 0.1 dB resolution, A / C weighting, Fast 125 ms and Slow 1 s, logging interval 1 s to 24 h, 32,000 timestamped points (numbers, not audio), analog AC / DC output, 9 V or USB external power, 8.5×2.5×1.25 in, 8.8 oz with battery (about 250 g, my calculation), a 10-year warranty on the maker's site, CD, USB cable and 9 V in the box. The manufacturer lists it at $109.95; the [Amazon](https://www.amazon.com/?tag=techpassive-20) buybox on December 23, 2026 was $116.95. Listing link: [ennoLogic eS528L (ASIN B07V4H1SJ9)](https://www.amazon.com/dp/B07V4H1SJ9?tag=techpassive-20).

*ennoLogic eS528L official product image main · Image source: official product page / brand media*

*ennoLogic eS528L official product image detail 1 · Image source: official product page / brand media*

*ennoLogic eS528L official product image detail 2 · Image source: official product page / brand media*

*ennoLogic eS528L official product image detail 3 · Image source: official product page / brand media*

*ennoLogic eS528L official product image detail 4 · Image source: official product page / brand media*

*ennoLogic eS528L official product image detail 5 · Image source: official product page / brand media*

*ennoLogic eS528L official product image detail 6 · Image source: official product page / brand media*

The flaws: first, the site states it is calibrated to a 94 dB at 1 kHz reference but does not come with a calibration certificate — a Class 2 claim without traceable paperwork. Second, the bundled software is Windows-only, so Mac users need a virtual machine or read the screen. Third, user reviews that ennologic itself publishes on the page mention a battery door that needs a screwdriver, fast battery drain over 4–5 hour runs, a tripod thread positioned so the bracket must come off before a battery change, and a software cursor that is awkward to line up on peaks. Those are user reviews, not specifications, and are labelled as such here. Fourth, the title says 30–130 dBA while the specs say A / C, so the title's dBA does not mean "A only". Fifth, the page does not say whether auto power-off can be disabled; check the manual before a long run.

Evidence boundary: 32,000 points and 1 s–24 h come from ennologic's product page; the 10-year warranty is from the maker's site and is not repeated on the [Amazon](https://www.amazon.com/?tag=techpassive-20) page.

## Extech SL510: $169.90, a ±1 dB claim, and no frequency range on the official spec page

Official figures: 35–130 dB, basic accuracy ±1 dB at 1 kHz, 0.1 dB resolution, A / C weighting, Fast / Slow, 0.5-inch (12.7 mm) condenser mic, data hold, min/max, 167×45×20 mm, 160 g, 3×AAA, 2-year warranty, CE; the listing says it meets Class 2 and cites IEC 61672-2013 and ANSI/ASA S1.4 Part 1; the TR100 tripod mount is optional. Extech lists it at $210.00; the [Amazon](https://www.amazon.com/?tag=techpassive-20) buybox on December 23, 2026 was $169.90. Listing link: [Extech SL510 (ASIN B075VCNH3J)](https://www.amazon.com/dp/B075VCNH3J?tag=techpassive-20).

*Extech SL510 official product image main · Image source: official product page / brand media*

*Extech SL510 official product image detail 1 · Image source: official product page / brand media*

The flaws: first, the extech.com spec table I read has no frequency-range row — a meter that claims Class 2, with frequency response not visible on its own page and only checkable in the manual. That is not a claim that the figure does not exist; it is a claim that a buyer cannot see it there. Second, the 35 dB floor sits one step above the 30 dB most models use, and how it displays below 35 dB is not stated on the official page. Third, this particular [Amazon](https://www.amazon.com/?tag=techpassive-20) offer sits under Global Store and carries the standard international-product line saying the manufacturer warranty may not apply, which should be squared with Extech's 2-year warranty. Fourth, no sound calibrator and no tripod mount in the box.

Evidence boundary: since the official spec page does not give a frequency range, column six of the table says "not listed on the official spec page" rather than borrowing a figure from somewhere else. The 160 g and 167×45×20 mm agree between Extech's page and the [Amazon](https://www.amazon.com/?tag=techpassive-20) bullets.

## CRYSOUND CRY2831: $169.99, a 29 dB floor and a 12.5 kHz ceiling, calibration certificate included

Official figures: IEC 61672-1:2013 Class 2, 29–138 dB, 20 Hz–12.5 kHz, ±1.5 dB, self-noise below 25 dBA, A / C / Z weighting, Fast / Slow, measuring parameters Lp and Lmax, 48 kHz sampling, 128×64 LCD, in-house CRY321 1/2-inch electret condenser mic (−32±2 dBV/Pa), CRY2830PA preamp, reference levels 94 dB and 114 dB at 1 kHz, 4×AA, IP54, 300 g, 249×76×30 mm, AC / DC output, 3.5 mm audio out, DC input (adapter not included), factory calibrated with a calibration certificate. The manufacturer lists it at $169.99 (was $179.99); the [Amazon](https://www.amazon.com/?tag=techpassive-20) buybox on December 23, 2026 was $169.99. Listing link: [CRYSOUND CRY2831 (ASIN B0GSFFG34M)](https://www.amazon.com/dp/B0GSFFG34M?tag=techpassive-20).

*CRYSOUND CRY2831 official product image main · Image source: official product page / brand media*

*CRYSOUND CRY2831 official product image detail 1 · Image source: official product page / brand media*

*CRYSOUND CRY2831 official product image detail 2 · Image source: official product page / brand media*

*CRYSOUND CRY2831 official product image detail 3 · Image source: official product page / brand media*

*CRYSOUND CRY2831 official product image detail 4 · Image source: official product page / brand media*

*CRYSOUND CRY2831 official product image detail 5 · Image source: official product page / brand media*

*CRYSOUND CRY2831 official product image detail 6 · Image source: official product page / brand media*

*CRYSOUND CRY2831 official product image detail 7 · Image source: official product page / brand media*

*CRYSOUND CRY2831 official product image detail 8 · Image source: official product page / brand media*

The flaws: first, the official FAQ states plainly that it does not log data, record audio or run octave-band analysis — a record over time has to come from the AC / DC output into another logger, which is a real gap against an "eight-hour log" requirement. Second, no sound calibrator included; CRYSOUND's page points to its own CRY3012 or CRY3018. Third, four numbers disagree between the English page and the Chinese site: operating temperature −10 to +50 °C on the English page against −20 to +60 °C on the Chinese one; 249×76×30 mm against 230×76×30.5 mm; 29–138 dB against 30–135 dBA; and the Chinese page still cites GB/T 3785.1-2010 rather than the 2023 edition. Fourth, 300 g is nearly double the 160 g SL510, a burden to hold for long. Fifth, the sub-25 dBA noise floor sits right on the class 2 limit rather than comfortably past it.

Evidence boundary: the three weightings, the 29 dB floor, the 12.5 kHz ceiling and the 48 kHz sampling rate agree between crysound.com's product page and the [Amazon](https://www.amazon.com/?tag=techpassive-20) bullets; the temperature and size conflicts are both listed and no single value is presented as settled.

## Triplett SLM420BT: $279.99, Bluetooth and three ranges, two warranty years

Official figures: IEC 61672-1 Class 2, ±1.4 dB, 30–130 dB split into Auto plus Low 30–80, Med 50–100 and High 80–130, 31.5 Hz–8 kHz, 0.1 dB resolution, A / C, Fast 125 ms and Slow 1 s, analog output AC 1 Vrms and DC 10 mV/dB, USB and Bluetooth (iOS / Android app), 32,690 stored points with programmable sample rate and date/time stamps, 9 V, 280×60×45 mm, 16.2 oz (about 459 g), windscreen, USB cable, software, 9 V, screwdriver and hard canvas case in the box. Listing link: [Triplett SLM420BT (ASIN B0H1LBYL7D)](https://www.amazon.com/dp/B0H1LBYL7D?tag=techpassive-20).

*Triplett SLM420BT official product image main · Image source: official product page / brand media*

*Triplett SLM420BT official product image detail 1 · Image source: official product page / brand media*

*Triplett SLM420BT official product image detail 2 · Image source: official product page / brand media*

*Triplett SLM420BT official product image detail 3 · Image source: official product page / brand media*

The flaws: first, two warranty versions — Triplett's product page says 1 year, the [Amazon](https://www.amazon.com/?tag=techpassive-20) bullets say 2, worth one question to the seller. Second, weight differs by 68 g: 16.2 oz (459 g) officially against 13.8 oz (about 391 g, my calculation) in [Amazon](https://www.amazon.com/?tag=techpassive-20)'s item-weight field. Third, the official FAQ admits it is not designed for impact noise or low-frequency noise; it has C weighting but is not built around impacts. Fourth, at 459 g it is the heaviest of the seven and at $279.99 the most expensive; Bluetooth and an app come with size and price. Fifth, the NIST-traceable SLM420BT-NIST is not stocked and the FAQ says it adds 11 business days. Sixth, a higher price is not a higher class: it claims Class 2, ±1.4 dB, the same class as the SL510.

Evidence boundary: triplett.com rate-limited direct fetches this round (HTTP 429), so the official figures above come from the triplett.com page content returned through search, cross-checked against authorised distributor pages. The 32,690 points agree between the [Amazon](https://www.amazon.com/?tag=techpassive-20) bullets and the distributor page.

## Where the official numbers disagree, and the evidence boundary

Here are the disagreements as a table, with the way this post handles each one:

| Item | One source says | Another source says | How the text handles it |
|---|---|---|---|
| HT-80A accuracy | Listing ±1.5 dB | Box manual ±3.5 dB (94 dB, 1 kHz) | Both listed, neither picked |
| HT-80A power | Listing 9 V | Manual once says 4×AAA | Follows the listing, notes the manual |
| TS-569B batteries | Bullets 3×AAA | Product details 2×AAAA | Both listed, go by the unit |
| CRY2831 temperature | English page −10 to +50 °C | Chinese site −20 to +60 °C | Reports the conflict, no single value |
| CRY2831 dimensions | 249×76×30 mm | 230×76×30.5 mm | Uses the English page, notes the other |
| CRY2831 range | English page and [Amazon](https://www.amazon.com/?tag=techpassive-20) 29–138 dB | Chinese page 30–135 dBA | Uses 29–138 dB |
| SLM420BT warranty | Maker 1 year | [Amazon](https://www.amazon.com/?tag=techpassive-20) bullets 2 years | Both listed |
| SLM420BT weight | Official 16.2 oz / 459 g | [Amazon](https://www.amazon.com/?tag=techpassive-20) 13.8 oz | Uses the official 459 g |
| SL510 price | extech.com $210.00 | [Amazon](https://www.amazon.com/?tag=techpassive-20) buybox $169.90 | [Amazon](https://www.amazon.com/?tag=techpassive-20) price shown, list price alongside |
| eS528L price | ennologic.com $109.95 | [Amazon](https://www.amazon.com/?tag=techpassive-20) buybox $116.95 | [Amazon](https://www.amazon.com/?tag=techpassive-20) price shown, list price alongside |

The evidence boundary, item by item:

1. Price basis: all [Amazon](https://www.amazon.com/?tag=techpassive-20) US buybox figures in USD pulled on December 23, 2026, moving with stock and promotions as of writing; manufacturer list prices from the same day are given in each product section.

2. Sources for the numbers: extech.com product pages (SL510, 407730), crysound.com product page and Chinese site, ennologic.com product page and its published user reviews, toptestools.com product page and Q&A, triplett.com product page and Q&A, [Amazon](https://www.amazon.com/?tag=techpassive-20) product pages (all seven ASINs resolved to a productTitle on their product pages), REED manuals and model comparison sheet, public pages for GB/T 3785.1-2023 and IEC 61672-1, public explainers on A/C/Z weighting and time weighting (including Larson Davis's entries), OSHA Technical Manual Section III Chapter 5, the NIOSH noise limits page, and a public octave-band weighting table. All from public sources as of December 23, 2026.

3. Three things are my own arithmetic: the allowed gap between two units (single unit × 2), the C-minus-A weighting differences, and distance drop-off 20·log10(ratio) with the NIOSH time conversion (halving every 3 dB). Each is marked "my calculation" with the formula shown.

4. What was not done: there was no hardware this round, and no reference source or calibrator was used to verify any meter's reading, so the word "measured" does not appear for any product; every inference states whether it rests on a weighting table or a manufacturer figure.

5. Comparison models whose official specs were read but whose ASINs were not verified this round, and which are therefore not linked: Extech 407730 (list $114.00, 40–130 dB, ±2 dB, 0.5-inch condenser mic) and REED R8050 (±1.4 dB, two ranges over 30–130 dB, 31.5 Hz–8 kHz, 0–40 °C only). They appear as reference only, not as recommendations.

6. Phone decibel apps: no app's metrological class or calibration method was verified this round, so none is used as a comparison and none is suggested as a substitute for anything in the table.

## FAQ

**Q: I only want to measure renovation noise, a neighbour's dog or an outdoor AC unit. Is a cheap meter enough?**

A: It is enough, as long as you know where it stops. All three budget units (HT-80A, TS-501B, TS-569B) stop at a 30 dB or 35 dB floor, and a quiet room at night already sits at 25–30 dBA, where the TS-501B shows UL. None of the three states a class either, so the reading is fine for "roughly how loud", not for a complaint file. For evidence, choose one of the four with Class 2 and add a 94 dB sound calibrator.

**Q: A weighting or C weighting — which one do I read?**

A: Regulations and occupational limits are written in dBA (the ear's take), so "is this loud, will it hurt" is an A question. Low-frequency energy (pumps, fans, compressors, transformers, subwoofers) is a C question, with Z a bonus. The A-only HT-80A cannot do C, so it is out for low-frequency work.

**Q: My two meters read 2 dB apart. Is one of them wrong?**

A: Not necessarily. Under the IEC 61672-1 limit at 1 kHz, two passing Class 2 meters may differ by 2.8 dB (my calculation, 1.4 × 2), and two units with ±1.5 dB maker claims by 3.0 dB. A 2 dB gap falls inside what is allowed, so it cannot tell you which one drifted. To decide, check each against the same 94 dB at 1 kHz calibrator.

**Q: Do I have to buy a sound calibrator? How often should it be recalibrated?**

A: If readings go into a report or support a remediation or a dispute, the calibrator is that link: none of the seven ships with one, and what the CRY2831 includes is a factory calibration certificate, not a field calibrator. How often to recalibrate varies by maker, and this post does not set a schedule for them; what is certain is that CRYSOUND's stated reference conditions are 23 °C, 101.325 kPa and 50% RH, with reference levels at 94 dB and 114 dB.

**Q: What is the difference between Lmax and Lpeak?**

A: Lmax is the highest value read through a time weighting (Fast or Slow); Lpeak is the true peak with no time weighting, and for the same noise Lpeak is never lower than Lmax. Short impacts (hammer blows, valve releases, pneumatic clamps) need Lpeak, and the TS-501B's official Q&A adds that its C-weighted MAX/MIN reads Lpeak rather than Lmax.

**Q: Can a decibel app on my phone replace these meters?**

A: This post did not verify any app's class, microphone response or calibration method, so no app is used as a comparison and none is suggested as a substitute. For "is this 60 or 90", fine. For a regulatory limit, go back to a model that states a class, and remember the 2.8 dB allowed gap from section 2.

## The last line

A sound level meter does not hand you "the real decibel". It hands you one number from an instrument with an allowed error, at one position, on one weighting, through one time constant. Before buying, write down those three things — what you are measuring, who reads it, whether you need evidence — and the ±dB and the Class become a ruler again rather than a selling point.
