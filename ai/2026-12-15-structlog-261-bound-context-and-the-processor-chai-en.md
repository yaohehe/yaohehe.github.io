---
title: "structlog 26.1: Bound Context and the Processor Chain"
lang: en
slug: 2026-12-15-structlog-261-bound-context-and-the-processor-chai-en
published: 2026-12-15
html_url: https://yaohehe.github.io/2026-12-15-structlog-261-bound-context-and-the-processor-chai-en.html
kind: technical
tags: [structlog, Python logging, Structured Logging]
has_affiliate_links: false
---

This is not a getting-started guide. The earlier post on [Python logging, tested: six real errors](https://yaohehe.github.io/2026-10-23-python-logging-tested-6-real-errors-and-lost-recor-en.html) answered why a record never reached the file on disk. This one moves one layer up and asks what happens to a record that is already committed to being logged: who rewrites its fields, who drops it, and why changing the configuration sometimes does nothing. I tested this on Windows 11 10.0.26300, CPython 3.13.14, and structlog 26.1.0 with ten experiment scripts and more than sixty cases. Every number and every error string below is output I actually observed, not a paraphrase of the docs. Where the docs and the implementation disagree, I flag it.

**TL;DR**: 1) The default configuration ships six processors in this order: merge_contextvars, add_log_level, StackInfoRenderer, set_exc_info, TimeStamper, ConsoleRenderer. The last one must be a renderer, and reversing the order raises TypeError. 2) A key can come from three places; call keyword arguments beat bound values, and bound values beat contextvars. merge_contextvars uses setdefault, so it only fills gaps. 3) A fresh thread sees no contextvars from the main thread unless you run it through copy_context().run; each asyncio task gets its own copy. 4) A processor that returns None mid-chain makes the next processor receive None and emits a bare null; if the last processor returns None you get ValueError. Raise DropEvent to drop a record on purpose. 5) With JSONRenderer alone, log.exception() logs boolean true for exc_info and loses the whole traceback. 6) A directly constructed ConsoleRenderer() writes ANSI codes into StringIO on Windows when colorama is installed, because its default depends on a module-level constant, not on isatty. 7) When bridging to logging, wrap_for_formatter must be the last processor, remove_processors_meta deletes only _record and _from_structlog, and a misplaced ExtraAdder leaks _logger and _name into your JSON.

*Five gates between log.info and a rendered line · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## After log.info returns, six processors run

With no configuration at all, structlog.get_config() returns six processors: merge_contextvars, add_log_level, StackInfoRenderer(), set_exc_info, TimeStamper(fmt="%Y-%m-%d %H:%M:%S", utc=False), and ConsoleRenderer(...). The same defaults also carry wrapper_class BoundLoggerFilteringAtNotset, context_class dict, logger_factory PrintLoggerFactory(), and cache_logger_on_first_use False.

| Processor | What it does | What the tests showed |
|---|---|---|
| merge_contextvars | Copies contextvars keys into event_dict | Uses setdefault, so existing keys win |
| add_log_level | Writes the level field | Overwrites a level value passed by the caller |
| StackInfoRenderer | Handles stack_info | Adds no stack field unless requested |
| set_exc_info | Writes True when method_name is exception and exc_info is unset | It does not turn the boolean into a traceback |
| TimeStamper | Writes the timestamp field | Local time, second precision, utc=False by default |
| ConsoleRenderer | Renders event_dict as terminal text | Color default depends on how you construct it |

One default line written to stdout looked like this: 2026-12-15 06:11:39 [info     ] hello                          n=1. Note that stdout was a pipe here, so no ANSI codes appeared; the reason is in the seventh section.

## Bind returns a new logger, and three sources overwrite in a fixed order

First result: bind is immutable. After base = structlog.get_logger(), b1 = base.bind(user="alice"), and b2 = b1.bind(role="admin"), each logger wrote its own line. The base line had no bound fields, b1 had only user, and b2 had user and role. The old logger is untouched, which is the opposite of stuffing keys into a shared dict.

Second: unbind and try_unbind differ. Calling unbind("nosuch") on a missing key raises KeyError: 'nosuch'; try_unbind("nosuch") returns a logger with the same two keys and no error. For per-request cleanup, the second is safer.

Third, the collision that bites most often. With user set in all three places at once, contextvars (alice), a bound logger (bound-bob), and a call keyword (call-carol), the output carried call-carol. Remove the call keyword and bound-bob wins, while a key that exists only in contextvars (keep) still comes through. The precedence is call keyword, then bound value, then contextvars. The source explains why: _process_event copies self._context, updates it with call keywords, and then merge_contextvars calls setdefault key by key. Because merging happens at call time rather than at logger creation time, a logger created before bind_contextvars still sees values bound later, and the test confirmed it.

