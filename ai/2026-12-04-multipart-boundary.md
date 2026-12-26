---
title: "multipart 的 boundary：谁在决定请求体从哪断开"
lang: zh-Hans
slug: 2026-12-04-multipart-boundary
published: 2026-12-04
html_url: https://yaohehe.github.io/2026-12-04-multipart-boundary.html
kind: technical
tags: [multipart, 文件上传, HTTP]
has_affiliate_links: false
---

你写了一个上传接口，测试机上一切正常，上线后收到三种完全不同的故障：Flask 那边 500，日志里是 ValueError；FastAPI 那边 200，但表单里一个字段都没有；还有一次文件传上来了，内容只有前半段，校验和却过了。

三种现象，三个不同的框架，看起来毫无关系。它们其实是同一个问题的三种表现：**这份请求体从哪一段算作「第一个字段的开始」，由谁说了算。**

multipart/form-data 是唯一一种「请求体自己描述自己的格式」的编码。它没有长度前缀，没有类型标签，只有一串分隔符。解析器从头到尾只做一件事：找分隔符，切开。找错一处，后面的全部错位。

*multipart 请求体从拼到切 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 请求体在 wire 上到底长什么样

先看一份最小的。一个字段名叫 t、值是 abc 加上一个换行，按规范拼出来是这 73 个字节：

```
--XBOUND\r\n
Content-Disposition: form-data; name="t"\r\n
\r\n
abc\r\n
\r\n
--XBOUND--\r\n
```

拆开数一遍：

- --XBOUND 是分隔行，前面两个短横是 RFC 2046 规定的，不是你随便加的
- 分隔行必须自己带一个 CRLF 结尾
- 然后是这个 part 的头，Content-Disposition 必带，name 参数必带
- 一个空行（两个 CRLF）之后才是数据
- 数据结束，**再来一个 CRLF**
- 然后是下一个 --XBOUND，或者结束行 --XBOUND--

注意倒数第二行和倒数第三行：**abc\r\n 之后还有 \r\n**。这两个 CRLF 一个是数据里的，一个是分隔符的。这就是整套格式里最容易写错的一个字节对，第五节专门量它。

如果值是空的呢？\r\n\r\n 之后直接跟 \r\n--XBOUND--，wire 上一个字节都没有。**空值在字节层不存在，只存在于「头结束了、下一个分隔符还没到」这个位置关系里。**

RFC 2046 §5.1.1 把边界定义写得很死：

> The boundary delimiter line is then defined as a line consisting entirely of two hyphen characters ("-", decimal value 45) followed by the boundary parameter value from the Content-Type header field, optional linear whitespace, and a terminating CRLF.

也就是说分隔行是「两个短横 + boundary 值 + 可选空白 + CRLF」，而结束行是把最后的 CRLF 换成两个短横再加 CRLF。规范里还有一句常被忽略的：

> Boundary delimiters must not appear within the encapsulated material, and must be no longer than 70 characters, not counting the two leading hyphens.

边界串不许出现在被封装的数据里，长度不超过 70 字符。这两条都是**发送方的责任**——接收方没有义务帮你检查。

## 第一道关：boundary 是客户端定的，服务端只能照读

boundary 不是协议常量，是发送方随手挑的一个字符串，写在 Content-Type 里。接收方拿到什么就用什么切。

问题出在「写在 Content-Type 里」这一步。HTTP 头参数的语法里，有些字符在裸写的时候会被截断。我用 werkzeug 的 parse_options_header 分别喂了四种写法，结果如下：

| Content-Type 里的写法 | 解析出来的 boundary |
|---|---|
| boundary=gc0pJq0M:08jU534c0p | gc0pJq0M |
| boundary="gc0pJq0M:08jU534c0p" | gc0pJq0M:08jU534c0p |
| boundary=simple boundary | simple |
| boundary="simple boundary" | simple boundary |
| boundary=ab;cd | ab |

加了引号就对，不加就被砍。三种被砍的写法**全都不报错**，解析器拿着一个更短的串去切请求体，切不中，然后错误在几层之外冒出来——通常是「字段缺失」或者「返回空表单」，跟你当初写那个 Content-Type 的地方隔了十几行代码。

