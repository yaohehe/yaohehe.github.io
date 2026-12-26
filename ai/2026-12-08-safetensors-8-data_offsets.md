---
title: "safetensors 文件头：8 字节前缀与 data_offsets 错位"
lang: zh-Hans
slug: 2026-12-08-safetensors-8-data_offsets
published: 2026-12-08
html_url: https://yaohehe.github.io/2026-12-08-safetensors-8-data_offsets.html
kind: technical
tags: [safetensors, 模型权重, 文件格式]
has_affiliate_links: false
---

一个 .safetensors 文件里其实没有「张量」这种东西。它只有两段：前面 8 个字节告诉你后面那段 JSON 有多长，那段 JSON 告诉你每个张量在剩余字节里的起止位置，剩下的全是裸字节。理解这一点之后，剩下所有坑都是「你把这几个数字当成什么」的问题。

我在 Windows 11 上用 CPython 3.13.14 加 safetensors 0.8.0 造了一个 224 字节的最小样本，逐字节拆开对了一遍。三个偏移口径全部错了一次，另外还撞上一个更麻烦的：把转置过的数组存进去，不报错，读回来内容是错的。

*从字节到张量的五步核对 · 依据本文步骤自绘示意图*

**TL;DR**：data_offsets 是相对数据区起点的区间，不是文件绝对偏移；keys() 返回字母序，跟文件里的物理顺序无关，要物理序得用 offset_keys()；numpy 后端存非 C 序数组会静默写坏内容，上游有四个 PR 在修、0.8.0 一个都没合。

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 先说结论：文件里只有两段

