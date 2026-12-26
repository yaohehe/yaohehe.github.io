---
title: "Python 3.13 tempfile 六个默认值：Windows 临时文件关不掉也删不干净"
lang: zh-Hans
slug: 2026-12-24-python-313-tempfile-windows
published: 2026-12-24
html_url: https://yaohehe.github.io/2026-12-24-python-313-tempfile-windows.html
kind: technical
tags: [Python, tempfile, Windows]
has_affiliate_links: false
---

写批处理脚本时，最让人无从下手的一类故障不是崩溃，而是「临时文件还在」：明明用了 with 语句，目录里却留着文件；或者刚拿到 fp.name 想再打开一次，就被系统拒绝。我实际测试了 CPython 3.13.14 在 Windows 11（build 26300）上的 tempfile 模块，把源码、官方文档和微软的删除语义对起来，发现这些行为几乎都不是 bug，而是六个从未在调用处显式的默认值。

本文所有数字来自我本机跑的探针脚本与三份一手资料：Python 3.13 官方 tempfile 文档、本机 CPython 的 Lib/tempfile.py（32,540 字节）、以及 Microsoft Learn 的 DeleteFileW 文档。本文中不含任何联盟推广链接，也不推荐任何付费工具；涉及的结论均可按文末方法复现。

*临时文件从命名到清理的六道默认值 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 实验环境与我实际测试的范围

测试环境是 Windows 11（10.0.26300）、CPython 3.13.14、NTFS。涉及环境变量与默认编码的子进程，我一律用 subprocess.run 传一份清掉 PYTHONUTF8、PYTHONIOENCODING、PYTHONDONTWRITEBYTECODE、TMPDIR、TEMP、TMP 的干净环境，避免宿主机预设值制造假象。

对照口径是三份一手文本：Python 官方库文档给出行为承诺，本机 tempfile.py 给出实际实现，Microsoft Learn 的 DeleteFileW 页面解释 Windows 为什么不允许在有句柄时删除。凡是文档与实现不一致的地方，我以本机实测为准并明确标出。

## 第一道默认值：临时目录只算一次，之后环境变量改了也不认

gettempdir() 的候选顺序写在源码 _candidate_tempdir_list() 里：TMPDIR、TEMP、TMP，然后才是 Windows 的 %USERPROFILE%\AppData\Local\Temp、%SYSTEMROOT%\Temp、c:\temp、c:\tmp、\temp、\tmp，最后退到当前工作目录。每个候选目录最多试 TMP_MAX = 20 次，用一个随机名创建并写入 4 字节 b'blat' 验证可写，成功即返回。

我建了三个真实存在的目录做三组干净子进程测试：同时给 TMPDIR/TEMP/TMP 时取 TMPDIR；只给 TEMP/TMP 时取 TEMP；只给 TMP 时取 TMP。把 TMPDIR 指向不存在的目录、TEMP 指向有效目录时，自动落到 TEMP。这说明它不是「读环境变量字符串」，而是「挑第一个能写的目录」。

真正的坑在缓存：_get_default_tempdir() 的注释写着 This routine should be called exactly once。我在同一个进程里先调用 gettempdir() 得到 C:\Users\xuany\AppData\Local\Temp，随后把 os.environ['TMPDIR'] 改成已存在的目录，再调 gettempdir() 和 mkstemp()，结果仍然是原来的目录；只有把全局 tempfile.tempdir 设为 None 之后，才重新扫描到新目录。文档也直说，直接改 tempdir 全局变量会影响同进程里所有其他库，推荐的做法是每次显式传 dir 参数。

还有一条类型副作用：把 tempfile.tempdir 设成 bytes（例如 b"C:\Windows\Temp"），mkstemp() 和 mkdtemp() 的返回值会一起变成 bytes，而 gettempdir() 在 3.10 以后恒返回 str。这正是文档里 warning 提到的「nasty side effect」，在多模块共用的进程里足以让字符串拼接静默失败。

## 第二道默认值：Windows 上 TemporaryFile 就是 NamedTemporaryFile

