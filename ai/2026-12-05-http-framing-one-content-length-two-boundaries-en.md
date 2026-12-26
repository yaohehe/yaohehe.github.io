---
title: "HTTP Framing: One Content-Length, Two Boundaries"
lang: en
slug: 2026-12-05-http-framing-one-content-length-two-boundaries-en
published: 2026-12-05
html_url: https://yaohehe.github.io/2026-12-05-http-framing-one-content-length-two-boundaries-en.html
kind: technical
tags: [http, python, debugging]
has_affiliate_links: false
---

A production log line pinned me to the chair: BadStatusLine: n":7}HTTP/1.1 200 OK. That is not garbage. It is a shard of JSON sitting where the status line should be. The upstream Content-Length was five bytes short, and those five bytes did not evaporate — they queued up in front of the next response and got parsed as its first line.

I replayed it on loopback ports on this machine: Windows 11 10.0.26300, CPython 3.13.14, urllib3 2.5.0, requests 2.31.0, werkzeug 3.1.3, h11 0.16.0. Clients: http.client, urllib3, requests. Servers: the stdlib http.server, the werkzeug dev server, and the h11 state machine. The result matters more than the error: **write the same bad Content-Length, and the client hands you half a JSON body while the server answers 501 Unsupported method — and neither side reports a framing error**.

**TL;DR**: HTTP/1.1 body length is decided by a short priority chain, and implementations do not walk the same chain. When Content-Length is too small, all three Python clients silently truncate and return 200. When it is too large, all three raise, but each under a different exception name. Send a chunked request to the stdlib http.server and the body arrives as an empty string, still with 200. Debug in this order: compare len(body) against the declared length, look for a second Content-Length, then confirm which field the peer actually honours.

No affiliate links here. Every number below comes from loopback measurements on this machine; no third-party benchmark is quoted.

*From one BadStatusLine to a framing bug · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Framing is one question: where do these bytes end

HTTP/1.1 has no end-of-message marker. Dozens of request/response pairs can share one connection, so the receiver has to learn where each message stops from a length declaration in the headers. RFC 9112 Section 6.3 turns that into eight rules applied in order. The ones you actually hit are:

- the response is HEAD, 1xx, 204 or 304 → the message ends at the blank line, there is no body
- both Transfer-Encoding and Content-Length are present → the former wins, and such a message "ought to be handled as an error"
- Transfer-Encoding is present and chunked is the final coding → read chunks until the zero-length chunk
- only Content-Length is present → read exactly that many octets
- none of the above → read until the peer closes the connection

The double-declaration rule is where the trouble lives. RFC 9112 Section 6.1 is looser than people assume: "A server MAY reject a request that contains both Content-Length and Transfer-Encoding or process such a request in accordance with the Transfer-Encoding alone." So a server may reject it or follow only the transfer coding — but the next sentence is not optional: "Regardless, the server MUST close the connection after responding to such a request." Of the three servers I measured, exactly one closed the connection.

## Clients: the same bytes, three endings

Minimal setup: a 17-byte body, {"ok":true,"n":7}, headers declaring different lengths, server closes right after writing.

| Declared | http.client | urllib3 2.5.0 | requests 2.31.0 |
|---|---|---|---|
| 17 (correct) | 17 bytes, 200 | 17 bytes, 200 | 17 bytes, 200 |
| 12 (5 short) | 12 bytes, 200, no exception | 12 bytes, 200 | 12 bytes, 200 |
| 22 (5 over) | IncompleteRead(17 bytes read, 5 more expected) | ProtocolError wrapping the same IncompleteRead | ChunkedEncodingError wrapping the same IncompleteRead |
| two headers, 5 and 17 | reads 5 bytes using the first line, while getheader returns '5, 17' | InvalidHeader: Content-Length contained multiple unmatching values (5, 17) | same as urllib3 |
| 17, 17 | gives up the length rule, reads until close | 17 bytes, 200 | 17 bytes, 200 |
| 17, 5 | gives up the length rule, reads until close | InvalidHeader: ... (17, 5) | same as urllib3 |

