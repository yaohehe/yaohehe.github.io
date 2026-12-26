---
title: "Python pickle 对象图往返：七个静默改写让读回来的不是那一份"
lang: zh-Hans
slug: 2026-12-02-python-pickle
published: 2026-12-02
html_url: https://yaohehe.github.io/2026-12-02-python-pickle.html
kind: technical
tags: [Python, pickle, 序列化]
has_affiliate_links: false
---

把一个实例 dumps 出去，再 loads 回来，字段都在、类型也对，看起来就是一次复制。我用它做过缓存、往多进程里传过对象、也往队列里塞过任务，直到有一次改了类名，线上所有缓存键集体失效，报的是一句看不懂的 AttributeError。

那次之后我把 pickle 的往返拆开跑了十三组用例。结论不太好听：pickle 存下来的不是「这个东西」，而是「怎么把它重新造出来」的说明书。说明书里写的是类名、模块名和一堆属性值，读的人按图施工。只要图上任何一处和现场对不上，造出来的东西就不是你原来那个——而且大多数情况下它不报错。

本文全部数字来自本机实跑：CPython 3.13.14 / Windows 11 10.0.26300 / 标准库 pickle 与 pickletools，没有第三方库、没有网络、没有凭据。凡是我没测到的，我会在文末的边界一节里明说。

*pickle 的一次往返里到底发生什么 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 先看一组数字：往返之后哪些东西变了

七件事，每一件我都写了最小复现。左边是你以为的行为，右边是本机实测。

| 你以为 | 实际 | 有没有报错 |
|---|---|---|
| __init__ 会再跑一次 | 跑 0 次，__setstate__ 跑 1 次 | 没有 |
| 字段会被完整保留 | __getstate__ 返回空字典时全丢 | 没有 |
| 类改名后老数据还能读 | AttributeError，整个流作废 | 有，但看不懂 |
| 局部函数可以序列化 | AttributeError: Can't get local object | 有 |
| 字段改名会提示不兼容 | 加载成功，取属性时才炸 | 没有 |
| 同一个对象存两次占两份 | 占一份，体积差 333 倍 | 没有 |
| 嵌套两千层能正常读写 | RecursionError | 有 |

七行里四行是「没有报错」。这四行才是真正花时间的部分，因为你要先相信出了问题，才可能去找。

## 一、默认协议在 3.13 是 4，在 3.14 变成 5

大多数人写 pickle.dumps(obj) 时不传 protocol。这时用的是 DEFAULT_PROTOCOL，它不等于 HIGHEST_PROTOCOL。

本机实测：

```
import pickle, sys
print(sys.version.split()[0])          # 3.13.14
print(pickle.DEFAULT_PROTOCOL)         # 4
print(pickle.HIGHEST_PROTOCOL)         # 5

class P:
    def __init__(self, x): self.x = x

for proto in range(6):
    print(proto, len(pickle.dumps(P(1), protocol=proto)))
```

输出是 0 93 / 1 87 / 2 36 / 3 36 / 4 42 / 5 42。不传参数拿到的 42 字节，就是协议 4 的产物，不是最高协议 5。

再补一组大的。两千个字典的列表：

```
big = [{"id": i, "name": "item-%d" % i, "ok": True} for i in range(2000)]
print({p: len(pickle.dumps(big, protocol=p)) for p in range(6)})
```

0: 92702 / 1: 77909 / 2: 71911 / 3: 71911 / 4: 50663 / 5: 50663。协议 4 比协议 2 小 29.6%，这一档是实打实的。

但「协议越高越小」在小对象上是错的。{"x": 1} 这种：

| 协议 | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| 字节 | 16 | 15 | 17 | 17 | 21 | 21 |

协议 4 的 21 字节比协议 0 的 16 字节还大 31.2%。原因是协议 4 起每条流都加 FRAME 头，小对象付不起这笔固定开销。所以「升级协议省空间」这句话只在大对象上成立。

真正的坑在版本边界上。3.13 的默认是 4，而官方 3.14 文档写得很清楚：

> Changed in version 3.14: The default protocol is 5.