官方文档写得很清楚：在既不是 POSIX 也不是 Cygwin 的平台上，TemporaryFile 是 NamedTemporaryFile 的别名。我在本机实测 tempfile.TemporaryFile is tempfile.NamedTemporaryFile 为 True，因此它返回的包装对象有 .name 属性（str 类型），底层 .file 是 BufferedRandom，而不是 POSIX 上那种「目录项根本不创建或立刻摘掉」的匿名文件。

同机 os.O_TMPFILE 的值是 None。这意味着 Linux 上那条「文件没有名字、关掉就没了」的直觉，不能照搬到 Windows：这里每一个 TemporaryFile 都短暂地在磁盘上拥有一个可见名字，只是默认生命周期短到不容易被看见。

## 第三道默认值：delete=True 在 Windows 上等于独占删除权

NamedTemporaryFile 的签名是 delete=True 且 delete_on_close=True。我实际测试默认参数下在 with 块内执行 open(fp.name, 'rb')，得到的第一条真实报错是 PermissionError: [Errno 13] Permission denied: 'C:\Users\xuany\AppData\Local\Temp\tmpnqfw3afw'。注意这里报的是 Errno 13，不是新手常搜的 WinError 32。

原因在 Microsoft Learn 的 DeleteFileW 文档：Windows 上 DeleteFile 只是把文件「标记为关闭时删除」，最后一个句柄关闭前文件并不真正消失；此后再调用 CreateFile 打开它会失败并返回 ERROR_ACCESS_DENIED。Python 在 delete_on_close=True 时正是以带删除权限的方式打开文件，所以别的 open() 进不来。官方文档给出三条可重开的例外：delete=False、追加打开时共享删除权限（例如 os.open 加 O_TEMPORARY）、或 delete=True 但 delete_on_close=False。

我按第二条例外做了对照：默认 NamedTemporaryFile 仍打开着时，用 os.open(fp.name, os.O_RDONLY | os.O_TEMPORARY) 可以成功读出 b'abc'。退出 with 后，os.path.exists(fp.name) 为 False，自动清理确实发生。

## 第四道默认值：delete_on_close=False 把删除推迟到退出，但不管别人手里的句柄

Python 3.12 加入的 delete_on_close=False 是官方推荐的「先写完、关闭、再按名字重开」方案。我实测 fp.close() 之后文件仍在磁盘上，open(fp.name, 'rb') 读到 b'world'，退出 with 后文件被 unlink 消失。这套流程在单句柄场景下完全可用。

但它把删除动作从「创建时持有删除权」改成了「退出时调用 os.unlink」，风险随之转移：如果在 with 块里另开了一个不共享删除权限的 open() 句柄，并且在退出前没关掉，退出时的 unlink 就会撞上第二条真实报错 PermissionError: [WinError 32] 另一个程序正在使用此文件，进程无法访问。: '...tmp_yd_pwf3'。此时文件残留在磁盘上，不会自动补删。官方文档也明确写了这个条件，并补了一句：若目录本身缺少删除权限，delete_on_close=False 同样会在退出时报 PermissionError，而 delete_on_close=True 因为在创建时就申请了删除权限，会立刻失败而不是拖到退出。

换句话说，delete_on_close=False 解决的是「自己想重开」，不是「让别人同时打开」。这正是很多人把参数打开后以为 Windows 锁问题消失、结果在批处理里留下大量残留文件的原因。

## 第五道默认值：mkstemp 返回的是 fd，随机名只有 37 个字符

mkstemp() 返回 (fd, 绝对路径) 二元组，而不是文件对象；我实测在 dir 传相对路径时，返回的仍是绝对路径（mkdtemp 自 3.12 起也是）。如果只拿路径不调 os.close(fd)，这个 OS 级句柄会一直占着，在 Windows 上后续删除同路径会直接被拒。

随机名由 _RandomNameSequence 生成：字符集为小写字母、数字和下划线共 37 个字符，每次取 8 个，即 37 的 8 次方 = 3,512,479,453,921 种组合；前缀默认是 tmp，所以典型文件名长 11 字符。我连续调用 1000 次 mkstemp，得到 1000 个互不相同的名字（100% 唯一）。源码的 rng 属性还会在检测到 PID 变化时重建随机数发生器，用于 fork 后避免序列重复。

