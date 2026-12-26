---
title: "Python json 模块往返不保真：dumps 的七个静默改写（实测）"
lang: zh-Hans
slug: 2026-12-20-python-json-dumps
published: 2026-12-20
html_url: https://yaohehe.github.io/2026-12-20-python-json-dumps.html
kind: technical
tags: [python, json, 序列化]
has_affiliate_links: false
---

前后端用 JSON 交接时，Python 这边 json.dumps 一跑没报错，文件也写出来了，另一端要么解析炸掉、要么数据悄悄变了样。我实际把这类交接在 CPython 3.13.14（Windows 11）、Python 3.12.14 与 Node v22.23.4 三端各跑了一轮对拍，把 json 模块在「写出去」和「读回来」两个方向上的静默改写逐条记录下来：中文被转义、孤立代理对延迟爆炸、NaN 这种 RFC 8259 里不存在的值默认双向放行、True 键被改成字符串、甚至 dumps 自己就能产出重复键。七个改写点、五条真实报错原文，每条都给可复制的修法。

*一次 JSON 交接的六个环节 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 一、默认值第一刀：ensure_ascii 把所有非 ASCII 转义掉

json.dumps({'名': '值'}) 不加任何参数，返回的是 '{"\u540d": "\u503c"}'：

```
import json
print(json.dumps({'名': '值'}))                     # {"\u540d": "\u503c"}
print(json.dumps({'名': '值'}, ensure_ascii=False))  # {"名": "值"}
```

同一份数据，默认写法落盘 20 字节，ensure_ascii=False 只要 14 字节，多出约 43%。emoji 更夸张：'🚀' 会被写成 "\ud83d\ude80" 这种 UTF-16 代理对转义形态。产物仍然是合法 JSON——所以审稿、diff、日志里看起来「没坏」，只是人眼读不了、grep 对不上中文、体积白涨。

这是 dumps 的第一个默认值：ensure_ascii=True。要让文件保持可读，写法是两件事一起做：

```
with open('data.json', 'w', encoding='utf-8') as f:
    json.dump(obj, f, ensure_ascii=False)
```

ensure_ascii=False 只管字符串内容，落盘用什么编码由 open() 决定——这一层的关系第七节单独拆。

## 二、孤立代理对：dumps 放行，写文件那一步才炸

ensure_ascii=False 有一个延迟爆炸的副作用。字符串里含孤立代理项（比如手工拼出来的 '\ud800'）时：

```
json.dumps('\ud800')                          # '"\\ud800"' 默认模式合法往返
s = json.dumps('\ud800', ensure_ascii=False)  # str 里留着原始代理项
s.encode('utf-8')                             # UnicodeEncodeError 炸在这
```

报错原文是 UnicodeEncodeError: 'utf-8' codec can't encode character '\ud800' in position 1: surrogates not allowed。注意炸的位置：不在 dumps，而在 .encode()、f.write() 或 socket.send() 这些真正碰字节的环节。而默认 ensure_ascii=True 模式下这个字符串反而全程合法（转成 "\ud800" 转义），loads 读回来还是那个孤立代理项。代理项从哪来、怎么治理，我在[默认编码那篇](https://yaohehe.github.io/2026-11-25-encoding-python.html)里拆过完整链路，这里只记住分工：json 不负责字节安全，编码层才负责。

## 三、NaN 与 Infinity：RFC 8259 里不存在的值，默认双向放行

JSON 这边最典型的「不合法但 Python 全程绿灯」是三个特殊浮点：

```
json.dumps([float('nan'), float('inf'), float('-inf')])
# '[NaN, Infinity, -Infinity]'
json.loads('[NaN, Infinity, -Infinity]')
# [nan, inf, -inf]  读回来零报错
```

NaN、Infinity、-Infinity 不是 RFC 8259 定义的合法值——JSON 的数值文法里没有这三个 token。但 Python 的 dumps 默认写、loads 默认读，只有显式 allow_nan=False 才会抛 ValueError: Out of range float values are not JSON compliant: nan。我在 Node v22.23.4 侧做了对照：JSON.parse('[NaN]') 直接 SyntaxError: Unexpected token 'N', "[NaN]" is not valid JSON。也就是说一份 Python 写的「合法」JSON，到 JavaScript 那边是语法错误。要在 Python 侧拦截，parse_constant 钩子可以接住这三个值，按需处置或直接抛错。

## 四、键的改写：int、True、None 全变字符串，往返不可逆

