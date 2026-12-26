---
title: "powercfg Battery Report: Three Numbers That Look Wrong"
lang: en
slug: 2026-12-11-powercfg-battery-report-three-numbers-that-look-wr-en
published: 2026-12-11
html_url: https://yaohehe.github.io/2026-12-11-powercfg-battery-report-three-numbers-that-look-wr-en.html
kind: technical
tags: [powercfg, Windows, battery-health]
has_affiliate_links: false
---

My laptop, a Lenovo 21D1, is four years old and the battery has 38 cycles on it. I wanted to know how much capacity was left, so I ran powercfg /batteryreport. The report said full charge capacity 72,790 mWh against a design capacity of 71,000 mWh, which computes to 102.5% health. A four-year-old battery that is fresher than the factory spec is obviously wrong.

So I did not touch the script. I pulled the same moment three ways — the HTML report, the XML report, and WMI — labelled where every number came from, and re-tested each one. The numbers were all correct. My expectations about three of the fields were not. Here is what the same battery said at the same minute.

| Figure | HTML report | XML report | Win32_Battery |
|---|---|---|---|
| Design capacity | 71,000 mWh | DesignCapacity 71000 | blank |
| Full charge capacity | 62,770 mWh | FullChargeCapacity 62770 | blank |
| Cycle count | 38 | CycleCount 38 | no such property |
| Voltage | not shown | not shown | 17,009 (millivolts) |
| Runtime estimate | 4:43:30 (since OS install) | PT0S (last 11 rows) | 71,582,788 (minutes) |

One battery, one minute, three sets of conventions. This article takes apart the three places that look like bugs but are really measurement rules, plus one failure that exits with code 0.

*Six checks before trusting a battery number · diagram drawn from this article*

## False number one: a full charge capacity of 72,790 mWh, 2.5% above design

My XML contains 151 HistoryEntry rows, one per week from the week of 2022-11-21 through 2026-12-10. The first row already reads 72,790 mWh for FullChargeCapacity, which divided by the 71,000 mWh design capacity is 102.5%.

It is not an isolated record. 100 of the 151 weeks sit above the design capacity. Twenty-one of them are frozen at exactly 71,610 mWh, a clear plateau. Only after that does the curve turn down: 22 decreases, the largest a single-week drop of 2,719 mWh (the week of 2026-02-02, from 69,200 to 66,481). The most recent row is 62,770 mWh, or 88.4%.

The part that matters: a new battery reading above its nameplate is normal. The design capacity a vendor publishes is a guaranteed tier value, not a measured ceiling. Cells usually measure at or slightly above it after formation, and the full charge capacity the OS records is back-calculated from the voltage curve, so two or three percent over is unremarkable. Microsoft's own description of these two fields says to compare FullChargeCapacity against DesignCapacity to decide whether a battery needs replacement, and that a battery's end of life is typically when full charge falls below 80% of design. Nothing in the documentation says the curve must be monotonic, and nothing says it cannot exceed 100%.

Which leaves exactly one way to compute health: divide the last row's full charge capacity by the design capacity. Taking the maximum gives 102.5%. Taking an average gives a midpoint that never existed. Neither is "how much is left now".

That was my first mistake in substance: I treated a capacity history as a health timeline, saw 102.5%, assumed the parser was broken, and went back to rewrite the regex. The data was fine. The question was wrong.

## False number two: duration 1 and duration 7 give the same capacity history

The second suspect was the window. The official option reference says /duration days: "Specifies the number of days to analyze for the report." Read literally, duration 1 should give me one day and duration 7 should give me seven.

The two XML files I generated:

- duration 7: 94 UsageEntry rows, 151 HistoryEntry rows
- duration 1: 10 UsageEntry rows, 151 HistoryEntry rows

Not one capacity row disappeared, and both files start at 2022-11-21. What changed is the recent-usage section — the part the HTML report labels "Power states over the last 7 days" — 94 rows down to 10.

The reason is in another sentence on the same page: batteryreport produces a report "over the lifetime of the system", and the capacity section is headed "Charge capacity history of the system's batteries". duration trims recent usage and usage history; it does not trim the capacity history, because that history is the weekly whole-machine record and trimming it would defeat the point of watching degradation.

This changes one practical decision: to find out how much battery history a machine holds, do not look at duration, look at the HistoryEntry count and the first date. I initially reasoned about a 7-day window, treated 151 weeks as a 7-day sample, and nearly concluded the battery was losing 0.9% per week.

## False number three: the last eleven battery-life estimates are all PT0S

The third trap is quieter. Every HistoryEntry carries four duration fields — EstimatedDesignActiveTime, EstimatedFullChargeActiveTime, EstimatedDesignCsTime, EstimatedFullChargeCsTime — in ISO 8601 duration format.

