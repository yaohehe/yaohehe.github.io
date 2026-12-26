---
title: "Python with 与 ExitStack：异常在哪一步被吞掉"
lang: zh-Hans
slug: 2026-12-13-python-with-exitstack
published: 2026-12-13
html_url: https://yaohehe.github.io/2026-12-13-python-with-exitstack.html
kind: technical
tags: [Python, 异常处理, with 语句]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-13-pythons-with-and-exitstack-where-exceptions-vanish-en.html
---

上周我在一个批量导文件的脚本里遇到一件怪事：同一个 with 块，在开发机上出错会直接崩，换一台机器却只是少导了几行，日志干干净净。代码一样，数据一样，差别只在那台机器的数据源有几条脏记录。查了三小时才发现，问题不在业务逻辑，而在某个上下文管理器里写着 return True。它把每一条失败都当成了「处理完毕」。

with 语句是我们每天写十几次的东西，但它的异常路径其实是四层独立判定：谁拿到异常、谁决定吞不吞、吞掉之后留下什么痕迹、以及这条痕迹会不会在清理阶段被抹掉。这几层各有各的默认值，凑在一起就会出现「测试全绿、线上少数据」这种最难查的故障。

**TL;DR**：__exit__ 只按真值判，return True 和 return "no" 等效，return 0 不吞；__enter__ 抛异常时 with 的正文和清理段都不执行；return、break 穿过 with 时 __exit__ 拿到三个 None，无法与正常结束区分；@contextmanager 生成器只要收到异常后正常结束，异常就算被处理；ExitStack 的某个回调自己抛异常，会把原始异常从异常链上整个抹掉。

*with 的异常路径 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 一条 with 语句其实是五步

官方文档给出了 with 的等价写法，它比任何教程都清楚：

```
manager = (EXPRESSION)
enter = manager.__enter__
exit = manager.__exit__
value = enter()
hit_except = False
try:
    TARGET = value
    SUITE
except:
    hit_except = True
    if not exit(*sys.exc_info()):
        raise
finally:
    if not hit_except:
        exit(None, None, None)
```

三个细节藏在模板里。第一，__exit__ 只在 except 分支和 finally 分支各调用一次，两者互斥，所以它一辈子只会被叫一次。第二，异常路径上原文写的是 if not exit(...): raise，判断的是**真值**，不是 is True。第三，非异常路径上 exit(None, None, None) 的返回值直接被丢掉，文档原话是「If the suite was exited for any reason other than an exception, the return value from the __exit__() is ignored」。

所以「__exit__ 返回 True 就吞异常」这句话只对了一半。准确的说法是：**只有在因异常退出时，返回值才起作用，且起作用的是它的真值。**

## 返回值只按真值判，九种写法有五种会吞

我实际测试了同一个 ValueError 在九种返回值下的去向，结果如下：

| __exit__ 返回 | 异常去向 |
|---|---|
| True | 吞掉，继续下一行 |
| 1 | 吞掉 |
| "no" | 吞掉 |
| [1] | 吞掉 |
| False | 原样上抛 |
| None | 原样上抛 |
| 0 | 原样上抛 |
| "" | 原样上抛 |
| [] | 原样上抛 |

"no" 和 [] 这两行值得停一下：一个是语义上明确否定、却是非空字符串；另一个是空列表。前者吞，后者不吞。如果有人为了「表达清楚」写成 return "no exceptions swallowed"，实际效果是全部吞掉。这一层没有任何警告，也没有类型检查。

datamodel 文档的措辞是「it should return a true value」，从没说过必须是布尔值。想表达「不吞」，唯一安全的写法是显式 return False。

## SystemExit 与 KeyboardInterrupt 也逃不掉

第二个容易被忽略的点：__exit__ 拿到的是所有 BaseException，不只是 Exception。同一个返回 True 的 __exit__，遇到 SystemExit 和 KeyboardInterrupt 时照样吞：

```
class Bare:
    def __enter__(self): return self
    def __exit__(self, et, ev, tb): return True

with Bare():
    raise SystemExit('injected')          # 进程没有退出

with Bare():
    raise KeyboardInterrupt('injected')   # Ctrl+C 被吃掉
```

