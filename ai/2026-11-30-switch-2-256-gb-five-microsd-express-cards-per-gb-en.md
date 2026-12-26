---
title: "Switch 2 256 GB: Five microSD Express Cards per GB"
lang: en
slug: 2026-11-30-switch-2-256-gb-five-microsd-express-cards-per-gb-en
published: 2026-11-30
html_url: https://yaohehe.github.io/2026-11-30-switch-2-256-gb-five-microsd-express-cards-per-gb-en.html
kind: affiliate
tags: [Switch 2, microSD Express, Storage Expansion]
has_affiliate_links: true
---

Nintendo's Switch 2 spec page states storage in one line: 256 GB (UFS), with an asterisk noting that a portion is reserved for the system. A few rows down, the card slot is stricter still: compatible with microSD Express cards only, up to 2 TB. A microSD card that is not Express-compatible can only be used to copy screenshots and videos off the console.

Those two lines settle the whole question of expansion. You cannot add whatever capacity you like, and you cannot use whatever card is on the shelf. The cheap microSD you already own goes in and behaves like a card reader.

What I actually did was open five product pages on amazon.com, copy the buybox price, the advertised read and write figures, the speed class and the warranty line into a table line by line, then divide each price by its capacity. The arithmetic runs against intuition: the larger the card, the more you pay per gigabyte. The 256 GB segment bottoms out at $0.215 per GB; the 1 TB card sits at $0.283.

Prices and stock reflect the product pages at the time of writing. Promotions and exchange rates move, so verify before ordering. This article contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links; if you buy through one, this site may earn a commission at no extra cost to you.

*Four checks before you buy · diagram drawn from this article*

## The two lines on the spec page are the real gate

Start with the source text, because everything below follows from it. Storage reads 256 GB (UFS), with the footnote "A portion of the storage is reserved for use by the system". The system takes its share first; you do not get a clean 256 GB.

The slot line reads "Compatible with microSD Express cards only (up to 2 TB)", followed by "microSD memory cards that are not compatible with microSD Express can only be used to copy screenshots and videos from Nintendo Switch".

Together those sentences set two limits: 2 TB maximum, and microSD Express as the only accepted medium.

The difference between Express and ordinary microSD is not capacity but bus. A normal microSD runs UHS-I, capped at 104 MB/s in theory. microSD Express adds a PCIe lane inside the same card shape, using PCIe Gen3 x1 with NVMe under the SD 7.1 specification. That is why these cards advertise read speeds above 800 MB/s while ordinary UHS-I cards stall between 100 and 200 MB/s.

One more layer of arithmetic: PCIe Gen3 x1 runs at 8 GT/s with 128b/130b encoding, which works out to roughly 984.6 MB/s of usable bandwidth. That is the ceiling. Every 890, 880 and 800 on those pages sits around 90 percent of it, and none of the vendors claims 1 GB/s.

