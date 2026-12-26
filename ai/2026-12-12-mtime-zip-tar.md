---
title: "mtime 跟着文件走，ZIP 与 tar 各自截断"
lang: zh-Hans
slug: 2026-12-12-mtime-zip-tar
published: 2026-12-12
html_url: https://yaohehe.github.io/2026-12-12-mtime-zip-tar.html
kind: technical
tags: [文件时间戳, ZIP, Python]
has_affiliate_links: false
---

上周我把一个 Python 服务的发布包解到新机器上，ls -l 出来全部文件的修改时间都是刚才那一分钟。增量同步脚本据此判定整棵树都变了，于是做了一次全量重建，跑了两小时。文件内容一个字节都没改。

问题不在同步脚本。它读的那个字段叫 mtime，而这个字段在「写入 → 复制 → 打包 → 解包」这条链路上，每一站剩下的精度都不一样：写入时是 100 纳秒，复制过去还是 100 纳秒，装进 ZIP 只剩 2 秒，用 Python 解包后彻底没有。同一个名字，四种东西。

我实际测试了这台机器上能跑的每一种搬运方式：shutil.copy2、shutil.copyfile、zipfile 写与解、unzip 解、tarfile 的 ustar 与 pax 两种格式、os.utime、PowerShell 改创建时间。下面所有数字都是在 Windows 11（10.0.26300）的 NTFS 分区上，用 CPython 3.13.14 现场跑出来的；源码位置给到行号，报错给到原文。

*一个 mtime 在搬运链路里剩下的精度 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 四个时间字段，第三个在 Windows 上不是你想要的

os.stat 在 Windows 上返回四个时间：st_atime（访问）、st_mtime（修改）、st_ctime、st_birthtime（创建）。Linux 出身的人看到 st_ctime 会默认它是「元数据变更时间」，因为这个名字在 Unix 上就是 inode change time。Windows 上不是。

我在这台机器上刚建一个文件，四个字段的纳秒值打印出来是这样：

```
st_atime    1797027121.0206908
st_mtime    1797027121.0206908
st_ctime    1797027121.0206908
birthtime   1797027121.0206908
```

数值一模一样，因为 st_ctime 在 Windows 上返回的就是创建时间。判断依据不看数值看类型：type(st).st_ctime.__doc__ 打印出来仍然是 time of last change，而 st_ctime_ns 与 st_birthtime_ns 在每一次测试里都完全相等（1797027122910690700）。

官方文档在 os 模块里写得很直接，3.12 的变更说明原文是：The st_ctime attribute of a stat result is deprecated on Windows. The file creation time is properly available as st_birthtime, and in the future st_ctime may be changed to return zero or the metadata change time, if available.

后果比措辞更实际：**Windows 上没有「元数据什么时候改过」这个字段**。我把文件改名、用 os.chmod 改权限，两次 st_ctime 都停在 1797027121.020 不动。想知道「这个文件上周被谁改过权限」，stat 给不出答案。

这个字段还是可写的，只是标准库不给 API。用 PowerShell 直接把创建时间改成 2019-03-04 05:06:07 之后，Python 立刻读到 birth 2019-03-04T05:06:07.000000，同时 ctime 也跟着变成它 —— 这也顺带证明了这两个字段在 Windows 上是同一份数据。

## 写、读、改名、复制：一张表看清谁动了哪个字段

同一个文件连续做六件事，每步之后立刻 os.stat，四个字段的变化如下（本机实测）：

| 动作 | atime | mtime | birthtime | st_ctime |
|---|---|---|---|---|
| 新建 | 本刻 | 本刻 | 本刻 | 本刻 |
| 读一次内容 | **变成本刻** | 不动 | 不动 | 不动 |
| 追加写入 | **变成本刻** | **变成本刻** | 不动 | 不动 |
| 改名 os.replace | 不动 | 不动 | 不动 | 不动 |
| shutil.copy2 | **变成本刻** | **保留源值** | 本刻 | 本刻 |
| shutil.copy / copyfile | 本刻 | **本刻** | 本刻 | 本刻 |