实测两行都没有抛出，进程继续往下跑。这意味着一个写得过宽的 __exit__ 能让 Ctrl+C 失效——在长时间批处理里表现为「按了没反应」。处理办法是只对明确列出的类型返回真值，其余一律 return False。

## __enter__ 抛异常时，正文与清理段都不执行

with 语句文档有一句带条件的话：「if the __enter__() method returns without an error, then __exit__() will always be called」。反过来读就是：__enter__ 出错，__exit__ 不会被调用。

我构造了一个在 __enter__ 里直接 raise RuntimeError 的管理器，用列表记录执行轨迹，结果只有一条：

```
log = ['enter(boom)']
body 执行过吗：False；__exit__ 调用过吗：False
```

这条对资源管理有直接影响：把「打开文件」放在 __enter__、把「关闭文件」放在 __exit__，一旦打开到一半失败（权限不足、连接超时），__exit__ 根本不会来收尾。所以 __enter__ 内部必须自己管住半成品：先分配的那部分先回滚，不要指望 __exit__。

@contextmanager 写法下同一个坑更隐蔽：生成器在 yield 之前抛异常，生成器体连清理段都执行不到。我的实验里轨迹只有「前置检查失败」一条，后面的 yield 和清理语句一行都没跑。

## return 和 break 穿过 with，__exit__ 收到三个 None

如果正文里写 return 或 break 退出，__exit__ 收到的参数是 (None, None, None)，与「正常执行到块末尾」完全一样：

```
[return] __exit__ 参数：None / None / None
[break]  __exit__ 参数：None / None / None
```

官方模板里对应的是 finally: if not hit_except: exit(None, None, None)——它只区分「因异常退出」和「其他原因」，不区分「正常走完」和「提前 return」。

这会毁掉一类常见写法：把「提交事务」写在 __exit__ 里，用「没收到异常」当作成功信号。下面这段代码会把一次中途 return 当成提交：

```
def process(row):
    with Transaction():        # __exit__ 里 if et is None: commit()
        if not row: return     # 提前返回，事务照样提交
```

要区分，只能自己在正文里置标记，或者在 __exit__ 里再判一次业务状态。__exit__ 的入参没有这个信息。

## @contextmanager：异常被扔回 yield 那一行

@contextmanager 把生成器变成上下文管理器，异常是从 yield 那一行**扔回生成器内部**的，而不是在块末尾结算。所以生成器可以选择捕获、转换或者放行。我试了六种写法，结局如下：

| 生成器里的写法 | 结局 |
|---|---|
| 不写 try，直接 yield | 原对象上抛 |
| except ValueError: raise | 原对象上抛，身份不变 |
| except ValueError: pass | 异常被吞，with 之后继续 |
| except ValueError: return | 异常被吞 |
| except ValueError: yield 2 | RuntimeError: generator didn't stop after throw() |
| 一个 yield 都没有 | RuntimeError: generator didn't yield |

第二行和第三行是同一个陷阱的两面。raise 重抛的是同一个异常对象，contextlib 内部用 is 判断身份，所以原样放行；但只要生成器捕获之后**正常结束**（pass 也算），contextlib 就认定「这个异常已经被处理」，返回真值给 with。

官方文档把这个约定写得很直白：「If an exception is trapped merely in order to log it or to perform some action (rather than to suppress it entirely), the generator must reraise that exception.」记日志之后忘了重抛，是这个写法最常见的生产事故。

## 清理段自己抛异常：谁顶替谁

正常路径上最反直觉的一条：清理阶段抛出的异常会**顶替**正文的异常。手写 __exit__ 里 raise，最终逃出来的是新异常，原异常降级成 __context__：

```
最终逃出：RuntimeError: 清理段炸了
__context__ = ValueError: body boom
```

生成器写法（try: yield + finally: raise）完全一致。这本身不算问题——异常链还在，日志里能看到两段。真正的问题出在下一节。

另外，如果正文里有 return、而 __exit__ 抛了异常，返回值会被丢弃：

```
def f():
    with BoomOnExit():
        return '我要返回值'
# 实测：f() 没有返回，抛 RuntimeError: 清理失败
```

## ExitStack 的回调抛异常，会把原异常从链上抹掉

ExitStack 的回滚是后进先出，这一点好验证——先注册的两个回调，退出时逆序执行：