RFC 2046 对这个坑有明确警告：

> WARNING TO IMPLEMENTORS: The grammar for parameters on the Content-type field is such that it is often necessary to enclose the boundary parameter values in quotes on the Content-type field.

所以判据很简单：**如果你的代码手工拼 Content-Type，boundary 一律加引号。** 用框架自动生成的，别看字符串，去看 parse_options_header 的返回值。

缺参数的报错倒是清楚。starlette 直接抛 MultiPartException: Missing boundary in multipart.，一句话定位。相比之下 werkzeug 的 parse_options_header('multipart/form-data') 只是安静地返回一个空字典，什么时候炸取决于下一层。

## 第二道关：分隔符前面那个 CRLF，不属于数据

这是整套格式里最反直觉的一条。RFC 2046 §5.1.1 的 NOTE 原文：

> The CRLF preceding the boundary delimiter line is conceptually attached to the boundary so that it is possible to have a part that does not end with a CRLF (line break). Body parts that must be considered to end with line breaks, therefore, must have two CRLFs preceding the boundary delimiter line, the first of which is part of the preceding body part, and the second of which is part of the encapsulation boundary.

翻译过来：分隔行前面的那个 CRLF 算分隔符的一部分，不算数据。所以**想让数据以换行结尾，wire 上必须出现两个 CRLF**。

我实际跑了这两种拼法，值都是 abc\r\n，四个字节：

- 正确编码（两个 CRLF，73 字节）：werkzeug 读回 'abc\r\n'，starlette 读回 'abc\r\n'，email 解析器读回 'abc\r\n'
- 只写一个 CRLF（71 字节）：三个解析器全都读回 'abc'

差两个字节，少一行换行，**没有任何一个解析器报警**。如果你在做「按行解析上传的日志文件」或者「校验文件末尾是否有换行」，这里就是一个稳定的、每次都会复现的丢字节点。

顺带一个更糟的：手写 split(b'--' + boundary) 的解析器，**两种拼法都给 'abc'**。因为它先按分隔符切，再 strip(b'\r\n')，数据尾部本该保留的换行被当成填充吃掉了。这就是为什么「自己写个 20 行解析器」在 demo 上永远够用，在真实文件上永远差一点。

## 第三道关：name 和 filename 只转义三个字节

WHATWG 的 HTML 规范里，multipart 编码算法的转义规则只有一句，但每个字都要看：