Following habit, I read rows[-1] and got PT0S on all four, meaning a zero duration. rows[-5] was still PT0S. A count explained it: 83 of 151 rows are PT0S. The last row with a value covers the week of 2026-11-23 to 2026-11-30, where EstimatedFullChargeActiveTime is PT2H55M50S and EstimatedDesignActiveTime is PT3H18M57S. The eleven rows after it are all empty.

An empty value does not mean the battery is failing. It means that week had no long enough discharge sample to extrapolate from. This machine has mostly been on AC for the past two weeks, with no complete discharge cycle, so no estimate exists. The 4:43:30 in the HTML report is the "Since OS install" aggregate — every historical discharge pooled into one figure. XML has no aggregate node at all.

The correct parse walks backwards to the first non-PT0S row:

```
import xml.etree.ElementTree as ET

root = ET.parse("batt.xml").getroot()
rows = [e.attrib for e in root.iter("HistoryEntry")]
est = next(r for r in reversed(rows)
           if r["EstimatedFullChargeActiveTime"] not in ("PT0S", ""))
print(est["LocalStartDate"][:10], est["EstimatedFullChargeActiveTime"])
```

This runs as-is on Python 3.13.12 and prints 2026-11-23 PT2H55M50S. Note that HistoryEntry carries its data as attributes, so every field lives in attribs; e.find(...) returns None for all of them.

## The WMI path: the capacity fields are blank

HTML and XML were manageable. WMI is where I lost time. Get-CimInstance Win32_Battery on this machine returns: DesignCapacity blank, FullChargeCapacity blank, DesignVoltage 17009, EstimatedRunTime 71582788, Chemistry 6, EstimatedChargeRemaining 100.

Four fields, four traps.

First, both capacity fields are blank. The documentation says to enter 0 when a property is unsupported; the machine returns an empty value instead. A script that only tests == 0 will miss it, so test for None and empty string as well.

Second, DesignVoltage is in millivolts. 17,009 mV is 17.0 volts — not 17,009 volts, and not the 15.36 V cell nameplate either. Validating this field against the nameplate will never agree, because it reports the present voltage rather than a spec value.

Third, EstimatedRunTime returns 71,582,788 while plugged in. That number is 0x04444444, and it is also floor(2 to the 32nd power divided by 60). The community reading is that it is a sentinel for "on AC, discharge rate zero" — an old SuperUser question (ID 618589) reaches the same conclusion. The documentation only says the unit is minutes and never says what this state returns, so treat it as "no estimate" rather than dividing by 60.

Fourth, Chemistry is enum 6 on this path, the string LION in XML, and LION in HTML. One property, three representations; cross-source comparisons cannot use string equality.

Cycle count runs the other way: Win32_Battery has no such property at all, root\wmi BatteryCycleCount has it (38), and the report's CYCLE COUNT says 38. It also taught me something — across 151 weeks the count changed only 6 times, and one change jumped from 12 to 25 in a single week. The counter is written back by firmware in batches, so weekly deltas are not a degradation rate.

## A false success: /output to a missing directory still exits 0

This one is not about measurement conventions but about the command itself, and it is the most dangerous because the script never stops.

I pointed the output at a directory that does not exist:

```
powercfg /batteryreport /output "C:\no-such-dir-1211\x.html"
```

It printed "Battery usage report saved to file path C:\no-such-dir-1211\x.html." and exited 0. Test-Path "C:\no-such-dir-1211" then returned False: the directory was never created and the file does not exist.

Passing an existing directory alone fails the same way: /output "D:\...\battdef-1211" printed success, exited 0, and the modification time of the file already in that directory did not change. The documentation for the parameter is one line — "Specify the path and file name to store the battery report HTML" — and says nothing about exit codes on failure.

The only fix is to stop trusting the exit code and verify:

```
$dir = "$env:TEMP\batt"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
powercfg /batteryreport /xml /duration 7 /output "$dir\batt.xml"
if (-not (Test-Path "$dir\batt.xml")) { throw "report was not written" }
(Get-Item "$dir\batt.xml").Length
```

Create the directory, pass a full filename with extension, then check existence and size immediately. Mine was 123,175 bytes; the same day's duration 1 file was 99,094 bytes. The difference comes entirely from the usage section — the capacity rows are identical — so size can prove the write happened but cannot prove how long the window is.

Watch the default path too: without /output, the filename is fixed at battery-report.html and it lands in the current working directory, not on the desktop. Run bare in an empty directory, the command answered with D:\openclaw-blog\tmp\battdef-1211\battery-report.html. If your script is invoked from a service directory or a read-only one, the file quietly goes somewhere else.

## Troubleshooting:

Both of these happened in this session. The messages are quoted as they appeared.

**Error one**: powercfg /energy /duration 3 fails immediately in a normal PowerShell session with exit code 1 and the message "此命令需要管理员权限，并且必须从提升的命令提示符中执行。" on a zh-CN system — it says the command requires administrator privileges and must run from an elevated prompt.

