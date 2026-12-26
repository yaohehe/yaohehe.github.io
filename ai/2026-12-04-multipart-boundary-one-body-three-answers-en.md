---
title: "Multipart Boundary: One Body, Three Answers"
lang: en
slug: 2026-12-04-multipart-boundary-one-body-three-answers-en
published: 2026-12-04
html_url: https://yaohehe.github.io/2026-12-04-multipart-boundary-one-body-three-answers-en.html
kind: technical
tags: [multipart, file-upload, http]
has_affiliate_links: false
---

You ship an upload endpoint. It works on the test box. In production you get three unrelated-looking failures: Flask returns 500 with a ValueError in the log; FastAPI returns 200 with zero form fields; once the file arrives with only its first half, and the checksum still passes.

Three symptoms, three frameworks, nothing obviously in common. They are one question wearing three costumes: **where does this request body say the first field begins, and who gets to decide.**

multipart/form-data is the only common encoding where the body describes its own structure. There is no length prefix, no type tag — just a delimiter string. The parser does exactly one thing from start to finish: find the delimiter, cut. Get the first cut wrong and every field after it shifts.

*From assembly to split · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## What the body actually looks like on the wire

Start with a minimal one. A single field named t whose value is abc followed by a newline comes out as these 73 bytes:

```
--XBOUND\r\n
Content-Disposition: form-data; name="t"\r\n
\r\n
abc\r\n
\r\n
--XBOUND--\r\n
```

Counting it out:

- --XBOUND is the delimiter line; the two hyphens are mandated by RFC 2046, not decoration
- the delimiter line carries its own trailing CRLF
- then the part headers; Content-Disposition and its name parameter are both required
- a blank line (two CRLFs), then the data
- the data ends, **and there is one more CRLF**
- then either the next --XBOUND or the closing --XBOUND--

Look at the last three lines: **after abc\r\n there is another \r\n.** One CRLF belongs to the data, one belongs to the delimiter. That pair is the single most miswritten byte sequence in the whole format, and the second section measures it.

What about an empty value? After \r\n\r\n you go straight to \r\n--XBOUND--, and the wire carries zero bytes for that field. **An empty value does not exist at the byte level; it exists only as the positional fact that the headers ended and the next delimiter has not arrived.**

RFC 2046 §5.1.1 is precise about the boundary:

> The boundary delimiter line is then defined as a line consisting entirely of two hyphen characters ("-", decimal value 45) followed by the boundary parameter value from the Content-Type header field, optional linear whitespace, and a terminating CRLF.

So a delimiter line is two hyphens, the boundary value, optional whitespace, CRLF; the closing line swaps the final CRLF for two more hyphens. One more sentence that gets skipped:

> Boundary delimiters must not appear within the encapsulated material, and must be no longer than 70 characters, not counting the two leading hyphens.

The boundary must not appear inside the payload, and it is capped at 70 characters. Both are **the sender's problem** — the receiver has no obligation to check.

## Gate one: the client picks the boundary, the server just reads it

boundary is not a protocol constant. It is a string the sender made up and wrote into Content-Type. The receiver cuts on whatever it finds there.

The trouble lives in the "wrote it into Content-Type" step. Header parameter grammar silently truncates some values when they are not quoted. I fed four spellings to werkzeug's parse_options_header:

| Spelling in Content-Type | Boundary it produced |
|---|---|
| boundary=gc0pJq0M:08jU534c0p | gc0pJq0M |
| boundary="gc0pJq0M:08jU534c0p" | gc0pJq0M:08jU534c0p |
| boundary=simple boundary | simple |
| boundary="simple boundary" | simple boundary |
| boundary=ab;cd | ab |

Quoted is correct; unquoted gets chopped. All three chopped cases **raise nothing at all** — the parser takes the shorter string, tries to cut, misses, and the error surfaces several layers away as "field missing" or "empty form", dozens of lines from the header you wrote.

RFC 2046 warns about exactly this:

> WARNING TO IMPLEMENTORS: The grammar for parameters on the Content-type field is such that it is often necessary to enclose the boundary parameter values in quotes on the Content-type field.

So the rule is short: **if your code builds Content-Type by hand, always quote the boundary.** If the framework builds it, do not eyeball the string — look at what parse_options_header returns.

The missing-parameter case is friendlier. starlette raises MultiPartException: Missing boundary in multipart. — one line, one location. werkzeug's parse_options_header('multipart/form-data') just returns an empty dict and lets the next layer decide when to explode.

## Gate two: the CRLF before a delimiter is not data

This is the least intuitive rule in the format. From the RFC 2046 §5.1.1 note:

> The CRLF preceding the boundary delimiter line is conceptually attached to the boundary so that it is possible to have a part that does not end with a CRLF (line break). Body parts that must be considered to end with line breaks, therefore, must have two CRLFs preceding the boundary delimiter line, the first of which is part of the preceding body part, and the second of which is part of the encapsulation boundary.