> For field names and filenames for file fields, the result of the encoding in the previous bullet point must be escaped by replacing any 0x0A (LF) bytes with the byte sequence %0A, 0x0D (CR) with %0D and 0x22 (") with %22. The user agent must not perform any other escapes.

只转三个字节：LF、CR、双引号。**别的都不转**——反斜杠不转，非 ASCII 不转，百分号本身也不转。所以一个名字里带 % 的字段，浏览器发出去的还是 %，接收方无法区分「原本就有个百分号」和「这是转义序列的转义字符」。规范自己也知道这点，选择不管。

那么合规编码的字段名，三个解析器读回来是什么？我造了一个名字叫 a"b 的字段，两种写法各发一次：

| 写法 | werkzeug 3.1.3 | starlette 0.50.0 | email 解析器 |
|---|---|---|---|
| 未转义 name="a"b" | a | a"b | a |
| 合规转义 name="a%22b" | a"b | a%22b | a%22b |

看第二行：**浏览器按规范发的 a%22b，在 FastAPI 里读出来就是字面量 a%22b，不是 a"b。** werkzeug 反而会做一次百分号解码，把它还原成 a"b。同一个字段名，两个主流框架给出两个不同的键，而两边都没报错。

第一行更值得记：未转义的 name="a"b" 在 werkzeug 和 email 解析器里都截断成 a。**一个手写的客户端（curl、脚本、老 SDK）不发转义，你的字段名就会在服务端被砍掉后半截。**

再往下一步就是头注入。我在 name 里塞了一个 CRLF 和一个假头：

```
name="x\r\nX-Injected: 1"
```

四个解析器的答案：

- werkzeug：键变成 None。字段还在 request.form 里，但你用 'x' 取是 KeyError
- starlette：键变成 "x，多一个前导引号
- email 解析器：键是 x，注入的那个头被当普通头丢掉
- 手写 split：键是 x

一份字节，四个键。**这就是为什么不能拿「我本地能取到值」当作解析正确的证据。**

## 第四道关：同名出现多次，不许合并

RFC 7578 §5.2 只有一句，但它是硬约束：

> Form parts with identical field names MUST NOT be coalesced.

多文件上传、复选框、多选下拉框，全靠这一条。同一份请求体里发三个同名 part，我实测：

| 解析器 | 结果 |
|---|---|
| werkzeug | getlist('k') → ['1', '2', '3'] |
| starlette | getlist('k') → ['1', '2', '3'] |
| email 解析器 | 三个独立 part，各自完整 |
| 手写 split | ['1', '2', '3'] |

看起来都对。坑在取值那一行：werkzeug 的 MultiDict 用 form['k'] 只给第一个 '1'，['1','2','3'] 得用 getlist。我在本机核过一遍：m['k'] 是 '1'，m.getlist('k') 是 ['1','2','3']。

所以「用户勾了三个选项，我只收到一个」这类 bug，九成不是前端没发，是你的代码用了单值取值。

## 第五道关：没人替你删文件名里的路径

RFC 7578 §4.2 引用 RFC 2183 §2.3 的原文：

> do not use the file name blindly, check and possibly change to match local file system conventions if applicable, and do not use directory path information that may be present.

规范把这件事交给接收方，不是解析器。我发了一个 filename="../../etc/passwd"：

- werkzeug：原样保留 ../../etc/passwd
- starlette：原样保留
- email 解析器：原样保留
- 手写 split：干脆把 filename 丢了（只返回内容）

三个正经解析器都不清洗。你要是拿 filename 直接拼 os.path.join(UPLOAD_DIR, filename)，写到哪就看你运气了。

werkzeug 提供了 secure_filename()，但它不是免费的：secure_filename('../../etc/passwd') 给 'etc_passwd'（路径去掉，斜杠变下划线），而 secure_filename('报价单.pdf') 给 **'pdf'**——中文名整段被剥掉，只剩扩展名。这个函数只保留 ASCII 字母数字和下划线连字符，非 ASCII 一律删。

所以正确的做法不是「调个函数」，是**自己生成存储名**（UUID + 白名单扩展名），把原始文件名只当展示字段存进数据库。

同一条线上还有另一个静默失败。用户在文件选择框里点了一下又清空，浏览器会发一个 filename=""、内容 0 字节的 part。实测：

- werkzeug：request.files['f'] 存在，filename 是 ''，read() 是 b''
- starlette：UploadFile.filename 是 ''，内容空
- 手写 split：字段值 ''

也就是说 if 'f' in request.files 会是 True。**「没选文件」和「选了个空文件」在字段存在性上不可区分**，只能靠 filename == '' 或 len(content) == 0 区分。少判这一条，你的接口就会接收一堆 0 字节文件。

## 第六道关：分隔符提前出现，四种坏法

只要文件内容里出现 \r\n-- 加上你的 boundary，整个结构就断了。RFC 7578 §4.1 说得很清楚：

> As noted in Section 5.1 of [RFC2046], the boundary delimiter MUST NOT appear inside any of the encapsulated parts, and it is often necessary to enclose the "boundary" parameter values in quotes in the Content-Type header field.

我造了一个内容为 HEAD\r\n--XBOUND\r\nTAIL 的文件，四个解析器给出四种坏法：

- werkzeug：抛 ValueError: Invalid form-data cannot parse beyond State.PART，接口 500
- starlette：抛 MultipartParseError: Found invalid character 13 in header at 92，接口 400
- email 解析器：**不抛异常**，切成两个 part——第一个拿 HEAD，第二个没有 name、内容 TAIL，另外记一个 MissingHeaderBodySeparatorDefect
- 手写 split：静默返回 HEAD，后半段直接消失

只有 email 解析器留了痕迹（defect 列表），前两个是硬失败，最后一个连失败都没有。这就是为什么 boundary 必须是随机串、必须够长：它不是给你看的，是给「数据里恰好出现这个串」这件事上保险的。

顺带说一个反向的好消息。RFC 2046 写着「边界串比对只要前缀命中即可」：

> NOTE TO IMPLEMENTORS: Boundary string comparisons must compare the boundary value with the beginning of each candidate line. An exact match of the entire candidate line is not required; it is sufficient that the boundary appear in its entirety following the CRLF.

按这句话字面读，数据里有一行 XBOUNDARY-不是分隔符 应该被当成分隔行——因为它以 XBOUND 开头。我实测了，**三个正经解析器都没有这么做**，全部把整段内容原样返回。原因在分隔行的定义里：boundary 之后只允许「可选线性空白」，ARY-不是分隔符 不是空白。所以那条 NOTE 说的是「按行首比对」，不是「前缀命中就算」。规范里相邻两段自相矛盾的措辞，实现方选了保守的那一边。

## 还有三处只在特定实现上才炸

### 分隔行只用 LF

有人手写客户端时习惯写 \n。同一份请求体四次结果：

- werkzeug：正常解析，拿到值
- starlette：MultipartParseError: Did not find CR at end of boundary (8)
- email 解析器：正常解析
- 手写 split：返回**空串**，不是报错

两个收下、一个拒绝、一个给空。这就是「换个客户端就挂」和「换个框架就挂」同时成立的原因。

### 缺结束分隔符

客户端上传到一半断开，或者 body 被代理截断，最后那个 --XBOUND-- 没了：

- werkzeug：ValueError: Invalid form-data cannot parse beyond State.DATA，500
- starlette：返回**空表单**，0 个字段，不抛异常
- email 解析器：数据照常读出
- 手写 split：数据照常读出

FastAPI 这条最危险。用户点了上传、网络断了一下、你的接口返回 200 和一个空 dict，前端以为上传成功。

### Content-Transfer-Encoding

RFC 7578 §4.7 已经明确弃用：

> Senders SHOULD NOT generate any parts with a Content-Transfer-Encoding header field.

但老客户端还会发。我发了一个 Content-Transfer-Encoding: base64、内容 aGVsbG8= 的 part：

- email 解析器：解开成 hello
- werkzeug / starlette / 手写 split：给字面量 aGVsbG8=

同一份请求体，一边是五个字母，一边是八个字母加一个等号。谁都没错——三个 web 框架根本没实现 CTE 解码。

### charset 参数

如果 Content-Type 上写了 charset=gbk 而数据其实是 UTF-8：

- starlette：按 gbk 解，你好 变成 浣犲ソ
- werkzeug：忽略 charset 参数，还是 你好

starlette 这段逻辑在 formparsers.py 里是显式的——读 params.get(b"charset", "utf-8")，所以 charset 写错就会静默乱码。**如果你的表单来源不可控，别让这个参数从外部传进来。**

## Troubleshooting：五个真实报错，和它们真正在说什么

**1. 413 Request Entity Too Large: The data value transmitted exceeds the capacity limit.**

这是 werkzeug 的超限报错。问题在于 max_form_memory_size（单个字段内存上限）和 max_form_parts（part 数量上限）**共用这一条消息**。我把字段堆到 200 字节（限额 64），报它；把字段数堆到 5（限额 2），还是报它。从日志里看不出是哪一档拦的，只能自己把两个限额分开打日志。

**2. MultiPartException: Part exceeded maximum size of 0KB.**

starlette 的限额报错。我设 max_part_size=64（字节），它说 0KB——消息里的数字是 64 // 1024 整除来的。限额配小了，报错反而告诉你 0KB，等于没告诉。

**3. MultiPartException: Too many fields. Maximum number of fields is 2.**

这条倒是清楚，max_fields 触发时给真实数字。

**4. ValueError: Invalid form-data cannot parse beyond State.DATA**

看着像解析器 bug，实际是请求体被截断（缺结束分隔符）。State.DATA 是 werkzeug 状态机的内部状态名，意思是「还在读数据，但流结束了」。查这个报错的方向永远是「body 有没有收全」，不是「解析器有没有问题」。

**5. MultiPartException: Missing boundary in multipart.**

Content-Type 里少了 boundary 参数。常见成因是手工拼头时把参数区整个丢了，或者反向代理把 Content-Type 重写成了裸 multipart/form-data。

## 动手写代码之前，先定这四件事

- **谁生成 boundary，谁验证它。** 自己拼请求体时用随机串（16 字节十六进制足够），写完自检「这个串有没有出现在数据里」；自己收请求体时不要假设 boundary 合法，先 parse_options_header 再看返回值长度。
- **空文件与缺字段分开判。** 判据是 filename 为空、内容长度为 0 两个条件，不是字段存在性。
- **文件名只当展示字段。** 存储名自己生成，路径自己拼。secure_filename 会把中文名删空，它只能当第一道粗筛，不能当唯一防线。
- **限额分三档配，错误消息自己重写。** 字段内存、part 数量、单 part 大小是三件不同的事，框架给的合并报错不足以定位。

## 本文的边界

- 全部实测在 CPython 3.13.14 / Windows 11 10.0.26300 上完成，库版本：werkzeug 3.1.3、starlette 0.50.0、python-multipart 0.0.20、requests 2.31.0
- 解析器是直接喂字节对拍（werkzeug MultiPartParser.parse、starlette MultiPartParser.parse、email.parser.BytesParser），没有起真实 HTTP 服务，所以「框架在网关层做了什么」不在本次范围内
- 没有跑真实浏览器。WHATWG 的转义规则、RFC 2046 的边界定义一律按规范原文引用，未逐字节比对 Chrome / Firefox 的实际输出
- 大文件流式落盘、chunked 传输（无 Content-Length）、HTTP/2 下的行为未测
- Node / Go / PHP 的解析器未测，本文结论只对上面列出的四个解析器成立
- _charset_ 字段（RFC 7578 §4.6）本文未实测，只用规范原文说明其存在

## FAQ

**Q：为什么 Postman 能传，我用代码就 415？**

415 是「媒体类型不支持」，最常见的原因是 Content-Type 写了 multipart/form-data 但没带 boundary 参数，或者手工设了一个跟 body 里实际用的串不一样的 boundary。让运行时自己算这个头（比如 requests 里传 files= 而不是自己拼 body），比手写安全一个数量级。同一类「头写得出来、语义对不上」的问题，在 [HTTP 缓存响应头那篇](https://yaohehe.github.io/2026-11-17-http-cache-control-etag.html)里量过八处，可以对照看。

**Q：中文文件名到底该不该百分号编码？**

按 WHATWG 规范：不该。规范只说「用表单字符集编码成字节序列」，然后**只**转义 LF、CR、双引号三个字节，其余一律不动，所以中文名就是裸 UTF-8 字节。RFC 7578 §4.2 允许百分号编码（MAY），但同时明令禁止 filename*（RFC 5987 那套）。我实测裸 UTF-8 在 werkzeug、starlette、email 解析器里都能正确读回中文，所以推荐裸写；百分号编码读回来是字面量 %E6%8A%A5...，还要自己再解一次。这类「一次编码两次还原、还原口径还不统一」的坑，[URL 往返那篇](https://yaohehe.github.io/2026-11-28-url-urllibparse.html)有七个同类案例。

**Q：为什么 request.files 里有文件，内容却是空的？**

因为用户点开文件选择框又清空了，浏览器仍会发一个 filename="" 的 part。字段存在不等于有内容，必须查 filename 和内容长度。同一份请求里「一个值声明了却没生效」的形态，[Cookie 作用域那篇](https://yaohehe.github.io/2026-11-27-cookie-set-cookie.html)里的 Secure 属性是更典型的一例。

**Q：multipart 和 application/x-www-form-urlencoded 该用哪个？**

只传短文本、且内容里不会有换行或二进制的，用前者更省字节、日志更好看。要传文件、要传长文本、要传任意字符，一律 multipart。判断点不是「有没有文件」，是「值里会不会出现那个分隔符」——urlencoded 用 & 和 = 当分隔符，你的数据里有这两个字符就得转义；multipart 用一串随机 boundary，撞上的概率可以忽略。至于「一条记录到哪里算结束」这件事在另一个格式里的样子，[CSV 边界那篇](https://yaohehe.github.io/2026-11-13-python-csv.html)可以当对照。
