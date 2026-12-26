---
title: "SaaS Pricing: The Four Scopes Behind a Per-User Price"
lang: en
slug: 2026-12-03-saas-pricing-the-four-scopes-behind-a-per-user-pri-en
published: 2026-12-03
html_url: https://yaohehe.github.io/2026-12-03-saas-pricing-the-four-scopes-behind-a-per-user-pri-en.html
kind: technical
tags: [saas-pricing, subscription-billing, developer-tools]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-03-saas-per-user.html
---

Anyone who keeps a subscription cost sheet eventually hits the same wall. The price tag says $10 per user/mo, billed annually. You multiply by twelve and get 120, multiply by headcount and get a budget, and at the end of the quarter the invoice is neither a multiple of 120 nor anything you can reconstruct from headcount.

The arithmetic is not the problem. The line contains four independent parameters and the page sets exactly one of them in large type. I actually pulled six official pricing pages on 2026-12-03 (Figma, Sketch, Obsidian, CleanShot, TailGrids, Master.dev) and split every price into period, base, seat and eligibility. Get any one of the four wrong and the budget breaks quietly: no error, just an invoice that does not reconcile.

None of the links here are affiliate links and no product is recommended. Every number is quoted from the page as fetched that day; prices move, the checks do not.

*Four steps per pricing page · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## One $10, two billing shapes

CleanShot fits two products into one price table. On the left, CleanShot Basic $35, then Pay once, use forever, then One year of updates and 1 GB of storage. On the right, CleanShot Pro with a Yearly -17% / Monthly switch; with Yearly selected the tag reads $10 per user/mo, billed annually.

Three readings of that $10 are grammatically plausible. Only one is the invoice line:

- Ten dollars every month. Wrong: the tag ends with billed annually.
- Ten dollars a month, charged 120 once a year. Right, for exactly one person.
- Ten dollars per seat per month, 600 a year for five people. Right, and the visible tag never states a headcount.

The third reading is what gets charged. One word in that line decides it: per user. It is a unit of price and a scope at the same time.

## Scope one: the period — the unit is monthly, the money is annual

Sketch's Standard tier reads $12 Monthly / per Editor, billed yearly, and lower on the same page $12 per editor/month, billed yearly. The unit is a month, the cycle is a year, and one seat costs 144 a year. Both words sit in one sentence and grammar alone decides which modifies which.

Obsidian places the two periods side by side, which makes the trap visible: Sync is $4 USD Per user, per month, billed annually against $5 USD Per user, per month, billed monthly; Publish is $8 USD Per site, per month, billed annually against $10 USD Per site, per month, billed monthly.

The gap between 4 and 5 can be stated as two percentages: annual saves 20%, monthly costs 25% more. Same two numbers, two answers, depending on which you put in the denominator. A quote will not tell you which one it chose.

Figma pushes this to its limit. Its pricing FAQ says that on an annual Professional plan, seats added mid-term get billed differently: Figma charges you a separate monthly subscription for those seats at the monthly price. One annual contract can therefore hold both annual-priced and monthly-priced seats, and the blended rate depends on when you hired.

The check: read the word after billed, then check whether the unit is a month. Only then does multiplying by twelve mean anything.

## Scope two: the base — the denominator never sits next to the percent sign

CleanShot hangs -17% on Yearly. Against what? With Yearly selected the page shows $10 and hides the monthly price. Reverse it: 10 / (1 - 0.17) = 12.05, close to a $12 monthly tag, and 10 / 12 = 0.833, or 16.7%. So -17% is 16.7% rounded up into a label. The derivation agrees with itself, but it is still a derivation and not page copy.

TailGrids is blunter. The header runs Black Friday Deal, then Get 50% OFF All-Access plans with this coupon at checkout, coupon BLFCM2026. The two tiers actually read $455 struck through with $199 payable, and $599 struck through with $349 payable. That is 56.26% and 41.74%. The 50% is a campaign label, not the rate on either tier, and none of the three numbers equals 50.

