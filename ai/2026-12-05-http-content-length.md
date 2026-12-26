---
title: "HTTP 消息边界：同一个 Content-Length 两端切出两种结果"
lang: zh-Hans
slug: 2026-12-05-http-content-length
published: 2026-12-05
html_url: https://yaohehe.github.io/2026-12-05-http-content-length.html
kind: technical
tags: [HTTP, Python, 排错]
has_affiliate_links: false
---

线上一条日志把我钉在椅子上：BadStatusLine: n":7}HTTP/1.1 200 OK。这不是乱码，是被切歪的 JSON 碎片顶到了状态行的位置上。上游返回的 Content-Length 少算了 5 个字节，那 5 个字节没有蒸发，它们排到了下一个请求的响应前面，被当成新响应的第一行去解析。

我在本机用 127.0.0.1 的回环端口重放了这件事：Windows 11 10.0.26300、CPython 3.13.14、urllib3 2.5.0、requests 2.31.0、werkzeug 3.1.3、h11 0.16.0，客户端是 http.client / urllib3 / requests，服务端是标准库 http.server / werkzeug 开发服务器 / h11 状态机。结论比报错更值得记住：**同一个 Content-Length 写错，客户端的结局是「静默半个 JSON」，服务端的结局是「501 Unsupported method」，两边都不报边界错误**。

**TL;DR**：HTTP/1.1 的消息体长度只可能由四条判据决定，而不同实现对同一份字节取的不是同一条。Content-Length 写小了，三家 Python 客户端全部静默截断、返回 200；写大了，三家全报错但报的名字各不相同；把 chunked 请求打给标准库 http.server，body 直接变成空字符串还是 200。排查顺序是：先比 len(body) 与声明长度，再看有没有第二条 Content-Length，最后确认对端到底认的是 Content-Length 还是 Transfer-Encoding。

本文不含亚马逊联盟链接，文中所有数字都来自本机回环实测，没有引用任何第三方跑分。

*从一条 BadStatusLine 定位到边界算错 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 边界只有一个问题：这段字节到哪儿结束

HTTP/1.1 没有「消息结束符」这种标记。一条连接上可以连着跑几十个请求响应，接收方要知道哪一字节属于这条消息，只能靠头部里的长度声明。RFC 9112 第 6.3 节把这件事拆成八条按优先级生效的规则，其中真正会被用到的是这几条：

- 响应是 HEAD、1xx、204、304 之一 → 头部空行后就是结束，不存在 body
- 同时有 Transfer-Encoding 和 Content-Length → 前者覆盖后者，且这条消息「ought to be handled as an error」
- 有 Transfer-Encoding 且 chunked 是最后一个编码 → 一直读 chunk 直到读到零长度块
- 只有 Content-Length → 按这个十进制数读固定字节
- 以上都没有 → 读到对端关闭连接为止

麻烦在于双声明那一条。RFC 9112 第 6.1 节写得比很多人以为的宽松：「A server MAY reject a request that contains both Content-Length and Transfer-Encoding or process such a request in accordance with the Transfer-Encoding alone.」也就是说，双声明时服务端既可以拒，也可以只按 Transfer-Encoding 处理 —— 但紧接着一句是硬的：「Regardless, the server MUST close the connection after responding to such a request」。我实测的三种服务端，只有一种做到了关闭连接。

## 客户端实测：同一份字节，三种收场

我先做最小对照：17 字节的 body {"ok":true,"n":7}，头部声明不同的长度，服务端写完就关连接，三个客户端分别读。

| 声明长度 | http.client | urllib3 2.5.0 | requests 2.31.0 |
|---|---|---|---|
| 17（正确） | 17 字节，200 | 17 字节，200 | 17 字节，200 |
| 12（少 5） | 12 字节，200，零异常 | 12 字节，200 | 12 字节，200 |
| 22（多 5） | IncompleteRead(17 bytes read, 5 more expected) | ProtocolError（内含同一个 IncompleteRead） | ChunkedEncodingError（内含同一个 IncompleteRead） |
| 两行 5 与 17 | 按第一行读 5 字节，getheader 却是 '5, 17' | InvalidHeader: Content-Length contained multiple unmatching values (5, 17) | 同 urllib3 |
| 17, 17 | 放弃判据，读到关闭 | 17 字节，200 | 17 字节，200 |
| 17, 5 | 放弃判据，读到关闭 | InvalidHeader: ... (17, 5) | 同 urllib3 |

