---
title: "ONNX 签名散在四处：graph.input、initializer、opset 与运行时自算的那份"
lang: zh-Hans
slug: 2026-11-29-onnx-graphinput-initializer-opset
published: 2026-11-29
html_url: https://yaohehe.github.io/2026-11-29-onnx-graphinput-initializer-opset.html
kind: technical
tags: [ONNX, 本地推理, 模型部署]
has_affiliate_links: false
---

一份 ONNX 模型出问题，最常见的两种场面我都撞过。第一种是把数组喂进去，runtime 报数据类型不对，可文件里明明写着 float。第二种更气人：check_model 一声不响地过了，InferenceSession 一建就抛。

这两种场面是同一个原因。一份 .onnx 文件里，输入输出的签名不是存在一个地方，而是存在四个地方，checker 与 runtime 各只查其中一部分。你从哪一处读签名，就决定了你会不会喂错。更麻烦的是，这四处不保证一致，也没有一处天然权威。

我实际在 Windows 11 上手搭了三十多个只有一两个节点的小模型，每个只改一个字段，让 onnx.checker.check_model() 与 onnxruntime.InferenceSession() 各过一遍，把两边的话原样抄下来对照。本文所有数字都来自这一轮实测；规范层面的表述一律回引 ONNX 官方 IR 与 Versioning 文档的原文，没有一项靠推断。

本文不含联盟链接，也没有推广位；文内每个版本号、每段报错原文，都能在同样的环境里重跑出来，或者回到上面列的三份官方文档里找到对应段落。

*读一份 ONNX 签名先排好的顺序 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 我实际建了三十多个最小模型

环境写死，后面每个数字都挂在这套版本上：Windows 11 10.0.26300、CPython 3.13.14、onnx 1.23.2（PyPI 上 2026-10-06 发布的那一版）、onnxruntime 1.32.0、numpy 2.5.5。这套 onnx 自带 IR_VERSION = 14 与 ai.onnx opset 28；官方 Versioning 文档的发布对照表里，ONNX 1.23.0 对应的正好也是 IR 14 与 opset 28，跟本机 onnx.IR_VERSION 和 onnx.defs.onnx_opset_version() 打出来的一致。

方法很土：每个模型只用一个 Add、Relu 或 Identity，然后只改一个字段——改 opset、改 ir_version、把权重塞进 graph.input、把输出形状写反、把某一维清成 0。建完两件事各做一遍：checker.check_model(m) 与 ort.InferenceSession(m.SerializeToString())，记录谁先抛、抛出的原文是什么。

顺序很重要。checker 只看文件说它自己是什么，runtime 还要看自己支持到哪一版、有没有这个算子的实现。两者都过，才轮到「喂什么数据」这一步。

## 签名不是一处，是四处

- **graph.input**：这张图对外声明的入口，记名字、顺序、元素类型、秩。
- **graph.initializer**：权重。它可能同时出现在 graph.input 里，这种情况下它在语义上是「有默认值的输入」，不是常量。
- **graph.value_info**：中间张量的形状。多数导出器不写，这份列表默认是空的。
- **runtime 的 get_inputs() 与 get_outputs()**：运行时把上面三份合并、再跑一次自己的形状推导之后得到的答案。

四份信息不保证一致，而且没有任何一份是权威。改动其中一份，另外三份不会跟着变。

## 第一处：graph.input 只记名字、顺序和声明的类型

helper.make_tensor_value_info("x", TensorProto.FLOAT, [2, 3]) 造出来的东西只有三样：名字、elem_type 数字、形状。元素类型在文件里是数字不是字符串：FLOAT 是 1、UINT8 是 2、INT32 是 6、INT64 是 7、STRING 是 8、BOOL 是 9、FLOAT16 是 10、DOUBLE 是 11、BFLOAT16 是 16。从文件读到数字再和 numpy 的 dtype 对上，中间就隔着这张表；对错了不当场报错，要等喂数据那一刻才炸。

这里出现规范与实现的第一个裂缝。官方 IR 文档写得明确：顶层图的输入输出**必须**带 shape 字段（每一维可以不具体），而「秩未知」是用整个 shape 字段缺失来表示的。helper.make_tensor_value_info(name, dtype, None) 恰好会造出后者，于是 check_model 直接拒绝：

```
ValidationError: Field 'shape' of 'type' is required but missing.
```