The second row is the one to remember: **five bytes short, and all three clients return 200 with 12 bytes of JSON and no exception at all**. What reaches the next layer is not "corrupt" but "valid and incomplete", so json.loads raises JSONDecodeError: Expecting ',' delimiter and the investigation goes to the parser instead of the header.

The Content-Length: 17, 17 row shows the two-chain problem clearly. RFC 9112 Section 6.3 rule 5 explicitly permits a comma list when "all values in the list are valid, and all values in the list are the same". urllib3 implements it — its source builds lengths = {int(val) for val in content_length.split(",")} and only accepts the value when the set has one element. http.client takes another route: it feeds the whole field into int(), catches ValueError, sets length = None, and falls back to "read until the peer closes".

So for Content-Length: 17, 17, both look identical when the peer closes. When the peer keeps the connection open, http.client waits for an EOF that never comes. I held the server for 6 seconds with a 2-second client timeout: TimeoutError: timed out, elapsed 2.0 seconds. urllib3 returned 17 bytes in the same scenario.

## Servers: Python's own server honours one field

The client side at least follows a rule. Servers diverge more visibly. I sent the same request to three servers: POST /smuggle with Content-Length: 6 and Transfer-Encoding: chunked, a zero-length chunk, then a GET /admin hidden behind it.

- stdlib http.server: consumes 0\r\n\r\nG as the 6-byte body, the remaining ET /admin lands in the request-line slot, and the wire carries HTTP/1.1 501 Unsupported method ('ET')
- werkzeug 3.1.3 dev server: follows chunked, the app sees an empty body, wsgi.input_terminated=True, CONTENT_LENGTH='6'
- h11 0.16.0 (the state machine uvicorn uses): follows chunked, emits EndOfMessage, leaves GET /admin HTTP/1.1 in trailing_data, and their_state is already DONE

Worth memorising 501 Unsupported method ('ET') — it does not mean the server lacks a method, it means the server mistook the tail of a body for a method name. When you see it, count the declared length before you go reading route tables.

The common version is quieter. Same stdlib server, a request with Transfer-Encoding: chunked and no Content-Length: the handler sees Content-Length as None and reads b'', then answers 200. The chunk stream 5\r\nhello is parsed as the next request line and the server replies 400 Bad request syntax — to the second request, long after the first one already returned 200. The application never learns its body was empty.

This happens daily in real projects, because requests switches to chunked whenever it is handed a generator. The raw request I captured had Transfer-Encoding: chunked and no Content-Length at all:

```
POST /u HTTP/1.1
Host: 127.0.0.1:60037
User-Agent: python-requests/2.31.0
Accept-Encoding: gzip, deflate
Accept: */*
Connection: keep-alive
Transfer-Encoding: chunked

3
a=1
4
&b=2
0
```

Send that to http.server and the client gets 200 while the server records b''. Shortest reproduction:

```
import http.server, socketserver, threading, requests

class H(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0)   # 0 for a chunked request
        body = self.rfile.read(n) if n else b''
        print('server saw', len(body), body)
        self.send_response(200)
        self.send_header('Content-Length', '2')
        self.end_headers()
        self.wfile.write(b'ok')
    def log_message(self, *a):
        pass

srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
port = srv.server_address[1]

def gen():
    yield b'a=1'
    yield b'&b=2'

r = requests.post('http://127.0.0.1:%d/up' % port, data=gen(), timeout=5)
print(r.status_code, r.content)      # 200 b'ok', server received 0 bytes
```

Two fixes exist: join the generator into bytes so Content-Length appears, or make the server support chunked. Do not expect requests to decide for you. The Python docs are blunt about it: Content-Length is set when the body is a str or bytes-like object, and **any other type (files and iterables in general) will be chunk-encoded**.

## Five silent rewrites of the boundary

Five situations swap the boundary without raising anything. That silence is the real cost.

**One: a length that is not plain decimal.** For Content-Length: 17.0, 0x11 and 17, 5, http.client hits ValueError inside int(), sets length = None and reads until close. If the peer closes, you get the full 17 bytes, 200, no exception — it looks healthy. Send the same field to the stdlib server and int() fails there too, so the handler reads 0 bytes. **One bad value, the client over-reads and the server under-reads.**

