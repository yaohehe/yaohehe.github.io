---
title: "getaddrinfo 与 inet_aton：一个主机名，五套判据"
lang: zh-Hans
slug: 2026-12-05-getaddrinfo-inet_aton
published: 2026-12-05
html_url: https://yaohehe.github.io/2026-12-05-getaddrinfo-inet_aton.html
kind: technical
tags: [getaddrinfo, 主机名解析, Python]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-05-one-hostname-five-judges-three-answers-en.html
---

上周排查一个内网白名单：审核侧用 ipaddress 判「是不是内网地址」，连接侧直接把用户给的字符串丢给 urllib。两段代码各自都写对了，合起来却有一个口子——审核说「这不是 IP」，连接说「这是 127.0.0.1」。

我把这件事拆成了实验。环境是 Windows 11 build 26300 + CPython 3.13.14，全部在本机跑，没有碰任何外部服务，也自己起了一个只监听 127.0.0.1 的回环 HTTP 服务做对照。下面每一条都是当场量出来的，不是从文档推的。

本文不含任何联盟推广链接。

*一个主机名要走完的五道判定 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 先把账算清：五个接口，三种答案

同一个字符串，Python 里有五个地方会回答「这是不是地址」。我拿十组看起来都像 IP 的字符串喂进去，结果分成三类：认它是 127.0.0.1、判它非法、说没有这个域名。

| 字符串 | ipaddress | inet_aton 归一 | AI_NUMERICHOST | gethostbyname | 不带 flag |
|---|---|---|---|---|---|
| 127.0.0.1 | 合法 | 127.0.0.1 | 127.0.0.1 | 127.0.0.1 | 127.0.0.1 |
| 127.1 | 非法 | 127.0.0.1 | 127.0.0.1 | 拒绝 | 找不到 |
| 127.0.1 | 非法 | 127.0.0.1 | 127.0.0.1 | 拒绝 | 找不到 |
| 0177.0.0.1 | 非法 | 127.0.0.1 | 127.0.0.1 | 拒绝 | 找不到 |
| 0x7f.1 | 非法 | 127.0.0.1 | 127.0.0.1 | 拒绝 | 找不到 |
| 0x7f.0.0.1 | 非法 | 127.0.0.1 | 127.0.0.1 | 拒绝 | 找不到 |
| 2130706433 | 非法 | 127.0.0.1 | 127.0.0.1 | 拒绝 | 找不到 |
| 127.0.0.01 | 非法 | 127.0.0.1 | 127.0.0.1 | 拒绝 | 找不到 |
| 0 | 非法 | 0.0.0.0 | 0.0.0.0 | 拒绝 | 找不到 |
| 1.2.3.256 | 非法 | 报错 | 拒绝 | 拒绝 | 找不到 |

十组里只有一组被 ipaddress 认作合法地址，其余九组全部判非法（90%）。而同一批字符串，inet_aton 认下了九组，并把其中七组改写成 127.0.0.1。

这张表不是「谁对谁错」。它说明一件更要紧的事：**同一个字符串在不同入口被解释成不同的东西，而这些入口散落在同一个标准库里**。你写的白名单和实际发请求的代码，很可能各站在表的两端。

