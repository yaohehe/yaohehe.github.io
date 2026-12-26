---
title: "TypedDict 只是 dict：三份类型声明在 JSON 入口实测"
lang: zh-Hans
slug: 2026-12-02-typeddict-dict-json
published: 2026-12-02
html_url: https://yaohehe.github.io/2026-12-02-typeddict-dict-json.html
kind: technical
tags: [Python, 类型注解, JSON]
has_affiliate_links: false
---

接口返回一段 JSON，我在代码里写了 TypedDict，字段名和类型都标好了。然后换了一个上游版本，多送了一个字段，少送了一个字段，还把本该是整数的值改成了字符串。程序没报错，一路跑到下游算总价时才炸，报的是 can only concatenate str (not "int") to str。

这不是配置写错了，是声明本身只在检查器里存在。官方文档对 TypedDict 的定位写得很直白：At runtime "TypedDict instances" are simply dicts.，紧接着一句 This expectation is not checked at runtime but is only enforced by type checkers. 我把三份常见声明放进同一个脚本，让它们面对同一份坏数据，看谁能挡住。

测法说清楚：CPython 3.13.14 / Windows 11 10.0.26300 / mypy 2.4.1（compiled）；我实际把运行时那 9 种组合逐条调用了一遍，静态层 26 个写法逐个过 mypy，错误原文照抄输出，不做改写。

*同一份 JSON 过三道关 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 九种组合里五次静默放行

三份声明字段完全一样，都是 x: int 与 y: int。喂三种坏数据：缺一个键、多一个键、两个值都写成字符串。

| 坏数据 | TypedDict | dataclass | NamedTuple |
|---|---|---|---|
| 缺键 {"x": 1} | 通过 | missing 1 required positional argument: 'y' | 同样的 missing 报错 |
| 多键 {"x": 1, "y": 2, "z": true} | 通过，z 留在 dict 里 | unexpected keyword argument 'z' | 同样的 unexpected 报错 |
| 值类型错 {"x": "1", "y": "2"} | 通过 | 通过 | 通过 |

九格里五格是绿的。三格里有两格只因为「构造函数的参数个数对不上」才报错——那是 Python 函数调用的机制，跟类型没关系。真正跟类型有关的「值是字符串」这一列，三份声明全部放行。

这就是问题所在：你以为声明在守着数据，其实只有 dataclass 和 NamedTuple 顺手守住了参数的个数。

## TypedDict 在运行时就是一本字典

同一份声明，构造出来是什么：

```
from typing import TypedDict

class Point(TypedDict):
    x: int
    y: int

p = Point(x=1, y=2)
print(type(p).__name__)        # dict
print(p.__class__ is Point)    # False
print(isinstance(p, dict))     # True
```

type(p).__name__ 是 dict，不是 Point。p.__class__ is Point 直接是 False。它没有变成一个自定义类的实例，就是 dict。

后果顺着来：

- Point(x=1) 少一个键，成功，得到 {'x': 1}；
- Point(x=1, y=2, z=3) 多一个键，成功，z 原样留着，后面 json.dumps 还会把它送出去；
- Point(x="1", y="2") 值类型全错，成功；
- p.x 拿属性，AttributeError: 'dict' object has no attribute 'x'；
- Point(x=1)["y"] 才炸，KeyError: 'y'。

补一个能说明底细的细节：Point(1, 2) 报的是 TypeError: dict expected at most 1 argument, got 2。报错主体是 dict，不是 Point——因为它走的就是 dict 的构造。

所以 TypedDict 的价值全在写完代码到跑起来之间那段静态检查里，运行期一点护栏都没有。缺的键会一直沉默，直到某个函数第一次去取它。

## isinstance 直接抛错，能用的只有 is_typeddict

想加一道运行时判断？先看这行：

```
isinstance(Point(x=1, y=2), Point)
# TypeError: TypedDict does not support instance and class checks
```

