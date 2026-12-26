---
title: "Half a Wi-Fi 7 Router's BE Number Is Unusable"
lang: en
slug: 2026-12-01-half-a-wi-fi-7-routers-be-number-is-unusable-en
published: 2026-12-01
html_url: https://yaohehe.github.io/2026-12-01-half-a-wi-fi-7-routers-be-number-is-unusable-en.html
kind: affiliate
tags: [Wi-Fi 7, router buying guide, desk network]
has_affiliate_links: true
---

One footnote appears verbatim on TP-Link's spec pages: 320 MHz bandwidth is only available on the 6 GHz band. The same footnote admits that in some regions the 320 MHz channel on 6 GHz and the 160 MHz channel on 5 GHz may not be usable at the same time. The Wi-Fi Alliance says it more briefly: 320 MHz channels live in the 6 GHz band and double throughput compared with Wi-Fi 6. Two independent sources, one conclusion — almost all of Wi-Fi 7's speed gain sits in the 6 GHz slice.

That sentence also rewrites how you should read a model name like BE18000. The number is the sum of three bands' nominal PHY rates. It is not a speed any single device can reach. Once that clicks, the $180 spread across four listings stops being mysterious: the money goes into how wide the 6 GHz slice is, and how fast the wired side runs.

This article contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links. If you buy through them I earn a commission at no extra cost to you. What I actually did was read four product pages and four vendor spec sheets line by line, copy down every per-band rate, port layout, antenna count, buybox price and list price, then do the arithmetic myself. All prices are US buybox prices as of publication and they move.

*Five checks before ordering · diagram drawn from this article*

## Take the number after BE apart first

When a router says BE18000, it means the three bands together, under theoretical conditions, add up to roughly 18 Gbps of PHY rate. Two conditions hide inside that figure: all three bands saturated at once, and every band running its widest channel with the highest modulation. A single laptop, phone or TV box can sit on one band at a time, or on two through MLO. It cannot claim the sum.

So "an 18 Gbps router" should be translated, in any real room, into "how much does the 6 GHz slice give me". The gap between these four models in that slice matters more than the gap in their totals.

## TL;DR: pick by the 6 GHz slice

**Archer BE770 (about $280)**: 11528 Mbps on 6 GHz, two 10G ports (one in, one out). This is the only one with 10G on the LAN side. For people whose internet exceeds 1 Gbps and who already have a 10G switch or NAS.

**Archer BE700 (about $200)**: the same 11528 Mbps on 6 GHz, but 5 GHz drops to 2882 Mbps and the wired side is one 10G (WAN) plus one 2.5G. If you will trade 5 GHz and LAN ports for a full-width 6 GHz slice, this is where your money concentrates.

**Archer BE550 Pro (about $190)**: the vendor publishes only a 9.7 Gbps total and never breaks it down. Four 2.5G LAN ports make it the most practical of the three Archer units. For 2.5G internet without 10G gear.

**Deco BE63 three-pack (about $370)**: 5188 Mbps on 6 GHz, the lowest of the four, but you get three units, four 2.5G ports each, and wired backhaul. For large homes, not for chasing peak rates.

## The four, per-band, side by side

Every number in the first three columns comes from the vendor's spec sheet or the product page copy. The fifth column is my own addition.

| Model | 6 GHz | 5 GHz | 2.4 GHz | Sum | Marketing name |
|---|---|---|---|---|---|
| Archer BE770 | 11528 | 5764 | 688 | 17,980 | BE18000 |
| Archer BE700 | 11528 | 2882 | 688 | 15,098 | BE15000 |
| Archer BE550 Pro | not published | not published | not published | — | BE9700 |
| Deco BE63 3-pack | 5188 | 4324 | 574 | 10,086 | BE10000 |

The sums land on the names: 17,980 rounds to 18,000, 15,098 to 15,000, 10,086 to 10,000. That is proof of something useful — the name is the sum of three bands, with no hidden bonus thrown in.

The real information sits in the third row. BE550 Pro's official page gives "9.7 Gbps" and stops. It will not tell you how much of that 9.7 belongs to 6 GHz. It is the only unit of the four that declines to break the figure apart, and that refusal is exactly the cell you need when buying.

## Archer BE770: two 10G ports and the 11528 slice