Translated: the CRLF immediately before a delimiter belongs to the delimiter, not the data. So **if you want data that ends in a newline, the wire must carry two CRLFs.**

I tested both spellings with a value of abc\r\n:

- correct (two CRLFs, 73 bytes): werkzeug returns 'abc\r\n', starlette returns 'abc\r\n', the email parser returns 'abc\r\n'
- one CRLF only (71 bytes): all three return 'abc'

Two bytes, one lost line, **and not a single parser complains.** If you parse uploaded line-oriented logs, or verify that a file ends with a newline, this is a deterministic one-byte-per-record loss.

Worse: a hand-rolled split(b'--' + boundary) parser returns 'abc' for **both** spellings. It cuts on the delimiter and then strips b'\r\n', so the trailing newline that was legitimately part of the data is treated as padding. This is why a twenty-line parser always passes the demo and always misses the last byte in production.

## Gate three: name and filename escape exactly three bytes

The HTML Standard's multipart algorithm has one sentence on escaping, and every word matters:

> For field names and filenames for file fields, the result of the encoding in the previous bullet point must be escaped by replacing any 0x0A (LF) bytes with the byte sequence %0A, 0x0D (CR) with %0D and 0x22 (") with %22. The user agent must not perform any other escapes.

Three bytes only: LF, CR, and the double quote. **Nothing else** — no backslash escaping, no non-ASCII escaping, not even the percent sign itself. A field name containing % goes out as a bare %, and the receiver cannot tell a literal percent from the escape introducer. The spec knows and declines to care.

So what do three parsers return for a spec-compliant name? I created a field literally named a"b and sent both spellings:

| Spelling | werkzeug 3.1.3 | starlette 0.50.0 | email parser |
|---|---|---|---|
| unescaped name="a"b" | a | a"b | a |
| compliant name="a%22b" | a"b | a%22b | a%22b |

Read the second row: **what a browser sends per spec, a%22b, comes back out of FastAPI as the literal string a%22b, not a"b.** werkzeug goes the other way and percent-decodes it back to a"b. Same field name, two mainstream frameworks, two different keys, no error on either side.

The first row matters more. An unescaped name="a"b" is truncated to a in both werkzeug and the email parser. **A hand-written client — curl, a shell script, an old SDK — that skips the escaping gets its field name cut in half on the server.**

One step further is header injection. I put a CRLF and a fake header into the name:

```
name="x\r\nX-Injected: 1"
```

Four answers:

- werkzeug: the key becomes None. The field is still in request.form, but form['x'] raises KeyError
- starlette: the key becomes "x, with a leading quote
- email parser: the key is x; the injected header is dropped as an ordinary header
- hand-rolled split: the key is x

One payload, four keys. **That is why "it returns a value on my machine" is not evidence the parse was correct.**

## Gate four: duplicate names must not be merged

RFC 7578 §5.2 is a single sentence and it is a hard constraint:

> Form parts with identical field names MUST NOT be coalesced.

Multi-file uploads, checkbox groups, multi-selects — all of it depends on this. I sent three parts with the same name:

| Parser | Result |
|---|---|
| werkzeug | getlist('k') gives ['1', '2', '3'] |
| starlette | getlist('k') gives ['1', '2', '3'] |
| email parser | three separate parts, each intact |
| hand-rolled split | ['1', '2', '3'] |

All correct — until you read the value. werkzeug's MultiDict returns only the first item from form['k']; you need getlist for all three. Verified locally: m['k'] is '1', m.getlist('k') is ['1','2','3'].

So "the user picked three options and I only got one" is almost never a frontend bug. It is a single-value lookup in your code.

## Gate five: nobody strips the path out of your filename

RFC 7578 §4.2 quotes RFC 2183 §2.3:

> do not use the file name blindly, check and possibly change to match local file system conventions if applicable, and do not use directory path information that may be present.

The spec places that duty on the receiver, not the parser. I sent filename="../../etc/passwd":

- werkzeug: preserved verbatim as ../../etc/passwd
- starlette: preserved verbatim
- email parser: preserved verbatim
- hand-rolled split: drops the filename entirely and returns content only

None of the three real parsers sanitises. If you feed filename straight into os.path.join(UPLOAD_DIR, filename), where the bytes land is a matter of luck.

werkzeug ships secure_filename(), but it is not free: secure_filename('../../etc/passwd') yields 'etc_passwd' (path gone, slashes to underscores), while secure_filename('报价单.pdf') yields **'pdf'** — the entire CJK name is stripped, leaving the extension. The function keeps ASCII alphanumerics, underscore and hyphen, and deletes everything else.

So the correct move is not "call a helper". It is **generate your own storage name** (UUID plus a whitelisted extension) and keep the original filename as a display-only field in the database.

There is a second silent failure on the same line. A user clicks the file picker and clears it; the browser still sends a part with filename="" and zero bytes. Measured:

- werkzeug: request.files['f'] exists, filename is '', read() is b''
- starlette: UploadFile.filename is '', content empty
- hand-rolled split: value is ''

Which means if 'f' in request.files is True. **"No file selected" and "an empty file selected" are indistinguishable by field presence.** The only discriminators are filename == '' or a zero content length. Skip that check and your endpoint will happily accept a pile of zero-byte files.

## Gate six: a delimiter inside the data, four ways to break

If the file content contains \r\n-- plus your boundary, the structure is gone. RFC 7578 §4.1:

> As noted in Section 5.1 of [RFC2046], the boundary delimiter MUST NOT appear inside any of the encapsulated parts, and it is often necessary to enclose the "boundary" parameter values in quotes in the Content-Type header field.

I uploaded a file whose content is HEAD\r\n--XBOUND\r\nTAIL and got four different failures:

- werkzeug: ValueError: Invalid form-data cannot parse beyond State.PART, endpoint returns 500
- starlette: MultipartParseError: Found invalid character 13 in header at 92, endpoint returns 400
- email parser: **raises nothing**, splits into two parts — the first holds HEAD, the second has no name and holds TAIL, plus a MissingHeaderBodySeparatorDefect recorded
- hand-rolled split: silently returns HEAD; the second half vanishes

Only the email parser leaves a trace in its defect list. Two fail hard, one fails without failing. This is why the boundary must be random and long: it is not there for readability, it is insurance against the data containing it.

There is a counterexample worth recording. RFC 2046 also says boundary comparison is prefix-based:

> NOTE TO IMPLEMENTORS: Boundary string comparisons must compare the boundary value with the beginning of each candidate line. An exact match of the entire candidate line is not required; it is sufficient that the boundary appear in its entirety following the CRLF.

Read literally, a data line reading XBOUNDARY-not-a-delimiter should be treated as a delimiter, since it starts with XBOUND. I tested it: **not one of the three real parsers does that.** All three return the whole value intact. The reason sits in the delimiter definition — after the boundary only optional linear whitespace is allowed, and ARY-not-a-delimiter is not whitespace. So the note means "compare at line start", not "prefix hit wins". Where two adjacent paragraphs of the spec contradict, the implementations picked the conservative reading.

## Three more that only bite on specific stacks

### LF-only delimiter lines

Hand-written clients often emit \n. Same body, four results:

- werkzeug: parses normally, value returned
- starlette: MultipartParseError: Did not find CR at end of boundary (8)
- email parser: parses normally
- hand-rolled split: returns an **empty string**, no exception

Two accept, one rejects, one hands back nothing. This is how "it breaks when I switch clients" and "it breaks when I switch frameworks" are both true at once.

### Missing closing delimiter

The client disconnects halfway, or a proxy truncates the body, and the final --XBOUND-- is gone:

- werkzeug: ValueError: Invalid form-data cannot parse beyond State.DATA, 500
- starlette: returns an **empty form**, zero fields, no exception
- email parser: data returned normally
- hand-rolled split: data returned normally

The FastAPI path is the dangerous one. The user hits upload, the network blips, your endpoint returns 200 and an empty dict, and the frontend believes it succeeded.

### Content-Transfer-Encoding

RFC 7578 §4.7 deprecates it outright:

> Senders SHOULD NOT generate any parts with a Content-Transfer-Encoding header field.

Old clients still send it. I sent a part with Content-Transfer-Encoding: base64 and the body aGVsbG8=:

- email parser: decodes to hello
- werkzeug, starlette, hand-rolled split: return the literal aGVsbG8=

Same request, five letters on one side and eight characters plus a padding sign on the other. Nobody is wrong — the three web frameworks simply never implemented CTE decoding.

### The charset parameter

If Content-Type says charset=gbk and the data is actually UTF-8:

- starlette: decodes as gbk and turns 你好 into 浣犲ソ
- werkzeug: ignores the charset parameter and still returns 你好

starlette's logic in formparsers.py is explicit — it reads params.get(b"charset", "utf-8") — so a wrong charset means silent mojibake. **If your form input is not trusted, do not let that parameter arrive from outside.**

## Troubleshooting: five real errors and what they actually say

**1. 413 Request Entity Too Large: The data value transmitted exceeds the capacity limit.**

werkzeug's limit error. The problem: max_form_memory_size (per-field memory) and max_form_parts (part count) **share this one message.** Two hundred bytes against a 64-byte limit raises it; five fields against a limit of two raises the same thing. From the log you cannot tell which limit tripped, so log the two limits separately.

**2. MultiPartException: Part exceeded maximum size of 0KB.**

starlette's limit error. I set max_part_size=64 bytes and it reported 0KB — the number in the message is 64 // 1024. Configure a small limit and the error tells you zero, which tells you nothing.

**3. MultiPartException: Too many fields. Maximum number of fields is 2.**

This one is honest: max_fields reports the real number.

**4. ValueError: Invalid form-data cannot parse beyond State.DATA**

Looks like a parser bug; it is a truncated body (missing closing delimiter). State.DATA is an internal state name meaning "still reading data, but the stream ended". The investigation direction is always "did the body arrive in full", never "is the parser broken".

**5. MultiPartException: Missing boundary in multipart.**

The Content-Type lost its boundary parameter. Usually a hand-built header that dropped the parameter block, or a reverse proxy rewriting Content-Type down to bare multipart/form-data.

## Four calls to make before you write the handler

- **Decide who generates the boundary and who validates it.** Building a body: use a random string (16 hex bytes is plenty) and check afterwards that it does not occur in the payload. Receiving one: never assume the boundary is well formed — run parse_options_header and look at the length of what comes back.
- **Treat "empty file" and "missing field" separately.** The discriminators are an empty filename and a zero content length, not field presence.
- **Keep the filename as a display field only.** Generate the storage name yourself and build the path yourself. secure_filename deletes CJK names down to the extension; it is a first sieve, not a defence.
- **Configure three separate limits and rewrite the messages.** Field memory, part count, and per-part size are three different things, and the framework's merged error is not enough to tell them apart.

## Scope and limits

- All measurements were taken on CPython 3.13.14 / Windows 11 build 26300, with werkzeug 3.1.3, starlette 0.50.0, python-multipart 0.0.20 and requests 2.31.0
- Parsers were driven by feeding bytes directly (werkzeug MultiPartParser.parse, starlette MultiPartParser.parse, email.parser.BytesParser); no real HTTP server was started, so anything a framework does at the gateway layer is out of scope
- No real browser was run. The WHATWG escaping rule and the RFC 2046 boundary definition are quoted from the specs; I did not byte-compare what Chrome or Firefox actually emit
- Large-file streaming to disk, chunked transfer without Content-Length, and HTTP/2 behaviour were not tested
- Node, Go and PHP parsers were not tested; the conclusions hold only for the four parsers listed above
- The _charset_ field (RFC 7578 §4.6) was not measured here; it is mentioned from the spec text only

## FAQ

**Q: Why does Postman upload fine while my code gets 415?**

415 means unsupported media type, and the usual cause is a Content-Type of multipart/form-data with no boundary parameter — or a hand-set boundary that does not match the string the body actually uses. Let the runtime compute the header (pass files= in requests rather than assembling the body) and you remove a whole class of this. The same shape of bug — a header that is syntactically fine and semantically wrong — was measured eight times over in [the HTTP cache header piece](https://yaohehe.github.io/2026-11-17-http-cache-control-and-etag-eight-silent-defaults-en.html).

**Q: Should a CJK filename be percent-encoded or not?**

Per WHATWG, no. The spec says to encode the name with the form charset and then escape **only** LF, CR and the double quote; everything else stays untouched, so a CJK name goes out as raw UTF-8 bytes. RFC 7578 §4.2 permits percent-encoding (MAY) while explicitly forbidding filename* (the RFC 5987 mechanism). I measured raw UTF-8 round-tripping correctly through werkzeug, starlette and the email parser, so send it raw; percent-encoded input comes back as the literal %E6%8A%A5... and you have to decode it a second time yourself. That "encoded once, restored twice, with two different restore rules" pattern has seven worked examples in [the URL round-trip piece](https://yaohehe.github.io/2026-11-28-seven-silent-url-rewrites-in-urllibparse-en.html).

**Q: Why is there a file in request.files with no content?**

The user opened the picker and cleared it, and the browser still sends a part with filename="". Presence is not content; check the filename and the length. For a value that is declared and then never takes effect, the Secure attribute in [the cookie scope piece](https://yaohehe.github.io/2026-11-27-cookie-scope-six-gates-a-set-cookie-has-to-pass-en.html) is an even cleaner example.

**Q: Should I use multipart or application/x-www-form-urlencoded?**

For short text that will never contain newlines or binary, urlencoded is smaller and reads better in logs. For files, long text, or arbitrary characters, always multipart. The deciding question is not "is there a file" but "can the value contain the delimiter" — urlencoded uses & and =, so any such character in your data needs escaping; multipart uses a random boundary, and a collision is negligible. For how "where does one record end" looks in a different format, [the CSV boundary piece](https://yaohehe.github.io/2026-11-13-python-csv-8-boundaries-that-silently-move-your-da-en.html) is a useful contrast.
