---
title: "requests 与 httpx 的六个默认值，一个都不在文档首页"
lang: zh-Hans
slug: 2026-12-14-requests-httpx
published: 2026-12-14
html_url: https://yaohehe.github.io/2026-12-14-requests-httpx.html
kind: technical
tags: [HTTP 客户端, 默认值, Python]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-14-requests-and-httpx-ship-six-defaults-you-never-wro-en.html
---

两个客户端的 API 长得几乎一样，client.get(url) 这一行改写过去通常不报错。但同一行代码落到网络上，两边先各自补上一批你没写的东西：超时、跳转策略、连接池人数、空闲连接寿命、代理来源、解码器。这些默认值不写在调用处，所以迁移时最容易漏，也最难在代码评审里看出来。

下面每一条都是我实际在本机跑出来的，不是照文档转述。环境：Windows 11 10.0.26300、CPython 3.13.14、requests 2.31.0、httpx 0.29.0；httpx 装在隔离目录里，服务端是同一台机器上自己起的 ThreadingHTTPServer，端口随机。为了不让本机的系统代理混进来，除了专门测代理那一节，全部请求都显式绕开代理。

*两个客户端补默认值的顺序 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 一张表：两边出厂时各自带着什么

| 项目 | requests 2.31.0 | httpx 0.29.0 |
|---|---|---|
| 默认超时 | 无（timeout=None） | Timeout(5.0)，连接 / 读 / 写 / 取连接各 5 秒 |
| 跟随重定向 | 是 | 否 |
| 重定向上限 | 30 跳 | 20 跳 |
| 空闲连接存活 | 不主动过期 | 5.0 秒 |
| 连接池上限 | pool_maxsize=10，非硬上限 | max_connections=100，硬上限 |
| 保留的空闲连接 | pool_connections=10 | max_keepalive_connections=20 |
| 代理来源 | 环境变量 + 系统 bypass 判定 | 环境变量 + 系统注册表代理（含回环地址） |
| 响应无 charset 时的解码 | text/* 走 ISO-8859-1 | 固定 utf-8，错误策略 replace |
| 异常总根 | RequestException | HTTPError |

这张表里只有两行是「文档首页会告诉你的」——超时和重定向。其余几行要么藏在 API 文档细节里，要么得读源码，要么文档写的是别的版本的行为。

## 时间：一个根本没有超时，一个是 5 秒

服务端收到请求后睡 7 秒再回。用没写任何超时参数的 requests.get()：7.01 秒后拿到 200，正文完整。换成同样不写超时的 httpx.get()：5.23 秒抛 httpx.ReadTimeout: timed out。

官方原话两边都很直接。requests 文档写「By default, requests do not time out unless a timeout value is set explicitly. Without a timeout, your code may hang for minutes or more.」httpx 文档写「The default behavior is to raise a TimeoutException after 5 seconds of network inactivity.」

httpx 那 5 秒不是四个数里的一个，而是四个都用 5 秒：connect=5.0 read=5.0 write=5.0 pool=5.0。这点在处理「连接池排队」时很关键——排队超过 5 秒抛的是 PoolTimeout，不是连接错误。超时和重试是两件事，重试次数怎么乘上去、哪些错误会被重试吞掉，我在[requests 2.34.2 配 tenacity 那篇](https://yaohehe.github.io/2026-10-24-requests-2342-tenacity-921.html)里逐条量过。

## 5 秒管的不是总时长，是两次收到数据之间

这一条最容易误读成「httpx 会把超过 5 秒的下载掐掉」。实测不是。服务端分 6 段发 24 字节，每段之间停 1.5 秒，总耗时 9 秒。用 httpx 默认的 5 秒超时：正常完成，用时 7.55 秒。用 requests.get(..., timeout=5)：同样正常完成，7.53 秒。

两边的超时都是「等下一批字节的间隔」，不是墙钟总时长。httpx 文档对 read 超时的定义是「the maximum duration to wait for a chunk of data to be received」；requests 文档写得更绕：「Specifically, it's the number of seconds that the client will wait between bytes sent from the server」，还补了一句「Neither the connect nor read timeouts are wall clock」。

推论很实际：一个每秒吐 1 KB、要吐 10 分钟的接口，httpx 的 5 秒默认值拦不住它。要卡总时长，只能自己在外层计时，或者按流式读自己数。

## 跳转：一个跟到底，一个把 302 原样交给你

访问一个回 302 的地址。requests：最终 status_code 是 200，history 里记着那次 302，response.url 已经变成目标地址。httpx：status_code 是 302，正文是空的，目标地址躺在 response.headers['location'] 里，response.url 还是原来那个。

这是两家文档都明写的行为差异。httpx 的兼容性文档用粗体写「Unlike requests, HTTPX does not follow redirects by default.」，理由是不想用自动跳转掩盖掉多余的请求。

危险之处在于：迁移时这一步不会报错。你只会发现某个接口突然返回 302、拿到的 HTML 是空的，然后在业务代码里找半天。API 网关、短链、OAuth 回调、对象存储的预签名地址，全都靠跳转工作。跳转链上每一跳都带着自己的一套响应头，缓存到底命不命中由那几条头决定，这块的默认值我在[HTTP 缓存那篇](https://yaohehe.github.io/2026-11-17-http-cache-control-etag.html)里拆过。

## 跳转上限：30 与 20，差 50%

服务端做一个跳回自己的死循环。requests 在服务端数到第 31 次跳转后抛 TooManyRedirects；httpx 打开 follow_redirects=True 后数到第 21 次抛同名异常。对应两个属性：Session().max_redirects 是 30，Client().max_redirects 是 20。

数字本身不致命，但迁移时它会把「一个坏掉的跳转链」从 30 跳的等待变成 20 跳的等待，日志里的跳转条数也对不上，排错的人容易以为是对方服务改了行为。

## 空闲 5 秒后，那条连接被谁悄悄丢掉

同一条连接发两次请求，中间空 6 秒，用服务端看到的客户端源端口判断有没有复用。

requests.Session()：59842 到 59842，复用同一条 TCP 连接。httpx.Client()：21504 变成 28170，换了新连接。把 httpx 的 keepalive_expiry 显式改成 30 秒，再空 6 秒：28173 到 28173，又复用了。

httpx 的默认 keepalive_expiry=5.0 意思是「空闲超过 5 秒的连接可以从池里丢掉」。requests 侧没有对应的过期时间，连接一直留着，直到对端关掉。

这一条的代价是隐形的：一批小请求之间如果每次都要间隔几秒（比如分页拉取、对着限流的接口做退避），httpx 会在每一轮都重新建立 TCP 连接。明文 HTTP 只是多一次三次握手；HTTPS 就是每轮多一次完整 TLS 握手。接口没变慢，但连接数、CPU 以及服务端看到的握手次数都会变。

## 连接池的两个数字，含义完全不同

pool_maxsize=10 和 max_connections=100 印在同一张表里，但它们不是同一种东西。

requests 侧实测：把 HTTPAdapter(pool_connections=1, pool_maxsize=2, pool_block=False) 挂上去，4 个并发请求打一个每个耗时 1 秒的服务端，服务端看到的同时在处理请求数是 4，总耗时 1.02 秒。也就是说 pool_maxsize=2 没有把并发卡到 2，它管的是「池里留几条空闲连接」，多出来的连接用完就关。同一组参数改成 pool_block=True，同时处理数才降到 2，总耗时 2.01 秒。

httpx 侧：Limits(max_connections=2) 下 4 个并发，服务端同时处理数就是 2，总耗时 2.02 秒。它是硬上限，多出来的请求排队，排超过 pool 超时（默认 5 秒）就抛 PoolTimeout。

两个默认值放一起看：requests 默认 pool_maxsize=10 却默认不排队，等于「最多留 10 条空闲连接，但并发不设限」；httpx 默认 100 条硬上限，等于「并发最多 100，超了排队」。对内部接口这两件事差不多；对第三方限流接口，前者的「不设限」会真的打出去。

## 30 个并发下，两个默认值都没卡住

同一台服务端，每个请求睡 1 秒，30 个线程同时打。requests 默认 adapter：总耗时 1.58 秒，服务端峰值并发计数 31（含收尾噪声）。httpx 默认 limits：1.16 秒，峰值 30。

这是一次单样本测量，不足以下「谁更快」的结论；能得出的只有一句：在这组参数下，两边的默认连接池都没有成为瓶颈。

## 请求头：线路上其实只有五条，差别在顺序

用裸 socket 接一次请求，看真正发出去的字节。

requests：Host、User-Agent: python-requests/2.31.0、Accept-Encoding: gzip, deflate、Accept: */*、Connection: keep-alive。httpx：Host、User-Agent: python-httpx/0.29.0、Accept: */*、Accept-Encoding: gzip, deflate、Connection: keep-alive。

五条都在，顺序不同，UA 值不同，Accept-Encoding 都是 gzip, deflate（本机没装 brotli 和 zstandard，装了才会各自多一个编码）。头之后就是请求体，body 怎么分段、边界写在哪，见[multipart 那篇](https://yaohehe.github.io/2026-12-04-multipart-boundary.html)。

这一节差点写错。第一轮测试时 httpx 那边只有四条头，Connection 不见了，差点写成「httpx 不发 Connection 头」。后来发现是本机系统代理把这条头吃掉了——绕开代理重测，五条都在。凡是从网络上抓来的字节，先确认中间没有别人。

## 代理：一个连回环地址都要问代理

本机的 urllib.request.getproxies() 读出系统注册表里的代理 http://127.0.0.1:3067，返回里没有 no 项。

在这个环境下请求一个**没有任何程序监听**的 127.0.0.1:59999：httpx 默认设置下拿到 502，正文是 12 字节的 Bad Gateway——请求被交给代理了。改成 trust_env=False 或者设 NO_PROXY=127.0.0.1，变成 ConnectError [WinError 10061]。requests 默认设置下直接给 ConnectionError，根本没走代理。

原因在源码里。httpx 的 get_environment_proxies() 只从 getproxies() 返回的 no 项构造排除规则，源码注释也写明它会「falls back on System Registry and Config for proxies on Windows and macOS」；requests 走的是 should_bypass_proxies()，里面调用 proxy_bypass(hostname)——Windows 上读的是系统「本地地址不使用代理」那份名单，所以回环地址被判为直连。

对本地开发、内网服务、容器里的 sidecar 调用，这一条会直接改变结果：同一段代码换客户端，请求从「直连本机」变成「交给公司代理」，然后 502，或者被审计日志记一笔。连接层面的判活另有一套规则——对端已经关掉之后第一次 send 仍可能成功，这条我放在[TCP socket 那篇](https://yaohehe.github.io/2026-11-20-tcp-socket-send.html)里实测过。

## 解码：没有 charset 时，两边各走一条路

返回 Content-Type: text/plain（不带 charset）、正文是 GBK 编码的「订单编号」8 个字节。

requests：response.encoding 是 ISO-8859-1，response.text 是 '¶©µ¥±àºÅ'，apparent_encoding 猜成 Big5。httpx：encoding 是 utf-8，text 是一串替换符。

把正文换成 58 字节（更长的中文句子），结果方向不变：requests 仍按 ISO-8859-1 解，apparent_encoding 这次猜到 GB18030；httpx 仍用 utf-8。两边都不会去猜正文真实编码——只有服务端把 charset=gbk 写进响应头，两边才都正确解出「订单编号」。

这里有一处文档与实现对不上，值得单记：httpx 的兼容性文档说「HTTPX makes a guess at the encoding to use for decoding the response using charset_normalizer」，但 0.29.0 的 Client.__init__ 里 default_encoding 的默认值是字符串 "utf-8"，只有把它传成可调用对象时才会去猜。也就是说默认安装下它不猜，直接按 utf-8 加 errors="replace" 解——猜不中就是一堆替换符，不抛异常，也不告诉你有问题。

errors="replace" 这层后果是静默的：解出来的字符串长度对、类型对，写进库里也对，只是内容是乱码。requests 那侧的 ISO-8859-1 同样静默，而且解出来的东西更像「另一种语言」而不是乱码，肉眼更容易被骗过去。

## 异常树：同名不同根，except 写错就漏

两边的错误名字高度重合，但挂在不同根上。

| 情况 | requests | httpx |
|---|---|---|
| 连接被拒 / 连不上 | ConnectionError | ConnectError（在 NetworkError 下） |
| 连接阶段超时 | ConnectTimeout（同时是 ConnectionError 与 Timeout） | ConnectTimeout（在 TimeoutException 下） |
| 读取阶段超时 | ReadTimeout（只是 Timeout，不是 ConnectionError） | ReadTimeout（在 TimeoutException 下，不是 NetworkError） |
| 跳转过多 | TooManyRedirects | TooManyRedirects |
| 坏 JSON | requests.exceptions.JSONDecodeError | json.decoder.JSONDecodeError |
| 总根 | RequestException | HTTPError |

三个坑都在表里。第一，requests 的 ConnectTimeout 同时继承 ConnectionError 和 Timeout，而 ReadTimeout 只继承 Timeout——所以 except requests.ConnectionError 能抓住连接超时，抓不住读取超时。第二，httpx 的 TimeoutException 不是 NetworkError，except httpx.NetworkError 抓不到任何超时。第三，坏 JSON 那个异常：requests 包装过，httpx 直接把标准库那个抛给你，两边的 except 子句不能照抄。

## 三个真实报错，原文照抄

- ValueError: Invalid timeout (1, 2, 3). Pass a (connect, read) timeout tuple, or a single float to set both timeouts to the same value. —— requests 只接受标量或二元组，写三元组直接在这里炸。
- ValueError: httpx.Timeout must either include a default, or set all four parameters explicitly. —— httpx.Timeout(read=None) 这种「只想关掉读超时」的写法不行，要么给默认值，要么四个都写。
- requests.exceptions.JSONDecodeError 与 json.decoder.JSONDecodeError —— 同一次坏 JSON，两边抛的类不同，共用一个 except 就漏一边。

还有一个判断口径要提：同一台机器、同一个关闭端口，timeout=2 时 requests 抛 ConnectTimeout，timeout=5 时抛 ConnectionError。Windows 上「端口关闭」也可能先撞上连接超时，所以不要靠异常类名反推失败原因，要看 __cause__ 和报错文本。

## 从 requests 换到 httpx，需要改的七行

- 显式给超时：httpx.Client(timeout=httpx.Timeout(30.0))，别指望默认 5 秒够用；要完全关掉就 timeout=None。
- 显式开跳转：httpx.Client(follow_redirects=True)，或者每个请求带 follow_redirects=True。
- 检查 .url 类型：httpx 返回 URL 对象，拼字符串前要 str(response.url)。
- 检查 .next：httpx 里叫 next_request。
- 检查 except 子句：RequestException 换 HTTPError，ConnectionError 换 NetworkError，Timeout 换 TimeoutException。
- 本地或内网调用加 trust_env=False（或者设 NO_PROXY），否则回环地址也会被系统代理接管。
- 需要连续小请求时调大 keepalive_expiry，默认 5 秒会让间隔超过 5 秒的批量请求每轮重连。

## 本文没测到的部分

HTTP/2 只在官方文档层面确认「需要显式 http2=True 且依赖 h2 包」，本机没有起 TLS + ALPN 的服务端，所以没有协议协商的实测数据；TLS 验证、.netrc、自定义 HTTPAdapter 的重试策略、httpx 的 mounts 高级路由也都未覆盖。操作系统只有 Windows，Linux 与 macOS 上 proxy_bypass 的判定来源不同，代理那一节的结论不能直接搬过去。

## 常见问题

**Q：**项目里两个库都在用，能不能只改一个？

可以，但要把「谁负责超时」定死。混用时最常见的事故是：httpx 那侧按默认 5 秒跑得好好的，换成 requests 那一侧没写超时，某个慢接口把线程池占满。建议在封装层统一注入超时和 follow_redirects，不要依赖任何一个库的默认值。

**Q：**httpx 默认 5 秒，是不是意味着下载大文件不安全？

不是。5 秒是「两次收到数据之间」的上限，不是总时长。持续有数据返回的下载不会被掐断；卡住不动超过 5 秒才会抛 ReadTimeout。真要限制总时长，得自己在外面记时间。

**Q：**把 trust_env 关掉会不会漏掉公司要求的代理？

会。trust_env=False 是连 HTTP_PROXY / HTTPS_PROXY / NO_PROXY 一起不认。更稳的写法是保留 trust_env=True，只把内网和回环地址写进 NO_PROXY。

**Q：**这两个客户端的默认值以后会不会改？

会。本文所有数字都对应 requests 2.31.0 与 httpx 0.29.0，测于 2026-12-14。升级前建议把这几项写成一个断言测试，跑一遍就知道有没有变。
