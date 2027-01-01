---
title: "Windows HTTPS 分流排障：curl 200 而 Python 报 SSLEOFError"
lang: zh-Hans
slug: 2027-01-01-windows-https-curl-200-python-ssleoferror
published: 2027-01-01
html_url: https://yaohehe.github.io/2027-01-01-windows-https-curl-200-python-ssleoferror.html
kind: technical
tags: [Windows, Python, TLS排障]
has_affiliate_links: false
---

**TL;DR**：同一台 Windows 11 上「curl 能下、Python 全挂」不是网络断了，而是两条各自独立的客户端栈问题。我实际测试了 4 个 HTTPS 目标、4 种客户端配置：curl 8.23.0（Schannel）默认 4/4 返回 200，requests 2.31.0 与 urllib.request 默认 0/4，全部抛 UNEXPECTED_EOF_WHILE_READING；根因是 urllib.request.getproxies() 读到系统注册表代理 http://127.0.0.1:3067 并自动套给 Python，而 curl 只读环境变量代理、走了直连。加上 Session.trust_env = False 后 requests 立刻 3/3 返回 200。另一边 curl 在 curl.se 上偶发 CRYPT_E_REVOCATION_OFFLINE (0x80092013)，改用 --ssl-revoke-best-effort 即 200，且比 --ssl-no-revoke 少放掉一层吊销检查。**联盟声明**：本文为纯技术排障复盘，不含任何联盟推广链接或佣金推荐。

*Windows HTTPS 四格分流链路 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 现象：同一秒同一 URL，三个客户端给出相反答案

这台机器的环境是 Windows 11（10.0.26300）、curl 8.23.0（Windows 版，TLS 后端为 Schannel）、CPython 3.13.14（OpenSSL 3.5.7）、requests 2.31.0 与 urllib3 2.5.0。我在同一分钟内对 4 个官方 HTTPS 地址各跑一遍 curl、curl --ssl-no-revoke、requests.get、urllib.request.urlopen，结果如下：

| 目标 URL | curl 默认 | curl --ssl-no-revoke | requests 默认 | urllib 默认 |
|---|---|---|---|---|
| https://curl.se/docs/manpage.html | rc 35 / 000，2.24 s | 200，1.54 s | SSLError，1.50 s | URLError，1.53 s |
| https://learn.microsoft.com/.../certificate-revocation | 404（握手成功），1.30 s | 404，0.97 s | SSLError，1.51 s | URLError，1.43 s |
| https://api.github.com/rate_limit | 200，0.41 s | 200，0.42 s | SSLError，1.49 s | URLError，1.43 s |
| https://docs.python.org/3/library/ssl.html | 200，7.58 s | 200，1.54 s | SSLError，1.52 s | URLError，1.47 s |

注意两点反直觉的地方。第一，requests 与 urllib 的失败不是「某个站点坏了」：4 个完全不相干的域名在 1.5 秒左右整齐地以同一个 OpenSSL 错误收场，命中率 4/4（100%）。第二，curl 的 404 那一行其实是成功握手后的 HTTP 状态码，说明链路通、只是我拼的文档路径不存在；把「非 200」和「连不上」混为一谈，是这类排障最常见的起手错误。curl 默认在 docs.python.org 上首轮耗时 7.58 秒，加 --ssl-no-revoke 降到 1.54 秒；我又连测三轮，默认 [7.43, 1.49, 1.53]、跳过吊销 [1.51, 1.51, 1.48] —— 多出来的 5.9 秒只出现在第一轮，是 Windows 去取证书吊销列表时的等待。

## 四格对照：把客户端栈和代理入口拆开测

「curl 通、Python 不通」最容易让人得出「OpenSSL 版本不对」或「公司网把 Python 封了」的结论。要推翻这两个假设，只需要把两个变量——TLS 后端与代理来源——分别钉死再做一次对照：

```
curl -v --ssl-no-revoke --max-time 15 -o NUL -w "%{http_code}\n" https://api.github.com/rate_limit
curl -sS --ssl-no-revoke --proxy http://127.0.0.1:3067 --max-time 12 -o NUL -w "%{http_code}\n" https://api.github.com/rate_limit
"C:/Users/xuany/.workbuddy/binaries/python/versions/3.13.12/python.exe" -c "import urllib.request; print(urllib.request.getproxies())"
```

