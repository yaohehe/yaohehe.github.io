---
title: "Digital Caliper Specs: Resolution, E_MPE/S_MPE and IP67"
lang: en
slug: 2026-10-26-digital-caliper-specs-resolution-e_mpes_mpe-and-ip-en
published: 2026-10-26
html_url: https://yaohehe.github.io/2026-10-26-digital-caliper-specs-resolution-e_mpes_mpe-and-ip-en.html
kind: affiliate
tags: [Digital Caliper, Caliper Buying Guide, Measuring Tools]
has_affiliate_links: true
---

Search for a digital caliper and almost every listing leads with "0.01 mm" or "0.0005 inch". That number is resolution, the smallest step the display can jump. It is not the error limit of the tool. Buy a caliper on resolution alone and the usual outcome is this: you try to check a hole depth held to plus or minus 0.05 mm and your accept/reject calls stop agreeing with each other.

I actually pulled all 28 candidate ASIN product pages and parsed the title and spec bullets out of each one, then checked them against Mitutoyo's official bulletin PDFs, the official e-catalogue and the ISO 13385-1 error notation. Four things turned out to matter, and almost none of them appear in a listing title.

**TL;DR**: separate resolution, repeatability and accuracy first, then decide whether IP67 and an Absolute origin are worth paying for.

