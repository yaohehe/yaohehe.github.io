---
title: "开源许可证的四个文本层：SPDX、元数据字段与 LICENSE"
lang: zh-Hans
slug: 2026-12-10-spdx-license
published: 2026-12-10
html_url: https://yaohehe.github.io/2026-12-10-spdx-license.html
kind: technical
tags: [开源许可证, Python 打包, 依赖合规]
has_affiliate_links: false
---

去年核对一份依赖清单时，我被一个包卡了半小时：PyPI 页面上写着 MIT，pip show 的 License 一栏是空白，解压出来的 wheel 里 LICENSE 文件是另一段文字，而 SBOM 里的 licenses 字段干脆是空的。四个地方、四种说法，全都来自同一个版本。

那不是某个包写错了，而是「许可证」这件事在 Python 生态里被拆成了四层，每层由不同的工具写、不同的工具读。这篇把我本机 87 个发行版逐个拆开统计的结果摊开：哪一层写得最齐、哪一层最容易骗过校验器，以及四处对不上时到底该信谁。

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 先说结论：四层各自是什么

| 层 | 长什么样 | 谁写它 | 谁读它 |
|---|---|---|---|
| LICENSE 文件 | 整段法律文本，MIT 是二十来行 | 项目作者手放 | 人、合规扫描、律师 |
| SPDX 标识符 | 一个短名，如 MIT、Apache-2.0 | 作者选，工具校验 | 机器、SBOM、依赖审查 |
| 元数据字段 | License-Expression、License、Classifier | 构建工具 | pip、PyPI、扫描器 |
| 展示层 | PyPI 页面、pip show 输出 | 平台 | 人 |

判据一句话：原文以 LICENSE 文件为准，能不能被机器匹配看 SPDX 标识符，元数据字段只是索引，展示层是索引的索引。四层里任何一层都可以缺，但缺的那一层不会告诉你它缺了。

## 本机 87 个发行版：新字段只填了一半

2026 年 12 月 10 日，我在 Windows 11（10.0.26300）上用 CPython 3.13.14 把 site-packages 里的 87 个发行版扫了一遍，读的是每个 .dist-info 里的 METADATA。

| 元数据版本 | 包数 | 其中写了 License-Expression |
|---|---|---|
| 2.1 | 37 | 0 |
| 2.3 | 5 | 0 |
| 2.4 | 45 | 19 |

Core Metadata 2.4 是 2024 年 8 月随 PEP 639 定稿的，License-Expression 从那一版起才有；到 2026 年 5 月规范已推进到 2.6。但本机 45 个 2.4 的包里只有 19 个真的用了新字段：16 个只写表达式，3 个表达式与旧分类器都留着；剩下 22 个仍在写已弃用的 License 字段，另有 4 个只剩一个 License:: 分类器，连 License 字段都没有。还有 37 个包停在 2.1，占 42.5%。

规范对这两个字段的措辞是互斥的：「As of Metadata 2.4, License and License-Expression are mutually exclusive. If both are specified, tools which parse metadata will disregard License and PyPI will reject uploads.」本机同时写两个的是 0 个——这条约束是构建工具在守，不是作者在守。迁移动力从来不在写 pyproject 的人手上。

## 56 个 License 字段里，15 个不是 SPDX 表达式

我把 56 个有 License 字段的值去掉多余空白后逐个丢进校验器：41 个通过，15 个不通过。不通过的写法只有三种。

第一种，名称后面多带一个词：MIT License（beautifulsoup4）、Apache License, Version 2.0（bcrypt）、Apache License 2.0（multidict）、New BSD（click-plugins）。第二种，缩写：BSD（amqp、billiard、passlib、vine 四个包）、Dual License（python-dateutil）。第三种，整段自由文本：MarkupSafe、numpy、pandas 三处直接把版权声明写了进去。

