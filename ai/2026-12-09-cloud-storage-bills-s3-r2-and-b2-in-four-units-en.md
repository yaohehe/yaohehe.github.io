---
title: "Cloud storage bills: S3, R2 and B2 in four units"
lang: en
slug: 2026-12-09-cloud-storage-bills-s3-r2-and-b2-in-four-units-en
published: 2026-12-09
html_url: https://yaohehe.github.io/2026-12-09-cloud-storage-bills-s3-r2-and-b2-in-four-units-en.html
kind: technical
tags: [cloud storage, object storage, S3]
has_affiliate_links: false
---

Every object storage vendor puts one friendly number on its front page: a few cents per gigabyte per month. The number that actually decides your invoice is not that one. It is four units: how usage becomes a GB-month, whether deleting data stops the meter, how many bytes a small object is billed as, and whether moving data out costs anything.

I pulled the official rate cards for AWS S3 in us-east-1, Cloudflare R2 and Backblaze B2, then ran the same workload through all three. The result is counterintuitive in both directions. Moving 1 TiB of cold data into Standard-IA does cut the storage line by 45.7%. But if that 1 TiB is one million 10 KB objects, IA costs 6.96 times more than Standard. All of the difference comes from the four units below.

No affiliate links here. Every rate comes from the vendors' own pricing pages and from the AWS Price List API, fetched on 2026-12-09. The dollar amounts are my own arithmetic on those published rates, not screenshots of a real invoice, and they exclude tax, discounts and credits.

*Six checks behind a storage bill · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## First: the table on the pricing page often is not fetchable

This is not a joke. The S3 storage rate table is rendered by a Region selector. In the static HTML there are no dollar-per-GB figures at all. What the page text does contain is three kinds of hard terms: the 128 KB minimum billable object size, minimum storage durations of 30, 90 and 180 days, and the definition that 1 GB is 2 to the 30th bytes while 1 TB is 2 to the 40th bytes, i.e. 1024 GB.

To get the rates you need a different official door: the AWS Price List API. I fetched the us-east-1 offer file for AmazonS3. Its publicationDate is 2026-11-29T21:33:00Z, it holds 354 product entries, and the billing unit field literally reads TimedStorage-ByteHrs. Data transfer out is not in that file; it lives in the AWSDataTransfer offer (publicationDate 2026-11-19T10:58:41Z).

The us-east-1 rates that came out of it:

| Item | Official rate |
|---|---|
| S3 Standard storage, first 50 TB | $0.023 / GB-month |
| S3 Standard-IA storage | $0.0125 / GB-month |
| S3 One Zone-IA storage | $0.01 / GB-month |
| S3 Glacier Instant Retrieval | $0.004 / GB-month |
| S3 Glacier Flexible Retrieval | $0.0036 / GB-month |
| Standard requests | PUT $0.005 per 1k; GET $0.004 per 10k |
| Standard-IA requests | PUT $0.01 per 1k; GET $0.01 per 10k |
| Data transfer out | $0.09 / GB for the first 10 TB, plus 100 GB per month free across all AWS services |

One detail in that table is worth memorising: TimedStorage-ByteHrs means byte-hours. AWS accumulates them continuously and never rounds up. R2 rounds up. The same phrase, two different algorithms.

## TL;DR

- GB-month is an averaged unit of usage, not a monthly rent. R2 defines it as the average of each day's peak storage over a 30-day period; 1 GB for 5 days plus 3 GB for 25 days equals 2.66 GB-month
- R2 rounds billable usage up to the next whole GB-month. 1.1 GB-month is billed as 2. At the new rate of $0.0185 that turns $0.02035 into $0.037, an 81.8% overpay; at 1.01 GB-month the overpay is 98.0%
- Minimum storage duration keeps charging after deletion. It is 30 days for Standard-IA and R2 IA, 90 days for Glacier IR and Glacier Flexible, 180 days for Deep Archive. 100 GB stored for 5 days and deleted is billed 6.0x on IA and 18.0x on Glacier IR
- The 128 KB minimum billable object size inverts the unit price. One million 10 KB objects occupy 9.537 GiB but are billed as 122.07 GiB on IA, a 12.80x inflation. IA's rate is only 1.84x cheaper, so the monthly bill ends up 6.96x higher
- Egress is where the three vendors diverge most. At 1 TiB out per month, S3 charges $83.16 after the 100 GB free allowance, while R2 and B2 charge $0 for the same scenario
- Their terabytes are not the same terabyte. AWS states 1 TB equals 1024 GB; B2's own two official figures imply 1000 GB per TB, a 2.40% gap