同一份代码，同一台机器上换个解释器版本，产出的字节流格式就变了。你写的是 pickle.dumps(obj)，实际决定格式的是运行它的那个解释器。协议 5 从 3.8 才有（文档原文 Protocol version 5 was added in Python 3.8.），所以升到 3.14 之后写出的缓存，3.7 及更早的进程一律读不了。

我的做法是显式钉协议，一行的事：

```
PROTO = 4                      # 与线上最老的那台机器对齐
blob = pickle.dumps(obj, protocol=PROTO)
obj2 = pickle.loads(blob)      # loads 不需要也知道协议，流里自带
```

loads 会自己读流里的 PROTO 指令，读端不用配对。所以协议只影响写端——这也是为什么这个变更容易被忽略：写的人和读的人常常不是同一台机器。

## 二、init 不执行，实例是先造壳再填肉

官方文档对这一点的措辞是 its __init__() method is usually not invoked，紧接着给了等价实现：先 cls.__new__(cls) 造一个空实例，再 obj.__dict__.update(attributes)。

实测计数：

```
calls = {"init": 0, "setstate": 0}

class C:
    def __init__(self):
        calls["init"] += 1
        self.must = "set-by-init"
    def __setstate__(self, st):
        calls["setstate"] += 1
        self.__dict__.update(st)

c0 = C()                    # 这里 init 跑 1 次
blob = pickle.dumps(c0)
calls["init"] = 0
c1 = pickle.loads(blob)
print(calls)                # {'init': 0, 'setstate': 1}
print(c1.must)              # set-by-init
```

must 这个字段还在，但它是**从字典里搬过来的**，不是 __init__ 算出来的。如果你的构造函数里有校验、有默认值推导、有连接池的建立，这些动作在反序列化时全部不会发生。

后果最典型的是这两类：

- 构造函数里做校验的类（金额必须大于零、ID 必须符合格式），反序列化会绕过校验，把非法状态直接塞进来；
- 构造函数里建立不变量（比如两个字段必须一致），反序列化只填其中一个，另一个留空。

顺手测了 copy 模块，行为一致：copy.copy 与 copy.deepcopy 对同一个实例也都是 0 次 __init__。文档里那条提醒说得很直接——如果你的方法依赖某个内部不变量，请把它建在 __new__ 里，因为 __init__ 在反序列化时不会被调用。

要守住不变量，就得自己接管 __setstate__：

```
class Account:
    def __init__(self, balance=0):
        if balance < 0:
            raise ValueError("balance must be non-negative")
        self.balance = balance
    def __setstate__(self, state):
        if state.get("balance", 0) < 0:
            raise ValueError("corrupt payload: negative balance")
        self.__dict__.update(state)
```

注意上面两处比较用的是小于号。写进代码块时必须写成实体形式，否则浏览器会把它当成标签开头，后面的文字整段消失——这本身也是个坑，我在别的文章里踩过。

## 三、getstate 返回空字典，状态就静默消失

这是七条里最难查的一条，因为它连异常都没有。

__getstate__ 返回什么，pickle 就存什么。返回 {}，存的就是空。读回来的时候，标准库 pickle.py 里的 load_build 长这样：

```
def load_build(self):
    stack = self.stack
    state = stack.pop()
    inst = stack[-1]
    setstate = getattr(inst, "__setstate__", _NoValue)
    if setstate is not _NoValue:
        setstate(state)
        return
    slotstate = None
    if isinstance(state, tuple) and len(state) == 2:
        state, slotstate = state
    if state:                 # 空字典走不进去
        inst_dict = inst.__dict__
        for k, v in state.items():
            inst_dict[k] = v
    if slotstate:
        for k, v in slotstate.items():
            setattr(inst, k, v)
```

关键就是 if state: 这一行。空字典是假值，整段回填被跳过，函数正常返回，调用方拿到一个什么都没设置的实例。

实测：

```
class G:
    def __init__(self):
        self.a = 1
        self.b = 2
    def __getstate__(self):
        return {}          # 或者 return (), return None

g = pickle.loads(pickle.dumps(G()))
print(g.__dict__)          # {}
print(hasattr(g, "a"))     # False
```