```
order = ['body', 'callback-2', 'callback-1']
```

正文抛异常时，回调照样全部执行，之后原始异常继续上抛，没有被吞。到这里都很规矩。

问题在回调自己失败的那一次。我用 ExitStack.callback 注册一个必抛 OSError 的回调，正文再抛 ValueError，抓到的最终异常是：

```
OSError: 回调炸了
__context__      = None
__cause__        = None
__suppress_context__ = False
```

原始 ValueError **不在链上，也不在上下文里，就是没有了**。对照手写 __exit__ 的同场景：链长 2，原异常还在 __context__。原因是 ExitStack 把正文异常先存进参数元组，回调执行时解释器并不处于「正在处理该异常」的状态，于是不会自动挂 __context__。

这个差异很贵：线上只看到「关闭连接失败」，排队、事务、解析失败的原因全丢了，排查会绕回原点。ExitStack 的回调里不要抛异常，要记日志就先记，别指望链上有前因。

顺带一个不显眼的区别：stack.push(obj) 只登记 __exit__，不会调用 __enter__；stack.enter_context(obj) 才会。我的轨迹里 push 少一次 enter，如果 obj 的初始化写在 __enter__ 里，push 进去的对象就是半成品。

## suppress 只在列出的类型上返回真值，且按 isinstance 匹配

contextlib.suppress 的 __exit__ 是「命中就 return True」，所以判定口径值得单独记：它按 isinstance 算，子类也算命中。

```
suppress(ValueError) 遇 ValueError           -> 吞掉
suppress(ValueError) 遇 KeyError             -> 逃出 KeyError
suppress((ValueError, KeyError)) 遇 KeyError -> 吞掉
suppress(Exception) 遇 SystemExit            -> 逃出 SystemExit
suppress(BaseException) 遇 SystemExit        -> 吞掉
suppress(ValueError) 遇 MyErr(子类)           -> 吞掉
```

suppress(Exception) 不吞 SystemExit，suppress(BaseException) 吞——写 suppress(BaseException) 等于给自己埋一个「Ctrl+C 无效」。

3.12 之后还有一层新行为：块里抛 ExceptionGroup 时，被 suppressed 的子异常会从组里摘掉，剩下的用 derive() 生成一个新组再抛。实测 suppress(ValueError) 遇 ExceptionGroup('批处理失败', [ValueError, KeyError])，逃出来的是 ExceptionGroup('批处理失败', [KeyError('k1')])，只剩一个子异常；整组都是 ValueError 时整组被吞。对照组：普通 try/except ValueError 对这个组**完全接不到**，异常原样逃出。

## 另外两种吞掉：finally 里的 return，和循环里的真值

try/finally 有一个与 __exit__ 同源的坑：finally 里 return 会吞掉正在传播的异常，连内层的 except 都接不到。

```
def swallow_by_finally():
    try:
        raise ValueError('没人听说过的异常')
    finally:
        return 'finally 说了算'
# 实测返回 'finally 说了算'，调用方看不到任何异常
```

更常见的是循环形态。一个返回 True 的 __exit__，会让循环里每一次失败都被吃掉，循环照常跑满：

```
done = 9；5 项里 2 项静默失败，循环跑满、没有任何报错
```

done = 9 来自 1+3+5，中间两个字符串项各抛一次 ValueError，全被吞。外部只能靠额外计数器知道有两项失败。这类代码在测试里通常有人工核对，一旦没人核对就是「导出少了几万行」。

## 七个常用上下文管理器里，只有一个会吞

把日常用的几种放在同一段测试里，对同一个 ValueError 观察结果：

| 管理器 | 遇 ValueError |
|---|---|
| open(...) | 逃出 |
| threading.Lock() | 逃出 |
| contextlib.closing(...) | 逃出 |
| contextlib.suppress(ValueError) | 吞掉 |
| contextlib.suppress(KeyError) | 逃出 |
| @contextmanager 生成的（裸 yield） | 逃出 |
| ExitStack() | 逃出 |
| sqlite3.connect(':memory:') | 逃出 |

八个里七个 return False 或 None。也就是说，标准库的默认姿势是「不插手异常」，吞异常是一个需要明确写出来的决定。自己写上下文管理器时，跟着这个默认走最安全：只在确实要吞的类型上返回真值，其余 return False。

