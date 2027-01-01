---
title: "Why LCR Meter Readings Disagree: Four Denominators"
lang: en
slug: 2027-01-02-why-lcr-meter-readings-disagree-four-denominators-en
published: 2027-01-02
html_url: https://yaohehe.github.io/2027-01-02-why-lcr-meter-readings-disagree-four-denominators-en.html
kind: affiliate
tags: [LCR meter, component testing, maker tools]
has_affiliate_links: true
---

*LCR reading verification chain · diagram drawn from this article*

The usual way to buy an LCR meter is to collect three headline labels — 0.05% basic accuracy, 100 kHz test frequency, four-wire Kelvin — and assume they stack. Then you measure the same electrolytic capacitor on two meters, get different numbers, and suspect that one instrument is broken. I actually checked the [Amazon](https://www.amazon.com/?tag=techpassive-20) US listings and USD buybox prices of five currently offered models, and cross-read the DE-5000 user and service manual hosted by IET Labs, the official B&K Precision 891 and 878B/879B/880 data sheets, and HIOKI's component measurement guide. They all point to the same conclusion: an LCR reading is not a single property of the component. It is the impedance of that component at a specified frequency, level, wiring and equivalent-circuit model. This is affiliate content: product links go to [Amazon](https://www.amazon.com/?tag=techpassive-20), and if you buy through them we may earn a commission at no extra cost to you.

## Denominator One: Test Frequency Selects Which Part of the Component You See

The DE-5000 manual is blunt when it explains frequency selection: "test frequency affects the accuracy of the reading", and "the LCR impedance scale ranges are based on the test frequency." That is why the same capacitor returns different capacitance and ESR values at 100 Hz, 1 kHz and 100 kHz. HIOKI's application guide is more concrete: its measurement example for aluminum electrolytic capacitors runs Cs-D at 120 Hz and ESR at 100 kHz, while the JIS C5101-4 table in the same guide specifies 100 Hz or 120 Hz for C, D (tan delta) and Rs (ESR). Capacitance and ESR do not have to be read at the same frequency in the first place — check which line your component datasheet specifies before you compare two meters.

Frequency is not a minor correction to accuracy. In the B&K Precision 891 data sheet, the impedance accuracy table is split by frequency band and impedance: in the 1 kΩ to 10 kΩ row, DC and 20 Hz–1 kHz give 0.05% ± 1 digit, while 100 kHz–200 kHz loosens to 1% ± 1 digit, a 20x difference. In the 0.1 Ω to 1 Ω row, the same frequency step goes from 1% ± 1 digit to 5% ± 1 digit. On the inductor side, HIOKI warns that a coil's inductance and parasitic capacitance form a self-resonance, so L and Q should be measured well below the self-resonant frequency; impedance rises with frequency as Z = j2πfL, so the range must follow.

In buying terms, this separates fixed frequency points from continuous adjustment. The DE-5000 offers five fixed points: 100 Hz, 120 Hz, 1 kHz, 10 kHz and 100 kHz. The ET4401 gives 10 fixed points up to 10 kHz, the ET4410 gives 16 up to 100 kHz, while the ET4510 and TH2830 reach 100 kHz with 1 Hz or programmable steps. If your component datasheet calls for 400 Hz or 20 kHz, a fixed-point instrument can only take the closest available point, and you should record the frequency you actually used.

## TL;DR: Match the Instrument to the Frequency and Level You Really Need

- **Portable and budget-conscious**: DER EE DE-5000, about $186.99, five fixed frequencies plus true four-wire Kelvin for repair benches and field checks.
- **Entry benchtop, low-frequency work only**: East Tester ET4401, about $228.00, 10 fixed points to 10 kHz with 0–1500 mV internal bias.
- **General benchtop coverage**: East Tester ET4410, about $339.99, 16 fixed points to 100 kHz, 0.1% basic accuracy, DCR and electrolytic capacitor modes.
- **Continuous frequency and fine level steps**: East Tester ET4510, about $400.00, 10 Hz–100 kHz in 1 Hz steps with 0.1–2 V level in 1 mV steps.
- **Programmable level and higher bias current**: Tonghui TH2830, about $898.00, 34 points to 100 kHz, 10 mVrms–2.0 Vrms level and 0–±5 V / 50 mA bias.

These are the USD buybox prices shown on the product pages when checked on 2027-01-02 (as of publication). Confirm the current price and shipping status before ordering.

## Denominator Two: That Percentage Holds Only Under a Narrow Set of Conditions

Product titles put 0.1% or 0.2% up front, but the percentage in a data sheet has conditions attached. The B&K Precision 891 footnote states that accuracy is based on a 1 Vrms test signal and slow measurement speed, and that using 0.5 Vrms multiplies the Ae error term by 1.1. The same sheet lists 800 ms per measurement at slow speed and 200 ms at fast speed, 100 Ω nominal output impedance, and ±0.1% frequency accuracy. The DE-5000 manual puts its conditions at the top of the accuracy chapter: 23°C ± 5°C, below 75% relative humidity, measured with the TL-21 alligator clip lead case after open and short calibration; every accuracy figure is written as ±(percentage of reading + number of least significant digits).

One concrete row makes the point. On the DE-5000's 200.00 Ω range, accuracy is 1.0% + 3 digits at 100/120 Hz, 0.3% + 2 digits at 1 kHz and 10 kHz, and 0.6% + 3 digits at 100 kHz. On the 20.000 Ω range, the 100/120 Hz column is a dash — no accuracy claim at all — while 1 kHz and 10 kHz give 1.0% + 3 digits and 100 kHz gives 2.0% + 3 digits. A bare "0.3% accuracy" claim without range, frequency and calibration state tells you almost nothing about which meter is more accurate for your part. This is the same family of error as "resolution is not accuracy" in my [2026-10-31 USB power meter article](https://yaohehe.github.io/2026-10-31-how-to-read-usb-power-meter-specs-five-numbers-to--en.html).

## Denominator Three: Signal Level and DC Bias Set the Operating Point

A higher test level is not automatically more accurate. HIOKI's guide notes that inductors with magnetic cores have current dependence, so the test signal must stay below the level that saturates the core; high-dielectric-constant ceramics such as X5R and X7R change capacitance with test voltage and temperature; and the actual current through the device depends on the open-circuit voltage, output impedance and DUT impedance, not just the front-panel setting. B&K 891's fixed 0.5/1 Vrms with 100 Ω output impedance, the DE-5000's typical 0.5 Vrms, the ET4401's six fixed voltages from 0.1 to 2 V plus 0–1500 mV internal bias, the ET4510's 0.1–2 V in 1 mV steps plus up to 1500 mV bias, and the TH2830's 10 mVrms–2.0 Vrms programmable level plus 0–±5 V / 50 mA bias cover quite different test conditions.

If you measure an MLCC or a power inductor under DC bias, a fixed-level, bias-free handheld meter only gives a small-signal, zero-bias reading; it cannot substitute for the in-circuit operating point. Conversely, if you mostly sort plain resistors and non-polar capacitors, paying for programmable 2 Vrms levels and 50 mA bias buys little.

## Denominator Four: Two-Wire, Four-Wire Kelvin, and Series Versus Parallel

The B&K Precision 878B/879B/880 data sheet explains the wiring denominator directly: the included four-terminal Kelvin test leads reduce the effect of lead impedance and contact resistance, improving accuracy especially for low-impedance measurements. Within that handheld family, the 879B is a two-terminal instrument with four fixed frequencies, 0.6 Vrms and 0.5% basic accuracy; the 880 adds a four-terminal configuration, five frequencies up to 100 kHz, 0.1% basic accuracy and selectable 0.3/0.6/1 Vrms levels. The 891 bench instrument includes Kelvin clip leads as standard accessories. The DE-5000 manual specifies true four-wire Kelvin mode and says that in Auto LCR mode it selects parallel equivalent above 100 kΩ and series equivalent below 100 kΩ.

HIOKI's general guidance, however, does not use a 100 kΩ threshold: low-impedance devices below roughly 100 Ω should use the series equivalent model, high-impedance devices above roughly 10 kΩ should use the parallel model, and between 100 Ω and 10 kΩ you should check with the component manufacturer. Two official sources using different automatic-switching rules is exactly why "auto series/parallel" is a default strategy, not a law of physics. When measuring low ESR or small high-impedance capacitors, lock the equivalent mode manually and record Cs/Cp or Ls/Lp. Open and short calibration is also not optional: the DE-5000 accuracy table marks starred ranges with an explicit recommendation to perform open/short calibration first.

## DER EE DE-5000: Five Fixed Points and True Four-Wire Kelvin in a Handheld Body

The DE-5000 product page at [Amazon](https://www.amazon.com/dp/B00S298KJO?tag=techpassive-20) shows $186.99 (as of publication), with the listing specifying 19999/9999-count dual display, five frequencies at 100/120 Hz and 1/10/100 kHz, AUTO-LCR detection, automatic series/parallel selection, and a standard kit of TL-21 alligator clips, TL-22 SMD tweezers, TL-23 guard lead and a 9 V battery. The manual gives a nominal 1.2 readings/second rate, 0.5 Vrms typical test signal, 350 g weight, and automatic ranges of 20.000 μH–2000 H, 200.00 pF–20.00 mF and 20.000 Ω–200.0 MΩ.

*DER EE DE-5000 手持 LCR 表 DE-5000 official product image Main view · Image source: official product page / brand media*

*DER EE DE-5000 手持 LCR 表 DE-5000 official product image Detail 1 · Image source: official product page / brand media*

*DER EE DE-5000 手持 LCR 表 DE-5000 official product image Detail 2 · Image source: official product page / brand media*

*DER EE DE-5000 手持 LCR 表 DE-5000 official product image Detail 3 · Image source: official product page / brand media*

**Real drawbacks**: only five fixed frequencies — no 400 Hz or 20 kHz — and no adjustable test level or DC bias; 1.2 readings/second is too slow for production sorting; starred ranges require open/short calibration to meet the published accuracy; the IR-to-USB transfer kit is an accessory, not included. It fits a repair bench or field checks, not a programmable component analyzer.

## East Tester ET4401: Ten Fixed Points to 10 kHz on a Budget

The ET4401 product page at [Amazon](https://www.amazon.com/dp/B0GD71R2VG?tag=techpassive-20) shows $228.00 (as of publication), with the listing specifying 0.2% basic accuracy, 10 fixed points (100/120/200/400/800 Hz and 1/2/4/8/10 kHz), a 3.5-inch dual 5-digit TFT, six fixed test voltages from 0.1 to 2 V, 0–1500 mV internal DC bias, selectable 2/4/8 readings per second, open/short calibration, DCR and electrolytic capacitor modes, plus RS232, USB Device and SCPI support.

*East Tester ET4401 LCR 表 ET4401 official product image Main view · Image source: official product page / brand media*

*East Tester ET4401 LCR 表 ET4401 official product image Detail 1 · Image source: official product page / brand media*

*East Tester ET4401 LCR 表 ET4401 official product image Detail 2 · Image source: official product page / brand media*

*East Tester ET4401 LCR 表 ET4401 official product image Detail 3 · Image source: official product page / brand media*

*East Tester ET4401 LCR 表 ET4401 official product image Detail 4 · Image source: official product page / brand media*

*East Tester ET4401 LCR 表 ET4401 official product image Detail 5 · Image source: official product page / brand media*

**Real drawbacks**: the frequency ceiling stops at 10 kHz, so it cannot run a 100 kHz ESR check on aluminum electrolytics; 0.2% is a basic-accuracy claim without a full frequency-by-impedance accuracy matrix, making its error boundaries less transparent than the B&K 891 data sheet; 1500 mV of internal bias is still modest for evaluating MLCCs under several volts. It brings adjustable level and bias into an entry price bracket, at the cost of frequency reach and accuracy disclosure.

## East Tester ET4410: Sixteen Points Reaching 100 kHz

The ET4410 product page at [Amazon](https://www.amazon.com/dp/B0HCNP6B33?tag=techpassive-20) shows $339.99 (as of publication), with the listing specifying 0.1% basic accuracy, 16 fixed frequencies (100/120/200/400/800 Hz; 1/2/4/8/10/15/20/40/50/80 kHz and 100 kHz), six test levels from 0.1 to 2 V, ranges of 0.001 μH–9999 H, 0.001 pF–99.999 mF and 0.0001 Ω–99.99 MΩ, DCR mode, electrolytic capacitor mode and open/short calibration, with USB Device, RS232 and Handler interfaces.

*East Tester ET4410 LCR 表 ET4410 official product image Main view · Image source: official product page / brand media*

*East Tester ET4410 LCR 表 ET4410 official product image Detail 1 · Image source: official product page / brand media*

*East Tester ET4410 LCR 表 ET4410 official product image Detail 2 · Image source: official product page / brand media*

*East Tester ET4410 LCR 表 ET4410 official product image Detail 3 · Image source: official product page / brand media*

*East Tester ET4410 LCR 表 ET4410 official product image Detail 4 · Image source: official product page / brand media*

*East Tester ET4410 LCR 表 ET4410 official product image Detail 5 · Image source: official product page / brand media*

*East Tester ET4410 LCR 表 ET4410 official product image Detail 6 · Image source: official product page / brand media*

*East Tester ET4410 LCR 表 ET4410 official product image Detail 7 · Image source: official product page / brand media*

*East Tester ET4410 LCR 表 ET4410 official product image Detail 8 · Image source: official product page / brand media*

**Real drawbacks**: the 16 points are still discrete rather than continuous sweep; the listing does not state the temperature, speed, level and impedance interval behind the 0.1% figure, so it cannot be treated as equivalent to the 0.05% cell in the B&K 891 accuracy table; compared with the ET4401, the UI and feature structure are close, and most of the upgrade buys frequency reach and a headline accuracy number. If your datasheet names a frequency between listed points, this instrument can only approximate it.

## East Tester ET4510: 10 Hz–100 kHz in 1 Hz Steps

The ET4510 product page at [Amazon](https://www.amazon.com/dp/B0FYPG7FJP?tag=techpassive-20) shows $400.00 (as of publication), with the listing specifying continuous 10 Hz–100 kHz frequency with 1 Hz resolution, 0.2% basic accuracy, 0.1–2 V test level in 1 mV steps, up to 1500 mV internal bias, full L/C/R/Z/X/D/Q/θ/ESR parameters, USB Device, RS232/RS485 and Handler interfaces, SCPI support, and min/max/average recording.

*East Tester ET4510 LCR 表 ET4510 official product image Main view · Image source: official product page / brand media*

*East Tester ET4510 LCR 表 ET4510 official product image Detail 1 · Image source: official product page / brand media*

*East Tester ET4510 LCR 表 ET4510 official product image Detail 2 · Image source: official product page / brand media*

*East Tester ET4510 LCR 表 ET4510 official product image Detail 3 · Image source: official product page / brand media*

*East Tester ET4510 LCR 表 ET4510 official product image Detail 4 · Image source: official product page / brand media*

*East Tester ET4510 LCR 表 ET4510 official product image Detail 5 · Image source: official product page / brand media*

**Real drawbacks**: its 0.2% basic accuracy is looser than the ET4410's 0.1%; what you buy instead is continuous frequency and finer level steps; the listing again lacks a frequency-by-impedance accuracy matrix; and 1500 mV of internal bias is not enough for high-bias work. It solves the "my datasheet specifies an odd frequency" problem, not the "give me a more accurate reading" problem.

## Tonghui TH2830: Programmable Level and ±5 V / 50 mA Bias

The TH2830 product page at [Amazon](https://www.amazon.com/dp/B07H6F3F9Z?tag=techpassive-20) shows $898.00 (as of publication), with the listing specifying 50 Hz–100 kHz across 34 frequency points, 10 mVrms–2.0 Vrms programmable signal level, a built-in 0–±5 V / 50 mA bias source, a 4.3-inch TFT, and RS232/RS485/USB/HANDLER/GPIB interfaces for ESR, capacitance, inductance and resistance testing.

*Tonghui TH2830 LCR 表 TH2830 official product image Main view · Image source: official product page / brand media*

*Tonghui TH2830 LCR 表 TH2830 official product image Detail 1 · Image source: official product page / brand media*

*Tonghui TH2830 LCR 表 TH2830 official product image Detail 2 · Image source: official product page / brand media*

*Tonghui TH2830 LCR 表 TH2830 official product image Detail 3 · Image source: official product page / brand media*

*Tonghui TH2830 LCR 表 TH2830 official product image Detail 4 · Image source: official product page / brand media*

**Real drawbacks**: the price is about 4.8x the DE-5000 while the frequency set is still 34 discrete points rather than a continuous sweep; the listing does not provide a data-sheet-grade frequency-by-impedance accuracy table, so verifying accuracy conditions requires requesting the full specification from the manufacturer; and 50 mA of bias, though higher than the other four, is still insufficient for high-current power inductors. Its value is programmable level, bias capability and production interfaces such as GPIB, not better everyday resistor accuracy.

## All Five in One Table

| Model | Frequency (listed / manual) | Level and bias | Accuracy wording | Buybox, as of publication |
|---|---|---|---|---|
| DE-5000 | 5 fixed points, 100 Hz–100 kHz | 0.5 Vrms typical, no bias | Manual table by frequency x range, ±(% + digits), open/short calibration required | $186.99 |
| ET4401 | 10 fixed points, 100 Hz–10 kHz | 0.1–2 V in six steps, 0–1500 mV bias | 0.2% basic accuracy, no expanded matrix | $228.00 |
| ET4410 | 16 fixed points, 100 Hz–100 kHz | 0.1–2 V in six steps, electrolytic cap mode | 0.1% basic accuracy, no expanded matrix | $339.99 |
| ET4510 | 10 Hz–100 kHz, 1 Hz steps | 0.1–2 V in 1 mV steps, up to 1500 mV bias | 0.2% basic accuracy, no expanded matrix | $400.00 |
| TH2830 | 34 points, 50 Hz–100 kHz | 10 mVrms–2.0 Vrms, 0–±5 V / 50 mA | No full frequency x impedance accuracy table listed | $898.00 |

The table deliberately does not rank "most accurate": the five headline accuracy figures do not share a test frequency, impedance point or calibration prerequisite. What is comparable is whether the instrument can sit at the frequency and level your component datasheet requires, and whether it publishes an accuracy row for that exact condition. For adjacent ways of reading specifications, see the [2026-10-12 multimeter CAT ratings article](https://yaohehe.github.io/2026-10-12-multimeter-cat-ratings-how-to-read-them-before-you-en.html) and the [2026-10-16 oscilloscope 100 MHz article](https://yaohehe.github.io/2026-10-16-oscilloscope-buying-guide-2026-where-100-mhz-stops-en.html): those cover safety categories and bandwidth denominators, while this one covers impedance measurement conditions. The [2027-01-01 electronic load article](https://yaohehe.github.io/2027-01-01-200w-electronic-load-vs-150v-30a-four-denominators-en.html) makes a similar point — rated power is a hyperbola, just as accuracy here is a two-dimensional table.

## Three Steps Before You Buy

First, open the datasheet of the part you actually measure and copy four values: test frequency, test voltage or current, DC bias, and equivalent-circuit mode (series or parallel). If any value is missing, ask the supplier rather than assuming 1 kHz for every capacitor. Second, find the same frequency, impedance magnitude, level and speed in the candidate meter's official accuracy table and note any calibration prerequisite; if the brochure only says "basic accuracy", mark that as unconfirmed instead of treating it as a full-band guarantee. Third, check the fixture: prefer four-terminal Kelvin for low impedance and ESR, perform open/short calibration, immediately remeasure a known reference part, and record the frequency and level with every reading from then on.

**Q: Why does the same aluminum electrolytic capacitor give different ESR at 100 Hz and 100 kHz?**

A: ESR is an equivalent series resistance that includes frequency-dependent electrode and electrolyte losses, so it must be recorded together with the test frequency. HIOKI's guide uses 120 Hz for the Cs-D example and 100 kHz for the ESR example, while JIS C5101-4 lists 100 Hz or 120 Hz for C, D and Rs. Measure at the condition your component datasheet names instead of mixing numbers from two frequencies.

**Q: Can I compare two meters directly by their 0.05% or 0.1% basic accuracy?**

A: Generally no. On the B&K 891, 0.05% ± 1 digit holds only at 1 kΩ–10 kΩ, DC to 1 kHz, 1 Vrms and slow speed; at 100 kHz–200 kHz the same cell becomes 1% ± 1 digit, and switching to 0.5 Vrms multiplies the Ae error term by 1.1. Align frequency, impedance, level, speed and calibration state before comparing readings.

**Q: Do I need a benchtop unit with DC bias if I only measure resistors and ordinary capacitors?**

A: Usually not. For unbiased small-signal resistors and non-polar capacitors, a handheld instrument like the DE-5000 with five fixed frequencies and true four-wire Kelvin covers the main use cases. DC bias mainly matters for MLCCs, core-based power inductors and programmable production tests.

**Q: Does four-wire Kelvin help at high impedance too?**

A: The benefit is concentrated at low impedance. B&K's data sheet describes four-terminal Kelvin as reducing lead impedance and contact resistance, especially for low-impedance measurement. Above 100 kΩ, fixture shielding, guard connection and open calibration matter more; the DE-5000 manual also advises guarding the DUT and test leads when necessary.

## Wrap-Up

Buying an LCR meter is not about choosing the largest frequency number or the smallest accuracy percentage. It is about confirming that the specific part you measure, at the frequency, level, bias and equivalent mode its datasheet specifies, lands inside an accuracy row the manufacturer actually publishes. The DE-5000 suits portable and routine checks, the ET4401 and ET4410 cover common benchtop ranges with fixed points, the ET4510 adds continuous frequency and fine level steps, and the TH2830 targets programmable level and bias. Check the current price and shipping state on each product page before ordering, and always record the test conditions alongside the reading.