两件事值得单独说。

第一，这台机器上 atime 是真会动的。fsutil behavior query disablelastaccess 返回 2，中文提示是「托管的系统，上次访问时间更新已启用」。所以读一次文件，atime 就跳到现在 —— 很多资料里「Windows 默认不更新 atime」的说法在这台机器上不成立。

第二，copy2 那行的 atime 变成复制时刻，而不是源的 atime。这一条和文档对不上，我复现了两次，后面单独讲。

## copy2 保住了 mtime，没保住 atime

把源文件的 atime 与 mtime 都钉到 2020-01-01T08:00:00.250000，再复制：

```
src      atime=2020-01-01T08:00:00.250000  mtime=2020-01-01T08:00:00.250000
copy2    atime=2026-12-12T06:12:21.571980  mtime=2020-01-01T08:00:00.250000
copyfile atime=2026-12-12T06:12:22.673483  mtime=2026-12-12T06:12:22.673483
copy     atime=2026-12-12T06:12:23.775625  mtime=2026-12-12T06:12:23.775625
```

mtime 精确到 0.25 秒原样搬过去，连纳秒部分都没丢。atime 没有，落下的是复制那一刻。

原因不在 copystat。单独调 shutil.copystat(src, dst)，目标文件的 atime 与 mtime 都会变成 2020 那个值；os.chmod 之后 atime 也还在。差别只出在 copy2 这条路径上 —— 它先 copyfile 写内容、再 copystat 补时间，落盘顺序与 Windows 的访问记录刷新叠在一起，最终 atime 被写回当前时刻。

所以「四个时间里有几个能被搬走」的答案很干脆：只有 mtime，而且要挑对函数。shutil.copy2 与 shutil.copy 的区别不在「拷不拷内容」，就在这一个字段上。

shutil 文档本身也提醒过搬运的上限，原文：Even the higher-level file copying functions (shutil.copy(), shutil.copy2()) cannot copy all file metadata. 后面列的三种丢失（Windows 上是 owner、ACL、备用数据流）里并没有提 atime，而 atime 恰好也丢了。

## ZIP 里只存一个时间，而且是偶数秒

ZIP 的每个成员只有一格时间，就是 ZipInfo.date_time 这个六元组。写盘时它被压进 DOS 的 16 位日期 + 16 位时间字段，Lib/zipfile/__init__.py 里那两行是：

```
dosdate = (dt[0] - 1980) << 9 | dt[1] << 5 | dt[2]
dostime = dt[3] << 11 | dt[4] << 5 | (dt[5] // 2)
```

dt[5] // 2 就是秒数除以二再取整。DOS 时间字段只留 5 位存秒，存的是「秒数的一半」，所以精度是 2 秒，而且**一律向下取整**。四组实测：

| 源 mtime | 归档里的 date_time | 丢掉 |
|---|---|---|
| 06:40:01.999 | 06:40:00 | 1.999 秒 |
| 06:40:02.999 | 06:40:02 | 0.999 秒 |
| 06:40:03.000 | 06:40:02 | 1.000 秒 |
| 06:40:59.999 | 06:40:58 | 1.999 秒 |

不是四舍五入，是砍掉。最坏每次丢 1.999 秒。

这个截断会制造真正的碰撞。我做了两个文件，mtime 分别是 06:40:00.100 与 06:40:01.900，相差 1.8 秒，写进同一个 zip 之后：

```
a.txt (2026, 12, 12, 6, 40, 0)
b.txt (2026, 12, 12, 6, 40, 0)
```

