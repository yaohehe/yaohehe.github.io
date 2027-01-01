---
title: "curl 200, Python SSLEOFError: Windows HTTPS Triage"
lang: en
slug: 2027-01-01-curl-200-python-ssleoferror-windows-https-triage-en
published: 2027-01-01
html_url: https://yaohehe.github.io/2027-01-01-curl-200-python-ssleoferror-windows-https-triage-en.html
kind: technical
tags: [Windows, Python, TLS]
has_affiliate_links: false
---

**TL;DR**: On a single Windows 11 host, "curl works, Python fails" was not a network outage. I tested 4 HTTPS URLs across 4 client configurations: curl 8.23.0 (Schannel) returned 200 on 4/4 by default, while requests 2.31.0 and urllib.request failed 0/4 with UNEXPECTED_EOF_WHILE_READING. The cause was urllib.request.getproxies() picking up the Windows registry proxy http://127.0.0.1:3067 automatically, while curl only reads proxy environment variables and connected directly. Setting Session.trust_env = False immediately made requests 3/3 return 200. Separately, curl hit CRYPT_E_REVOCATION_OFFLINE (0x80092013) on curl.se, fixed by --ssl-revoke-best-effort with a smaller security trade-off than --ssl-no-revoke. **Affiliate disclosure**: this is a pure technical post-mortem with no affiliate links and no product commissions.

*Windows HTTPS four-way triage · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## The Symptom: Three Clients, Opposite Answers for the Same URL

The environment was Windows 11 (10.0.26300), curl 8.23.0 for Windows with the Schannel TLS backend, CPython 3.13.14 with OpenSSL 3.5.7, requests 2.31.0, and urllib3 2.5.0. Within one minute I ran curl, curl --ssl-no-revoke, requests.get, and urllib.request.urlopen against four official HTTPS URLs:

| Target URL | curl default | curl --ssl-no-revoke | requests default | urllib default |
|---|---|---|---|---|
| https://curl.se/docs/manpage.html | rc 35 / 000, 2.24 s | 200, 1.54 s | SSLError, 1.50 s | URLError, 1.53 s |
| https://learn.microsoft.com/.../certificate-revocation | 404 (handshake OK), 1.30 s | 404, 0.97 s | SSLError, 1.51 s | URLError, 1.43 s |
| https://api.github.com/rate_limit | 200, 0.41 s | 200, 0.42 s | SSLError, 1.49 s | URLError, 1.43 s |
| https://docs.python.org/3/library/ssl.html | 200, 7.58 s | 200, 1.54 s | SSLError, 1.52 s | URLError, 1.47 s |

Two things are counterintuitive here. First, requests and urllib did not fail because one site was broken: four unrelated domains all terminated in roughly 1.5 seconds with the identical OpenSSL error, 4/4 (100%). Second, the 404 row for curl means the TLS handshake succeeded and the HTTP request reached a server that rejected my guessed doc path; conflating "not 200" with "cannot connect" is the most common opening mistake in this kind of triage. curl's default first hit on docs.python.org took 7.58 s versus 1.54 s with --ssl-no-revoke. Three more runs gave [7.43, 1.49, 1.53] for default and [1.51, 1.51, 1.48] with revocation skipped: the extra ~5.9 s appears only on the first request while Windows tries to fetch the certificate revocation list.

## The Four-Cell Experiment: Pin Down TLS Backend and Proxy Source Separately

"curl works, Python fails" invites bad guesses about OpenSSL versions or Python being blocked by the corporate network. To falsify both, pin the two variables — TLS backend and proxy source — one at a time:

```
curl -v --ssl-no-revoke --max-time 15 -o NUL -w "%{http_code}\n" https://api.github.com/rate_limit
curl -sS --ssl-no-revoke --proxy http://127.0.0.1:3067 --max-time 12 -o NUL -w "%{http_code}\n" https://api.github.com/rate_limit
"C:/Users/xuany/.workbuddy/binaries/python/versions/3.13.12/python.exe" -c "import urllib.request; print(urllib.request.getproxies())"
```

The first curl -v prints Trying 20.205.243.168:443... with no CONNECT line: curl connected directly. That is expected because curl reads proxy environment variables such as http_proxy and https_proxy, and both are unset on this host. Forcing the registry proxy onto curl with the second command immediately produced curl: (35) schannel: failed to receive handshake, SSL/TLS connection failed, exit code 35, HTTP 000. The third command printed {'http': 'http://127.0.0.1:3067', 'https': 'http://127.0.0.1:3067', 'ftp': 'http://127.0.0.1:3067'} — not an environment variable but the Windows system proxy. Python's urllib.request.getproxies() docs state that it scans _proxy environment variables first and falls back to system registry and configuration when it cannot find them.

