---
title: "Python lru_cache Cache Keys: Six Hits You Did Not Expect"
lang: en
slug: 2026-12-19-python-lru_cache-cache-keys-six-hits-you-did-not-e-en
published: 2026-12-19
html_url: https://yaohehe.github.io/2026-12-19-python-lru_cache-cache-keys-six-hits-you-did-not-e-en.html
kind: technical
tags: [python, lru_cache, caching]
has_affiliate_links: false
---

I tested functools.lru_cache on CPython 3.13.14, checking the official lru_cache documentation line by line against the local Lib/functools.py _make_key source. I only meant to confirm something basic — does calling twice with the same argument hit the cache? The first case broke that assumption: 1 and True are different cache keys under typed=False, while True and 1.0 are the same key. I had not misread it. The cache-key rules are far more intricate than the docs' line about "usually regard them as equivalent calls".

This article lays out six boundaries I measured where you expect a hit but get none, or expect separation but get a collision. Every number can be checked line by line in the official source, and you can reproduce it with the commands shown. This is a pure technical test — it contains no promotional or affiliate links.

*The checks an argument passes from call to cache hit · diagram drawn from this article*

*Technologies referenced · icons from Simple Icons (CC0)*

## Step one of key-making: fasttypes has only int and str

Start with the _make_key defaults in the local source — the root of every surprise below:

```
def _make_key(args, kwds, typed,
              kwd_mark = (object(),),
              fasttypes = {int, str},
              tuple=tuple, type=type, len=len):
```

Note fasttypes = {int, str} — **only two types**, not bool, not float, and not the frozenset or NoneType that some doc versions mention. The logic right after it is:

```
elif len(key) == 1 and type(key[0]) in fasttypes:
    return key[0]
return _HashedSeq(key)
```

In plain terms: **with a single argument whose type is int or str, the argument itself is the key; every other case wraps the arguments in a _HashedSeq sequence.** That is the source of the first counterintuitive result.

I measured 1, True and 1.0. In Python all three are == and all have the same hash() (1), so intuitively they should be one key. They became two entries:

| Call order | Underlying function actually ran | Final hits / misses |
|---|---|---|
| 1 → True → 1.0 | [1, True] (2 times) | hits=1, misses=2 |
| True → 1 → 1.0 | [True, 1] (2 times) | hits=1, misses=2 |
| 1.0 → True → 1 | [1.0, 1] (2 times) | hits=1, misses=2 |

The pattern is clear: 1 is an int, takes the bare key, and occupies one entry alone. True is a bool and 1.0 is a float; neither is in fasttypes, so each is wrapped as _HashedSeq((True,)) and _HashedSeq((1.0,)), and because those sequences compare equal they collide into one entry. So however you reorder the calls, the function body runs twice — True and 1.0 share, 1 is always separate.

The official docs actually plant a hint: "Some types such as str and int may be cached separately even when typed is false." My test confirms the weight of that line: int is the type cached separately, and typed=False cannot stop it from splitting away from bool and float.

## Trap 1: typed=True does not merge the three either

If typed=False splits 1 and True, does typed=True merge them? My test found the opposite direction. With typed=True, the source appends each argument's type to the key:

```
if typed:
    key += tuple(type(v) for v in args)
    if kwds:
        key += tuple(type(v) for v in kwds.values())
```

The result: all three calls to 1, True, 1.0 miss, the body runs three times, and cache_info() shows hits=0, misses=3, currsize=3. So typed=True splits the three values **into three exact entries**, not merges them. It solves "different types should not collide" — a separate mechanism from the fasttypes optimization under typed=False. Do not confuse the two.

## Trap 2: swap keyword order, get a second entry

The source contains a rare confession, naming this trap directly:

> Formerly, we sorted() the kwds before looping. The new way is *much* faster; however, it means that f(x=1, y=2) will now be treated as a distinct call from f(y=2, x=1) which will be cached separately.

I measured g(a=1, b=2) and g(b=2, a=1): the body ran once each, cache_info() was hits=0, misses=2, currsize=2. Add g(1, 2) and it becomes three entries — **positional and keyword calls do not share a cache either**.