## Unit 1: GB-month is computed, not posted

Start with R2's own example, because it separates three ideas that people constantly merge: 1 GB held for the whole 30 days is 1 GB-month; 3 GB held for 30 days is 3 GB-month; 1 GB for 5 days followed by 3 GB for 25 days is 1 times 5/30 plus 3 times 25/30, which is 2.66 GB-month.

So GB-month is the integral of bytes times time, measured in one gigabyte held for one month. Partial months are prorated rather than rounded to a month. In Python it is one line:

```
gb_month = sum(size_gb * days / 30 for size_gb, days in daily_peaks)
```

R2 adds a rule of its own on top: billable usage is rounded up to the next billing unit. The doc's example is 1.1 GB-month being billed as 2 GB-month, and the same applies to operation counts, where 1,000,001 requests are billed as 2,000,000. I ran the numbers at the new $0.0185 rate, and the effect on small projects is bigger than intuition suggests:

| Actual usage | Billed usage | Pay (true) | Pay (rounded) | Overpay |
|---|---|---|---|---|
| 0.9 GB-month | 1 | $0.01665 | $0.01850 | +11.1% |
| 1.01 GB-month | 2 | $0.01869 | $0.03700 | +98.0% |
| 1.1 GB-month | 2 | $0.02035 | $0.03700 | +81.8% |
| 2.0 GB-month | 2 | $0.03700 | $0.03700 | 0% |

For a hobby project whose bill is a few dozen cents, that gap is noise. But if you resell storage at "per GB per month" and a customer's usage lands between 1.0 and 1.1, your cost is twice your quote. That is where the linear instinct of "price times quantity" breaks on a step function.

AWS does not round, but its own tiers are cumulative in GB-month: $0.023 for the first 50 TB of Standard, then $0.022 and $0.021 for the next bands. So "1 TiB for a year is 1024 times 0.023 times 12, or $282.62" is only true inside that first band.

## Unit 2: deleting the object does not stop the meter

All three vendors impose a minimum storage duration, but only AWS spreads the numbers across a single comparison table, and you have to read the docs to see the whole picture. The S3 storage class table lists 30 days for Standard-IA and One Zone-IA, 90 days for Glacier Instant Retrieval and Glacier Flexible Retrieval, and 180 days for Glacier Deep Archive. The pricing page spells out the mechanism: objects deleted, overwritten or transitioned before the minimum duration incur the normal storage charge plus a prorated charge for the remainder of that minimum.

R2 is blunter about it. Infrequent Access carries a 30-day minimum, and its own example stores 1,000 objects of 1 GB for 5 days and then deletes them: the billable quantity is 1,000 GB-month, not the 167 GB-month that a 5/30 proration would give. I recomputed 1000 times 5 divided by 30 and got 166.67, which matches the doc's 167, so it is not a typo. It is the minimum duration doing its job.

Put that into a concrete scenario: 100 GB written to a cold tier, discovered to be in the wrong place after 5 days, deleted.

| Storage class | Prorated for 5 days | Billed | Charge | Multiple |
|---|---|---|---|---|
| S3 Standard-IA | 16.67 GB-month | 100 GB-month | $1.25 instead of $0.2083 | 6.0x |
| R2 Infrequent Access | 16.67 GB-month | 100 GB-month | $1.00 instead of $0.1667 | 6.0x |
| S3 Glacier Instant Retrieval | 16.67 GB-month | 300 GB-month | $1.20 instead of $0.0667 | 18.0x |

This is where lifecycle rules bite. A rule that moves anything untouched for 90 days to Glacier looks like pure savings, right up to the first bulk overwrite or the first accidental deletion you restore. Then that batch is billed for 90 days. A cold tier is not cheap storage; it is cheap storage with a lock-in period.

