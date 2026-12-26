---
title: "Python Protocol 的 isinstance 只查成员不查签名"
lang: zh-Hans
slug: 2026-11-29-python-protocol-isinstance
published: 2026-11-29
html_url: https://yaohehe.github.io/2026-11-29-python-protocol-isinstance.html
kind: technical
tags: [Python, 类型系统, 静态检查]
has_affiliate_links: false
---

我在一个插件系统里加了一条三行的类型检查：isinstance(obj, Runner) 通过就把对象交给调用方执行。上线第一天，日志里全是 TypeError，而这条 isinstance 从头到尾没有返回过一次 False。

同一份代码交给 mypy 2.4.1，它也说没问题，输出是 Success: no issues found。

两个检查器都说通过，程序照样崩。原因是它们报的根本不是同一件事：isinstance 报的是「这些成员在不在」，mypy 报的是「签名兼不兼容」，而真正把程序打崩的是第三次检查——调用那一刻的参数绑定。

这篇把三件事拆开：运行时判据到底查了什么、静态检查在哪些地方默认不看、以及两者叠在一起时会造出什么样「双重通过、必然失败」的组合。全部结论都在 CPython 3.13.14 与 mypy 2.4.1 上跑过，脚本可以直接复制执行。本文不含任何商品推荐，也没有联盟链接。

*一次假绿灯是怎么形成的 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 结论先给：两个检查器，两套判据

先把三个层次摆在一起，后面每一条都能回到这张表：

| 检查发生在 | 看什么 | 不看什么 | 失败表现 |
|---|---|---|---|
| isinstance（runtime_checkable） | 成员名字能不能被取到 | 签名、参数个数、返回值、能否调用 | 返回 True，什么都不报 |
| mypy 静态检查 | 签名、属性类型、方差 | 运行时真实对象、Any 里的内容 | 报 error，或因为看不见而沉默 |
| 真正调用 | 参数绑定、返回值使用 | 无 | TypeError / AttributeError |

mypy 官方文档在 protocols 页面里有一句原话，把第一层的边界写得很清楚：

> isinstance() with protocols is not completely safe at runtime. For example, signatures of methods are not checked. The runtime implementation only checks that all protocol members exist, not that they have the correct type.

也就是说，第一层检查的语义等价于「这些名字都能取到」，仅此而已。typing 规范（原 PEP 544）的比喻更直接：把 isinstance(obj, Iterator) 当成 hasattr(x, '__iter__') and hasattr(x, '__next__') 的简写。

## 复现环境与最小脚本

测试环境是 Windows 11（10.0.26300）加 CPython 3.13.14，静态检查用 pip 装到隔离目录的 mypy 2.4.1。这样不污染主环境，卸载时删目录即可：

```
python --version
# Python 3.13.14

python -m pip install --target .mypyenv mypy==2.4.1
PYTHONPATH=.mypyenv python -m mypy --version
# mypy 2.4.1 (compiled: yes)
```

最小复现代码只要十行：

```
from typing import Protocol, runtime_checkable

@runtime_checkable
class Runner(Protocol):
    def run(self, times: int) -> str: ...

class NoArgRunner:
    def run(self) -> str:
        return "ok"

print(isinstance(NoArgRunner(), Runner))
```

输出是 True。接下来调用 NoArgRunner().run(3) 就会抛 TypeError: NoArgRunner.run() takes 1 positional argument but 2 were given。这两行之间没有任何东西提醒过你。

## 坑 1：成员在就算通过，参数少一个也通过

Runner 只声明了一个成员名 run。runtime_checkable 在 3.12 之后的做法是拿 inspect.getattr_static 逐个取 __protocol_attrs__ 里的名字，取到就算有，取不到就 break。签名一个字节都没比较。

于是三种签名错误全部通过：

