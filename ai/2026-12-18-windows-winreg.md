---
title: "Windows 注册表实测：winreg 的八处静默改写"
lang: zh-Hans
slug: 2026-12-18-windows-winreg
published: 2026-12-18
html_url: https://yaohehe.github.io/2026-12-18-windows-winreg.html
kind: technical
tags: [Windows, Python, 注册表]
has_affiliate_links: false
---

Windows 上很多设置最后都落到注册表，但 Python 的 winreg 并不像它看上去那样「把值存进去、再原样取出来」。上一轮我在 [Windows 路径与文件名语义层](https://yaohehe.github.io/2026-11-14-windows-path-8.html) 里量的是字符串到路径的改写；这一篇换到注册表的值：类型号、空值、NUL、名字大小写、32/64 视图。我实际用 CPython 3.13.14 在 Windows 11 10.0.26300 上跑了七组脚本，全部在 HKCU\Software\TechPassiveLab1218 系列临时键里完成，跑完递归删除并在 HKCU\Software 下枚举确认零残留；没有管理员权限，也没有改任何系统键。

**TL;DR**：同一个 SetValueEx 调用，读回来可能是另一个东西——REG_BINARY 写空字节串读回 None，REG_SZ 写含 NUL 的字符串被静默截到 NUL 前，REG_MULTI_SZ 必须传 list、传字符串直接 ValueError，写 None 不报错而是按类型落成空串或 0；键名 256 字符在本机建得出来、257 字符才报 WinError 87，值名上限 16383 字符；HKCU\Software 在两个视图共享，但 HKLM\SOFTWARE 同一路径的子键数是 265 对 188。

*从写到读：注册表值经过的六个检查点 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 实验环境与取证边界

- 系统：Windows 11 10.0.26300；解释器：CPython 3.13.14，64 位（MSC v.1944，sys.maxsize 为 9223372036854775807）。
- winreg 是内建模块（官方文档标注源码在 PC/winreg.c），无需安装；本机账号为普通用户，HKCU 可写，HKLM 只读。
- 官方口径（2026-12-18 抓取）：docs.python.org/3.13/library/winreg.html（页面标注 3.13.18 文档），以及 Microsoft Learn 五页——Registry value types、Registry element size limits、Registry Redirector、Registry Keys Affected by WOW64、Accessing an Alternate Registry View。正文引号里的英文都是逐字原文。
- 未测试：远程注册表（ConnectRegistry）、32 位 Python 进程、超过 1 MB 的值数据、注册表虚拟化；文中每条结论都只来自本机这轮实测。
- 本文不含任何推广与联盟链接；报错原文均为本机逐字抄录，中文系统消息随系统语言变化，判断时看 WinError 编号。

## 七种类型写进去，读回来各是什么

先把最容易踩的桌面摊开。同一个键下逐个写入、再逐个用 QueryValueEx 读回，返回的是二元组 (data, type)：

| 写入类型 | 写入的 Python 值 | 读回 (data, type) | 说明 |
|---|---|---|---|
| REG_SZ | 'hello' | ('hello', 1) | 正常往返 |
| REG_SZ | '你好 café 😀' | ('你好 café 😀', 1) | 非 BMP 字符也正常 |
| REG_SZ | 'a\x00b' | ('a', 1) | NUL 之后被静默截掉 |
| REG_EXPAND_SZ | '%SystemRoot%\\Temp' | ('%SystemRoot%\\Temp', 2) | 不自动展开 |
| REG_MULTI_SZ | ['a', 'b'] | (['a', 'b'], 7) | 必须传 list |
| REG_MULTI_SZ | ['a\x00b'] | (['a', 'b'], 7) | 列表元素里的 NUL 被拆开 |
| REG_DWORD | 0xFFFFFFFF | (4294967295, 4) | 无符号返回 |
| REG_QWORD | 9223372036854775813 | (9223372036854775813, 11) | 64 位数原样 |
| REG_BINARY | b'\x00\x01\xff' | (b'\x00\x01\xff', 3) | 正常往返 |
| REG_BINARY | b'' | (None, 3) | 空字节串读回 None |
| REG_NONE | b'abc' | (b'abc', 0) | 按字节返回 |
| 未知类型 0xABCD | b'xy' | (b'xy', 43981) | 自定义类型号照存照还 |

注意最后三行：空字节串 b'' 读回来是 None，不是 b''；EnumValue 枚举时同一项显示为 ('binE', None, 3)。REG_NONE 写空字节串同样读回 (None, 0)。如果你用 data is None 判断「没写过」，会把「写了一个空值」误判成「这个值不存在」——要区分存在性，得看 QueryValueEx 有没有抛 FileNotFoundError，而不是看数据是不是 None。

Python 官方文档对 SetValueEx 的参数说明是「value is a string that specifies the new value」，但实测接受的值至少四种：str、int、bytes、list；类型对不上时由 type 参数决定怎么转换，而不是由 value 的 Python 类型决定。

## None 不是一个错误：七种类型的零值

把 None 传给 SetValueEx，七种类型全部返回成功，没有异常也没有警告，落盘结果是各自类型的零值：

| 类型 | 写 None 后读回 | 类型号 |
|---|---|---|
| REG_SZ | ('', 1) | 1 |
| REG_EXPAND_SZ | ('', 2) | 2 |
| REG_DWORD | (0, 4) | 4 |
| REG_QWORD | (0, 11) | 11 |
| REG_BINARY | (None, 3) | 3 |
| REG_MULTI_SZ | ([], 7) | 7 |
| REG_NONE | (None, 0) | 0 |

这条对「配置项没填」的处理很危险：调用方传了 None，你以为会报错，实际写进去一个空串或 0，而且类型号保持不变。写 REG_EXPAND_SZ 的空值读回来是 ('', 2) 而不是降级成 REG_SZ；写 MULTI_SZ 的空值读回来是 ([], 7)。如果业务上「空」与「未设置」是两种状态，必须在自己的包装层里显式拒绝 None。

## 类型号决定编码：写错分三类报错

类型不匹配时，winreg 不会替你猜，但报错形态分三类，排查时先看异常类：

- **REG_SZ 传 int、REG_DWORD 传 str，以及 REG_MULTI_SZ 传 str 或列表里混入 int**：一律抛 ValueError: Could not convert the data to the specified type.。这句话没有告诉你是哪个参数错了，只能靠栈定位。
- **REG_DWORD 传 -1 或 4294967296**：抛 OverflowError: can't convert negative value to unsigned int 与 OverflowError: Python int too large to convert to C unsigned long；REG_QWORD 超过 18446744073709551615 抛 OverflowError: int too big to convert。顺带一测：REG_DWORD 传 True 不报错，读回 (1, 4)，因为 bool 是 int 的子类。
- **REG_BINARY、REG_NONE 以及 REG_DWORD_BIG_ENDIAN 传 str 或 int**：抛 TypeError: Objects of type 'str' can not be used as binary registry values 或同句式换 'int'。

REG_DWORD_BIG_ENDIAN 是个特别容易误判的类型号 5：它虽然名字里带 DWORD，却不接受 int，只接受 bytes；我传 b'\x00\x00\x00\x01' 读回还是 b'\x00\x00\x00\x01'（类型 5），自己转成 int；传整数 1 直接 TypeError。真正由 Python 转整数的只有类型号 4 和 11。

## 字符串的四处改写：NUL、代理对、尾空格与空串

字符串层有四个不报错却改变内容的点：

- **NUL 截断**：REG_SZ 写入 'a\x00b'，读回 ('a', 1)。没异常、没警告，后半个字符串凭空消失。读代码时看到用户数据里可能带 NUL（比如从 C 接口、二进制协议解出来的串），要先替换或拒绝。
- **代理对合并**：写入 'x\ud800\udc00y'（4 个 Python 码位），读回 'x𐀀y'（3 个码位，U+10000）。反过来，单个孤立代理项 'a\ud800b' 能原样往返，读回仍是 ('a\ud800b', 1)。也就是说字符串过一遍注册表后，长度不保证相等。
- **尾空格保留**：'a  ' 读回仍是 ('a  ', 1)，不会被 trim；拿它做路径或命令行参数时不要默认它干净。
- **空串保持类型**：REG_SZ 写 '' 读回 ('', 1)，而不是 REG_NONE；REG_EXPAND_SZ 写 '' 读回 ('', 2)。

REG_EXPAND_SZ 的读取侧还得多一步：QueryValueEx 返回的是未展开原文 '%SystemRoot%\\Temp'，要展开得调用 winreg.ExpandEnvironmentStrings('%SystemRoot%\\Temp')，实测得到 'C:\\WINDOWS\\Temp'；变量不存在时它原样保留，ExpandEnvironmentStrings('%NOPE_XYZ%\\a') 返回 '%NOPE_XYZ%\\a'，不会报错。

## 名字与路径：大小写、反斜杠与两个长度上限

注册表的名字层同样是「写进去一个名字，读回来另一个写法」：

- 读取大小写无关：先写名称 'MixedCase'，用 QueryValueEx(k, 'mixedcase') 能读到；再以小写名覆盖写 2，QueryValueEx(k, 'MIXEDCASE') 读到 (2, 4)，而 EnumValue 里的名称仍显示首次的 'MixedCase'。拼写以第一次创建为准。
- 值名里可以带反斜杠：名为 'a\\b' 的值写入与读取都正常；反斜杠只有在「键路径」里才是分隔符。
- 键路径逐级创建：父键下没有 p1 时，直接 CreateKeyEx(k, 'p1\\p2\\p3', ...) 会一次把三层建出来，不需要先建 p1。CreateKeyEx 遇到已存在的键是打开它，不是清空。
- 键名长度：本机实测 255 与 256 个字符都建得出来，257 个字符起抛 OSError: [WinError 87] 参数错误。。Microsoft Learn 的 Registry element size limits 写「Key name: 255 characters」，实测边界比文档宽 1 个字符。
- 值名长度：16383 个字符写入成功并能在 EnumValue 里枚举到长度 16383；16384 个字符抛 OSError: [WinError 87] 参数错误。，与文档的 16,383 一致。

删除侧也有坑：DeleteKey 删非空键（含子键）时抛 PermissionError: [WinError 5] 拒绝访问。，文档原话是「This method can not delete keys with subkeys.」；删空键成功，删不存在的键抛 FileNotFoundError: [WinError 2] 系统找不到指定的文件。。DeleteKeyEx 的签名默认 access = KEY_WOW64_64KEY，同样不能删带子键的键，递归删除要自己写。

## 句柄权限挡得住写值，挡不住建子键

Python 文档把访问掩码写得很清楚：SetValueEx 要求 KEY_SET_VALUE，QueryValueEx 要求 KEY_QUERY_VALUE（KEY_READ 组合了后者）。实测：

- 用 KEY_READ 打开的键句柄，调 SetValueEx 抛 PermissionError: [WinError 5] 拒绝访问。。
- 用 KEY_QUERY_VALUE 打开的句柄，写值同样 PermissionError。
- 用 KEY_SET_VALUE 打开的句柄，写值成功；但用同一个句柄读回报 PermissionError，要另开一个 KEY_READ 句柄才读到新值 'changed'。
- 普通用户对 HKLM\SOFTWARE 下建临时键抛 PermissionError: [WinError 5] 拒绝访问。；HKCU 下可写。

真正反直觉的是子键：用只有 KEY_QUERY_VALUE 权限的句柄调用 CreateKeyEx(h, 'c1', 0, KEY_ALL_ACCESS)，本机成功建出子键 c1 并能在新句柄里枚举到；用 KEY_READ 句柄调 DeleteKey 删子键也成功。也就是说，句柄上少掉的 KEY_CREATE_SUB_KEY 并没有拦住创建子键——掩码挡住了「写值」，没挡住「建/删子键」。不要把「只给了 KEY_READ 句柄」当成把这段代码关进了沙箱；要限制它，得从账号权限或键的 DACL 入手。

## 32 位与 64 位视图：哪些键共享，哪些键各看各的

64 位 Python 默认操作 64 位视图；访问掩码加 KEY_WOW64_32KEY 操作 32 位视图，KEY_WOW64_64KEY 显式指定 64 位视图（32 位 Windows 上这两个常量被忽略，官方文档原文）。Microsoft Learn 的说明是：重定向键在 32/64 位视图里是两个物理位置，共享键则是同一份物理副本映射进两个逻辑视图。

我实际数了四个位置的子键数：

| 键路径 | 默认 64 位视图 | 带 KEY_WOW64_32KEY | 判定 |
|---|---|---|---|
| HKCU\Software | 83 | 83 | 共享 |
| HKCU\Software\Classes | 4799 | 4799 | 共享 |
| HKLM\SOFTWARE\Microsoft | 265 | 188 | 重定向，少 77 个（29.1%） |
| HKLM\SOFTWARE\Classes | 4799 | 4799 | 共享 |

带 32 位标志读 HKLM\SOFTWARE\Microsoft 得到 188 个子键，直接打开 HKLM\SOFTWARE\WOW6432Node\Microsoft 也是 188 个，说明 32 位视图对应的物理位置就是 WOW6432Node。再往下切一层：官方表里 HKCU\SOFTWARE\Classes 是 Shared，但它的子键 CLSID 是 Redirected。我建了一个临时键 HKCU\Software\Classes\CLSID\TechPassiveLab1218Clsid，在 64 位视图写入后，64 位视图读到 ('v', 1)，32 位视图打开同一路径直接 FileNotFoundError: [WinError 2] 系统找不到指定的文件。；而在 HKCU\Software\Classes 下直接建的临时键，两个视图都读到 ('v', 1)。所以「父键共享」不代表子键共享，判断某个具体位置必须按官方那张逐行表核对。

这和 Cookie 的作用域划分是同一种思路：同一个名字在不同作用域里各存一份，读的时候按请求的域和路径选副本，关于 Cookie 的六道作用域关我在 [Cookie 作用域实测](https://yaohehe.github.io/2026-11-27-cookie-set-cookie.html) 里逐层量过。

## QueryValue 是遗留接口：只认 REG_SZ 的默认值

QueryValue(key, sub_key) 的第二个参数是子键路径，不是值名；它默认读那个子键的「未命名值」（也就是默认值）。实测三类默认值：

- 默认值是 REG_SZ 时，QueryValue(k, 'sub_sz') 返回 'sub-default'；自己的默认值用 QueryValue(k, None) 或 QueryValue(k, '') 都读到 'plain'。
- 默认值是 REG_EXPAND_SZ 时，QueryValue 抛 OSError: [WinError 13] 数据无效。——尽管它也是字符串类型。
- 默认值是 REG_DWORD 时同样抛 OSError: [WinError 13] 数据无效。；子键不存在时抛 FileNotFoundError。

Python 文档对它的评语是「the underlying API call doesn't return the type, so always use QueryValueEx() if possible」。实测比我预想的更糟：连 REG_EXPAND_SZ 这种字符串变体都读不了。另外，读默认值请用空串：QueryValueEx(k, None) 不会读默认值，而是 FileNotFoundError: [WinError 2] 系统找不到指定的文件。；EnumValue 枚举默认值时名称列就是空串 ''。

## 治本：读写包装与四条纪律

把上面所有「静默」挡在业务代码之外的写法只有一层薄包装：类型和值都显式，读回来先核对类型号。下面这段我在本机跑通过：

```
import winreg

def reg_write(hkey, path, name, value, typ):
    with winreg.CreateKeyEx(hkey, path, 0, winreg.KEY_WRITE) as k:
        winreg.SetValueEx(k, name, 0, typ, value)

def reg_read(hkey, path, name, expect_type):
    with winreg.OpenKey(hkey, path, 0, winreg.KEY_READ) as k:
        data, typ = winreg.QueryValueEx(k, name)
    if typ != expect_type:
        raise TypeError("type %d != %d" % (typ, expect_type))
    return data
```

四条纪律：

- 写入时把 type 当接口的一部分显式传，不要从 Python 值反推；读回时核对类型号，不要把 (data, type) 里的 type 丢掉。
- None 与空值在业务层先归一：None 直接拒绝或转成明确的默认值，不要让 winreg 替你写零值。
- 字符串先查 NUL：含 \x00 的输入在写入前截断或报错，不要指望读回来再发现。
- 跨 32/64 位共享数据时，要么两个视图都写，要么把位置选在官方列表的 Shared 键下，并在读取端显式带 KEY_WOW64_32KEY / KEY_WOW64_64KEY。

本机还有一处代理配置来自注册表——urllib 的 getproxies 会读 HKCU 下的 ProxyEnable 与 ProxyServer，这条链路我在 [主机名解析层](https://yaohehe.github.io/2026-12-05-getaddrinfo-inet_aton.html) 与 [requests 与 httpx 的六个默认值](https://yaohehe.github.io/2026-12-14-requests-httpx.html) 里都量过：注册表不是「只有你写的键才生效」，系统组件也在读同一片树。

## Troubleshooting：六条真实报错与修复

**第 1 条 · ValueError: Could not convert the data to the specified type.**

现象：SetValueEx 写 REG_MULTI_SZ 时传了字符串 'a\x00b\x00'；或 REG_SZ 传了整数 123；或 REG_DWORD 传了字符串 '1'。原因：类型号与 Python 值的形态不匹配，winreg 不做跨形态猜测。修复：REG_MULTI_SZ 传 list（如 ['a', 'b']），数值类型传 int，字符串类型传 str。

**第 2 条 · OverflowError: Python int too large to convert to C unsigned long**

现象：REG_DWORD 写入 4294967296（2 的 32 次方）。给 -1 时则是 OverflowError: can't convert negative value to unsigned int；REG_QWORD 写 2 的 64 次方报 OverflowError: int too big to convert。原因：类型号固定了位宽，Python 整数不截断只溢出报错。修复：先做范围检查，要存大数换 REG_QWORD 或 REG_BINARY。

**第 3 条 · PermissionError: [WinError 5] 拒绝访问。**

现象：DeleteKey 删一个含子键的键；或对 KEY_READ 打开的句柄调 SetValueEx；或普通用户在 HKLM\SOFTWARE 下 CreateKeyEx。原因：分别是键非空、句柄缺 KEY_SET_VALUE、账号缺 HKLM 写权限（本机账号不是管理员）。修复：递归删除子键，按需申请正确掩码（读 KEY_READ、写 KEY_WRITE），机器级配置交给安装程序或以管理员运行。

**第 4 条 · OSError: [WinError 87] 参数错误。**

现象：CreateKeyEx 的键名用 257 个字符；或 SetValueEx 的值名用 16384 个字符。原因：超过本机实测上限（键名 256、值名 16383）。修复：缩短名字或改成哈希；把「键名 255」当文档参考值时，记住实测 256 仍可建。

**第 5 条 · OSError: [WinError 13] 数据无效。**

现象：用 QueryValue 读一个默认值为 REG_EXPAND_SZ 或 REG_DWORD 的键。原因：遗留接口底层不带类型信息，只接受 REG_SZ。修复：改用 QueryValueEx 并检查类型，环境变量字符串自己调 ExpandEnvironmentStrings 展开。

**第 6 条 · TypeError: Objects of type 'int' can not be used as binary registry values**

现象：REG_DWORD_BIG_ENDIAN 写入整数 1；或 REG_BINARY、REG_NONE 写入字符串。原因：类型号 5 与 3、0 走字节路径，winreg 要求 bytes。修复：按大端自己打包（如 (1).to_bytes(4, 'big')）或以 bytes 传入，读回后再解包。

## FAQ

**Q：SetValueEx 写 None 为什么没有报错？**

因为 winreg 会把 None 当空数据处理，并按类型号落成该类型的零值：REG_SZ 和 REG_EXPAND_SZ 变成空串，REG_DWORD 和 REG_QWORD 变成 0，REG_BINARY 和 REG_NONE 落成 None，REG_MULTI_SZ 落成空列表。类型号本身保持不变。如果业务需要区分「未设置」和「空」，在包装层显式拒绝 None。

**Q：字符串写进去读回来少了后半段，是编码问题吗？**

先查输入里有没有 NUL。我实测 REG_SZ 写 'a\x00b' 读回 ('a', 1)，后半个字符串在写入时就被截掉了，不是读侧解码出错；尾空格则会保留。非 BMP 字符（如 emoji）和孤立代理项能往返，但两个代理码位写进去读回会合并成一个非 BMP 字符，长度从 4 变 3。

**Q：从 32 位程序读 HKCU\Software 会读不到 64 位程序写的值吗？**

不会，HKCU\Software 在官方表里是 Shared，本机实测两个视图的子键数都是 83，共享同一份物理副本。但它的子键 HKCU\Software\Classes\CLSID 是 Redirected：我在 64 位视图建的临时键，32 位视图打开直接 FileNotFoundError。HKLM\SOFTWARE 整体重定向，Microsoft 子键两个视图分别是 265 与 188 个。判断某一层是否共享，要查官方列表，不能从父键推断。

**Q：为什么 QueryValueEx(k, None) 报找不到，而 QueryValueEx(k, '') 能读到默认值？**

默认值在注册表里的名字是空字符串 ''，不是 None。实测 QueryValueEx(k, '') 返回 ('默认值', 1)，QueryValueEx(k, None) 抛 FileNotFoundError [WinError 2]。EnumValue 枚举默认值时第一列也是空串，不是 None 或 '(Default)'。

**Q：DeleteKey 删不掉带子键的键，标准做法是什么？**

先递归删子键再删父键：打开键、循环 EnumKey 取第 0 个子键、递归调用自身、CloseKey 后 DeleteKey（或 DeleteKeyEx）。我本轮的清理函数就是这样写的，跑完在 HKCU\Software 下枚举确认没有残留；参考写法见 14 节前的包装代码与前述删除报错。注意 DeleteKeyEx 默认 access 为 KEY_WOW64_64KEY，32 位视图里的副本要带 KEY_WOW64_32KEY 再删一次。

一句话收尾：注册表 API 返回成功只说明「值或键对象被接收了」，不说明「你写的那个东西原样躺在那里」。类型号、空值、NUL、名字大小写、32/64 视图这五道界面，每一道都改写过我的测试数据；把类型号当接口契约、把读回的类型与值都核对一遍，是成本最低的兜底。
