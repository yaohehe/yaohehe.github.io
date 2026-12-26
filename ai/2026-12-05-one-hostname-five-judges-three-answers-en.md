---
title: "One Hostname, Five Judges, Three Answers"
lang: en
slug: 2026-12-05-one-hostname-five-judges-three-answers-en
published: 2026-12-05
html_url: https://yaohehe.github.io/2026-12-05-one-hostname-five-judges-three-answers-en.html
kind: technical
tags: [getaddrinfo, hostname resolution, Python]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-05-getaddrinfo-inet_aton.html
---

Last week I traced a hole in an internal URL allowlist. The review side asked ipaddress whether a value was a private address; the connect side handed the same raw string to urllib. Both halves were written correctly. Together they let through a string the reviewer called "not an IP" and the resolver turned into 127.0.0.1.

So I turned it into an experiment. Everything below ran on Windows 11 build 26300 with CPython 3.13.14, on one machine, with a loopback HTTP server bound only to 127.0.0.1 as a control. Nothing here is inferred from documentation; each number came out of a run I did myself.

This post carries no affiliate links.

*The five gates between a hostname and a socket · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## The ledger: five entry points, three answers

Python has five places that will answer "is this an address". I fed ten strings that all look like IPv4 addresses into all five. They split into three groups: this is 127.0.0.1, this is invalid, this domain does not exist.

| String | ipaddress | inet_aton | AI_NUMERICHOST | gethostbyname | no flags |
|---|---|---|---|---|---|
| 127.0.0.1 | valid | 127.0.0.1 | 127.0.0.1 | 127.0.0.1 | 127.0.0.1 |
| 127.1 | invalid | 127.0.0.1 | 127.0.0.1 | refused | not found |
| 127.0.1 | invalid | 127.0.0.1 | 127.0.0.1 | refused | not found |
| 0177.0.0.1 | invalid | 127.0.0.1 | 127.0.0.1 | refused | not found |
| 0x7f.1 | invalid | 127.0.0.1 | 127.0.0.1 | refused | not found |
| 0x7f.0.0.1 | invalid | 127.0.0.1 | 127.0.0.1 | refused | not found |
| 2130706433 | invalid | 127.0.0.1 | 127.0.0.1 | refused | not found |
| 127.0.0.01 | invalid | 127.0.0.1 | 127.0.0.1 | refused | not found |
| 0 | invalid | 0.0.0.0 | 0.0.0.0 | refused | not found |
| 1.2.3.256 | invalid | error | refused | refused | not found |

Exactly one of the ten passed ipaddress, so 90% were rejected there. The same batch: inet_aton accepted nine and rewrote seven of them into 127.0.0.1.

The point is not who is right. The point is that **one string is interpreted differently at different doors, and every door lives in the same standard library**. Your allowlist and your actual request are probably standing at opposite ends of that table.