这张表里最该警惕的是第二行：**少算 5 字节，三家客户端全部返回 200 和 12 字节的半截 JSON，一个异常都没有**。下游拿到的不是「损坏」而是「合法但残缺」的字符串，json.loads 会报 JSONDecodeError: Expecting ',' delimiter，于是排查方向会被带到 JSON 解析上，而不是长度声明上。

Content-Length: 17, 17 那一行更能说明「同一份字节两套判据」。RFC 9112 第 6.3 节第 5 条明确允许逗号列表，前提是「all values in the list are valid, and all values in the list are the same」。urllib3 实现了这条规则（源码里 lengths = {int(val) for val in content_length.split(",")}，长度集合只剩一个值才算合法），而 http.client 走的是另一条路：它把整个字段值丢给 int()，ValueError 一出现就把 length 置为 None，等于放弃长度判据、退化成「读到对端关闭」。

于是同一份 Content-Length: 17, 17 的响应，对端关连接时两家都正常；对端保持连接时，http.client 会一直等一个永远不会到来的 EOF。实测把对端 hold 6 秒、客户端超时设 2 秒：TimeoutError: timed out，耗时正好 2.0 秒。urllib3 在同一个场景里正常返回 17 字节。

## 服务端实测：Python 自带服务器只认一个字段

客户端这一侧还算讲道理，服务端就分裂得更明显。我用三个服务端收同一份请求：POST /smuggle，头部同时写 Content-Length: 6 和 Transfer-Encoding: chunked，body 是零长度块加一条藏在后面的 GET /admin。

- 标准库 http.server：把 0\r\n\r\nG 当成 6 字节 body 吃掉，剩下的 ET /admin 顶到请求行位置，回包里出现 HTTP/1.1 501 Unsupported method ('ET')
- werkzeug 3.1.3 开发服务器：按 chunked 处理，应用拿到空 body、wsgi.input_terminated=True、CONTENT_LENGTH='6'
- h11 0.16.0（uvicorn 用的协议状态机）：按 chunked 处理，EndOfMessage 后把 GET /admin HTTP/1.1 留在 trailing_data 里，their_state 已经是 DONE

501 Unsupported method ('ET') 这个字符串值得单独记一下，因为它不是「服务器不支持某个方法」，而是「服务器把 body 的尾巴当成了方法名」。看到这种报错，先数一下上游声明的长度，别去翻路由表。

更常见的版本没有报错。同一个标准库服务器，只带 Transfer-Encoding: chunked 不带 Content-Length 时，处理函数的 Content-Length 是 None、读到的 body 是 b''，响应码 200。紧接着那串 5\r\nhello 被当成下一个请求行，服务器回 400 Bad request syntax —— 但这个 400 是发给「第二个请求」的，第一个请求早就 200 返回了，业务层根本不知道自己收到的 body 是空的。

这一条几乎每天都会在真实项目里出现：requests 收到生成器当 body 时会自动改用 chunked。我抓下来的原始请求头是 Transfer-Encoding: chunked 且完全没有 Content-Length：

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

把同样的请求打到 http.server，客户端拿到 200，服务端记录的 body 是 b''。要复现这个坑，最短的代码如下：

```
import http.server, socketserver, threading, requests

class H(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0)   # chunked 请求这里是 0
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
print(r.status_code, r.content)      # 200 b'ok'，服务端收到 0 字节
```

修法只有两条：要么客户端把生成器拼成 bytes 让 Content-Length 正常出现，要么服务端明确支持 chunked。别指望「requests 自动帮你决定」，Python 官方文档写得很直白：body 是 str 或 bytes-like 时才设 Content-Length，**任何其它类型（文件与可迭代对象）都会被改成 chunk-encoded**。

## 五个不报错的边界改写

实测下来，有五种情况会把边界悄悄换掉，而且全都不抛异常。这才是这类问题的真实成本。

**第一种是长度写成非法十进制**。Content-Length: 17.0、0x11、17, 5 这三种写法，http.client 的 int() 全部 ValueError，然后 length = None，退化成读到关闭。只要对端关连接，你就拿到完整 17 字节、200、零异常 —— 看起来「能跑」。同一个字段打到标准库服务端，int() 同样失败，处理函数按 0 字节读，body 是空的。**同一个错值，客户端多读、服务端少读。**

