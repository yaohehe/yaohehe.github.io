---
title: "pytest fixture 的六个边界与六种静默绿灯"
lang: zh-Hans
slug: 2026-12-06-pytest-fixture
published: 2026-12-06
html_url: https://yaohehe.github.io/2026-12-06-pytest-fixture.html
kind: technical
tags: [pytest, Python, 测试框架]
has_affiliate_links: false
---

测试报告全绿，只是说 pytest 没抓到它认为的失败。它抓不到的东西，比大多数人想的多。

我把 fixture 当成一个资源工厂来看：什么时候造、造几次、拆的时候谁先谁后、参数化之后又变成几次。这些问题在真实项目里出事的概率，远高于「怎么写 assert」。下面每一条都在本机跑过，环境是 Windows 11 10.0.26300、CPython 3.13.14、pytest 7.4.2；关键行为又在 8.4.2 上复跑了一遍（装在临时目录、用 PYTHONPATH 挂上去，不动主环境），六条结论两版一致，文末会单列。

**TL;DR**：

- fixture 是惰性建立的：第一次有测试要它才执行，session 级的也可能在第三个用例才建起来，不是一开始就建。
- 同一 scope 内只缓存一个实例；拆的顺序是建的反面，但 yield 后面的代码会先于 request.addfinalizer 注册的回调执行。
- 作用域不匹配不是警告：收集期就报 ERROR，三个 tmp_path / monkeypatch 的经典错法都在这里断掉。
- 参数化会把作用域省下的实例数重新乘回去，且 fixture 参数与 parametrize 的嵌套方向相反，-k 选不中时先怀疑这一条。
- 有六种情况 rc=0 或红灯被稀释：teardown 抛错仍计 passed、xfail 非严格、空参数集、python -O、mark 拼错、caplog 默认级别。

*一个 fixture 从被请求到被销毁的五步 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 第一个边界：fixture 在你第一次要它的时候才建立

官方文档写得很直白：fixture 在「被某个测试第一次请求」时建立，按 scope 决定何时销毁。我实际把三层都挂上日志跑了一遍，两个测试文件、三个用例，落盘顺序是这样的：

```
M+      module 级 fixture 建立
F+      function 级建立（依赖 module 级）
t1      用例一执行
F-      用例一拆
F+      用例二建立
t2      用例二执行
F-      用例二拆
S+      session 级 fixture 这时才建立
t3      用例三执行（它是第一个请求 session 的）
M-      module 边界到，module 级拆
S-      session 边界到，session 级拆
```

有两个反直觉的点。第一，session 级的 S+ 出现在第三个用例之前，不是整个会话开始时 —— 它同样是惰性的，前面两个用例没要它，它就不存在。第二，module 级的 M- 早于 session 级的 S-，说明拆的顺序严格按 scope 从窄到宽，与建立时从宽到窄正好相反。

省下的实例数是可量的。同样六个测试请求同一个 fixture，只改 scope：

| 声明方式 | fixture 函数被执行次数 |
|---|---|
| @pytest.fixture（默认 function） | 6 |
| @pytest.fixture(scope="module") | 1 |
| @pytest.fixture(scope="session") | 1 |

所以「默认就是 function 作用域」这句话的成本，是每个用例重跑一遍建连、读文件、起容器。测试从 6 个涨到 600 个时，这笔账才会显形。

## 第二个边界：拆的顺序是建的反面，但 yield 后面的代码并不最后跑

把 yield 和 request.addfinalizer 混用的时候，顺序很容易想反。我在一个 function 级 fixture 里先注册两个 finalizer，再 yield，yield 之后写一行打印：

```
@pytest.fixture
def order_fx(request):
    print("yield-setup")
    request.addfinalizer(lambda: print("finalizer-1"))
    request.addfinalizer(lambda: print("finalizer-2"))
    yield "v"
    print("yield-teardown")
```