Symptom: no report at all, not even an empty HTML file. Cause: the message names it — the current token is not elevated. Worth noting that the official powercfg reference for /energy states no privilege requirement at all, only that it should run while the machine is idle; that gap is the documentation's, not yours. The fastest control experiment is /batteryreport in the same window: it needs no elevation and writes fine (the 123,175-byte XML above came from a non-elevated shell).

Fix: rerun from an elevated PowerShell. And if all you need is capacity and cycle count, you never need /energy — /batteryreport is enough.

**Error two**: Get-CimInstance -Namespace root\wmi -ClassName BatteryStaticData returns "常规故障", which is Generic failure on an English system, and never yields DesignedCapacity.

Symptom: the whole query fails; it is not a single blank field. Cause is not permissions — three other classes in the same namespace return instances normally (BatteryFullChargedCapacity, BatteryCycleCount and BatteryStatus gave 62770, 38 and 17,009 mV). So this data source has no usable instance on this machine: "not available here", not "you lack access".

Fix: take design capacity from the report's <DesignCapacity> element (71,000) and take full charge capacity from root\wmi, one command each:

```
$full = (Get-CimInstance -Namespace root\wmi -ClassName BatteryFullChargedCapacity).FullChargedCapacity
$cyc  = (Get-CimInstance -Namespace root\wmi -ClassName BatteryCycleCount).CycleCount
"$full mWh / $cyc cycles"
```

That prints 62770 mWh / 38 cycles, matching the report. Wrap BatteryStaticData in a try/catch and fall back to the report rather than letting the whole collection chain break there.

## The same mistake behind all three false numbers

Looking back, the three "bugs" share one error: I read an aggregate as a current state.

A capacity history is a weekly snapshot, not a health curve. duration is a usage-detail window, not a report window. A battery-life estimate exists only for weeks that had a discharge sample, not "the latest week". And EstimatedRunTime on AC is a sentinel, not a minute count. All four are the same shape: a field whose name reads like a present value while its meaning is bound to a state and a window.

So the order of checking should be reversed. Establish which window and which power state produced the data, then argue about whether the number is right. My order now is: HistoryEntry count and date range, then the last row's capacity and cycle count, then the date of the most recent non-empty runtime estimate, and only then the health percentage. If any of the first three fails, the percentage means nothing.

## FAQ

**Q: Full charge is 72,790 against a design capacity of 71,000. Was the battery replaced?**

A: No. All 151 rows carry BatteryChanged 0 and the serial number stays 1268. A new battery measuring above the published design value is common; 100 of my weeks are above it. Health uses the last row: 88.4% today.

**Q: Why is the capacity history still 151 rows with duration 1?**

A: Because duration only affects the recent-usage detail. UsageEntry fell from 94 rows to 10; HistoryEntry did not change and still begins 2022-11-21. The capacity history is a whole-machine lifetime record, and the documentation calls the report "over the lifetime of the system".

**Q: Is PT0S "zero seconds" or "no data"?**

A: It is a zero duration, which in practice means no usable estimate. 83 of my 151 rows are PT0S, the last one with a value is the week of 2026-11-23 at PT2H55M50S, and the eleven after it are empty. Parse backwards to the first non-empty row.

**Q: Do I need a driver to get capacity out of Win32_Battery?**

A: No. These are optional properties and this machine leaves them blank. Read capacity from root\wmi BatteryFullChargedCapacity, or straight from the report's DesignCapacity and FullChargeCapacity. Both are less work than chasing a driver.

**Q: At what health should a battery be replaced?**

A: Microsoft's guidance is that end of life is typically when full charge capacity falls below 80% of design capacity. That is a rule of thumb, not a regulation; cycle count and real-world runtime matter too. Mine is at 88.4% with 38 cycles, so there is room left.

For other breakdowns of the same shape — one dataset told differently in several places — three pieces on this site follow the same method: [eight ways to write a Windows path](https://yaohehe.github.io/2026-11-14-windows-paths-8-silent-divergences-from-strings-en.html), [four units behind a UPS rating](https://yaohehe.github.io/2026-10-19-ups-capacity-math-battery-watt-hours-not-va-en.html), and [four units behind a cloud storage bill](https://yaohehe.github.io/2026-12-09-cloud-storage-bills-s3-r2-and-b2-in-four-units-en.html). The body of this article contains no affiliate links; the promo block at the bottom of the page is supplied by the site template.

## Closing

If you want to check your own battery, the minimum path is three steps: powercfg /batteryreport /xml /output into a directory that already exists, Test-Path to confirm the file landed, and parse the last HistoryEntry's FullChargeCapacity divided by DesignCapacity. For every other number, ask which window it belongs to first.

That 102.5% did not change my script. It changed the order in which I check things. The data was right the whole time.