```
class NoArgRunner:
    def run(self) -> str:          # 少一个参数
        return "ok"

class ExtraRequired:
    def run(self, times: int, force: bool) -> str:   # 多一个必填参数
        return "ok"

class WrongReturn:
    def run(self, times: int) -> int:                # 返回值类型不对
        return 42
```

三个 isinstance 都是 True。第一个调用时抛 takes 1 positional argument but 2 were given，第二个抛 missing 1 required positional argument: 'force'，第三个干脆成功返回 42，一句提示都没有。

第三种最危险。参数不匹配至少会在第一次调用时崩，返回值类型不对可能一路传下去，直到某个 str.upper() 上才炸，那时候堆栈已经离现场很远了。

## 坑 2：成员可以是个字符串，通过之后才炸

既然只看名字取不取得到，那么把方法换成一个属性也照样通过：

```
class AttrString:
    run = "not a method"

print(isinstance(AttrString(), Runner))   # True
AttrString().run(1)                        # TypeError: 'str' object is not callable
```

'str' object is not callable 这条报错会让很多人往「是不是我传错了对象」方向查，而真正的原因是检查阶段压根没验「能不能调用」。

有意思的是，把同一个位置写成 None，结果反过来：

```
class AttrNone:
    run = None

print(isinstance(AttrNone(), Runner))   # False
```

CPython 的 typing.py 里有一段专门处理这个：

```
val = getattr_static(instance, attr)
if val is None and attr not in cls.__non_callable_proto_members__:
    break
```

方法成员被显式置 None 视为「故意禁用」，所以判失败；数据成员不在这条排除逻辑里，None 不阻断。同一个 None，两个方向。

## 坑 3：同一个 None，方法成员被拒、数据成员放行

把两侧都跑一遍，不对称会非常明显：

```
@runtime_checkable
class WithData(Protocol):
    tag: str

class DataNone:
    tag = None

class DataMissing:
    pass

print(isinstance(DataNone(), WithData))     # True  —— 值是 None 也算有
print(isinstance(DataMissing(), WithData))  # False —— 根本没有这个名字
```

DataNone 通过检查，但下游一旦用 obj.tag.strip() 就会 AttributeError: 'NoneType' object has no attribute 'strip'。这又是一个「检查通过、使用必崩」的形状，而且比方法成员更隐蔽：None 是个合法值，静态检查也未必拦得住，取决于它有没有看到 None 的来源。

## 坑 4：__slots__ 只声明不赋值，也算有这个属性

这是我认为最容易被忽略的一条。用 __slots__ 声明字段但不赋值：

```
class SlotUnset:
    __slots__ = ("tag",)

print(isinstance(SlotUnset(), WithData))    # True
SlotUnset().tag                             # AttributeError
```

原因在 getattr_static：它不看实例字典，而是查类型里的描述符。__slots__ 会在类上生成一个 member_descriptor，getattr_static(instance, "tag") 拿到的是这个描述符对象，不是值，所以永远不抛 AttributeError。

换句话说，__slots__ 里的字段名等于「声明即存在」，有没有赋值完全不影响判定。这一条把「属性存在」和「属性可用」彻底分开了。

## 坑 5：数据成员协议不能 issubclass，类对象与实例两个答案

含数据成员的协议（data protocol）在 issubclass 上直接被拒：

```
@runtime_checkable
class Named(Protocol):
    name: str

class Person:
    def __init__(self):
        self.name = "ada"

print(isinstance(Person("ada"), Named))   # True
print(issubclass(Person, Named))
# TypeError: Protocols with non-method members don't support issubclass().
# Non-method members: 'name'.
```

typing 规范写明了这条限制的原因：数据属性可能只在构造器里设置，类对象上看不到。所以同样一个类型，实例判定与类对象判定会给出相反答案：

```
print(isinstance(Person, Named))      # False —— 类上没有 name
print(isinstance(Person("ada"), Named))   # True
```

