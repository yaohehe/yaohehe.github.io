---
title: "48 MP and 50 MP Are Not the Same Sensor"
lang: en
slug: 2026-12-14-48-mp-and-50-mp-are-not-the-same-sensor-en
published: 2026-12-14
html_url: https://yaohehe.github.io/2026-12-14-48-mp-and-50-mp-are-not-the-same-sensor-en.html
kind: affiliate
tags: [webcams, spec sheet reading, Amazon buying guide]
has_affiliate_links: true
---

Five 4K webcams, five official spec sheets, and the same field written four different ways. Razer prints "3.7 MP Sensor". OBSBOT prints "1/2'' CMOS" on the Meet 2 and "1/1.5 inch" on the Tiny 2. Insta360 prints "1/1.3 inch" on the Link 2 Pro. Logitech's Brio 4K Business page has no sensor field at all. The names differ, the spread runs from $64.99 to $239.02, and every one of them lands in your cart as "a 4K webcam".

This is not a ranking. I read four official spec pages plus the product listings I pulled on 2026-12-14 and split the sensor row into three things you can actually check: what the inch fraction refers to, what a megapixel count lets you compute, and which row tells you the uncompressed ceiling. Prices are USD buybox figures from that date and move with stock. Where I could not get a number, it says "not retrieved" instead of a guess.