dumps 对 dict 键只有一条路：全部转成字符串。

```
json.dumps({1.5: 'b', None: 'c', True: 'd'})
# '{"1.5": "b", "null": "c", "true": "d"}'
```

两件事值得专门记。

第一，dict 自身的折叠在 json 之前就发生了。{1: 'a', True: 'd'} 的 len() 是 1——Python 里 True == 1 且哈希相同，字典里根本存不下两个键。所以「True 键被 json 改写」要分两种情况：单独 json.dumps({True: 'd'}) 得 '{"true": "d"}'；和 1 混在一起时，键已经折叠成 1，落盘变 "1"。

第二，往返不可逆。json.loads(json.dumps({True: 'd'})) 回来是 {'true': 'd'}——键从 bool 变成了 str。tuple 同理：dumps 把元组写成数组，loads 读回来是 list，类型信息永久丢失。

## 五、最贵的一处：dumps 自己就能产出重复键

这是整轮实测里我认为代价最高的一条。dict 里同时有 1 和 '1' 两个键（完全合法，int 与 str 不折叠）：

```
d = {'1': 'first', 1: 'second'}
json.dumps(d)
# '{"1": "first", "1": "second"}'   同一个键写了两遍
```

json.dumps 对这种「键改写后撞名」不报任何错，直接产出一份带重复键的 JSON。而所有主流解析器对重复键的处理都是静默 last-wins：Python loads 回来只剩 {'1': 'second'}；我在 Node 侧对拍 JSON.parse('{"a":1,"a":2}') 同样得 {"a":2}。'first' 那个值在交接的另一端永久不可达，中间没有任何一条报错。1.0 与 '1.0'、True 与 'true' 都能构造出同样的撞名。

loads 方向的重复键同样静默：json.loads('{"a": 1, "a": 2}') 得 {'a': 2}，零告警。要发现重复键只有一条路——object_pairs_hook：

```
def no_dupes(pairs):
    seen = set()
    for k, _ in pairs:
        if k in seen:
            raise ValueError('duplicate key: ' + k)
        seen.add(k)
    return dict(pairs)

json.loads(raw, object_pairs_hook=no_dupes)
```

## 六、数字这条线：float 往返保真，大整数 Python 保真而 JS 丢精度

Python 的 dumps 写浮点用 repr 的最短往返算法，所以 json.dumps(0.1 + 0.2) 输出 0.30000000000000004，读回来与原值相等；2.675 原样落盘。想要十进制精确，parse_float=Decimal 一行接住。大整数是 Python 的强项：9007199254740993 经 dumps 再 loads 严格相等；同一串我在 Node 侧实测 JSON.stringify(9007199254740993) 输出 9007199254740992——超出 JS 安全整数区间就静默丢 1。跨语言交接里，Python 端看着完全正确的整数，到 JS 消费端已经变了。

类型降级还有一条静默通道：default 钩子。json.dumps({'s': {1, 2}}) 抛 TypeError: Object of type set is not JSON serializable，而 default=str 能把一切救活——代价是 set 变成字符串 "{1, 2}"、Decimal 变成 "0.1"，读回来全是 str。default=str 是止血不是修复，用它的同时等于签了「类型信息放弃」的合同。

## 七、json.load 与编码：委托给 open()，唯一的例外是 binary 模式

json.load(fp) 自己不做字节解码，fp.read() 给什么它吃什么——编码由 open() 的默认值决定。我在干净环境（不带 PYTHONUTF8 等环境变量，locale 为 cp936）实测了三份文件：

- UTF-8 写入的 JSON，text 模式默认打开：UnicodeDecodeError: 'gbk' codec can't decode byte 0x8d in position 4: illegal multibyte sequence
- UTF-16 写入的 JSON，text 模式默认打开：UnicodeDecodeError: 'gbk' codec can't decode byte 0xff in position 0: illegal multibyte sequence——BOM 都过不去
- 同一份 UTF-16 文件，binary 模式：json.load(open('u16.json', 'rb')) 直接返回 {'名': '值'}