## Troubleshooting：五条真实报错

**1. TypeError: 'OnlyEnter' object does not support the context manager protocol (missed __exit__ method)**

类里只写了 __enter__。with 在进入前会同时取 __enter__ 与 __exit__，缺一个就直接拒。补上 __exit__，哪怕只 return False。

**2. TypeError: 'OnlyExit' object does not support the context manager protocol**

反过来，只有 __exit__。注意这条消息**没有**「missed __enter__ method」后缀，两条报错的措辞不对称，grep 时别只搜一种。

**3. TypeError: BadSig.__exit__() takes 3 positional arguments but 4 were given**

__exit__ 少写了一个参数（写成 def __exit__(self, a, b)）。with 固定传 self 加三个参数，签名必须是四参。注意报错里说的「3」是含 self 的。

**4. RuntimeError: generator didn't stop after throw()**

@contextmanager 生成器收到异常后又 yield 了一次。生成器要么正常结束（吞掉），要么把异常抛出去（放行），不能再暂停。检查 except 分支里是不是还有 yield。

**5. RuntimeError: generator didn't yield**

@contextmanager 装饰的函数一次都没 yield——常见于 if False: yield 的占位分支被真的执行到。修法是保证任何路径上都恰好在 try 里 yield 一次。

## 落地清单

- __exit__ 只在要吞时 return True，其余显式 return False；不要返回非空字符串或非空列表。
- __enter__ 内部的半成品资源自己回滚，不要指望 __exit__。
- 不要把「提交 / 标记成功」只挂在「__exit__ 没收到异常」上，return 和 break 也会走到那里。
- @contextmanager 里记完日志必须 raise，否则异常就算被处理。
- ExitStack 的回调里不要抛异常；它会抹掉原始异常的整条链。
- 循环里别用返回真值的 __exit__，除非同时有外部失败计数。

## FAQ

**Q：__exit__ 返回 True，但正文里已经 return 了，还会吞吗？**

不会。非异常退出时返回值被忽略，return 的值得以保留，除非 __exit__ 自己抛异常，那时返回值被丢弃、异常上抛。

**Q：with A(), B(): 与嵌套两个 with 在异常路径上一样吗？**

一样，文档明写多项目写法等价于嵌套。差别在顺序：A 先 enter，异常时 B 先 exit 再 A。若 B 的 __exit__ 返回真值，异常在 B 就被吞掉，A 收到的是三个 None。

**Q：suppress(ValueError) 能吞掉 ValueError 的子类吗？**

能，判定走 isinstance。这和 except ValueError 的口径一致，但和「按类型完全相等」的直觉不同。

**Q：为什么 ExitStack 回调抛异常会把原异常弄丢？**

因为正文异常在 ExitStack 里只是参数元组，回调执行时解释器不处于处理该异常的状态，不会自动写入 __context__。手写 __exit__ 的 raise 发生在 except 语义之内，所以链还在。

**Q：with 能不能替代 try/finally？**

大多数场景能，而且更短。但 finally 里的 return 会吞异常，with 的 __exit__ 返回值在非异常路径上被忽略——两种写法在这些边缘行为上并不等价。

写完这些我回头看那个批量导文件的脚本，问题已经很直白了：那台机器的数据源返回逐条失败，管理器把每条失败都当成「已处理」，所以只有它「安静」。异常路径的四层判定里，任何一层被默认值接管，故障就从「崩」变成「少」。查这种 bug 不需要加日志，先读一遍那个 __exit__ 的返回值就够了。之前写过的 [Python 文件锁与跨进程互斥](https://yaohehe.github.io/2026-11-16-python-file-lock.html) 里是同一类问题——with 只保证调用，不保证语义；[pytest fixture 的六条边界](https://yaohehe.github.io/2026-12-06-pytest-fixture.html) 与 [pytest 7.4 到 8.4 的六处静默变化](https://yaohehe.github.io/2026-12-08-pytest-74-84.html) 讲的是同一件事的另一半：setup 成功不代表 teardown 里的异常会浮上来；HTTP 那一侧，[Cache-Control 与 ETag 的八个默认值](https://yaohehe.github.io/2026-11-17-http-cache-control-etag.html) 同样是「默认值接管了决定权」。