两个不同的 mtime 变成同一个。凡是靠「mtime 是否相等」判断「是不是同一版」的逻辑，在 ZIP 这一层就已经失去分辨力 —— 这与 11-17 那篇里 HTTP ETag 的强度问题同构（[ETag 里装着修改时间和字节数](https://yaohehe.github.io/2026-11-17-http-cache-control-etag.html)）：字段只到秒、体积不变就撞，区别只是 ZIP 的格子更窄。

## 上下界不对称：1970 抛 ValueError，2108 抛 struct.error

ZIP 的 1980 起点是硬限制，触发的报错很友好：

```
ValueError: ZIP does not support timestamps before 1980
```

源码里对应 ZipInfo.__init__ 的一句 if date_time[0] < 1980: raise ValueError(...)，位置在 427 行附近。注意它只查下界。

上界就没人查了。把 mtime 设到 2108-06-01 再打包，报的是这个：

```
error: 'H' format requires 0 <= number <= 65535
```

struct.error，跟时间一点关系都没有。因为年份要写进 (year - 1980) << 9 再塞进 16 位无符号数，2108 减 1980 得 128，左移 9 位是 65536，正好溢出 65535 一个数。文档里那句「比 2107-12-31 更新的文件同样处理」是有前提的：strict_timestamps=False。传了才有钳位，实测返回 (2107, 12, 31, 23, 59, 59)；默认 True 时上下两个方向的报错类型都不一样。

这条对构建系统的影响很具体：镜像里把 mtime 抹成 0（1970）的构建产物，用 Python 打包会直接抛 ValueError；抹成某个未来时间的，抛的是 struct.error。两种都会让第一次遇到的人去搜错方向。

## 解包才是塌陷点：zipfile 不还原，unzip 还原

打包只是把精度从 100 纳秒压到 2 秒。解包这一步更彻底：**zipfile 根本不还原 mtime**。

同一份 zip，里面 f_in.txt 存的时间是 (2026, 12, 12, 6, 40, 2)，用两种解包器解到不同目录：

```
zipfile  解出 mtime 2026-12-12T06:13:24.458880
unzip    解出 mtime 2026-12-12T06:40:02.000000
```

zipfile 解出来的时间是解包那一刻。shutil.unpack_archive 走的是同一条路，结果一样。为什么？在 Lib/zipfile/__init__.py 里搜 utime，一次都搜不到 —— _extract_member() 只做「建目录、写字节」两件事，写完就返回，从头到尾没有 os.utime。而 unzip 会按 DOS 时间字段把 mtime 设回去，精度就是那 2 秒。

也就是说，100% 的成员文件，只要用 Python 的 zipfile.extractall() 或 shutil.unpack_archive() 解，mtime 就全部变成解包时刻。批量解 300 个文件，300 个 mtime 全落在同一秒或相邻几秒里，跟源文件的先后顺序彻底脱钩。

这就是开头那次全量重建的直接原因：不是脚本判据写错了，是判据的输入被解包器改写了。

## tar 的 pax 与 ustar：整秒、毫秒，和一个写着 0 的字段

tar 看起来更规矩，但同一份 tarfile 代码，选不同格式给不同精度。源 mtime 设成 06:40:01.999：

| 格式 | TarInfo.mtime | 解出的 mtime | 头 136 字节偏移处的原始内容 |
|---|---|---|---|
| ustar | 1797028802（int） | 06:40:01.000000 | b'15307075702\x00' |
| pax | 1797028802.999（float） | 06:40:01.999000 | b'00000000000\x00' |
| gnu | 1797028802（int） | 06:40:01.000000 | 同 ustar |

ustar 与 gnu 用的是八进制整数字段，只能到秒；pax 用扩展头存浮点，毫秒能保住。3.8 起 DEFAULT_FORMAT 已经是 PAX_FORMAT，所以默认路径反而是精度最高的那条。

但表里最后一列是个坑：pax 的主头那个位置写的是 00000000000。如果你自己按 offset 136 去解析 tar 头（不少脚本这么干），pax 归档会读出一个 0 —— 也就是 1970-01-01，而真实值在紧随其后的 pax 扩展记录里。解包器会读，你自己解析不会。

## 把 TZ 一设，ZIP 时间静默差八小时

ZIP 里存的是墙钟，不是时间戳 —— 没有时区字段，date_time 就是一个「年月日时分秒」。zipfile 在写入时用 time.localtime() 取这个墙钟，于是结果取决于进程的 TZ。同一个 mtime（1797028800 = 本地 06:40）在四种环境下写出来的 date_time：

| TZ | datetime.now() | 写进去的 date_time |
|---|---|---|
| 未设置 | 06:12 | (2026, 12, 12, **6**, 40, 0) |
| UTC | 22:12（前一日） | (2026, 12, 11, **22**, 40, 0) |
| CST-8 | 06:12 | (2026, 12, 12, **6**, 40, 0) |
| Asia/Shanghai | 22:12（前一日） | (2026, 12, 11, **22**, 40, 0) |

最后一行是这次最值钱的发现。Asia/Shanghai 是 IANA 时区名，Windows 的 C 运行时不认这种写法（它要的是 CST-8 这种 POSIX 形式），遇到不认识的 TZ 就**静默按 UTC 处理**，不报错、不警告。Dockerfile 和 CI 里写 ENV TZ=Asia/Shanghai 是很常见的做法，而在 Windows 宿主上跑 Python 打包，时间会整整齐齐差 8 小时。

差 8 小时还是「往过去」差的：本地 06:40 的文件在归档里被记成前一日 22:40。解包之后如果又用 mtime 判新旧，一堆文件会显示成「比现在早 8 小时」，这类偏差不会触发任何异常，只会让增量逻辑做出错误判断。

## 精度阶梯：100 纳秒、1 秒、2 秒、没有

把上面所有实测收成一张表，就是这条链路上每一站剩下的东西：

| 层 | 精度 | 实测依据 |
|---|---|---|
| NTFS 时间戳 | 100 纳秒 | 写 …123456789 读回 …123456700，丢 89 纳秒 |
| Python st_mtime_ns | 无损 | 同上，整数值原样返回 |
| Python st_mtime（float） | 约 100 纳秒级误差 | int(st.st_mtime * 1e9) 与 st_mtime_ns 差 68 纳秒 |
| tar pax | 1 毫秒级 | 1797028802.999 原样往返 |
| tar ustar / gnu | 1 秒（截断） | …01.999 变 …01.000 |
| ZIP | 2 秒（向下取整到偶数秒） | …01.999 变 …00 |
| zipfile 解包 | 无 | mtime 一律变成解包时刻 |

两个细节别漏。NTFS 的 100 纳秒是硬粒度，写 …000000001 会读回 …000000000；而 st_mtime 这个 float 字段本身也不够精确 —— 2026 年的 epoch 秒已经在 17.9 亿的量级，双精度浮点在这个量级上的间隔约 2.4×10⁻⁷ 秒，实测一次采样差 68 纳秒。要比较时间就用 st_mtime_ns，别用 st_mtime。

顺带一个显示层的事实：ls -l 默认只给 mtime，而且只到分钟（本机输出 Jan 1 2020）；ls -l --time-style=full-iso 才给到纳秒（2020-01-01 08:00:00.000000000 +0800）。四个字段里，命令行默认只让你看见一个。

## 谁在拿 mtime 当版本号

这条链路上真正要紧的不是字段本身，是有多少东西把它当成了「版本」。我这台机器上至少三个：

- **字节码缓存**。CPython 的 pyc 头里存的是 int(st.mtime) 加源码字节数，同一秒内改完、字节数不变，缓存就认不出来。这条我在 [Python 模块导入的八个陷阱](https://yaohehe.github.io/2026-11-13-python-import-8.html) 里做过完整复现。
- **静态站的 ETag**。这个站自己的 ETag 是 hex(mtime)-hex(size)，字段只到秒。这条写在 [HTTP 缓存那一篇](https://yaohehe.github.io/2026-11-17-http-cache-control-etag.html) 里。
- **增量部署与同步**。rsync -t、make、以及各种手写的「比 mtime 决定要不要重传」的脚本。

这三者的共同点是：强度完全取决于 mtime 在搬运中被保留到什么程度。同一条 copy2 复制过去的文件，三个判据都成立；同一批走过 zipfile 解包的文件，三个判据同时失去意义 —— 因为 mtime 全被改写成解包时刻，而且彼此之间只差几毫秒。

再叠一层历史包袱：Windows 的 FAT/exFAT 时间精度也是 2 秒（DOS 时间字段同源），从 U 盘拷过来的文件时间本来就被砍过一刀。这一点我没有实测（本机没有可写的 FAT 分区），只按 ZIP 那条同源证据推断，不当结论用。时区这一侧的坑另有一篇，[夏令时与时间戳的六个静默错误](https://yaohehe.github.io/2026-11-06-python-zoneinfo-dst-6.html) 讲的是同一批数字在比较与换算上的失效。

## 五分钟核对清单

如果 mtime 在你的系统里承担判据作用，下面五条按顺序做一遍，能把上面这些坑全部堵住。

- 搬运要保时间，用 shutil.copy2，别用 copyfile / copy；后者连 mtime 都不保。
- 解 ZIP 不要用 zipfile.extractall()：要么改用 unzip，要么解完自己补一遍 os.utime，时间从 ZipInfo.date_time 转回来。
- 比较时间一律用 st_mtime_ns，不要用 st_mtime 这个 float，也不要只比到秒。
- 打包机的 TZ 用 UTC 或 CST-8 这种 POSIX 形式，别用 Asia/Shanghai；宁可统一 UTC，也不要让不同宿主写出不同墙钟。
- 打包前检查有没有 1970 或几十年后的 mtime：前者抛 ValueError，后者抛 struct.error，两个报错都指向不了「时间」这个词。

## Troubleshooting：三条真实报错与修法

**报错一**：ValueError: ZIP does not support timestamps before 1980

现象：批量打包构建产物时，第一次碰到的文件就整批失败。原因是有文件 mtime 被抹成了 0（1970-01-01），Docker 构建层、touch -d @0、某些解包工具都会这么干。修法两条：给 zipfile.ZipFile(..., strict_timestamps=False)，它会把这个成员钳到 1980-01-01；或者打包前统一 os.utime 成同一个时间。

**报错二**：error: 'H' format requires 0 <= number <= 65535

现象：mtime 被设成 2108 年，报错看起来跟压缩、跟 struct 有关，翻遍文档也找不到「时间」。原因是 ZIP 的年份字段只有 7 位、以 1980 为基准，2108 减 1980 得 128，左移 9 位溢出。修法：同样用 strict_timestamps=False（钳到 2107-12-31 23:59:59），或校正源时间。

**报错三**（3.13 起）：

```
DeprecationWarning: Python 3.14 will, by default, filter extracted tar archives
and reject files or modify their metadata. Use the filter argument to control this behavior.
```

现象：tarfile.extractall() 不传 filter 就警告。修法：显式写 filter="data"。注意 data 过滤器管的是路径与所有者，**不管 mtime** —— 我实测过，加了 filter 之后 mtime 照样按格式精度还原，所以这条警告跟时间无关，但会盖住真正的 tar 时间问题。

## 本文的边界

以上全部是 Windows 11（10.0.26300）+ NTFS + CPython 3.13.14 的实测。以下都没有测，不当结论用：Linux 与 macOS 上 st_ctime 是真正的 change time、st_birthtime 在 Linux 上根本不存在；FAT/exFAT 的 2 秒粒度只按 ZIP 同源字段推断；SMB 网络盘、只读挂载、容器 overlayfs 上的行为没测；ZIP64 与 0x5455 扩展时间字段（有些工具会额外写一份 Unix 时间绕开 2 秒限制）在我这份实测里没有出现，zipfile 也不读它。

本文不含任何联盟推广链接，所有数字均来自本机实测与官方文档。

一句话收口：文件的四个时间里，只有 mtime 被当成了「版本」，而它在每一种搬运里剩下的精度都不同。判据的强度不会超过它读到的那个数字的强度。