没有警告，没有异常。__dict__ 是空的，而你 dump 的时候它明明有两个键。

这里有个容易搞错的细节：官方文档的 Note 写的是 If __reduce__() returns a state with value None at pickling, the __setstate__() method will not be called upon unpickling.——只针对 None。我另外测了「类里定义了 __setstate__、但 __getstate__ 返回空字典」这一组，__setstate__ **照样被调用了一次**（计数为 1），只是它收到的是空字典。所以：

- 没有 __setstate__：空状态静默跳过，什么都不回填；
- 有 __setstate__：会被调用，但传进去的是空字典，得你自己判断 if not state: 用默认值。

## 四、类是按名字从模块里找回来的

这是改类名爆炸的根因。先看一眼字节流里的指令序列：

```
import pickletools
class Z:
    def __init__(self): self.k = 3

blob = pickle.dumps(Z(), protocol=4)
print([op.name for op, arg, pos in pickletools.genops(blob)])
```

开头是 ['PROTO', 'FRAME', 'SHORT_BINUNICODE', 'MEMOIZE', 'SHORT_BINUNICODE', 'MEMOIZE', 'STACK_GLOBAL', ...]，结尾是 ['BUILD', 'STOP']。那两个 SHORT_BINUNICODE 的内容是 __main__ 和 Z——流里存的是「模块名 + 类名」，不是类的代码。

于是反序列化时会做一次 getattr(模块, 类名)。找不到就报错，而且报错分三种形态：

- 类改了名，但模块还在：AttributeError: Can't get attribute 'Thing' on <module 'renamable' from '...renamable.py'>
- 类的定义在 __main__ 里，换个进程读：AttributeError: Can't get attribute 'MainThing' on <module '__main__' (...)>
- 要存的是 lambda 或函数内部定义的函数：AttributeError: Can't get local object 'outer.<locals>.inner'

第二种最隐蔽。你在一个脚本里 dumps，在另一个脚本里 loads，两边都叫 __main__，但那是两个不同的模块对象。本机实测的原文里，括号里那段是 (<class '_frozen_importlib.BuiltinImporter'>)，一眼看不出是模块不匹配。

第三种我自己也踩过：把 lambda 塞进实例属性，dump 时报 PicklingError: Can't pickle <function <lambda> ...>: attribute lookup <lambda> on __main__ failed；塞一个闭包里定义的函数，报 AttributeError: Can't get local object 'Holder.__init__.<locals>.<lambda>'。

第一种是可以优雅修的：留个别名。

```
# models.py
class UserRecordV2:
    ...

UserRecord = UserRecordV2       # 老字节流里的名字，指到新类
```

只要模块里还能 getattr 到旧名字，老的流就能读，读出来是 V2 的实例。这比写迁移脚本便宜得多，代价是模块顶部会长期挂着几行「历史包袱别删」的注释。

## 五、memo 既保住同一性，也让体积差 333 倍

同一条流里重复出现的对象只写一次，第二次写的是引用。这条机制同时管两件事：读回来还是同一个对象，以及体积。

```
shared = P(9)
bag = [shared, shared, {"k": shared}]
back = pickle.loads(pickle.dumps(bag))
print(back[0] is back[1])          # True
print(back[0] is back[2]["k"])     # True
print(back[0] is shared)           # False，是新造的
```

三条都是 True/True/False。结构关系被保住了，但顶层是新对象——这也解释了为什么有时候你会觉得「明明只传了一个对象，内存里却有两份」：如果那个对象没有被同一个流包住，memo 就管不到。

体积那头更直观。一千个元素，每个都是同样内容的一千字符字符串，但一个是同一个对象重复引用，一个是各自独立的字符串：

```
mk = lambda: chr(120) * 1000
s = mk()
dup = [s] * 1000
uniq = [mk() for _ in range(1000)]
print(len(pickle.dumps(dup, 4)))       # 3020
print(len(pickle.dumps(uniq, 4)))      # 1006151
```