**第二种是负数长度**。Content-Length: -1 在客户端被 if self.length < 0 直接丢弃（源码注释写的是 ignore nonsensical negative lengths），同样退化成读到关闭；在服务端 self.rfile.read(-1) 的含义是「读到 EOF」，于是处理函数卡在那里等一个不会来的 EOF。实测客户端等 4 秒没有任何状态行返回。这不是报错，是挂住。

**第三种是多编码的 Transfer-Encoding**。RFC 9112 第 6.1 节举的例子就是 Transfer-Encoding: gzip, chunked。http.client 判断 chunked 的方式是整字段精确等值：tr_enc.lower() == "chunked"，所以 gzip, chunked 判不出来，最终把整段 chunked 流原样交给调用方 —— 我拿到的 body 就是字面量 b'11\r\n{"ok":true,"n":7}\r\n0\r\n\r\n'，状态码 200，零异常。urllib3 2.5.0 的 .data（read() 路径）给的是同一段原始字节，而同一个对象走 stream() 路径拿到的却是解好的 {"ok":true,"n":7}；requests 走的是 stream()，所以你看到的是「正常」。同一个库的两条读取路径给出两种字节，这件事我在源码里对上了（stream() 里有 if self.chunked and self.supports_chunked_reads() 分支，read() 走的是另一条），但 read() 为什么绕过 chunked 没有官方说明，我只如实记录实测结果。

**第四种是 chunk 尺寸行写得宽松**。按 RFC 9112 第 7.1 节的文法，chunk-size = 1*HEXDIG，不该有正负号和空白。实测 http.client 接受 011、0x11、00011、+11、 11、11 、11;e=1 七种写法，全部正常读出 17 字节 —— 它用 int(line, 16) 解析，这些恰好都能过。真正会炸的是字母：zz 报 IncompleteRead(0 bytes read)，而 requests 报得更清楚：InvalidChunkLength(got length b'zz\r\n', 0 bytes read)。-11 报 ValueError: read length must be non-negative or -1。

**第五种是状态码把长度判据整条抹掉**。204 No Content 带 Content-Length: 17 加 17 字节 body，三家客户端一律返回 b''、200 —— 按第 6.3 节第 1 条这是对的，204 的 body 必须不存在。麻烦在于如果你在 204 上写了 body，服务端以为发出去了，客户端按规范丢弃，数据就无声地没了。

## Troubleshooting：四个能立刻复现的报错

下面四个报错都是我在本机回环端口上真跑出来的原文，没有一个是「典型报错」的转述。每个都给出最短复现和修法。

### 报错一：BadStatusLine 里夹着上一条 body 的残渣

**现象**：一条长连接上调 getresponse() 突然抛 http.client.BadStatusLine，异常里带的字符串是上一条响应 body 的尾巴，后面紧跟真实的状态行。只有偶发，重试有时就好了。

**原因**：上游把 Content-Length 算小了。少算的字节没有消失，它们留在内核缓冲区里；等第二个响应到达时，客户端读到的第一行就是「残渣 + 状态行」。我在本机复现的方式是分两次写：先写头部加 12 字节，隔 1.2 秒再写剩下的 5 字节与第二个响应，异常原文一模一样。如果那 5 字节恰好在第一次读缓冲里就被读走了，http.client 会直接丢弃（RFC 9112 第 6.3 节末段允许丢弃剩余数据），于是表现为「偶发」。

**解决**：修上游的长度算术，同时给客户端加一道自查 —— 长度对不上就当成错误，别让它进业务层。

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

这段校验拦不住「残渣已经被丢弃」的那一半，但能拦住「body 少了 5 字节还当成功」的那一半，后者才是真正会静默污染数据的那一半。

### 报错二：IncompleteRead 说还差 5 字节，requests 却报 ChunkedEncodingError

**现象**：读响应体时抛 IncompleteRead，消息里写明已读 17 字节、还差 5 字节。换 requests 报的是 requests.exceptions.ChunkedEncodingError，消息里同样夹着 IncompleteRead(17 bytes read, 5 more expected)。

**原因**：长度算大了，或者上游提前关了连接。注意 requests 那个异常名字很有误导性 —— 这条响应根本没有 Transfer-Encoding，它只是把底层所有「连接中断」统一包装成 ChunkedEncodingError。把这类异常 except 成「网络抖动、重试就好」，会把「上游长度算错」这个确定性缺陷永远盖住。

**解决**：区分「连接层中断」与「长度声明不符」。前者可以重试，后者重试一百次也一样，必须让上游修。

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

### 报错三：InvalidHeader 说 Content-Length 有多个不一致的值

