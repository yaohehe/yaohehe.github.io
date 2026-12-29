---
title: "Portable Power Station Specs: Wh, Watts, Minutes, Years"
lang: en
slug: 2026-12-30-portable-power-station-specs-wh-watts-minutes-year-en
published: 2026-12-30
html_url: https://yaohehe.github.io/2026-12-30-portable-power-station-specs-wh-watts-minutes-year-en.html
kind: affiliate
tags: [portable power station, LiFePO4, Amazon buying guide]
has_affiliate_links: true
---

*Portable power station check · diagram drawn from this article*

This article contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links. If you buy through them I may earn a commission, and it does not change how I quote specifications. Prices below were read on December 30, 2026 from brand US store pages and [Amazon](https://www.amazon.com/?tag=techpassive-20) buybox, marked "as of this writing". Check the live page before ordering.

I actually opened five [Amazon](https://www.amazon.com/?tag=techpassive-20) product pages, the US specification blocks from Anker, EcoFlow, BLUETTI and EGO, and cross-checked regional official pages for input and output tables. One evidence boundary first: when this machine reached amazon.com its delivery address was outside the United States. Four of the five listings are battery-containing units and showed no featured offer for that address; only the EGO bare tool, which ships without a battery, showed a $699.00 buybox price. Prices below therefore come mostly from the brand US stores and are marked "as of this writing". I do not have these five units on a bench, so I do not claim runtime or noise tests. Every capacity, watt and minute figure is either an official claim or arithmetic derived from official numbers, and every derivation states its assumption.

## Four denominators: capacity, watts, charge minutes and cycle years

On a spec sheet the four headline numbers look directly comparable. Each one actually hangs on its own denominator.

The capacity row is the cell's nameplate energy. Anker SOLIX C2000 Gen 2 lists three numbers side by side: 51.2V / 40000mAh / 2,048Wh, and they multiply out (51.2 x 40 = 2,048). Anker SOLIX C300 is 288Wh, also listed as 24Ah@12V. BLUETTI Elite 200 V2 is titled 2080Wh on [Amazon](https://www.amazon.com/?tag=techpassive-20), while the US tech specs say 2,073.6Wh (54Ah); that is one machine with two spellings. EcoFlow DELTA 3 says 1024Wh. None of the five gives usable AC watt-hours or inverter efficiency on its spec sheet, so the 1024Wh you buy is counted at the cell, not at the outlet.

To estimate outlet-side energy you have to supply your own assumptions. Using a 90% depth of discharge and 85% inverter efficiency as generic illustrative assumptions, not vendor figures, 288Wh becomes about 220Wh, 1024Wh about 783Wh, 2,048Wh about 1,567Wh and 2,073.6Wh about 1,586Wh. That also explains why two 2kWh-class units that differ by 25.6Wh are practically indistinguishable in use. To cross-check real consumption at your wall, the method in our [smart plug energy readings guide](https://yaohehe.github.io/2026-12-25-what-smart-plug-energy-readings-actually-measure-en.html) is a practical companion.

The vendors' own runtime examples deserve a closer look. BLUETTI's [Amazon](https://www.amazon.com/?tag=techpassive-20) bullet says the Elite 200 V2 runs a 120V 60W diesel heater (10 hours a day) for 3.3 days. Work it back: 60W x 10h x 3.3 days = 1,980Wh, or 95.5% of the 2,073.6Wh nameplate. That example assumes only 4.5% total loss, effectively treating inverter and standby losses as zero. The same page also lists 10W standby, which is 240Wh a day, or 11.6% of nameplate. Anker C2000 Gen 2 lists 9W standby: 216Wh a day, 10.5% of 2,048Wh. A claim like "3.3 days" or "32 hours" without load wattage, duty cycle and loss assumptions is a reference point, not a promise.

The watts row has at least three layers: rated continuous output, peak or surge, and a vendor-named boost mode. Rated watts is what the inverter can sustain; peak is a short start-up margin; boost modes usually apply only to resistive loads, and even one brand's own site disagrees on the number. EcoFlow DELTA 3 is rated 1800W with a 3600W surge, yet X-Boost appears as 2200W in a US store footnote, 2400W in the spec table, and "over 2600W" in marketing copy and the [Amazon](https://www.amazon.com/?tag=techpassive-20) bullet: three figures for one model. BLUETTI Elite 200 V2 is rated 2600W and offers 3900W in Power Lifting mode; its European official page says that mode supports "pure resistive loads" only. Anker C2000 Gen 2 is rated 2400W with a 4000W peak; C300 is 300W with a 600W SurgePad peak. EGO PST1400 is 1400W continuous and 2100W peak.

The charge-minutes row is conditioned on the input. DELTA 3's 56 minutes corresponds to 1500W AC input (spec table: AC Charging 1500W (56 min)); 1024Wh / 1500W = 41 minutes is the ideal, so 56 minutes implies an average of about 1,097W including the taper. C2000 Gen 2's "100% in 58 min" is AC plus solar at 2600W combined; AC alone at 1800W is listed separately as 88 minutes. Elite 200 V2's one hour corresponds to 1800W AC, while Silent mode at 800W takes 3 hours. C300's 50 minutes is to 80%, not to full.

The cycle-years row is a cycle count divided by frequency. EcoFlow states 4000 cycles to 80% and a 10-year lifespan for daily use, which is 400 cycles a year, about 1.1 a day. BLUETTI states 6000+ cycles and a 17-year lifespan, with a footnote saying it is calculated at one charge cycle per day and for reference only; 6000 / 365 = 16.4 years. Anker C300 says 3,000 cycles and 10 years, which is 300 cycles a year. All of these carry a 5-year warranty. Read together, the "lifespan in years" is arithmetic on cycles; the warranty is the only number the maker commits to.

## TL;DR: pick by the one number you care about

- Want a 288Wh pack that fits a backpack with many ports: Anker SOLIX C300 (US store collection page, $429.99 and up as of this writing), 300W rated / 600W SurgePad, three AC outlets sharing 300W total, service page stating Total Output 360W, 80% in 50 minutes on wall power. Suits phones, laptops, cameras and drones.
- Want the 1kWh class with expansion: EcoFlow DELTA 3 (US store $599.00, was $699.00), 1024Wh / 1800W, 56 minutes to full on 1500W AC input, X-Boost printed as 2200W, 2400W and over 2600W on official pages, resistive loads only.
- Want 2kWh-class capacity and high continuous output: BLUETTI Elite 200 V2 (US product page $949.00, collection page $899.00), 2,073.6Wh / 2600W, Power Lifting 3900W for resistive loads only, 6000+ cycles folded into 17 years at one cycle a day, warranty 5 years.
- Want a lighter 2kWh unit: Anker SOLIX C2000 Gen 2 (US store $1,199.99), 2,048Wh / 2400W / 4000W peak, 41.7 lb, but the 1800W AC input is a maximum while continuous input is 12A (about 1,440W); the official 88-minute full charge matches the continuous rating.
- Already own EGO 56V batteries: EGO POWER+ PST1400 ([Amazon](https://www.amazon.com/?tag=techpassive-20) buybox $699.00, bare tool, no battery), 1400W continuous / 2100W peak, capacity depends on how many 56V packs you insert (up to four per official page); a 6.0Ah pack is nominally 56V x 6.0Ah = 336Wh.

Each unit gets its own section below with real flaws. Each ASIN appears once, in its own product section, with its gallery directly after that paragraph.

## Anker SOLIX C300: 288Wh and three AC outlets sharing 300W

The [Anker SOLIX C300 listing](https://www.amazon.com/dp/B0D62GMQ3F?tag=techpassive-20) is titled 288Wh, 300W (600W Surge). Anker's US page lists 288Wh, 300W, 600W SurgePad, 140W two-way USB-C, 8 ports, a built-in light bar, UPS under 10ms, 25dB at 3.3 ft, and a 5-year warranty. The service spec adds AC output 300W max, AC input 330W max, Total Output 360W, dimensions 6.5 x 6.3 x 9.5 in and net weight 9.1 lb (4.13kg).

*Anker SOLIX C300 Portable Power Station Official Product Image Main · Image source: official product page / brand media*

*Anker SOLIX C300 Portable Power Station Official Product Image Detail 1 · Image source: official product page / brand media*

*Anker SOLIX C300 Portable Power Station Official Product Image Detail 2 · Image source: official product page / brand media*

*Anker SOLIX C300 Portable Power Station Official Product Image Detail 3 · Image source: official product page / brand media*

*Anker SOLIX C300 Portable Power Station Official Product Image Detail 4 · Image source: official product page / brand media*

*Anker SOLIX C300 Portable Power Station Official Product Image Detail 5 · Image source: official product page / brand media*

*Anker SOLIX C300 Portable Power Station Official Product Image Detail 6 · Image source: official product page / brand media*

*Anker SOLIX C300 Portable Power Station Official Product Image Detail 7 · Image source: official product page / brand media*

**Real strengths**: 288Wh at 9.1 lb is genuinely backpack-sized. Two of the eight ports are 140W two-way USB-C, so a laptop does not need another charger brick. The claimed 80% in 50 minutes is close to the 330W-input ideal (288 x 0.8 / 330 = 0.70h, about 42 minutes), so that number is self-consistent. The service page stating Total Output 360W is more information than a bare "300W".

**Real flaws**: the three AC outlets do not each deliver 300W; the official FAQ says "The AC outlets can deliver a maximum of 300W rated power" and "All AC outlets support SurgePad", so 300W is the combined ceiling. The 360W Total Output is below the port arithmetic of 300W AC plus two 140W USB-C plus 12W USB-A, so simultaneous use hits a shared ceiling. 288Wh / 300W = 57.6 minutes is a lossless ceiling; at 90% DoD and 85% inverter efficiency it is about 49 minutes. Only "80% in 50 min" is published; no 100% time is given, and the 330W AC input is a maximum that tapers. The official FAQ says car and solar cables are bought separately, the strap is sold separately, and solar input is 11-28V at 100W max, explicitly incompatible with PS30, PS200 and PS400. "10 years" comes from 3,000 cycles at 300 a year, and the warranty is still 5 years.

**Who it suits**: phones, laptops, cameras, drones and camp lights, where a 300W shared AC rating is enough.

## EcoFlow DELTA 3: one 1024Wh unit with three official X-Boost figures

The [EcoFlow DELTA 3 listing](https://www.amazon.com/dp/B0DCBYMC9D?tag=techpassive-20) is titled 1024Wh, 1800W. EcoFlow's US store collection page lists it at $599.00 as of this writing (regular $699.00). Official specs give 1024Wh, 1800W AC output with 3600W surge, 4000 cycles to 80% capacity, 5-year warranty, UPS under 10ms, noise below 30dB at 600W and below 40dB at 1200W. Regional official specs add under 12.5kg, 398 x 200 x 284 mm, an IP65 battery pack, and expansion to 5kWh with DELTA 3, DELTA 2, DELTA 2 Max or DELTA Pro 3 extra batteries.

*EcoFlow DELTA 3 Portable Power Station Official Product Image Main · Image source: official product page / brand media*

*EcoFlow DELTA 3 Portable Power Station Official Product Image Detail 1 · Image source: official product page / brand media*

*EcoFlow DELTA 3 Portable Power Station Official Product Image Detail 2 · Image source: official product page / brand media*

*EcoFlow DELTA 3 Portable Power Station Official Product Image Detail 3 · Image source: official product page / brand media*

*EcoFlow DELTA 3 Portable Power Station Official Product Image Detail 4 · Image source: official product page / brand media*

*EcoFlow DELTA 3 Portable Power Station Official Product Image Detail 5 · Image source: official product page / brand media*

*EcoFlow DELTA 3 Portable Power Station Official Product Image Detail 6 · Image source: official product page / brand media*

*EcoFlow DELTA 3 Portable Power Station Official Product Image Detail 7 · Image source: official product page / brand media*

**Real strengths**: 1800W rated and 3600W surge are solid for the 1kWh class. The spec table separates each input: 1500W AC in 56 minutes, 500W solar in 130 minutes, 800W car charging in 1.3 hours, which is easy to match to your situation. 4000 cycles, noise given at two load levels and an IP65 pack all state their conditions. The $599.00 US price is a low entry to 1kWh.

**Real flaws**: X-Boost appears as three numbers on the brand's own pages: the US footnote says "2200W (surge 3600W) with X-Boost", the spec table says "Max Device(s) Power (with X-Boost) 2400W", and the copy and [Amazon](https://www.amazon.com/?tag=techpassive-20) bullet say "over 2600W". Do not read any of them as a 2,600W continuous rating; the brand limits X-Boost to resistive appliances. The 56-minute full charge assumes 1500W AC input; 1024Wh / 1500W = 41 minutes ideal, and the page also says 500W solar plus 1500W AC gives the same 56 minutes, which makes solar sound mandatory when it is not. "10 years" is 4000 cycles / 10 years = 400 a year, about 1.1 a day, with a 5-year warranty. Reaching 5kWh needs an extra battery; 1024Wh is the unit alone. Noise figures are condition-bound at 600W and 1200W with no full-load number. Several conditions, including IP65 and the 10-year wording, sit in footnotes at the bottom of the page.

**Who it suits**: buyers who want 1kWh, value multiple input paths (AC, solar, car, smart generator) and may add batteries later.

## BLUETTI Elite 200 V2: 2073.6Wh and the 6000 cycles behind 17 years

The [BLUETTI Elite 200 V2 listing](https://www.amazon.com/dp/B0DCJV9LTB?tag=techpassive-20) is titled 2080Wh, 2600W. BLUETTI's US tech specs list 2,073.6Wh (54Ah), LiFePO4, 6000+ cycles to 80%, 2600W AC output (120V, 21.6A total), Power Lifting 3900W, two 100W USB-C ports, two 15W USB-A ports, one car socket and a 5-year warranty. The US product page showed US$949.00 as of this writing while the collection page showed US$899.00. The European official page adds 24.2kg (53.4 lb), 350 x 250 x 323.6 mm, 2300W max AC input, 1000W solar (12-60V, 20A) and no expansion support.

*BLUETTI Elite 200 V2 Portable Power Station Official Product Image Main · Image source: official product page / brand media*

*BLUETTI Elite 200 V2 Portable Power Station Official Product Image Detail 1 · Image source: official product page / brand media*

*BLUETTI Elite 200 V2 Portable Power Station Official Product Image Detail 2 · Image source: official product page / brand media*

*BLUETTI Elite 200 V2 Portable Power Station Official Product Image Detail 3 · Image source: official product page / brand media*

*BLUETTI Elite 200 V2 Portable Power Station Official Product Image Detail 4 · Image source: official product page / brand media*

*BLUETTI Elite 200 V2 Portable Power Station Official Product Image Detail 5 · Image source: official product page / brand media*

*BLUETTI Elite 200 V2 Portable Power Station Official Product Image Detail 6 · Image source: official product page / brand media*

*BLUETTI Elite 200 V2 Portable Power Station Official Product Image Detail 7 · Image source: official product page / brand media*

*BLUETTI Elite 200 V2 Portable Power Station Official Product Image Detail 8 · Image source: official product page / brand media*

*BLUETTI Elite 200 V2 Portable Power Station Official Product Image Detail 9 · Image source: official product page / brand media*

**Real strengths**: 2,073.6Wh and 2600W continuous sit high in the 2kWh class. Power Lifting adds 3900W headroom for resistive appliances such as kettles, heaters and electric blankets, with an explicit resistive-only note. The 6000+ cycle rating to 80% is above the 4000 cycles quoted by EcoFlow and Anker. Standby is listed at 10W. Three charging modes (Turbo, Standard, Silent) are fully described, including Silent at 800W taking 3 hours to full, with 16-30dB noise (16dB at low load).

**Real flaws**: capacity is written two ways by the same brand (2080Wh in the title, 2,073.6Wh in specs), and the spec gives 54Ah without a nominal voltage, so buyers cannot verify the Wh themselves. Charging specs conflict across official pages: the [Amazon](https://www.amazon.com/?tag=techpassive-20) bullets say Turbo 0-80% in 1 hour at 1800W AC, Standard 1.6 hours to full at 1440W and Silent 3 hours at 800W; the European official page says 2300W max AC input, not 1800W; other pages list "dual AC and DC, 50 minutes to 80%" and "1.1 hours". The "3.3 days" runtime example works out to 1,980Wh, 95.5% of nameplate, with no inverter or standby losses, while the same page lists 10W standby (240Wh a day, 11.6%). The 17-year claim has an official footnote: calculated at one charge cycle per day, for reference only; 6000 / 365 = 16.4 years, and warranty is 5 years. 16dB is a low-load figure and an official footnote caps full-load noise at below 50dB. The EU FAQ says it is not expandable, and 24.2kg is a two-hand lift. The US store shows two prices, US$949.00 and US$899.00.

**Who it suits**: buyers at the 2kWh tier who mostly run resistive appliances, fridges and laptops, and who will check both official prices.

## Anker SOLIX C2000 Gen 2: 1800W max input is not the same as 12A continuous input

The [Anker SOLIX C2000 Gen 2 listing](https://www.amazon.com/dp/B0FVFGL38H?tag=techpassive-20) is titled 2,048Wh, 2,400W. Anker's US store showed $1,199.99 as of this writing. Specs list 2,048Wh (51.2V / 40000mAh), 4000 cycles, 2400W rated, 4000W peak, 9W idle, 30dB noise below 1,000W, 10ms UPS, 18.9kg (41.7 lb), 18.1 x 9.8 x 10.1 in, and up to 4,096Wh with a BP2000 Gen 2 expansion battery. AC outputs are NEMA 5-20R and TT-30R, each rated 2400W.

*Anker SOLIX C2000 Gen 2 Portable Power Station Official Product Image Main · Image source: official product page / brand media*

*Anker SOLIX C2000 Gen 2 Portable Power Station Official Product Image Detail 1 · Image source: official product page / brand media*

*Anker SOLIX C2000 Gen 2 Portable Power Station Official Product Image Detail 2 · Image source: official product page / brand media*

*Anker SOLIX C2000 Gen 2 Portable Power Station Official Product Image Detail 3 · Image source: official product page / brand media*

*Anker SOLIX C2000 Gen 2 Portable Power Station Official Product Image Detail 4 · Image source: official product page / brand media*

*Anker SOLIX C2000 Gen 2 Portable Power Station Official Product Image Detail 5 · Image source: official product page / brand media*

*Anker SOLIX C2000 Gen 2 Portable Power Station Official Product Image Detail 6 · Image source: official product page / brand media*

*Anker SOLIX C2000 Gen 2 Portable Power Station Official Product Image Detail 7 · Image source: official product page / brand media*

*Anker SOLIX C2000 Gen 2 Portable Power Station Official Product Image Detail 8 · Image source: official product page / brand media*

**Real strengths**: 41.7 lb is light for 2kWh, and the specs print 51.2V, 40000mAh and 2,048Wh so you can check the arithmetic. Two 20A outputs (5-20R and TT-30R) suit RVs and air conditioners. The official charging section lists six inputs: AC plus solar at 2600W gives 100% in 58 minutes and 80% in 45 minutes; AC alone at 1800W gives 88 minutes; solar 800W in 3 hours; car 100W in 23 hours; generator 800W in 3 hours. 2,048Wh / 1,440W = 85.3 minutes, which matches the official 88 minutes, showing that figure is built on the 12A continuous input.

**Real flaws**: the same spec row lists "1800W Max" next to "12A (Continuous)", and 120V x 12A = 1,440W is the continuous figure; the headline 100% in 58 minutes is AC plus solar at 2600W combined, and a wall outlet alone is an 88-minute job. A 2400W rating with a 4000W peak is only 1.67x, so motor inrush can still trip it. NEMA 5-20R is a 20A outlet, so confirm your circuit is not a 15A one. 9W idle x 24h = 216Wh, 10.5% of 2,048Wh. "10-year lifespan" is 4000 cycles at 400 a year, with a 5-year warranty. The BP2000 Gen 2 expansion battery weighs 15.3kg and is sold separately. "25% lighter, 29% smaller" names no comparison baseline.

**Who it suits**: 2kWh buyers who need RV or window-AC support and accept a 41.7 lb carry.

## EGO POWER+ PST1400: capacity lives in the batteries sold separately

The [EGO POWER+ PST1400 listing](https://www.amazon.com/dp/B0GLS49B9N?tag=techpassive-20) showed an [Amazon](https://www.amazon.com/?tag=techpassive-20) buybox of $699.00 as of this writing, and the title states "Batteries Not Included". EGO's US product page lists 1400W continuous pure sine wave, 2100W peak, up to 900W wall charging, 200W solar, 100W USB-C PD in/out, support for up to four EGO 56V ARC Lithium batteries (sold separately), three 120V AC outlets, an LCD, the EGO Connect app, a 5-year tool warranty and a 3-year battery warranty. The configuration list marks PST1400 as Tool Only with no battery or charger; the PST1405-2 bundle is the one with two 6.0Ah batteries.

*EGO POWER+ PST1400 Portable Power Station Official Product Image Main · Image source: official product page / brand media*

*EGO POWER+ PST1400 Portable Power Station Official Product Image Detail 1 · Image source: official product page / brand media*

*EGO POWER+ PST1400 Portable Power Station Official Product Image Detail 2 · Image source: official product page / brand media*

*EGO POWER+ PST1400 Portable Power Station Official Product Image Detail 3 · Image source: official product page / brand media*

*EGO POWER+ PST1400 Portable Power Station Official Product Image Detail 4 · Image source: official product page / brand media*

**Real strengths**: for someone already carrying EGO 56V packs, the station turns batteries into swappable fuel tanks, up to four at once. It delivers 1400W continuous pure sine and 2100W peak, supports pass-through charging with 900W wall, 200W solar or 100W USB-C PD inputs, and the 5-year tool warranty is stated separately from the battery.

**Real flaws**: the station holds no cells of its own, and its capacity field is blank; the $699.00 buys a 17.6 lb bare tool, and capacity depends on what packs you own. On nominal arithmetic 56V x 6.0Ah = 336Wh per pack, 672Wh for two and 1,344Wh for four; this is the only model here where the buyer must multiply the capacity. 672Wh / 1400W = 28.8 minutes is a lossless figure that still has to absorb inverter losses. 6.0Ah and 7.5Ah packs cost extra, and the [Amazon](https://www.amazon.com/?tag=techpassive-20) family has "Tool Only", "w/(2) 7.5Ah" and "w/(4) 5.0Ah" variants, so check the selected variant. Solar is 200W, and the official page says the panel is not included. The copy says indoor or outdoor use, then limits it to no rain or damp locations. No cycle count for the packs and no usable Wh for the station are published, so it cannot be compared on lifespan on the same basis as the other four.

**Who it suits**: people already on the EGO 56V garden and power-tool battery platform who want a station that takes their own packs.

## Five units in one table

| Model | Nameplate capacity | Rated / peak / boost | Official charging (full or 80%) | Cycles / warranty | Price as of this writing |
|---|---|---|---|---|---|
| Anker SOLIX C300 | 288Wh | 300W / 600W SurgePad; 360W total output | 80% in 50 min (330W max AC) | 3,000 / 5 years | US store collection $429.99 up |
| EcoFlow DELTA 3 | 1024Wh | 1800W / 3600W; X-Boost 2200 or 2400 or 2600W | 100% in 56 min (1500W AC) | 4,000 to 80% / 5 years | US store $599.00 (was $699.00) |
| BLUETTI Elite 200 V2 | 2,073.6Wh (title 2080Wh) | 2600W; Power Lifting 3900W resistive | 0-80% in 1h (1800W AC); Silent full in 3h | 6,000+ / 5 years | US product page $949.00, collection $899.00 |
| Anker SOLIX C2000 Gen 2 | 2,048Wh | 2400W / 4000W | 100% in 88 min (AC 1800W); 58 min (AC+solar 2600W) | 4,000 to 80% / 5 years | US store $1,199.99 |
| EGO POWER+ PST1400 | None built in; 56V packs (6.0Ah = 336Wh nominal) | 1400W / 2100W | 900W wall to packs; 200W solar | Not stated / tool 5 years, battery 3 years | [Amazon](https://www.amazon.com/?tag=techpassive-20) buybox $699.00 (bare tool) |

The easy cell to miss is EGO's: it has no capacity until you insert packs. For the other four the cycles/warranty column is uniformly 5 years. Capacity spans 288Wh to 2,073.6Wh, about 7.2x, while price spans $429.99 to $1,199.99, about 2.8x, so price does not scale with capacity.

## How to check before buying: load, energy, then charging

Step one, load. List each device's nameplate wattage, give motor loads (fridges, air conditioners, pumps) a 2-3x start-up margin, and check against rated watts. If the maker markets "Power Lifting" or "X-Boost", count it only for resistive loads such as kettles, heaters and electric blankets, never for motors. Compare the boost ratio: C300's 600W / 300W is 2x, C2000 Gen 2's 4000W / 2400W is 1.67x, Elite 200 V2's 3900W / 2600W is 1.5x and EGO's 2100W / 1400W is 1.5x.

Step two, energy. Estimate outlet-side usable energy as nameplate Wh x depth of discharge x inverter efficiency. Where a maker only gives "runs this appliance for N hours", multiply back and check the share of nameplate; examples above 90% are assuming a lossless pack. For a 1000W kettle under the same 90% x 85% illustrative assumptions, 288Wh gives about 13 minutes, 1024Wh about 47 minutes, 2,048Wh about 94 minutes, 2,073.6Wh about 95 minutes and two 6.0Ah EGO packs at 672Wh about 31 minutes. Then size the Wh from your own load and target runtime.

Step three, charging. Confirm the inputs you will actually use and their published limits: C300 solar max 100W at 11-28V; C2000 Gen 2 AC input 1800W max but 12A continuous, solar 800W; DELTA 3 AC 1500W, solar 500W; Elite 200 V2 AC input printed as 1800W and 2300W on different official pages. For outage backup our [UPS VA vs Wh capacity math](https://yaohehe.github.io/2026-10-19-ups-capacity-math-battery-watt-hours-not-va-en.html) is useful; for sharing watts across desk sockets see [20W and 1875W desk charging strips](https://yaohehe.github.io/2026-12-20-desk-power-strips-what-20w-1875w-20-in-1-mean-en.html); for surge absorption ratings see [five surge protectors' joule numbers](https://yaohehe.github.io/2026-12-10-joule-ratings-that-disagree-five-surge-protectors-en.html).

## FAQ

**Q: Is a bigger Wh always better?**

**A**: No. Nameplate capacity is cell energy; usable output also depends on depth of discharge, inverter efficiency and idle draw. 2,048Wh versus 2,073.6Wh is 25.6Wh, less than two minutes at a 1000W load. 2,073.6Wh is about 7.2x the 288Wh model, but 24.2kg is about 5.9x its 4.13kg. Size the Wh first with step two, then compare weight and ports within that class.

**Q: Can X-Boost or Power Lifting run an air conditioner or a motor?**

**A**: Official wording limits them to resistive loads. EcoFlow's [Amazon](https://www.amazon.com/?tag=techpassive-20) bullet for DELTA 3 says "resistive appliances"; BLUETTI's European official page says Power Lifting supports "pure resistive loads up to 3,900W". Air-conditioner compressors, pumps and power tools are inductive and can draw several times rated current at start-up, so judge by rated watts and peak watts.

**Q: Are the "10-year" and "17-year" claims warranties?**

**A**: No, they are cycle counts converted at a usage rate. EcoFlow's 4000 cycles at about 1.1 cycles a day is roughly 10 years; BLUETTI's 6000+ cycles at one cycle a day is about 16.4 years and its own footnote says for reference only. All five carry a 5-year tool or unit warranty, with EGO's battery at 3 years; the warranty is what the maker commits to.

**Q: Why do some prices come from brand stores and one from [Amazon](https://www.amazon.com/?tag=techpassive-20)?**

**A**: When this machine reached [Amazon](https://www.amazon.com/?tag=techpassive-20) its delivery address was outside the US; the four battery-containing units were not shippable to that address and showed no featured offer, so there was no trustworthy buybox. Only the EGO PST1400, a bare tool without a battery, showed $699.00. Prices therefore come from brand US stores where needed, marked as of this writing; a brand can also list two official prices at once, as with Elite 200 V2 at $949.00 and $899.00.

**Q: What should I check first after delivery?**

**A**: Check the box contents and the variant. C300's strap, car cable and solar cable are separate purchases; reaching 4kWh on C2000 Gen 2 needs the BP2000 Gen 2 expansion battery; EGO's bare tool ships without packs, so do not order the bundle by mistake or vice versa; DELTA 3's 5kWh needs an extra battery. Then confirm the nameplate voltage (US units are 120V) and outlet type, and do the first full charge per the manual.

## Conclusion

Each of the four portable power station numbers has its own denominator: cells for Wh, the inverter for watts, input conditions for charge minutes and charging frequency for cycle years. Before comparing 288Wh with 2,073.6Wh, ask whether you can carry it; before comparing 2600W with 3900W, ask whether the load is resistive or inductive; before comparing 56 minutes with 58 minutes, ask whether it is wall-only or AC plus solar; before comparing 10 years with 17 years, ask how many years the warranty says. Prices and stock are as of this writing; check your local page before ordering.