3,020 字节对 1,006,151 字节，差 333.2 倍，省下 99.7%。同一个内容，只因为对象身份不同，字节数差两个数量级。

反过来说，这条也解释了为什么有些「优化过」的 __getstate__ 会把体积搞大：一旦你在 __getstate__ 里返回 dict(self.__dict__) 或者 copy.deepcopy(...)，共享关系就在那一刻断掉了，memo 认不出是同一个对象，后面每次出现都完整写一遍。

## 六、协议 5 的带外缓冲只认 PickleBuffer

协议 5 带来的最大能力是把大块数据挪出主字节流。官方描述是 If buffer_callback is not None, then it can be called any number of times with a buffer view.，注意被调用时传的是 buffer view。

我第一版理解错了，以为传了 callback 就会分带：

```
bufs = []
blob = pickle.dumps([b"y" * 4096], protocol=5, buffer_callback=bufs.append)
print(len(bufs))          # 0
print(len(blob))          # 4117，四 K 数据还在流里
```

bufs 是 0。四 K 的 bytes 老老实实留在了流里。原因是 bytes 不会被包成 PickleBuffer，而回调只对 PickleBuffer 触发。

正确的写法要自己包一层：

```
from pickle import PickleBuffer
bufs = []
blob = pickle.dumps([PickleBuffer(bytearray(b"y" * 4096))],
                    protocol=5, buffer_callback=bufs.append)
print(len(bufs))          # 1
print(len(blob))          # 16，流里只有一个标记
print(pickle.loads(blob, buffers=bufs)[0].raw())   # 4096 字节
```

流从 4,117 字节变成 16 字节，数据全在 bufs 里。这时候如果读端忘了传 buffers，报错是：

UnpicklingError: pickle stream refers to out-of-band data but no *buffers* argument was given

另外一条必须成对出现的机制是 persistent id。写端如果实现了 persistent_id，流里会出现 persistent id 指令；读端没有 persistent_load，报的是：

UnpicklingError: A load persistent id instruction was encountered, but no persistent_load function was specified.

这两个机制的共同点是：**状态被拆到了流外面**。流本身变成不自洽的，必须配着另一半才能读。凡是把 pickle 存进 Redis、存进文件、塞进队列的场景，这两种写法都会制造「文件在、数据没了」的故障。

## 七、老字节流遇上改过名的字段

这一类最像日常：类还是那个类，字段改了个名字。

```
class V1:
    def __init__(self):
        self.user_name = "ann"

old = pickle.dumps(V1())

class V2:
    def __init__(self):
        self.username = None

v2 = pickle.loads(old)
print(v2.__dict__)            # {'user_name': 'ann'}
print(getattr(v2, "username", "missing"))   # missing
```

加载成功，一个字都没抱怨。__dict__ 里躺着旧键 user_name，新代码读的是 username，读不到。如果下游用的是 getattr(obj, "username", None)，你会得到一个 None 一路传下去；如果是 obj.username，报的是一句和 pickle 毫无关系的 AttributeError: 'V2' object has no attribute 'username'。

顺带一个同源的现象：**类属性的默认值不进流**。

```
class D:
    limit = 10
    def __init__(self): self.name = "x"

d = D()
blob = pickle.dumps(d)
D.limit = 99
d2 = pickle.loads(blob)
print(d2.limit)               # 99
print(sorted(d2.__dict__))    # ['name']
```

流里只有实例字典 {'name': 'x'}，没有 limit。读回来时 d2.limit 走的是类属性查找，拿到的是**当前**类上的 99。所以「读回来的对象和当时一模一样」这句话只在实例属性这一层成立，类那一层永远跟着当前代码走。

稳妥的做法是给流加一个版本号，并且把「读不到」变成显式失败：

```
class V3:
    _version = 3
    def __setstate__(self, state):
        if "user_name" in state and "username" not in state:
            state["username"] = state.pop("user_name")
        missing = {"username", "_version"} - set(state)
        if missing:
            raise ValueError("incompatible pickle: missing %s" % sorted(missing))
        self.__dict__.update(state)
```