## Unit 3: the 128 KB floor is what inverts the price

This is the unit people skip, and it is the one that can flip a decision.

The S3 pricing page states it plainly: Standard-IA and One Zone-IA have a minimum billable object size of 128 KB, and smaller objects are charged for 128 KB at the class rate. Glacier Instant Retrieval carries the same floor. You can see it in the price list too: next to TimedStorage-SIA-ByteHrs there is a TimedStorage-SIA-SmObjects entry at exactly the same $0.0125, reserved for small objects.

Run the arithmetic on one million 10 KB files:

- Actual data: 1000000 times 10240 bytes, or 9.537 GiB
- Billed on IA: 1000000 times 128 KB, or 122.07 GiB
- Inflation: 12.80x

The rates differ by only 1.84x (0.023 divided by 0.0125), while the billed volume grows 12.80x. The net effect is a bill 6.96x higher:

| Item | S3 Standard | S3 Standard-IA |
|---|---|---|
| Monthly storage at billed volume | $0.2193 | $1.5259 |
| First-month PUT at 1M writes | $5.00 | $10.00 |
| First-month total | $5.22 | $11.53 |

Note the second row: IA's PUT is twice Standard's ($0.01 against $0.005 per 1k) and its GET is 2.5x ($0.01 against $0.004 per 10k). For small objects written often, storage, requests and volume inflation all move the wrong way at once.

IA pays off only when three conditions hold together: objects far larger than 128 KB, retention far longer than 30 days, and reads far rarer than a monthly access. Drop any one and another term eats the saving.

## Unit 4: egress is where the three vendors diverge most

AWS charges $0.09 per GB out to the internet for the first 10 TB, with a separate 100 GB per month free allowance aggregated across all AWS services and regions. The page also lists what is free: data in from the internet, transfers between buckets in the same region, transfers to other AWS services in the same region, and transfers to CloudFront.

R2 states it directly: there are no charges for egress for any storage class. That is the whole pitch.

B2 gives free egress equal to three times your average stored data each month, then $0.01 per GB, and notes that egress above that is still free through a set of CDN and compute partners.

Same scenario for all three: 1 TiB stored, fully downloaded once a month.

| Vendor | Egress charge | Per year |
|---|---|---|
| AWS S3 | (1024 minus 100) times $0.09, or $83.16 per month | $997.92 |
| Cloudflare R2 | $0 | $0 |
| Backblaze B2 | $0, inside the 3x allowance | $0 |

One boundary is easy to miss: egress is not only what your users download. Cross-region replication, cross-cloud sync and pulling backups back on premises all count. AWS does not charge for copying between buckets in the same region, but it does across regions. "Free egress" means something different at each vendor, so ask what the allowance is measured against: a multiple of stored data, a fixed global allowance, or no limit at all.

## All four units in one comparison

One workload: 1 TiB stored for 12 months, storage only, us-east-1 for AWS (B2 and R2 have no regions). By the AWS definition, 1 TiB is 1024 GB.

| Option | Per month | Per year | Note |
|---|---|---|---|
| S3 Standard | $23.55 | $282.62 | first 50 TB band |
| S3 Standard-IA | $12.80 | $153.60 | no retrieval fees; objects must be well above 128 KB |
| S3 Glacier Instant Retrieval | $4.10 | $49.15 | 90-day minimum; retrieval $0.01/GB extra |
| Cloudflare R2 Standard, current rate | $15.36 | $184.32 | egress free |
| Cloudflare R2 Standard, 2027 rate | $18.94 | $227.33 | from $0.0185 |
| Backblaze B2 at $6.95/TB | $6.95 | $83.40 | no minimum duration, no minimum object size |
| Backblaze B2 at $0.00695/GB | $7.12 | $85.40 | the same vendor's other official figure |

This is not a "cheapest wins" table, because every row carries constraints the others do not: minimum durations and retrieval fees on the AWS archive tiers, a round-up rule on R2, a 3x ceiling on B2's free egress. Replace 1 TiB with one million 10 KB objects and the first and third rows swap places, which is the 6.96x from the previous section.