跑出来的顺序是 yield-setup → yield-teardown → finalizer-2 → finalizer-1。也就是说，yield 后面的代码是第一个跑的收尾逻辑，两个 addfinalizer 反而排在它后面，并且是后注册先执行。

原因在实现上：yield 型 fixture 的收尾本身就是一条 finalizer，pytest 在 fixture 函数跑到 yield 之后才登记它，登记时间晚于函数体里那两次 addfinalizer 调用，所以按 LIFO 它最先执行。官方文档那句「For finalizers, the first fixture to run is last call to request.addfinalizer」说的是同一批 finalizer 之间的次序，不包含这条隐式登记。

另一个不对称值得记住：setup 阶段就抛异常的 fixture，它 yield 后面的代码一次都不会跑，但同一个用例里已经建好的其它 fixture 仍然会照常拆。文档原文也是这个口径 —— 「pytest won't try to run the teardown code after that yield fixture's yield statement」，而「for every fixture that has already run successfully for that test, pytest will still attempt to tear them down」。

## 第三个边界：作用域不匹配在建立阶段就中止，不是警告

只要宽 scope 的 fixture 依赖了窄 scope 的东西，收集期直接红。我实际撞的三条，原文如下：

```
ScopeMismatch: You tried to access the function scoped fixture fn with a session scoped request object, involved factories:
ScopeMismatch: You tried to access the function scoped fixture monkeypatch with a session scoped request object, involved factories:
ScopeMismatch: You tried to access the function scoped fixture tmp_path with a session scoped request object, involved factories:
ERROR test_scope.py::test_needs_sess - Failed: ScopeMismatch: You tried to ac...
3 errors in 0.03s
```

注意报错形态：是 ERROR 不是 FAILED，计数落在 errors 里，三个用例一个都没执行。文档的说法是「it is fine for fixtures to use broader scoped fixtures but not the other way round」—— 窄的可以要宽的，宽的不能要窄的，因为宽的活得比窄的久，它没法保证窄的在它活着的时候还在。

三条都有标准解法，不必把整个 fixture 降到 function：

| 想做的事 | 错法 | 正解 |
|---|---|---|
| 会话级准备一份临时目录 | session 级 fixture 要 tmp_path | 改用 tmp_path_factory（session 级），自己 mktemp |
| 会话级打补丁 | session 级 fixture 要 monkeypatch | 在 fixture 里自己 patch，或用 monkeypatch.context() 包住作用域 |
| 会话级复用某个 function 级对象 | session 级 fixture 依赖它 | 把它上提一层，或改成参数化后在测试里组装 |

## 第四个边界：参数化之后，作用域省下的实例数会重新乘回去

fixture 带 params 时，一个测试函数会变成 N 个用例。两个参数化 fixture 同时被请求，就是笛卡尔积。我用 a=[1,2]、b=[x,y,z] 请求同一个测试，实际执行顺序是：

```
CART 1 x     CART 1 y     CART 1 z
CART 2 x     CART 2 y     CART 2 z
```

第一个 fixture 是外层循环、变化最慢；第二个是内层、变化最快。但换成两个叠起来的 parametrize 装饰器，方向就反过来：

```
@pytest.mark.parametrize("p", ["A", "B"])
@pytest.mark.parametrize("q", [10, 20])
def test_stack(p, q): ...
```

跑出来是 A 10、B 10、A 20、B 20。贴着函数的那一个（q）成了外层循环，最上面的装饰器反而变化最快。同一套引擎，两种嵌套方向，-k 或 -m 想精确挑其中一个组合时就会莫名多跑或少跑。

顺带一个成本项：fixture 级参数化确实会重复调用。官方文档的原文是「Pytest only caches one instance of a fixture at a time, which means that when using a parametrized fixture, pytest may invoke a fixture more than once in the given scope.」实测 2 个参数 × 2 个测试 = 4 次建立；而 module 或 session 级参数化时，pytest 会按参数分组执行，让「同时活着的资源」最少：

```
SETUP p1 → 测试 A → 测试 B → TEARDOWN p1
SETUP p2 → 测试 A → 测试 B → TEARDOWN p2
```