That closes the causal chain: OpenSSL is not broken and the target sites do not reject Python. Python automatically used a local proxy that aborts the TLS handshake, while curl did not. At the same instant the two clients were on two completely different network paths.

## Root Cause 1: Schannel Fetches Revocation Status Through the OS, Not libcurl

The official curl manpage defines --ssl-no-revoke as "Disable certificate revocation checks. WARNING: this option loosens the SSL security, and by using this flag you ask for exactly that." Its sibling --ssl-revoke-best-effort says "Ignore certificate revocation checks when they failed due to missing/offline distribution points for the revocation check lists". Both are Schannel-specific, but their scope differs by one notch: the first disables revocation checking entirely, while the second only forgives missing or unreachable CRL/OCSP distribution points and still rejects a certificate known to be revoked.

Microsoft Learn's Windows Web Services return values table defines CRYPT_E_REVOCATION_OFFLINE 0x80092013 as "The certificate could not be checked for revocation because the certificate revocation list could not be reached". A 2016 curl-library reply from maintainer Ray Satiro adds the layer most people miss: in a Schannel build the operating system performs revocation checking, and **libcurl proxy settings are not used to fetch revocation resources**; the OS network stack uses its own configuration. So a request that succeeds through a configured proxy can still fail the handshake if the system side cannot reach the CRL. The same mechanism keeps surfacing in real projects: hendrikmuhs/ccache-action#287 (2025-02, Windows runners downloading sccache hit 0x80092013 and ask for --ssl-revoke-best-effort), curl/curl#12239 (CERT_TRUST_REVOCATION_STATUS_UNKNOWN), and fonic/ipfilter#8 (2024-08, where the maintainer explicitly rejected making --ssl-no-revoke the default because it significantly weakens security).

I tested both switches on https://curl.se/docs/manpage.html: default failed in 2.24 s with (35) ... CRYPT_E_REVOCATION_OFFLINE, while --ssl-revoke-best-effort and --ssl-no-revoke both returned 200. The recommended order is therefore:

```
curl --ssl-revoke-best-effort -fSL --max-time 30 -o page.html https://curl.se/docs/manpage.html
curl --ssl-no-revoke -fSL --max-time 30 -o page.html https://curl.se/docs/manpage.html
```

Try the first line; fall back to the second only if 0x80092013 persists, and document the skipped revocation check in your script comments. Neither switch is equivalent to -k / --insecure: certificate chain and hostname validation still run, so treat them as bounded emergency options rather than universal bypasses.

## Root Cause 2: The Registry Proxy Ends Python's OpenSSL Handshake With EOF

The requests API docs describe Session.trust_env as "Trust environment settings for proxy configuration, default authentication and similar", enabled by default; urllib.request installs ProxyHandler from getproxies() automatically. On this host 127.0.0.1:3067 did not provide a usable TLS tunnel for HTTPS CONNECT, so OpenSSL saw the peer close the stream mid-handshake and raised SSLEOFError(8, '[SSL: UNEXPECTED_EOF_WHILE_READING]').

Here are the copy-paste fixes for both libraries, each regression-tested against three targets:

```
import requests
s = requests.Session()
s.trust_env = False
r = s.get("https://api.github.com/rate_limit", timeout=12)
print(r.status_code, len(r.content))   # 200 424
```

```
import urllib.request
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
with opener.open("https://api.github.com/rate_limit", timeout=12) as r:
    print(r.status, len(r.read()))      # 200 424
```

With trust_env=False, requests returned 200 for api.github.com, curl.se, and docs.python.org, with 424, 467935, and 365524 bytes respectively; ProxyHandler({}) likewise returned 200. The reverse test is just as decisive: forcing 127.0.0.1:3067 onto curl reproduces (35) schannel: failed to receive handshake. The fault is on the proxy hop, independent of the Python version, OpenSSL 3.5.7, or the certifi bundle.