**现象**：InvalidHeader: Content-Length contained multiple unmatching values (5, 17)。只有走代理或网关的链路才报，直连同一台后端不报。异常直接抛在 getresponse() 阶段，r.status_code 都拿不到。

**原因**：链路上有人追加了第二个 Content-Length，两个值不一样。RFC 9112 第 6.3 节第 5 条把这种消息定为 unrecoverable error，urllib3 照做了（lengths = {int(val) for val in content_length.split(",")}，集合大小大于 1 就 raise InvalidHeader），而 http.client 没照做 —— 它取第一行、读 5 字节、返回 200。

**解决**：先定位是谁在追加。一条命令能看出来：

```
curl -sv --http1.1 http://backend.local/health 2>&1 | grep -i -e content-length -e transfer-encoding
```

如果直连干净、过网关才出现两条，就去网关侧找「补 Content-Length」的配置项。客户端侧没有可靠的兜底 —— 一旦被 http.client 取到第一行，你拿到的 200 和 5 字节看起来完全正常。

### 报错四：read length must be non-negative or -1

**现象**：读响应体时抛一个和 HTTP 毫无关系的 ValueError: read length must be non-negative or -1，栈顶在 sockets 层。

**原因**：chunk 尺寸行是负数，比如 -11。http.client 用 int(line, 16) 解析出 -11，然后拿它去调 read()，撞上 read() 自身的参数校验。

**解决**：这不是客户端要修的东西，是上游把 chunk 尺寸写错了（常见于自己拼 chunked 的手写实现，或把十六进制格式化写成了带符号的十进制）。客户端能做的只有把这类异常单独归类，别让它混进业务异常：

```
import http.client

try:
    body = resp.read()
except http.client.IncompleteRead as e:
    body = e.partial            # 已收到的部分，可用于日志取证
    raise RuntimeError('incomplete: %r' % (e,))
except ValueError as e:
    if 'non-negative' in str(e):
        raise RuntimeError('upstream sent a negative chunk size: %s' % e)
    raise
```

## 一条连接复用时的正确自查顺序

边界错位的所有症状都长得很像，按下面顺序查可以少走弯路，而且每一步都有可执行的判据。

**第 1 步，先量差多少**。len(body) 与 getheader('content-length') 一比，差值是正数说明长度算大了（缺字节，会抛 IncompleteRead），负值说明算小了（有残渣，会污染下一个响应）。差值为零但业务解析失败，问题就不在边界上。

**第 2 步，再看有没有第二条声明**。r.getheaders() 能把重复头全部列出来，而 r.getheader('content-length') 会把多行拼成 '5, 17' 这样的字符串。看到逗号就要警觉：这条消息在 RFC 里已经是 unrecoverable，只是有的客户端没报。

**第 3 步，确认对端认哪个字段**。同一段字节，http.client、urllib3、requests 认 Transfer-Encoding，标准库 http.server 只认 Content-Length，h11 认 Transfer-Encoding。如果你在自建服务里同时看到这两个头，说明链路上有一层没按规范处理。

**第 4 步，别用长连接调试**。所有「偶发」的边界问题在短连接下都会变成「稳定通过」，因为读到关闭就结束了，残渣跟着连接一起被丢掉。要复现，必须用长连接连着发两个请求；要定位，必须把两个请求之间的时间拉开一点，让残渣落在第二个请求之后。