Disclosure: this post contains [Amazon](https://www.amazon.com/?tag=techpassive-20) affiliate links. Buying through them may earn this site a commission. It does not change what you pay, and it does not change the drawbacks listed below.

*Reading the sensor row in five steps · diagram drawn from this article*

## Four vendors, four ways of writing one field

| Model | Sensor, as printed | Uncompressed format, as printed | Interface, as printed |
|---|---|---|---|
| Razer Kiyo V2 X | 3.7 MP Sensor | YUY2 up to 480p 30 FPS | USB Type A (supporting USB 2.0) |
| OBSBOT Meet 2 | 1/2'' CMOS, 48 MP effective | YUV up to 640×480 | USB 2.0 |
| Insta360 Link 2 Pro | 1/1.3 inch | not retrieved | USB-C |
| OBSBOT Tiny 2 | 1/1.5 inch, 50 MP | uncompressed 1080p | USB 3.0 |
| Logitech Brio 4K Business | not printed | not printed | USB-A to USB-C cable |

Start with the third column. Two of these cameras say 4K in their marketing, and both of them stop at 480p when the stream is uncompressed. That is not a coincidence; the arithmetic in the fourth section explains it.

## TL;DR

- 🥇 **Budget pick**: Razer Kiyo V2 X, about $64.99 — 3.7 MP is exactly the 1440p pixel count, MJPEG to 1440p 60 FPS, uncompressed stops at 480p 30 FPS
- 🧩 **Smallest 4K**: OBSBOT Meet 2, about $99.00 — 48 MP on a 1/2 inch sensor, 40.5 g, but the data interface is USB 2.0
- 🔭 **Largest sensor area**: Insta360 Link 2 Pro, about $199.99 — 1/1.3 inch, physical gimbal
- 🎯 **Needs uncompressed video**: OBSBOT Tiny 2, about $229.00 — the official page promises uncompressed 1080p over USB 3.0
- 💡 **Needs three fields of view**: Logitech Brio 4K Business, about $239.02 — 65°, 78°, 90° presets plus 5x digital zoom, with the sensor row left blank

## An inch fraction is not a diagonal in millimetres

Only Razer prints both a focal length and a full-frame equivalent: **3.4 mm (25 mm for full-frame equivalent)**. Put those two numbers together and you can back out the sensor diagonal.

Full-frame diagonal is 43.267 mm. 25 ÷ 3.4 ≈ 7.35 is the crop factor, and 43.267 ÷ 7.35 ≈ **5.89 mm** is the diagonal scale of this sensor. Check it the other way: if a vendor labelled this sensor "1/2.8 inch" and you read that as a literal diagonal, 25.4 ÷ 2.8 = 9.07 mm, then the equivalent focal length would compute to 3.4 × 43.267 ÷ 9.07 ≈ 16.2 mm — while Razer prints 25 mm. **The fraction and the millimetres disagree by more than 1.5x, so the fraction is a format name, not a diagonal.**

Which means the only safe comparison is the denominator: 1/1.3 is larger than 1/1.5, and 1/1.5 is larger than 1/2. Smaller denominator, larger photosensitive area. Scaling the diagonal with the denominator, 1/1.5 against 1/2 comes to (2 ÷ 1.5)² ≈ **1.78x** the area, and 1/1.3 against 1/2 comes to (2 ÷ 1.3)² ≈ **2.37x**. Both are estimates, because none of the four vendors publishes a diagonal in millimetres and the error sits in that scaling assumption.

This is the same reading habit as the [portable monitor piece](https://yaohehe.github.io/2026-12-13-portable-monitor-specs-six-numbers-six-denominator-en.html): find the condition attached to each number before you compare any two of them.

## 480p is where both USB 2.0 cameras stop

Razer's spec page states it plainly: **MJPEG up to 1440p 30 FPS, 1080p 60 FPS; YUY2 up to 480p 30 FPS**. OBSBOT's Meet 2 page uses different wording and lands on the same number: MJPEG up to 3840×2160, YUV only **640×480** and 640×360.

Two independent vendors, one ceiling. The arithmetic shows why. YUY2 is 16 bits per pixel, uncompressed:

- 640×480 at 30 FPS: 640 × 480 × 2 × 30 = 18,432,000 bytes/s, about 18.4 MB/s or 147 Mbit/s
- 1080p at 60 FPS: 1920 × 1080 × 2 × 60 = 248,832,000 bytes/s, about 248.8 MB/s or 1.99 Gbit/s
- 4K at 30 FPS: 3840 × 2160 × 2 × 30 = 497,664,000 bytes/s, about 497.7 MB/s or 3.98 Gbit/s

USB 2.0 runs at 480 Mbit/s, or 60 MB/s in theory, and less in practice. An uncompressed 4K 30 stream is 497.7 MB/s, which is **8.3x** the theoretical USB 2.0 rate; 1080p 60 is still more than 4x over. So these two cameras are not withholding anything — the port cannot carry it. Every 4K and 1440p frame they produce leaves through MJPEG.

Now read the OBSBOT Tiny 2 line again: "USB 3.0 port, wider bandwidth, transmits 1080p without compression or re-encoding." That sells the interface, not the sensor. Uncompressed 1080p 60 is 248.8 MB/s, which fits inside USB 3.0 at 5 Gbit/s (about 625 MB/s theoretical), and that is why the sentence is true. The [webcam decision tree](https://yaohehe.github.io/2026-10-28-webcam-decision-tree-2026-4k-fov-usb-bandwidth-en.html) from October covered how bandwidth and 4K cancel each other out; this is the other half of that story — bandwidth also decides whether you can skip compression at all.

## 48 MP and 50 MP differ in per-pixel area

OBSBOT's own two cameras make the point. The Meet 2 spec sheet says 1/2'' CMOS with 48 MP effective. The Tiny 2 page says a 1/1.5 inch sensor with 50 MP.

Nearly the same pixel count, 1.78x the sensor area. Spread across the pixels: 1.78 × 48 ÷ 50 ≈ **1.71x** the area per pixel, or about 1.31x the linear pitch. Two cameras with almost the same number of pixels, where each pixel collects roughly 70% more light in one of them. That column does not exist on a spec sheet, and it is the one that decides low-light performance.

Then there is oversampling. 48 MP against the 8.29 MP of a 4K frame is **5.79x**: every output pixel is fed by 5.79 imaging pixels. That buys detail and noise-reduction headroom, not light. Compression happens in the ISP, after the photons are already collected.

Razer takes the other route: 3.7 MP. 2560 × 1440 = 3,686,400 pixels, exactly the 1440p output count, a ratio of **1.00x**. There is no oversampling headroom here — 1440p is all of it. The upside is that every pixel gets used; the downside is that any digital zoom has to interpolate.

One more field: OBSBOT prints ƒ/1.8 for the Meet 2. Razer prints focal length and equivalent focal length, no aperture. That value is **not retrieved** and I will not fill it in.

## Digital zoom is a crop, and 65° against 90° is 2.4x the area

Logitech prints three presets — **65°, 78°, 90° diagonal** — with 5x digital zoom. Digital zoom does not move glass; it crops and scales, so every step has to be measured in area.

tan(45°) = 1.000, tan(32.5°) ≈ 0.637. The 65° frame is 0.637² ≈ **40.6%** of the area of the 90° frame, so switching to 65° throws away about 59% of your picture before you zoom at all.

Stack 5x digital zoom on top of that: effective field of view becomes 2 × atan(0.637 ÷ 5) ≈ **14.5°**, and the pixels left over are 8.29 MP ÷ 25 ≈ **0.33 MP**. That is a far smaller number than the phrase "5x zoom" suggests.

The Meet 2 arithmetic works the same way with its printed 79.4° diagonal FOV and 4x digital zoom: 4x leaves about 2 × atan(tan(39.7°) ÷ 4) ≈ **23.4°**, and 48 MP ÷ 16 = **3 MP**. That is below its own 4K output, so 4x zoom on the Meet 2 is interpolation, plainly.

## Razer Kiyo V2 X: 3.7 MP is exactly 1440p (about $64.99)

The spec page prints all three numbers that matter: 3.7 MP sensor, 3.7 MP stills at 2560×1440, 80° field of view (configurable), 3.4 mm focal length (25 mm equivalent), auto and manual focus, and an HDR field that reads None. The product page is [here](https://www.amazon.com/dp/B0FNBLG4SD?tag=techpassive-20).

*Razer Kiyo V2 X main view official product image · Image source: official product page / brand media*

*Razer Kiyo V2 X detail 1 official product image · Image source: official product page / brand media*

*Razer Kiyo V2 X detail 2 official product image · Image source: official product page / brand media*

*Razer Kiyo V2 X detail 3 official product image · Image source: official product page / brand media*

*Razer Kiyo V2 X detail 4 official product image · Image source: official product page / brand media*

*Razer Kiyo V2 X detail 5 official product image · Image source: official product page / brand media*

*Razer Kiyo V2 X detail 6 official product image · Image source: official product page / brand media*

*Razer Kiyo V2 X detail 7 official product image · Image source: official product page / brand media*

*Razer Kiyo V2 X detail 8 official product image · Image source: official product page / brand media*

**Real drawbacks**: HDR is officially None, so backlit scenes are software's problem; the interface is USB 2.0, so 1440p runs on MJPEG and uncompressed tops out at 480p 30 FPS; 3.7 MP against 1440p is 1.00x, leaving zero crop headroom, which makes digital zoom interpolation; the spec page prints no aperture, so low-light behaviour has to be judged from sample footage.

## OBSBOT Meet 2: 48 MP inside a 1/2 inch sensor (about $99.00)

Official specs: 1/2'' CMOS, 48 MP effective, ƒ/1.8, up to 4K 30 FPS and 1080p 60 FPS, 79.4° diagonal FOV, 4x digital zoom, HDR, ISO 100–6400, shutter 1/6400 to 1/30 s, 40.5 g. The product page is [here](https://www.amazon.com/dp/B0D9W7J9SK?tag=techpassive-20).

*OBSBOT Meet 2 main view official product image · Image source: official product page / brand media*

*OBSBOT Meet 2 detail 1 official product image · Image source: official product page / brand media*

*OBSBOT Meet 2 detail 2 official product image · Image source: official product page / brand media*

*OBSBOT Meet 2 detail 3 official product image · Image source: official product page / brand media*

*OBSBOT Meet 2 detail 4 official product image · Image source: official product page / brand media*

*OBSBOT Meet 2 detail 5 official product image · Image source: official product page / brand media*

*OBSBOT Meet 2 detail 6 official product image · Image source: official product page / brand media*

*OBSBOT Meet 2 detail 7 official product image · Image source: official product page / brand media*

*OBSBOT Meet 2 detail 8 official product image · Image source: official product page / brand media*

**Real drawbacks**: the data interface is USB 2.0, so YUV exists only at 640×480 and every 4K frame goes out as MJPEG; the page footer notes that beauty and background effects at 4K want an RTX 2060 or better on Windows and an M1 or later on Mac — the compute floor is in the fine print, not the bullet points; what you buy here is size and a 1/2 inch light-collecting area, not bandwidth.

## Insta360 Link 2 Pro: 1/1.3 inch, the smallest denominator here (about $199.99)

The listing states a 1/1.3 inch sensor, 4K, a physical gimbal that follows you, beamforming dual mics, and software-simulated depth of field. The product page is [here](https://www.amazon.com/dp/B0G3T1QKWL?tag=techpassive-20).

*Insta360 Link 2 Pro main view official product image · Image source: official product page / brand media*

*Insta360 Link 2 Pro detail 1 official product image · Image source: official product page / brand media*

*Insta360 Link 2 Pro detail 2 official product image · Image source: official product page / brand media*

*Insta360 Link 2 Pro detail 3 official product image · Image source: official product page / brand media*

*Insta360 Link 2 Pro detail 4 official product image · Image source: official product page / brand media*

*Insta360 Link 2 Pro detail 5 official product image · Image source: official product page / brand media*

*Insta360 Link 2 Pro detail 6 official product image · Image source: official product page / brand media*

*Insta360 Link 2 Pro detail 7 official product image · Image source: official product page / brand media*

*Insta360 Link 2 Pro detail 8 official product image · Image source: official product page / brand media*

**Real drawbacks**: the official spec table was **not retrieved** this round — insta360.com product paths returned 404 and the store page carries no spec table in its static HTML — so resolution and format details come only from the listing; bokeh is a software effect, not optics; the gimbal needs power and software cooperation, and "plugs in" is not the same as "set up and working".

## OBSBOT Tiny 2: uncompressed 1080p, paid for by USB 3.0 (about $229.00)

The official page claims three things: a 1/1.5 inch CMOS, 50 MP, and a USB 3.0 port that carries 1080p without compression or re-encoding — plus dual native ISO, PixGain HDR, and 0.3 s all-pixel autofocus against the 1.1 s it measures on competing cameras. The product page is [here](https://www.amazon.com/dp/B0C3B6ZR1V?tag=techpassive-20).

*OBSBOT Tiny 2 main view official product image · Image source: official product page / brand media*

*OBSBOT Tiny 2 detail 1 official product image · Image source: official product page / brand media*

*OBSBOT Tiny 2 detail 2 official product image · Image source: official product page / brand media*

*OBSBOT Tiny 2 detail 3 official product image · Image source: official product page / brand media*

*OBSBOT Tiny 2 detail 4 official product image · Image source: official product page / brand media*

*OBSBOT Tiny 2 detail 5 official product image · Image source: official product page / brand media*

*OBSBOT Tiny 2 detail 6 official product image · Image source: official product page / brand media*

*OBSBOT Tiny 2 detail 7 official product image · Image source: official product page / brand media*

*OBSBOT Tiny 2 detail 8 official product image · Image source: official product page / brand media*

**Real drawbacks**: the listing itself says the camera "may get hot during use" — heat is officially normal here; voice control is documented as English and Chinese only; and 50 MP buys oversampling headroom, not bigger pixels, so expect low-light gains on the order of that 1.71x area ratio rather than anything proportional to the megapixel number.

## Logitech Brio 4K Business: the sensor row is blank (about $239.02)

The official page gives three field-of-view presets at 65°, 78° and 90° diagonal, 5x digital zoom, 4K 30 FPS, 1080p 60 FPS, 720p 90 FPS, RightLight 3 with HDR, autofocus, and infrared for Windows Hello. The product page is [here](https://www.amazon.com/dp/B0DCHD4BCR?tag=techpassive-20).

*Logitech Brio 4K Business main view official product image · Image source: official product page / brand media*

*Logitech Brio 4K Business detail 1 official product image · Image source: official product page / brand media*

*Logitech Brio 4K Business detail 2 official product image · Image source: official product page / brand media*

*Logitech Brio 4K Business detail 3 official product image · Image source: official product page / brand media*

*Logitech Brio 4K Business detail 4 official product image · Image source: official product page / brand media*

*Logitech Brio 4K Business detail 5 official product image · Image source: official product page / brand media*

**Real drawbacks**: I read that page end to end — there is no sensor field at all, no fraction and no megapixel count, so you are relying on teardown sources elsewhere; 5x digital zoom is a crop, and by the arithmetic above the 65° preset plus 5x leaves about 0.33 MP; the three presets are switches, not a zoom lens, so there is nothing between 78° and 90°; the price is the high end of this group while the output stops at 4K 30 FPS.

## Three branches

- Meetings only, decent desk light, budget first: Razer Kiyo V2 X. 1440p 60 over MJPEG is enough, and $64.99 is the low end of this group. If the light is the problem, read the [video call lighting piece](https://yaohehe.github.io/2026-10-11-video-call-lighting-what-the-mk2-switch-changes-en.html) — a lamp costs less than a sensor.
- Low light plus portability: OBSBOT Meet 2. 1/2 inch with ƒ/1.8 is the better light-collecting option of the two small bodies here, at the cost of USB 2.0 and a 40.5 g chassis to dissipate heat from.
- Feeding uncompressed frames to a recorder or streaming app: OBSBOT Tiny 2. USB 3.0 is the one route around MJPEG in this group, and $229.00 is what that route costs.
- Auto-framing, multiple camera positions, gimbal tracking: Insta360 Link 2 Pro, with the caveat that you should verify its spec table yourself first.

## Where the official numbers disagree

- Insta360: product paths on the official site returned 404 and the store page has no spec table in static HTML, so the sensor and resolution rest on the listing alone — labelled **not retrieved**.
- Logitech: the official page has no sensor size and no megapixel count anywhere, and I did not reconstruct one.
- Razer: the spec page prints focal length and equivalent focal length but no aperture. The 1.00x ratio between 3.7 MP and 1440p is my arithmetic, not Razer's copy.
- Inch-to-millimetre conversion: none of the four vendors prints a diagonal in millimetres. I derived 5.89 mm from Razer's 3.4 mm and 25 mm figures; the other ratios assume the diagonal scales with the denominator. Derived, not official.
- Prices: USD buybox on 2026-12-14, all five showed in stock. [Amazon](https://www.amazon.com/?tag=techpassive-20) prices move; check the page before ordering.

## FAQ

**Q: Which sensor is bigger, 1/2 inch or 1/1.5 inch?**

A: 1/1.5 inch, because the denominator is smaller. Scaling the diagonal with the denominator puts it at about 1.78x the area. But do not read the fraction as a diagonal in inches — back-solving from Razer's focal-length pair gives a diagonal in the 5.9 mm range.

**Q: Is 48 MP always sharper than 3.7 MP?**

A: No. 48 MP against 4K output is 5.79x oversampling, which helps detail and noise; 3.7 MP against 1440p is 1.00x, with no headroom. But 48 MP on a 1/2 inch sensor means each pixel is about 1.71x smaller in area than 50 MP on a 1/1.5 inch sensor, so low-light differences follow area, not pixel count.

**Q: Can a USB 2.0 webcam do 4K 60?**

A: Uncompressed 4K 60 is 3840 × 2160 × 2 × 60 ≈ 995 MB/s against USB 2.0's 60 MB/s theoretical — a 16x gap. MJPEG can carry 4K through it, but frame rate and image quality then depend on the encoder. None of the five cameras here claims 4K 60 over USB 2.0.

**Q: Is 5x digital zoom the same as a longer lens?**

A: No. It is a crop: the 65° preset plus 5x leaves about 14.5° of view and roughly 0.33 MP from a 4K frame. Getting closer without softening needs a larger sensor or better glass, not a bigger number.

## One last line

Read the sensor row for what it prints, then for what it leaves out: "3.7 MP" at least tells you whether there are enough pixels, "1/2 inch" only tells you relative size, and the camera that prints nothing expects you to fill the gap yourself.