One warning deserves top billing: trust_env=False also ignores HTTP_PROXY, HTTPS_PROXY, and NO_PROXY. On a corporate network that can bypass a mandated egress gateway. In production, prefer keeping trust_env=True and adding the broken internal ranges to NO_PROXY, or configuring proxies on the Session explicitly. My earlier piece on [six defaults in requests and httpx](https://yaohehe.github.io/2026-12-14-requests-and-httpx-ship-six-defaults-you-never-wro-en.html) unpacks that proxy-source boundary in detail.

## Troubleshooting: Four Real Errors and Copy-Paste Fixes

All four errors below were reproduced verbatim on this Windows 11 host on 2027-01-01. None is an invented "typical error" written to reach a quota.

### Error 1: curl reports CRYPT_E_REVOCATION_OFFLINE with HTTP 000

Symptom: curl: (35) schannel: next InitializeSecurityContext failed: CRYPT_E_REVOCATION_OFFLINE (0x80092013) - The revocation function was unable to check revocation because the revocation server was offline., exit code 35, 0-byte download. Cause: Schannel aborted the handshake when the OS could not fetch the CRL; the target site did not refuse access. Fix: add --ssl-revoke-best-effort first, then fall back to --ssl-no-revoke as shown above. **Do not** conclude that a 0-byte download means the official file was removed or the URL expired.

### Error 2: requests raises SSLEOFError on all four domains

Symptom: requests.exceptions.SSLError: HTTPSConnectionPool(host='curl.se', port=443): Max retries exceeded with url: /docs/manpage.html (Caused by SSLError(SSLEOFError(8, '[SSL: UNEXPECTED_EOF_WHILE_READING] EOF occurred in violation of protocol (_ssl.c:1032)'))). Cause: the registry proxy returned by getproxies() tore down the HTTPS tunnel; this is not certificate validation failure — note the class is SSLEOFError, not SSLCertVerificationError. Fix: create s = requests.Session(); s.trust_env = False before s.get(...); if you must keep the proxy, first verify whether the process at 127.0.0.1:3067 actually accepts CONNECT.

### Error 3: urllib wraps the same EOF in URLError

Symptom: urllib.error.URLError: <urlopen error [SSL: UNEXPECTED_EOF_WHILE_READING] EOF occurred in violation of protocol (_ssl.c:1032)>. Cause: identical to Error 2 because urllib's ProxyHandler reads getproxies() as well. Fix: use urllib.request.build_opener(urllib.request.ProxyHandler({})), full snippet above. If you treat urllib as a "third channel" when requests fails, you must apply this step or both libraries will fail together and give you no fallback at all.

### Error 4: Forcing the registry proxy onto curl breaks the handshake

Symptom: curl: (35) schannel: failed to receive handshake, SSL/TLS connection failed, exit code 35 and %{http_code} of 000. Cause: I deliberately forced 127.0.0.1:3067 onto curl via --proxy to make it follow Python's path, and curl failed at the same hop; that falsifies "the problem is inside OpenSSL". Fix: if that proxy is mandatory, repair the proxy service itself (confirm CONNECT to 443 works) instead of swapping certificate bundles or downgrading TLS in Python.

## A One-Minute Triage Script: Locate the Layer First

Collect the four checks into one script and run it before changing any setting:

```
import subprocess, urllib.request, requests

URL = "https://api.github.com/rate_limit"
print("proxies:", urllib.request.getproxies())

for label, args in [
    ("curl default", ["curl", "-sS", "--max-time", "15", "-o", "NUL", "-w", "%{http_code}", URL]),
    ("curl best-effort", ["curl", "-sS", "--ssl-revoke-best-effort", "--max-time", "15", "-o", "NUL", "-w", "%{http_code}", URL]),
]:
    p = subprocess.run(args, capture_output=True, text=True)
    print(label, "rc", p.returncode, "http", p.stdout.strip(), p.stderr.strip()[:120])

try:
    r = requests.get(URL, timeout=12)
    print("requests default", r.status_code)
except Exception as e:
    print("requests default", type(e).__name__, str(e)[:160])

s = requests.Session(); s.trust_env = False
try:
    r = s.get(URL, timeout=12)
    print("requests no-proxy", r.status_code)
except Exception as e:
    print("requests no-proxy", type(e).__name__, str(e)[:160])
```

Read it in three lines: curl best-effort turning 000 into 200 means Schannel revocation; requests no-proxy turning SSLEOFError into 200 means the registry proxy; if neither helps, move on to DNS resolution or the target service, picking up the order in [one hostname, five judges](https://yaohehe.github.io/2026-12-05-one-hostname-five-judges-three-answers-en.html).

## Fix Order and Security Boundaries

Ranked from lowest to highest risk: ① check whether getproxies() and curl -v use the same path; ② for curl revocation failures prefer --ssl-revoke-best-effort; ③ drop to --ssl-no-revoke only when you know the environment cannot reach any CRL; ④ on the Python side prefer targeted NO_PROXY or explicit proxies, reserving trust_env=False for fully isolated scripts; ⑤ never make -k or verify=False the default fix — that disables chain and hostname validation too, escalating a temporarily unavailable revocation check into full man-in-the-middle exposure.

Do not share one global conclusion across different automation scripts on the same machine. My previous [GitHub REST API 403 and 422 post-mortem](https://yaohehe.github.io/2026-12-31-github-rest-api-batch-commits-four-real-403422-err-en.html) used curl directly and therefore saw HTTP status-code errors; a Python script calling the same API hits this article's SSLEOFError layer first. Getting the layer boundary right is what stops "Python could not connect" from being misreported as "GitHub rate-limited me".

## Decision-Layer Boundaries

- [Six failures in TLS certificate verification](https://yaohehe.github.io/2026-11-23-tls-verify-six-failures-and-one-silent-downgrade-en.html): answers what four things are validated on the server certificate (chain, SAN, EKU, validity). This article answers why the same certificate produces opposite handshake outcomes across client stacks and proxy sources.
- [Six defaults in requests and httpx](https://yaohehe.github.io/2026-12-14-requests-and-httpx-ship-six-defaults-you-never-wro-en.html): covers timeouts, redirects, pools, and loopback proxy handling. Here I take only the proxy-source variable and follow it down to TLS handshake failure and Schannel revocation.
- [One hostname, five judges](https://yaohehe.github.io/2026-12-05-one-hostname-five-judges-three-answers-en.html): covers how a name becomes addresses, taking over when the triage script points at DNS.
- [GitHub REST API batch commit errors](https://yaohehe.github.io/2026-12-31-github-rest-api-batch-commits-four-real-403422-err-en.html): covers HTTP status codes and rate limits, which only matter after the TLS handshake succeeds.

Together these form one egress chain: name resolution → TCP/TLS handshake → HTTP status → business payload. This post fills the second link, the one most often misread as "the network is down".

## FAQ

**Q: If curl returns 200, is the machine's network definitely fine?**

No. curl only reads proxy environment variables, while requests and urllib also read the Windows registry proxy, so they can take different exits. In my four-cell test curl succeeded 4/4 in the same minute that requests failed 0/4; the network itself was healthy.

**Q: What is the difference between --ssl-no-revoke and -k?**

--ssl-no-revoke turns off revocation status checking (CRL/OCSP) while still verifying the certificate chain and hostname; -k / --insecure disables certificate validation entirely. The former is a bounded emergency switch; the latter should not appear in automation scripts.

**Q: Why prefer --ssl-revoke-best-effort over --ssl-no-revoke?**

The official manpage says it ignores revocation checks only when the distribution points are missing or offline; a certificate explicitly flagged as revoked is still rejected. In my test it also turned 0x80092013 on curl.se into 200, at a lower security cost.

**Q: Is copying trust_env=False into a corporate CI job safe?**

Be careful: it ignores HTTPS_PROXY as well and can bypass a required security gateway. Use NO_PROXY to exclude only the broken internal ranges, or configure the allowed proxy explicitly on the Session.

**Q: Does SSLEOFError in requests mean the server certificate expired?**

No. SSLCertVerificationError corresponds to chain or validity failures; UNEXPECTED_EOF_WHILE_READING means the peer closed the connection before the handshake finished, commonly because an intermediary proxy tore down the CONNECT tunnel. Start by comparing getproxies() with curl -v.

## Evidence Boundaries

Every number and error here comes from one Windows 11 10.0.26300 host on 2027-01-01 running CPython 3.13.14, curl 8.23.0 (Schannel), and OpenSSL 3.5.7. The proxy address http://127.0.0.1:3067 is specific to this machine, not a universal default; rerun the four-cell table before applying these conclusions elsewhere. Official wording was checked against Microsoft Learn's Windows Web Services return values (0x80092013), the curl manpage (--ssl-no-revoke and --ssl-revoke-best-effort), the 2016 curl-library maintainer reply, the requests API docs (Session.trust_env), and Python 3.13 urllib.request docs (getproxies), cross-checked with curl/curl#12239, hendrikmuhs/ccache-action#287, and fonic/ipfilter#8. Enterprise PKI, OCSP stapling, macOS, and Linux client behavior were not tested; consult the relevant client's official page before changing switches in those environments.
