---
title: "One License, Four Texts: SPDX, Metadata and LICENSE"
lang: en
slug: 2026-12-10-one-license-four-texts-spdx-metadata-and-license-en
published: 2026-12-10
html_url: https://yaohehe.github.io/2026-12-10-one-license-four-texts-spdx-metadata-and-license-en.html
kind: technical
tags: [open source licences, Python packaging, dependency compliance]
has_affiliate_links: false
---

Last year I lost half an hour to a single package while auditing a dependency list. PyPI said MIT. pip show printed an empty License line. The LICENSE file inside the wheel was a different paragraph. And the licenses field in the SBOM was empty. Four places, four answers, all from the same version.

That was not one package writing itself wrong. "Licence" in the Python ecosystem is split into four layers, and each layer is written by a different tool and read by a different tool. This is what I found after taking 87 distributions apart on my machine: which layer is complete, which layer quietly defeats the validator, and which one you should believe when they disagree.

*Technologies referenced · icons from Simple Icons (CC0)*

## What the four layers actually are

| Layer | What it looks like | Who writes it | Who reads it |
|---|---|---|---|
| LICENSE file | Full legal text, about twenty lines for MIT | The author, by hand | People, compliance scans, lawyers |
| SPDX identifier | One short name, MIT or Apache-2.0 | The author picks, tools validate | Machines, SBOMs, dependency review |
| Metadata fields | License-Expression, License, Classifier | Build tools | pip, PyPI, scanners |
| Display layer | PyPI page, pip show output | The platform | People |

One rule covers the whole thing: the text in the LICENSE file is the source of truth, the SPDX identifier is what a machine can match, the metadata fields are an index to that identifier, and the display layer is an index to the index. Any of the four can be missing, and the missing one will never tell you it is missing.

## 87 distributions on one machine: half migrated

On 10 December 2026 I walked every distribution in site-packages on Windows 11 (10.0.26300) with CPython 3.13.14, reading each .dist-info METADATA file.

| Metadata version | Packages | With License-Expression |
|---|---|---|
| 2.1 | 37 | 0 |
| 2.3 | 5 | 0 |
| 2.4 | 45 | 19 |

Core Metadata 2.4 landed in August 2024 with PEP 639, and License-Expression only exists from that version; by May 2026 the spec had moved on to 2.6. Yet only 19 of the 45 packages at 2.4 actually use the new field: 16 carry the expression alone, 3 keep the expression plus the old classifier, 22 still write the deprecated License field, and 4 keep only a License:: classifier with no License field at all. Another 37 packages sit back at 2.1, which is 42.5%.

The spec is blunt about the two fields: "As of Metadata 2.4, License and License-Expression are mutually exclusive. If both are specified, tools which parse metadata will disregard License and PyPI will reject uploads." Zero of my 87 packages write both. That constraint is being enforced by build tools, not by authors. The migration pressure never sits with the person editing pyproject.toml.

## Fifteen of fifty-six License values are not SPDX

I normalised the whitespace in all 56 License values and pushed each one through the validator: 41 passed, 15 failed. The failures fall into three shapes.

Shape one, an extra word after the name: MIT License (beautifulsoup4), Apache License, Version 2.0 (bcrypt), Apache License 2.0 (multidict), New BSD (click-plugins). Shape two, abbreviations: BSD (amqp, billiard, passlib and vine, four packages), Dual License (python-dateutil). Shape three, free text: MarkupSafe, numpy and pandas each pasted the copyright notice into the field.