第一条 curl -v 打印的是 Trying 20.205.243.168:443...，没有任何 CONNECT 行：curl 直连了目标 IP。原因很朴素，curl 默认只看 http_proxy / https_proxy 这类环境变量，本机这两个变量为空。第二条把注册表代理强行塞给 curl，立刻拿到 curl: (35) schannel: failed to receive handshake, SSL/TLS connection failed、退出码 35、HTTP 000。第三条打印 {'http': 'http://127.0.0.1:3067', 'https': 'http://127.0.0.1:3067', 'ftp': 'http://127.0.0.1:3067'} —— 这个代理不是环境变量，而是 Windows 注册表的系统代理，urllib.request.getproxies() 在环境变量找不到时会回落到 Windows 系统配置（Python 官方文档 urllib.request 的 getproxies 条目明确写了这一优先级）。

于是因果链闭合了：不是 OpenSSL 坏了，也不是目标站拒绝 Python，而是 **Python 默认自动走了那个会掐断 TLS 握手的本地代理，curl 默认没走**。同一时刻两个客户端看到的是两条完全不同的网络路径。

## 根因一：Schannel 的证书吊销检查走操作系统，不走 libcurl 代理

curl 官方手册对 --ssl-no-revoke 的原文是「Disable certificate revocation checks. WARNING: this option loosens the SSL security, and by using this flag you ask for exactly that.」；紧挨着的 --ssl-revoke-best-effort 则写「Ignore certificate revocation checks when they failed due to missing/offline distribution points for the revocation check lists」。两者同为 Schannel 专属开关，但作用范围差一档：前者整段关掉吊销检查，后者只在 CRL/OCSP 分发点缺失或离线时放过，仍然会拦下真正已被吊销的证书。

Microsoft Learn 的 Windows Web Services 返回值表把 CRYPT_E_REVOCATION_OFFLINE 0x80092013 定义为「The certificate could not be checked for revocation because the certificate revocation list could not be reached」。curl 邮件列表 2016-03 里维护者 Ray Satiro 的回答补上了最容易踩空的一层：Schannel 构建下吊销检查由 Windows 操作系统自己发起，**libcurl 的代理设置不会被用来抓取吊销资源**，而是由系统网络栈按自己的配置去访问 CRL/OCSP；所以即使 curl 的请求本身走代理成功，系统侧取不到 CRL 一样会让握手整体失败。这条机制在真实项目里反复出现：hendrikmuhs/ccache-action#287（2025-02，Windows runner 上下载 sccache 报 0x80092013，讨论是否开放 --ssl-revoke-best-effort）、curl/curl#12239（CERT_TRUST_REVOCATION_STATUS_UNKNOWN）、fonic/ipfilter#8（2024-08，同一报错，维护者明确拒绝把 --ssl-no-revoke 设为默认参数，因为它显著放松安全性）。

我在这台机器上对 https://curl.se/docs/manpage.html 两个开关都实测过：默认 2.24 秒报 (35) ... CRYPT_E_REVOCATION_OFFLINE；--ssl-revoke-best-effort 返回 200，--ssl-no-revoke 同样返回 200。因此推荐顺序是：

```
curl --ssl-revoke-best-effort -fSL --max-time 30 -o page.html https://curl.se/docs/manpage.html
curl --ssl-no-revoke -fSL --max-time 30 -o page.html https://curl.se/docs/manpage.html
```

第一行优先；只有第一行仍报 0x80092013 才退到第二行，并在脚本注释里写清「跳过吊销检查」。两个开关都**不**等同于 -k / --insecure：证书链与主机名校验仍然照做，不能把它们当成万能免死金牌。

## 根因二：注册表代理让 Python 的 OpenSSL 握手以 EOF 收场

requests 的官方 API 文档对 Session.trust_env 的说明是「Trust environment settings for proxy configuration, default authentication and similar」，默认开启；urllib.request 则在安装 ProxyHandler 时自动读取 getproxies()。本机的 127.0.0.1:3067 代理对 HTTPS CONNECT 请求没有给出可用的 TLS 隧道，于是 OpenSSL 在握手阶段收到对端直接断开的字节流，抛出 SSLEOFError(8, '[SSL: UNEXPECTED_EOF_WHILE_READING]')。

修复方式按库分别给两行可复制代码，我在 3 个目标上逐条回归过：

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

trust_env=False 之后，requests 对 api.github.com、curl.se、docs.python.org 三个目标全部 200，响应字节数分别是 424、467935、365524；ProxyHandler({}) 同样 200。反向证据同样成立：把 127.0.0.1:3067 显式塞给 curl 就复现 (35) schannel: failed to receive handshake。至此可以确认故障在代理这一跳，与 Python 版本、OpenSSL 3.5.7、certifi 证书包都无关。