TypedDict 不支持实例与类检查，isinstance 与 issubclass 都不可用（issubclass(Point, dict) 倒是 True，因为它是 dict 的子类）。能用的只有 typing.is_typeddict(Point)，返回 True；对 NamedTuple 与 dataclass 都返回 False。这个函数只回答「这是不是一个 TypedDict 声明」，不回答「这份数据合不合规」。

## 静态层：26 个写法，mypy 拦下 15 个

把运行时那批写法搬进被 mypy 检查的文件，再加一些常见的误用，一共 26 个用例。mypy 2.4.1 报出 15 条错，静默 11 条。

拦下来的典型六条，原文如下：

```
error: Missing key "y" for TypedDict "Point"  [typeddict-item]
error: Extra key "z" for TypedDict "Point"  [typeddict-unknown-key]
error: Incompatible types (expression has type "str", TypedDict item "x" has type "int")  [typeddict-item]
error: Cannot use isinstance() with TypedDict type  [misc]
error: TypedDict "Point" has no key "z"  [typeddict-item]
error: Invalid statement in TypedDict definition; expected "field_name: field_type"  [misc]
```

最后一条值得单独说：在 TypedDict 类里写一个方法，mypy 报 Invalid statement in TypedDict definition，运行时却**完全不报错**——我那个类定义下去，Python 一声不响地建好了。静态拦住、运行时接受，这是反方向的分歧。

静默放行的 11 条里，最要紧的是这一条：

```
raw = '{"x": "1"}'
p: Point = json.loads(raw)   # mypy 零报错
```

json.loads 的返回类型是 Any，Any 赋给任何类型都不报错。也就是说，在真实的数据入口处，静态层同样是沉默的。你只有把 Any 显式收窄、或者引入运行时校验，才轮得到类型检查说话。

另一条静默来自 .get()：全必填的 TypedDict 上 p.get("x") 返回 int，不是 int | None，所以 n: int = p.get("x") 不报错；换成 total=False 或 NotRequired 的键，同一行立刻变成 Incompatible types in assignment (expression has type "int | None", variable has type "int")。这个差别很容易在重构时把可选键改成必填、然后忘了去掉判空。

## total=False 之后，必填键去哪了

total=False 让所有键变成可选，要单独标必填就得用 Required。运行时元数据看起来是对的：

```
class Plain(TypedDict, total=False):
    req: Required[int]
    opt: int

print(Plain.__required_keys__)   # frozenset({'req'})
print(Plain.__optional_keys__)   # frozenset({'opt'})
```

但 Plain() 仍然能构造出空字典，req 缺着也没人管——__required_keys__ 只是一个供你自省的属性，不是拦截器。

3.13 新增的 ReadOnly 同理。__readonly_keys__ 会正确列出被标记的键，官方文档却明写 There is no runtime checking for this property. 我实测 r["id"] = 99，赋值成功，字典当场被改。

## future 注解会让必填键自检失真

这是我认为最容易埋雷的一处。同一个类，加上 from __future__ import annotations：

```
from __future__ import annotations
from typing import TypedDict, Required

class Mixed(TypedDict, total=False):
    req: Required[int]
    opt: int

print(Mixed.__required_keys__)   # frozenset()
```

必填键 req 从集合里消失了，全部键都被算成可选。写成字符串注解 req: "Required[int]" 结果一样，也是 frozenset()。

官方文档的 note 早就写了原因：注解在类定义时不被求值，所以 __required_keys__ 依赖的那套运行期自省不会正常工作，属性值可能是错的。

后果是连锁的。很多人会写一个自检函数，靠 __required_keys__ 减掉实际键来判断缺了什么：

```
missing = td.__required_keys__ - data.keys()
```

在 future 注解的项目里，这个 missing 恒为空集——本来指望它守第一道门，它一个都不报。而 3.13 里 from __future__ import annotations 仍然常见，这条不设任何警告。

如果要拿必填键，绕过办法是用 typing.get_type_hints(Mixed, include_extras=True)。它返回的字典里，req 仍是 typing.Required[int]，opt 则是裸的 int 类对象——Required 包装还在，得自己剥。不加 include_extras=True 的话，Required 与 NotRequired 会被剥掉，你只看到 int，分不出哪个必填。