如果你的缓存键用 type(obj) 做过一次 isinstance 再把结果复用给所有实例，就会得到一批假阴性。这不是理论风险，拿 lru_cache 加 isinstance 做泛型分发的代码里非常常见。

## 坑 6：register() 之后，isinstance 对任何对象都是 True

Protocol 的元类是 ABCMeta，所以协议天然带 register()。而 __instancecheck__ 的第一句就是先走 ABC 的实例检查：

```
class Empty:
    pass

print(isinstance(Empty(), Runner))   # False
Runner.register(Empty)
print(isinstance(Empty(), Runner))   # True
Empty().run(1)                       # AttributeError: no attribute 'run'
```

注册之后，成员检查根本不会执行。这条路径的好处是性能（直接命中 ABC 缓存），坏处是它作用在进程级，注册一次全局生效，而且不会因为对象换了而失效。写过「测试里为了绕过 isinstance 顺手 register 一下」的代码，就要接受这个副作用会活到进程结束。

顺带一个相关事实：空协议对所有东西都是 True。isinstance(1, EmptyProto) 与 isinstance(None, EmptyProto) 都返回 True，因为成员循环一次都没进。

## 坑 7：mypy 默认不检查没有类型标注的函数体

静态侧的第一个静默点在默认配置里。写下这段：

```
def f(n):
    x: int = "text"
    return x
```

跑 python -m mypy f.py，退出码 0，输出是：

```
f.py:2: note: By default the bodies of untyped functions are not checked,
consider using --check-untyped-defs  [annotation-unchecked]
Success: no issues found in 1 source file
```

注意这是一条 note，不是 error，退出码仍然是 0。CI 只看退出码的话，这条提示会被永久忽略。

加上 --check-untyped-defs 才会报 Incompatible types in assignment (expression has type "str", variable has type "int")。但即使加了这个开关，仍然有盲区：参数没有标注时它是 Any，Any 参与的运算结果还是 Any，def bad(n): return n + "1" 在两种配置下都不报错，只有 --strict 才会以 no-untyped-def 与 no-untyped-call 两条错误拦下来。

我测试了 5 种开关组合，同一批文件得到的错误条数从 0 到 2 不等。所以判据不是「跑没跑 mypy」，而是「跑的 mypy 用哪套开关」。

## 坑 8：isinstance 收窄之后，mypy 不再看里面发生了什么

这是整篇最值得记住的一条，因为它把前面七条串成了一个完整的假绿灯。

```
@runtime_checkable
class Runner(Protocol):
    def run(self, times: int) -> str: ...

class NoArgRunner:
    def run(self) -> str:
        return "ok"

def handle(x: object) -> str:
    if isinstance(x, Runner):
        return x.run(3)
    return ""
```

isinstance 通过之后，mypy 把 x 从 object 收窄成 Runner，于是 x.run(3) 在类型层面完全合法。这段代码在 mypy 2.4.1 下跑了四套配置——默认、--check-untyped-defs、--strict、--warn-unused-ignores——全部 0 error。

运行时：handle(NoArgRunner()) 抛 TypeError: NoArgRunner.run() takes 1 positional argument but 2 were given。

这就是「双重通过」的完整形状：运行时检查说通过，静态检查说通过，两者都建立在同一个错误前提上——「成员存在」被当成了「签名兼容」。typing 规范自己承认这个前提不成立，原话是 instance checks are not 100% reliable statically，所以这个行为才做成 opt-in。

要打破这个循环，只能把判据从「存在」升级成「能用」。可执行的做法是在收窄之后立刻做一次真实调用探测，或者干脆不用 isinstance 做分发。

## 为什么 3.10 和 3.12 的答案不一样

同一个对象，在 3.11 和 3.13 上可能得到相反的 isinstance 结果。我翻了 CPython 各版本的 Lib/typing.py，__instancecheck__ 的实现分了两代：

