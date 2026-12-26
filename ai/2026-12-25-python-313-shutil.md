---
title: "Python 3.13 shutil 复制目录树：八个静默漏项与五个真实报错"
lang: zh-Hans
slug: 2026-12-25-python-313-shutil
published: 2026-12-25
html_url: https://yaohehe.github.io/2026-12-25-python-313-shutil.html
kind: technical
tags: [Python, shutil, Windows]
has_affiliate_links: false
---

**TL;DR**：shutil.copytree 不是同步命令，也不是备份命令。我实际测试 CPython 3.13.14 与 Windows 11 build 26300 后确认八个容易静默出错的点：dirs_exist_ok=True 只合并覆盖、不删除目标多余文件；copy_function 换成 copy 或 copyfile 会丢纳秒级时间戳与 NTFS 备用数据流；Windows 目录联接点在 symlinks=True 下照样被递归；官方文档「Windows 不复制备用数据流」的警告与本机 copy2 实测相反；shutil.Error 抛出时部分文件已经落盘；rmtree 静默吞掉 FileNotFoundError；ignore_errors=True 会压过 onexc；默认连隐藏文件、空目录与中间目录一起复制。本文不含联盟链接或佣金推荐。

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 测试环境与判据

所有数字来自三组可复现探针，运行于 CPython 3.13.14、Windows 11 build 26300、NTFS 分区，标准库 shutil.py 大小 57,130 字节。为避免宿主机 sitecustomize 对 shutil.rmtree 的包装影响结论，探针全部以 python.exe -S 启动，直接调用原生实现。文档口径取自 Python 3.13 官方 shutil 库页面，源码行号取自本机 Lib/shutil.py。

需要提前说明一个环境约束：本机没有创建符号链接的特权，实测 Path.symlink_to 抛 OSError: [WinError 1314] 客户端没有所需的特权。，所以涉及符号链接的用例无法覆盖，凡提到符号链接的地方都只引用官方文档和源码，不冒充实测。反过来，mklink /J 建目录联接点返回 0，不需要管理员权限，这也是下文第四节的实测基础。

*流程示意 · 依据本文步骤自绘示意图*

## 静默漏项一：dirs_exist_ok 是合并不清空

官方原文写得很克制：「If dirs_exist_ok is true, the copying operation will continue if it encounters existing directories, and files within the dst tree will be overwritten by corresponding files from the src tree.」它只承诺覆盖同名文件，没有任何「删除目标多余项」的语义。

我的实测把源目录放 top.txt 与 sub/deep.txt，目标目录预先放一个 extra.txt 和旧的 top.txt。默认调用抛 FileExistsError: [WinError 183] 当文件已存在时，无法创建该文件。，一个文件都没动；加上 dirs_exist_ok=True 后，top.txt 被源内容覆盖、sub/deep.txt 复制成功，而 extra.txt 原封不动留在目标里。整个目录最终是四个条目，不是源目录的三个。

把 copytree(src, dst, dirs_exist_ok=True) 当成「同步目录」是备份脚本里最隐蔽的一类错误：源端删掉的文件会在目标端越积越多，而且没有任何报错。要做真正的镜像同步，必须自己先枚举目标差异再删除，或者换用明确声明同步语义的工具。

## 静默漏项二：copy_function 决定时间戳与元数据

copytree 的签名是 copytree(src, dst, symlinks=False, ignore=None, copy_function=copy2, ignore_dangling_symlinks=False, dirs_exist_ok=False)。默认 copy2 会尝试保留元数据，实测源与副本的 st_mtime_ns 及权限位 0o444 完全一致，空目录权限 0o777 也一致。

一旦把 copy_function 换成 shutil.copyfile，st_mtime_ns 立刻不相等，实测差值约 -98,151,039.2 秒（副本变成复制时刻，源时间戳停在 2023 年 11 月）。换成 shutil.copy 则保住权限位 0o444，但仍丢时间戳。我在源目录的 a.txt 上同时写入 1700000000 epoch 时间与 :meta 备用数据流，三组对照的结果是：默认 copy2 保留纳秒时间戳、权限位和流；copy_function=shutil.copy 保留权限位但丢时间戳与流；copy_function=shutil.copyfile 三者全丢。