Master.dev changes the base entirely: Save 37% over individual plans with 10 team members or more. The denominator is the single-user plan, not list price. The same sentence carries a second scope: ten seats minimum.

The check: find the denominator behind every percent. If the page does not print it, derive it and label that cell as derived rather than mixing it into a column of quoted values.

## Scope three: the seat — per user, per editor and per site are not the same person

Obsidian uses two kinds of per on one page: Sync is per user, Publish is per site. A site with ten people behind it counts once for Publish and ten times for Sync, and the two rows sit next to each other.

Figma prints three seats and three prices inside a single tier: Full seat $16/mo, Dev seat $12/mo, Collab seat $3/mo, each with its own AI credit allowance. Organization and Enterprise carry Billed annually on the tag, with Full seats at $55/mo and $90/mo. The sentence we have eight people does not produce a multiplicand in Figma until you say how many of the eight edit and how many only look.

TailGrids sells outright licences: one user at $199, five users at $349. Per seat that is $199 versus $69.80, so the team tier is 64.9% cheaper per seat. Note the direction: its headline discount, 41.74%, is smaller than the single-user tier's 56.26%, while the per-seat price is lower. Sorting by discount size picks the wrong tier.

Sketch's Mac-only licence is $120 per seat, not per person per month, and it excludes collaboration, sharing and online preview.

The check: convert everything to cost per seat per year before ranking. Rank before converting and the ranking is fiction.

## Scope four: eligibility — the discount lives in the terms, not on the tag

Obsidian's FAQ reads: Students, faculty members, and nonprofit employees are eligible for a 40% discount on Obsidian Sync and Publish. We do not offer any other discounts or promotions. Two sentences, two scopes: the discount reaches two add-on services only, a commercial licence is outside it, and the page states there is nothing else to find.

Sketch's nonprofit discount is 50%, with a narrower object: either a yearly Standard subscription or a Mac-only license purchase. Monthly Standard is out, Professional is out. On paper 50% looks more generous than Obsidian's 40%; the surface it applies to is far smaller.

CleanShot lists two eligibility rules at two rates on one page: 30% for students with a school address, 20% for existing PixelSnap 2 customers. Neither appears in the price table.

Sketch carries a third kind of restriction that is not a discount at all: From 15 July 2026, we can no longer support direct purchases from customers in India. Same URL, and one region cannot take the same purchase path.

The check: the subject in front of a discount matters more than the number behind it. Who, which tier, which period — all three have to be present.

## Multiply the four scopes: the three-year ranking flips

Fix the four scopes to one baseline and price CleanShot's two shapes. Basic is $35 once, includes one year of updates, then Optional renewal at $19 per year. Pro is $10 per seat per month billed annually, so 120 per person per year.

| Horizon | Pro subscription | Basic licence plus renewals | Ratio |
|---|---|---|---|
| 1 year | 120 | 35 | 3.43x |
| 3 years | 360 | 73 | 4.93x |
| 5 years | 600 | 111 | 5.41x |

The ratio widens with time, which makes the licence look like a free win. It is not the same tier. Pro adds unlimited cloud storage, custom branding and team features (central management, SSO, SCIM), and those rows exist only in the subscription column. The 287 dollars saved over three years buys a different product.

Sketch follows the same pattern: Standard is 144 a year, the Mac-only licence is 120 with one year of updates and Yours to keep, forever. The licence is 16.7% cheaper in year one, 312 cheaper by year three, and collaboration only exists on the subscription side.

Obsidian's gap is much smaller: 48 a year billed annually against 60 billed monthly, 36 over three years, from the same company and the same product.

Figma cannot be computed at all here. An annual contract plus mid-term seats produces a mix of annual-priced and monthly-priced seats, and the monthly price is not shown in the annual view. That is not a calculation error; the number is absent from the page. The correct move is to ask sales, not to multiply the annual price by headcount and call it a budget.