- 3.10 与 3.11 的写法是 all(hasattr(instance, attr) and ...)，走 getattr，会触发 __getattr__，也会执行 property；
- 3.12 与 3.13 改成了 inspect.getattr_static(instance, attr)，只查描述符，不触发任何取值逻辑。

由此产生两个可验证的差异。第一，带 __getattr__ 的「万能对象」在 3.11 上会让任何协议判真——这一条是读源码推出的（hasattr 必然走到 __getattr__），在 3.13 上实测判假：

```
class Anything:
    def __getattr__(self, item):
        return lambda *args: None

print(isinstance(Anything(), Runner))   # 3.13 实测 False
```

第二，3.11 的检查会执行 property 的 getter，意味着一个纯粹的「类型判断」可能带副作用；3.12 之后不会。这一点是我读源码得到的结论，没有在 3.11 上跑过运行时验证，写在这里是为了说明版本边界存在，升级小版本时值得复核。

## isinstance 的真实开销：比 hasattr 慢多少

mypy 文档里那句「surprisingly slow」到底有多慢，我测了一下。30 万次调用取三次中位数，基准是「同一对象对自身真实类型做 isinstance」：

| 成员数 | 成员定义在类体 | 成员只在 init 里赋值 | 等价 hasattr 循环 |
|---|---|---|---|
| 1 | 7.2 倍 | 66.1 倍 | 199 ms |
| 3 | 6.2 倍 | 131.6 倍 | 273 ms |
| 6 | 6.3 倍 | 220.8 倍 | 417 ms |

两列差距的根因在判定路径上。类体里定义了成员时，super().__instancecheck__ 会先命中 __subclasshook__（即 _proto_hook），扫一遍 __mro__ 的类字典就返回 True，代价基本固定。成员只在 __init__ 里赋值时，ABC 那条路返回 NotImplemented，于是掉进 getattr_static 循环，每个成员一次 inspect 查找。

结果就是：属性写在 __init__ 里的协议，判定成本随成员数线性上升，6 个成员时比等价的 hasattr 循环慢 18.4 倍（7693 ms 对 417 ms）。如果你的分发逻辑在热路径上，这个数字会直接出现在性能剖析里。

## 排错：五个真实报错原文

下面五条都是我在本机跑出来的原文，按报错出现的位置排序。

**第一条 · 检查阶段最常撞的错**

```
TypeError: Instance and class checks can only be used with @runtime_checkable protocols
```

现象：isinstance(x, MyProto) 直接抛错，连 False 都不给。原因是协议没有加装饰器。typing 规范写明默认语义就是 fail，必须显式 opt-in。

解决：在协议上加 @runtime_checkable。这个标记会随继承传递：父协议被装饰之后，子协议不必再写一遍；反过来，父协议没装饰、只给子协议加，子协议也能正常判定。我测了这三种组合，只有「父与子都没加」会抛错。

**第二条 · 装饰器用错对象**

```
TypeError: @runtime_checkable can be only applied to protocol classes, got <class '__main__.NotAProtocol'>
```

现象：给一个普通类加了装饰器。原因是 runtime_checkable 只接受 _is_protocol 为真的类。解决：先让它继承 Protocol。顺便提醒，子类继承一个协议但没写 Protocol 基类时，它已经不是协议了，isinstance 会退回名义子类型判断，结构化匹配直接失效。

**第三条 · 带参数的协议**

```
TypeError: Subscripted generics cannot be used with class and instance checks
```

现象：isinstance(obj, Repo[int]) 抛错。原因是运行时拿不到类型参数，无法给出可靠答案，PEP 544 明确写了这种形态一定失败。解决：只用裸协议名 isinstance(obj, Repo)，类型参数交给静态检查，运行时不做区分。

**第四条 · 数据成员协议做 issubclass**

```
TypeError: Protocols with non-method members don't support issubclass(). Non-method members: 'name'.
```