同一份模型交给 runtime，InferenceSession 建得起来，get_inputs()[0].shape 返回 []。而 [] 在 ONNX 里是**标量**的意思。换句话说，一个「秩未知」的输入到了 runtime 眼里，和一个 0 维标量长得一模一样，你从返回值里分不出来。

要分只能看文件本身：t.type.tensor_type.HasField("shape") 为 False 才是未知秩，为 True 且 len(dim) == 0 才是标量。

## 第二处：initializer 是可以被覆盖的默认值

把权重同时写进 initializer 与 graph.input，是很常见的导出结果：

```
w = numpy_helper.from_array(np.zeros((2, 3), dtype=np.float32), "w")
g = helper.make_graph(
    [helper.make_node("Add", ["x", "w"], ["z"])],
    "g",
    [x, helper.make_tensor_value_info("w", TensorProto.FLOAT, [2, 3])],
    [z], [w])
```

这份模型 check_model 放行，graph.input 有两项，而 get_inputs() 只有一项 x。建会话时 runtime 打一条警告，语气很轻：

```
Initializer w appears in graph inputs and will not be treated as constant
value/weight. This may prevent some of the graph optimizations, like const
folding.
```

警告没说全的部分是：它还能被覆盖。我把 w 一起喂进去、值全设成 100，输出从 1.0 变成 101.0，权重被换掉了，没有任何报错。

这不是实现跑偏，是规范允许的。IR 文档原文：「When an initializer has the same name as a graph input, it specifies a default value for that input」，并明确 runtime **可以**允许调用方覆盖它；紧接着一句更关键——「Names of constants that are not meant to be overridden by the caller should appear only in the initializer list and not in the graph input list.」

于是同一份文件按两套读法出两个结论。按 graph.input 建 feed 字典，你会试图去喂一个权重，喂了就被改写；按 get_inputs() 建，你会漏掉那个「本来可以覆盖」的口子，做量化或换权重时只能去改文件。

反方向也有一处：把 ir_version 降到 3（IR 3 及以前，initializer 必须列在 graph.input 里），同一份「权重不在 input」的模型，check_model 报 w in initializer but not in graph input，而 runtime 收下并照常推理。谁更严，取决于你问的是哪一边。

## 第三处：dim_value、dim_param，和两个都没设的轴

形状里每一维有三种状态，写进文件的形态完全不同：

| 写法 | HasField("shape") | dim 个数 | 读 dim_value 得到 |
|---|---|---|---|
| [2, 3] | True | 2 | 2、3 |
| None（不写形状） | False | 0 | 无维度可读 |
| []（标量） | True | 0 | 无维度可读 |
| ["batch", 3] | True | 2 | 0、3 |
| [None, 3] | True | 2 | 0、3 |

表格最后两行的 0 是假象。IR 文档写明「A dimension MAY have neither dim_value nor dim_param set. Such a dimension represents an unknown dimension unrelated to other unknown dimensions.」——所以 d.dim_value 读到 0，只说明这一维没写死，不说明它等于 0。符号维 batch 和纯未知维在这张表里都返回 0，靠 d.dim_param 是否为空串才能分开。

而 0 有时候真的就是 0。我把输入声明成 [0, 3]，runtime 报的形状是 [0, 3]，喂 4 行进去直接拒绝：

```
InvalidArgument: Got invalid dimensions for input: x for the following indices
 index: 0 Got: 4 Expected: 0
```

同一个 0，一处是「未知」，一处是「必须为零」。这两种语义在 Python 侧都是整数 0，判断只能落在「dim_param 是不是空」和「dim_value 有没有被显式写过」上。

标量这一侧也有坑。0 维模型要用 np.array(1.0, dtype=np.float32) 喂，直接把 np.float32(1.0) 传进去会抛 RuntimeError: Unable to handle object of type 加类名；符号维声明 batch 时，get_inputs()[0].shape 返回的是字符串 ['batch', 3]，而不是 [None, 3]，写死 int(dim) 的代码会在这里崩。

## 第四处：runtime 自己算出来的签名

graph.value_info 默认是空的。我建一条 Add 接 Relu 的两节点图，读 value_info 得到 []；跑一次 onnx.shape_inference.infer_shapes(m) 之后才出现 mid: [2, 3]。也就是说，想按文件读中间张量的形状，得先自己补这一步。

更值得警惕的是第五种情况：文件里写的形状是错的。我把输出声明成 [3, 2]，实际算出来是 [2, 3]：