容易被忽略的是已弃用的 mktemp()：它只返回一个「此刻还不存在」的名字，不创建文件，从 2.3 起就被标记弃用，官方文档直接警告存在 TOCTOU 竞态。我实测 CPython 3.13.14 的 mktemp 源码里，那条 RuntimeWarning 已被注释掉（两行都带双井号注释前缀），调用时 warnings.catch_warnings 捕获到 0 条告警——也就是说，写错 API 时连一条提示都不会有。请一律用 mkstemp() 或 NamedTemporaryFile(delete=False)。

## 第六道默认值：SpooledTemporaryFile 的 max_size 不是缓冲区上限

SpooledTemporaryFile(max_size=5) 写入 5 字节时，_file 仍是 io.BytesIO、_rolled 为 False；写入第 6 字节后，_file 切换成 _TemporaryFileWrapper、_rolled 变为 True。判定条件是严格大于 max_size，不是大于等于。

第二条触发路径更隐蔽：只要调用 fileno()，哪怕只写了 3 字节、远低于 max_size，也会立刻 rollover 到磁盘文件并分配一个真实名字。我实测 max_size=1024 时写入 b'abc' 再调 fileno()，_rolled 为 True 且 .name 已是可用的临时文件名。这是因为 fileno() 必须交出一个 OS 级文件描述符，内存对象满足不了。对应的边界报错是：关闭后再调 fileno() 得到 ValueError: I/O operation on closed file.

## TemporaryDirectory：两道开关与一次 rmtree 重试

TemporaryDirectory 默认在退出时清理整个目录，底层走 _rmtree()，它对 PermissionError 有一套重试逻辑：重置权限、必要时递归再删一次，但若对目录根本身重复失败就放弃。

我实测了三种组合。第一，目录里有一个未关闭的 hold.bin 句柄，退出 with 时抛 WinError 32，目录与文件都留在磁盘上。第二，加上 ignore_cleanup_errors=True，异常被吞掉，但 hold.bin 仍然留在目录里——「不报错」不等于「删干净」，官方把这种行为称为 best-effort。第三，设 delete=False，目录按预期保留；重复调用 cleanup() 两次则不报错，属幂等。

结论很简单：Windows 上清理失败的根因几乎总是「还有句柄没关」或「目录权限不足」，ignore_cleanup_errors 只是让日志安静，不会替你关句柄。

## 还有两处静默类型默认值

文本模式的编码跟随 locale。在清掉 PYTHONUTF8 与 PYTHONIOENCODING 的干净子进程里，NamedTemporaryFile(mode='w') 的 .encoding 是 cp936，locale.getpreferredencoding(False) 同样是 cp936；而宿主机开着 UTF-8 模式时又是 utf-8。这与我在默认编码那篇里测到的现象同源：二进制模式 w+b 不受影响，文本模式才会被环境影响。

类型混合也有硬边界：prefix='a' 配 suffix=b'.txt' 会得到 TypeError: Can't mix bytes and non-bytes in path components.；mode='w' 同时给 buffering=0 与 encoding='utf-8' 会得到 ValueError: can't have unbuffered text I/O。两条报错都指向同一个约定：要么全程 str，要么全程 bytes；无缓冲 I/O 只接受二进制模式。

## Troubleshooting：五个真实报错与对应改法

下面五条都是本机探针原样抓下来的报错文本，按修复动作排列。