One API is easy to misread. structlog.get_context(bound_logger) returns the internal context dict itself, not a copy; mutating it changes the logger. I changed key a to 999 in the returned dict and the next read returned 999. structlog.contextvars.get_contextvars(), by contrast, returns a copy, and editing it changes nothing.

## contextvars: one copy per execution path, not per process

The docs warn that each concurrency mechanism stores context separately and that the copies are isolated. Three paths tested:

| Path | What the child sees | Note |
|---|---|---|
| New threading.Thread after binding on the main thread | Empty dict | Threads do not inherit; main thread stays clean |
| Thread started with contextvars.copy_context().run | The main thread's values | You must copy explicitly to carry them over |
| Two tasks from asyncio.gather | Each its own request_id | Four interleaved lines, no field leaked across |

The main thread bound request_id=main-only. Inside a new thread, get_contextvars() returned {}, and its log line had no such field; the main thread's next line still carried main-only. Two asyncio tasks bound different request_id and task values, slept twice each, and produced four lines that each carried only their own values.

For temporary binding, with structlog.contextvars.bound_contextvars(req="r2", extra="x") worked inside the block and restored r1 afterwards. It also works as a decorator: the decorated function ran with job="sync", and a log line after the call had no job key. Restoring by token works too: binding a=1, binding a=99 inside, then calling reset_contextvars with the saved token brought back a=1. A quiet detail: unbind_contextvars("nope") succeeds silently on a missing key, unlike the bound logger's unbind, which raises KeyError.