- checker.check_model(m) 默认参数：**通过**。
- checker.check_model(m, full_check=True)：InferenceError: Inferred shape and existing shape differ in dimension 0: (2) vs (3)。
- ort.InferenceSession(...)：建得起来，get_outputs()[0].shape 是 [None, None]，同时打一条 Error merging shape info for output. 'z' source:{2,3} target:{3,2}. Falling back to lenient merge.

[None, None] 是 runtime 在「文件说的」和「自己算的」冲突之后放弃的结果。这段代码不报错，但下游拿到的形状信息全丢了。

同类的还有权重类型：float64 的权重配 float 的输入，默认 checker 通过，full_check=True 报 B has inconsistent type tensor(double)，runtime 报 Type parameter (T) of Optype (Add) bound to different types。三方三个答案。

## 两道闸门：一道查结构，一道查算子与版本

checker 的文档把它的职责写得很窄：校验 ir_version 是否合法、是否高于 checker 自身、metadata_props 有没有重复键、IR 3 及以上是否声明了 opset_import。full_check 参数的说明只有一句：「If True, the function also runs shape inference check.」——默认不跑。

runtime 那边管的是另一组事。三件实测：

- opset 写到 99：checker 通过；runtime 拒绝，理由是「ONNX Runtime only *guarantees* support for models stamped with official released onnx opset versions. Opset 99 is under development」，并给出自己的上限「Current official support for domain ai.onnx is till opset 28」。
- ir_version 写到 999：checker 报 Your model ir_version 999 is higher than the checker's (14)；runtime 报 Unsupported model IR version: 999, max supported IR version: 14。同一件事，两条文案。
- 用 com.example 域的自定义算子：checker 默认放行（它只查内置域，要查全部得传 check_custom_domain=True）；runtime 直接 Fatal error: com.example:MyOp(-1) is not a registered function/op。

关于 opset 上限，我还专门试了 checker 有没有自己的边界。把同一个 Add 图的 opset 依次写成 28、29、50、99、1000，check_model 全部通过；把 skip_opset_compatibility_check 在 True 和 False 之间来回切，结果不变。**checker 不拿「我支持到哪一版」当错误条件，这个判断只发生在 runtime。**

## 八种组合，checker 与 runtime 各说各话

把上面的用例按「谁放行、谁拒绝」排成一张表，规律就出来了：

| 模型状态 | checker 默认 | full_check | runtime |
|---|---|---|---|
| 正常图 | 通过 | 通过 | 跑 |
| opset 99 | 通过 | 通过 | 拒绝 |
| ir_version 999 | 拒绝 | 拒绝 | 拒绝 |
| 自定义域算子 | 通过 | 通过 | 拒绝 |
| 输出形状写反 | 通过 | 拒绝 | 跑，返回 None |
| float64 权重配 float | 通过 | 拒绝 | 拒绝 |
| 节点顺序颠倒 | 拒绝 | 拒绝 | 跑 |
| IR 3 权重不在 input | 拒绝 | 拒绝 | 跑 |

读这张表有用的一句话：**「checker 通过」既不代表能跑，也不代表喂得对。** 它只保证文件在结构上说得通。要判断能不能跑，得建一次会话；要判断喂得对不对，得拿 get_inputs() 跟你的数组逐个对。

## 八条真实报错与它们的含义

**ValidationError: No Op registered for Gelu with domain_version of 13**

算子的引入版本被声明低了。Gelu 是较晚才进 ai.onnx 的，opset 写成 13 时 checker 找不到这个 schema；同一份模型交给 runtime，报的是 INVALID_GRAPH 加同一句话。修法是把 opset 抬到算子引入之后，而不是去改节点。

**InvalidArgument: Unexpected input data type. Actual: (tensor(double)), expected: (tensor(float))**

runtime 不做隐式类型转换，一种都不做。int32 模型喂 int64、float16 模型喂 float32、bool 模型喂 uint8，报的是同一句模板，只换括号里的两个名字。喂之前 astype 一次是唯一解法。

**InvalidArgument: Invalid rank for input: x Got: 1 Expected: 2**

秩对不上，跟数值大小无关。(6,) 与 (2, 3) 元素个数相同也没用。

**ValueError: Required inputs (['y']) are missing from input feed (['x']).**

名字拼错时也是这一条：把 x 写成 X，报的是 Required inputs (['x']) are missing from input feed (['X', 'y'])。名字来自 get_inputs()，不是来自你记忆里的变量名。

**ValidationError: model with IR version >= 3 must specify opset_import for ONNX**