- PermissionError: [Errno 13] Permission denied: 'C:\Users\xuany\AppData\Local\Temp\tmpnqfw3afw' —— 默认 NamedTemporaryFile 打开期间试图用 open(fp.name) 重开。改法：创建时加 delete_on_close=False，并在 fp.close() 之后重开，退出 with 会自动清理；若必须让其他进程同时访问，改用 delete=False 并自己负责 os.unlink。
- PermissionError: [WinError 32] 另一个程序正在使用此文件，进程无法访问。: '...tmp_yd_pwf3' —— delete_on_close=False 场景下，额外 open() 的句柄在 with 退出前未关闭。改法：用 with open(fp.name, 'rb') 包住重开操作，保证在退出外层 with 之前释放；或让附加打开带 os.O_TEMPORARY 共享删除权限。
- PermissionError: [WinError 32] 另一个程序正在使用此文件，进程无法访问。: '...\hold.bin' —— TemporaryDirectory 清理时目录内仍有打开的文件。改法：先关闭所有持有者再退出上下文；不要靠 ignore_cleanup_errors=True 掩盖，它只会留下残留目录。
- TypeError: Can't mix bytes and non-bytes in path components. —— prefix 与 suffix 一个 str 一个 bytes。改法：两侧统一类型，或全部省略让模块按默认 template 处理。
- ValueError: can't have unbuffered text I/O —— 文本模式叠加 buffering=0。改法：去掉 buffering=0，或改用 mode='wb' 的二进制无缓冲写入。

## 按场景选一行代码

| 场景 | 正确写法 | 关键默认值 |
|---|---|---|
| 自己写、自己读，不需要名字 | with tempfile.TemporaryFile() as f: | Windows 上等于 NamedTemporaryFile |
| 写完关闭，再按名字交给别的函数 | with tempfile.NamedTemporaryFile(delete_on_close=False) as f: f.close(); open(f.name, 'rb') | 关闭不删，退出才 unlink |
| 要把路径交给子进程或另一进程 | with tempfile.NamedTemporaryFile(delete=False) as f: ... 最后 os.unlink(f.name) | 完全由调用方清理 |
| 需要原始 fd | fd, path = tempfile.mkstemp() 后 os.close(fd) | 不关 fd 会占句柄 |
| 小内容优先放内存、超阈值落盘 | with tempfile.SpooledTemporaryFile(max_size=1024) as f: | 超过阈值或 fileno() 触发 rollover |
| 批量产出多个文件 | with tempfile.TemporaryDirectory() as d: | 退出时整目录 rmtree |

## FAQ

**Q：为什么我用了 with NamedTemporaryFile() 还是拿不到文件内容？**

A：默认 delete=True 且 delete_on_close=True，在 Windows 上文件以独占删除权打开，with 块结束即消失。需要在关闭后重开时用 delete_on_close=False 并显式 fp.close()，需要跨进程传路径时用 delete=False。

**Q：delete_on_close=False 是不是就能让两个进程同时打开同一个临时文件？**

A：不是。它只推迟了本对象的删除时机；其他进程用普通 open() 打开仍不会共享删除权限，外层 with 退出时会报 WinError 32 并留下文件。共享删除权限需要 os.O_TEMPORARY 这类显式标志。

**Q：TMPDIR 设好了，为什么 tempfile 还是往 C 盘 Temp 写？**

A：gettempdir() 的结果缓存于全局 tempfile.tempdir，进程内改环境变量不会重算；确认目录存在且可写，然后设 tempfile.tempdir = None 重新探测，或更推荐直接给每个调用传 dir 参数。

**Q：mktemp() 只是拿个名字，为什么不能用？**

A：名字与创建之间有时间差，其他进程可以抢先占用同一路径（TOCTOU）。而且 CPython 3.13.14 里它的 RuntimeWarning 已被注释掉，调用不会产生任何告警；应改用 mkstemp() 或 NamedTemporaryFile(delete=False)。

## 本文的边界与延伸阅读

本文实测只覆盖 Windows 11 + CPython 3.13.14；POSIX 上的 O_TMPFILE 匿名文件、SIGKILL 后的残留、以及类 Unix 权限位行为未在本机复现，结论不外推。所有测试临时文件与目录均已清理，未留下残余。

如果你在处理相邻层的坑，可以接着看：[Windows 路径与文件名语义层](https://yaohehe.github.io/2026-11-14-windows-path-8.html)、[Python 文件锁与跨进程互斥](https://yaohehe.github.io/2026-11-16-python-file-lock.html)、[文件四个时间戳的搬运层](https://yaohehe.github.io/2026-12-12-mtime-zip-tar.html) 与 [Python 默认编码从哪张表来](https://yaohehe.github.io/2026-11-25-encoding-python.html)。