官方 README 的 Format 一节写得很短，逐条抄下来是这样：8 个字节是一个无符号小端 64 位整数 N，表示 header 的大小；接着 N 个字节是 UTF-8 的 JSON，必须以 { 开头，可以用空格补齐；文件剩下部分就是字节缓冲区。data_offsets 指向的是相对字节缓冲区起点的位置，BEGIN 是起点、END 是「再往后一个」，所以张量的字节数等于 END - BEGIN。

我造的文件里放了两个张量：一个 int64 的 4 元素数组，一个 float32 的 2×3 矩阵。保存后文件 224 字节，前 8 字节解出来是 160，8 + 160 + 56 = 224。56 就是两个张量的数据量：32 加 24。

header 的原文长这样，末尾那四个空格是补齐用的：

```
{"__metadata__":{"author":"x","format":"pt"},"b":{"dtype":"I64","shape":[4],"data_offsets":[0,32]},"a":{"dtype":"F32","shape":[2,3],"data_offsets":[32,56]}}
```

三个细节值得单独拎出来。第一，__metadata__ 排在 header 的最前面，但 keys() 返回的是 ['a', 'b']，不含它。第二，header 长度 160 是 8 的整数倍，末尾补了 4 个空格 —— 这是写侧的约定，为了让数据区起点落在 8 字节边界上。第三，我插入的顺序是 a 在前、b 在后，物理顺序却是 b 在前、a 在后。

## 第 1 处错位：8 字节前缀不算在自己里

最容易犯的错是把 N 理解成「从文件开头算起、header 结束的位置」。它不是。N 只描述 header 自己有多长，那 8 个字节独立在外。

我用两种手写文件验证了这一点。第一种把 N 改成 N + 8，也就是把前缀也算进去，读取立刻失败：

```
SafetensorError: Error while deserializing header: invalid JSON in header: trailing characters at line 1 column 297
```

报错里的 column 297 很能说明问题：它把数据区的头几个字节也当成 JSON 尾巴一起解析了，所以抱怨「多出字符」。这不是长度不够，是长度给多了。

第二种更有意思：我把 header 的 JSON 压成不带空格的紧凑形式，长度 293 字节，不是 8 的倍数，数据区起点落在第 301 字节，同样不是 8 的倍数。这个文件**能正常打开，也能正常读张量**。也就是说，8 字节对齐只是写的时候做的礼貌动作，读的时候根本没人检查。依赖「读的时候会校验对齐」来发现文件损坏，是行不通的。

## 第 2 处错位：data_offsets 相对数据区起点

data_offsets 的 [0, 32] 不是说张量在文件的第 0 到 32 字节。它说的是「从数据区起点开始算的第 0 到 32 字节」，数据区起点是 8 + N，这个例子里是 168。

所以正确的切片是 raw[168 + 0 : 168 + 32]。如果按绝对偏移切 raw[0:32]，你切到的是 header 的前 32 个字节，也就是 {"__metadata__":{"author":"x"," 这一串。读出来的东西看起来像乱码，但不会报错 —— 这是 numpy 世界里最常见的一种静默错，因为 frombuffer 只关心字节数够不够。

我把两个张量都按 8 + N + BEGIN 到 8 + N + END 切了一遍，int64 那个得到 1 和 0 交替的字节，float32 那个得到 0.0 和 1.0，与写入值一致。另外核对了一条：所有张量 END 的最大值正好等于「文件长度减去数据区起点」，说明字节缓冲区被完全索引、没有空洞。这条在 README 里叫「不能有洞」，目的是防止造出 polyglot 文件。

## 第 3 处错位：header 的物理顺序不是 keys 的顺序

我写了一个文件，里面 zeta 是 int64、alpha 是 float32。header 里的物理顺序是 ['zeta', 'alpha']，因为 8 字节的类型排在 4 字节前面。但 safe_open 之后 keys() 返回 ['alpha', 'zeta'] —— 字母序。要拿到物理顺序，得用 offset_keys()，它返回 ['zeta', 'alpha']。

这个差别在两种场景下会咬人。一是你要按磁盘顺序流式读、做顺序 IO 优化的时候，用 keys() 就白优化了。二是你要给张量算校验和、或者做增量下载的时候，顺序不一样会让「同一份模型、两个来源」的对比失效。

顺带说一个反直觉的性质：header 的键顺序是**确定的**，不随插入顺序变。我把同一批张量按两种完全不同的顺序插进去，两次生成的文件 sha256 完全相同。也就是说 safetensors 天然适合做内容寻址和缓存键，同一批权重永远得到同一个哈希。这跟 pickle 的输出不确定正好相反 —— 那篇 [pickle 对象图往返](https://yaohehe.github.io/2026-12-02-python-pickle.html) 里踩的是另一类坑。

README 对此有一句明确的免责声明：「This library writes __metadata__ keys in sorted order; readers must not rely on key order.」读的一方不该依赖键顺序。我实测的结论是同一件事的加强版：连写的一方也不保证按你给的顺序写。

## 文档要求 C 序，代码一行都没查

这是本篇最贵的一条。

safetensors 的 README 在格式说明里写了 Order: 'C' or row-major。也就是说，字节缓冲区里张量的排列必须是 C 序（行优先）。但 numpy 后端的保存函数并不检查这件事。

safetensors/numpy.py 里的 _flatten 只有几行，核心是把每个数组转成一个 TensorSpec，参数是 data_ptr=tensor.ctypes.data 和 data_len=tensor.nbytes。问题在于：ctypes.data 给的是缓冲区首地址，nbytes 给的是逻辑字节数，**两者都完全忽略 strides**。对 C 连续数组这是对的，对转置、切片、Fortran 序数组就全错。

实测三种，全部不报错、不警告：

第一种是转置。a 是 2×3 的 [[0,1,2],[3,4,5]]，a.T 是 3×2 的 [[0,3],[1,4],[2,5]]。存进去再读回来，得到的是 [[0,1],[2,3],[4,5]]。既不是 a.T，也不是 a，而是 a 的原始内存按 [3,2] 这个新形状重新解释的结果。

第二种是步长切片。b 是 3×4，b[:, ::2] 是 [[0,2],[4,6],[8,10]]。存回来变成 [[0,1],[2,3],[4,5]]。

第三种是 Fortran 序。np.asfortranarray 出来的 2×3 数组，读回来同样不等。

对照一下文档的说法：save_file 的 docstring 确实写了「Tensors need to be contiguous and dense.」—— 但那是**要求**，不是**检查**。整个函数体里没有一句 is_contiguous 或 flags['C_CONTIGUOUS'] 的判断。文档提了，代码没做，中间那段落差就是静默损坏。

这不是我一个人的发现。上游仓库现在有至少四个开放的 PR 在处理同一个问题：#826（2026-08-12，主张直接拒绝非 C 序输入并抛 ValueError）、#829（保留布局）、#870（2026-10-05，保存前拷贝成 C 序）、#893（2026-10-23，同一件事的另一版实现）。#870 的描述把现象写得很直白：「a Fortran-order array came back transposed and a strided slice came back with the wrong elements, with no error.」四个 PR 到今天全部 open，0.8.0 里一个都没合。

同一个 PR 里还有一句关键信息：torch 绑定已经通过 force_contiguous=True 处理了这件事。所以这个坑是 numpy 后端专属，用 PyTorch 的人撞不到 —— 这也解释了为什么它活了这么久没人喊。

规避方式很简单，在传给 save_file 之前自己保证 C 序：

```
python -c "import numpy as np; a=np.arange(6,dtype=np.float32).reshape(2,3); t=np.ascontiguousarray(a.T); print(t.flags['C_CONTIGUOUS'], t.shape)"
```

ascontiguousarray 会真的拷一份出来，代价是内存翻倍。如果你存的是几十 GB 的权重，这个拷贝不能忽略 —— 更省的做法是在生成权重的时候就别让它变成非连续视图。

## 同一份格式，两套 dtype 名字

safetensors 的 header 里 dtype 写的是 F32、I64、BF16 这种短码。但如果你走底层 API 自己构造 TensorSpec，dtype 参数要的是 Python 风格的名字，float32、int64、bfloat16。传短码进去会立刻抛错：

```
SafetensorError: Unknown dtype "F32". Supported dtypes: bool, int8, uint8, int16, uint16, int32, uint32, int64, uint64, float16, float32, float64, bfloat16, float8_e4m3fn, float8_e4m3fnuz, float8_e5m2, float8_e5m2fnuz, float8_e8m0fnu, float4_e2m1fn_x2, complex64
```

注意这个列表有 20 项，比 header 短码多得多 —— 里面有 bfloat16、五种 float8、还有一种打包的 float4_e2m1fn_x2。所以「格式支持什么」和「numpy 后端能读什么」是两件事。

numpy 后端的 _TYPES 字典只映射了 13 种：F64、F32、F16、I64、U64、I32、U32、I16、U16、I8、U8、BOOL、C64。里面没有 BF16。你去读一个 BF16 权重，会得到：

```
TypeError: data type 'bfloat16' not understood
```

这个报错来自 numpy 本身，不是 safetensors 抛的 —— 0.8.0 的 _getdtype 是直接 return _TYPES[dtype_str]，碰到 BF16 会先抛 KeyError，但你实际看到的是 TypeError，说明 Rust 侧已经把它转成了一个 numpy 不认识的 dtype 描述。不管走哪条路径，结论一样：numpy 后端读不了 BF16，而现在的开源大模型权重绝大多数是 BF16。

要读 BF16，要么装 ml_dtypes 再自己接管解析，要么换 PyTorch 后端。我在本机没装 ml_dtypes，所以这条只做到「确认失败」为止，没做正向验证 —— 这一点在文末的边界说明里也标了。

## 头部不是白送的：1000 个小张量吃掉 23.6%

safetensors 的卖点之一是布局可控、可以只读一部分，但头部开销在张量很多、每个又很小的时候会变得显眼。

我造了 1000 个 8×8 的 float32 张量，数据量是 1000 × 256 = 256,000 字节，文件总长 335,144 字节。也就是说 header 占了 79,136 字节，**23.6%**。平均每个张量在 JSON 里要花 79 个字节描述自己。

打开这个文件、列出 1000 个键，耗时 2.26 毫秒，保存耗时 14 毫秒。这个量级在正常模型上无所谓（真实模型张量少、单个大），但如果你打算把成千上万个小组件塞进一个文件，头部会成为瓶颈。

另外还有一条容易忽略的：get_tensor 返回的数组 writeable=True，你改了它，磁盘上的文件**不会变**。我改了之后重新读磁盘，那 16 个字节还是全 0。所以 numpy 后端拿到的是一份可写副本，不是映射页。README 表格里 safetensors 的 Zero-copy 打的是勾，那说的是 Rust 层的设计；落到 numpy 这一层，「改了不落盘」这个行为本身没写进任何文档 —— 如果你指望改数组就能改权重，会白改一晚。

## Troubleshooting：五个报错的原文与修法

下面五条都是我在本机实际撞出来的，报错原文一字未改。

**报错 1：invalid JSON in header: trailing characters at line 1 column 297**

现象：手工解析文件，读出 N 之后按 8 + N 截 header，解析失败，抱怨多出字符。

原因：把 8 字节前缀算进了 header 长度，实际截多了 8 个字节，把数据区开头也带进来了。

修法：header 的切片是 raw[8 : 8 + N]，N 只算 JSON 自己。校验公式是 8 + N + max(END) == 文件长度。

```
python -c "import struct,json; r=open('m.safetensors','rb').read(); n=int.from_bytes(r[:8],'little'); d=json.loads(r[8:8+n]); print(n, len(r), 8+n+max(v['data_offsets'][1] for k,v in d.items() if k!='__metadata__'))"
```

**报错 2：incomplete metadata, file not fully covered**

现象：文件能打开，但一读张量就失败；或者干脆在打开阶段就报这句。

原因：两种可能 —— 文件被截断了（下载没下完、磁盘写满），或者 header 里声明的 END 超出了实际文件长度。README 要求字节缓冲区被完全索引、不能有洞，这条检查是硬性的。

修法：先比文件长度。公式算出来的应有长度和 os.path.getsize 不等，就是文件不完整，重新下载，不要试图修 header。

```
python -c "import os,struct; p='m.safetensors'; r=open(p,'rb').read(); n=int.from_bytes(r[:8],'little'); print('size',os.path.getsize(p),'need',8+n)"
```

**报错 3：TypeError: data type 'bfloat16' not understood**

现象：用 safe_open 指定 numpy 框架读一个 BF16 模型，取张量时报这个。

原因：numpy 后端只映射 13 种 dtype，不含 BF16；numpy 本身也没有内置 bfloat16。

修法：换框架后端，或者装 ml_dtypes 后自己按 uint16 读原始字节再转换。快速判断文件里有没有 BF16，直接读 header：

```
python -c "import struct,json; r=open('m.safetensors','rb').read(); n=int.from_bytes(r[:8],'little'); d=json.loads(r[8:8+n]); print(sorted({v['dtype'] for k,v in d.items() if k!='__metadata__'}))"
```

**报错 4：SafetensorError: Unknown dtype "BF16". Supported dtypes: ...**

现象：自己构造 TensorSpec 写文件，传了 header 里的短码。

原因：TensorSpec 的 dtype 参数要 Python 名（bfloat16），header 里写的是短码（BF16），两套命名不通用。

修法：短码到 Python 名的对照是 F32 对应 float32、I64 对应 int64、BF16 对应 bfloat16、F8_E4M3 对应 float8_e4m3fn。传之前先过一遍映射表，别直接抄 header。

**报错 5：invalid shape, data type, or offset for tensor**

现象：手工改过 header 之后打不开。

原因：shape 的连乘乘以 dtype 字节宽度，必须等于 END - BEGIN。我试过声明 4 个 F32（应该 16 字节）却只给 [0, 8]，直接报这句。

修法：改 offsets 之前先算字节数。另外手写 header 时注意 JSON 里的重复键 —— 我试过两个同名键，后一个覆盖前一个，结果 offsets 不连续，报的是 invalid offset for tensor。README 明说「Duplicate keys are disallowed. Not all parsers may respect this.」

顺手给一张「误读别的文件」的对照表，都是同一台机器上试出来的：

```
pickle 文件  -> invalid header length
.npy 文件    -> header too large
空文件       -> header too small
随机二进制   -> header too large
纯 JSON 文本 -> header too large
```

最后一条值得留意：一个 73 字节的纯 JSON 文本文件，报的是 header too large，因为前 8 个字节 {"w": {" 被当成 u64 解出来是个天文数字。所以看到 header too large 别急着怀疑文件大，先怀疑「这根本不是 safetensors 文件」。

## 手工读一个文件：二十行可复制的代码

不用 safetensors 库，纯标准库加 numpy 就能把一个文件拆干净。这段代码我跑通了，输出与库的结果逐字节一致：

```
python -c "
import struct, json, numpy as np
DT = {'F32':np.float32,'F64':np.float64,'I64':np.int64,'I32':np.int32,'I16':np.int16,'I8':np.int8,'U8':np.uint8,'F16':np.float16}
raw = open('m.safetensors','rb').read()
n = int.from_bytes(raw[:8], 'little')
hdr = json.loads(raw[8:8+n].decode('utf-8'))
base = 8 + n
print('header', n, 'data', len(raw)-base)
for k, v in hdr.items():
    if k == '__metadata__': continue
    b, e = v['data_offsets']
    arr = np.frombuffer(raw[base+b:base+e], dtype=DT[v['dtype']]).reshape(v['shape'])
    print(k, v['dtype'], v['shape'], arr.ravel()[:6])
"
```

这段的价值不在于「不用库」，而在于它把三个偏移口径同时摆在一屏里：8 是前缀长度，n 是 header 长度，base+b 才是绝对偏移。你把它和库的输出对一遍，前面三处错位就再也不会犯。

顺带说一个边界：空张量是合法的。shape=[0] 的张量 data_offsets 是 [0, 0]，不占数据区；标量张量 shape=[]，占 4 个字节。只有 metadata 没有张量的文件也能生成，40 个字节，keys() 返回空列表。空字典则得到 16 个字节的文件（8 字节前缀加 {}）。

## 什么时候该用它

把 safetensors 和站内已经写过的两个格式摆在一起看，分工其实很清楚。

[GGUF 那篇](https://yaohehe.github.io/2026-11-22-gguf-header-tensor.html) 答的是「元数据读写为什么对不上」—— GGUF 把键值元数据和量化参数都塞进头部，读写两边对同一份数据的理解会漂移。safetensors 反过来，头部只描述布局、不描述语义，所以它不会漂移，但也帮不了你任何事。

[ONNX 那篇](https://yaohehe.github.io/2026-11-29-onnx-graphinput-initializer-opset.html) 答的是「计算图怎么描述」—— 节点、输入输出、算子集版本。safetensors 完全不碰计算图，它只管权重怎么存。

所以选型可以压成一句话：要跨框架、要零反序列化风险、要能只读一个张量，选 safetensors；要带量化参数和模型元信息、单文件自描述，选 GGUF；要把图和权重一起交给推理引擎，选 ONNX。

代价也要说清楚。safetensors 没有校验和、没有压缩、没有分片索引（分片是外面的 index.json 干的），格式层面也不存张量的语义名规范 —— model.layers.0.attn/权重 这种带点和斜杠甚至中文的名字我都试过，能存能读，全靠调用方自觉。安全性上它确实解决了 pickle 的任意代码执行问题，这是它存在的原始动机，但「安全」只覆盖反序列化这一步，不覆盖你按错误偏移切出来的数据。

还有一条实测出来的：大端数组会被静默转成小端再存。>f4 的数组存进去，header 写 F32，数据区是小端字节，读回来值是对的。这个转换发生在 _flatten 里的 byteswap(inplace=False)，是正确行为，但意味着「存进去的字节」和「你手上的字节」不一样 —— 如果你在算校验和，别拿原始数组的 tobytes() 去比。

## FAQ

**Q：.safetensors 和 pickle 格式的 .bin 能互相转吗，转了会丢什么？**

能转，丢的是反序列化安全和懒加载。pickle 转 safetensors 必须先把整个对象图反序列化出来（这一步就已经执行了任意代码），再逐张量写出去。反过来 safetensors 转 pickle 没有任何好处，只是把风险加回来。真要转，注意 pickle 里的非张量对象（优化器状态里的 Python 对象、自定义类）没有对应的 dtype，只能丢。

**Q：为什么我 keys() 的顺序和 xxd 看到的顺序不一样？**

因为 keys() 返回的是排序后的名字，不是物理顺序。物理顺序按 dtype 字节宽度从大到小分组（8 字节的类型排在 1 字节的前面），组内按名字排。要物理顺序用 offset_keys()。

**Q：data_offsets 的 END 是闭区间还是开区间？**

开区间，也就是「再往后一个」。张量字节数等于 END - BEGIN。所以 [0, 32] 是 32 个字节，不是 33 个。

**Q：文件里能不能塞非张量的东西，比如配置？**

只有 __metadata__ 这一个位置，而且是纯字符串到字符串的映射，值必须是 str。我试过传整数，直接 TypeError: argument 'metadata': 'int' object is not an instance of 'str'。要放结构化配置，序列化成 JSON 字符串塞进去，或者干脆放旁边一个 config.json。

**Q：mmap 和 pread 两种后端在 Windows 上有区别吗？**

在我这台机器上，numpy 后端两者行为几乎一样：读到的数据一致，耗时 1.1 毫秒对 0.7 毫秒（1 MB 张量），打开文件后删掉文件两者都还能读（因为打开时就持有了句柄），改磁盘字节后两者都读到新值。官方文档说 pread 在 Apple 芯片的 MPS 上有明显优势，Windows 上没有这个前提。传别的值会直接报 backend "bogus" is invalid (expected one of: "mmap", "pread")。

---

**实测边界**：Windows 11（10.0.26300）、CPython 3.13.14、safetensors 0.8.0（2026-06-09 发布，PyPI 当前 latest）、numpy 2.3.1。safetensors 装在隔离目录 tmp/stenv 里，没污染主环境。BF16 只验证了失败路径，没做正向读取 —— 本机没装 ml_dtypes，也没下真实模型（huggingface.co 在本机直连不通，全部证据改用 pypi.org 与 github.com）。torch 后端未测，本机无 torch，关于 force_contiguous=True 的说法来自上游 PR 描述，不是我实测。