helper.make_model(g, opset_imports=[]) 造出来的模型没有算子集声明。IR 3 起这条是必须的，而空列表序列化之后读回来还是空列表，所以这个错误不会自己消失。

**Fail: Fatal error: com.example:MyOp(-1) is not a registered function/op**

自定义算子必须由 runtime 侧注册，checker 管不到。这条与 check_custom_domain 无关——即使 checker 查了自定义域，它验的也只是域里有没有声明，不是 runtime 里有没有实现。

**Fail: External data path validation failed for initializer: w. ... External data path for model loaded from bytes escapes working directory.**

超过阈值的权重存成外部文件之后，从内存字节建会话会让相对路径失去参照。修法是按文件路径建会话，或者在 onnx.load(..., load_external_data=False) 之后自己用 numpy_helper.to_array(t, base_dir=...) 补齐。

**ValidationError: Graph must be in single static assignment (SSA) form, however 'x' has been used as graph input names multiple times.**

同名定义出现两次。三种变体报同一句话，只换后半段：输入重名、两个节点产出同名、节点输出覆盖图输入。

## 拿到一个 .onnx，先核这五件事

- 读 ir_version 与 opset_import，确认 runtime 的上限在这两个数字之上；注意 opset_import 可能有多项，[0] 未必是空域那一项（我造的模型里它就可能是 ai.onnx.ml）。
- 分开 graph.input 与 graph.initializer，把同名项挑出来——那些是「可以覆盖的权重」。
- 每轴看 dim_param 是否为空，再决定这个 0 是未知还是真 0；标量与未知秩靠 HasField("shape") 分。
- 建一次会话，拿 get_inputs() 的名字、类型、形状跟上面的表对；差一项就说明文件说的和 runtime 认的不是一回事。
- 要形状就开 full_check=True，或者自己调一次 infer_shapes；默认参数下它在形状上睁一只眼闭一只眼。

顺带一句：这套「声明层与执行层各说各话」的结构不止出现在 ONNX。之前拆 [GGUF 头部字段](https://yaohehe.github.io/2026-11-22-gguf-header-tensor.html) 时是同一个形状——文件里写的、读回来的、真正参与计算的三个值可以互不相同；[JSON Schema 的校验层](https://yaohehe.github.io/2026-11-19-json-schema.html) 也是只查它能查的那部分，[TLS 证书链那篇](https://yaohehe.github.io/2026-11-23-tls-verify.html) 里「握手成功」与「验证通过」更是两件事。判断一个格式能不能用，永远要问清「这个结论是哪一层给的」。

## 常见问题

**Q：check_model 通过之后，还需要跑一次会话吗？**

需要。checker 不做「我支持到哪一版」的判断，也不查自定义算子有没有实现。实测里 opset 99 和 com.example 自定义算子都能通过 check，两者都会在 InferenceSession 那一步失败。

**Q：initializer 到底该不该留在 graph.input 里？**

不该，除非你确实想让调用方覆盖它。官方原文的建议是：常量只写在 initializer 列表里。留在 input 里除了会让 graph.input 与 get_inputs() 数量不一致，还会关掉一部分常量折叠优化。

**Q：形状里的 0 到底是未知还是零？**

两个都不是自动的：dim_param 非空是符号维，dim_value 与 dim_param 都空才是未知维，显式写 0 就是字面 0。d.dim_value 这一个属性分不开前两种，它只会给你 0。

**Q：为什么 get_outputs()[0].shape 会全是 None？**

文件声明的形状与 runtime 推导出来的形状冲突时，runtime 放弃合并，退化成宽松模式，把不确定的维度留成 None。想定位就用 full_check=True，它会明确告诉你哪一维对不上。

**Q：模型的算子集版本要跟着 onnx 库升级吗？**

不用。升 onnx 库只是让 checker 认得更高的 opset，已有文件里的 opset_import 不会变。真正要跟的是 runtime——它的支持上限决定这份文件能不能建会话，而 onnx.defs.onnx_opset_version() 给的是「checker 认得多少」，两个数字不是一回事。

参考口径：ONNX IR 规范（onnx.ai/onnx/repo-docs/IR.html）、ONNX Versioning 文档的发布对照表（onnx.ai/onnx/repo-docs/Versioning.html）、onnx.checker 的 API 文档（onnx.ai/onnx/api/checker.html），以及本机这轮实测。版本与支持范围以发稿时的 onnx 1.23.2 与 onnxruntime 1.32.0 为准；换版本请重跑一遍，别把这里的结论当常量。