这三种写法在人眼里都对，在机器眼里是同一件事：这个字段是描述，不是标识符。PEP 639 把风险写得很直白——引入 License-Expression 的目的之一，就是避免新工具把表达式当成自由描述，或反过来把描述当成表达式。这条边界一旦模糊，下游的合规扫描就只能靠猜。[pip install 成功却跑旧代码](https://yaohehe.github.io/2026-11-19-pip-install.html)那篇里，这类「写进去了但读不到」的错位还有五种变体。

## 校验器只验语法，三个它照收的写法

我把同一批可疑写法交给 packaging.licenses.canonicalize_license_expression()，结果比预期宽松：

| 输入 | 校验器结果 | 官方清单里有这个 id |
|---|---|---|
| MIT+ | 通过，原样返回 | 没有 |
| Apache-2.0+ | 通过 | 没有 |
| Zlib+ | 通过 | 没有 |
| GPL-2.0+ | 通过 | 有，但标记 deprecated |
| GPL-3.0 | 通过 | 有，但标记 deprecated |
| MIT WITH Classpath-exception-2.0 | 通过 | 组合本身没有意义 |
| Apache 2.0 | 拒绝，Invalid license expression | 没有 |
| BSD | 拒绝，Unknown license: 'bsd' | 没有 |
| DocumentRef-x:LicenseRef-y | 拒绝 | SPDX 规范允许 |

两件要紧的事。第一，+ 后缀只对 GPL 那几个历史 id 有定义，但校验器对任何 id 加 + 都放行——MIT+ 这种并不存在的写法会一路通过到下游，谁都不会拦。第二，32 个已废弃标识符照样通过：校验器只看这个 id 在不在表里，不看表里那一行是否带废弃标记；而表里其实带着（{'id': 'GPL-3.0', 'deprecated': True}），只是校验函数不读它。

所以「SPDX 校验通过」只能说明语法正确、id 存在，不能说明这个许可证说对了。PEP 639 给发布工具的要求也只是：含废弃标识符时 SHOULD 警告、MAY 报错——全是软约束。

## 工具里那份清单是快照，不是标准

同一天我抓了 spdx.org 的 licenses.json：licenseListVersion 3.29.0，发布日 2026-09-16，740 个标识符，其中 32 个标着 deprecated。而 packaging 25.0 内置的那张表是 666 个，32 个 deprecated。

差 74 个，方向是单向的：官方有而工具没有 74 个，工具多出来的 0 个。少的那批是 2026 年新增的变体，比如 BSD-3-Clause-OpenWebUI、ALGLIB-Documentation、atc-game、Boehm-GC-without-fee。

这意味着同一份表达式，官方清单认为有效、你手上的工具可能报 Unknown license。遇到这种报错，先看工具的清单版本，别回头改自己写对的那一行。两边对「哪些 id 已废弃」的判断是一致的 32/32，这一项可以放心。

## 分类器那一层只有 6 个值

63 个包写了 License:: 分类器，去重后只有 6 个值：MIT License 27 个、BSD License 25 个、Apache Software License 11 个、Python Software Foundation License 1 个、Mozilla Public License 2.0 (MPL 2.0) 1 个、ISC License (ISCL) 1 个。

25 个包说「BSD License」，可 BSD-2-Clause、BSD-3-Clause、0BSD 是三份义务不同的许可证，分类器分不出来。SPDX 那边有 666 个 id 可用。信息量差着两个数量级，这正是 License:: 分类器从 2.4 起被标为弃用的原因，PEP 639 也写明：新许可证分类器不得再往 PyPI 加。

## pip show 显示空白，PyPI 上却有值

本机 pip show packaging 的 License 一栏是空的。PyPI 上同一个项目的 JSON 里 license 也是空串，但 license_expression 有值，是 Apache-2.0 OR BSD-2-Clause。原因不复杂：pip 26.1.2 还没把表达式渲染出来，它读的仍是旧字段。

我顺手抓了 10 个常用包的 PyPI JSON：8 个 license 为空、有表达式；2 个（requests 2.34.2、bcrypt 5.1.0）有 license 值、没有表达式。numpy 2.5.5 的表达式是 BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0——五份义务叠在一起，旧字段根本写不下，只能退化成一段话。

还有一处版本差值得记：本机装的是 requests 2.31.0，License 字段写 Apache 2.0（不合法）；PyPI 上 2.34.2 写 Apache-2.0（合法）。同一个项目、两个版本、两种写法。所以「这个包是什么许可证」必须带上版本号问，否则答案没有意义。

## LICENSE 文件这一层反而最齐

74 个包的元数据里有 License-File 声明，我逐个到包里找对应文件：74/74 都能找到；反过来，包里存在 licenses 目录却没有声明的，也是 0 个。

这是四层里唯一全对得上的。原因不难猜：文件是作者亲手放的，没经过任何「压缩成一个短名」的转换。可靠度排序于是很清楚：文件、标识符、元数据字段、展示层依次往下。SBOM 那一侧的情况可以对照来看：[pip-audit 的 SBOM 输出实测](https://yaohehe.github.io/2026-11-11-pip-audit-sbom.html)里 licenses 字段是 0/35，探针拿不到的东西往往不是没写，而是写在了另一层。

## 排错：我实际撞到的四个报错

**报错一：ImportError: cannot import name 'InvalidLicenseExpression' from 'packaging.utils'**

原因：packaging 25.0 把这个异常移到了 packaging.licenses，packaging.utils 里没有了。这类搬家不发弃用警告，只在 import 那一刻炸。

处置：改成 from packaging.licenses import InvalidLicenseExpression。写脚本做一次性取证时，先 dir() 一下模块，比照旧文档写 import 快。

**报错二：AttributeError: 'dict' object has no attribute 'license_expression'**

原因：packaging.metadata.parse_email() 在 25.0 返回的是 dict，不是带属性的对象。

处置：按 m['license_expression'] 取值，或用 type(m) 先确认返回形态。顺带一个发现：这个 dict 里 license 与 license_expression 两个键会同时保留。规范要求读端「必须读表达式、必须忽略 License」，但解析器只做忠实转发，仲裁留给调用方——所以别指望任何一层替你做判断。

**报错三：packaging.licenses.InvalidLicenseExpression: Unknown license: 'bsd'**

原因：直接把元数据里的 BSD 丢进校验器。注意报错里是小写的 'bsd'——校验器先规范化再查表，报错文本跟你手上的原值不一样，按原值 grep 日志会找不到这条。

处置：先判断这个值是标识符还是描述，再决定要不要校验。描述类的值不该进校验器。

**报错四：InvalidLicenseExpression: Invalid license expression: 'Apache 2.0'**

原因：同上，Apache 2.0 中间缺了连字符。合法写法是 Apache-2.0。

处置：对照官方清单改写法，不要自己造 id。造出来的 id 在本地可能一路绿灯，到下游扫描器那里就是一个未知项。

## 拿到一个包，按这五步核

*一个包的许可证按五步核 · 依据本文步骤自绘示意图*

顺序本身就是判据：先看文件原文，再往上看索引；索引对不上不等于文件不对。五步走完，多数「许可证不明」的结论都会落到具体某一层，而不是笼统的说不清。

## 自己发项目时，四个字段怎么填

```
[project]
name = "demo"
version = "0.1.0"
license = "MIT"
license-files = ["LICENSE"]
```

三条硬要求。license 写成顶层字符串（SPDX 表达式），不要用 {text = "..."} 这类表形式，表形式从 PEP 639 起已弃用；不要手工加 License:: 分类器，有表达式时工具也不该再加；license-files 用 glob，路径分隔符只能用 /，不许出现 ..，任一模式匹配不到文件时构建工具必须报错。

填完再验三样：Metadata-Version 至少 2.4，License-Expression 有值，License 没有。三样齐了，下游读哪个字段都对得上。锁文件与环境那一层的分工我另写过一篇（[uv sync 会删掉什么](https://yaohehe.github.io/2026-12-07-uv-sync.html)），逻辑是同一种：谁改的、谁负责，别指望读者自己对齐。

## FAQ

**Q：MIT 和 MIT License 有区别吗？**

有，区别在机器那一侧。MIT 是 SPDX 标识符，能进表达式、能被 SBOM 消费；MIT License 只是分类器或描述里的文字。人读起来一样，工具读起来一个能算、一个不能。

**Q：GPL-3.0 还能写吗？**

能写，但它是废弃标识符，官方清单里标着 deprecated。要表达「只这一版」写 GPL-3.0-only，要表达「这一版或更新」写 GPL-3.0-or-later。校验器照样放行 GPL-3.0，不会提醒你。

**Q：写了 License-Expression，还要留 License 字段吗？**

不要。规范写明两者互斥，同时出现时读端必须忽略 License，PyPI 会拒绝上传。本机 87 个包里同时写两个的是 0 个，说明工具链已经在执行这条。

**Q：校验通过是不是就代表许可证写对了？**

不是。校验器只验语法与 id 存在性：MIT+、Apache-2.0+、MIT WITH Classpath-exception-2.0 都能通过，GPL-3.0 这种废弃写法也通过。要对的是「表达式与 LICENSE 文件讲的是不是同一件事」，这件事只能人来看。

**Q：PyPI 上没有 license 值，是不是这个包没写许可证？**

未必。先看 license_expression，10 个常用包里有 8 个是 license 空、表达式有值。再不行就下 wheel 看 LICENSE 文件——那一层最齐，74/74 都对得上。

## 取证边界

环境：Windows 11（10.0.26300）、CPython 3.13.14、packaging 25.0、pip 26.1.2。官方口径：Core Metadata 规范（当前版本 2.6，2026 年 5 月）、PEP 639（Final）。清单：spdx.org licenses.json 3.29.0（2026-09-16 发布），2026-12-10 抓取；对比用的内置表来自 packaging 25.0。PyPI 侧：2026-12-10 抓取 10 个包的 JSON。

没做的：没有向 PyPI 上传过测试包，所以「PyPI 会拒绝同时写两个字段的上传」是按规范与 PEP 原文写，不是实测；npm 与 Maven 的对应字段规则没有测，这篇只覆盖 Python 生态。依赖约束的位数口径可以看[另一篇](https://yaohehe.github.io/2026-10-21-python.html)，那篇讲的是版本号怎么写才不会被解析器读歪。