All three read fine to a human. To a machine they are the same thing: this field is a description, not an identifier. PEP 639 states the risk plainly, that introducing License-Expression is meant to stop new tooling from reading an expression as free text, or a description as an expression. Once that line blurs, downstream compliance scanning is guesswork. The [pip install case where the old code kept running](https://yaohehe.github.io/2026-11-19-pip-install-works-runs-old-code-6-silent-failures-en.html) collected five more variants of the same "written but never read" mismatch.

## The validator only checks syntax

I handed the same suspicious strings to packaging.licenses.canonicalize_license_expression(), and it was far more permissive than I expected:

| Input | Validator verdict | Is that id in the official list |
|---|---|---|
| MIT+ | Accepted, returned unchanged | No |
| Apache-2.0+ | Accepted | No |
| Zlib+ | Accepted | No |
| GPL-2.0+ | Accepted | Yes, flagged deprecated |
| GPL-3.0 | Accepted | Yes, flagged deprecated |
| MIT WITH Classpath-exception-2.0 | Accepted | The combination is meaningless |
| Apache 2.0 | Rejected, Invalid license expression | No |
| BSD | Rejected, Unknown license: 'bsd' | No |
| DocumentRef-x:LicenseRef-y | Rejected | The SPDX spec allows it |

Two things matter here. First, the + suffix is defined only for a handful of historical GPL identifiers, but the validator accepts + on any id, so MIT+ travels downstream untouched. Second, all 32 deprecated identifiers pass: the validator checks whether the id is in the table, not whether that row is flagged deprecated, even though the table carries the flag ({'id': 'GPL-3.0', 'deprecated': True}) and the checking function simply never reads it.

So "passes SPDX validation" means the syntax is well formed and the id exists. It does not mean the licence was described correctly. What PEP 639 asks of publishing tools is only SHOULD warn and MAY fail, which is soft in both directions.

## The list inside your tool is a snapshot, not the standard

The same day I pulled licenses.json from spdx.org: licenseListVersion 3.29.0, released 2026-09-16, 740 identifiers, 32 marked deprecated. The table bundled inside packaging 25.0 holds 666 identifiers with the same 32 deprecated.

The gap is 74, in one direction only: 74 exist officially but not in the tool, and the tool has nothing extra. The missing ones are variants added during 2026, such as BSD-3-Clause-OpenWebUI, ALGLIB-Documentation, atc-game and Boehm-GC-without-fee.

That means the same expression can be valid by the official list and rejected by the tool on your desk with Unknown license. When you hit that error, check the tool's list version before you edit a line you already wrote correctly. Both sources agree on deprecation 32 out of 32, so that part is safe to trust.

## Six classifier values for sixty-three packages

Sixty-three packages carry a License:: classifier, and after deduplication there are exactly six values: MIT License 27, BSD License 25, Apache Software License 11, Python Software Foundation License 1, Mozilla Public License 2.0 (MPL 2.0) 1, ISC License (ISCL) 1.

Twenty-five packages say "BSD License", but BSD-2-Clause, BSD-3-Clause and 0BSD carry three different sets of obligations, and the classifier cannot tell them apart. SPDX has 666 identifiers available. That is two orders of magnitude of lost detail, which is why License:: classifiers were deprecated in Metadata 2.4, and why PEP 639 states that new licence classifiers must not be added to PyPI.

## pip show says nothing, PyPI says something

pip show packaging on this machine prints an empty License line. The PyPI JSON for the same project also has an empty license string, but license_expression is populated: Apache-2.0 OR BSD-2-Clause. The reason is simple. pip 26.1.2 does not render the expression; it still reads the old field.

I pulled the PyPI JSON for ten common packages: eight have an empty license and a populated expression, while two (requests 2.34.2 and bcrypt 5.1.0) have a license value and no expression. numpy 2.5.5 carries BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0, five sets of obligations stacked together, which the old free-text field cannot express at all.

One version difference is worth recording. The installed requests here is 2.31.0 and its License field reads Apache 2.0, which is not valid; PyPI shows 2.34.2 reading Apache-2.0, which is. Same project, two versions, two spellings. "What licence is this package" is a question that only has an answer if you include the version.

## The LICENSE file layer is the only clean one

Seventy-four packages declare License-File in metadata. I went looking for every declared file inside its package: 74 out of 74 are present. Going the other way, packages that ship a licenses directory with no declaration: zero.

This is the one layer where everything lines up. The reason is easy to guess: files are placed by hand, with no lossy compression into a short name. That gives a reliability order, LICENSE file first, then the identifier, then the metadata fields, then the display layer. It lines up with the SBOM side too: in [the pip-audit SBOM test](https://yaohehe.github.io/2026-11-11-pip-audits-sbom-five-things-downstream-never-gets-en.html) the licenses field was empty in 35 of 35 components. What a probe cannot reach is usually not missing; it is written on another layer.

## Four errors I actually hit

**Error one: ImportError: cannot import name 'InvalidLicenseExpression' from 'packaging.utils'**

Cause: packaging 25.0 moved that exception into packaging.licenses, and packaging.utils no longer has it. The move ships no deprecation warning; it fails at import time and nowhere earlier.

Fix: from packaging.licenses import InvalidLicenseExpression. When writing a one-off evidence script, call dir() on the module first instead of copying import lines from older docs.

**Error two: AttributeError: 'dict' object has no attribute 'license_expression'**

Cause: packaging.metadata.parse_email() returns a plain dict in 25.0, not an object with attributes.

Fix: read m['license_expression'], or check type(m) first. One useful detail: that dict keeps both license and license_expression when both exist. The spec requires readers to take the expression and disregard License, but the parser only forwards faithfully and leaves arbitration to the caller. Do not expect any layer to decide for you.

**Error three: packaging.licenses.InvalidLicenseExpression: Unknown license: 'bsd'**

Cause: feeding the metadata value BSD straight into the validator. Note the message lowercases it to 'bsd', because the validator normalises before lookup, so the error text no longer matches the value you hold and grepping logs for the original string finds nothing.

Fix: decide first whether the value is an identifier or a description. Descriptions should never reach the validator.

**Error four: InvalidLicenseExpression: Invalid license expression: 'Apache 2.0'**

Cause: same shape, Apache 2.0 is missing the hyphen. The valid spelling is Apache-2.0.

Fix: rewrite against the official list rather than inventing an id. An invented id can go green locally and show up downstream as an unknown entry.

## Five steps before you trust a licence

*Five checks before you trust a licence · diagram drawn from this article*

The order is the decision rule: read the source text first, then walk up to the index, because an index that disagrees does not make the file wrong. After five steps most "unclear licence" cases land on one specific layer instead of staying vague.

## What to put in your own project

```
[project]
name = "demo"
version = "0.1.0"
license = "MIT"
license-files = ["LICENSE"]
```

Three hard requirements. Write license as a top-level string holding an SPDX expression, never as a {text = "..."} table, which has been deprecated since PEP 639. Do not add License:: classifiers by hand, and no tool should add them when an expression exists. license-files takes globs with / as the only path separator and no .., and a build tool must fail if any pattern matches nothing.

Then verify three things: Metadata-Version at least 2.4, License-Expression populated, License absent. With those three, every downstream reader agrees. The lock file and environment split works the same way in [uv sync and its three layers](https://yaohehe.github.io/2026-12-07-uv-sync-deletes-what-pip-installed-lock-env-cache-en.html): someone changed it, so someone owns it, and readers should never have to reconcile it themselves.

## FAQ

**Q: Is there a difference between MIT and MIT License?**

Yes, and it lives on the machine side. MIT is an SPDX identifier that goes into expressions and gets consumed by SBOMs; MIT License is just words in a classifier or a description. Identical to a reader, but one can be computed with and the other cannot.

**Q: Can I still write GPL-3.0?**

You can, but it is deprecated in the official list. Use GPL-3.0-only for that version alone, or GPL-3.0-or-later for that version or newer. The validator accepts GPL-3.0 without a word of warning.

**Q: If I write License-Expression, should I keep the License field?**

No. The spec makes them mutually exclusive; when both appear, readers must disregard License and PyPI rejects the upload. Zero of my 87 packages write both, so toolchains already enforce this.

**Q: Does passing validation mean the licence is described correctly?**

No. The validator only checks syntax and identifier existence: MIT+, Apache-2.0+ and MIT WITH Classpath-exception-2.0 all pass, and so does the deprecated GPL-3.0. What has to be true is that the expression and the LICENSE file say the same thing, and only a person can check that.

**Q: PyPI shows no license value, so the package has no licence?**

Not necessarily. Read license_expression first: eight of ten common packages have an empty license and a populated expression. Failing that, download the wheel and read the LICENSE file, which is the layer that held up 74 out of 74 times.

## Evidence boundary

Environment: Windows 11 (10.0.26300), CPython 3.13.14, packaging 25.0, pip 26.1.2. Official sources: the Core Metadata specification (current version 2.6, May 2026) and PEP 639 (Final). Lists: spdx.org licenses.json 3.29.0, released 2026-09-16, fetched 2026-12-10; the bundled table for comparison came from packaging 25.0. PyPI side: JSON for ten packages fetched 2026-12-10.

What I did not do: I never uploaded a test package to PyPI, so "PyPI rejects uploads that carry both fields" is written from the spec and PEP text, not measured here. I also did not test npm or Maven field rules; this covers the Python ecosystem only. For how version specifiers get misread by parsers, see [the pinning digits case](https://yaohehe.github.io/2026-10-21-pep-440-pinning-digits-after-and-a-false-pip-claim-en.html).