## NamedTuple 的两个静默

NamedTuple 是真正的元组子类，isinstance 能用，issubclass(NP, tuple) 是 True。代价是它继承了元组的全部语义：

```
print(NP(1, 2) == (1, 2))     # True
print(NP(1, 2) == NP2(1, 2))  # True，两个不同的 NamedTuple 类型
```

第二行是重点。两个字段名完全不同、类型声明也不同的 NamedTuple，只要值一样，就相等——因为比较走的是元组逐元素比较。把它当字典的键更直接：

```
{NP(1, 2): "namedtuple", (1, 2): "tuple"}
# 结果是 {NP(x=1, y=2): 'tuple'}，只有一个键
```

后写入的那条覆盖了前一条，因为两个键的哈希相同。缓存键用 NamedTuple 时，如果另一处用了裸元组，会互相覆盖，而且不报错。

其他行为：NP(1, 2)[0] 拿到 1，索引绕过了字段名（静态层能拦，n: str = p[0] 报 int 不能赋给 str）；NP(1) 报 NP.__new__() missing 1 required positional argument: 'y'，NP(x=1, y=2, z=3) 报 unexpected keyword argument 'z'——个数它管得住；NP(x="1", y="2") 值类型不管，成功。

## dataclass 挡住个数，不挡值

dataclass 的 __init__ 是生成的，参数个数严格：

```
DC(x=1, y=2, z=3)  -> TypeError: DC.__init__() got an unexpected keyword argument 'z'
DC(1)              -> TypeError: DC.__init__() missing 1 required positional argument: 'y'
```

但 DC(x="1", y="2") 一样成功，直到 + 1 才炸。DC(1, 2) == (1, 2) 是 False——它没有元组那套相等语义，这点比 NamedTuple 干净。

要拿字段元数据，dataclasses.fields(DC) 可用；换成 fields(Point) 会报 TypeError: must be called with a dataclass type or instance。NamedTuple 那边，老代码常用的 _field_types 在 3.13 已经没有了（hasattr 为 False），得改用 __annotations__ 或 get_type_hints。

## 一份能用的运行时校验器

既然三种声明在运行时都靠不住，就在入口处自己校验。下面这版我实测可用，处理了参数化泛型、嵌套 TypedDict 和缺键多键：

```
import typing
from typing import get_type_hints

def check(td, data, path=""):
    types = get_type_hints(td)
    problems = []
    for k in sorted(td.__required_keys__ - data.keys()):
        problems.append(f"{path}{k}: missing")
    for k in sorted(data.keys() - types.keys()):
        problems.append(f"{path}{k}: extra")
    for k, t in types.items():
        if k not in data:
            continue
        v = data[k]
        if typing.is_typeddict(t):
            if not isinstance(v, dict):
                problems.append(f"{path}{k}: expected object")
            else:
                problems.extend(check(t, v, path + k + "."))
            continue
        origin = typing.get_origin(t)
        if origin is list:
            if not isinstance(v, list):
                problems.append(f"{path}{k}: expected list")
                continue
            inner = typing.get_args(t)[0]
            for i, x in enumerate(v):
                if not isinstance(x, inner):
                    problems.append(f"{path}{k}[{i}]: expected {inner.__name__}")
            continue
        if not isinstance(v, t):
            problems.append(f"{path}{k}: expected {t.__name__}, got {type(v).__name__}")
    return problems
```

六份数据的结果：

- 完整且类型全对 → 返回空列表，放行；
- 缺 id → ['id: missing']；
- 多一个 note → ['note: extra']；
- total 是字符串 → ['total: expected int, got str']；
- items 里混了字符串 → ['items[1]: expected int']；
- 嵌套对象缺 qty → ['ship.qty: missing']。

有一个它挡不住的：total 传 True 会放行，因为 isinstance(True, int) 是 True。要拦布尔冒充整数，得单独加 type(v) is bool 的分支。这是我这版校验器已知的漏洞，写出来免得你把它当银弹。