第三行是 json 模块唯一的例外：binary 模式下 loads 会按 BOM 与空字节分布嗅探 UTF-8/16/32 并自动解码。这与 [TOML 与 configparser 的 12 处静默改写](https://yaohehe.github.io/2026-12-18-python-tomllib-configparser-12.html)形成对照：同样是「读配置」，tomllib 强制 binary 模式、configparser 对坏文件静默跳过、json.load 靠你给对模式——三个模块三种脾气。

## 八、Troubleshooting：五条真实报错与修法

**报错一：TypeError: Object of type set is not JSON serializable**

原因：set、frozenset、datetime、Decimal 等类型没有 JSON 对应物。修法：能转的显式转——sorted(s)、isoformat()、str(d)，不要甩 default=str 让类型静默降级。

**报错二：ValueError: Out of range float values are not JSON compliant: nan**

原因：allow_nan=False 开启后 dumps 拒绝产出非标准值。修法：这是开关不是修复——上游先用 math.isnan 把 NaN 过滤成 None 或直接拒绝，再 dumps。

**报错三：UnicodeDecodeError: 'gbk' codec can't decode byte 0x8d in position 4: illegal multibyte sequence**

原因：text 模式默认编码（locale 编码）读 UTF-8 文件。修法：json.load(open(p, 'rb')) 让 json 自己嗅探，或显式 open(p, encoding='utf-8')。

**报错四：UnicodeEncodeError: 'utf-8' codec can't encode character '\ud800' in position 1: surrogates not allowed**

原因：字符串带孤立代理项，ensure_ascii=False 把它留进了 str，写文件才炸。修法：上游清洗代理项（丢弃或用 errors='surrogatepass' 显式处置），别等落盘时爆。

**报错五：JSONDecodeError: Illegal trailing comma before end of object: line 1 column 8 (char 7)**

原因：{"a": 1,} 尾逗号。有意思的是文案换过：同一输入在 Python 3.12.14 上报的是 Expecting property name enclosed in double quotes: line 1 column 9 (char 8)——报错点指在结尾花括号上，误导排查方向；3.13 起文案直指尾逗号。老环境排查时别被旧文案带偏。

## 九、交接前的核对清单

七个改写点浓缩成一张单子，跨语言交接前逐项过：

- 非 ASCII 数据：ensure_ascii=False 加显式 UTF-8，看一眼落盘字节
- 特殊浮点：allow_nan=False 常开，让 NaN 在源头炸而不是在别的语言炸
- 键类型：int、bool、None 键要么不用，要么接受它们变成字符串的事实
- 撞名键：object_pairs_hook 常挂，重复键在读取端就报错
- 大整数：确认消费端语言的安全整数区间，超界改传字符串
- 容器类型：tuple 与 dict 键的往返差异，别拿 loads 结果做类型断言
- 报错文案：3.12 与 3.13 的 JSONDecodeError 措辞不同，按版本查

[JSON Schema 校验层那篇](https://yaohehe.github.io/2026-11-19-json-schema.html)管的是 schema 文档本身的八道验证，[TypedDict 那篇](https://yaohehe.github.io/2026-12-02-typeddict-dict-json.html)管的是 dict 在运行时有没有类型；本文补的是中间那段——数据真正序列化往返时被谁改了什么。三层合起来才是完整的契约。

## FAQ

**Q：ensure_ascii=False 产出的还是合法 JSON 吗？

合法。这个参数只控制非 ASCII 字符是转义成 \uXXXX 还是原样输出，两种都是 RFC 8259 认可的形态，前提是落盘时用 UTF-8 这类能表示这些字符的编码。

**Q：为什么我的 JSON 文件在 Python 里读没问题，前端 JSON.parse 却报错？

最常见的就是 NaN 与 Infinity：Python 的 loads 默认接受这三个非标准 token，JavaScript 的 JSON.parse 严格按 RFC 拒收。加 allow_nan=False 重写一遍，让问题在源头暴露。

**Q：json.dumps 能配置成发现重复键就报错吗？

写方向不能，读方向可以：object_pairs_hook 能在 loads 阶段对每一对键值做检查，发现重复立即抛错。dumps 没有对应钩子，撞名键只能在写入前自己校验。

**Q：大整数跨语言交接的标准做法是什么？

要么确认消费端类型扛得住（Java long、JS BigInt 都可以），要么 Python 侧转成字符串再传，消费端按需转回。JSON 数值文法本身不限位数，丢精度发生在各语言的数值类型层。

## 结语

json 模块的静默改写没有一条是 bug——它们全是文档里写明的默认值，只是默认值的选择全部偏向「不报错」。我实际测试下来，代价最高的两处是 dumps 自产重复键与 NaN 双向放行：前者静默丢数据，后者把错误推迟到另一个语言运行时里爆发。把第九节的清单挂进代码评审，七个坑一次过完。