分组是按参数值聚簇，不是按用例聚簇。这一点在跑数据库容器或端口监听时差别很大。

## 第五个边界：参数名撞车时，parametrize 静默接管

这一条最安静。我定义一个 fixture 叫 user，同时又给测试打上同名参数：

```
@pytest.fixture
def user():
    print("FIXTURE user created")
    return {"name": "from-fixture"}

@pytest.mark.parametrize("user", [{"name": "from-param"}])
def test_param_overrides_fixture(user):
    print("test sees:", user)
```

输出只有 test sees: {'name': 'from-param'}，那行 FIXTURE user created 一次都没打印 —— fixture 被完全跳过，没有警告，没有提示，测试照样全绿。

同类还有一条：给参数写默认值等于放弃注入。

```
def test_default_arg(tmp_path=None):
    print(type(tmp_path).__name__, tmp_path is not None)
```

输出 NoneType False。参数有默认值，pytest 就认为你不是在请求 fixture，tmp_path 保持 None。测试里所有基于 tmp_path 的写入都会落到 None 上，要么报错，要么被你后续的判空逻辑吞掉。

## 第六个边界：monkeypatch 的还原只在测试结束时兑现

monkeypatch 最容易被当成「随手改一下，反正会还原」。它确实会还原，但还原点固定在你这个 fixture 或测试结束之后，不是语句结束之后。我实际验证的四个行为：

```
A exists('/nope') = True   env = from_fixture      # fixture 里打了补丁
B exists('/nope') = False  env = None              # 下一个测试，已还原
delenv missing -> KeyError 'NOPE_NOT_SET'          # 删不存在的变量会抛
sep now Y → sep after undo \                       # 同属性连改两次，undo() 回原值
```

第二条是关键：跨测试污染不会发生，但同一个测试里你没法「局部」打补丁再撤回 —— 除了 monkeypatch.context()。而 delenv 默认不宽容，删一个本来不存在的环境变量会抛 KeyError，需要显式 raising=False。

同一个 monkeypatch 想在 session 级 fixture 里用，就是我上面列的 ScopeMismatch 第三条。

## 六种让绿灯不可信的默认值

下面这些我都单独跑了，共同特征是 rc 看起来还行，或者红灯被稀释成了别的计数。

**一、teardown 抛错，用例仍记 passed。** 三个用例，其中两个的 fixture 在收尾时抛 RuntimeError，一个在 setup 抛：

```
ERROR test_td.py::test_with_boom - RuntimeError: teardown exploded
ERROR test_td.py::test_after - RuntimeError: teardown exploded
ERROR test_td.py::test_setup_fail - RuntimeError: setup exploded
5 passed, 1 skipped, 3 errors in 0.19s
```

test_with_boom 同时出现在 passed 和 ERROR 里。进程退出码是 1，但任何只统计「passed 数量」的看板都会显示 5 个通过。CI 里判绿只认退出码，别认摘要行里的 passed。

**二、xfail 默认非严格，xpass 不算失败。** 一个本来预期失败的用例实际通过了，摘要写 1 xpassed in 0.02s，rc=0。加 -o xfail_strict=true 之后才变成 1 failed、rc=1。含义是「这个 bug 已经修好了」这件事，默认不会有人告诉你。

**三、空参数集，测试静默消失。** @pytest.mark.parametrize("v", []) 不会报错，只会：

```
SKIPPED [1] test_empty.py:2: got empty parameter set ['v'], function test_empty at ...
1 skipped in 0.01s
```

rc=0。数据源返回空列表的那天，这个用例就变成了一个 skip，而 skip 在大多数流水线里和通过是一个颜色。没加 -rs 的话连原因都看不到。

**四、python -O 只剥掉非测试模块的 assert。** 这点和流传的说法相反：测试模块里的 assert 被 pytest 重写过，-O 下仍然生效，我造的那个假用例照常 FAILED。真正被剥掉的是 helper 模块：

