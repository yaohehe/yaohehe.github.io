---
title: "2026 USB-to-TTL Adapters: 3.3V Logic, VCC Pin and RS-232"
lang: en
slug: 2026-12-31-2026-usb-to-ttl-adapters-33v-logic-vcc-pin-and-rs--en
published: 2026-12-31
html_url: https://yaohehe.github.io/2026-12-31-2026-usb-to-ttl-adapters-33v-logic-vcc-pin-and-rs--en.html
kind: affiliate
tags: [usb to ttl, serial adapter, ftdi]
has_affiliate_links: true
---

A USB-to-TTL adapter listing that says "3.3V / 5V selectable" is hiding three different numbers behind one label. The same 3.3V may describe the high level on TXD and RXD, the voltage the VCC pin feeds your board, or merely the supply the bridge chip accepts — three separate definitions in three separate datasheets. Buy the wrong cable and you either get garbled bytes or feed 5V into a 3.3V board. Our oscilloscope guide (10-16) and logic analyzer guide (11-03) treated UART as a signal to be decoded; this article answers the buyer's side only: what voltage your adapter's TXD actually swings to, how much current its VCC pin can deliver, and whether it has anything to do with the DB9 RS-232 port on the back of an instrument.

Every level, rate, current limit, pin name and price below comes from official datasheets and product pages from FTDI, Silicon Labs, WCH and TI, plus five [Amazon](https://www.amazon.com/?tag=techpassive-20) listings fetched on 2026-12-31. I did not probe any of these adapters on a bench oscilloscope; I actually compared the published numbers and the exact listing wording, and every place where the vendor is silent or the page blocks this machine is written into the evidence-boundary section. This article contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links; purchases through them may earn a commission and do not change any specification finding. Prices and stock are marked "as of publication".

*USB-to-TTL five-point check · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Separate the three numbers: logic level, VCC pin and protocol

**TXD and RXD logic level** is set by the chip's I/O supply pin, not by whatever voltage the cable is marketed as. FTDI's official FT232R page states that level converters are integrated on the UART and CBUS for interfacing to 5V down to 1.8V logic, with "True 5V / 3.3V / 2.8V / 1.8V CMOS drive output and TTL input". Table 3.5 of the FT232R datasheet adds that VCCIO accepts +1.8V to +5.25V: tie it to 3V3OUT and the outputs swing 3.3V, tie it to VCC and they swing 5V CMOS. The same chip therefore changes its TXD high level with a jumper.

**The VCC output pin** is a separate account. It powers the target board, so what matters is voltage and current limit, not logic level. FTDI's own TTL-232R-3V3 cable page lists "I/O Voltage: 3.3V" and "Max Power Output: +5V / 75mA" in the same block of specifications — a cable sold as 3.3V still brings out a 5V Vcc pin. WCH ties the two together on CH340: with a 5V supply, VCC goes to 5V and V3 gets a 0.1µF decoupling capacitor; with a 3.3V supply, V3 and VCC are joined at 3.3V and, in the datasheet's words, "the other circuit voltage which connected with CH340 cannot exceed 3.3V". So on CH340 the supply, the VCC pin and the TXD level move as a group, while on FT232R the logic level can be set independently.

**Protocol** is the third account and the one most often ignored. TI application report SLLA544, "RS-232 Frequently Asked Questions", defines valid RS-232 signals as +3V to +15V or −3V to −15V relative to common ground, with the driver outputting Logic 0 between +5V and +15V and Logic 1 between −5V and −15V; the receiver recognises ±3V to ±15V. That is a high, inverted signal. TTL UART is positive logic between 0V and 3.3V or 5V, so the two cannot be wired together directly. WCH's CH340 datasheet says the same thing from the other side: "Through external level conversion chip provide further RS232, RS485, RS422 interface". FTDI quantifies the gap on one chip: on its FT232R page, data rates run from 300 baud to 3 megabaud at TTL, RS422 and RS485 levels, but only 300 baud to 1 megabaud at RS232 levels. Same silicon, one protocol change, one third of the baud ceiling.

## ⏳ TL;DR: one adapter per number

- **Your target could be 1.8V, 2.5V, 3.3V or 5V and you want one cable to cover all four**: DSD TECH SH-U09C5 ($14.49 as of publication). Its spec block lists both logic level and VCC as 1.8V / 2.5V / 3.3V / 5V, with VCC current limit of 500mA at 5V and 250mA at 3.3V; the drawbacks are a "FT232RL/FT232RNL" chip ambiguity and a package list that says 4-pin while a bullet says 6PIN.
- **The board is definitely 3.3V logic and you want Type-C plus a 3Mbps ceiling**: DSD TECH SH-U09B3 ($9.99). CP2102N chip, spec block "Logic Level 3.3V", "Max. Baud Rate 3 Mbps"; the drawbacks are a 5V-only VCC claim in the bullets versus 5V / 3.3V in the spec block and Top highlights with no switching method, and two conflicting pin counts.
- **You only need to program a 5V STC or Arduino board and want the lowest price**: HiLetgo CP2102 module ($7.49). Listed as 300 bps to 1.5 Mbps with jumper wires; the drawbacks are a page that calls its header "TTL 5pin" and "TTL 6pin", a "5pins" list containing six names, and an OS list that stops at Windows 7 and Mac OS 9.
- **You need three adapters for batch flashing or a classroom kit**: CH340G three-pack ($9.59). WCH rates CH340 at 50bps to 2Mbps with 5V and 3.3V supply; the drawbacks are that the page never explains how to select the voltage or what the baud range is, and its OS list ends at Windows 10.
- **You are connecting a PLC, instrument or legacy DB9 port**: SABRENT CB-FTDI ($14.99). An FTDI-chip USB to RS-232 cable, 6 ft, with thumbscrews; the drawbacks are no baud rate and no output swing anywhere on the page, and it outputs inverted ±5V-class RS-232, which on a TTL header is not a mismatch but a possible repair bill.

Each of the five is unpacked below with real flaws; each ASIN appears once in its own product section, followed immediately by its official product images.

## Official spec comparison: five numbers, five denominators

| Model | Bridge chip | TXD / RXD logic level | VCC output pin | Listed baud ceiling | Connector | Price (as of publication) |
|---|---|---|---|---|---|---|
| DSD TECH SH-U09C5 | FTDI FT232RL/FT232RNL (page lists both) | 1.8 / 2.5 / 3.3 / 5V | 1.8–5V; limit 500mA at 5V, 250mA at 3.3V | 3 Mbps | USB-A to header pins | $14.49 |
| DSD TECH SH-U09B3 | Silicon Labs CP2102N | 3.3V (fixed) | 5V / 3.3V (switching not described) | 3 Mbps | USB Type-C to header pins | $9.99 |
| HiLetgo CP2102 | CP2102 (not CP2102N) | 3.3V and 5V (Top highlights wording) | 3.3V and 5V pins both brought out | 1.5 Mbps | USB-A to header pins | $7.49 |
| CH340G three-pack | WCH CH340G | Not stated; official: with 3.3V supply, attached circuitry must not exceed 3.3V | Not stated | Not stated; official 50bps–2Mbps | USB-A to module pins | $9.59 |
| SABRENT CB-FTDI | FTDI (model not stated) | Not applicable: inverted RS-232 ±5V class | Not applicable | Not stated | USB-A to DB9 female | $14.99 |

**How to read the table**: only SH-U09C5 states both logic level and VCC output as four settings and gives current limits for two of them; SH-U09B3 fixes logic at 3.3V while VCC is listed in two versions; HiLetgo and CH340G leave voltage information to listing wording; SABRENT is the only RS-232 product here and its numbers cannot be compared with a TTL adapter.

## DSD TECH SH-U09C5: four logic levels, VCC current limit halved at 3.3V

SH-U09C5 has the most detailed spec block of the five. The listing reads: Model SH-U09C5; Main Chip "FTDI FT232RL/FT232RNL"; Output VCC 1.8V/2.5V/3.3V/5V; TTL Level 1.8V/2.5V/3.3V/5V; USB interface 2.0; Maximum speed 3Mbps; Output current limiting 500mA(5V), 250mA(3.3V). Pin Definitions name eleven signals — CTS, RTS, RXD, TXD, GND, VCC, DSR, RI, DCD, DTR and RESET — plus PWR, TX and RX LEDs. Check that against FTDI: FT232R's VCCIO spans +1.8V to +5.25V and its UART drives true CMOS 5V / 3.3V / 2.8V / 1.8V, and 3 Mbps is exactly FT232RNL's ceiling at TTL and RS422/RS485 levels (RS-232 remains 1 Mbaud per FTDI). In other words the 3Mbps figure holds on the TTL side only; there is no RS-232 transceiver inside and the cable should not be pointed at a DB9 port.

**Real flaws**: first, **two chip names** — the spec block says "FT232RL/FT232RNL", one legacy and one current part (FTDI's catalogue marks FT232RL NRND and FT232RNL in production), and the page never says which one a given unit ships with. Second, **two wire counts** — the last bullet says "What You Get: SH-U09C5 USB to UART Adatper, 6PIN Cable" (typo in the original), while Package Contents says "1×USB-TTL Adapter,1×4-pin Dupont Cable,1×User Manual"; four or six leads is a matter of what arrives. Third, **current limits for two settings only** — VCC and TTL Level both list four settings, but the limit is given only for 5V and 3.3V, with nothing for 1.8V or 2.5V. Fourth, **eleven signal names against a 4/6-wire harness** — DSR, RI, DCD, DTR and RESET need your own jumper wires and may not be broken out on the bundled leads. Fifth, **no isolation** — neither the datasheet context nor the listing mentions isolation or back-power protection. The product page is [DSD TECH SH-U09C5 USB to TTL adapter](https://www.amazon.com/dp/B07WX2DSVB?tag=techpassive-20); the buy box showed $14.49 when fetched (as of publication).

*DSD TECH SH-U09C5 official product image main view · Image source: official product page / brand media*

*DSD TECH SH-U09C5 official product image detail 1 · Image source: official product page / brand media*

*DSD TECH SH-U09C5 official product image detail 2 · Image source: official product page / brand media*

*DSD TECH SH-U09C5 official product image detail 3 · Image source: official product page / brand media*

*DSD TECH SH-U09C5 official product image detail 4 · Image source: official product page / brand media*

*DSD TECH SH-U09C5 official product image detail 5 · Image source: official product page / brand media*

*DSD TECH SH-U09C5 official product image detail 6 · Image source: official product page / brand media*

*DSD TECH SH-U09C5 official product image detail 7 · Image source: official product page / brand media*

## DSD TECH SH-U09B3: logic fixed at 3.3V, VCC written as 5V or 3.3V

SH-U09B3 moves to a USB Type-C plug and a Silicon Labs CP2102N. Its spec block reads: Host Interface "USB Type-C Male (USB 2.0)"; Serial Interface "TTL UART"; **Logic Level 3.3V**; Output VCC 5V / 3.3V; Max. Baud Rate 3 Mbps; Pin Definition RXD, TXD, GND, VCC, CTS, RTS, DTR, DSR, RI, DCD; OS Compatibility Windows 7/8/10/11, Linux, Mac OS. The Silicon Labs CP2102N datasheet (Rev. 1.5) rates the UART at 300 baud to 3 Mbaud, the internal 3.3V regulator at 100mA maximum, and buffers at 512 bytes each way; VDD runs 3.0–3.6V, packages with a separate VIO pin accept 1.71V to VDD on it, and packages without a VIO pin tie VIO to VDD. That explains both facts: the logic level can only be 3.3V, and the VCC pin can still offer 5V, because logic follows VDD while VCC is a separate rail.

**Real flaws**: first, **three VCC statements on one page** — bullet two says "The pin interfaces are: VCC (5V), GND, TX, RX, CTS, RTS", the spec block says "Output VCC 5V / 3.3V", and Top highlights says "Supports both 5V and 3.3V output for flexibility"; with no jumper, pad or version note, there is no way to tell how 3.3V is selected. Second, **two pin counts** — six pins in the bullets, ten signals in the spec block, with no pinout diagram for DTR / DSR / RI / DCD. Third, **logic fixed at 3.3V** — for a 1.8V or 2.5V target it is less flexible than the four-level SH-U09C5. Fourth, **USB is still full speed 12Mbps** — 3Mbps is the UART-side ceiling of CP2102N, not USB bandwidth, and it still depends on the driver and the target's baud rate. Fifth, no isolation or surge protection is stated. The product page is [DSD TECH SH-U09B3 USB Type-C to TTL adapter](https://www.amazon.com/dp/B09KXT6W46?tag=techpassive-20); the buy box showed $9.99 when fetched (as of publication).

*DSD TECH SH-U09B3 official product image main view · Image source: official product page / brand media*

*DSD TECH SH-U09B3 official product image detail 1 · Image source: official product page / brand media*

*DSD TECH SH-U09B3 official product image detail 2 · Image source: official product page / brand media*

*DSD TECH SH-U09B3 official product image detail 3 · Image source: official product page / brand media*

*DSD TECH SH-U09B3 official product image detail 4 · Image source: official product page / brand media*

*DSD TECH SH-U09B3 official product image detail 5 · Image source: official product page / brand media*

*DSD TECH SH-U09B3 official product image detail 6 · Image source: official product page / brand media*

*DSD TECH SH-U09B3 official product image detail 7 · Image source: official product page / brand media*

## HiLetgo CP2102 module: the same page says 5pin once and 6pin once

HiLetgo is the cheapest ticket at $7.49: USB-A plug on one end, header pins and jumper wires on the other. The page's core numbers are 300 bps to 1.5 Mbps, a CP2102 chip, support for both 3.3V and 5V logic levels, and both 3.3V and 5V supply pins broken out alongside RST, TXD, RXD and GND. Note it says CP2102, not the CP2102N in the SH-U09B3 above: different chips, so 1.5 Mbps and 3 Mbps cannot be treated as interchangeable ceilings and a firmware update will not turn one into the other. For downloading STC code onto a 5V board or reading logs, the module is enough; before ordering, read the contradictions below.

**Real flaws**: first, **5pin and 6pin contradict each other** — bullet four reads "Standard USB type A male and TTL 5pin connector. 5pins for 3.3V, RST, TXD, RXD, GND & 5V", listing six names after the word "5pins", while description item 4 reads "TTL 6pin connector. 6pins for 3.3V, RST, TXD, RXD, GND & 5V". Second, **"all handshaking and modem interface signals" does not match the header** — description item 5 claims it, but the board only exposes RST, TX/RX and power, with no RTS, CTS, DTR or DSR; hardware flow control needs a board like the SH-U09B3 that lists RTS/CTS. Third, **a missing buffer number** — description item 7 reads "Byte receive buffer; 640 byte transmit buffer", with the receive size omitted. Fourth, **an ageing OS list** — the bullets stop at Windows 98SE through Windows 7, Mac OS 9, Mac OS X and Linux 2.40, with a note in the description pointing to a separate Silicon Labs CP210x universal driver download for Windows 10; Windows 11 and current macOS are not mentioned. Fifth, Top highlights says "Supports both 3.3V and 5V logic levels" without saying whether 3.3V logic comes from a jumper cap or from the 3.3V pin, so measure TXD's idle voltage with a multimeter before connecting a 3.3V board. The product page is [HiLetgo CP2102 USB to TTL module](https://www.amazon.com/dp/B00LODGRV8?tag=techpassive-20); the buy box showed $7.49 when fetched (as of publication).

*HiLetgo CP2102 module official product image main view · Image source: official product page / brand media*

*HiLetgo CP2102 module official product image detail 1 · Image source: official product page / brand media*

*HiLetgo CP2102 module official product image detail 2 · Image source: official product page / brand media*

*HiLetgo CP2102 module official product image detail 3 · Image source: official product page / brand media*

## CH340G three-pack: at 3.3V supply, attached circuitry must stay within 3.3V

The third pick is a three-pack of CH340G modules at roughly $3.20 each. The listing states a CH340G main chip, PWR / TXD / RXD LEDs, a module size of about 55mm × 16mm, 32/64-bit Windows 98 through Windows 10 support, and a stated use for STC microcontroller flashing and serial debugging. It gives no voltage or speed numbers at all, so WCH's datasheet has to supply them: CH340 is a hardware full-duplex UART with built-in buffers, supports 50bps to 2Mbps, runs from 5V or 3.3V, "Through external level conversion chip provide further RS232, RS485, RS422 interface", and the CH340G needs an external 12MHz crystal ("CH340G/CH340T/CH340R chips need to work with 12MHz clock signal supplied to XI pin"). On supply wiring WCH writes: at 5V, VCC takes 5V with a 0.1µF decoupling capacitor on V3; at 3.3V, V3 and VCC are joined at 3.3V and "the other circuit voltage which connected with CH340 cannot exceed 3.3V". For baud tolerance, WCH allows receive error of no less than 2% while CH340G transmit error stays under 0.3%.

**Real flaws**: first, **the voltage setting is not stated on the listing** — it says only "TTL serial communication", with no 3.3V/5V jumper note and no TXD level figure; per the WCH datasheet, whether TXD swings 5V or 3.3V depends on which VCC setting the board uses, so ask the seller or measure before wiring. Second, **zero baud numbers on the page** — the official range is 50bps to 2Mbps and the listing quotes none of it. Third, **RS-232 needs an extra transceiver** — WCH states CH340 itself is TTL UART only, so a DB9 RS-232 port needs external level conversion and TXD must not be wired straight to it. Fourth, **the OS list stops at Windows 10** — no Windows 11, macOS or Linux. Fifth, CH340G requires an external 12MHz crystal and the page does not say whether one is fitted on the module. Sixth, there is no isolation or back-power description (WCH's CH340K integrates three diodes against back-powering; this module is not the K version). The product page is [CH340G USB to TTL serial module three-pack](https://www.amazon.com/dp/B0H9LJ11VS?tag=techpassive-20); the buy box showed $9.59 when fetched (as of publication).

*CH340G serial module official product image main view · Image source: official product page / brand media*

*CH340G serial module official product image detail 1 · Image source: official product page / brand media*

*CH340G serial module official product image detail 2 · Image source: official product page / brand media*

*CH340G serial module official product image detail 3 · Image source: official product page / brand media*

*CH340G serial module official product image detail 4 · Image source: official product page / brand media*

## SABRENT CB-FTDI: a DB9 RS-232 cable that shares only the chip with TTL

SABRENT CB-FTDI is the only RS-232 product here: USB-A to a 9-pin DB9, 6 ft long, with thumbscrews and "genuine FTDI chipset" wording. The listing's figures are a 96-byte buffer each upstream and downstream, USB 1.1(0) and USB CDC v1.1 plus USB 2.0 compatibility, remote wake-up, system requirements of Mac OS 9.1 and above, Windows 98SE through Windows 10, Linux 2.4 and above, and a package containing the cable and a driver CD. It publishes neither a baud rate nor an RS-232 output swing. Those numbers come from FTDI: the US232R cable datasheet (Document FT_000151) lists a ±5V transmitter output swing into 3kΩ, a receiver input range of ±2.4V to ±25V, ±15kV HBM ESD on the RS-232 pins, and a DB9 port configured as DTE; FTDI's FT232R page lists 300 baud to 1 megabaud at RS-232 levels. TI's SLLA544 adds the standard definition: Logic 0 is +5V to +15V, Logic 1 is −5V to −15V, with receivers recognising ±3V to ±15V. Together these three official sources say the same thing: this cable outputs bipolar, ground-referenced, inverted voltages, not 0/3.3V.

**Real flaws**: first, **no baud rate and no swing on the page** — only buffer size and USB revisions, so the rate and voltage have to be reconstructed from FTDI datasheets. Second, **the OS list stops at Windows 10** — Windows 11 is absent, and "driverless installation" sits awkwardly beside a driver CD in the box. Third, **no signal LEDs** — the brand's LED version shown in the same page's carousel has TX/RX indicators; this one does not. Fourth, **the DB9 is wired as DTE** — per FTDI's datasheet, mating two DTE ports directly does not cross TX and RX, so a null-modem adapter or crossover cable is needed and the listing does not mention it. Fifth, **6 ft is the only length**, so longer runs need an extension. Sixth, it cannot connect to any TTL header without an RS-232-to-TTL level converter in between. The product page is [SABRENT CB-FTDI USB to RS-232 DB9 serial cable](https://www.amazon.com/dp/B006AA04K0?tag=techpassive-20); the buy box showed $14.99 when fetched (as of publication).

*SABRENT CB-FTDI official product image main view · Image source: official product page / brand media*

*SABRENT CB-FTDI official product image detail 1 · Image source: official product page / brand media*

*SABRENT CB-FTDI official product image detail 2 · Image source: official product page / brand media*

*SABRENT CB-FTDI official product image detail 3 · Image source: official product page / brand media*

*SABRENT CB-FTDI official product image detail 4 · Image source: official product page / brand media*

*SABRENT CB-FTDI official product image detail 5 · Image source: official product page / brand media*

*SABRENT CB-FTDI official product image detail 6 · Image source: official product page / brand media*

## Decision tree: branch on target level and connector

**Connector first, level second, speed third.** Write down three answers: header TTL or DB9; the idle TXD voltage to ground on your board; and the baud rate you actually need.

- **DB9 RS-232 (PLC, scale indicator, legacy industrial PC)** → only a cable with an RS-232 transceiver such as the **SABRENT CB-FTDI** applies; remember it is DTE and needs crossover wiring, and never point it at a TTL header.
- **TTL header feeding a 1.8V or 2.5V chip** → **DSD TECH SH-U09C5** selects directly among four levels; keep in mind that VCC is limited to 250mA at 3.3V, so add up the board's current before powering it from the adapter.
- **TTL header on a 3.3V ESP32 or STM32, with a preference for Type-C** → **DSD TECH SH-U09B3**, whose spec block states 3.3V logic; how the 3.3V output is chosen is not described, so confirm with the seller or use TX/RX/GND only and leave VCC unconnected.
- **TTL header for 5V STC or Arduino programming only** → **HiLetgo CP2102** or the **CH340G three-pack**; the first is cheaper for one and the second gives three at once. Measure TXD on both first, and remember WCH's rule that a CH340G on 3.3V supply must not see more than 3.3V on attached circuitry.
- **You need hardware flow control (RTS/CTS) or DTR auto-reset** → prefer SH-U09B3 or SH-U09C5, whose spec blocks explicitly list RTS/CTS and DTR; the HiLetgo header exposes only RST, TX and RX.
- **You are unsure of the target voltage** → default to the four-level SH-U09C5, confirm TXD idle voltage with a multimeter, then wire; do not try the 5V setting on a 3.3V board. For the difference between a current limit and constant-voltage/constant-current behaviour, our [bench power supply guide 2026: watts, ripple, CV/CC](https://yaohehe.github.io/2026-10-22-bench-power-supply-guide-2026-watts-ripple-cvcc-en.html) breaks down CC/CV; to see the UART frame itself, read the [oscilloscope buying guide 2026: where 100 MHz stops](https://yaohehe.github.io/2026-10-16-oscilloscope-buying-guide-2026-where-100-mhz-stops-en.html) and [logic analyzer specs: the 16-channel sample rate cliff](https://yaohehe.github.io/2026-11-03-logic-analyzer-specs-the-16-channel-sample-rate-cl-en.html).

## Documented conflicts and evidence boundaries

Six official conflicts or page contradictions are directly verifiable from this round:

1. **One FT232R, two baud ceilings**: FTDI's FT232R page states 300 baud to 3 megabaud at RS422/RS485 and TTL levels, and 300 baud to 1 megabaud at RS232; the SH-U09C5 listing quotes 3Mbps without noting it is the TTL-side figure.

2. **SH-U09C5 chip and wire count**: the spec block lists "FT232RL/FT232RNL" side by side; Package Contents says "4-pin Dupont Cable" while a bullet says "6PIN Cable".

3. **SH-U09B3 VCC and pins**: bullets say "VCC (5V)", spec block says "Output VCC 5V / 3.3V", Top highlights says "Supports both 5V and 3.3V output"; pins are six in one place and ten in another.

4. **HiLetgo 5pin versus 6pin**: a bullet reads "TTL 5pin connector. 5pins for 3.3V, RST, TXD, RXD, GND & 5V" while the description reads "TTL 6pin connector. 6pins for…", and the claim of all handshaking signals meets a header with no RTS/CTS.

5. **CH340's "3.3V" is both supply and level**: WCH joins V3 and VCC at 3.3V and forbids attached circuitry above 3.3V, so the 3.3V setting caps the logic swing as well as the rail; the same datasheet requires external level conversion for RS232, RS485 and RS422.

6. **RS-232 is not 0/3.3V**: TI SLLA544 defines Logic 0 as +5V to +15V and Logic 1 as −5V to −15V; FTDI's US232R datasheet lists a ±5V transmitter swing and ±2.4V to ±25V receiver range. Two independent official sources agree.

Evidence boundaries: no adapter in this round was wired to hardware or a bench oscilloscope, so every level, current limit, rate and baud tolerance is datasheet or listing text. Several FTDI English pages (product page and PDFs on ftdichip.com) returned 403 from this machine, so FT232R figures were checked against FTDI's official Chinese mirror (ftdichip.cn, HTTP 200) and indexed text of FTDI's official PDFs. Silicon Labs' datasheet PDF also returned 403 directly; CP2102N's 3 Mbaud, VDD 3.0–3.6V, VIO 1.71V to VDD and 100mA 3.3V regulator figures come from the official datasheet text. TI SLLA544 and the WCH CH340 datasheet (Version 2C) were downloaded and parsed page by page from HTTP 200 sources. Prices and availability are buy-box figures captured on 2026-12-31 and marked "as of publication". Sources: ftdichip.cn (FT232R page), ftdichip.com (TTL-232R-3V3 and US232R datasheets), silabs.com (CP2102N datasheet Rev. 1.5), wch.cn and the CH340 datasheet Version 2C, ti.com (SLLA544), and five amazon.com listings, as of 2026-12-31.

## FAQ

**Q: If a 3.3V board touches a 5V USB-to-TTL adapter, will it definitely burn?**

**A**: It cannot be promised safe, and it is not a bet worth taking. Damage depends on whether the target's I/O is 5V tolerant, but WCH's official wording for CH340G on a 3.3V supply is that attached circuitry "cannot exceed 3.3V", and FT232R's TXD level follows VCCIO. Choosing the four-level SH-U09C5 set to 3.3V, or the fixed-3.3V-logic SH-U09B3, is safer than a resistor divider on a 5V line.

**Q: Why does the same FT232R show 3Mbps and 1Mbps baud rates?**

**A**: Because the denominator is the protocol, not the chip. FTDI's FT232R page gives 300 baud to 3 megabaud at RS422/RS485 and TTL levels and 300 baud to 1 megabaud at RS232. TTL runs to 3M; after an RS-232 transceiver the ceiling drops to 1M. When a listing says only 3Mbps, check whether it sells a TTL cable or an RS-232 cable.

**Q: The VCC pin says 5V, so does that mean TXD is 5V too?**

**A**: No. SH-U09B3's spec block states both "Logic Level 3.3V" and "Output VCC 5V / 3.3V", so logic follows the chip's 3.3V rail while VCC is a separate supply rail. FTDI's own TTL-232R-3V3 cable is the same pattern: 3.3V UART signals alongside a Vcc pin rated +5V / 75mA. Read the "Logic Level" or "TTL Level" row for TXD, not the VCC row.

**Q: Can a CH340 module connect straight to a DB9 RS-232 port?**

**A**: No. WCH states that CH340 provides RS232, RS485 and RS422 "through external level conversion chip"; the chip itself outputs TTL UART only. TI SLLA544 defines RS-232 as inverted +5V to +15V / −5V to −15V. Wiring CH340 TXD directly to a DB9 RX pin either fails to communicate or stresses the transceiver.

**Q: If a listing says 3.3V / 5V selectable, must VCC also be set to 3.3V for a 3.3V board?**

**A**: Those are different things. VCC output is the supply for your board, so read the spec block for voltage and current limit (SH-U09C5, for example, gives 500mA at 5V and 250mA at 3.3V). TXD/RXD level is the "TTL Level" or "Logic Level" row. With only TX, RX and GND connected and VCC left open, only the logic level matters; once VCC is connected, calculate both voltage and current.

## Related reading and conclusion

- [Oscilloscope Buying Guide 2026: Where 100 MHz Stops](https://yaohehe.github.io/2026-10-16-oscilloscope-buying-guide-2026-where-100-mhz-stops-en.html)
- [Logic Analyzer Specs: The 16-Channel Sample Rate Cliff](https://yaohehe.github.io/2026-11-03-logic-analyzer-specs-the-16-channel-sample-rate-cl-en.html)
- [Bench Power Supply Guide 2026: Watts, Ripple, CV/CC](https://yaohehe.github.io/2026-10-22-bench-power-supply-guide-2026-watts-ripple-cvcc-en.html)

There is no single USB-to-TTL cable that satisfies every board, only three accounts that must each match: the TXD/RXD logic level, the VCC pin's voltage and current limit, and the protocol boundary between TTL and RS-232. Before ordering, put the listing's spec block, the bridge chip's datasheet and your target board's voltage side by side and tick them off one by one. When a page says "selectable" without saying how to select it, treat that as a blank to confirm with the seller rather than a feature that adapts by itself.
