---
title: "一个 .onnx 的三个版本号：ir_version、opset 与 runtime"
lang: zh-Hans
slug: 2026-11-30-onnx-ir_version-opset-runtime
published: 2026-11-30
html_url: https://yaohehe.github.io/2026-11-30-onnx-ir_version-opset-runtime.html
kind: technical
tags: [ONNX, 模型格式, 版本兼容]
has_affiliate_links: false
---

昨天我拆过 .onnx 的签名：graph.input、initializer 与 opset 各自写在哪一处，同一个输入为什么会有四份说法（[ONNX 签名散在四处](https://yaohehe.github.io/2026-11-29-onnx-graphinput-initializer-opset.html)）。这次把镜头往下挪一层，看文件里那三个版本号：一个说格式，一个说算子，一个根本不在文件里。

问题是这样冒出来的。我拿一个最普通的 Add 模型，只改 opset 数字，checker 说没问题，运行时说不支持；再改一个数字，两边都说没问题，算出来的数却变了。三个版本号各管一段路，但报错的时候没人告诉你卡在哪一段。

我实际在 Windows 11 上搭了个小实验台：onnx 1.23.2 负责建图和校验，onnxruntime 1.32.0 与新装的 1.20.0 各一份负责推理。全部用例不下载任何模型，只用十几行代码现搭，所以下面每个数字都能在同一台机器上重跑出来。

*读一个陌生 onnx 的四步 · 依据本文步骤自绘示意图*

## 一个文件里其实站着三个版本号

第一个是 ir_version，模型格式本身的版本。它决定这个文件里准不准出现某个字段，比如 IR 10 起函数才有 value_info，IR 11 起才有 device_configurations。

第二个是 opset_import，按域记录的算子集版本，空字符串那个域就是 ai.onnx。它决定每个节点该按哪一版算子定义来解释。

第三个不在文件里：读文件那个程序的注册表。它认不认这个 IR、认到哪个 opset，全看它自己。

三者的位置和归属，可以直接摊开看：

| 版本号 | 存放位置 | 谁在管 | 本机实测上限 |
|---|---|---|---|
| ir_version | ModelProto.ir_version | checker 与运行时都查 | 14 |
| opset（ai.onnx） | opset_import 列表 | 按域查 schema 或查注册表 | checker 无上限、ORT 28 |
| 支持区间 | 不在文件里 | 读文件的那个程序 | ORT 1.20 是 IR 10 / opset 21 |

先说一个容易被忽略的默认值：onnx.helper.make_model() 不传参数时，写进去的是 opset 28 加 ir 14，正好是 onnx 1.23.2 的两个最新值。官方 Versioning.md 的对照表也写着 1.23.0 对应 IR 14、opset 28。也就是说，「今天随手导出的模型」默认就站在两个版本号的最前沿，而对面那台机器的运行时可能还停在两三年前。

## checker 只查 schema，不查这个版本号是否存在

我把同一个 Add 模型逐个盖上 opset 1 到 100 里挑出的 18 个值，checker 全部通过；把 full_check=True 打开，也全部通过。opset 100 这种根本不存在的版本号，一样绿灯。

机制在 onnx.defs.get_schema() 上：查 Softmax 的 29、100、1000 版本，返回的 since_version 都是 13。checker 是拿「不超过你写的那个版本号的最近一个 schema」来比对的，所以版本号写多大都能落到某个 schema 上，它没有理由报错。

上限倒是有的，下限几乎没有。ir_version 写 15，checker 立刻给一句 Your model ir_version 15 is higher than the checker's (14).；但 ir_version 写 3、opset 写 23 这种自相矛盾的组合，checker 一声不响地放过 —— 这两件事本来互斥，IR 3 的时代根本不存在 opset 23。运行时那边的宽严又不一样：同一份文件 checker.check_model() 报 model with IR version < 3 cannot have opset_import specified，ORT 反而照跑。

这种「计量器只量自己那一格」的特性，和之前写过的[默认编码六处不一致](https://yaohehe.github.io/2026-11-25-encoding-python.html)是同一个毛病：每个模块都只对自己负责的那一行做判断，合起来就没人对全局负责。

## 报错分两套，checker 和 runtime 各说各的

我把五类错误在两边各触发一遍，发现大多数时候两边口径一致，但一致的方式各有各的路径。

- 算子没注册：No Op registered for Mish with domain_version of 17。我用 GridSample（16 起）、Mish（18 起）、BlackmanWindow（17 起）、GroupNormalization（18 起）四个算子，各压到出生前一个版本，8 次判定里 checker 与 ORT 全部一致拒绝。
- 属性不存在：Unrecognized attribute: axes for operator Squeeze（opset 13 起 axes 从属性变成输入）、Unrecognized attribute: max for operator Clip（opset 11 起 min/max 从属性变成输入）。这两条也是两边一致，而且指得很准，能直接告诉你该改哪一处。
- 版本太高：这是运行时独有的，checker 永远不会说。ORT 的原话是 Current official support for domain ai.onnx is till opset 28.
- 缺 opset_import：checker 说 model with IR version >= 3 must specify opset_import for ONNX，运行时说的是另一句 Missing opset in the model. All ModelProtos MUST have at least one entry。同一件事，两套文案，搜索时用哪一句决定你能不能找到答案。
- 域没登记：给自定义算子域写了节点却没在 opset_import 里登记，两边都报 No opset import for domain 'com.example'，这条难得地完全一致。

## 有一个算子，checker 拒绝而 runtime 照跑

LayerNormalization 是 opset 17 才有的算子。我把它标成 opset 16：checker 报 No Op registered for LayerNormalization with domain_version of 16，而 ORT 1.32.0 直接把会话建起来了，跑出来的四个数和标 opset 17 时一模一样，都是 -1.342、-0.447、0.447、1.342。

我拿另外四个「晚出生」的算子做对照，压到出生前一个版本时两边都拒绝。也就是说五个里只有 LayerNormalization 这一个例外，而且我没在规范里找到任何为它开口子的条款 —— 更像是运行时自己的注册表里它的版本区间比规范宽。

这个例外的意义不在「ORT 能跑」，而在「别把一次实测当规律」。同样的手法换到 GridSample 上，runtime 会毫不犹豫地拒绝；反过来，checker 拒绝也不等于一定跑不了。真正决定能不能跑的是运行时注册表里有没有这个名字、认不认这个版本区间，而这张表不在 .onnx 文件里，也不在 ONNX 规范里。

## 同一个节点，opset 改一位，算出来的东西不一样

Softmax 的默认轴换过，这是规范和运行时都会跟着变的那种改动。本机 schema 的原文是：opset 1 与 opset 11 的 axis 默认值为 1，说明写着「when coerced to 2D」；opset 13 起默认值改成 -1，说明也换成了「Describes the dimension Softmax will be performed on」。

我把同一个 Softmax 节点（不带任何属性）分别在 opset 11 与 opset 13 下跑 2×3×4 的输入：

- opset 11：把后面几维摊平成 12 个元素一起归一，输出首行是 0、0、0.0001、0.0002，四个值全部小于 0.001。
- opset 13：只沿最后一维归一，首行是 0.0321、0.0871、0.2369、0.6439，最大值到 0.64，小于 0.001 的比例是 0%。

两次 checker.check_model() 都是 PASS，一条警告都没有。这就是「版本号只是元数据」这句话最危险的地方：它不是元数据，它是语义的一部分。文件没变、节点没变、属性没变，只有那个数字变了，结果就换了。

和 [GGUF 头部字段](https://yaohehe.github.io/2026-11-22-gguf-header-tensor.html)那篇里的维度双口径是同一类事故：你以为改的是标注，其实改的是解释权。

## 一张图三种结局：GroupNormalization 的三个 opset

GroupNormalization 是个更好的例子，因为它连「有了就一直有」都不成立。同一个节点：

- 标 opset 17：No Op registered for GroupNormalization with domain_version of 17。
- 标 opset 18：Op registered for GroupNormalization is deprecated in domain_version of 18。schema 确实存在，但被标了 deprecated。
- 标 opset 21：通过。checker 和 ORT 都正常跑。

一个节点，三个 opset，三种结局，中间那档是「存在但作废」。所以「换个新算子试试 opset 18」这种直觉是危险的：deprecated 窗口里的版本号，选了就废，而且报错说的是 deprecated 不是 not found，很容易被当成「版本填低了」而继续往下压。

## 同一个域写两条 opset，后一条说了算

我往 opset_import 里再塞一条空域记录，checker 不报错，ORT 照跑。两条的顺序是 11 在前 13 在后时，按 13 解释，输出沿最后一维归一；顺序反过来 13 在前 11 在后时，同一个文件按 11 解释，输出变成摊平归一。

也就是说谁在最后谁生效，没有警告，没有提示，甚至 checker.check_model() 都不会提醒你「这个域写了两次」。加载器合并配置时「后面的覆盖前面的」是常见做法，但把它放进一个需要长期存档的模型文件里，就成了一个能被静默改写的语义开关：任何人往文件里补一条 opset_import，就能改掉这份模型的计算含义，而校验器全程绿灯。

## 把版本降下来：转换器会替你钉住默认值

我一直以为 version_converter 是静默改语义的元凶，实测正好相反。把 Softmax 从 opset 13 降到 11，转换器给节点补了一条显式的 axis=2，输出和 opset 13 时完全一致。它做的正是「把当年隐含的默认值写死」，所以降级之后语义没变。

真正会静默换语义的是手改数字：把 13 那个字节改成 11，属性一个不加，Softmax 立刻从「沿最后一维」变成「摊平归一」。

旧运行时的两把锁更值得记一笔。我另装了一份 onnxruntime 1.20.0，官方兼容表写它对应 ONNX 1.16.1、opset 21、IR 10。同一个 ir 14 加 opset 28 的文件，它连读都读不进来：

Unsupported model IR version: 14, max supported IR version: 10

把 ir_version 手改成 10 再试，这次死在 opset 上：

Current official support for domain ai.onnx is till opset 21.

再用转换器把 opset 降到 21，才终于跑出结果。两把锁，IR 那把先卡，而且它报错的时候一个字都不提 opset —— 这就是为什么很多人看到 IR 报错会去改 opset，白折腾一轮。

## 我读一个陌生 .onnx 的顺序

- 先看 ir_version，跟目标运行时的 IR 上限比。对不上就到此为止，后面不用看。
- 再看 opset_import 里空域那一条，跟运行时的 opset 上限比。
- 挑几个关键算子，确认它们在写着的那个 opset 下真有实现，尤其是近两年新增的算子，还有 deprecated 窗口。
- 最后才验输出。前两步不过，输出对不对根本没意义。

读这三个数字只需要八行：

```
import onnx
m = onnx.load("model.onnx")
print("ir_version", m.ir_version)
for o in m.opset_import:
    print("domain", repr(o.domain), "version", o.version)
print("bytes", m.ByteSize())
```

## 排错：四条真实报错

- Unsupported model IR version: 14, max supported IR version: 10 —— 旧运行时读新文件。处置：先降 ir_version 再谈 opset，两把锁要一起开。
- Current official support for domain ai.onnx is till opset 28. —— 文件比运行时新，或者运行时比文件旧。处置：用 version_converter 降到运行时上限，别手改数字。
- No Op registered for LayerNormalization with domain_version of 16 —— checker 拒绝，但 ORT 能跑，目前只见到这一个例外。处置：以实测为准可以，但不要把它写成通例。
- Op registered for GroupNormalization is deprecated in domain_version of 18 —— 命中作废窗口。处置：换到 21，而不是继续往 17 以下压。

## 常见问题

**Q：checker 通过是不是就代表能跑？** 不是。它只按 schema 查结构，既不看运行时有没有实现，也不看那个版本号是否存在（opset 100 也过）。它是结构检查器，不是兼容性检查器。

**Q：opset 数字越大是不是越好？** 不是。数字越大，能读它的运行时越少。opset 28 的模型在 ORT 1.20 上直接被拒，同一个模型降到 21 就能跑。

**Q：ir_version 与 opset 谁先卡？** 先卡 ir_version。运行时在真正读图之前就比对 IR 上限，这一步失败，后面的 opset 判断根本不会执行 —— 我那份 ir 14 的文件在 1.20.0 上五组用例全部死在 IR 那一行。

**Q：手改 ir_version 一个数字安全吗？** 不安全。IR 决定文件里允许出现哪些字段，手改不会校验字段是否合法；降 opset 请走 version_converter，它会把默认值补成显式属性。

**Q：为什么同一个 opset 号，两台机器结果不一样？** 大概率不是 opset 的问题，而是两台的运行时版本不同，或者其中一台手上的文件里 opset_import 有两条（后一条生效）。先打印 ir_version 与整个 opset_import 列表，再比对。

本文不含联盟链接，也不推荐任何硬件：所有结论都来自本机两套运行时的实测，模型全部是现搭的。官方口径可查 ONNX 的 Versioning.md 与 IR.md，以及 ONNX Runtime 的兼容性页面（该页的版本表最后一行目前停在 1.20，比我装的 1.32 旧一截，引用时要注意这个滞后）。