想追查缓存层与条目校验的配合，可以参考站点里这篇讲 [HTTP 缓存头与 ETag 八个静默默认值](https://yaohehe.github.io/2026-11-17-http-cache-control-etag.html)；边界对了但缓存命中了旧条目，症状会更像「内容对不上」。

## 什么时候该退回「读到关闭」

RFC 9112 第 6.3 节最后一句承认了现实：「Since there is no way to distinguish a successfully completed, close-delimited response message from a partially received message interrupted by network failure, a server SHOULD generate encoding or length-delimited messages whenever possible.」也就是说，读到关闭这个判据从设计上就分不清「完整」和「被截断」。

所以只有两种场景可以真的依赖它：一是你完全控制两端，且连接本来就一次性；二是你在做兼容老 HTTP/1.0 服务端的适配层。其余情况，只要 body 长度已知，就该老老实实写 Content-Length；长度确实不知道（流式生成、上游边算边发），才用 chunked，并且务必写完整的零长度尾块。

顺手一句给写服务端的人：http.server 只认 Content-Length 这件事不是 bug 报告，是设计边界 —— 它是个调试用服务器。要收 chunked 请求，用 h11、uvicorn、werkzeug 这类实现了 RFC 9112 第 6.3 节的实现。请求体内部怎么分段是另一个问题，本站 [multipart 边界三家用三种答案](https://yaohehe.github.io/2026-12-04-multipart-boundary.html) 那篇讲的是「一段 body 内部怎么切字段」，本篇讲的是「这段 body 到哪结束」，两件事经常一起出错，但排查顺序是反的：先定边界，再解字段。

还有一个容易被忽略的相邻问题：连接是否还活着。连上之后对端已经消失、send() 却照样返回成功，这件事在 [TCP socket 存活判定](https://yaohehe.github.io/2026-11-20-tcp-socket-send.html) 里实测过。边界错位与连接假活经常同时出现，先分清是「字节切歪」还是「对端不在了」，能省掉一半重试。重试本身也有坑，[requests 2.34.2 与 tenacity 9.2.1 的重试为什么没生效](https://yaohehe.github.io/2026-10-24-requests-2342-tenacity-921.html) 那篇给过完整的两层默认值对照 —— 但请记住，长度算错导致的 IncompleteRead 不属于可重试错误。

## FAQ

**Q：Content-Length 少算 5 字节，为什么 CPython 的客户端不报错？**

A：因为它严格按声明长度读，读满 12 字节就认为这条消息结束了，剩下的 5 字节不属于「这条消息」，所以没有理由报错。RFC 9112 第 6.3 节允许客户端丢弃响应之后的剩余数据，http.client 采用的正是「丢弃」策略，于是残渣要么被丢掉（静默）、要么在下一个响应到达时被当成状态行（BadStatusLine）。两种都不算它违约，所以永远不会有异常。

**Q：为什么 Content-Length 写成 17, 17 有的客户端正常、有的会挂住？**

A：RFC 9112 第 6.3 节第 5 条允许逗号列表，条件是所有值都合法且相同。urllib3 实现了这条（把字段按逗号拆开、去重、集合只剩一个才采纳），http.client 没实现 —— 它把整个字符串交给 int()，解析失败就把长度判据丢掉，退化成读到对端关闭。对端关连接时两家看起来一样，对端保持连接时 http.client 会一直等 EOF，实测超时报 TimeoutError。

**Q：只发 chunked 的请求，标准库 http.server 为什么会返回 200 却收到空 body？**

A：因为 BaseHTTPRequestHandler 的 body 长度只从 Content-Length 取。没有这个头时它认为请求没有 body，处理函数里的 self.rfile.read(0) 得到空串，响应照常发 200。chunked 的数据留在缓冲区里，被当成下一个请求的请求行去解析，于是你在同一连接上还会收到一个 400 Bad request syntax。这不是数据被拒，是数据被错位解释了。

**Q：同时出现 Content-Length 与 Transfer-Encoding，到底该按哪个读？**

A：按 Transfer-Encoding，这是 RFC 9112 第 6.3 节第 3 条的强制顺序，并且同一条还要求把这种消息当作错误处理。实测三家 Python 客户端都按 chunked 读（这一侧是对的），但标准库 http.server 按 Content-Length 读，于是同一份字节在两端切出两个边界，剩下的尾巴变成了 501 Unsupported method ('ET')。要修的是服务端：按第 6.1 节，回完这条请求必须关闭连接。

**Q：怎么判断问题出在长度声明而不是 JSON 本身？**

A：比 len(body) 与声明值。两者不等，问题就在边界；两者相等但 json.loads 失败，才轮到怀疑内容。如果两者相等、JSON 也能解，但字段少了，那要看是不是 204 / 304 这类状态码把 body 整条抹掉了 —— 这几类响应按规范不允许有 body，写了也会被客户端丢弃。

## 结语

把这次的结论压缩成一句：**HTTP/1.1 的边界不是一个数字，而是一条优先级链，而不同的实现对这条链的实现程度不一样**。同一份 Content-Length: 17, 17，urllib3 按 17 读，http.client 读到对端关闭；同一份 chunked 请求，requests 发得出去，http.server 收不到；同一份 gzip, chunked 响应，http.client 把整段流当正文交给你。全都不报错。

下次看到「偶发的 JSON 解析失败」「偶发的 501」「偶发的空 body」，先别怀疑业务代码，先量一量 len(body) 和声明长度差几个字节。差值是边界问题的指纹，而边界问题从来不喊疼。