The product page copy is explicit: 11528 Mbps on 6 GHz, 5764 Mbps on 5 GHz, 688 Mbps on 2.4 GHz, ten internal antennas, 3,600 sq ft, 150 devices, and ports consisting of one 10G WAN/LAN, another 10G WAN/LAN, and four 1G LAN. Two 10G ports, one in and one out, is the whole pitch: run 10G internet while a second 10G link feeds a NAS or a switch. The listing is [here](https://www.amazon.com/dp/B0GQ6QHTND?tag=techpassive-20).

*TP-Link Archer BE770 official product image main · Image source: official product page / brand media*

*TP-Link Archer BE770 official product image front · Image source: official product page / brand media*

*TP-Link Archer BE770 official product image ports · Image source: official product page / brand media*

*TP-Link Archer BE770 official product image antenna layout · Image source: official product page / brand media*

*TP-Link Archer BE770 official product image detail 1 · Image source: official product page / brand media*

*TP-Link Archer BE770 official product image detail 2 · Image source: official product page / brand media*

*TP-Link Archer BE770 official product image detail 3 · Image source: official product page / brand media*

Buybox price is $280.19 against a $369.99 list price. The gap is $89.80, a 24.3% discount, one of the shallowest of the four.

**Real drawbacks.** First, the copy states outright that it is not compatible with mesh systems like Deco. EasyMesh pairs it with same-family extenders only, so you cannot grow into a Deco mesh later. Second, four of its six LAN ports are gigabit. Apart from that single 10G port, the LAN side is all 1G — two 10G devices will not fit. Third, the 2.4 GHz figure is inconsistent across the vendor's own pages, which the next section covers.

## Archer BE550 Pro: $189.99 buys four 2.5G ports

This is the cheapest of the three Archer units and the most plainly positioned: BE9700, 9.7 Gbps, six antennas, one 10G WAN plus four 2.5G LAN. The port layout is arguably the most usable of the three — four 2.5G ports can feed a NAS, a desktop and a switch at once, without making everything else live on gigabit just to reach one 10G port. The listing is [here](https://www.amazon.com/dp/B0DM6RF34J?tag=techpassive-20).

*TP-Link Archer BE550 Pro official product image main · Image source: official product page / brand media*

*TP-Link Archer BE550 Pro official product image front · Image source: official product page / brand media*

*TP-Link Archer BE550 Pro official product image ports · Image source: official product page / brand media*

*TP-Link Archer BE550 Pro official product image antenna layout · Image source: official product page / brand media*

*TP-Link Archer BE550 Pro official product image detail 1 · Image source: official product page / brand media*

*TP-Link Archer BE550 Pro official product image detail 2 · Image source: official product page / brand media*

*TP-Link Archer BE550 Pro official product image detail 3 · Image source: official product page / brand media*

Buybox price is $189.99 against $299.99, a $110 gap and a 36.7% discount.

**Real drawbacks.** The official spec page gives only "9.7 Gbps" and never splits it by band. Working from six antennas at roughly two streams per band, the 6 GHz slice tops out around 5764 Mbps — half of what BE700 offers. Spending $10 more doubles the 6 GHz slice, which is the worst value gap in this article. I have to be clear about what that is: 5764 is my inference, not a vendor figure, because the vendor does not publish one. Confirm with the manufacturer before trusting any comparison table, mine included.

## Archer BE700: $10 more, double the 6 GHz

The official page breaks the bands apart cleanly: 11528 on 6 GHz, 2882 on 5 GHz, 688 on 2.4 GHz, summing to 15,098. Six antennas, eight streams, and ports of one 10G WAN, one 2.5G LAN and three 1G LAN. The listing is [here](https://www.amazon.com/dp/B0DGQVB7GH?tag=techpassive-20).

*TP-Link Archer BE700 official product image main · Image source: official product page / brand media*

*TP-Link Archer BE700 official product image front · Image source: official product page / brand media*

*TP-Link Archer BE700 official product image ports · Image source: official product page / brand media*

*TP-Link Archer BE700 official product image antenna layout · Image source: official product page / brand media*

*TP-Link Archer BE700 official product image detail 1 · Image source: official product page / brand media*

*TP-Link Archer BE700 official product image detail 2 · Image source: official product page / brand media*

*TP-Link Archer BE700 official product image detail 3 · Image source: official product page / brand media*

Buybox price is $199.99 against $349.99. That is a full $150 gap and a 42.9% discount, the deepest of the four.

**Real drawbacks.** Its 6 GHz matches BE770 at 11528, but 5 GHz is only 2882 — half of BE770's. Everything you still run on 5 GHz gets a lower ceiling here, and Wi-Fi 7's MLO is precisely the 5 GHz and 6 GHz bands used together. The ports are the other issue: the only 10G port is the WAN, the LAN side peaks at 2.5G on a single port, and the other three are gigabit. Two 2.5G devices means adding a switch.

## Deco BE63 three-pack: only 5188 on 6 GHz, but you can wire the backhaul

This is the only multi-unit set of the four. Official figures: 5188 Mbps on 6 GHz, 4324 Mbps on 5 GHz, 574 Mbps on 2.4 GHz, summing to 10,086 and rounding to BE10000. Three units cover 7,600 sq ft and 200 devices, each with four 2.5G WAN/LAN ports, with wired and wireless backhaul running simultaneously. The listing is [here](https://www.amazon.com/dp/B0CN8QLS4K?tag=techpassive-20).

*TP-Link Deco BE63 official product image main · Image source: official product page / brand media*

*TP-Link Deco BE63 official product image three pack · Image source: official product page / brand media*

*TP-Link Deco BE63 official product image front · Image source: official product page / brand media*

*TP-Link Deco BE63 official product image ports · Image source: official product page / brand media*

*TP-Link Deco BE63 official product image detail 1 · Image source: official product page / brand media*

*TP-Link Deco BE63 official product image detail 2 · Image source: official product page / brand media*

*TP-Link Deco BE63 official product image detail 3 · Image source: official product page / brand media*

Buybox price is $369.99 against $396.50. The gap is only $26.51, a 6.7% discount, the shallowest of the four. Per unit that is $123.33.

**Real drawbacks.** First, 5188 Mbps on 6 GHz is the lowest here, roughly 45% of what BE770 and BE700 give. If you are buying Wi-Fi 7 specifically for the 6 GHz slice, this unit points the other way. Second, all four ports are 2.5G and none is 10G, so it cannot join a LAN above 2.5G. Third, three units mean three outlets and three places to put them; a small flat wastes two. Fourth, a 6.7% discount says it is not in a promo window right now, and waiting is the better move.

## 320 MHz exists only on 6 GHz, and needs two doors open

The vendor footnote reads: 320 MHz bandwidth is only available on the 6 GHz band, and the 320 MHz channel on 6 GHz and the 160 MHz channel on 5 GHz may be unavailable simultaneously in some regions due to regulatory restrictions. The Wi-Fi Alliance's Wi-Fi 7 page files 320 MHz under 6 GHz as well, noting it delivers twice the throughput of Wi-Fi 6.

For readers outside the US the consequence is direct: whether 6 GHz is open where you live decides whether those 11528 figures can be cashed in at all. Check local 6 GHz availability before comparing model names; it outranks every table in this article.

The second door is the client. The same footnote states that MLO, 320 MHz bandwidth, 4K-QAM and Multi-RUs all require client devices and operating systems that support them. Another vendor sentence is blunter: to reach the advertised peak, a Wi-Fi 7 client must support MLO and the 6 GHz band and connect on 2.4, 5 and 6 GHz simultaneously. A fully loaded router on its own achieves nothing.

That is why many people swap in a Wi-Fi 7 router and notice no change: their phone and laptop are Wi-Fi 6, MLO never engages, 6 GHz never associates, and traffic stays on 5 GHz at 160 MHz. Spending on the desk side first often pays better — the checking habits in [this UPS capacity breakdown](https://yaohehe.github.io/2026-10-19-ups-capacity-math-battery-watt-hours-not-va-en.html) and [this KVM 8K spec walkthrough](https://yaohehe.github.io/2026-11-27-kvm-switch-buying-guide-8k-claims-edid-usb-power-en.html) both start by reading the parameters correctly.

## Three numbers the vendor's own pages get wrong

After four product pages and four spec sheets, I found three contradictions worth printing.

**One: BE770 has two different 2.4 GHz figures.** The spec sheet says 1376 Mbps on 2.4 GHz; the product page copy says 688 Mbps. That is a factor of two. Work backwards from the name: 11528 plus 5764 plus 688 equals 17,980, which rounds neatly to 18,000. Use 1376 instead and the total becomes 18,668, which would make this a BE19000. Check the antennas too: ten of them, split 4-4-2, leaves 2.4 GHz with two streams, which can only be 688. The 1376 on the spec sheet looks like a template that was never cleaned up.

**Two: BE770's spec page footnote describes a different router.** That paragraph names "Archer BE805" twice and claims "up to 19 Gbps" — BE805 is the BE19000 model, not this one. The 19 Gbps you see on the BE770 page is not this unit's figure; it belongs to the previous flagship's footnote.

**Three: Deco BE63 has two names.** The listing title reads "Deco 7 Pro Tri-Band BE10000", while the spec table's Model Number reads "Deco BE63(3-Pack)". Two names for one box, so search both.

## How to choose: by internet speed and by client

Start with your internet. Below 1 Gbps, all four have surplus WAN capacity; the differences land on coverage and port count, and the cheapest BE550 Pro is enough, with four 2.5G ports left for LAN devices. Between 1 and 2.5 Gbps, both BE550 Pro and Deco BE63 saturate the link; the former is simpler as one box, the latter steadier in a large home.

Anyone actually running 10G has one option: BE770 is the only unit here with a 10G LAN port, and having 10G on both WAN and LAN is what lets you run 10G internet while feeding 10G to a switch or NAS. BE700's 10G sits on the WAN side only and its LAN tops out at 2.5G — stated plainly in the spec sheet, and very easy to miss.

Above roughly 150 square metres, with no appetite for wired extenders, go for the three-pack, and accept 5188 on 6 GHz. If a 10G store already lives on your LAN, its 2.5G ports become the bottleneck; the silent gigabit drop-offs described in [this CMR versus SMR NAS drive comparison](https://yaohehe.github.io/2026-10-09-2026-nas-drive-showdown-cmr-vs-smr-in-a-price-spik-en.html) replay just as well at 2.5G.

Finally, the discount. Depth ranges from 6.7% to 42.9% across the four. BE700 and BE550 Pro sit in the deep band, BE770 is at 24.3%, and the Deco three-pack is barely discounted at all. Within one generation, discount depth sometimes decides value more than the model tier does.

## FAQ

**Q: Do I need to buy anything else for 6 GHz?**

No hardware, but you need client support. Phones, laptops and TV boxes must be able to associate on 6 GHz and support MLO to reach the 11528 figures above. If everything you own is Wi-Fi 6, that slice goes unused.

**Q: Can I use 320 MHz where I live?**

It depends on local rules for the 6 GHz band. The vendor footnote says plainly that 320 MHz on 6 GHz and 160 MHz on 5 GHz may be unavailable simultaneously in some regions. Check local regulation first, then the model.

**Q: Can one device reach the 18 Gbps on a BE18000?**

No. That figure is the sum of three bands' nominal rates; one device occupies one band at a time, or two through MLO. The real ceiling is how many streams the 6 GHz slice carries — 11528 at most among these four.

**Q: Single BE770 or the Deco BE63 three-pack?**

Depends on the house and the LAN. With 10G storage in a modest home, take BE770. With a large home, coverage needs, and a LAN that stops at 2.5G, take the three-pack. Their 6 GHz slices differ by more than double, so do not treat the marketing totals as the same tier.

**Q: What internet speed makes a 10G port worthwhile?**

The port is not only about internet. Moving data between two devices on your own LAN needs it just the same. On 1 Gbps internet, the 10G port mainly serves NAS-to-workstation transfers. It is the same discipline as budgeting desk power: add up the real load first, then decide how fast the port must be.

## Bottom line

Four routers, one generation, marketing totals from 10,000 to 18,000 — and the experience is set by the stream count and width of the 6 GHz slice, plus whether the wired side actually offers 10G. Short on budget, take BE550 Pro's four 2.5G ports. With 10G gear on the LAN, take BE770. Only buy the three-pack when coverage is the problem. Treat the big number in the name as a sum of three bands, then go read the bands.