还有一条性能层面的细节藏在 Lib/shutil.py 第 493 行：use_srcentry = copy_function is copy2 or copy_function is copy。只有直接传这两个内置函数时，_copytree 才把 os.scandir 得到的 DirEntry 传给复制函数，省掉一次 stat；我传自定义包装函数时，回调收到的参数类型统一是 str。所以自定义 copy_function 不只是语义变化，也放弃了 DirEntry 快路径。

## 静默漏项三：官方文档的 ADS 警告与本机实测相反

Python 3.13 官方文档顶部有一条醒目的 Warning：「On Windows, file owners, ACLs and alternate data streams are not copied.」按这句话，NTFS 备用数据流（ADS）在 shutil 复制时应一路丢失。

我实际测试的结果却相反。用 open(str(f) + ":meta", "w") 写入 ADS-TREE 后，shutil.copytree 默认调用产出的副本读回 ADS-TREE，st_mtime_ns 与权限位也相等；shutil.copy2 单文件复制同样读回 STREAM-VALUE，PowerShell Get-Item -Stream * 复核显示副本的 meta 流长度 12 字节，与源文件一致；而 shutil.copyfile 副本读该流直接抛 FileNotFoundError。

原因可以在源码里定位：Lib/shutil.py 第 446 至 454 行，Windows 上 copy2 优先调用 _winapi.CopyFile2，带 COPY_FILE_ALLOW_DECRYPTED_DESTINATION（follow_symlinks=False 时再加 COPY_FILE_COPY_SYMLINK）后直接返回，根本不走 copystat() 分支。Win32 CopyFile2 会复制命名数据流，于是文档那句总括性警告与本机 3.13.14 行为不一致。

值得单独记一笔：站内 2026-11-14 的 Windows 路径语义篇曾记录「shutil.copy2 后副本无该流」，与本篇在同机同 Python 大版本上的复现结论相反。我没有把任何一边当成普适定律，两处都保留环境与流写法；可执行的结论是——**ADS 是否被复制取决于底层 API 分支，不能当作跨版本、跨 Python 实现的稳定保证**，敏感数据不要靠 shutil 的默认值来决定是否带走流内容。

## 静默漏项四：Windows 联接点绕过 symlinks=True

mklink /J 创建的目录联接点在 os.path.islink() 看来是普通目录，但内部带 IO_REPARSE_TAG_MOUNT_POINT 重解析标签。Lib/shutil.py 第 502 至 508 行对此有专门处理：在 Windows 上若 st_reparse_tag == stat.IO_REPARSE_TAG_MOUNT_POINT，就把 is_symlink 改回 False，意图是「递归进联接点」。

实测用一个指向 junction_target 的 my_junction 做源：symlinks=False 与 symlinks=True 两次 copytree 产出的目录清单完全一样，都是 my_junction 目录、inside.txt 以及 my_junction 下的 target.txt。也就是说，symlinks=True 在 Windows 上并不能把目录联接点保留成链接，而是把目标目录内容整棵复制进副本。

更不对称的是 rmtree：第 598 至 602 行的 _rmtree_islink 把同一个 IO_REPARSE_TAG_MOUNT_POINT 判为链接，因此不会顺着联接点删除外部目标。复制会下钻，删除不下钻，两边规则相反。加上本机 rmtree.avoids_symlink_attacks 为 False、os.supports_follow_symlinks 只有 ['chmod', 'stat']，涉及重解析点的目录树不要只靠参数开关来赌安全边界。

## 静默漏项五：报错被收进 shutil.Error 而副本已落盘

copytree 在遍历过程中把 OSError 收集起来，最后统一抛 shutil.Error。它的继承链实测为 Error → OSError → Exception → BaseException → object，因此 except OSError 能接住它。

实测把 locked.txt 用 open(..., "rb") 占用后调用 copytree，抛出 shutil.Error 且 args[0] 只有 1 条记录，但目标目录里 first.txt 与 z_last.txt 都已成功复制，只有 locked.txt 缺席。也就是说，异常不等于「原子回滚」，重试前若不做清理，旧文件会与补复制的文件混在一起。