Our earlier SD card comparison sorted cards by generation, UHS-II against SD Express, and concluded that the device sets the ceiling. The Switch 2 flips that: the card supplies its own ceiling, and the console decides whether you reach it. If you want that background first, read the [SD Express and UHS-II comparison](https://yaohehe.github.io/2026-10-07-2026-sd-card-reader-showdown-for-programmers-four--en.html).

## TL;DR: pick the capacity tier, then check the speed class

🧮 **Lowest entry price, a dozen games**: TEAMGROUP APEX 256 GB, $54.99 at the time of writing. 800/700 MB/s, PCIe Gen3x1 with NVMe 1.3, V30, U3, A1. Cheapest per gigabyte of the five.

⚡ **The biggest read number on the page**: Integral Gamer's Edge X 256 GB, $56.94. Advertised at 890/750 MB/s, $1.95 more than the card above for a claim that is 90 MB/s higher.

📦 **Adapter in the box, longer warranty**: GIGASTONE 256 GB, $79.99. 880/650 MB/s, a microSD-to-SD adapter included, five-year limited warranty. Highest price in the 256 GB tier, and the premium buys accessories and coverage rather than speed.

🎮 **Official licence, double the capacity**: SanDisk 512 GB, $129.99. 880/650 MB/s, the page states "Officially licensed for Nintendo Switch 2", lifetime limited warranty.

🗄 **Load the whole library once**: SanDisk 1 TB, $289.99. 880/800 MB/s, V90, lifetime limited warranty. Its speed claim carries a condition buried in the bullet list, unpacked in the seventh section.

All five sit under the 2 TB limit and all five fit the slot. The differences are capacity, price per gigabyte, labelling practice and warranty terms.

## 256 GB, first card: TEAMGROUP at $54.99

TEAMGROUP's APEX 256 GB is the one card here that puts the bus in the marketing copy: PCIe Gen3x1 with NVMe 1.3, 800 MB/s read, 700 MB/s write, model TAPMSDE256GIV30A102. The product page is [here](https://www.amazon.com/dp/B0F5Q393F5?tag=techpassive-20); the buybox read $54.99 at the time of writing.

Its spec table has one field that does not line up. "Read Speed 800 megabytes per second" is followed by "Media Speed 700 megabytes per second". Media Speed is not a standard field. Matching the number against the 700 MB/s write figure in the bullets, that row is the write speed with a made-up label. The table was filled in by hand, not exported from a datasheet.

The second thing to notice is the speed class line: Class 10 and V30. Both are UHS-era ratings. V30 guarantees sustained writes of at least 30 MB/s, and this card claims 700 MB/s, a gap of 23 times. The class rating is a floor for video recording, not a performance ceiling, and inside a game console it does very little.

The third is the warranty. The page says "Limited Warranty" with no term. The other two cards in this tier both state a number of years. Leaving that field blank is incomplete disclosure, not a neutral omission.

*TEAMGROUP APEX 256 GB microSD Express official product image main · Image source: official product page / brand media*

*TEAMGROUP APEX 256 GB microSD Express official product image detail 1 · Image source: official product page / brand media*

*TEAMGROUP APEX 256 GB microSD Express official product image detail 2 · Image source: official product page / brand media*

*TEAMGROUP APEX 256 GB microSD Express official product image detail 3 · Image source: official product page / brand media*

*TEAMGROUP APEX 256 GB microSD Express official product image detail 4 · Image source: official product page / brand media*

*TEAMGROUP APEX 256 GB microSD Express official product image detail 5 · Image source: official product page / brand media*

*TEAMGROUP APEX 256 GB microSD Express official product image detail 6 · Image source: official product page / brand media*

## 256 GB, second card: Integral at $56.94

The Integral Gamer's Edge X 256 GB title carries six numbers: 890 MB/s read, 750 MB/s write, 4K video, A2, NVMe PCIe. The product page is [here](https://www.amazon.com/dp/B0FC6Z6HQF?tag=techpassive-20), and the buybox read $56.94 at the time of writing.

The A2 badge is where it breaks. The title says A2. The second bullet says "A1 Performance Class Certified", justifying it with faster app launches. Same page, two different application performance classes. A1 and A2 differ in random read and write IOPS floors, with A2 the higher bar. A buyer who trusts the title has no consistent answer from the listing about which one the card certified for.

The second claim is "8x faster than UHS-I microSD Cards". The UHS-I ceiling is 104 MB/s; 890 divided by 104 is 8.56, so the arithmetic holds. What the bullet omits is which card it compares against and on what host. In storage marketing this kind of multiplier normally means the ratio of theoretical ceilings, not a measured file transfer.

The third detail is the warranty field: "Warranty Type: Lifetime", longer than either card beside it. That line accounts for most of the $1.95 premium over the TEAMGROUP card.

*Integral Gamer's Edge X 256 GB microSD Express official product image main · Image source: official product page / brand media*

*Integral Gamer's Edge X 256 GB microSD Express official product image detail 1 · Image source: official product page / brand media*

*Integral Gamer's Edge X 256 GB microSD Express official product image detail 2 · Image source: official product page / brand media*

*Integral Gamer's Edge X 256 GB microSD Express official product image detail 3 · Image source: official product page / brand media*

*Integral Gamer's Edge X 256 GB microSD Express official product image detail 4 · Image source: official product page / brand media*

*Integral Gamer's Edge X 256 GB microSD Express official product image detail 5 · Image source: official product page / brand media*

*Integral Gamer's Edge X 256 GB microSD Express official product image detail 6 · Image source: official product page / brand media*

## 256 GB, third card: GIGASTONE at $79.99

GIGASTONE's 256 GB card is the most expensive in the tier at $79.99, [listed here](https://www.amazon.com/dp/B0FQJCWKRW?tag=techpassive-20). It advertises 880 MB/s read and 650 MB/s write, SD 7.1, V30, U3, Class 10, a five-year limited warranty and a microSD-to-SD adapter in the box.

It costs $23 more than the Integral card and $25 more than the TEAMGROUP one. The premium buys the adapter and the five-year term; the speed figures are not the highest in this tier. Per gigabyte it is the second most expensive of the five at $0.312, better only than the 1 TB card.

The adapter deserves its own paragraph. microSD Express routes its PCIe lane through the extra row of contacts on the back of the card. A plain microSD-to-SD adapter only maps UHS pins onto the larger shell; it does not carry PCIe. Push this card into the adapter, then into an SD reader, and throughput falls back to UHS-I. The adapter exists so the card can feed older SD slots during data moves, not so old hardware gains Express speed.

In the other direction, the Switch 2 slot is already microSD-sized, so the adapter never does anything on that console. You are paying for an accessory that only works on other devices.

*GIGASTONE 256 GB microSD Express official product image main · Image source: official product page / brand media*

*GIGASTONE 256 GB microSD Express official product image detail 1 · Image source: official product page / brand media*

*GIGASTONE 256 GB microSD Express official product image detail 2 · Image source: official product page / brand media*

*GIGASTONE 256 GB microSD Express official product image detail 3 · Image source: official product page / brand media*

*GIGASTONE 256 GB microSD Express official product image detail 4 · Image source: official product page / brand media*

*GIGASTONE 256 GB microSD Express official product image detail 5 · Image source: official product page / brand media*

## 512 GB: the officially licensed SanDisk

The SanDisk 512 GB page opens with "OFFICIALLY READY FOR NINTENDO SWITCH 2", and the spec table repeats "Officially licensed for Nintendo Switch 2". The page is [here](https://www.amazon.com/dp/B0GRWN18WL?tag=techpassive-20); the buybox read $129.99 at the time of writing, against a $199.99 list price printed on the same page.

It advertises 880 MB/s read and 650 MB/s write, model SDSQXFN-512G-GR6ZN, lifetime limited warranty, 0.27 g. Those read and write numbers are identical to the GIGASTONE 256 GB card. Capacity doubles and price per gigabyte falls from $0.312 to $0.254.

The speed class row is worth a separate look: Class 10, with no V rating at all. The 1 TB card in the same family states V90. A 650 MB/s write claim attached to a Class 10 floor of 10 MB/s means the vendor is being conservative about sustained write on this tier, or never ran the V certification.

What the licence actually buys is a compatibility statement. Nintendo's spec page says it cannot guarantee functionality with all products. A licensed card turns that from "not guaranteed" into a vendor commitment. For a card that will live inside the console for years, that commitment is worth more than a 90 MB/s gap in a headline number.

*SanDisk 512 GB microSD Express official product image main · Image source: official product page / brand media*

*SanDisk 512 GB microSD Express official product image detail 1 · Image source: official product page / brand media*

*SanDisk 512 GB microSD Express official product image detail 2 · Image source: official product page / brand media*

*SanDisk 512 GB microSD Express official product image detail 3 · Image source: official product page / brand media*

*SanDisk 512 GB microSD Express official product image detail 4 · Image source: official product page / brand media*

*SanDisk 512 GB microSD Express official product image detail 5 · Image source: official product page / brand media*

*SanDisk 512 GB microSD Express official product image detail 6 · Image source: official product page / brand media*

## 1 TB: $289.99 and the reader it assumes

The SanDisk 1 TB is the largest and priciest card in this group at $289.99, [listed here](https://www.amazon.com/dp/B0H5T9DX5N?tag=techpassive-20). It advertises 880 MB/s read and 800 MB/s write, V90, lifetime limited warranty, model SDSQXF8-1T00-GNCNN.

One bullet hides a condition. It claims a transfer of 60 minutes of 4K UHD footage shot at 30 fps in under 15 seconds, "when paired with SANDISK PRO-READER SD Express Dual Card (sold separately)". That parenthesis is the whole story: the 15-second figure needs a reader sold separately. The console cannot produce it, because the console is not a card reader.

The more useful line is the next one: the card "performs at UHS-I speeds when used with microSD UHS-I and UHS-II devices". The vendor admits the fallback itself. Express works in both directions; card and host must both support it. Most laptop card slots top out at UHS-II.

V90 is unique among these five cards. It requires sustained writes of at least 90 MB/s and maps to 8K recording. On a Switch 2 that rating goes unused; it says more about how the product is positioned than about what you will see.

*SanDisk 1 TB microSD Express official product image main · Image source: official product page / brand media*

*SanDisk 1 TB microSD Express official product image detail 1 · Image source: official product page / brand media*

*SanDisk 1 TB microSD Express official product image detail 2 · Image source: official product page / brand media*

*SanDisk 1 TB microSD Express official product image detail 3 · Image source: official product page / brand media*

*SanDisk 1 TB microSD Express official product image detail 4 · Image source: official product page / brand media*

*SanDisk 1 TB microSD Express official product image detail 5 · Image source: official product page / brand media*

*SanDisk 1 TB microSD Express official product image detail 6 · Image source: official product page / brand media*

## Price per gigabyte: double the capacity, pay more

Dividing each buybox price by capacity at 1024 MB per GB produces this table:

| Card | Page price | Capacity | Per GB | Advertised read/write | Speed class |
|---|---|---|---|---|---|
| TEAMGROUP APEX 256 GB | $54.99 | 256 GB | 0.215 | 800 / 700 | C10 V30 U3 A1 |
| Integral 256 GB | $56.94 | 256 GB | 0.222 | 890 / 750 | A1 (title says A2) |
| GIGASTONE 256 GB | $79.99 | 256 GB | 0.312 | 880 / 650 | C10 V30 U3 |
| SanDisk 512 GB | $129.99 | 512 GB | 0.254 | 880 / 650 | C10 U3 |
| SanDisk 1 TB | $289.99 | 1024 GB | 0.283 | 880 / 800 | C10 V90 U3 |

Within one tier first: the three 256 GB cards run from $0.215 to $0.312, a spread of 45 percent. Speed does not explain it, since the 90 MB/s gap between 890 and 800 is worth $1.95 on the sticker. Warranty terms and bundled accessories explain the rest.

Across tiers the curve slopes upward: 256 GB at $0.215, 512 GB at $0.254, a rise of 18 percent, then 1 TB at $0.283, another 11 percent. That inverts the SSD market rule that larger capacity costs less per gigabyte.

Supply structure explains it. microSD Express only reached volume production in 2024. The 1 TB tier still carries high NAND and controller costs and ships in far smaller quantities than 256 GB. What you pay for at 1 TB is scarcity as much as storage.

So "buy big, it is cheaper per gigabyte" does not hold in this batch. If your library is a dozen games, the cheapest 256 GB card wins on unit cost by a wide margin.

## Three labelling traps

First, **a speed class is not a speed claim**. Four of these five cards carry V30 or C10; only the 1 TB states V90. V30 means sustained writes of at least 30 MB/s, C10 means 10 MB/s. Those floors cover video recording and say nothing about peak throughput. Reading V30 as "slow card" is wrong, and reading 700 MB/s as "the class does not matter" is equally wrong.

Second, **spec tables are typed by hand**. The TEAMGROUP table files a write speed under "Media Speed", a field that does not exist in the standard. GIGASTONE fills "Flash Memory Type" with "microSD Express" while both SanDisk cards say "Micro SDXC Memory". Three vendors, three answers for the same category.

Third, **an adapter does not add a PCIe lane**. The bundled GIGASTONE adapter lets the card fit an SD slot; it cannot give an old host a bus it lacks. This one has direct consequences: if you plan to copy games onto the card through a laptop's built-in slot, confirm that slot supports SD Express first. Otherwise you will see roughly 100 MB/s against an 880 MB/s label, an order of magnitude apart.

The same two-table problem shows up on the cable side, where 240 W and 40 Gbps rarely coexist; our [USB-C cable breakdown](https://yaohehe.github.io/2026-11-29-usb-c-cables-why-240w-and-40gbps-rarely-coexist-en.html) sorts those three numbers by which table they belong to.

## How to choose: start from the library

Estimate volume first. Switch 2 game cards do not consume internal storage; digital purchases do. A mainstream digital release lands between 10 and 30 GB, with first-party titles at the top of that range. At 20 GB each, a 256 GB card holds about a dozen, 512 GB holds the low twenties, and 1 TB holds around fifty. Crude, but enough to separate the tiers.

Then set the budget order. If the goal is to fit the library without fuss, the TEAMGROUP card has the lowest cost per gigabyte and the lowest entry price at $54.99. If the headline read number matters to you, $1.95 more buys the Integral claim of 890 MB/s. If you want the licence behind the card, jump to the 512 GB SanDisk.

Finally confirm three things: the card is microSD Express, the capacity is under 2 TB, and the console has room to seat it. That last point is easy to miss. The Switch 2 slot sits on the lower edge of the body, and a thick case can stop the card from seating fully.

For a desktop parallel, our [KVM switcher breakdown](https://yaohehe.github.io/2026-11-27-kvm-switch-buying-guide-8k-claims-edid-usb-power-en.html) makes the same argument about which number on the box actually determines how the thing feels.

## FAQ

**Q: Can I use a regular microSD card in a Switch 2?**

It fits, but it can only copy screenshots and videos. Nintendo's spec page limits the slot to microSD Express cards, so a non-Express card cannot hold games or saves.

**Q: Is 256 GB enough?**

It depends how you buy. If you play five or six large digital titles at a time, 256 GB on the card plus the console's internal 256 GB, minus the system reserve, is roughly enough. If you hoard a library, go to 512 GB or 1 TB.

**Q: Why does 1 TB cost more per gigabyte than 256 GB?**

The 1 TB tier of microSD Express ships in smaller volumes and carries higher NAND costs. Across the five buybox prices here, 256 GB works out to $0.215 per GB and 1 TB to $0.283, so four times the capacity costs about 30 percent more per gigabyte.

**Q: Will a normal card reader read a microSD Express card?**

It will read it at UHS-I speed. SanDisk states on its own page that the card runs at UHS-I speeds in UHS-I and UHS-II devices. Reaching 880 MB/s requires a reader that supports SD Express, which is a different price bracket.

**Q: Is the $499.99 Mario Kart World bundle worth it?**

Nintendo's announcement of 12 November lists the bundle at $499.99, a $50 saving, containing the console, a full download of Mario Kart World and a 90-day Nintendo Switch Online individual membership, running from 22 November to 5 December. Whether it suits you depends on wanting that game and that membership. The storage limit on the console does not change because of the bundle.