For how task boundaries interact with cancellation, see [asyncio cancellation: six silent failures reproduced](https://yaohehe.github.io/2026-11-01-asyncio-cancellation-six-silent-failures-reproduce-en.html). That piece covers cleanup when tasks are cancelled; this one covers how context stays separate between tasks.

## Where the processor chain breaks: None, DropEvent, exceptions, order

| Failure mode | Observed result |
|---|---|
| A mid-chain processor returns None | The next processor receives None and JSONRenderer writes a bare null; the event vanishes |
| The last processor returns None | ValueError: Last processor didn't return an appropriate value. Valid return values are a dict, a tuple of (args, kwargs), bytes, or a str. |
| A processor raises structlog.DropEvent | That record disappears silently; the lines before and after are written |
| A processor raises an ordinary exception | The exception reaches the caller and nothing is logged |
| JSONRenderer placed before TimeStamper | TypeError: 'str' object does not support item assignment |
| ProcessorFormatter's processors end with a dict | RuntimeWarning that the last processor must return a string, and the output is Python repr, not JSON |

The first two rows belong together: both return None, yet position decides the outcome. A mid-chain None does not fail immediately because the next processor treats it as ordinary input; the return value is checked only after the loop, so the ValueError appears only when None is the final result. To drop a record conditionally, raise structlog.DropEvent rather than returning None.

As for legal final values, the source checks in this order: str, bytes, and bytearray become a single positional argument to the underlying logger; a tuple is passed through as (args, kwargs); a dict is passed as keyword arguments. For a logger like PrintLogger, which accepts only one event, that last form raises TypeError, while the ProcessorFormatter path warns and stringifies the dict. End the chain with JSONRenderer or ConsoleRenderer.

Two JSONRenderer options were also tested. By default ensure_ascii escapes non-ASCII text; with ensure_ascii=False the output carried {"a": "值", "event": "中文事件", "z": 1} verbatim. sort_keys=True sorts the keys. For picking the serializer underneath the renderer, see [JSON vs orjson vs msgspec: nine defaults tested](https://yaohehe.github.io/2026-10-28-json-vs-orjson-vs-msgspec-nine-defaults-tested-en.html), which covers the layer below this one.

## Exceptions never reach JSON: exc_info stays true

With only add_log_level and JSONRenderer configured, calling log.exception("failed") inside an except block produced {"exc_info": true, "event": "failed", "level": "error"}. The traceback is not truncated; it was never formatted. exception() puts the boolean exc_info=True into event_dict, and format_exc_info is what turns that boolean into a real stack. Adding structlog.processors.format_exc_info added an "exception" field containing the full string from Traceback (most recent call last) down to ZeroDivisionError: division by zero. I tested format_exc_info on its own: it expands the boolean without any other processor helping.

An import-location trap goes with this. The widely copied structlog.processors.set_exc_info does not exist in 26.1.0 and raises AttributeError: module 'structlog.processors' has no attribute 'set_exc_info'. The function lives under structlog.dev, and it is the fourth processor in the default chain. Reading its source, it does exactly one thing: if method_name is exception and event_dict has no exc_info, set it to True. It marks, it does not expand.

ConsoleRenderer needs no format_exc_info because it renders the traceback itself. The same ZeroDivisionError produced six lines ending in ZeroDivisionError: division by zero. For foreign records arriving from the standard library, putting format_exc_info into foreign_pre_chain yields the same "exception" string.

## Which layer drops a log level

The default wrapper_class is BoundLoggerFilteringAtNotset, with a NOTSET threshold. In the default configuration log.debug printed normally, so the default asserts no level at all. Actual filtering takes two different routes.

Route one is replacing the wrapper: wrapper_class=structlog.make_filtering_bound_logger(logging.INFO). The debug call never reached the processor chain; a counting processor recorded only info and warning. The performance docs put it as return None is hard to beat. This saves the whole chain, provided records go through the native bound logger rather than the standard library.

Route two leaves levels to logging. With LoggerFactory and the stdlib BoundLogger, a root level of INFO let logging drop debug itself, leaving two lines, info and warning. Adding structlog.stdlib.filter_by_level as the first processor filters again against the effective logger level: with a WARNING logger, info was dropped and warning kept.

filter_by_level only works with a real logging.Logger. Pairing it with PrintLoggerFactory raises AttributeError: 'PrintLogger' object has no attribute 'disabled'; likewise structlog.stdlib.add_logger_name with PrintLogger raises AttributeError: 'PrintLogger' object has no attribute 'name'. Both show up constantly in unit tests, where output is redirected to StringIO but the processors still expect logging.Logger attributes.

## Colors and timestamps: which default you get depends on how you build it

ConsoleRenderer has two different sources for its color default. Inside the default configuration it is colors=not _no_colors and (_force_colors or (_has_colors and sys.stdout.isatty())), so color requires stdout to be a real terminal. A directly constructed structlog.dev.ConsoleRenderer() defaults to the module-level _has_colors computed at import time, defined as not _IS_WINDOWS or colorama is not None. This machine has colorama 0.4.6 installed, so a hand-built ConsoleRenderer() wrote ANSI escapes even into a StringIO (the capture contained ESC[32m sequences), while colors=False produced the plain [info     ] plain k=1. The NO_COLOR environment variable turns color off in the default configuration; it is read at import time.

Timestamps are just as easy to misread. In the default configuration TimeStamper uses fmt="%Y-%m-%d %H:%M:%S" and utc=False, producing 2026-12-15 06:11:39. With fmt="iso" and utc=False it produced 2026-12-15T06:13:21.269810, microseconds but no zone. At the same instant utc=True produced 2026-12-14T22:13:21.269919Z, ending in Z and one calendar day earlier, eight hours apart. If logs are aligned across machines, set utc=True explicitly instead of trusting the host zone.

## Bridging into the standard library: three pieces, three jobs

When structlog and logging share output, the recommended bridge is ProcessorFormatter in two halves. On the structlog side the chain must end with structlog.stdlib.ProcessorFormatter.wrap_for_formatter. On the logging side a handler uses ProcessorFormatter as its formatter: its processors handle all records, while foreign_pre_chain runs only on records that did not come from structlog.

The test confirmed that boundary. Two logging.getLogger("third.party").warning calls plus two structlog.get_logger("my.svc").info calls ran the foreign pre-chain counter exactly twice; the structlog lines skipped it. Foreign records carried _record and _from_structlog: False, with the %s arguments already interpolated into the event text. structlog records carried _from_structlog: True; this run also had ExtraAdder in the shared processors, so _logger and _name showed up as well, as the next paragraph explains. With merge_contextvars in the shared chain, a request_id bound with bind_contextvars on the main thread appeared in both sides' lines; that passed.

Two field-leak details follow. ProcessorFormatter.remove_processors_meta deletes only two keys in its source: _record and _from_structlog. ExtraAdder copies LogRecord attributes that are not standard into event_dict. Put it in the shared processors instead of foreign_pre_chain and structlog's own lines gain the internal _logger and _name fields; keep it only in foreign_pre_chain and the output is clean while extra={"order_id": "o-1"} passed to logging still reaches JSON. The official example also keeps ExtraAdder in the pre-chain, so following it is enough.

## Six real errors, copied verbatim

| How it was triggered | Exact error |
|---|---|
| Last processor returns None | ValueError: Last processor didn't return an appropriate value. Valid return values are a dict, a tuple of (args, kwargs), bytes, or a str. |
| JSONRenderer before TimeStamper | TypeError: 'str' object does not support item assignment |
| Default config, log.info("x", event="dup") | TypeError: _make_filtering_bound_logger.<locals>.make_method.<locals>.meth() got multiple values for argument 'event' |
| structlog.get_logger(logger="kw-name") | TypeError: wrap_logger() got multiple values for argument 'logger' |
| filter_by_level with PrintLogger | AttributeError: 'PrintLogger' object has no attribute 'disabled' |
| add_logger_name with PrintLogger | AttributeError: 'PrintLogger' object has no attribute 'name' |
| unbind("nosuch") on a missing key | KeyError: 'nosuch' |
| structlog.processors.set_exc_info | AttributeError: module 'structlog.processors' has no attribute 'set_exc_info' |

The first two are processor-order problems. The next two are reserved argument names: event and logger are positional parameter names and cannot be passed again as keywords. The fifth and sixth come from feeding processors that expect a logging.Logger a PrintLogger. The last two are a missing key and a function in the wrong module. All of them raise synchronously at the log call, not at shutdown, which makes them easy to pin down in a single test.

The difference between raising and swallowing is worth comparing with [with and ExitStack: where an exception gets swallowed](https://yaohehe.github.io/2026-12-13-pythons-with-and-exitstack-where-exceptions-vanish-en.html), which measured that __exit__ swallows only on a truthy return. The structlog processor chain has no such swallowing path: an ordinary exception always reaches the caller, and dropping a record requires DropEvent.

## Caching and testing: two places where reconfigure does nothing

With cache_logger_on_first_use=True, a logger object freezes the configuration active at its first log call. In the test, the first line was written under config v1; after reconfiguring globally to v2, the same object still wrote v1, and only a newly fetched structlog.get_logger() used v2. The performance docs list two costs: later configure() calls do not affect cached loggers, and the cached bound logger is not picklable, so avoid it if loggers are passed through multiprocessing.

For capturing in tests, structlog.testing.capture_logs() returned [{'k': 1, 'event': 'captured', 'log_level': 'info'}] for one log call with k=1. Configured processors are disabled inside the block; pass processors=[structlog.contextvars.merge_contextvars] if you want context merging. Its docstring says it is not thread-safe, and the testing docs warn that loggers cached by cache_logger_on_first_use are unaffected by capture_logs, so turn caching off in tests.

## A configuration you can paste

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

Every choice here comes from the measurements above: merge_contextvars sits first only to fill gaps; format_exc_info alone already expands the exc_info boolean into an exception string, so set_exc_info is unnecessary; TimeStamper sets utc=True explicitly to avoid zone drift; JSONRenderer closes the chain with ensure_ascii=False so non-ASCII text stays readable. To share the format with third-party standard library packages, replace the last processor with ProcessorFormatter.wrap_for_formatter and configure ProcessorFormatter as in the eighth section.

## What this article did not test

The environment was Windows 11 10.0.26300, CPython 3.13.14, structlog 26.1.0, with colorama 0.4.6 also installed, so the color conclusion holds only for the combination Windows plus colorama. On Linux or a Windows machine without colorama, _has_colors differs; check the expression in the seventh section yourself. I did not test multiple processes writing to one PrintLogger target, serializer performance with orjson or msgspec, structlog's async queue writing, or behavior on Python 3.12 and older. Versions change, so before upgrading, print get_config() and re-read the default chain.

## FAQ

**Q: Should I use bind or bind_contextvars?**

Pick by lifetime. Fields attached to one object or one call belong in bind, which returns a new logger and leaves others alone. Request-scoped fields that follow a thread or coroutine, such as request_id, user, or a trace id, belong in bind_contextvars with merge_contextvars first in the chain. When both carry the same key, the bound value wins, which is how the docs design it.

**Q: Why does log.exception() emit "exc_info": true?**

Because exception() only puts the boolean into event_dict; format_exc_info is what expands it. Add structlog.processors.format_exc_info to a JSON chain and the exception field appears. With ConsoleRenderer you do not need it.

**Q: I enabled cache_logger_on_first_use and a test reconfigure had no effect. Why?**

A cached logger keeps the configuration from its first use; configure() cannot change it, and capture_logs() only affects uncached loggers. Set cache_logger_on_first_use to False in tests, or fetch a fresh logger per test.

**Q: Can structlog replace logging.basicConfig outright?**

The default configuration uses PrintLoggerFactory and writes to stdout without passing through logging, so it receives none of the third-party libraries' records. If you need existing handlers, levels, and third-party logs, bridge through ProcessorFormatter as in the eighth section; otherwise the two systems run separately.