```
PytestConfigWarning: assertions not in test modules or plugins will be ignored
because assert statements are not executed by the underlying Python interpreter
(are you using python -O?)
1 passed, 1 warning in 0.01s
```

也就是说，把断言写进 helpers.py 里的校验函数，在 -O 下全部失效，测试 1 passed、rc=0，唯一痕迹是一条 Warning。

**五、mark 拼错只给 warning。** 我写了 @pytest.mark.smokee（多一个 e），跑全集得到 1 passed, 2 warnings、rc=0，警告是两条 PytestUnknownMarkWarning。真正致命的是选择阶段：pytest -m smoke 的结果是

```
3 deselected, 1 warning in 0.01s
```

rc=5（no tests were collected）。如果流水线把 rc=5 当成「没有匹配的测试，跳过」放行，这一批用例就是从来没跑过。加 --strict-markers 会让拼错的 mark 在收集期直接报错。

**六、caplog 默认只收 WARNING 及以上。** 同一个 logger 打一条 INFO、一条 WARNING，len(caplog.records) 是 1，caplog.text 里没有 INFO。原因不是 logger 配置，而是 caplog 的默认捕获级别。断言「日志里有这句话」时，INFO 级别的日志默认根本不在。

| 现象 | rc | 摘要行 | 真话 |
|---|---|---|---|
| teardown 抛错 | 1 | 5 passed, 3 errors | passed 计数包含出错的用例 |
| xfail 后 xpass | 0 | 1 xpassed | 预期失败的 bug 可能已修好 |
| 空参数集 | 0 | 1 skipped | 这个用例一次都没跑 |
| python -O 加 helper assert | 0 | 1 passed, 1 warning | 断言被解释器剥掉了 |
| mark 拼错加 -m 选择 | 5 | 3 deselected | 一个都没选中 |
| caplog 默认级别 | 1（若断言文本） | 摘要正常 | INFO 日志从未进入记录 |

## 六条结论在本机两个版本上的对拍

主环境是 pytest 7.4.2。为了确认这些不是某个版本的脾气，我把 8.4.2 装到临时目录，用 PYTHONPATH 挂上去复跑了四条关键行为：

```
7.4.2  teardown 抛错  → 2 passed, 1 skipped, 3 errors    rc=1
8.4.2  teardown 抛错  → 2 passed, 1 skipped, 3 errors    rc=1
7.4.2  xpass          → 1 xpassed                        rc=0
8.4.2  xpass          → 1 xpassed                        rc=0
7.4.2  python -O      → 1 passed, 1 warning              rc=0
8.4.2  python -O      → 1 passed, 1 warning              rc=0
7.4.2  finalizer 顺序 → yield-teardown, finalizer-2, finalizer-1
8.4.2  finalizer 顺序 → yield-teardown, finalizer-2, finalizer-1
```

两版一致。所以我不会写成「新版修了这个」，只能说这三条默认值是被长期保留的设计选择，而不是实现疏漏。

## Troubleshooting：四个能立刻复现的报错

**报错一：fixture 里直接要上层的东西，报 ScopeMismatch。**

```
ScopeMismatch: You tried to access the function scoped fixture tmp_path with a
session scoped request object, involved factories:
```

解法：换成 tmp_path_factory，或用 tmp_path_factory.mktemp("data") 自己建目录。不要靠调低 scope 来绕开，那会让你每个用例重跑一次准备。

**报错二：两个 fixture 互相依赖。**

```
E       recursive dependency involving fixture 'a' detected
ERROR test_rec.py::test_x
```

解法：把公共部分抽成第三个 fixture，两者都依赖它，而不是互相依赖。pytest 不会尝试解开这个环，直接 ERROR。

**报错三：拼错 fixture 名。**

```
E       fixture 'no_such_fixture' not found
>       available fixtures: cache, capfd, caplog, capsys, monkeypatch, request, tmp_path, ...
```

