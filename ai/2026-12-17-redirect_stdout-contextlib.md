---
title: "redirect_stdout 不是线程安全的：contextlib 三件套实测"
lang: zh-Hans
slug: 2026-12-17-redirect_stdout-contextlib
published: 2026-12-17
html_url: https://yaohehe.github.io/2026-12-17-redirect_stdout-contextlib.html
kind: technical
tags: [Python, contextlib, 多线程]
has_affiliate_links: false
---

contextlib 里的工具大多数人只用过 with open(...) 这一层。真正出事的往往是另外三件：redirect_stdout、ExitStack、closing。上一轮我在 [Python 的 with 和 ExitStack：异常在哪里消失](https://yaohehe.github.io/2026-12-13-python-with-exitstack.html) 里量的是「with 的四层判定里异常被谁接管」；这一篇换到资源与输出的边界：**重定向改的是谁的全局变量、回滚按什么顺序执行、closing 退出时到底关了什么**。全部结论我实际测试过，环境是 Windows 11 10.0.26300、CPython 3.13.14，官方文档 docs.python.org/3/library/contextlib.html 于 2026-12-17 抓取，源码对照本机 Lib/contextlib.py。

**TL;DR**：redirect_stdout 替换的是全进程的 sys.stdout，官方文档原话是 *definitely not thread safe*，我实测主线程打的 10 条 print 有 10 条（100%）进了别的线程的缓冲区，真实 stdout 收到 0 条（0%）；ExitStack 的回滚严格 LIFO，pop_all 是唯一把资源「活着」带出 with 的门；closing 只做一件事——退出时无条件调用 close()，它会把 StringIO 里的数据一起关掉，之后 getvalue() 直接抛 ValueError。

*本文实测的三条边界链路 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 实验环境与取证边界

- 系统 Windows 11 10.0.26300，CPython 3.13.14（sys.version 实测输出 3.13.14 (main, Jun 11 2026, 04:04:46)）。
- 官方文档：docs.python.org/3/library/contextlib.html，2026-12-17 抓取；正文引用的英文原句全部逐字来自该页。
- 源码对照：本机 Lib/contextlib.py，push 在 L495、enter_context 在 L515、callback 在 L534、回滚循环在 L571-619、closing.__exit__ 在 L363、一次性实例守卫在 L139。
- 本文不含任何推广与联盟链接；所有报错原文均为本机复现时逐字抄录，未做改写。

## redirect_stdout：改的是全局变量，全进程买单

官方文档在讲「可重入」与「线程安全」的区别时，给了 redirect_stdout 一句非常罕见的定性，原文逐字如下：

> being reentrant is not the same thing as being thread safe. redirect_stdout(), for example, is definitely not thread safe, as it makes a global modification to the system state by binding sys.stdout to a different stream.

翻译成操作语言：它做的不是「给当前线程换一个输出目标」，而是直接给 sys.stdout 这个全局名字赋一个新值——整个进程里所有还没来得及执行 print 的代码，都会被吸进你的缓冲区。我实际测试了这个定性：

```
import io, threading, time
from contextlib import redirect_stdout

buf = io.StringIO()

def worker():
    with redirect_stdout(buf):
        time.sleep(1.5)          # 持有全局重定向 1.5 秒

t = threading.Thread(target=worker)
t.start()
time.sleep(0.3)                  # 落在线程的重定向窗口内
for i in range(10):
    print("MAIN-LINE-%d" % i)    # 这 10 行去哪了？
t.join()
captured = buf.getvalue()
print(sum(1 for i in range(10) if ("MAIN-LINE-%d" % i) in captured))
```

结果：捕获计数 10，也就是 10 条（100%）全部进了 buf，真实 stdout 一条（0%）都没收到。反向做一遍——主线程持有重定向、工作线程打 6 条 print——同样是 6 条（100%）被吸进主线程的缓冲区。注意这期间没有任何报错、没有任何警告：输出不是丢了，是被静默挪走了，排查时你会先怀疑日志框架。

可重入（reentrant）是真的：官方文档的嵌套示例，同一个 redirect_stdout 实例套两层 with，输出照常全进缓冲区，我实测两层嵌套的两行文字都在缓冲区里。但可重入救不了线程——这不是锁能解决的问题，窗口期内其他线程的输出照样进你的缓冲区。

同族工具官方口径也一并确认：chdir 的文档原话是 *Non parallel-safe context manager to change the current working directory. As this changes a global state, the working directory, it is not suitable for use in most threaded or async contexts.*；redirect_stderr 同样替换全局 sys.stderr。三个工具的共性是「改全局」，区别只是改哪一个名字。

多线程下要采集输出，正确做法不是加重定向：让每个线程往自己的 buffer 写（把对象当参数传进去），或者直接上 logging——按线程名分 handler，天然隔离，这方面可以参考 [Python logging 六个真实错误](https://yaohehe.github.io/2026-10-23-python-logging-6.html) 里记录的采集坑。

## ExitStack：回滚严格 LIFO，最后一个登记的最先执行

官方文档对 ExitStack 的顺序承诺只有一句：*Each instance maintains a stack of registered callbacks that are called in reverse order when the instance is closed*。我实测了一个混合登记的完整序列：

```
from contextlib import ExitStack

log = []

class CM:
    def __init__(self, name):
        self.name = name
    def __enter__(self):
        log.append("enter:" + self.name)
        return self
    def __exit__(self, et, ev, tb):
        log.append("exit:" + self.name)
        return False

try:
    with ExitStack() as stack:
        stack.enter_context(CM("a"))
        stack.enter_context(CM("b"))
        stack.callback(lambda: log.append("cb1"))
        stack.enter_context(CM("c"))
        raise ValueError("boom")
except ValueError as e:
    print("caught:", e)
print(log)
```

输出序列是 enter:a、enter:b、enter:c、exit:c、cb1、exit:b、exit:a——严格按登记的逆序，callback 和 enter_context 混排也不打乱。源码注释原文 *Callbacks are invoked in LIFO order to match the behaviour of nested context managers*（L578-579）。

更实用的是中途失败的回滚：官方文档原文 *All opened files will automatically be closed at the end of the with statement, even if attempts to open files later in the list raise an exception*。我实测打开第一个文件成功、第二个 open 抛 FileNotFoundError，退出后第一个文件的 closed 属性是 True——登记过的都回滚，没登记到的不会被误伤。

三种登记入口的语义差异，是我实测里最容易写错的部分：

| 入口 | __enter__ 会被调吗 | 退出回调收到的参数 | 返回真值能吞异常吗 |
|---|---|---|---|
| enter_context(cm) | 会 | (type, exc, tb) 或 (None, None, None) | 会 |
| push(cm)，对象有 __exit__ | 不会 | 同上 | 会 |
| push(fn)，普通可调用 | 不适用 | 被当三参函数调用 | 会 |
| callback(fn, *args) | 不适用 | 按你传入的 args 调，不带异常信息 | 不会 |

callback 的 docstring 原文是 *Cannot suppress exceptions*，我实测确认：回调返回 True 也拦不住 ValueError 外抛（包装器恒返回 False）；而 push 的 docstring 写 *Can suppress exceptions the same way __exit__ method can*——两者语义不对称，源码行号分别是 L534 和 L495。

## pop_all：把资源活着带出 with 的唯一门

pop_all 的官方描述是 *Preserve the context stack by transferring it to a new instance*，源码（L488-492）的实现非常直接：把内部 deque 直接换给新实例，原栈变成空 deque。我实测：

```
from contextlib import ExitStack

st = ExitStack()
f3 = st.enter_context(open("data.txt", "r"))
st2 = st.pop_all()
st.close()            # 原栈已空，什么都不回滚
print(f3.closed)      # False —— 文件还开着
st2.close()
print(f3.closed)      # True  —— 新栈关掉才关文件
```

这是唯一一个「with 块结束了、资源还活着」的官方通道。典型场景：函数里组装好一批资源，交给调用方接管生命周期。反过来，如果不 pop_all 直接让 with 退出，所有资源立刻全关。

## closing：退出段无条件 close，也会把你的数据关掉

closing 的源码只有四行（L361-364）：__enter__ 原样返回 thing，__exit__ 不看任何条件直接调 self.thing.close()。官方定位是 *most useful for third party types that don't support context managers*——给没有实现 with 协议的第三方对象补一个退出钩子。问题恰恰出在「无条件」三个字上：

```
import io
from contextlib import closing

sio = io.StringIO()
with closing(sio):
    sio.write("hello")
sio.getvalue()    # ValueError: I/O operation on closed file
```

想在 with 外读结果的人几乎都会踩这个。StringIO.close() 会丢弃缓冲区，closing 替你调了它，数据就没了。修法很直接：要么用 with StringIO() as s: 并在块内取值，要么退出前先把 s.getvalue() 存进变量。

第二个边界：对象根本没有 close 方法时，报错发生在**退出段**而不是进入时。我实测 with closing(NoClose()): 里抛一个 ValueError("in-flight")，最终外抛的是 AttributeError: 'NoClose' object has no attribute 'close'，原始的 ValueError 被挂进 __context__（traceback 显示 *During handling of the above exception, another exception occurred*）。如果你的 except AttributeError 兜底逻辑拦了它，真正的业务错误就被埋掉了。

第三个边界：closing 一个生成器会真的把它关掉。实测退出后 gi_frame 变成 None，再 next() 得到 StopIteration——这不是泄漏修复，是终止。适用条件一句话：**支持 with 协议的对象直接用 with，别套 closing**；顺手实测了文件的第二次 close() 是静默通过的，无害但没必要。

## 复用一次性实例：报 AttributeError，不是你以为的 RuntimeError

@contextmanager 生成的一次性实例，第二次 with 会怎样？我实测的答案是：

```
from contextlib import contextmanager

@contextmanager
def res():
    yield 1

cm = res()
with cm as v:      # 第一次正常
    print(v)
with cm as v:      # 第二次
    pass
# AttributeError: '_GeneratorContextManager' object has no attribute 'args'
```

不是 RuntimeError: generator didn't yield（那是生成器函数本身没写 yield 的报错），而是一个更迷惑的 AttributeError。根因在源码 L139：

```
del self.args, self.kwds, self.func
```

__enter__ 里主动删掉这三个属性，注释原文 *they are only needed for recreation, which is not possible anymore*——一次性守卫靠「删属性」实现，第二次进入时找不到属性直接炸。修法：每次 with res() as v: 重新构造，不要把实例存进变量复用。

## Troubleshooting：四个真实报错与修复

以下四个报错全部在我实际测试中逐字复现，环境见「实验环境」一节。

**第 1 条 · TypeError: cb0() takes 0 positional arguments but 3 were given**

- 现象：把普通函数传给 stack.push()，with 块退出时崩在回调处；换成零参 lambda 则是 TypeError: <lambda>() takes 0 positional arguments but 3 were given。
- 原因：push（L495-511）对没有 __exit__ 的对象「assume it's a callable」，回滚循环（L591-596）以 cb(*exc_details) 的三参签名调用；而 callback() 会把你的函数包一层，按你传入的参数调用。
- 修复：普通函数一律走 stack.callback(fn, *args)；确实要 push 就把函数签名写成 def fn(et, ev, tb) 或加 *exc_info。

```
def cb0():
    print("zero-arg ok")

with ExitStack() as st:
    st.callback(cb0)     # 正常执行

with ExitStack() as st:
    st.push(cb0)         # TypeError: cb0() takes 0 positional
                         # arguments but 3 were given
```

**第 2 条 · ValueError: I/O operation on closed file**

- 现象：with closing(StringIO()) 块内写完，块外 getvalue() 崩；redirect_stdout 指向一个已经 close 的 StringIO 再 print，同一个报错（我实测复现）。
- 原因：closing.__exit__（L363）无条件调用 close()；StringIO.close() 会丢弃缓冲区。
- 修复：块内先 s.getvalue() 存变量，或改用 with StringIO() as s:。

**第 3 条 · AttributeError: 'NoWrite' object has no attribute 'write'**

- 现象：redirect_stdout(obj) 的对象没有 write 方法，块内第一次 print 就崩；closing 对没有 close 的对象在退出段抛 'NoClose' object has no attribute 'close' 同理。
- 原因：redirect_stdout 进入时只做赋值不校验（redirect_stderr、closing 同样不做协议检查），错误延迟到第一次真正使用时。
- 修复：进入前 hasattr(obj, "write") 自检，或直接传 io.StringIO() / 真实文件对象。

**第 4 条 · AttributeError: '_GeneratorContextManager' object has no attribute 'args'**

- 现象：@contextmanager 实例复用第二次 with。
- 原因：L139 的 del self.args, self.kwds, self.func 一次性守卫。
- 修复：每次重新调用装饰器函数构造新实例。

## 选型边界：三件套什么时候用、什么时候别用

- redirect_stdout：只用于单线程脚本、CLI 入口、测试夹具里捕获自己代码的输出。多线程进程里全局重定向是坑，改用 logging 或线程私有 buffer——并发采集语义可参考 [单机并发四形态对拍](https://yaohehe.github.io/2026-11-04-python-threadpoolexecutor-asyncio-queue.html)。
- ExitStack：资源数量不定、按条件登记、或需要把资源交给调用方（pop_all）时用。互斥与「谁该释放」的边界问题，参考 [threading.Lock 治不了的文件锁](https://yaohehe.github.io/2026-11-16-python-file-lock.html)。
- closing：只给没有实现 with 协议的第三方对象兜底；标准库对象（文件、StringIO、socket）一律直接 with obj as x:。

## FAQ

**Q：给 redirect_stdout 加一把锁，能不能变成线程安全？**

不能救语义。锁只能让「替换」这个动作互斥，改变不了替换对象是全局变量的事实：窗口期内任何线程的 print 仍然进你的缓冲区，我实测捕获率 10 条（100%）。官方文档的原话是 **。多线程采集请改用 logging 或线程私有 buffer。

**Q：callback 和 push 到底差在哪？**

三点：push 会把无 __exit__ 的可调用当三参函数调用（零参函数直接 TypeError），callback 按你传入的参数调用；push 可以吞异常（返回真值生效），callback 永远不吞（docstring 原文 *Cannot suppress exceptions*）；push(有 __exit__ 的对象) 不调 __enter__，enter_context 才调。

**Q：closing 与直接 with 对象有什么区别？**

closing 的 __enter__ 原样返回对象，退出段无条件调 close()；而 with 协议会让对象的 __enter__/__exit__ 自己决定行为。支持 with 的对象套 closing 是退化用法，还会把「退出时读结果」这类需求砸掉（StringIO 实测数据被清空）。它只该给第三方对象兜底。

**Q：线程里采集子任务的输出，正确姿势是什么？**

给每个线程传自己的 io.StringIO() 或文件对象，谁产生谁拥有；或者直接用 logging 的按线程名分发。全局 redirect_stdout 的窗口期会把全进程的输出一起吸走，实测 0% 留在真实 stdout。

本文的异常判定层（谁有权吞异常、异常链怎么断）在上一篇 [Python 的 with 和 ExitStack：异常在哪里消失](https://yaohehe.github.io/2026-12-13-python-with-exitstack.html) 里已经逐层量过；本篇答的是资源与输出的边界，两篇合起来是 with 语义的完整拼图。