So if one caller writes f(a=1,b=2) and another writes f(b=2,a=1), your assumed hit rate is quietly halved. Add parameters and the order combinations grow factorially; the cache bloats faster than you expect.

## Trap 3: unhashable arguments raise TypeError, and do not enter the cache

The docs are blunt: "Since a dictionary is used to cache results, the positional and keyword arguments to the function must be hashable." I tested list, dict and set arguments; all raised:

```
TypeError: unhashable type: 'list'
TypeError: unhashable type: 'dict'
TypeError: unhashable type: 'set'
```

After the three errors, cache_info() is hits=0, misses=0, currsize=0 — a failed call is not even counted as a miss, because key-making broke before the cache lookup. If you wrap a list-taking function in lru_cache, it crashes on the first call rather than "just not caching".

## Trap 4: results that raise are not cached

A common trap: assuming "called once means cached". I wrote a function that raises ValueError("boom") on 0, and called it three times:

```
call#1 -> ValueError: boom
call#2 -> ValueError: boom
call#3 -> ValueError: boom
info: CacheInfo(hits=0, misses=3, maxsize=None, currsize=0)
```

The body ran three times; misses=3 but currsize=0 — **the exception result is not cached**; only normal returns are stored. Internally, the cache increments the miss count, calls the function, and only writes to the dict on a normal return; an exception exits midway and the write never happens. For expensive functions that fail often (a network request, say), every failure costs you again.

## Trap 5: cache_clear resets the hit counters too

This is the subtlest one. cache_clear() sounds like "clear the cached values only", but my test shows it also zeroes hits and misses:

```
before clear: CacheInfo(hits=2, misses=2, maxsize=None, currsize=2)
after  clear: CacheInfo(hits=0, misses=0, maxsize=None, currsize=0)
```

If a scheduled job clears the cache periodically and you compute a hit rate from cache_info() for monitoring, the stats restart from zero each time and your alert thresholds become meaningless. Collect and accumulate the stats yourself before clearing; do not expect the decorator to preserve history.

Related: cache_info() returns hits / misses / maxsize / currsize, where currsize is the current entry count and maxsize the limit; with maxsize=None it shows None, meaning unbounded. I measured four calls with the same argument under maxsize=0: the body ran four times, misses=4, currsize=0 — effectively caching switched off, an easy "misconfigure and degrade" switch.

## Trap 6: Decimal and Fraction scalars collide, against the docs

The docs give an example claiming scalar Decimal(42) and Fraction(42) are treated as two distinct calls, while the same values inside a tuple are treated as equivalent. My measured result runs **the opposite way**.

First the premise: Decimal(42) == Fraction(42) is true and both hash() to 42. Measured scalar calls:

```
scalar(Decimal(42)) -> Decimal  hits=0 misses=1
scalar(Fraction(42)) -> Decimal  hits=1 misses=1   # hit the previous entry
underlying function called once
```

Call Fraction first and it is symmetric — the second Decimal(42) hits the Fraction entry. So **the scalars collide**. Only typed=True splits them (hits=0, misses=2). Inside a tuple, ('answer', Decimal(42)) and ('answer', Fraction(42)) collide too, which does match the docs.

My reading: the docs' "scalars separate" describes a conceptual model, while the actual 3.13.14 implementation routes a lone argument whose type is not in fasttypes through _HashedSeq uniformly, and entry equality is decided by the elements' == — so Decimal(42) and Fraction(42) collide because their values are equal. This again proves the earlier point: whenever "equality" is involved, go back to the hash plus == double check, not type intuition.

## The cache holds references: instances stay pinned

The source also says: "The cache keeps references to the arguments and return values until they age out of the cache or until the cache is cleared." I tested the weight of that with weakref: pass an instance to a cached method, drop the external reference, force GC, and the weak reference still points to a live object — **the cache pins the instance**. Only after cache_clear() and another GC does the weak reference turn to None.

When @lru_cache sits on a method, the source says "the self instance argument is included in the cache", and cache_info() is **shared at class level**: all instances use one table. I measured two instances, s1.cached(1) and s2.cached(1), producing two entries because self differs. Two consequences: instances are never released (a memory-leak risk), and the instance must be hashable or the call raises TypeError. If you must cache a method, expose a cache_clear on the class, or use functools.cached_property instead.