**Two: a negative length.** Content-Length: -1 is dropped on the client by if self.length < 0 (the source comment says ignore nonsensical negative lengths), again degrading to read-until-close. On the server, self.rfile.read(-1) means "read to EOF", so the handler blocks waiting for an EOF that never arrives. My client waited 4 seconds and received no status line. That is not an error, it is a hang.

**Three: a multi-coding Transfer-Encoding.** RFC 9112 Section 6.1 uses Transfer-Encoding: gzip, chunked as its own example. http.client decides chunked by exact equality on the whole field, tr_enc.lower() == "chunked", so gzip, chunked never matches and the entire chunked stream is handed to the caller as the body: I received the literal b'11\r\n{"ok":true,"n":7}\r\n0\r\n\r\n' with status 200 and no exception. urllib3 2.5.0 returns the same raw bytes through .data (the read() path), yet the same response object returns the decoded {"ok":true,"n":7} through stream(). requests uses stream(), which is why it looks fine there. I traced the branch in source — stream() has if self.chunked and self.supports_chunked_reads() while read() does not — but there is no upstream explanation for why read() bypasses chunked, so I am recording the measurement only.

**Four: a lenient chunk-size line.** RFC 9112 Section 7.1 defines chunk-size = 1*HEXDIG, no signs, no whitespace. http.client accepted 011, 0x11, 00011, +11,  11, 11  and 11;e=1, and returned 17 bytes every time, because it parses with int(line, 16) and all of those happen to parse. Letters do break it: zz yields IncompleteRead(0 bytes read), and requests is more explicit with InvalidChunkLength(got length b'zz\r\n', 0 bytes read). -11 raises ValueError: read length must be non-negative or -1.

**Five: a status code that erases the length rule.** 204 No Content with Content-Length: 17 and 17 bytes of body returns b'' on all three clients, status 204. Per Section 6.3 rule 1 that is correct: a 204 has no body. The trap is writing a body on a 204 in the first place — the server believes it sent data, the client discards it by spec, and nothing is logged.

## Troubleshooting: four errors you can reproduce in minutes

All four were produced on loopback ports on this machine; none is a paraphrased "typical error". Each comes with the shortest reproduction and the fix.

### Error one: BadStatusLine carrying debris from the previous body

**Symptom**: getresponse() on a reused connection raises http.client.BadStatusLine, and the string inside the exception is the tail of the previous response body followed by a real status line. Intermittent; retries sometimes succeed.

**Cause**: the upstream Content-Length is short. The missing bytes stay in the socket buffer, and when the second response arrives the client sees "debris + status line" as the first line. I reproduced it in two writes: header plus 12 bytes first, then 1.2 seconds later the remaining 5 bytes plus the second response. The exception text matched exactly. If those 5 bytes happen to be swallowed by the first read buffer, http.client discards them (RFC 9112 Section 6.3 allows discarding leftover data), which is why it looks intermittent.

**Fix**: correct the upstream arithmetic and assert the length on the client so a short body never reaches business code.

```
import http.client

def fetch(host, port, path):
    conn = http.client.HTTPConnection(host, port, timeout=5)
    conn.request('GET', path)
    resp = conn.getresponse()
    declared = resp.getheader('content-length')
    body = resp.read()
    if declared is not None and declared.strip().isdigit():
        if len(body) != int(declared):
            raise RuntimeError('framing mismatch: got %d, declared %s' % (len(body), declared))
    conn.close()
    return body
```

This does not catch the half where the debris was discarded, but it catches the half that silently poisons data — a body five bytes short reported as success.

### Error two: IncompleteRead says five bytes are missing, requests says ChunkedEncodingError

**Symptom**: reading the body raises IncompleteRead stating 17 bytes read and 5 more expected. Under requests the same response raises requests.exceptions.ChunkedEncodingError, with the same IncompleteRead(17 bytes read, 5 more expected) inside the message.

**Cause**: the declared length is larger than the body, or the upstream closed early. The requests exception name is misleading — that response had no Transfer-Encoding at all; requests wraps every "connection broke" case as ChunkedEncodingError. Catching it as "network flake, retry" buries a deterministic upstream defect forever.

