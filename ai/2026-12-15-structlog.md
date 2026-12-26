---
title: "structlog 实测：上下文绑定与处理器链的七个扣位"
lang: zh-Hans
slug: 2026-12-15-structlog
published: 2026-12-15
html_url: https://yaohehe.github.io/2026-12-15-structlog.html
kind: technical
tags: [structlog, Python日志, 结构化日志]
has_affiliate_links: false
---

先说清这篇写的是哪一层。10 月 23 日那篇 [Python logging 实测：多进程丢日志、重复输出与六个真实报错](https://yaohehe.github.io/2026-10-23-python-logging-6.html) 回答的是「日志为什么没写进磁盘文件、为什么只剩这么点」；本篇换到 structlog 这一层，回答的是「一条已经决定要写的日志，从调用 log.info 到落成一行字节，中间被谁改过、被谁吞过，为什么改了配置却没生效」。我实际测试了十个实验脚本、六十多组用例，环境是 CPython 3.13.14、Windows 11 10.0.26300、structlog 26.1.0，下面每个数字和每条报错都是实测输出，不是文档转述；遇到文档与实现不一致的地方会单独标出来。

**TL;DR**：① 默认配置自带六个处理器，顺序是 merge_contextvars、add_log_level、StackInfoRenderer、set_exc_info、TimeStamper、ConsoleRenderer，最后一个必须是渲染器，顺序颠倒会直接抛 TypeError。② 同一个键有三个来源：调用时传的参数优先于 bind 绑定，bind 绑定优先于 contextvars；merge_contextvars 用 setdefault 合并，只补缺不覆盖。③ 新开的线程读不到主线程的 contextvars，要靠 copy_context().run 才带得过去；asyncio 里每个任务各拿一份，互不串。④ 处理器返回 None 时，中间层会让下一道收到 None 并最终写出一个孤零零的 null，最后一层返回 None 则抛 ValueError；想静默丢弃一条日志要抛 DropEvent。⑤ 只挂 JSONRenderer 时 log.exception() 写出来的 exc_info 是布尔值 true，堆栈整段丢失，要加 format_exc_info。⑥ 只在「直接构造 ConsoleRenderer()」时，Windows 上装了 colorama 就会把 ANSI 颜色写进文件；默认配置会看 stdout 是不是终端。⑦ 接标准库时 wrap_for_formatter 必须是链尾，remove_processors_meta 只删 _record 与 _from_structlog，ExtraAdder 放错位置会把 _logger 和 _name 漏进业务日志。

*一条日志在 structlog 里的五道关口 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 一条日志离开 log.info 之后，先过六个处理器

什么都不配置时，structlog.get_config() 给出的 processors 是六道：merge_contextvars、add_log_level、StackInfoRenderer()、set_exc_info、TimeStamper(fmt="%Y-%m-%d %H:%M:%S", utc=False)、ConsoleRenderer(...)。同一份默认值里还有三个容易被忽略的项：wrapper_class 是 BoundLoggerFilteringAtNotset，context_class 是 dict，logger_factory 是 PrintLoggerFactory()，cache_logger_on_first_use 是 False。

| 处理器 | 它做什么 | 实测里值得注意的点 |
|---|---|---|
| merge_contextvars | 把 contextvars 里的键补进 event_dict | 源码用 setdefault，已有键不会被覆盖 |
| add_log_level | 写入 level 字段 | 会覆盖调用方自己传的同名 level |
| StackInfoRenderer | 处理 stack_info | 不传就不产生 stack 字段 |
| set_exc_info | method_name 为 exception 且未设 exc_info 时写入 True | 它不负责把布尔值变成堆栈 |
| TimeStamper | 写 timestamp 字段 | 默认本地时间、秒级格式，utc=False |
| ConsoleRenderer | 把 event_dict 渲染成终端文本 | 默认是否上色，取决于渲染器的构造路径 |

默认配置往 stdout 写一行，长这样：2026-12-15 06:11:39 [info     ] hello                          n=1。注意这是 stdout 不是终端时捕获到的结果，没有 ANSI 转义；原因在第七节。

## 绑定不复制：bind 返回新对象，三个来源按固定顺序覆盖

第一条实测结论是 bind 不可变。base = structlog.get_logger() 之后，b1 = base.bind(user="alice")、b2 = b1.bind(role="admin")，分别打一条日志：base 那条没有任何绑定字段，b1 只有 user，b2 有 user 和 role。旧对象不会被就地改写，这一点和「往一个共享字典里塞字段」的直觉相反。

第二条是 unbind 与 try_unbind 的差别。对不存在的键调 unbind("nosuch")，抛 KeyError: 'nosuch'；try_unbind("nosuch") 不报错，返回的 logger 上下文键仍是原来那两个。线上按请求维度解绑时，后者更安全。

第三条最常踩：同一个键出现在三个地方时，谁说了算。实测把 user 同时放进 contextvars（alice）、绑到 logger 上（bound-bob）、再在调用时传一次（call-carol），输出是 call-carol；去掉调用参数后输出是 bound-bob，同时 contextvars 里独有的 keep 字段仍然在。也就是说优先级从高到低是「调用参数、bind 绑定、contextvars」。机制在源码里写得很直白：_process_event 先复制 self._context，再用调用参数 update，然后交给 merge_contextvars，而后者逐个键 setdefault。因为合并发生在调用那一刻而不是创建 logger 那一刻，先建好的 logger 再绑定 contextvars 也能看到后绑的值，实测确实如此。

还有一个容易误判的接口：structlog.get_context(bound_logger) 返回的是内部那个上下文字典本身，不是副本，改它等于改 logger 的绑定字段（实测把返回字典里的 a 改成 999 后，再取一次上下文得到的就是 999）；而 structlog.contextvars.get_contextvars() 返回的是副本，改它不影响任何日志。

## contextvars 在三条并发路径上各有一份

官方文档明确提醒，不同并发方式的上下文存储机制不同，彼此隔离。实测三条路径的结果：

| 场景 | 子执行体读到的 contextvars | 说明 |
|---|---|---|
| 主线程绑定后新开 threading.Thread | 空字典 | 线程不继承，主线程的字段也不会被污染 |
| 用 contextvars.copy_context().run 起线程 | 主线程那一份 | 想带过去必须显式拷 |
| asyncio.gather 起两个任务 | 各拿各的 request_id | A、B 交替输出四条，字段全程不串 |

测试里主线程绑了 request_id=main-only，新线程里 get_contextvars() 返回 {}，打出的日志不带该字段；主线程后续那条仍然带 main-only。asyncio 的两个任务各自 bind_contextvars 不同的 request_id 和 task 名，各睡两次后输出四条，每条都只带自己的值。

临时绑定用 with structlog.contextvars.bound_contextvars(req="r2", extra="x")：块内输出 req 为 r2 并带 extra，出了块回到 r1。它也能当装饰器用，被装饰函数执行时带 job="sync"，函数返回后再打日志就没有了。Token 复位则是 bind_contextvars 返回的 token 配 reset_contextvars：先绑 a=1，内层再绑 a=99，复位后回到 1。还有一个不报错的小细节：unbind_contextvars("nope") 对不存在的键默默成功，和 bound logger 的 unbind 抛 KeyError 不一样。

这段语境和异步任务的关系，可以参考 [asyncio 取消：六个静默失败复现](https://yaohehe.github.io/2026-11-01-asyncio.html) 里任务边界那部分；那边讲任务被取消时的清理，这边讲任务之间上下文怎么各算各的。

## 处理器链断在哪里：None、DropEvent、异常、顺序

| 断法 | 实测结果 |
|---|---|
| 中间某道处理器 return None | 下一道收到 None，JSONRenderer 输出一个孤零零的 null，事件消失 |
| 最后一道处理器 return None | ValueError: Last processor didn't return an appropriate value. Valid return values are a dict, a tuple of (args, kwargs), bytes, or a str. |
| 某道处理器抛 structlog.DropEvent | 该条静默消失，前后两条正常输出 |
| 某道处理器抛普通异常 | 异常直接抛回调用方，这条日志什么都没写出 |
| JSONRenderer 写在 TimeStamper 前面 | TypeError: 'str' object does not support item assignment |
| ProcessorFormatter 的 processors 末尾返回 dict | 发 RuntimeWarning，说明最后一道必须返回字符串，输出是 Python 的 repr 而不是 JSON |

前两行值得放在一起看：都是 return None，位置不同结局完全不同。中间层返回 None 之所以不立刻报错，是因为下一道只把它当普通输入；真正检查返回值的是循环结束之后那一步，所以只有当 None 落到最后一道时才会看到那条 ValueError。想按条件丢弃日志，正确姿势是 raise structlog.DropEvent，不是 return None。

最后一道返回什么才算合法，源码里的检查顺序是：str、bytes、bytearray 会变成单个位置参数交给底层 logger；tuple 当作 (args, kwargs) 直接透传；dict 会被当成关键字参数调用底层 logger，对 PrintLogger 这种只收一个 event 的 logger 会报 TypeError，而 ProcessorFormatter 那条路会发 RuntimeWarning 并把 dict 转成字符串。推荐永远让 JSONRenderer 或 ConsoleRenderer 收尾。

JSONRenderer 的两个常用参数也顺手测了：默认 ensure_ascii 会把中文转义，传 ensure_ascii=False 后 {"a": "值", "event": "中文事件", "z": 1} 原样输出；sort_keys=True 会按键名排序。序列化器的选型可以看 [JSON、orjson、msgspec 九个默认值实测](https://yaohehe.github.io/2026-10-28-python-json-json-orjson-msgspec.html)，那是渲染器下面另一层的事。

## 异常进不了 JSON：exc_info 只剩一个 true

只配 add_log_level 和 JSONRenderer 两道的配置下，我在 except 块里调 log.exception("failed")，输出是 {"exc_info": true, "event": "failed", "level": "error"}。堆栈没有出现，也不是被截断，而是根本没有被格式化：exception() 把 exc_info=True 这个布尔值放进了 event_dict，而负责把它换成真实堆栈的是 format_exc_info。加上 structlog.processors.format_exc_info 之后，同样代码输出里多出 "exception" 字段，内容是从 Traceback (most recent call last) 开始、到 ZeroDivisionError: division by zero 结束的完整字符串。我单独测了 format_exc_info，它不需要别的处理器配合就能把布尔值展开。

顺带踩了一个导入位置的坑：网上常见写法 structlog.processors.set_exc_info，在 26.1.0 里会报 AttributeError: module 'structlog.processors' has no attribute 'set_exc_info'。这个函数实际在 structlog.dev 下，默认配置链里第四道就是它。读源码可以看到它只做一件事：method_name 是 exception 且 event_dict 还没有 exc_info 时，写入 True。也就是说它负责「补一个标记」，不负责「展开堆栈」，两者别混。

用 ConsoleRenderer 时不用加 format_exc_info，它自己渲染堆栈：同一个 ZeroDivisionError 实测输出 6 行，最后一行是 ZeroDivisionError: division by zero，整段都带在日志里。标准库那边过来的外来记录，把 format_exc_info 放进 foreign_pre_chain 也能得到同样的 "exception" 字符串。

## 日志级别在哪一层被拦

默认的 wrapper_class 叫 BoundLoggerFilteringAtNotset，门槛是 NOTSET，实测默认配置下 log.debug 照样打印，也就是说默认不断言任何级别。要真的过滤，有两条完全不同的路。

第一条是换 wrapper：wrapper_class=structlog.make_filtering_bound_logger(logging.INFO)。实测 debug 那一下处理器链根本没被调用，计数器只记录到 info 和 warning 两次；官方性能文档的说法是「return None 几乎无法被击败」。这条路省掉了整条链的开销，前提是日志要交给原生 bound logger 而不是标准库。

第二条是交给标准库的 logger 级别。用 LoggerFactory 配 stdlib BoundLogger，root 级别设为 INFO，debug 那一条被 logging 自己丢掉，实测只剩 info 与 warning 两行。这时再加 structlog.stdlib.filter_by_level 作为第一道处理器会按真实 logger 的有效级别再拦一次，实测 WARNING 级别下 info 被丢、warning 保留。

但 filter_by_level 只能配真实的 logging.Logger。把它和 PrintLoggerFactory 放一起会得到 AttributeError: 'PrintLogger' object has no attribute 'disabled'；同理，structlog.stdlib.add_logger_name 配 PrintLogger 会得到 AttributeError: 'PrintLogger' object has no attribute 'name'。这两个报错在本地测试里特别常见，因为测试往往把输出换成 StringIO，却忘了处理器还依赖 logging.Logger 的属性。

## 颜色与时间戳：默认值从哪条路来

ConsoleRenderer 的上色默认值有两条来源，结果不一样。默认配置里它写成 colors=not _no_colors and (_force_colors or (_has_colors and sys.stdout.isatty()))，也就是说要 stdout 真的是终端才上色；而直接写 structlog.dev.ConsoleRenderer() 时，默认参数是模块导入时算好的 _has_colors，定义是 not _IS_WINDOWS or colorama is not None。这台机器上装了 colorama 0.4.6，所以即使把 PrintLogger 定向到 StringIO，手写 ConsoleRenderer() 的输出里仍带 ANSI 转义（实测捕获到 [ 后跟 ESC[32m 这样的序列）；显式传 colors=False 才是干净的 [info     ] plain k=1。设置环境变量 NO_COLOR 也会关掉默认配置里的颜色，它在导入时读取。

时间戳的默认口径同样容易顺手写错。TimeStamper 在默认配置里是 fmt="%Y-%m-%d %H:%M:%S"、utc=False，输出 2026-12-15 06:11:39；换成 fmt="iso" 后本地时间输出 2026-12-15T06:13:21.269810，带微秒但不带时区；同一时刻 utc=True 输出 2026-12-14T22:13:21.269919Z，末尾有 Z，日期还退了一天，两边正好差 8 小时。日志要跨机器对齐，建议显式写 utc=True，别依赖服务器时区。

## 接进标准库：三段各管一段

structlog 和 logging 混用时，官方推荐的接法是 ProcessorFormatter，分两半：structlog 侧的处理器链必须以 structlog.stdlib.ProcessorFormatter.wrap_for_formatter 结尾；logging 侧把 ProcessorFormatter 设成 handler 的 formatter，它的 processors 负责所有记录，foreign_pre_chain 只跑非 structlog 来源的记录。

实测印证了 foreign_pre_chain 的边界：两条 logging.getLogger("third.party").warning 加两条 structlog.get_logger("my.svc").info，计数器显示外来预处理只跑了 2 次，structlog 那两条不经过它。外来记录的 event_dict 里带着 _record 与 _from_structlog: False，事件文本已经把 %s 参数拼好了；structlog 来源的记录里 _from_structlog 是 True；这一组把 ExtraAdder 放进了共享 processors，所以还能看到 _logger 和 _name，下一段讲这两个键从哪来。在共享链里放 merge_contextvars 后，主线程 bind_contextvars 的 request_id 会同时出现在两端日志上，这条实测通过。

接下来是两个关于字段泄漏的细节。ProcessorFormatter.remove_processors_meta 的源码只删两个键：_record 和 _from_structlog。ExtraAdder 会把 LogRecord 上除标准属性外的字段搬进 event_dict：把它放在共享 processors 里（而不是 foreign_pre_chain 里），structlog 自己打出的行会多出 _logger 与 _name 两个内部字段；只放在 foreign_pre_chain 里时，输出干净，同时 logging 调用里传的 extra={"order_id": "o-1"} 照样能进 JSON。官方示例也是把 ExtraAdder 放在 foreign_pre_chain 里的，这一点照抄即可。

## 六个真实报错，原文照抄

| 触发方式 | 报错原文 |
|---|---|
| 链尾处理器 return None | ValueError: Last processor didn't return an appropriate value. Valid return values are a dict, a tuple of (args, kwargs), bytes, or a str. |
| JSONRenderer 放在 TimeStamper 前面 | TypeError: 'str' object does not support item assignment |
| 默认配置下 log.info("x", event="dup") | TypeError: _make_filtering_bound_logger.<locals>.make_method.<locals>.meth() got multiple values for argument 'event' |
| structlog.get_logger(logger="kw-name") | TypeError: wrap_logger() got multiple values for argument 'logger' |
| filter_by_level 配 PrintLogger | AttributeError: 'PrintLogger' object has no attribute 'disabled' |
| add_logger_name 配 PrintLogger | AttributeError: 'PrintLogger' object has no attribute 'name' |
| 对不存在的键 unbind("nosuch") | KeyError: 'nosuch' |
| 写 structlog.processors.set_exc_info | AttributeError: module 'structlog.processors' has no attribute 'set_exc_info' |

前两条是处理器链顺序问题，第三四条是保留参数名冲突（event、logger 都是位置参数名，不能再当关键字传），第五六条是把依赖 logging.Logger 的处理器接进 PrintLogger，最后两条分别是键不存在和函数放错模块。这些异常都在调用日志的那一刻同步抛出，不会等到程序退出才出现，所以在单测里很容易定位。

处理器抛异常这一点和 with 语句吞异常的逻辑可以对照着看：[with 与 ExitStack：异常在哪一步被吞掉](https://yaohehe.github.io/2026-12-13-python-with-exitstack.html) 测的是 __exit__ 返回真值才吞异常；structlog 的处理器链没有这种吞异常的口子，普通异常一律抛回调用方，想丢弃只能抛 DropEvent。

## 缓存与测试：改配置不生效的两个场合

打开 cache_logger_on_first_use=True 之后，同一个 logger 对象在第一次打日志时把当时的配置固化下来。实测先用配置 v1 打第一条，再把全局配置换成 v2，同一个对象打第二条仍是 v1，只有重新 structlog.get_logger() 拿到的新对象才用 v2。官方性能文档写了两条代价：之后再调 configure() 对已缓存的 logger 无效；缓存的 bound logger 不能 pickle，要用 multiprocessing 传 logger 时不建议开。

测试里抓日志用 structlog.testing.capture_logs()：实测 with capture_logs() as logs 里面打一条带 k=1 的日志，logs 得到 [{'k': 1, 'event': 'captured', 'log_level': 'info'}]，配置里的处理器在这个块内被全部关掉；需要上下文合并时，可以传 processors=[structlog.contextvars.merge_contextvars]。它的源码注释写明这不是线程安全的，官方测试文档也提醒：开了 cache_logger_on_first_use 时已缓存的 logger 不受 capture_logs 影响，测试环境建议关掉缓存。

## 一份可以直接抄的配置

```
import logging
import structlog

structlog.configure(
    processors=[
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.format_exc_info,
        structlog.processors.TimeStamper(fmt="iso", utc=True),
        structlog.processors.JSONRenderer(ensure_ascii=False),
    ],
    wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
    logger_factory=structlog.PrintLoggerFactory(),
    cache_logger_on_first_use=True,
)
```

这份配置的要点都来自上面的实测：merge_contextvars 放第一道只为补缺；format_exc_info 已实测能单独把 exc_info 布尔值展开成 exception 字符串，所以不需要再加 set_exc_info；TimeStamper 显式 utc=True 避开时区差；JSONRenderer 收尾，ensure_ascii=False 让中文直接可读。如果要和第三方标准库包共用输出格式，把最后一道换成 ProcessorFormatter.wrap_for_formatter，按第八节配 ProcessorFormatter 即可。

## 本文没测到的部分

本轮实测环境是 Windows 11 10.0.26300、CPython 3.13.14、structlog 26.1.0，机器上另装了 colorama 0.4.6，所以上色默认值的结论只对「Windows 且装了 colorama」这一种组合成立；Linux 或未装 colorama 的 Windows 上 _has_colors 的取值会不同，请按第七节那段表达式自行核。没有测多进程同时写同一个 PrintLogger 目标、orjson 或 msgspec 当序列化器时的性能差、structlog 的异步队列写入，以及 3.12 及更早版本的差异。版本号会变，升级前建议用 get_config() 把当前默认链打出来核一遍。

## 常见问题

**Q：bind 和 bind_contextvars 到底该用哪个？**

按生命周期选。跟着某个对象或一次调用走的字段用 bind，它返回新 logger、不影响别人；跟着线程或当前协程走的请求级字段（request_id、用户、链路追踪号）用 bind_contextvars，并在处理器链第一道放 merge_contextvars。两者同名时 bound 赢，文档也是这么设计的。

**Q：为什么 log.exception() 写出来是 "exc_info": true？**

因为 exception() 只把布尔值放进 event_dict，把它展开成堆栈的是 format_exc_info。JSON 输出链路里加上 structlog.processors.format_exc_info 就会多出 exception 字段；用 ConsoleRenderer 则不需要。

**Q：用了 cache_logger_on_first_use 后，测试里换了配置为什么没生效？**

已缓存的 logger 固化了第一次使用时的配置，configure() 改不动它，capture_logs() 也只对未缓存的 logger 有效。测试配置里把 cache_logger_on_first_use 设为 False，或每轮测试重新取 logger。

**Q：structlog 能直接顶替 logging.basicConfig 吗？**

默认配置下它走 PrintLoggerFactory，写 stdout，不经过 logging，第三方库的日志它一份也收不到。要用标准库现有的 handler、级别和第三方库日志，就按第八节接 ProcessorFormatter；否则两套各走各的。