顺带说清为什么不能偷懒用 isinstance(v, t) 一行搞定：注解里只要有 list[int] 这种参数化泛型，isinstance 立刻抛 TypeError: isinstance() argument 2 cannot be a parameterized generic。我第一版就是这么写的，所有数据一份都过不了，包括完全正确的那份。

## 排错：四个真实报错

### TypedDict does not support instance and class checks

在运行时想用 isinstance(data, Point) 检查数据形状。原因：TypedDict 不是真实类，不支持这类检查。改法：用 typing.is_typeddict 判断声明类型，数据本身按 dict 处理，字段校验自己写或交给 Pydantic 这类库。

### isinstance() argument 2 cannot be a parameterized generic

自己写的校验器里对 list[int]、dict[str, int] 直接 isinstance。原因：参数化泛型不是可用的第二个参数。改法：先用 typing.get_origin(t) 判断外层类型，再用 typing.get_args(t) 取内层类型逐元素判断。

### must be called with a dataclass type or instance

把 TypedDict 或 NamedTuple 传给了 dataclasses.fields()。原因：这个函数只认 dataclass。改法：TypedDict 用 get_type_hints() 加 __required_keys__，NamedTuple 用 _fields 加 __annotations__，dataclass 才用 fields()。

### TypedDict() got an unexpected keyword argument 'closed'

照网上关于「封闭 TypedDict」的写法传了 closed=True。原因：本机 3.13.14 不接受这个关键字。改法：删掉该参数，多出来的键在运行时无法禁止，只能在入口校验里把额外键判出来。

## 三层各管一段时间

- 想在生产环境拦住坏数据：只有运行时校验，自己写或用成熟库，别指望声明。
- 想在提交前拦住写错的地方：mypy 有用，但 26 个写法它只拦了 15 个，json.loads 那条 Any 路径它天然看不见。
- 想在代码里表达结构：TypedDict 适合本来就是 dict 的数据（HTTP 头、JSON），dataclass 适合要方法、要默认值、要严格构造的对象，NamedTuple 适合要可哈希、要解包、字段少且稳定的返回值——但要记得它和裸元组相等。

我先写的是 TypedDict，因为接口返回的就是 dict。后来把最外层换成了 dataclass，只因为它会在我少传一个字段时立刻报错；里面那些键名不固定的部分留在 TypedDict，再配一层校验器。三样都用上了，各自干各自那段。

## FAQ

**Q：TypedDict 能不能当 isinstance 的第二个参数用？**

不能。isinstance 会直接抛 TypeError: TypedDict does not support instance and class checks。它连实例都不是，type(Point(x=1, y=2)) 是 dict。

**Q：为什么 __required_keys__ 是空集？**

检查项目里有没有 from __future__ import annotations，或者注解是不是写成了字符串。这两种写法下注解不求值，__required_keys__ 与 __optional_keys__ 会失真，官方文档明确写了这一点。改用 get_type_hints(..., include_extras=True) 再自己剥 Required。

**Q：NamedTuple 和 dataclass 怎么选？**

要可哈希、要能当元组解包、字段少且不常改，用 NamedTuple；但它与裸元组、与其他 NamedTuple 只要值相等就相等，做缓存键要小心。要默认值、要方法、要明确的构造报错，用 dataclass。

## 相关阅读

- [Python 3.13 的 dataclass：装饰器在类创建时生成了什么](https://yaohehe.github.io/2026-11-26-dataclass-slots.html) —— 那篇测的是生成层，本篇测的是声明在运行时留下什么。
- [mypy 2.4.1 首跑：Success 之后六层静默放行](https://yaohehe.github.io/2026-12-01-mypy-241-success.html) —— 检查范围为什么会缩，与本篇的「检查器看不见 Any」是同一族问题。
- [runtime_checkable 的 Protocol：isinstance 过了，调用还是炸](https://yaohehe.github.io/2026-11-29-python-protocol-isinstance.html) —— 另一条「运行时只查存在、不查签名」的路。
- [urllib.parse 的七处静默改写](https://yaohehe.github.io/2026-11-28-url-urllibparse.html) —— 同样是「看着一样，跑起来不一样」的库边界。