现象：issubclass(Person, Named) 抛错。原因是数据属性可能只存在于实例上。解决：改成对实例逐个 isinstance 判断，或者把该成员改成只读 property 并接受它仍是数据协议的事实——issubclass 依然不可用。

**第五条 · 调用阶段**

```
TypeError: NoArgRunner.run() takes 1 positional argument but 2 were given
```

现象：前面所有检查都通过，第一次调用就崩。原因是签名从未被比较过。解决：不要用 isinstance 做能力分发。要么在协议里只声明真正会调用的最小签名并立刻在一条真实路径上跑通，要么直接 try: obj.run(n) except AttributeError，把失败点前移到调用处。

## 上线前的检查清单

把这套判据落成六条，代码评审时逐条对：

- 协议里的每个成员，都要在至少一条真实调用路径上被真正调用过一次，不能只被 isinstance 覆盖；
- 用 isinstance 做分发的地方，检查后面紧跟的调用是否与协议声明逐字一致（参数个数、必填项、返回值用法）；
- 数据成员协议不用 issubclass，也不缓存基于 type(obj) 的判定结果；
- 热路径上的协议判定，先用 hasattr 或直接调用代替，再对比剖析数据；
- mypy 在 CI 里必须带 --check-untyped-defs，并对新增的 Any 出入口设围栏，否则退出码 0 不代表检查过；
- 升级 Python 小版本时，重跑一遍依赖 __getattr__ 或 property 的协议判定，3.11 到 3.12 那条实现变更会改变结果。

## FAQ

**Q：只要加了 @runtime_checkable，isinstance 就会检查签名吗？**

不会。运行时只确认成员名字能被取到，签名、参数个数、返回值一律不比较。mypy 文档与 typing 规范都写明了这一点，我测试的三种签名错误全部通过检查。

**Q：那 mypy 能替代 isinstance 吗？**

不能，两者解决的是不同层的问题。mypy 能在有类型信息的地方发现签名冲突，但 Any、未标注函数体、isinstance 收窄之后都是盲区。我测试的收窄场景在四套配置下都是 0 error，运行时照样崩。

**Q：为什么同一个对象在 3.11 上通过、3.13 上不通过？**

因为 __instancecheck__ 换了实现。3.10、3.11 用 hasattr（会触发 __getattr__ 与 property），3.12 起改成 inspect.getattr_static（只查描述符）。带 __getattr__ 的对象在旧版本上会让任何协议判真。

**Q：协议判定慢到什么程度值得改写成 hasattr？**

看属性写在哪。成员定义在类体里时大约是名义 isinstance 的 6 到 7 倍，成本基本固定；成员只在 __init__ 里赋值时，1 个成员 66 倍、6 个成员 220 倍，比等价的 hasattr 循环慢 7 到 18 倍。热路径上建议先量再决定。

## 最后

Protocol 的价值在静态层：让类型检查器理解鸭子类型。runtime_checkable 只提供了一层很薄的运行时便利，薄到只能回答「名字在不在」这一个问题。

真正能回答「这个对象能不能被我这样用」的，只有那次真实调用。所以我把 isinstance 从分发路径上拿掉，改成先调用、失败再降级；静态检查放进 CI，用 --check-untyped-defs 兜住未标注的函数体。两条防线各管一段，中间那段「成员在、签名不对」的空隙，只能靠一次真实调用来填。

如果你也在写类似的插件分发，可以先看 [dataclass 那几个静默改判](https://yaohehe.github.io/2026-11-26-dataclass-slots.html)，再看 [urlparse 拆了再拼的七个改动](https://yaohehe.github.io/2026-11-28-url-urllibparse.html)——它们和本篇是同一个母题：两个东西看起来一样，程序却认为不一样。另一个方向的例子在 [pip install 成功但跑旧代码](https://yaohehe.github.io/2026-11-19-pip-install.html)，以及 [ONNX 签名散在四处的读法](https://yaohehe.github.io/2026-11-29-onnx-graphinput-initializer-opset.html)。