**Fix**: separate transport interruption from a length mismatch. The first is retryable, the second is not.

```
import requests
from requests.exceptions import ChunkedEncodingError

try:
    r = requests.get(url, timeout=5)
    r.content
except ChunkedEncodingError as e:
    msg = str(e)
    if 'more expected' in msg:
        raise RuntimeError('upstream declared more bytes than it sent: %s' % msg)
    raise
```

### Error three: InvalidHeader says Content-Length has multiple unmatching values

**Symptom**: InvalidHeader: Content-Length contained multiple unmatching values (5, 17). Only through a proxy or gateway; direct to the same backend it never appears. It is raised inside getresponse(), so r.status_code is never available.

**Cause**: something on the path appended a second Content-Length with a different value. RFC 9112 Section 6.3 rule 5 makes that an unrecoverable error, and urllib3 complies — lengths = {int(val) for val in content_length.split(",")} raises InvalidHeader when the set holds more than one value. http.client does not comply: it takes the first line, reads 5 bytes and returns 200.

**Fix**: find who appends it. One command shows the difference:

```
curl -sv --http1.1 http://backend.local/health 2>&1 | grep -i -e content-length -e transfer-encoding
```

If direct is clean and the gateway adds a second one, look for the config that "fixes up" Content-Length there. There is no reliable client-side fallback — once http.client takes the first line, the 200 and the 5 bytes look completely normal.

### Error four: read length must be non-negative or -1

**Symptom**: reading the body raises ValueError: read length must be non-negative or -1, a message with nothing to do with HTTP, with the traceback ending in the sockets layer.

**Cause**: a negative chunk-size line such as -11. http.client parses it with int(line, 16) and passes -11 to read(), tripping the parameter check.

**Fix**: nothing for the client to repair; the upstream wrote a bad chunk size, typically a hand-rolled chunked writer or a hex format string that was accidentally signed decimal. The client can only classify the exception so it does not pollute business error handling:

```
import http.client

try:
    body = resp.read()
except http.client.IncompleteRead as e:
    body = e.partial            # bytes received so far, useful for logging
    raise RuntimeError('incomplete: %r' % (e,))
except ValueError as e:
    if 'non-negative' in str(e):
        raise RuntimeError('upstream sent a negative chunk size: %s' % e)
    raise
```

## The order to check when a connection is reused

Every framing symptom looks alike. This order saves time and every step has an executable check.

**Step 1, measure the gap.** Compare len(body) with getheader('content-length'). A positive gap means the declared length is too large (bytes missing, IncompleteRead territory); a negative gap means it is too small (debris that corrupts the next response). If the gap is zero and parsing still fails, framing is not your problem.

**Step 2, look for a second declaration.** r.getheaders() lists duplicates, while r.getheader('content-length') joins them into a string like '5, 17'. A comma there means the message is already unrecoverable per RFC; only some clients bother to report it.

**Step 3, confirm which field the peer honours.** For identical bytes, http.client, urllib3 and requests honour Transfer-Encoding, the stdlib http.server honours only Content-Length, and h11 honours Transfer-Encoding. Seeing both headers on a self-hosted service means one hop in the chain is not following the spec.

**Step 4, stop debugging over keep-alive.** Every "intermittent" framing bug becomes "always passes" on a short connection, because read-until-close ends the message and the debris dies with the socket. To reproduce, send two requests on one connection. To localise, widen the gap between them so the debris lands after the second request.

For how the cache layer interacts with entry validation, see the site's [eight silent defaults in HTTP cache headers and ETag](https://yaohehe.github.io/2026-11-17-http-cache-control-and-etag-eight-silent-defaults-en.html); a correct boundary plus a stale cache hit looks even more like "the content is wrong".

## When read-until-close is the honest answer

RFC 9112 Section 6.3 admits the limit outright: "Since there is no way to distinguish a successfully completed, close-delimited response message from a partially received message interrupted by network failure, a server SHOULD generate encoding or length-delimited messages whenever possible." The close-delimited rule cannot tell complete from truncated.