The conclusion: ranking tiers by their headline discount does not produce an order. Fix seats, period and eligibility to one baseline first, in that order — headcount and roles, then term, then eligibility — and only then compare percentages.

## Five real failures while fetching these pages

These are from this run, quoted verbatim, with the fix.

First, master.dev/pricing returned 404 with the body 404 - This page is lost :(. The price sits in a homepage bullet, the 37% line. Fix: fetch the homepage first and search within it for Save and off; do not assume a dedicated pricing page exists.

Second, certificates.dev/pricing also returned 404, body Page not found: /pricing. Pricing had been folded into the homepage.

Third, the namecheap homepage returned 403 with a 5,653-byte body whose text is a single line: Just a moment... Enable JavaScript and cookies to continue. That is a CDN challenge, not a missing page. Fix: once you see that line, stop retrying the same path; retries deepen the block.

Fourth, scrimba.com/pricing returned 200 with 8,093 bytes, and the extracted text was one line: Scrimba Pricing: Free and Pro Plans. The prices are rendered client-side, so the page has prices and the HTML does not. Fix: decide whether a page has a price by looking for digits in the extracted text, never by status code.

Fifth, and the only silent one: TailGrids splits its prices into single-character nodes, so $455 appears in the source as $ 4 5 5. A dollar-sign-plus-digits regex matches the 4 first, turning 455 into 4 — off by a factor of 113, with no exception, a clean log, and a tidy table. Fix: strip tags and collapse whitespace first, or widen the pattern to allow spaces and strip them after.

All five share one shape: the failure lives between I think I fetched it and I did fetch it. For the response and parsing layers, the same discipline appears in [seven silent rewrites in urllib.parse](https://yaohehe.github.io/2026-11-28-seven-silent-url-rewrites-in-urllibparse-en.html) and in [Cache-Control and ETag defaults](https://yaohehe.github.io/2026-11-17-http-cache-control-and-etag-eight-silent-defaults-en.html). For the assertion layer, [what JSON Schema does not check](https://yaohehe.github.io/2026-11-19-json-schema-validation-eight-passes-that-prove-not-en.html) makes the same point: assert the shape, then argue about the number.

## A checklist you can reuse

- What the tag multiplies by: one, twelve, or the seat count
- Whether billed is followed by annually or monthly, and whether the unit is a month
- Where the percent's denominator lives; derive it and label it as derived if absent
- Whether per is followed by user, editor, seat or site
- The subject of the discount: who, which tier, which period
- Whether a renewal price is printed, or only contact sales
- The fetch date, and whether the page reprices by region
- Whether the conclusion is already per seat per year

The first four decide whether the arithmetic is right. The last four decide whether the result still holds next quarter.

## FAQ

**Q: Is annual billing always cheaper than monthly?** A: Usually by around 20%, and Obsidian shows the same ratio on both products (4 against 5, 8 against 10). But seats added mid-term on an annual contract may be billed at the monthly price, which Figma states outright, so the blended rate needs its own calculation.

**Q: Does lifetime mean lifetime updates?** A: No. TailGrids writes Lifetime Access and Free Updates, which is updates forever. Sketch's Mac-only licence writes includes one year of updates alongside Yours to keep, forever, which is one year of updates and permanent use. The two sentences sound alike and promise different things.

**Q: Why does one product show different prices on two pages?** A: Three usual causes, all of which can hold at once under one brand: region (Sketch has stopped direct sales in India), seat type (Figma prices three seats three ways), and discount eligibility (students, nonprofits). Rule those out before assuming a scraping error.

**Q: The team tier is cheaper per person, so why is its headline discount smaller?** A: Because each tier's discount is measured against its own list price, while cost per seat crosses tiers. TailGrids at 41.74% and 56.26% is exactly that case: smaller discount, lower unit price.

## Closing

The four scopes are one question: which segment does this sentence act on. Prices move — most of the numbers quoted here for December 2026 will be gone next year — but period, base, seat and eligibility will not. Next time a line says $10, fill those four blanks before you multiply.