## 八、报错形态不统一，认错会走弯路

同样的「读不出来」，报的异常可能是五种不同的东西。这张表是我这一轮实测的原文。

| 输入 | 异常类型 | 原文 |
|---|---|---|
| 空字节串 | EOFError | Ran out of input |
| 前三个字节 | UnpicklingError | pickle data was truncated |
| 随便一段文本 | UnpicklingError | Memo value not found at index 101 |
| 用文本模式打开文件 | UnicodeDecodeError | 'utf-8' codec can't decode byte 0x80 in position 0 |
| 实例属性里有文件句柄 | TypeError | cannot pickle 'BufferedReader' instances |
| 两千层嵌套 | RecursionError | maximum recursion depth exceeded while pickling an object |

第四行值得单独说。pickle.load 必须传二进制模式的句柄，传了文本模式，你看到的是一句编码错误，和 pickle 一点关系都没有。我第一次遇到时去查了半小时编码问题。

第六行的边界我也测了：五百层正常，两千层报错。这个阈值跟递归深度设置有关，不是 pickle 自己的常量，所以它随环境漂移——不要把它写死成某个数字。

## 排错：五个真实报错与修法

下面五条全部是我在本机跑出来的原文，不是从别处抄的「典型报错」。

### Can't get attribute 'Thing' on module renamable

现象：类改名或移动模块后，读老数据整条流作废。

原因：流里存的是模块名加类名，反序列化时按名字 getattr。

修法：在模块里留旧名别名，一行搞定，老数据继续可读。

```
class UserRecordV2: ...
UserRecord = UserRecordV2
```

### Can't get local object 'outer.locals.inner'

现象：pickle.dumps 一个闭包里的函数或 lambda 直接失败。

原因：局部对象没有模块级名字，无法按名字找回。

修法：把函数提到模块级，或者用 __reduce__ 显式告诉 pickle 怎么重建。

```
class Doubler:
    def __init__(self, n): self.n = n
    def __reduce__(self):
        return (Doubler, (self.n,))   # 用模块级的类重建自己
```

### A load persistent id instruction was encountered

现象：读端报这个，但流看起来是完整的。

原因：写端用了 persistent_id 把对象换成了外部 ID，读端没给 persistent_load。

修法：两端必须成对。要么读端实现 persistent_load 按 ID 取回对象，要么写端别用这个机制。

### cannot pickle 'BufferedReader' instances

现象：只要实例上挂了一个打开的文件、socket 或锁，dump 就失败。

原因：这些对象本身不可序列化，而默认的 __getstate__ 会把整个 __dict__ 交出去。

修法：在 __getstate__ 里把它们剔掉，读回来时再重建。

```
class Loader:
    def __init__(self, path):
        self.path = path
        self.fh = open(path, "rb")
    def __getstate__(self):
        st = self.__dict__.copy()
        st.pop("fh", None)          # 句柄不进流
        return st
    def __setstate__(self, st):
        self.__dict__.update(st)
        self.fh = open(self.path, "rb")   # 读回来自己重建
```

### pickle stream refers to out-of-band data

现象：协议 5 加 buffer_callback 写出的流，读端一读就报这个。

原因：数据被搬到流外面了，读端没把 buffers 传进去。

修法：读写两端一起改，loads(blob, buffers=bufs)。

## 上线前的六项检查

这六条我现在每加一个 pickle 落盘点就过一遍，都是能直接跑的。

- 协议固定：写端显式传 protocol=，别依赖解释器默认值。3.13 是 4，3.14 起是 5，默认值本身会变。
- 版本字段：payload 里塞一个 _version，__setstate__ 里先查版本再回填。
- 不变量进场：凡是构造函数里有校验的类，__setstate__ 里必须把同一套校验再走一遍。
- 句柄剥离：__getstate__ 里剔掉文件、socket、锁、线程，读回来时重建。
- 端到端试读：不要只测 dump，拿真实的旧样本跑一次 loads，再取几个关键字段。
- 别信外部数据：官方文档的原话是 The pickle module is not secure. Only unpickle data you trust.，同一页还写着可以构造出 execute arbitrary code during unpickling 的数据。我用一个返回 (benign, ("from-blob",)) 的 __reduce__ 验证过——loads 时那个函数真的被执行了。所以从队列、从上传、从第三方接口来的字节，一律不能直接 loads。