Two cases can rely on it: you control both ends and the connection is single-use anyway, or you are writing a compatibility layer for an old HTTP/1.0 server. Otherwise, if the body length is known, write Content-Length; if it genuinely is not known (streaming, upstream computing as it sends), use chunked and always write the terminating zero-length chunk.

One note for server authors: http.server honouring only Content-Length is not a bug report, it is a design boundary — it is a debugging server. To accept chunked requests, use h11, uvicorn or werkzeug, which implement RFC 9112 Section 6.3. Splitting a body into fields is a different question; the site's [multipart boundaries, three answers from the same bytes](https://yaohehe.github.io/2026-12-04-multipart-boundary-one-body-three-answers-en.html) covers "how a body is divided inside", while this article covers "where the body ends". They fail together often, but the debugging order is reversed: settle the boundary, then parse the fields.

A neighbouring trap is worth one link: whether the connection is still alive at all. A send() that succeeds while the peer is already gone was measured in [TCP socket liveness](https://yaohehe.github.io/2026-11-20-tcp-socket-liveness-send-succeeds-peer-already-gon-en.html). Framing errors and zombie connections appear together, and separating "bytes cut wrong" from "peer is gone" removes half the retries. Retries have their own defaults; [why retries never fire in urllib3 2.8.0 and tenacity 9.2.1](https://yaohehe.github.io/2026-10-24-retries-that-never-fire-urllib3-280-and-tenacity-en.html) covers both layers — but an IncompleteRead caused by a wrong length is not retryable.

## FAQ

**Q: Why does CPython's client not raise when Content-Length is five bytes short?**

A: It reads strictly by the declared length. Once 12 bytes are in, the message is complete by definition, and the remaining 5 bytes belong to no message, so there is nothing to raise about. RFC 9112 Section 6.3 lets a client discard leftover data after a response; http.client takes the discard route. The debris is either dropped (silent) or becomes the next status line when the next response arrives (BadStatusLine). Neither breaks the spec, so no exception is ever produced.

**Q: Why does Content-Length: 17, 17 work for one client and hang another?**

A: RFC 9112 Section 6.3 rule 5 permits a comma list when all values are valid and identical. urllib3 implements that: split on commas, dedupe, accept only a one-element set. http.client does not — it feeds the whole string to int(), fails, drops the length rule and reads until the peer closes. With a closing peer both look the same; with a persistent peer http.client waits for an EOF, measured as TimeoutError.

**Q: Why does a chunked-only request get 200 and an empty body from the stdlib http.server?**

A: Because BaseHTTPRequestHandler gets its body length only from Content-Length. Without that header it assumes no body, self.rfile.read(0) returns an empty string, and the response goes out as 200. The chunked data stays in the buffer and is parsed as the next request line, which is why the same connection also yields 400 Bad request syntax. The data was not rejected, it was reinterpreted.

**Q: Content-Length and Transfer-Encoding both present — which one do I follow?**

A: Transfer-Encoding, per RFC 9112 Section 6.3 rule 3, and the same rule says such a message ought to be handled as an error. All three Python clients follow chunked, which is the correct side; the stdlib http.server follows Content-Length, so identical bytes produce two different boundaries and the leftover tail surfaces as 501 Unsupported method ('ET'). The fix belongs on the server: per Section 6.1 it must close the connection after answering.

**Q: How do I tell a framing bug from a JSON bug?**

A: Compare len(body) against the declared value. Unequal means framing; equal but json.loads fails means content. Equal, parses fine, yet fields are missing — check whether a 204 or 304 erased the body, since those status codes forbid a body and any bytes you write are discarded by the client.

## Closing

Compressed to one line: **an HTTP/1.1 boundary is not a number, it is a priority chain, and implementations walk it to different depths**. The same Content-Length: 17, 17 is 17 bytes to urllib3 and read-until-close to http.client. The same chunked request leaves requests fine and arrives empty at http.server. The same gzip, chunked response hands http.client the entire chunk stream as its body. None of them raises.

Next time you see an intermittent JSON parse failure, an intermittent 501, or an intermittent empty body, do not start with business code. Measure how many bytes len(body) differs from the declared length. That gap is the fingerprint of a framing bug, and framing bugs never complain out loud.