反过来，ignore 回调不是 OSError，不在收集范围内：让回调抛 ValueError: ignore blew up，异常立即向外传播，目标目录根本没有被创建。还有两个容易混淆的边界：dirs_exist_ok=True 时若目标已有同名文件 item、源却是目录 item，会抛 shutil.Error 且目标的 item 仍是文件；而 copytree 的源若是一个单文件，直接抛 NotADirectoryError: [WinError 267] 目录名称无效。。

## 静默漏项六：rmtree 静默吞掉 FileNotFoundError

_rmtree_unsafe 在 Lib/shutil.py 第 610、618、626、632 行对 FileNotFoundError 一律跳过，第 691 行在 fd 版本里同样 continue。实测在删除过程中让目标路径消失，shutil.rmtree 不报任何错，安静返回。

这个设计对「删完就没了」的清理脚本是好事，但它同时意味着：如果你传错了一个不存在的路径，或者目录在并发下已被别的进程挪走，删除成功的返回值并不包含「我确实删掉了什么」的信息。需要区分「本来就不存在」和「删掉了 N 个文件」时，必须在调用前自己做存在性检查并记账，而不是靠 rmtree 的异常。

## 静默漏项七：ignore_errors 压过 onexc，onerror 已弃用

官方文档给出的 rmtree 签名是 rmtree(path, ignore_errors=False, onerror=None, *, onexc=None, dir_fd=None)，并注明「Changed in version 3.12: Added the onexc parameter, deprecated onerror」。两者第三个参数形态不同：我实测 onexc 收到的是异常实例（PermissionError，isinstance(exc, BaseException) 为 True），onerror 收到的是 sys.exc_info() 三元组（tuple 为 True）。

优先级也容易踩坑：同时传 ignore_errors=True 与自定义 onexc 时，回调一次都不会被调用，删除失败被直接忽略。而 copytree 根本没有 onerror 参数，传进去会抛 TypeError: copytree() got an unexpected keyword argument 'onerror' —— 两个函数的错误处理参数不能互相套用。

## 静默漏项八：默认复制隐藏文件与空目录，move 分叉

ignore=None 时，copytree 会照单全收：实测 .hidden 零字节文件与 empty 空目录都出现在副本里，copytree 还会自动创建不存在的中间目录（例如直接复制到 x/y/z）。如果你的源目录里有 .env、缓存目录或编辑器临时文件，默认行为是把它们一起带到目标端。

shutil.move 的语义则取决于目标形态：源是单个文件、目标是已存在目录时，它把文件移进该目录内部并返回新路径；实测 move_src.txt 落到 move_dir/move_src.txt，内容 b'M' 不变。这一条与 copy2 把目标目录当成「放进目录里」的规则同源，但 move 在跨设备时会退化为复制加删除，中途失败可能留下两份。

## 五个真实报错与处置

下面五条都是探针里真实捕获的报错，不是构造样例：

- FileExistsError: [WinError 183] 当文件已存在时，无法创建该文件。 —— copytree 目标是已存在目录且 dirs_exist_ok=False。处置：确认要合并覆盖再显式传 dirs_exist_ok=True；若要镜像，先自行删除目标多余项。
- PermissionError: [WinError 5] 拒绝访问。 —— rmtree 遇到只读文件 a.txt（0o444）。处置：传 onexc 回调，在回调里 os.chmod(path, 0o666) 后重调 fn(path)；实测这样可完整删净。
- PermissionError: [WinError 32] 另一个程序正在使用此文件，进程无法访问。 —— rmtree 遇到仍被句柄打开的 locked.txt，或 copy2 对自身重复复制时的 Windows 锁语义。处置：先关闭或释放句柄再重试，不要靠 ignore_errors=True 掩盖。
- NotADirectoryError: [WinError 267] 目录名称无效。 —— 把单个文件传给 copytree。处置：入口先用 Path.is_dir() 判断，文件或目录分流到 copy2 / copytree。
- SameFileError —— 对同一路径调用 copyfile、copy 或 copy2。处置：先做 os.path.samefile(src, dst) 判断；另外 copyfile 目标是已存在目录时还会抛 PermissionError: [Errno 13] Permission denied，需要显式拼出目标文件名。