The URL parser does not help either: urlparse('http://0177.0.0.1/x').hostname returns '0177.0.0.1' unchanged, no normalization at all. That is the same theme as the earlier piece on [seven silent rewrites in urllib.parse](https://yaohehe.github.io/2026-11-28-seven-silent-url-rewrites-in-urllibparse-en.html), one layer down. That article asked how a string gets rewritten; this one asks how the rewritten string becomes an address.

## Default one: without a family, you do not get one address

getaddrinfo('localhost', 80) with no family and no socket type returns **two** entries: ::1 first, then 127.0.0.1. That is not an accident. Microsoft's documentation says it outright: "If the pNodeName parameter points to a string equal to localhost, all loopback addresses on the local computer are returned."

So "take the first one" is a quiet bug. I started a server bound only to 127.0.0.1 and wrote two clients:

```
gai = socket.getaddrinfo('localhost', port, 0, socket.SOCK_STREAM)
s = socket.socket(gai[0][0], gai[0][1])
s.connect(gai[0][4])
```

It raised TimeoutError: timed out while the service was listening perfectly. The address was wrong. Replacing those three lines with socket.create_connection(('localhost', port), timeout=3) connects immediately, and the peer is ('127.0.0.1', port). create_connection walks the list; I only tried one row of it.

http.client.HTTPConnection('localhost', port) uses the walking version, so it survives. What breaks is hand-rolled loop code that runs exactly one iteration. The Python docs are explicit: "These addresses should generally be tried in order until a connection succeeds."

I also checked the hosts tier: this machine's hosts file maps kubernetes.docker.internal to 127.0.0.1 and host.docker.internal to 192.168.31.162, and both resolve. Neither name exists in DNS, so the resolver really does read that tier — getfqdn('127.0.0.1') even returned the hosts name.

In the other direction, gethostbyname('localhost') returns a single 127.0.0.1 because it only speaks IPv4, and gethostbyname_ex('localhost') returns a triple whose first element is not 'localhost' but the machine name. **One name, three different "primary answers" inside one module.**

## Default two: a numeric service silently wraps the port

The second argument does not have to be an integer. It accepts service names and numeric strings, and I fed it fourteen samples:

| service argument | resulting port |
|---|---|
| http | 80 |
| https | 443 |
| domain | 53 |
| HTTP | 80 |
| 80 | 80 |
| 080 | 80 |
| 65535 | 65535 |
| 65536 | 0 |
| 70000 | 4464 |
| 99999 | 34463 |
| 123456 | 57920 |
| 131071 | 65535 |
| 131072 | 0 |
| empty string | 0 |
| http-alt | error |

65536 becomes 0, 99999 becomes 34463, 131072 becomes 0. Every one of those is **the port modulo 65536**, and not a single warning appeared. That is worse than an exception: an exception sends you looking, but a wrapped port still connects — as long as something happens to listen on the wrapped number.

http-alt is the only sample that failed, because service names are not computed, they are looked up: getservbyname('http') gives 80 and getservbyname('http-alt') raises OSError: service/proto not found. The name path is strict, the numeric path is loose, and both share one argument slot.

## Default three: without AI_NUMERICHOST, an IP-looking string still goes to DNS

Why is 0177.0.0.1 equal to 127.0.0.1 inside inet_aton? Because it is not an "IPv4 dotted quad" check at all. It inherits the grammar of C's inet_aton(). The Linux man page lists four accepted forms — a.b.c.d, a.b.c, a.b, a — and then adds: "In all of the above forms, components of the dotted address can be specified in decimal, octal (with a leading 0), or hexadecimal, with a leading 0X."

That same man page ships an example whose output is 127.0.0.1 for the input 0x7f.1. I reproduced it character for character.

Python's docs do not hide this. One note says "inet_aton() also accepts strings with less than three dots; see the Unix manual page inet(3) for details." Another says "exactly what is valid depends on the underlying C implementation of inet_aton()."

The catch is that getaddrinfo does **not** perform that conversion by default. Microsoft splits the two modes: "If neither AI_CANONNAME nor AI_NUMERICHOST is used, the getaddrinfo function attempts resolution. If a literal string is passed getaddrinfo attempts to convert the string, and if a host name is passed the getaddrinfo function attempts to resolve the name." And: "When the AI_NUMERICHOST bit is set, the pNodeName parameter must contain a non-NULL numeric host address string, otherwise the EAI_NONAME error is returned. This flag prevents a name resolution service from being called."

Measured here: under AI_NUMERICHOST, 0177.0.0.1, 0x7f.1, 127.1 and 2130706433 all resolve to 127.0.0.1. **Remove the flag and all four become "no such domain"** (Errno 11001). Same function, same string, one flag: from "this is the local box" to "this does not exist."

That is the full shape of the allowlist gap. The review side calls inet_aton or ipaddress; the connect side calls plain getaddrinfo. The two verdicts can be opposite, and **the failure runs both ways**: you may admit what you meant to block, or block what you meant to admit.

## Default four: passing None gives you loopback, not a wildcard

This one catches somebody every year. Four spellings, four meanings:

- getaddrinfo(None, 8080): loopback, ::1 and 127.0.0.1
- None plus AI_PASSIVE: wildcard, :: and 0.0.0.0
- getaddrinfo('', 8080): every registered local address, 7 entries here, including link-local and private ranges
- getaddrinfo('localhost', 8080): loopback, 2 entries

Microsoft writes the first two as mirror images: with AI_PASSIVE unset and a NULL host, "the IP address portion of the socket address structure is set to the loopback address"; only with AI_PASSIVE set does it become INADDR_ANY and IN6ADDR_ANY_INIT.

So a server that forgets AI_PASSIVE listens on loopback: reachable from the same box, logs look normal, nobody outside can connect, and nothing reports an error. The empty string is subtler still: it does not mean "unspecified", it means "all local addresses", and the count depends on how many interfaces the machine has.

One asymmetry in the same call is worth recording: with AI_CANONNAME set, the IPv6 entry carried a canonical name and the IPv4 entry carried an **empty string**. Microsoft warns about exactly this: "The getaddrinfo function can return success when the AI_CANONNAME flag is set, yet the ai_canonname member in the associated addrinfo structure is NULL."

I also tried AI_ADDRCONFIG: with and without it, the two entries were identical here (::1 and 127.0.0.1 both survived). The documentation says a loopback address "is not considered a valid global address", but **do not count on it to filter out ::1** — on this machine it changed nothing.

## Default five: a non-ASCII name is folded into ASCII first

When getaddrinfo receives a non-ASCII name, it runs one IDNA encode using Python's built-in idna codec — IDNA2003 with nameprep. RFC 3491 describes its whole job in two lines: "This profile specifies mapping using the following tables from STRINGPREP: Table B.1, Table B.2" and "This profile specifies using Unicode normalization form KC."

B.1 is "commonly mapped to nothing", B.2 is case folding, then NFKC on top. I tested four inputs:

| Input | encode('idna') result | resolution |
|---|---|---|
| fullwidth letters, example.com | example.com | 172.66.147.243 |
| fullwidth uppercase with ideographic full stop | example.com | 172.66.147.243 |
| example, ideographic full stop, com | example.com | 172.66.147.243 |
| ex, zero-width space, ample.com | example.com | 172.66.147.243 |

**Four visually different domains, one address at the resolver.** No homograph, no visual deception: drop a zero-width character into the string and the equality check fails while the resolver happily connects. If your allowlist compares strings with ==, it stops none of those four rows.

Two side notes. münchen.de is encoded to xn--mnchen-3ya.de and resolves — that path works. 例子.测试 also encodes cleanly to xn--fsqu00a.xn--0zwm56d but returns 11001, because that domain genuinely has no record. Names under example never resolve at all, per RFC 6761.

There is also an entry point that skips the folding: **bytes are not normalized**. getaddrinfo(b'localhost', 80) works, but passing the UTF-8 bytes of münchen.de returns 11001 — the bytes are treated as the name verbatim, with no idna step.

## Default six: two exception types, three orders of magnitude in latency

Most people write except socket.gaierror and stop. In my runs, half the failures did not come from it.

```
socket.getaddrinfo('localhost..', 80)
socket.getaddrinfo('a' * 64 + '.invalid', 80)
socket.getaddrinfo('a' * 63 + '.invalid', 80)
```

The three outcomes are UnicodeEncodeError: label empty, UnicodeEncodeError: label too long, and gaierror: [Errno 11001]. Sixty-three is the divide: 63 a's finish encoding, reach DNS, and come back 11001; 64 a's are stopped inside idna at position 0-63. localhost.. dies in the same stage.

The two families share no base class you can catch once. UnicodeEncodeError descends from ValueError; gaierror descends from OSError.

Latency is the nastier half. Same "resolution failed", measured spread:

- 127.1 about 0.4 ms
- 0x7f.1 about 0.4 ms
- 1.2.3.256 about 0.4 ms
- nonexistent-1205.invalid about 39 ms
- 2130706433 about 2709 ms
- 0 about 2698 ms

The first three are rejected locally in under a millisecond. The last two are bare digit strings that get sent to DNS as names, and wait 2.7 seconds before returning 11001. A client with timeout=1 never sees gaierror on 2130706433; it sees TimeoutError. **One cause, and the exception you get depends on your timeout setting.**

## Default seven: whether to use a proxy is a sixth judge

This sixth judge shares no code with the other five. It was not in the plan, but it explains the other half of the symptoms. On this machine HTTP_PROXY, http_proxy and NO_PROXY are all empty, yet urllib.request.getproxies() returned a proxy. The docs say: "It scans the environment for variables named <scheme>_proxy ... and when it cannot find it, looks for proxy information from System Configuration for macOS and Windows Systems Registry for Windows."

In other words, **no environment variable does not mean no proxy**. The registry here has ProxyEnable=1, a ProxyServer pointing at 127.0.0.1:7890, and a semicolon-separated ProxyOverride list that includes 127.*.

The bypass decision itself comes down to one line in the source:

```
elif fnmatch(host, test):
    return True
```

fnmatch — glob matching on a string, not IP semantics. Nine hosts, measured:

| host | proxy_bypass |
|---|---|
| 127.0.0.1 | True |
| 127.1 | True |
| 127.0.0.01 | True |
| 2130706433 | True (no dot, matches the local rule) |
| localhost | True |
| LOCALHOST | True |
| localhost. | False |
| 0177.0.0.1 | False |
| 0x7f.1 | False |

127.1 and 0177.0.0.1 are the same address to inet_aton; one bypasses the proxy, one does not. localhost. and localhost are also the same address, split the same way — because the "no dot means local" rule only asks whether the host contains a dot, and a trailing dot voids the whole rule.

What it costs in practice: urlopen('http://0177.0.0.1:port/') hung until the 3-second timeout, while the same URL through ProxyHandler({}) returned URLError: <urlopen error [Errno 11001] getaddrinfo failed> in 5 ms. 127.1 bypasses the proxy, so it fails with 11001 either way.

One honest boundary: localhost. has bypass False, yet urlopen still returned 200 here, because the request went to the proxy and the proxy could reach the local server. Bypass False means "hand it to the proxy", not "this will fail". Whether it fails depends on whether the proxy recognizes the name.

## Failures I actually hit

**Failure one: socket.gaierror: [Errno 11001] getaddrinfo failed**

Cause: the name does not exist, or it looks like an IP but is not a legal IPv4 (1.2.3.256). Note that Windows reports 11001, not Linux's -2; code that hardcodes the number breaks when you change platforms. Fix: catch the exception type. If you need the reason, confirm the platform before reading e.errno, or use AI_NUMERICHOST to separate "literal" from "name" explicitly.

**Failure two: UnicodeEncodeError: 'idna' codec can't encode character '\x2e' in position 10: label empty**

Cause: a doubled trailing dot in localhost.., or any two consecutive dots, leaving an empty label. Fix: split on dots and drop empty labels before calling the resolver.

**Failure three: UnicodeEncodeError: 'idna' codec can't encode characters in position 0-63: label too long**

Cause: one label over 63 characters. It never degrades into gaierror; it is raised inside idna. Fix: except (socket.gaierror, UnicodeError).

**Failure four: TimeoutError: timed out**

Cause: taking entry zero from getaddrinfo, which is ::1, while the service only listens on IPv4. It looks like the service is down; the address was wrong. Fix: use socket.create_connection, or iterate the returned list yourself and keep the last real exception.

**Failure five: URLError: <urlopen error [Errno 11001] getaddrinfo failed> and InvalidURL: URL can't contain control characters**

Cause: the first is a resolution failure inside the proxy path — the same URL still returns 11001 with the proxy off, but in 5 ms instead of 3 s. The second is a trailing space in '127.0.0.1 ': inet_aton tolerates it, http.client does not. Fix: strip() the host before parsing the URL, but **never use inet_aton as a validity check** — it accepts the space too.

## Three fixed spellings

First, never take entry zero on the connect side. Let the library walk the list:

```
sock = socket.create_connection(('example.test', 443), timeout=5)
```

Second, the review side and the connect side must call the same function, and both must judge the addresses that come back. The order is: get sockaddr from getaddrinfo, judge the IP inside that sockaddr, and connect to that same sockaddr — **do not throw the result away and reconnect with the original string**, which splits judgement and execution back into two rulers.

```
infos = socket.getaddrinfo(host, port, socket.AF_UNSPEC, socket.SOCK_STREAM)
for fam, typ, proto, canon, sa in infos:
    if ipaddress.ip_address(sa[0]).is_private:
        continue
    sock = socket.socket(fam, typ, proto)
    sock.settimeout(5)
    sock.connect(sa)
```

Third, validate the port yourself. The service slot takes strings, takes names, and silently wraps out-of-range numbers; keeping the 1-to-65535 check in your own code is cheaper than debugging why port 0 never connects.

This "which table supplies the default" question is the same one as in the earlier piece on [Python's default encoding](https://yaohehe.github.io/2026-11-25-python-default-encoding-six-defaults-in-one-proces-en.html): when you omit an argument, where does the interpreter look, and when did that table change? Name resolution just moves the question one step earlier.

## Scope of this test

One sentence from the Python docs has to be quoted verbatim: "The behavior with default values of family, type, proto and flags is system-specific."

So "0177.0.0.1 is treated as a domain when no flag is set" is a **result from this Windows 11 box**, not a general law. On Linux, getaddrinfo may well treat the same string as a literal — I have no Linux environment here and will not claim otherwise. The inet(3) man page is Linux documentation; I use it only to explain why the grammar is that wide, not as measurement.

The proxy section depends on this machine's registry ProxyOverride; another machine gives another table. What transfers is the method, not the table. I did not test AI_ADDRCONFIG on an IPv6-only network, and the order of the two localhost entries describes only this box; the docs say order is system-specific.

## Questions I expect

**Q: Why is ::1 first for getaddrinfo('localhost')?**

**A:** Microsoft's docs state that localhost returns every loopback address. The order is chosen by the system, and the Python docs say the default behaviour "is system-specific" and tell you to try the list in order. First is not the same as most likely to succeed.

**Q: Should I still use inet_aton?**

**A:** Not as a validator. It passes through C library grammar: fewer than three dots, octal, hexadecimal, and even a trailing space. Validate with ipaddress (strict), connect with the sockaddr that getaddrinfo returned, and keep the two jobs separate.

**Q: Can AI_ADDRCONFIG remove ::1?**

**A:** Not here — the returned pair was identical with and without it. The docs only say loopback is not a valid global address; they do not promise to change the localhost result set. If you need IPv4, pass AF_INET explicitly.

**Q: Why do internationalized domains resolve sometimes and return 11001 other times?**

**A:** Encoding almost always succeeds (例子.测试 becomes xn--fsqu00a.xn--0zwm56d); the failure is in DNS, and no A or AAAA record means 11001. The direction that actually bites is the opposite one: fullwidth letters, an ideographic full stop and a zero-width space are all folded to plain ASCII by nameprep, so two different-looking domains resolve to the same host and a string allowlist never notices.

What happens after the connection is a different layer: whether it is still alive belongs to [TCP liveness](https://yaohehe.github.io/2026-11-20-tcp-socket-liveness-send-succeeds-peer-already-gon-en.html), and whether the peer is who it claims belongs to [certificate chain verification](https://yaohehe.github.io/2026-11-23-tls-verify-six-failures-and-one-silent-downgrade-en.html). This layer does one job: turn one string into a list of addresses worth trying, and decide what a failure looks like.