顺带一提，URL 解析层也不参与这件事：urlparse('http://0177.0.0.1/x').hostname 原样返回 '0177.0.0.1'，不做任何归一化。这正是之前那篇[urllib.parse 七处改写](https://yaohehe.github.io/2026-11-28-url-urllibparse.html)的同一个母题，只是换了层——那篇问字符串怎么被改写，这篇问改写完之后名字怎么变成地址。

## 默认值一：不限定 family，返回的不是一个地址

getaddrinfo('localhost', 80) 不限定 family、不限定 socktype 时，返回的是**两条**：先 ::1，后 127.0.0.1。这不是巧合。微软文档原句是「If the pNodeName parameter points to a string equal to "localhost", all loopback addresses on the local computer are returned.」——localhost 会返回本机全部回环地址，不是一个。

于是「取第一条」就成了一个安静的 bug。我起了一个只监听 127.0.0.1 的服务，然后写两种连法：

```
gai = socket.getaddrinfo('localhost', port, 0, socket.SOCK_STREAM)
s = socket.socket(gai[0][0], gai[0][1])
s.connect(gai[0][4])
```

结果 TimeoutError: timed out——服务在听，地址却对不上。换成 socket.create_connection(('localhost', port), timeout=3)，同一条服务立刻连通，对端是 ('127.0.0.1', port)。因为 create_connection 是按顺序逐条试，而我只试了第一条。

http.client.HTTPConnection('localhost', port) 走的是后者，所以它没事。真正会踩的是自己写循环、又只写了一轮的那种代码。Python 文档对此有明确要求：「These addresses should generally be tried in order until a connection succeeds.」

顺带把 hosts 这一级也验了：本机 hosts 文件里写了 kubernetes.docker.internal 与 host.docker.internal 两行，前者解析到 127.0.0.1、后者到 192.168.31.162，两条都成功。这两个名字在 DNS 里并不存在，所以解析器确实会读 hosts 这一级——getfqdn('127.0.0.1') 甚至直接回了 hosts 里的那个名字。

反过来，gethostbyname('localhost') 只回一个 127.0.0.1（它只做 IPv4），gethostbyname_ex('localhost') 回的三元组第一位不是 'localhost'，而是本机名。**同一个名字，在这个模块里有三个不同的「主答案」。**

## 默认值二：service 写成数字，端口会静默取模

getaddrinfo 的第二个参数不一定要是整数。它接受服务名，也接受数字串。我喂了十四组样本：

| service 参数 | 实际端口 |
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
| 空字符串 | 0 |
| http-alt | 报错 |

65536 变成 0、99999 变成 34463、131072 变成 0，全部是**对 65536 取模之后的结果**，而且没有一条警告。这比报错危险得多：报错你会去查，取模后的端口照样能连——只要那个端口上恰好有服务。

http-alt 反而是唯一一个报错的，因为服务名不是解析器现算的，它来自系统的服务名表：getservbyname('http') 给 80、getservbyname('http-alt') 直接 OSError: service/proto not found。也就是说，名字路径严格、数字路径宽松，而这两条路径共用同一个参数位。

## 默认值三：不设 AI_NUMERICHOST，像 IP 的串仍会去查 DNS

为什么 0177.0.0.1 在 inet_aton 里是 127.0.0.1？因为它根本不是一个「IPv4 点分四段」检查，它继承的是 C 库 inet_aton() 的语法。Linux man page 写得很清楚，地址可以是四种形态之一：a.b.c.d、a.b.c、a.b、a，并且「In all of the above forms, components of the dotted address can be specified in decimal, octal (with a leading 0), or hexadecimal, with a leading 0X.」

那份 man page 的示例就有一行：$ ./a.out 0x7f.1   # First byte is in hex 输出 127.0.0.1。我本机跑出来一字不差。

Python 文档也不藏这件事。一处是「inet_aton() also accepts strings with less than three dots; see the Unix manual page inet(3) for details.」另一处更直白：「Note that exactly what is valid depends on the underlying C implementation of inet_aton().」

关键在于 getaddrinfo 默认**不做**这个转换。微软文档对 flag 的描述是两句话分工：「If neither AI_CANONNAME nor AI_NUMERICHOST is used, the getaddrinfo function attempts resolution. If a literal string is passed getaddrinfo attempts to convert the string, and if a host name is passed the getaddrinfo function attempts to resolve the name.」以及「When the AI_NUMERICHOST bit is set, the pNodeName parameter must contain a non-NULL numeric host address string, otherwise the EAI_NONAME error is returned. This flag prevents a name resolution service from being called.」

本机实测：AI_NUMERICHOST 下 0177.0.0.1、0x7f.1、127.1、2130706433 全部老老实实解析成 127.0.0.1；**去掉这个 flag，四个全部变成「找不到这个域名」**（Errno 11001）。同一个函数、同一个字符串，一个 flag 之差，结论从「这是本机」变成「不存在」。

这就是白名单缝隙的完整形态：审核侧用 inet_aton 或 ipaddress 判，连接侧用默认 getaddrinfo。两个判据对同一串的答案可以相反，而**失败方向也是双向的**——可能放行了本该拒的，也可能拒掉了本该放的。

## 默认值四：host 传 None，拿到的是回环不是通配

这一条每年都能坑到人。四种写法，四种含义：

- getaddrinfo(None, 8080)：回环，::1 与 127.0.0.1
- 带 AI_PASSIVE 且 host 为 None：通配，:: 与 0.0.0.0
- getaddrinfo('', 8080)：本机全部注册地址，实测 7 条，含链路本地与私有网段
- getaddrinfo('localhost', 8080)：回环，2 条

微软文档把前两条的差别写成了两句话，正好互为镜像：不设 AI_PASSIVE 且 host 为 NULL 时，「the IP address portion of the socket address structure is set to the loopback address」；设了 AI_PASSIVE 才是 INADDR_ANY 与 IN6ADDR_ANY_INIT。

所以「起个服务器」漏掉 AI_PASSIVE，监听会落在回环上：本机能访问、日志一切正常、外部连不上，而且不报任何错。空字符串那条更微妙——它不是「没指定」，而是「本机所有地址」，条数取决于机器装了多少张网卡。

同一片段里还有个不对称值得记：开了 AI_CANONNAME 之后，返回的 IPv6 那条带规范名，IPv4 那条的 canonname 是**空串**。微软文档专门警告过这种形态：「The getaddrinfo function can return success when the AI_CANONNAME flag is set, yet the ai_canonname member in the associated addrinfo structure is NULL.」

AI_ADDRCONFIG 我也试了：本机加不加它，返回的两条一模一样（::1 与 127.0.0.1 都在）。文档说回环地址「is not considered a valid global address」，但**别指望它替你排掉 ::1**——至少在这台机器上没有任何变化。

## 默认值五：非 ASCII 名字先被折成 ASCII

getaddrinfo 收到非 ASCII 名字时会先做一次 IDNA 编码，用的是 Python 内置的 idna 编解码器，也就是 IDNA2003 加 nameprep。RFC 3491 对它做的事只有两句原话：一是「This profile specifies mapping using the following tables from STRINGPREP: Table B.1, Table B.2」，二是「This profile specifies using Unicode normalization form KC」。

B.1 是「commonly mapped to nothing」，B.2 是大小写折叠，再加一层 NFKC。三层叠起来的效果，我测试了四个字符串：

| 输入 | encode('idna') 结果 | 解析结果 |
|---|---|---|
| 全角字母的 example.com | example.com | 172.66.147.243 |
| 全角大写加全角句号 | example.com | 172.66.147.243 |
| example 加全角句号 com | example.com | 172.66.147.243 |
| ex 加零宽空格 ample.com | example.com | 172.66.147.243 |

**四个看起来完全不同的域名，在解析层是同一个。** 这不需要同形字、不需要视觉欺骗，只要往中间插一个零宽字符，字符串比对就失配，而解析器照常连到目标。如果你的白名单按 == 比字符串，它挡不住上面任何一行。

顺带两条：münchen.de 会自动编成 xn--mnchen-3ya.de 并正常解析（说明这条路是通的）；例子.测试 也编码成功为 xn--fsqu00a.xn--0zwm56d，但解析返回 11001——那是这个域名真的没有记录，不是编码失败。example 这个顶级域下的名字永远不解析，这是 RFC 6761 的规定。

还有一个容易忽略的入口：**传 bytes 不走这条归一化**。getaddrinfo(b'localhost', 80) 能成功，但把 münchen.de 的 UTF-8 字节传进去直接 11001——字节被原样当成名字，没有 idna 这一步。

## 默认值六：失败有两种异常类型，耗时差三个数量级

大多数人只写 except socket.gaierror。本机实测里有一半的失败不是它抛的。

```
socket.getaddrinfo('localhost..', 80)
socket.getaddrinfo('a' * 64 + '.invalid', 80)
socket.getaddrinfo('a' * 63 + '.invalid', 80)
```

三行的结局依次是：UnicodeEncodeError: label empty、UnicodeEncodeError: label too long、gaierror: [Errno 11001]。标签长度 63 是分界：63 个 a 走完编码、进 DNS、拿到 11001；64 个 a 在编码阶段就被 idna 拦下（position 0-63）。localhost.. 这种尾点写重的情况也在编码阶段炸。

这两类异常没有共同基类可以兜——UnicodeEncodeError 是 ValueError 的子孙，gaierror 是 OSError 的子孙。

耗时更要命。同样是「解析失败」，本机量到的差距是：

- 127.1 到 0.4 毫秒
- 0x7f.1 到 0.4 毫秒
- 1.2.3.256 到 0.4 毫秒
- nonexistent-1205.invalid 到 39 毫秒
- 2130706433 到 2709 毫秒
- 0 到 2698 毫秒

前三个被本地判据秒拒，后两个是纯数字串、被当成名字送进了 DNS，等了整整 2.7 秒才回 11001。所以一个 timeout=1 的客户端在 2130706433 上根本看不到 gaierror，它先看到的是 TimeoutError——**同一个原因，报出来的异常取决于你的超时设成多少**。

## 默认值七：要不要走代理，是第六套判据

这一条最初不在计划里，但它解释了另一半现象。本机的 HTTP_PROXY、http_proxy、NO_PROXY 全是空的，可 urllib.request.getproxies() 返回了一组代理。文档原句是：「It scans the environment for variables named <scheme>_proxy ... and when it cannot find it, looks for proxy information from System Configuration for macOS and Windows Systems Registry for Windows.」

也就是说，**没有环境变量不代表没有代理**。本机注册表里 ProxyEnable=1、ProxyServer 指向 127.0.0.1:7890，ProxyOverride 是一长串用分号隔开的模式，其中一条是 127.*。

这是第六套判据，和前面五套都不共享代码。判定「这个 host 要不要绕过代理」的实现，读源码只有一句关键动作：

```
elif fnmatch(host, test):
    return True
```

fnmatch——字符串通配，不是 IP 语义。于是九个字符串的判定结果长这样：

| host | proxy_bypass |
|---|---|
| 127.0.0.1 | True |
| 127.1 | True |
| 127.0.0.01 | True |
| 2130706433 | True（无点，命中 local 规则） |
| localhost | True |
| LOCALHOST | True |
| localhost. | False |
| 0177.0.0.1 | False |
| 0x7f.1 | False |

127.1 和 0177.0.0.1 在 inet_aton 里是同一个地址，在代理判定里一个直连一个走代理。localhost. 与 localhost 也是同一个地址，同样被分到两边——因为「无点即本地」那条规则只问 host 里有没有点，尾点一加，规则就整条失效。

实测后果：urlopen('http://0177.0.0.1:端口/') 挂到 3 秒超时；用 ProxyHandler({}) 关掉代理，同一句在 5 毫秒内返回 URLError: <urlopen error [Errno 11001] getaddrinfo failed>。而 127.1 因为 bypass 为真，无论开不开代理都是立刻 11001。

补一句诚实的边界：localhost. 的 bypass 虽然是 False，本机 urlopen 仍然 200——因为请求被交给了代理，而代理恰好能连回本机。bypass 为 False 的后果是「交给代理」，不是「必然失败」；失败与否取决于代理认不认这个名字。

## 踩坑录：五个真实报错

**报错一：socket.gaierror: [Errno 11001] getaddrinfo failed**

原因：名字不存在，或者它像 IP 但其实不是合法 IPv4（1.2.3.256）。注意 Windows 的 errno 是 11001，不是 Linux 的 -2；按数字硬编码判断的代码换系统会失效。修法：只判异常类型；要区分原因，先确认平台再看 e.errno，或改用 AI_NUMERICHOST 主动区分「字面量」与「名字」。

**报错二：UnicodeEncodeError: 'idna' codec can't encode character '\x2e' in position 10: label empty**

原因：localhost.. 尾点写重，或者名字里出现连续两个点，某个标签为空。修法：进解析器之前先按点切分、丢掉空标签。

**报错三：UnicodeEncodeError: 'idna' codec can't encode characters in position 0-63: label too long**

原因：单个标签超过 63 字符。它不会退化成 gaierror，只在 idna 这一层抛。修法：except (socket.gaierror, UnicodeError) 两个都接。

**报错四：TimeoutError: timed out**

原因：getaddrinfo 的返回值取第 0 条，拿到了 ::1，而服务只在 IPv4 上听。看起来像服务没起，其实地址选错了。修法：用 socket.create_connection，或自己按返回顺序逐条试、记下最后一条的真实异常。

**报错五：URLError: <urlopen error [Errno 11001] getaddrinfo failed> 与 InvalidURL: URL can't contain control characters**

原因：前者是代理链路里的解析失败（同一条 URL 在关掉代理后仍然是 11001，但耗时从 3 秒变 5 毫秒）；后者是 '127.0.0.1 ' 结尾带了个空格，inet_aton 收得下这个空格、http.client 收不下。修法：URL 里的 host 先 strip() 再解析，但**别用 inet_aton 当合法性判据**——它连空格都收。

## 三条固定写法

第一条，连接侧不要「取第一条」。让标准库替你遍历：

```
sock = socket.create_connection(('example.test', 443), timeout=5)
```

第二条，审核侧与连接侧必须用同一个函数，且都对结果里的地址做判定。顺序是：先 getaddrinfo 得到 sockaddr，对 sockaddr 里的 IP 做判定，通过了就直接连那个 sockaddr——**不要丢掉结果、拿原字符串再连一次**，那等于把判定和执行拆回两套判据。

```
infos = socket.getaddrinfo(host, port, socket.AF_UNSPEC, socket.SOCK_STREAM)
for fam, typ, proto, canon, sa in infos:
    if ipaddress.ip_address(sa[0]).is_private:
        continue
    sock = socket.socket(fam, typ, proto)
    sock.settimeout(5)
    sock.connect(sa)
```

第三条，端口自己校验。service 位接受字符串、也接受名字，还在越界时静默取模；把整数转换之后的 1 到 65535 检查写在自己手里，比事后猜「0 端口为什么连不上」便宜得多。

这套「默认值从哪张表来」的问法和之前那篇[Python 默认编码](https://yaohehe.github.io/2026-11-25-encoding-python.html)是同一个思路：不写参数时，解释器去哪张表查答案，那张表又是什么时候变的。名字解析只是把问号往前挪了一步。

## 本文的边界

Python 文档里有一句必须原样引用的话：「The behavior with default values of family, type, proto and flags is system-specific.」

所以「不带 flag 时 0177.0.0.1 被当成域名」这条，是**这台 Windows 11 上的实测结论**，不是通例。Linux 上 getaddrinfo 面对同样的串很可能直接按字面量处理——我在本机没有 Linux 环境，不替它下断言。inet(3) 是 Linux man page，我只把它当「形态为什么这么宽」的依据，不当实测依据。

代理那一段依赖本机注册表里的 ProxyOverride，换一台机器结论会变；能复用的是判断方法，不是那张表。IPv6-only 网络下的 AI_ADDRCONFIG 行为没有测。localhost 的两条返回顺序也只代表这台机器，文档说顺序随系统。

## 常见问题

**Q：为什么 getaddrinfo('localhost') 第一条是 ::1？**

**A：** 微软文档说得很清楚，localhost 会返回本机全部回环地址。返回顺序由系统决定，Python 文档明确写着默认行为「is system-specific」，并要求按顺序逐条试。第一条不等于最可能成功的那个。

**Q：那还用 inet_aton 吗？**

**A：** 不做校验用。它只是 C 库语法的透传，连「少于三个点」和八进制、十六进制都收，结尾带空格的串也收。校验用 ipaddress（严格），连接用 getaddrinfo 的结果（sockaddr），两件事分开。

**Q：AI_ADDRCONFIG 能不能把 ::1 排掉？**

**A：** 本机实测不能——加上它之后返回的两条与不加时完全一样。文档只说回环地址不算 global address，没有承诺会改变 localhost 的返回集。想固定走 IPv4，就显式传 AF_INET。

**Q：中文域名为什么有时能解析、有时报 11001？**

**A：** 编码这一步几乎总会成功（例子.测试 编成 xn--fsqu00a.xn--0zwm56d），失败发生在 DNS：没有 A/AAAA 记录就是 11001。真正要注意的是相反方向——全角字母、全角句号、零宽空格都会被 nameprep 折成纯 ASCII，看起来是两个域名，解析出来是同一个，字符串白名单挡不住。

连上之后的事是另一层：连接还在不在，要看[TCP 判活](https://yaohehe.github.io/2026-11-20-tcp-socket-send.html)；对面是不是它自称的那个，要看[证书链验证](https://yaohehe.github.io/2026-11-23-tls-verify.html)。名字这一层只负责一件事：把一个字符串换成一组可以尝试连接的地址，以及决定失败时长什么样。