The two B2 rows deserve a second look. The pricing page says $6.95 per TB per month. The API pricing page says $0.00695 per GB per month. If those described the same thing, 6.95 divided by 0.00695 would be 1024. It is 1000. And 6.95 divided by 1024 is $0.00679 per GB, which is neither. Two official documents from one company differ by 2.40%, or $2.00 per TiB per year. The deeper point is that "TB" has never been standardised in this industry: AWS writes 1024 explicitly, B2's page does not say.

## Three sentences that get misread

- "Per GB per month" tells you nothing until you ask about the billing period, the rounding rule and the minimum duration. R2 bills 1.1 GB-month as 2; AWS accumulates byte-hours with no rounding
- "Free egress" needs a basis. Unlimited at R2, three times stored data at B2, 100 GB per month globally plus $0.09 per GB at AWS
- "$6.95 per TB" needs a terabyte definition. B2's own two documents differ by 2.40%

## FAQ

**Q: What is the actual difference between GB-month and "per GB per month"?**

It is an integral of usage rather than a rent. Half a month costs half a month, prorated by the days in that specific month. R2 adds a round-up on top; AWS accumulates byte-hours continuously with no rounding.

**Q: Why does moving cold data to IA cost more?**

Two floors and one multiplier. The 128 KB minimum billable size inflates small objects by more than an order of magnitude, the minimum duration bills short-lived data as 30 or 90 days, and IA's request prices are 2 to 2.5 times Standard's. Together they can reverse the direction entirely.

**Q: How long is R2's $0.015 still valid?**

Per the 2026-12-08 announcement: new or re-subscribed pay-as-you-go accounts pay $0.0185 from 2027-01-01; existing subscriptions keep $0.015 until 2027-03-15 and then move to $0.0185; contract customers keep their rates until renewal. All other rates are unchanged and egress stays free.

**Q: How often do these numbers change?**

Without warning. R2 announced its change on 2026-12-08 for 2027; the AWS offer file I used was published 2026-11-29. Any second-hand table can be a quarter or two behind, so check the publication date on the vendor's own file before you quote a figure.

## Scope and versions

- AWS rates: the Price List API offer files for AmazonS3 us-east-1 (publicationDate 2026-11-29T21:33:00Z) and AWSDataTransfer (publicationDate 2026-11-19T10:58:41Z), plus the wording on the S3 pricing page and the storage class documentation
- R2 rates and rules: the R2 pricing documentation (page marked last updated Dec 8, 2026) and the 2026-12-08 pricing changelog
- B2 rates and rules: the B2 pricing page and the API transaction pricing page, fetched 2026-12-09
- I did not open accounts with any of the three, so there is no real invoice to compare against. Every amount here is official rate times usage, excluding tax, contract discounts and credits beyond the free tiers. Region, exchange rate and contract pricing all change the result
- Treat the vendors' own pages as current as of the publish date

## Closing

The hard part of an object storage bill is not the multiplication. It is how the four units interact: how usage is converted, whether deletion stops the meter, how many bytes a small object counts as, and whether moving data out is free. Hold those four and any vendor's rate card becomes comparable in about three minutes.

Related on this site: the eight defaults behind ETag and Cache-Control decide how often your clients re-fetch, and that traffic shows up on this same bill, see [HTTP caching semantics](https://yaohehe.github.io/2026-11-17-http-cache-control-and-etag-eight-silent-defaults-en.html). If the spend spike comes from volumes rather than object storage, the order of checks in [Kubernetes PV leaks and Multi-Attach](https://yaohehe.github.io/2026-10-02-kubernetes-storage-post-mortem-pv-leaks-stuck-term-en.html) applies. Subscription pricing has the same family of trap in "per user per month", see [the four scopes behind a per-user price](https://yaohehe.github.io/2026-12-03-saas-pricing-the-four-scopes-behind-a-per-user-pri-en.html), and the upload side is covered by [multipart boundaries](https://yaohehe.github.io/2026-12-04-multipart-boundary-one-body-three-answers-en.html).