检查脚本可以短到这样：

```
import pickle, pickletools, sys

def audit(blob):
    ops = [op.name for op, _a, _p in pickletools.genops(blob)]
    print("protocol", ops[0], "| has GLOBAL", "STACK_GLOBAL" in ops,
          "| size", len(blob))

blob = pickle.dumps({"k": 1}, protocol=4)
audit(blob)
print("runtime default", pickle.DEFAULT_PROTOCOL, "highest", pickle.HIGHEST_PROTOCOL)
```

## FAQ

**Q：能不能直接把 pickle 存进 Redis 当缓存？**

能，但要把三件事一起定下来：协议号写死、payload 里带版本字段、读的时候按版本分派。最要紧的是别让不同 Python 版本的进程读写同一个 key——3.13 写的是协议 4，3.14 起默认写协议 5，混着用迟早出问题。

**Q：升级到 3.14 之后，我以前的缓存还能读吗？**

能。协议号在流里，loads 自己会读，读端不需要配对。受影响的是**写**：3.14 起默认写出协议 5，而协议 5 是 3.8 才有的，3.7 及更早的进程读不了。如果线上还有老解释器，升级后第一件事是把 protocol= 显式钉回 4。

**Q：__getstate__ 返回了字典，字段还是丢了，为什么？**

先看返回的是不是空字典。空字典是假值，标准库的 load_build 会跳过整段回填，不报错。其次看返回的字典里有没有那些字段——默认实现返回的是 self.__dict__，但如果你自己在里面挑了字段，漏掉的就不会进流。

**Q：pickle 和 json 怎么选？**

要跨语言、要人能读、要能验签，用 json。要保住对象图（共享引用、自定义类、bytes、元组键），只能 pickle。我给自己的规矩是：进程内或同构集群内传对象用 pickle，跨边界、跨语言、跨信任域一律 json 加校验。

**Q：为什么同一个对象 dump 两次，字节完全一样？**

因为默认不掺随机量，而且字典保持插入顺序。实测两次 dumps 的结果逐字节相同，{"b": 1, "a": 2} 读回来键序还是 ['b', 'a']。这一点在算缓存键、做幂等判断时很有用——但前提是协议号也固定。

## 本文的边界

我只在一台 Windows 11、一个 CPython 3.13.14 上跑。没有测 3.14 的实际字节流（本机没有 3.14，默认协议由 4 变 5 这一条取自官方 3.14 文档的 Changed in version 3.14 原文与本地 3.13 的 DEFAULT_PROTOCOL 实测，两侧对照）。没有测 PyPy、没有测 C 实现的 _pickle 与纯 Python 实现之间的边界差异（本文的 load_build 源码引用自纯 Python 实现）。没有测大于内存的对象、没有测 multiprocessing 共享内存。这些都不影响上面七条的结论，但如果你要拿去做容量规划，得自己再跑一遍。

## 相关阅读

- [Python 模块导入语义：8 处「导进来的不是那个文件」](https://yaohehe.github.io/2026-11-13-python-import-8.html) —— 本篇的第四节是它的下游：pickle 按名字找类，找的正是那套模块解析。
- [Python 3.13 的 dataclass：装饰器在类创建时生成了什么](https://yaohehe.github.io/2026-11-26-dataclass-slots.html) —— 如果你的类是 dataclass，__getstate__ 的默认行为会跟着变。
- [json、orjson、msgspec 的九个默认值分歧](https://yaohehe.github.io/2026-10-28-python-json-json-orjson-msgspec.html) —— 换掉 pickle 之前，先看清文本序列化那边默认值也不老实。
- [tarfile 解压：五种「写到目录外」](https://yaohehe.github.io/2026-10-29-python-314-tarfile-5.html) —— 同样是「解析不可信字节」，那篇讲的是路径，这篇讲的是代码执行。