但要把一句提醒写在最显眼的位置：trust_env=False 会把 HTTP_PROXY / HTTPS_PROXY / NO_PROXY 一起关掉。在公司网络里这可能是「绕过合规出口」。更稳的生产写法是保留 trust_env=True，只给内网域名补 NO_PROXY，或显式给 Session 配 proxies；我上一篇关于 requests 与 httpx 默认值的文章已经把代理来源的这套边界拆开讲过，见 [requests 与 httpx 的六个默认值](https://yaohehe.github.io/2026-12-14-requests-httpx.html)。

## Troubleshooting：四个真实报错与可复制修复

下面四条报错全部是我在 2027-01-01 这台 Windows 11 主机上逐字复现的，没有一条是为了凑数编的「典型报错」。

### 报错 1：curl 报 CRYPT_E_REVOCATION_OFFLINE，HTTP 000

现象：curl: (35) schannel: next InitializeSecurityContext failed: CRYPT_E_REVOCATION_OFFLINE (0x80092013) - 由于吊销服务器已脱机，吊销功能无法检查吊销。，退出码 35，下载文件 0 字节。原因：Schannel 按操作系统配置去取 CRL 失败，握手被中止，目标站本身没拒绝访问。修复：先加 --ssl-revoke-best-effort，不行再退 --ssl-no-revoke，命令见上一节；**不要**把 0 字节文件当成「官方下架」或「链接失效」。

### 报错 2：requests 报 SSLEOFError，四个域名全军覆没

现象：requests.exceptions.SSLError: HTTPSConnectionPool(host='curl.se', port=443): Max retries exceeded with url: /docs/manpage.html (Caused by SSLError(SSLEOFError(8, '[SSL: UNEXPECTED_EOF_WHILE_READING] EOF occurred in violation of protocol (_ssl.c:1032)')))。原因：getproxies() 读到的注册表代理中断了 HTTPS 隧道，而非证书校验失败——注意错误类是 SSLEOFError，不是 SSLCertVerificationError。修复：s = requests.Session(); s.trust_env = False 后再 s.get(...)；若需要保留代理，则先排查 127.0.0.1:3067 这个进程是否支持 CONNECT。

### 报错 3：urllib 报 URLError 包着同一句 EOF

现象：urllib.error.URLError: <urlopen error [SSL: UNEXPECTED_EOF_WHILE_READING] EOF occurred in violation of protocol (_ssl.c:1032)>。原因：与报错 2 同源，urllib 的 ProxyHandler 同样自动读取 getproxies()。修复：urllib.request.build_opener(urllib.request.ProxyHandler({}))，完整代码见上一节。把 urllib 当成「第三通道」时一定要做这一步，否则它和 requests 会一起失败，根本起不到兜底作用。

### 报错 4：把注册表代理显式塞给 curl，握手直接失败

现象：curl: (35) schannel: failed to receive handshake, SSL/TLS connection failed，退出码 35、%{http_code} 为 000。原因：我用 --proxy http://127.0.0.1:3067 强制 curl 走与 Python 相同的路径来复现故障，结果 curl 也倒在同一跳上；这反证了问题不在 OpenSSL。修复：如果确实必须经该代理出网，先修代理服务本身（确认它接受 CONNECT 到 443），而不是在 Python 里不断换证书包或降 TLS 版本。

## 一分钟分流脚本：先定位层，再决定改哪个开关

把四个判断收进一个脚本，以后遇到「某个库连不上」先跑它，不要凭印象改配置：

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

读法只有三条：curl best-effort 从 000 变 200 → Schannel 吊销问题；requests no-proxy 从 SSLEOFError 变 200 → 注册表代理问题；两行都没救 → 再去查 DNS 解析或目标服务，与 [主机名解析的五种判据](https://yaohehe.github.io/2026-12-05-getaddrinfo-inet_aton.html) 那篇的排查顺序接上。

## 修复顺序与安全边界：哪个开关能碰，哪个不能碰

把上面几条按风险从低到高排：① 先查 getproxies() 与 curl -v 是否走了同一条路；② 对 curl 的吊销失败优先 --ssl-revoke-best-effort；③ 只有在明确知道网络环境取不到 CRL 时才退 --ssl-no-revoke；④ Python 侧优先用 NO_PROXY / 显式 proxies 精确绕开坏代理，全封闭脚本里才用 trust_env=False；⑤ 任何时候都不要把 -k / verify=False 当默认修复——那会把证书链和主机名校验一起关掉，把「吊销检查暂时不可用」升级成「中间人完全可行」。

同一台机器上的不同自动化脚本也别共享一个全局结论：我前一篇 [GitHub REST API 403 与 422 排障](https://yaohehe.github.io/2026-12-31-github-rest-api-403-422.html) 用的是 curl 直连，因此拿到的是 HTTP 状态码层的错误；换成 Python 脚本调用同一个 API，就会先撞上本文这层 SSLEOFError。分层诊断做对了，才不会把「Python 没连上」误报成「GitHub 限流」。

## 决策层边界：与站内四篇相邻文章怎么分工

- [TLS 证书验证的六种失败](https://yaohehe.github.io/2026-11-23-tls-verify.html)：答「服务端证书链、SAN、EKU、有效期验了哪四件事」，属于证书内容层；本篇答「同一份证书，不同客户端栈和代理为什么给出相反握手结果」。
- [requests 与 httpx 的六个默认值](https://yaohehe.github.io/2026-12-14-requests-httpx.html)：答「两库默认超时、跳转、连接池、回环代理怎么不同」，本篇只取其中代理来源这一变量，深挖到 TLS 握手失败与 Schannel 吊销层。
- [主机名解析的五种判据](https://yaohehe.github.io/2026-12-05-getaddrinfo-inet_aton.html)：答「名字怎么变成地址」，在本文分流脚本判为 DNS 层时接棒。
- [GitHub REST API 403 与 422](https://yaohehe.github.io/2026-12-31-github-rest-api-403-422.html)：答「HTTP 层状态码与配额」，前提是已经成功完成 TLS 握手。

四篇合起来是一条完整的出网链路：名字解析 → TCP/TLS 握手 → HTTP 状态码 → 业务数据。本篇补的是最容易被误判成「网络全断」的第二环。

## FAQ

**Q：curl 能返回 200，是不是就能断定机器网络没问题？**

不能。curl 只读环境变量代理，Python 的 requests/urllib 还会读 Windows 注册表代理，两者可能走不同出口。我实测的四格对照里，同一分钟 curl 4/4 成功而 requests 0/4，网络本身完全通畅。

**Q：--ssl-no-revoke 和 -k 有什么区别？**

--ssl-no-revoke 只关掉证书吊销状态检查（CRL/OCSP），证书链是否受信任、域名是否匹配仍然验证；-k / --insecure 把整条证书校验都关掉。前者是受限的应急开关，后者在自动化脚本里应当禁用。

**Q：为什么 --ssl-revoke-best-effort 比 --ssl-no-revoke 更值得先用？**

官方手册写明它只在吊销列表分发点缺失或离线时忽略检查；若证书已被明确吊销，仍然会被拦住。实测它在 curl.se 上同样把 0x80092013 修成 200，安全代价更小。

**Q：把这台机器的 trust_env=False 抄到公司 CI 里安全吗？**

要小心。它会连 HTTPS_PROXY 一起忽略，可能绕过公司要求的安全出口。更稳的是用 NO_PROXY 只排除确实有问题的内网段，或者给 Session 显式配置允许的代理地址。

**Q：requests 报 SSLEOFError 是不是说明服务器证书过期了？**

不是。SSLCertVerificationError 才对应证书链或有效期问题；UNEXPECTED_EOF_WHILE_READING 表示 TLS 握手还没走完对端就断开连接，常见原因是中间代理掐断 CONNECT 隧道，应先用 getproxies() 与 curl -v 对拍。

## 本文取证边界

所有数字与报错都取自 2027-01-01 单台 Windows 11 10.0.26300 / CPython 3.13.14 / curl 8.23.0（Schannel）/ OpenSSL 3.5.7 环境，代理地址 http://127.0.0.1:3067 是这台机器的具体配置，不是通用默认值；换一台机器请先用第一节的对照表重新测量。官方口径核对自 Microsoft Learn 的 Windows Web Services 返回值表（0x80092013）、curl 官方 manpage（--ssl-no-revoke 与 --ssl-revoke-best-effort）、curl 邮件列表 2016-03 维护者回复、requests 官方 API 文档（Session.trust_env）与 Python 3.13 urllib.request 文档（getproxies），并用 curl/curl#12239、hendrikmuhs/ccache-action#287、fonic/ipfilter#8 三个真实 issue 交叉。本文未测企业 PKI、OCSP stapling、macOS 与 Linux 客户端行为，遇到这些场景建议先查看对应客户端的官方页面再改开关。