## 可直接抄的备份与清理写法

把上面的判据收成两段防御式代码：复制前决定「合并还是镜像」，删除前显式处理只读与占用。

```
import os, shutil
from pathlib import Path

def mirror_tree(src, dst):
    src, dst = Path(src), Path(dst)
    if not src.is_dir():
        raise NotADirectoryError(src)
    # 先清目标：只读文件由 onexc 解锁后重试，占用文件照常上抛
    def unlock(fn, path, exc):
        os.chmod(path, 0o666)
        fn(path)
    if dst.exists():
        shutil.rmtree(dst, onexc=unlock)
    shutil.copytree(src, dst, copy_function=shutil.copy2)
    return dst

def merge_tree(src, dst):
    # 明确知道这是合并：源覆盖同名，目标多余文件保留
    return shutil.copytree(src, dst, dirs_exist_ok=True)
```

注意 mirror_tree 里没有使用 ignore_errors=True，因为那会吞掉 WinError 32 这类真正需要人工介入的占用错误；dirs_exist_ok=True 只在明确接受「目标残留文件」时使用。涉及 ADS 的场景，不要把 copy2 的流复制行为当作保证，必要时用显式流读写或专用备份工具。

## 常见问答

**Q：dirs_exist_ok=True 会自动删掉目标里源没有的文件吗？**

A：不会。官方文档只承诺覆盖同名文件，实测目标多余的 extra.txt 在调用后仍然保留。它是合并，不是同步。

**Q：为什么我用 copy_function=shutil.copy 后，备份脚本的增量判断全部失效？**

A：因为 copy 只复制权限位而不保留 st_mtime_ns。实测副本时间戳变成复制时刻，与源相差约 98,151,039 秒。凡按 mtime 判增量的流程都必须保留默认 copy2，或改用内容哈希。

**Q：官方文档说 Windows 不复制备用数据流，为什么我实际测出 copy2 复制了？**

A：Python 3.13 的 Windows copy2 走 _winapi.CopyFile2（Lib/shutil.py L446-454），该 API 会复制命名流；而 copyfile 与换用 copy_function=shutil.copy 的链路读不到 ADS。文档警告是总括性描述，具体到版本与 API 分支会有差异，因此不要依赖任一侧。

**Q：symlinks=True 能阻止 copytree 递归进 Windows 目录联接点吗？**

A：不能。实测 symlinks=False 与 symlinks=True 对 mklink /J 联接点产出完全相同的目录清单，源码 L502-508 明确把 IO_REPARSE_TAG_MOUNT_POINT 改判为普通目录。若源树可能含联接点，需要先用 os.lstat 和 st_reparse_tag 做白名单筛选。

## 结论

shutil 的默认值是为「方便」而不是为「可审计」设计的。dirs_exist_ok 管合并不管同步，copy_function 决定元数据与备用数据流的命运，symlinks=True 在 Windows 联接点前失效，官方警告与 3.13.14 实测在 ADS 上已经出现分歧，shutil.Error 与 rmtree 的错误处理又各有静默区。把这八条写成脚本入口的显式判断，比事后对着「为什么备份多了旧文件」排查要便宜得多。

参考：Python 3.13 官方 shutil 文档 https://docs.python.org/3.13/library/shutil.html ；相关站内实测可见 [Python 3.13 tempfile 六个默认值](https://yaohehe.github.io/2026-12-24-python-313-tempfile-windows.html)、[Windows 路径与文件名八个静默分歧](https://yaohehe.github.io/2026-11-14-windows-path-8.html)、[Python 文件锁与 ThreadingLock](https://yaohehe.github.io/2026-11-16-python-file-lock.html)、[mtime 在 zip 与 tar 中的截断](https://yaohehe.github.io/2026-12-12-mtime-zip-tar.html)。