- Measuring outside dimensions with tolerances above 0.05 mm: a 0.01 mm digital caliper is enough. The [Mitutoyo 500-196-32 Absolute Digimatic](https://www.amazon.com/dp/B0GJ7BXS4W?tag=techpassive-20) has the most complete official spec set of the group, and its pages state plainly that it has no SPC output.
- Working around coolant, cutting oil or metal dust: look for an inductive sensor behind the IP67 rating. The [iGaging IP67 Coolant-Cal](https://www.amazon.com/dp/B01MZEN92P?tag=techpassive-20) goes down that path, but its listing never states an accuracy figure.
- Wanting "no re-zero after power on": the Absolute origin is the feature to check. The [iGAGING Absolute Origin series](https://www.amazon.com/dp/B00INL0BTS?tag=techpassive-20) states that the zero reference survives power off, but it is only IP54, which means splashes and not immersion.
- Never wanting to think about batteries, and fine with a 0.001 inch readout: the [Mitutoyo 505-742J dial caliper](https://www.amazon.com/dp/B0142HWYIW?tag=techpassive-20) has a graduation and a permissible error that are both 0.001 inch, one to one, instead of showing you an extra digit.
- Needing to measure 300 mm parts: the [Dasqua 12 inch IP67 caliper](https://www.amazon.com/dp/B0FM85XJ34?tag=techpassive-20) prints plus or minus 0.03 mm right in the title. That honesty is worth credit, and it also confirms that long ranges cost accuracy.
- Wanting a cheap way to see what capacitive versus inductive actually changes: the [listing for this IP67 inductive caliper](https://www.amazon.com/dp/B0B3D8G3DT?tag=techpassive-20) names both sensor types side by side in its own bullet points.

## Resolution, repeatability and accuracy are three different numbers

These words get used interchangeably, but official spec sheets list them in separate rows.

Resolution is the display step. In Mitutoyo's Bulletin 2129 for the AOS series, the "Common Specifications" block reads Resolution: 0.01 mm and Repeatability: 0.01 mm, with power supply and battery life on the following lines. Repeatability, meaning the spread when you measure the same dimension repeatedly, is a separate entry.

Accuracy shows up as the permissible error. Take Mitutoyo Bulletin 2212 for the IP67 coolant-proof calipers: the 500-702-20 (0 to 150 mm) is listed at plus or minus 0.02 mm and the 500-704-20 (0 to 300 mm) at plus or minus 0.03 mm. A 0.01 mm display step paired with a plus or minus 0.02 mm permissible error means two display counts.

Some third-party listings print all three. One iGaging 0 to 6 inch model states in its bullets: Range 0-6", Accuracy 0.001", Repeatability 0.0005", Resolution 0.0005"/0.01mm/1/128". On the same tool, accuracy is 0.001 inch and resolution is 0.0005 inch, a factor of two.

There is a detail here that is easy to miss: **the official maximum permissible error already includes repeatability and quantizing error**. Mitutoyo's e-catalogue, explaining the ISO 13385-1:2019 notation change, states verbatim that "Maximum permissible error includes the repeatability and quantizing error". So the pairing of 0.01 mm resolution with plus or minus 0.02 mm is not a coincidence; the quantization error is inside the permissible error.

## One plus or minus 0.02 mm actually hides two permissible errors

ISO 13385-1:2019, mirrored by JIS B 7507:2022, splits caliper error into two notations. Mitutoyo's official e-catalogue devotes a page to the change:

- E_MPE: the partial surface contact error, covering outside measurement, evaluated by measuring gauge blocks at several test points across the range.
- S_MPE: the scale shift error, covering everything that is not outside measurement, meaning inside, depth, step and inside diameter.

The official 200 mm example makes the point. The conventional notation reads plus or minus 0.02 mm. Broken down, outside measurement is plus or minus 0.02 mm and inside measurement is plus or minus 0.02 mm, and then comes this line: "For depth and step measurement, add 0.02mm to the outside measurement value." That puts depth and step at plus or minus 0.04 mm. The table on the same page lists a 200 mm caliper as E_MPE plus or minus 0.02 and S_MPE plus or minus 0.04.

The same official page breaks S_MPE down further: inside measurement plus or minus 0.02, step measurement plus or minus 0.04, depth measurement plus or minus 0.04, and inside diameter measurement plus 0.01 minus 0.03.

## Depth rod and step faces carry twice the tolerance

Applied to real work, that official wording produces a counterintuitive result: the same caliper, the same person, the same day, does not give you the same confidence on an outside dimension and on a depth.

The depth rod has one more error source than the outside jaws. For an outside measurement, two jaws clamp the part face to face and the error comes mainly from flatness and parallelism of the measuring faces. For depth, the reference face has to sit on the end of the part while the rod reaches the bottom, and the squareness of the main beam to that reference face sits in the middle of the chain. Mitutoyo's footnote for E_MPE says it plainly: "E_MPE includes the measurement error arising from straightness, flatness and parallelism of the measuring surface".

So for a 200 mm caliper marked plus or minus 0.02 mm:

- Outside measurement: permissible error plus or minus 0.02 mm, two display counts.
- Depth or step measurement: permissible error plus or minus 0.04 mm, four display counts.

If you are checking a hole depth held to plus or minus 0.05 mm, the instrument can consume up to 80 percent of the tolerance band in the worst case. No measurement is required to get that number; divide the official permissible error by the tolerance.

## Accuracy also moves with the length being measured

Another condition that listings routinely omit: the permissible error is not one constant across the whole range. It is segmented by measured length.

Mitutoyo's e-catalogue Table 6-1 gives the values for the 0.02 or 0.01 mm resolution column: up to 50 mm is plus or minus 0.02 mm, over 50 up to 100 mm is plus or minus 0.03 mm, and over 200 up to 300 mm is plus or minus 0.04 mm. The same 300 mm caliper carries twice the official permissible error at 280 mm as it does at 30 mm.

The official product line confirms it. In Mitutoyo's official promotional PDF, whose copyright line reads 2015 and whose prices are useful only as an order of magnitude, the dial calipers line up like this: the 505-742 (0 to 6 inch) at plus or minus 0.001 inch listed at 121.00 dollars, the 505-743 (0 to 8 inch) at plus or minus 0.002 inch listed at 177.00 dollars, and the 505-746 (0 to 12 inch) at plus or minus 0.002 inch listed at 281.00 dollars. Every step up in range loosens the permissible error.

A third-party long-range model states it even more directly: Dasqua prints plus or minus 0.03 mm and 0.0015 inch in the product title, landing in the same band as Mitutoyo's official 0 to 300 mm figure.

## The real difference between IP54 and IP67 is the sensor type

Most people read an IP code as "waterproof or not". On a caliper the more important thing it reveals is which sensor is inside.

Mitutoyo's Bulletin 2129 carries a timeline of its own digital calipers: the electrostatic capacitance Absolute encoder caliper arrived in 1993, IP65 in 2000, an induction type encoder reaching IP67 in 2003, a solar IP67 model in 2005, and the AOS induction type brought down to a standard caliper in 2013. The body text of the same document says that "The new electromagnetic inductive sensor repels dirt, oil and water ensuring 100% accuracy".

The reason is straightforward. A capacitive sensor works through coupling between electrodes, so oil, coolant and sweat change the dielectric constant and move the reading. An inductive sensor couples electromagnetically and tolerates those contaminants far better. Protection class and sensor type are therefore tied together on a digital caliper.

Listing copy confirms it. One IP67 caliper states in its bullets that it moves past the capacitive sensor used by ordinary IP54 digital calipers and adopts a new generation electromagnetic induction sensor. That single sentence explains both halves: IP54 usually means capacitive, IP67 usually means inductive.

If you only measure 3D prints and circuit boards on a dry bench, IP54 is enough. If the caliper lives with cutting fluid, swarf and oily hands, IP67 plus an inductive sensor is the real threshold. Mitutoyo's own wording for its IP67 line is that it "Can be used in workshop conditions exposed to coolant, water, dust or oil", with "100% air-leak test ensures every caliper conforms to IP67".

## Absolute origin: is it worth the money

The Absolute scale solves one specific annoyance. An ordinary incremental caliper has to be closed and zeroed every time it powers on, and moving the slider too fast can trigger an overspeed error.

Mitutoyo Bulletin 2212 puts it this way: "Incorporates Mitutoyo's ABSOLUTE measurement system. No need to reset the origin." It adds a practical follow-up: the automatic power function shuts the LCD off after 20 minutes of inactivity, but the ABS scale origin is unaffected, and moving the slider restores the display.

Whether that is worth paying for depends on how you work. If you open and close the tool dozens of times a day and set it down between measurements, Absolute removes repeated labour and the systematic error that comes from one forgotten zero set. If you zero before every measurement anyway, the marginal value is low.

## Six current models and what each one gives up

I actually opened and parsed the title out of each of these six product pages. Prices and stock are as shown at the time of writing; this machine's egress IP geolocates to China, so prices are not used as evidence here.

**1. Mitutoyo 500-196-32 Absolute Digimatic, 0 to 6 inch and 150 mm**

The page states plus or minus 0.001 inch accuracy, the ABSOLUTE encoder, no overspeed errors and unlimited response speed. The compromises are stated just as clearly: the bullets say no SPC output, so data capture means moving to an SPC model, and this is not a coolant-proof series, so there is no official IP rating. See the [Mitutoyo 500-196-32](https://www.amazon.com/dp/B0GJ7BXS4W?tag=techpassive-20).

**2. Mitutoyo 505-742J dial caliper, 0 to 6 inch**

Official graduation is 0.001 inch with 0.1 inch per revolution and a permissible error of plus or minus 0.001 inch, consistent between the official promotional PDF and the official PIM product page. The upside is that it needs no battery and has no electronics for oil and water to attack. The trade-off is that you read half of what a digital model shows, 0.001 inch instead of 0.0005 inch, and one drop can disturb the dial mechanism. See the [Mitutoyo 505-742J](https://www.amazon.com/dp/B0142HWYIW?tag=techpassive-20).

**3. iGAGING Absolute Origin digital caliper, 0 to 6 inch, IP54**

The bullets state that the zero reference is retained after power off, that there is an SPC/USB output port, and that protection is IP54. The weak point is incomplete accuracy data: this listing gives no accuracy or repeatability figure and no permissible error broken down by measured length, so you have to infer it from the brand family. IP54 under IEC 60529 also covers splashing water from any direction and not immersion. See the [iGAGING Absolute Origin](https://www.amazon.com/dp/B00INL0BTS?tag=techpassive-20).

**4. iGaging IP67 Coolant-Cal, 0 to 12 inch**

A 0 to 12 inch range, 0.0005 inch resolution and IP67 coolant protection, which means the inductive route. The real problem is missing information: the listing carries only four bullets, covering the IP67 rating, response speed, the high contrast LCD and the case. There is no accuracy figure, no explicit statement about whether the origin is Absolute, and no way to judge the permissible error at 12 inches. See the [iGaging IP67 Coolant-Cal](https://www.amazon.com/dp/B01MZEN92P?tag=techpassive-20).

**5. Inductive IP67 digital caliper, 0 to 6 inch and 150 mm**

This one writes the technical difference out explicitly: it moves past the capacitive sensor used by ordinary IP54 calipers, uses a new generation electromagnetic induction sensor, uses absolute coding, and states plus or minus 0.001 inch and 0.02 mm. The compromise is in the material description, where the same bullet mentions a zinc alloy housing and then a 3.5 mm stainless steel body, two claims side by side, and there is no service or calibration network behind the brand name. See the [IP67 inductive digital caliper](https://www.amazon.com/dp/B0B3D8G3DT?tag=techpassive-20).

**6. Dasqua 12 inch and 300 mm IP67 digital caliper**

The title states plus or minus 0.03 mm and 0.0015 inch, and the bullets mention a fourth generation inductive chip, fully sealed electronics and HRC52.5 plus hardness. Printing the long-range permissible error openly is the strong point. The trade-offs are that 300 mm is harder to handle one handed, that plus or minus 0.03 mm is 1.5 times worse than the plus or minus 0.02 mm typical of 150 mm models, and that the hardness figure is the manufacturer's own claim with no statement about a third-party calibration certificate. See the [Dasqua 300 mm IP67](https://www.amazon.com/dp/B0FM85XJ34?tag=techpassive-20).

## Temperature, wear and two official prohibitions

Mitutoyo's Quick Guide to Precision Measuring Instruments touches temperature in two places. One is an experimental graph: a 200 mm length standard starting at a room temperature of 20 degrees Celsius, held at the end by hands at 31, 27 and 21 degrees Celsius, with expansion rising over time, plotted in micrometres and flagged by the publisher as experimental values rather than guaranteed ones. The official conclusion is that you should not set a zero while holding the standard directly, and should wear gloves or hold only the heat insulators.

The second passage ties accuracy to temperature outright. The relevant footnote reads: "The MPE represents the value at 20 ºC, which JIS B 0680 defines as the standard temperature." The 20 degree reference temperature itself is set by ISO 1, and NIST's paper on the 2016 revision confirms that the standard reference temperature remains 20 degrees Celsius. A 0.01 mm display step is 10 micrometres, so hand heat can easily consume several display counts.

The same Quick Guide carries two prohibitions that get overlooked. Do not engrave an identification number or anything else on the scale of a digital caliper with an electric marker pen, because it damages the scale. And do not let the caliper strike hard objects or fall onto a bench or the floor. That second one belongs next to the "Moving Jaw Tilt Error" entry, which notes that a warped guide face produces measurement error expressible with the same formula used for nonconformance to Abbe's principle.

## A four-step check

1. **Compute the tolerance ratio first**: divide the official permissible error by the width of your tolerance band. Past roughly 30 percent, accept and reject calls stop being reliable. That 30 percent is this article's suggested threshold, not a standard requirement. Use E_MPE for outside dimensions and S_MPE for depth or step.

2. **Confirm which measuring faces you will actually use**: outside, inside, depth and step do not share one permissible error in the official notation, and depth and step take the outside value plus 0.02 mm.

3. **Confirm the environment**: a dry bench is fine with a capacitive IP54 model; coolant, oil mist and metal dust call for an inductive IP67 model.

4. **Confirm power and data needs**: whether you want SPC or USB output, and whether you want an Absolute origin. These two decisions move the price and do not move the accuracy.

## FAQ

**Q: Can a 0.01 mm caliper check a plus or minus 0.02 mm tolerance?**

A: Not under the official notation. A caliper with 0.01 mm resolution commonly carries a plus or minus 0.02 mm permissible error on outside measurement, so the instrument error is as wide as the tolerance limit and accept/reject calls are unreliable. Use a micrometer or gauge blocks for that class of tolerance.

**Q: Why do my outside and depth readings disagree by more than 0.03 mm?**

A: That does not mean the caliper is broken. ISO 13385-1:2019 assigns everything other than outside measurement to S_MPE, and Mitutoyo's own wording is that depth and step measurement take the outside permissible error plus 0.02 mm. For a 200 mm caliper that is plus or minus 0.02 mm outside and plus or minus 0.04 mm on depth.

**Q: Can I use an IP54 caliper on a bench with coolant?**

A: Under IEC 60529 the second digit 4 covers splashing water from any direction, not immersion. More importantly, IP54 usually indicates a capacitive sensor, and coolant and oil change the dielectric constant enough to move the reading. For coolant, go with IP67 and an inductive sensor.

**Q: Does a digital caliper need periodic calibration?**

A: No official interval is published. What is certain is that the jaws wear: Mitutoyo's product line includes carbide-tipped jaw models intended for rough machined workpieces, castings and grindstones, which tells you that plain stainless jaws have a wear scenario. Check the official page for your specific model, or follow your organisation's quality system.

**Q: Should I choose a dial caliper or a digital one?**

A: It depends on whether you need the extra digit. In Mitutoyo's official data the 505-742 dial caliper has a 0.001 inch graduation and a plus or minus 0.001 inch permissible error, one to one, while a digital caliper shows 0.0005 inch with the same plus or minus 0.001 inch permissible error, two to one. The extra digit is not accuracy; what it buys is easier reading and absolute or relative switching.

## Scope of this article and sources

There is no caliper and no gauge block on this machine, and nothing here was measured physically. Every figure comes from these primary sources: Mitutoyo Bulletin 2212 for the IP67 coolant-proof calipers and Bulletin 2129 for the AOS series, the Mitutoyo official PIM product pages, the Mitutoyo official e-catalogue page on the ISO 13385-1:2019 notation change, the official Quick Guide PDF, the official promotional PDF whose copyright line reads 2015 and whose prices are order-of-magnitude only, ISO 1:2016 together with the NIST paper on that revision, and the listing text for each model, fetched on 2026-10-26 with the product title parsed out of every ASIN before the data was used. Prices and availability are as shown at the time of writing.

This article contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links, and I may earn a commission if you buy through them. That does not change the criteria or the defect disclosures above.

If you are working on an adjacent decision layer, see [how to read multimeter CAT ratings](https://yaohehe.github.io/2026-10-12-multimeter-cat-ratings-how-to-read-them-before-you-en.html), [how to pick a precision screwdriver kit](https://yaohehe.github.io/2026-10-23-precision-screwdriver-kits-four-checks-that-matter-en.html), [thermal camera resolution and NETD](https://yaohehe.github.io/2026-10-24-thermal-camera-buying-guide-resolution-netd-frame--en.html) and [why V times A is not the rated wattage of a bench supply](https://yaohehe.github.io/2026-10-22-bench-power-supply-guide-2026-watts-ripple-cvcc-en.html).