解法：先看 available fixtures 列表里有没有近似名，再确认它定义在哪个 conftest.py。子目录里的 conftest.py 只对其所在目录及以下生效，对上层无效 —— 这是「明明写了却说找不到」的最常见原因。

**报错四：摘要说 passed，收尾却红了。**

```
ERROR test_td.py::test_after - RuntimeError: teardown exploded
5 passed, 1 skipped, 3 errors in 0.19s
```

解法：把 fixture 的收尾语句放进 try/finally，或者拆成两个 fixture，让容易失败的那一步单独承担收尾。ERROR at teardown 的用例在测试体里是成功的，所以要按 ERROR 行数而不是 passed 行数判断这一批是否干净。

## 一条自查顺序：先把层级打出来，再谈为什么红

遇到「fixture 没生效」「顺序不对」这类问题，我现在的第一动作是加 --setup-show，它会把每一次 SETUP/TEARDOWN 连同 scope 字母和作用到的 fixture 一起打印：

```
SETUP    S s
    SETUP    M m (fixtures used: s)
        SETUP    F f (fixtures used: m)
        test_diag.py::test_one (fixtures used: f, m, s)
        TEARDOWN F f
```

S / M / F 就是 session、module、function，缩进是嵌套深度。看清楚谁比谁先建，绝大多数「作用域以为错了」的问题当场就没了。顺序是：先 --setup-show 看层级，再 -rs 看 skip 原因，再 --strict-markers 关掉拼写静默，最后再看 traceback。

至于 fixture 与类型标注的关系，可以顺带看 [TypedDict 的运行时真空](https://yaohehe.github.io/2026-12-02-typeddict-dict-json.html)：一个是运行时什么都不查，一个是运行时查了但只查你写下的名字。默认编码那条线在 [Python 默认编码从哪张表来](https://yaohehe.github.io/2026-11-25-encoding-python.html) 里，讲的是同一个母题 —— 不写参数时，解释器替你选了哪一项。跨进程那类「以为会互斥其实不会」的问题在 [Python 文件锁](https://yaohehe.github.io/2026-11-16-python-file-lock.html)。如果你在排查「测试绿了但服务还是错」的链路，[HTTP 消息边界](https://yaohehe.github.io/2026-12-05-http-content-length.html) 那篇里的定位顺序可以直接套用。

## FAQ

**Q：fixture 的默认 scope 到底是什么？**

function。不写 scope 就是每个测试用例建一次、拆一次。想省成本必须显式写 module 或 session，没有「自动推断」这回事。

**Q：为什么 session 级 fixture 在我第一个用例里没有执行？**

因为它惰性。pytest 只在某个测试第一次请求它时才建立。如果第一个用例不需要它，日志里当然没有它的建立记录，这不是没生效。

**Q：测试全绿但线上还是错，最该先查哪一条？**

先查 teardown 的 ERROR 行，再查 -rs 里的 skip。前者让出错的用例混进 passed，后者让用例整批消失，两者都不改变「没有红色 FAILED」这个观感。

**Q：yield 后面的清理和 addfinalizer 该用哪个？**

同一批资源用 yield 更清楚；需要在 fixture 建立过程中多次注册、且顺序敏感的收尾，用 addfinalizer。混用时记住实测顺序：yield 后面的代码先跑，然后才轮到 addfinalizer 注册的回调，并且是后注册先执行。

**Q：参数化 fixture 会不会让准备成本翻倍？**

会。fixture 级参数化时，参数有几个，fixture 就在同 scope 内被调用几次；模块级及以上会按参数聚簇执行，把同时活着的资源压到最少，但总建立次数仍然是「参数个数乘使用它的测试分组数」。

## 结语

这六条边界没有一条需要读源码才能知道，但都需要主动去问一句「它到底在哪一步发生」。测试框架给的绿灯，验证范围是「它认为的失败」；剩下的部分，要靠 --setup-show、-rs、--strict-markers 和退出码一起看。

本文不含任何联盟链接与佣金关系。文中所有命令、报错原文与计数，均为本机实测结果，可以直接复现。
