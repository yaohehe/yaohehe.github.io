---
title: "requests and httpx Ship Six Defaults You Never Wrote"
lang: en
slug: 2026-12-14-requests-and-httpx-ship-six-defaults-you-never-wro-en
published: 2026-12-14
html_url: https://yaohehe.github.io/2026-12-14-requests-and-httpx-ship-six-defaults-you-never-wro-en.html
kind: technical
tags: [HTTP client, defaults, Python]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-14-requests-httpx.html
---

The two libraries look almost identical at the call site, so swapping client.get(url) usually raises nothing. What happens on the wire is a different story: each client silently fills in a timeout, a redirect policy, a pool size, an idle-connection lifetime, a proxy source and a decoder. None of that appears in your call, which is exactly why migrations miss it and code review never catches it.

Everything below is measured, not paraphrased from a docs page. I actually ran both clients side by side. Environment: Windows 11 10.0.26300, CPython 3.13.14, requests 2.31.0, httpx 0.29.0. httpx went into an isolated directory, the server was a ThreadingHTTPServer I started on the same machine on a random port, and every request bypassed the system proxy except in the section that is about proxies.

*Traffic through two clients · diagram drawn from this article*

## One table: what each client brings from the factory

| Item | requests 2.31.0 | httpx 0.29.0 |
|---|---|---|
| Default timeout | none (timeout=None) | Timeout(5.0) on connect, read, write and pool |
| Follows redirects | yes | no |
| Redirect limit | 30 hops | 20 hops |
| Idle connection lifetime | never expired | 5.0 seconds |
| Pool ceiling | pool_maxsize=10, not a hard cap | max_connections=100, a hard cap |
| Idle connections kept | pool_connections=10 | max_keepalive_connections=20 |
| Proxy source | env vars plus OS bypass rules | env vars plus OS registry proxy, loopback included |
| Decoding without charset | text/* decoded as ISO-8859-1 | fixed utf-8 with replace |
| Error root class | RequestException | HTTPError |

Only two rows here are things the front page of the docs tells you: the timeout and the redirect default. The rest sit in API details, in source, or in documentation that describes a different version than the one you installed.

## Time: one client has no timeout at all, the other has five seconds

The server slept 7 seconds before answering. requests.get() with no timeout argument: 200 after 7.01 seconds, body intact. httpx.get() with no timeout argument either: httpx.ReadTimeout: timed out at 5.23 seconds.

Both docs are blunt about it. requests says "By default, requests do not time out unless a timeout value is set explicitly. Without a timeout, your code may hang for minutes or more." httpx says "The default behavior is to raise a TimeoutException after 5 seconds of network inactivity."

That 5 is not one of four numbers, it is all four: connect=5.0 read=5.0 write=5.0 pool=5.0. That matters when a pool queues, because waiting more than 5 seconds for a slot raises PoolTimeout, not a connection error at all. Timeouts and retries are separate layers, and how retry counts multiply on top of a timeout is something I measured in this piece on [requests 2.34.2 with tenacity](https://yaohehe.github.io/2026-10-24-retries-that-never-fire-urllib3-280-and-tenacity-en.html).

## The 5 seconds is a gap between bytes, not a total budget

The easy misreading is "httpx kills any download longer than 5 seconds". It does not. The server sent 24 bytes in 6 chunks with 1.5 seconds between them, 9 seconds in total. With the httpx default: finished normally in 7.55 seconds. With requests.get(..., timeout=5): finished normally in 7.53 seconds.

Both timeouts measure the wait for the next chunk, not wall clock. httpx defines read timeout as "the maximum duration to wait for a chunk of data to be received". requests puts it as "the number of seconds that the client will wait between bytes sent from the server" and adds "Neither the connect nor read timeouts are wall clock."

Practical consequence: an endpoint that dribbles 1 KB per second for ten minutes slips past httpx's 5 second default untouched. To cap total duration you have to time it yourself, or count bytes while streaming.

## Redirects: one follows to the end, one hands you the 302

Hit an address that answers 302. requests: final status_code is 200, history holds the 302, response.url already points at the target. httpx: status_code is 302, the body is empty, the target sits in response.headers['location'], and response.url is still the original.

Both docs state this. The httpx compatibility guide puts it in bold: "Unlike requests, HTTPX does **not follow redirects by default**." The stated reason is that automatic redirects hide unnecessary network calls. A 50% difference in redirect budget follows from the same design split: a self-redirecting loop made requests raise TooManyRedirects after 31 server-side hits and httpx after 21, matching Session().max_redirects == 30 and Client().max_redirects == 20.

What makes this expensive is that nothing errors out during a migration. You just find an endpoint returning 302 with an empty body, and start digging through business logic. API gateways, short links, OAuth callbacks and pre-signed object-storage URLs all depend on redirects. Each hop also carries its own response headers, and whether a cache serves the next one depends on those headers, which I went through in [the HTTP cache piece](https://yaohehe.github.io/2026-11-17-http-cache-control-and-etag-eight-silent-defaults-en.html).

## Who drops the idle connection after five seconds

Two requests on one connection, 6 seconds apart, judged by the client source port the server sees.

requests.Session(): port 59842 to 59842, same TCP connection. httpx.Client(): 21504 becomes 28170, a new connection. Set httpx keepalive_expiry to 30 seconds, wait 6 seconds again: 28173 to 28173, reused.

httpx's default keepalive_expiry=5.0 means an idle connection may be dropped after 5 seconds. requests has no equivalent expiry and keeps the connection until the peer closes it. The cost is invisible: batch jobs that pause a few seconds between small requests (pagination, backoff against a rate limiter) reopen TCP every round, and over HTTPS that is a full TLS handshake every round. Latency looks fine, connection counts and CPU do not.

## The two pool numbers mean different things

pool_maxsize=10 and max_connections=100 sit in the same row of a comparison table, but they are not the same kind of number.

On requests, an HTTPAdapter(pool_connections=1, pool_maxsize=2, pool_block=False) against a server that sleeps 1 second per request, 4 concurrent threads: the server saw 4 requests in flight at once and finished in 1.02 seconds. So pool_maxsize=2 did not cap concurrency at 2. It sizes how many idle connections get kept; extras are closed after use. Flip the same adapter to pool_block=True and in-flight drops to 2 with 2.01 seconds.

On httpx, Limits(max_connections=2) with 4 concurrent requests: in-flight peak is exactly 2, total 2.02 seconds, the extra two queued. It is a hard cap, and queueing past the pool timeout (5 seconds by default) raises PoolTimeout.

Put together: requests defaults to pool_maxsize=10 with no blocking, which reads as "keep up to 10 idle connections, never cap concurrency". httpx defaults to a hard ceiling of 100. Against an internal service those are equivalent; against a rate-limited third party, the first one will actually fire.

## Thirty concurrent requests: neither default got in the way

Same server, 1 second per request, 30 threads. requests defaults: 1.58 seconds, server peak in-flight count 31 (the counter catches teardown noise). httpx defaults: 1.16 seconds, peak 30. That is a single sample and does not support a "faster" claim. The only thing it shows is that neither default pool was the bottleneck at this size.

## Request headers: five lines on the wire, differing in order

A raw socket captured the actual bytes. requests sent Host, User-Agent: python-requests/2.31.0, Accept-Encoding: gzip, deflate, Accept: */* and Connection: keep-alive. httpx sent Host, User-Agent: python-httpx/0.29.0, Accept: */*, Accept-Encoding: gzip, deflate and Connection: keep-alive.

All five are there, in different order, with different user agents, and with identical Accept-Encoding because neither brotli nor zstandard is installed here. Install either and each client adds the corresponding token. After the headers comes the body, and how that body gets split into parts and where the boundary string goes is covered in [this multipart piece](https://yaohehe.github.io/2026-12-04-multipart-boundary-one-body-three-answers-en.html).

This section almost went out wrong. On the first pass httpx showed only four headers and Connection had vanished, which nearly became the claim "httpx does not send Connection". The system proxy had eaten that header. Bypassing the proxy, all five were back. Any byte you capture off a network goes through somebody; confirm who.

## Proxies: one client asks the proxy about loopback

urllib.request.getproxies() on this machine reads http://127.0.0.1:3067 out of the OS registry, with no no entry. Against 127.0.0.1:59999, a port with nothing listening, httpx under default settings returned 502 with a 12 byte Bad Gateway body: the request went to the proxy. With trust_env=False or NO_PROXY=127.0.0.1 it became ConnectError [WinError 10061]. requests returned ConnectionError straight away and never touched the proxy.

The reason is in the source. httpx's get_environment_proxies() builds its bypass rules only from the no entry returned by getproxies(), and its own comment says it "falls back on System Registry and Config for proxies on Windows and macOS". requests calls should_bypass_proxies(), which calls proxy_bypass(hostname) -- on Windows that consults the system list of local addresses that skip the proxy, so loopback resolves to a direct connection.

For local development, internal services and sidecar calls this changes the outcome outright: the same code, a different client, and a request that used to reach localhost now goes through a corporate proxy and comes back 502 or lands in an audit log. Connection liveness follows a different rulebook again -- the first send after a peer has closed can still succeed -- which I measured in [the TCP socket piece](https://yaohehe.github.io/2026-11-20-tcp-socket-liveness-send-succeeds-peer-already-gon-en.html).

## Decoding: with no charset, the two clients take different roads

The server returned Content-Type: text/plain with no charset, body 8 bytes of GBK for a short Chinese phrase. requests reported encoding as ISO-8859-1, produced mojibake, and guessed Big5 for apparent_encoding. httpx reported utf-8 and produced a run of replacement characters.

Swapping in a 58 byte body changed nothing in direction: requests still decoded as ISO-8859-1 (guessing GB18030 this time), httpx still used utf-8. Neither client detects the real encoding from the body. Only when the server writes charset=gbk into the header do both decode the phrase correctly.

One documentation gap is worth recording. The httpx compatibility guide says "HTTPX makes a guess at the encoding to use for decoding the response using charset_normalizer". But in 0.29.0, Client.__init__ has default_encoding: str | Callable = "utf-8", and sniffing only happens if you pass a callable. On a default install it does not guess: utf-8 with errors="replace". Get it wrong and you get replacement characters, no exception, no warning.

That silence is the real problem. The decoded string has the right length and type, writes into a database without complaint, and the content is garbage. requests' ISO-8859-1 path is just as silent, and arguably worse, because the output reads like another language rather than obvious mojibake.

## Error trees: same names, different roots

| Situation | requests | httpx |
|---|---|---|
| Connection refused | ConnectionError | ConnectError under NetworkError |
| Connect-phase timeout | ConnectTimeout (also a ConnectionError and a Timeout) | ConnectTimeout under TimeoutException |
| Read-phase timeout | ReadTimeout (a Timeout, not a ConnectionError) | ReadTimeout under TimeoutException, not NetworkError |
| Too many redirects | TooManyRedirects | TooManyRedirects |
| Bad JSON | requests.exceptions.JSONDecodeError | json.decoder.JSONDecodeError |
| Root | RequestException | HTTPError |

Three traps live in that table. First, requests' ConnectTimeout inherits both ConnectionError and Timeout, while ReadTimeout inherits only Timeout, so except requests.ConnectionError catches connect timeouts and quietly misses read timeouts. Second, httpx's TimeoutException is not a NetworkError, so except httpx.NetworkError catches no timeout at all. Third, bad JSON: requests wraps the standard-library error, httpx raises the standard one, so the same except clause cannot cover both.

## Three real errors, quoted verbatim

- ValueError: Invalid timeout (1, 2, 3). Pass a (connect, read) timeout tuple, or a single float to set both timeouts to the same value. -- requests accepts a scalar or a pair only; a triple blows up right there.
- ValueError: httpx.Timeout must either include a default, or set all four parameters explicitly. -- httpx.Timeout(read=None) does not mean "disable read timeout"; you pass a default, or all four values.
- requests.exceptions.JSONDecodeError versus json.decoder.JSONDecodeError -- one bad payload, two different classes, and a shared handler misses one side.

One judging rule also needs saying: on the same machine and the same closed port, requests raised ConnectTimeout with timeout=2 and ConnectionError with timeout=5. On Windows a closed port can hit the connect timeout first, so do not infer the cause from the class name. Read __cause__ and the message.

## Seven lines to change when moving to httpx

- Set the timeout explicitly: httpx.Client(timeout=httpx.Timeout(30.0)). For requests parity, timeout=None.
- Enable redirects explicitly: httpx.Client(follow_redirects=True), or per request.
- response.url is a URL object; wrap it in str() before concatenation.
- response.next is named next_request in httpx.
- Rewrite except clauses: RequestException to HTTPError, ConnectionError to NetworkError, Timeout to TimeoutException.
- Add trust_env=False (or a NO_PROXY entry) for loopback and internal calls, or the OS proxy takes them.
- Raise keepalive_expiry for bursty small requests; the 5 second default reconnects every batch that pauses longer than that.

## What this article did not test

HTTP/2 was confirmed only at the documentation level: it needs http2=True and the optional h2 package, and I had no TLS plus ALPN server here, so there is no negotiation data. TLS verification, .netrc, custom HTTPAdapter retry policies and httpx mounts routing are also uncovered. The OS was Windows only; proxy_bypass consults a different source on Linux and macOS, so the proxy section does not transfer.

## FAQ

**Q:** Both libraries are already in the codebase. Can I migrate only one side?

Yes, but decide who owns the timeout. The usual incident is a path that ran fine on httpx's 5 second default and then, on the requests side with no timeout, a slow endpoint saturates the thread pool. Inject timeout and follow_redirects in your wrapper rather than relying on either library's defaults.

**Q:** Does httpx's 5 second default make large downloads unsafe?

No. It caps the gap between received chunks, not total duration. A download that keeps delivering data is never cut off; only a stall longer than 5 seconds raises ReadTimeout. Cap the total yourself if you need to.

**Q:** Does disabling trust_env drop a proxy my company requires?

Yes. trust_env=False also ignores HTTP_PROXY, HTTPS_PROXY and NO_PROXY. The safer route is to keep trust_env=True and put internal and loopback addresses into NO_PROXY.

**Q:** Will these defaults change in a future release?

Probably. Every number here belongs to requests 2.31.0 and httpx 0.29.0, measured on 2026-12-14. Turn them into an assertion test before you upgrade and you will know within one run.