## Thread-safe does not mean executed once

The docs deliberately separate these: "The cache is threadsafe ... It is possible for the wrapped function to be called more than once if another thread makes an additional call before the initial call has been completed and cached." I used threading.Barrier to force two threads into the same uncached call simultaneously:

```
two threads call slow(9): [18, 18]  underlying calls: 2
info: CacheInfo(hits=0, misses=2, maxsize=None, currsize=1)
```

Both threads got the correct result 18, but the body ran twice. Internal consistency is fine (the data structure does not miscalculate), but "one argument computed once" does not hold. For functions with side effects (writing files, sending requests), that duplicate execution is real — lru_cache is not a deduplicator.

## Troubleshooting: two real errors

While working through this, two errors recurred; here are the causes and fixes.

**Error one: TypeError: unhashable type: 'list'**

Cause: you passed a mutable argument (list / dict / set) while the cache is a dict, so key-making fails. Fix: convert the mutable argument to a hashable equivalent, such as tuple(my_list) or frozenset(my_set), or use a scalar identifier of the argument (an id, a path string) instead of the whole object.

**Error two: ValueError: boom keeps recurring, misses keeps rising, currsize stays 0**

Cause: the cached function raised, and the exception result is not written to the cache (trap 4). This is not cache failure; it is by design. If you want failures cached briefly (to avoid a stampede), convert the exception into a return value inside the function (a sentinel object, say) and let the caller decide, rather than letting the exception pass through the decorator.

## Six checks before shipping

Distilling the above into usable rules:

- **Mixed argument types**: callers may pass int / bool / float and you rely on sharing a cache → normalize the type explicitly, or set typed=True and accept three separate entries.
- **Many keyword calls**: one function is called both as f(a=1,b=2) and f(b=2,a=1) → standardize the call style, or entries grow factorially.
- **Mutable arguments**: the signature takes list / dict → convert to tuple / frozenset first, or it crashes.
- **Function raises**: failures are expensive → convert the exception to a sentinel return inside the function, or every failure recomputes.
- **Hit-rate monitoring**: there is a periodic cache_clear() → collect stats before clearing; do not read the zeroed cache_info().
- **Caching a method**: note that self enters the key, instances stay pinned, sharing is class-level — and expose a cache_clear.

## FAQ

**Q: Under typed=False, are 1 and True the same key?**

A: No. I measured 1 (int, bare key) and True (bool, _HashedSeq) splitting into two entries; only True and 1.0 collide because both use sequence keys and compare equal. The root cause is the local fasttypes = {int, str} of just two types.

**Q: Why did the hit rate drop to zero after cache_clear()?**

A: It zeroes hits and misses too, not just the cached values. To keep a historical hit rate you must collect and accumulate it yourself before clearing.

**Q: Why did the function run twice even though I cached it?**

A: Two possibilities. Under typed=False, different argument forms generate different keys (like 1 vs True); or two threads hit a miss at once — the cache guarantees data consistency but not single execution, as the docs explicitly state.

**Q: Are exception results cached?**

A: No. Only normal returns are stored; an exception exits midway and currsize does not increase. To cache a failure, convert the exception into a return value.

For more "failures that do not raise" from this series, see my measured pieces on [HTTP caching: eight silent defaults in Cache-Control and ETag](https://yaohehe.github.io/2026-11-17-http-cache-control-and-etag-eight-silent-defaults-en.html) (response-header lifetime) and [isinstance passes but the call fails: the Protocol runtime trap](https://yaohehe.github.io/2026-11-29-python-protocol-isinstance-passes-the-call-fails-en.html) (the piece that mentions lru_cache plus isinstance generic dispatch going wrong); for references and byte round-trips as objects enter and leave a cache, [seven silent rewrites in a pickle round-trip](https://yaohehe.github.io/2026-12-02-python-pickle-round-trip-seven-silent-rewrites-en.html) uses the same weakref and side-by-side methods.
