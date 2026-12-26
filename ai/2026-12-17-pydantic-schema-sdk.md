---
title: "同一份 pydantic schema，三家 SDK 在发送前各改了什么"
lang: zh-Hans
slug: 2026-12-17-pydantic-schema-sdk
published: 2026-12-17
html_url: https://yaohehe.github.io/2026-12-17-pydantic-schema-sdk.html
kind: technical
tags: [pydantic, JSON Schema, 结构化输出]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-17-three-sdks-rewrite-your-pydantic-schema-before-sen-en.html
---

你写了一个 pydantic 模型，Model.model_json_schema() 打出来的那份 JSON Schema，和你交给 SDK 的那份，经常不是同一份。中间隔着一层本地转换函数：它在请求发出去之前就把 schema 改了——有的补字段，有的删关键字，有的干脆在本机抛错，连网络都没碰。

上一轮我在 [pydantic 2.12 的 schema 合同与运行时九处落差](https://yaohehe.github.io/2026-12-14-pydantic-212-schema-22-13.html) 里量的是「schema 与 pydantic 运行时差多少」；更早的 [JSON Schema 校验层的八种通过](https://yaohehe.github.io/2026-11-19-json-schema.html) 量的是「校验器说通过时断言有没有执行」。这一篇换到发送前那一段：**你交出去的那份 schema，到对方手里已经被 SDK 改成了什么**。

我实际测试了 13 个 pydantic 模型，逐个过三家 SDK 的本地转换函数，再用 jsonschema 4.26.0 把变换前后的 schema 拿去校验同一批载荷。环境是 Windows 11 10.0.26300、CPython 3.13.14、pydantic 2.14.4、openai 3.71.0、anthropic 2.22.0、google-genai 3.11.0。全程没有 API 凭据，也没有发过一条真实请求：本文量的全部是「发送前的本地状态」，不是模型输出质量。

取证边界先说清楚：三家文档站里只有 Anthropic 的原文拿到手（docs.anthropic.com 的 llms-full.txt 全文）；platform.openai.com 与 developers.openai.com 本机恒 403，ai.google.dev 恒 000，所以 OpenAI 与 Gemini 的官方口径我只引用 SDK 发行版里的 docstring 与源码，不替官方补写清单。

**TL;DR**：① 三家 SDK 都在发送前改写 schema，但改法完全不同：OpenAI 只加不改（补 additionalProperties、把 required 改成全部属性、default 只删 null），Anthropic 只留白名单关键字（minimum、maxLength、pattern、multipleOf 全部删掉，塞进 description 的 {...} 里），Gemini 走 OpenAPI 3.0 子集，13 个模型里有 5 个在本机就抛错。② Anthropic 搬走约束之后，jsonschema 对越界载荷给出 PASS，但 SDK 的 parse_text 仍会用 pydantic 抛 ValidationError——约束从服务端搬到了客户端。③ Anthropic 会把 dict[str, int] 变成 properties 为空、additionalProperties 为 false 的对象，合法载荷反而被拒；官方文档明写建议改用「键值对数组」。④ Gemini 直接传 IntEnum 类能成功（变成字符串枚举），放进 BaseModel 字段就抛 ValidationError；递归模型展开后 children.items 是空 schema {}，子节点任意类型都能过。⑤ OpenAI 把有默认值的字段也写进 required，省略默认值的载荷在 strict schema 下直接失败；列表用 TypeAdapter(list[Item]) 才会补全 $defs。

*同一份 schema 的三条本地转换路径 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 一、三条转换路径，入口函数长什么样

三家 SDK 的改写都不是在黑盒服务端发生的，而是发行版里一个能直接调用的纯函数：

| 厂商 | 入口函数 | 内部做了什么 |
|---|---|---|
| OpenAI | openai.lib._pydantic.to_strict_json_schema(model) | 对 model_json_schema() 的结果跑一遍 _ensure_strict_json_schema(schema, path=(), root=schema) |
| Anthropic | anthropic.lib._parse._transform.transform_schema(schema) | parse() 里的 to_json_output_format() 调它，产出 {"type": "json_schema", "schema": ...} |
| Gemini | google.genai._transformers.t_schema(client, origin) | pydantic 模型先 model_json_schema()，再 process_schema()，最后 types.Schema.model_validate() |

Anthropic 的官方文档把这几步写得很直白（结构化输出页的「How SDK transformation works」）：先删掉不支持的约束（例如 minimum、maximum、minLength、maxLength），再把每条被删的约束加进该字段的 description（例如 {minimum: 100}），然后给所有对象补 additionalProperties: false，把字符串 format 过滤到白名单，最后「如果这个 helper 会校验响应，就用你原来的 schema 和全部约束校验一遍」。原文还有一句总结：**Claude receives a simplified schema, but a helper that validates responses still enforces every constraint in your code.**

OpenAI 这边的官方口径只有一句，写在 SDK 的字段说明里：Only a subset of JSON Schema is supported when strict is true.（openai/types/shared/response_format_json_schema.py）具体是哪个子集，文档站本机打不开，所以下面凡是 OpenAI 的行为，都是 SDK 源码实测，不是文档转述。

Gemini 的 Schema 模型说明写的是 Represents a select subset of an OpenAPI 3.0 schema object；同时 types.py 里又有一段新注释：JSON Schema 现在在 Gemini 平台与 Gemini API 都原生支持，推荐直接传 response_json_schema。也就是说这个 SDK 里并存着「老的 Schema 子集」与「新的原生 JSON Schema」两条路，本文测的是老路 response_schema。

## 二、实验设置：13 个模型，逐家对拍

13 个模型覆盖了日常最容易写出来的构造：带默认值的 MDefault、嵌套 $defs 的 MPlainNested、字符串枚举 MEnumStr、IntEnum 与整数 Literal（MEnumInt / MLitInt）、四类数值与字符串约束 MConstraints、uuid 与 date-time 格式 MFormat、dict[str, int]（MDict）、extra="forbid"（MExtraForbid）、自引用 MRecursive、二元组 MTuple、联合类型 MUnion、带 min/max 的数组 MArrayBound。

判定方法两步：第一步把三家转换函数的输出与源 schema 逐键比对，记录「改写」或「抛错」；第二步用 jsonschema 4.26.0 对同一批载荷校验，看约束还在不在。13 个模型跑完的结果：

| 模型 | OpenAI | Anthropic | Gemini |
|---|---|---|---|
| MDefault | 改写 | 改写 | 改写 |
| MPlainNested | 改写 | 改写 | 改写 |
| MEnumStr | 改写 | 改写 | 改写 |
| MEnumInt | 改写 | 改写 | **抛错** |
| MLitInt | 改写 | 改写 | **抛错** |
| MConstraints | 改写 | 改写 | **抛错** |
| MFormat | 改写 | 改写 | 改写 |
| MDict | 改写 | 改写 | **抛错** |
| MExtraForbid | 原样 | 原样 | 改写 |
| MRecursive | 改写 | 改写 | 改写 |
| MTuple | 改写 | 改写 | **抛错** |
| MUnion | 改写 | 改写 | 改写 |
| MArrayBound | 改写 | 改写 | 改写 |

统计：OpenAI 与 Anthropic 都是 0 抛错、12 个模型被改写（唯一原样的是本来就写了 extra="forbid" 的 MExtraForbid）；Gemini 13 个里 5 个直接抛错，占 38.5%。这个比例不是小概率事件，正好落在最常用的「加个范围约束」「用元组」「用 IntEnum 枚举」上。

## 三、OpenAI：required 被改成全部字段，default 只删 null

MDefault 定义了 a: int、b: str = "x"、c: int | None = None，源 schema 里 required 只有 ["a"]。过一遍 to_strict_json_schema 之后：

```
{
 "properties": {
  "a": {"title": "A", "type": "integer"},
  "b": {"default": "x", "title": "B", "type": "string"},
  "c": {"anyOf": [{"type": "integer"}, {"type": "null"}], "title": "C"}
 },
 "required": ["a", "b", "c"],
 "title": "MDefault",
 "type": "object",
 "additionalProperties": false
}
```

三处变化：required 从 ["a"] 变成 ["a", "b", "c"]；c 的 "default": null 被删掉；对象补上了 "additionalProperties": false。但 b 的 "default": "x" 还留着——源码注释写的是「strip None defaults」，只对 null 生效。

后果用 jsonschema 校验立刻能看到：载荷 {"a": 1} 在源 schema 下 PASS（b、c 有默认值），在 OpenAI 变换后的 schema 下 FAIL，报 'b' is a required property。MRecursive 也一样，children 有 default: []，变换后 required 变成 ["value", "children"]，而且根部的 $ref 被解开内联，$defs 里那一条 MRecursive 还留着。

同一套逻辑对嵌套模型也生效。给 addr: Addr = Field(description="收货地址") 加一句描述，$ref 旁边就多了兄弟键，OpenAI 的 SDK 会把 Addr 整个内联进 properties.addr，而 $defs.Addr 那份副本仍然留在根上没人引用。这是源码里那句注释的直译：we can't use $refs if there are also other properties defined。

顺带一个入口差异：直接传模型和传 TypeAdapter(list[Item]) 的结果结构不一样。后者会补出 $defs.Item、items.$ref，并把 qty（默认 1）也写进 required: ["sku", "qty"]。

## 四、Anthropic：约束没丢，改成一段散文塞进 description

MConstraints 的四个字段各带一条约束，源 schema 里是标准的 minimum、maximum、minLength、maxLength、pattern、multipleOf。过一遍 transform_schema 之后，它们全都不在关键字位置了，而是变成了 description 的尾巴：

| 字段 | 源 schema | Anthropic 变换后 |
|---|---|---|
| count | minimum: 1, maximum: 10 | description: "{maximum: 10, minimum: 1}" |
| title | minLength: 2, maxLength: 8 | description: "{maxLength: 8, minLength: 2}" |
| code | pattern: ^\d{3}$ | description: "{pattern: ^\d{3}$}" |
| ratio | multipleOf: 0.01 | description: "{multipleOf: 0.01}" |

如果字段本来就写了 description，两段会拼在一起，中间空一行："库存件数\n\n{maximum: 5, minimum: 1}"。字符串 format 走白名单（date-time、time、date、duration、email、hostname、uri、ipv4、ipv6、uuid 共 10 个），写一个白名单外的 credit-card，同样被塞进 description；enum 只保留原始类型（字符串与整数都留，但 type 字段会被去掉）。

数组上有个更细的口径：minItems 只认 0 和 1。MArrayBound 的 minItems: 1 保住了，maxItems: 3 被搬进 description 变成 {maxItems: 3}；二元组的 prefixItems 整段变成字符串 "{maxItems: 2, prefixItems: [{'type': 'integer'}, {'type': 'string'}], minItems: 2}"，数组的 items 约束彻底消失。

那约束到底还拦不拦得住？拿 jsonschema 对 Anthropic 变换后的 schema 校验越界载荷，结果是这样：

| 越界载荷 | 源 schema | Anthropic 变换后 | SDK 的 parse_text |
|---|---|---|---|
| count=0（低于 minimum 1） | FAIL | **PASS** | 抛 ValidationError |
| title 11 字符（超 maxLength 8） | FAIL | **PASS** | — |
| code="12a"（不匹配 pattern） | FAIL | **PASS** | — |
| tags 5 个元素（超 maxItems 3） | FAIL | **PASS** | — |
| pair=["s", 7]（元组成员类型对调） | FAIL | **PASS** | — |
| 额外字段 extra_key | FAIL | FAIL | — |

也就是说：**服务端看到的那份 schema 已经拦不住越界值，但客户端的 parse_text 在拿到结果后仍会用 pydantic 校验，越界值会在本地抛错**。我实测 parse_text('{"count": 0, ...}', MConstraints) 抛的是：

```
pydantic_core._pydantic_core.ValidationError
1 validation error for MConstraints
count
  Input should be greater than or equal to 1 [type=greater_than_equal, input_value=0, input_type=int]
```

所以这不是「静默出错」，而是「约束从服务端搬到了客户端」：模型可能先吐一个 0，你的程序在解析那一步崩掉。用 SDK helper 时有这层兜底；但如果你把原始 dict 直接塞进 output_config.format，这层校验就不存在了。

另外，additionalProperties: false 是给所有对象无条件补上的（13 个里有 12 个被改写，成功构造的对象全部带上了 false）。实测一个多出来的键 extra_key：pydantic 默认忽略额外字段所以 PASS，Anthropic 与 OpenAI 变换后的 schema 都 FAIL。

## 五、Anthropic 的一个副作用：dict 变成空对象

MDict 只有一个字段 scores: dict[str, int]。变换后它成了：

```
"scores": {"type": "object", "title": "Scores", "properties": {}, "additionalProperties": false}
```

additionalProperties 原来是 {"type": "integer"}，被 SDK 删掉换成了 false。于是任何一个正常的字典载荷，比如 {"scores": {"math": 90}}，在变换后的 schema 下都 FAIL，报 Additional properties are not allowed ('math' was unexpected)——合法数据被自己的 schema 拒了。

这不是缺陷而是官方设计。Anthropic 文档「Objects with arbitrary keys」一节写得很清楚：因为 additionalProperties 必须是 false，Claude 只能返回你列出来的键；而「A map, dictionary, or record type lists no keys, so the Python and TypeScript SDKs send it as an object with empty properties」，文档里还直接点名 Pydantic 的 dict 字段并建议改用嵌套模型。要保留任意键，官方给的办法是换成数组，每项写死 key 与 value 两个字段。

「声明的结构在运行时并不成立」这件事，[TypedDict 只是 dict：三份声明与 26 个用例](https://yaohehe.github.io/2026-12-02-typeddict-dict-json.html) 量过类型注解那一侧；这一节量的是另一侧：你的声明在本地成立，到了 SDK 的转换层里被改成了一个更窄的对象。

## 六、Gemini：13 个模型里 5 个在本机就过不去

Gemini 这边的错误不是「改写」，而是转换函数直接抛异常。types.Schema 的模型配置是 extra='forbid'（_common.py 里的 BaseModel.model_config），任何不在 Schema 字段表里的关键字都会变成一条 pydantic ValidationError。5 个失败的模型分三类：

| 模型 | 触发关键字 | 异常 |
|---|---|---|
| MConstraints | multipleOf | ValidationError · extra_forbidden |
| MTuple | prefixItems | ValidationError · extra_forbidden |
| MEnumInt | enum: [1, 2] | ValidationError · string_type |
| MLitInt | enum: [1, 2] | ValidationError · string_type |
| MDict | additionalProperties: {"type": "integer"} | ValueError（仅 Developer API 模式） |

前两类是字段表不全：Schema 里有 minimum、maximum、minLength、maxLength、pattern，但没有 multipleOf，也没有 prefixItems。第三类更有意思：Schema.enum 的类型是 list[str]，整数枚举一律被拒。

这里藏着一个自相矛盾：同一个 IntEnum，直接传给转换函数是成功的。实测 t_schema(client, Level) 返回 {'enum': ['1', '2'], 'title': 'Level', 'type': STRING}——SDK 走 _process_enum 把整数值转成了字符串；但把它当作 BaseModel 的字段（MLevel.level: Level），走的是 model_json_schema() 那条路，enum 里还是整数，于是抛 ValidationError。**同一个枚举，传类成功，进字段失败。**

第四类的阈值还跟模式有关：同样的 dict[str, int]，用 genai.Client(api_key=...)（Developer API，vertexai 为 False）调 t_schema 抛 ValueError；换成 genai.Client(vertexai=True, project=..., location=...) 调同一个函数，additionalProperties: {"type": "integer"} 原样通过。SDK 里那条 types.Schema.from_json_schema() 的路也一样：JSONSchema 模型本身没有 multipleOf 与 prefixItems 字段，换条路由仍然在同一处失败。

## 七、Gemini 的另外三处改写：展开 $ref、nullable、大写类型

幸存的 8 个模型也没被原样发出去：

**$ref 展开。** MPlainNested 的 addr 原来是 {"$ref": "#/$defs/Addr"}，$defs 里有 Addr 的定义；变换后 $defs 消失，Addr 的 properties 整段内联进 addr。多个属性（多于 1 个）的对象还会被注入 propertyOrdering: ["name", "addr"]，这是 Schema 自己的字段，不是 JSON Schema 标准关键字。

**null 改写。** MDefault.c 的 anyOf: [{"type": "integer"}, {"type": "null"}] 被折叠成 {"type": "INTEGER", "nullable": true}，anyOf 整个没了。也就是说在 Gemini 这条路上，「可空」不是联合类型而是 nullable 标志。

**类型变大写。** 输出里是 "type": "INTEGER"、"STRING"、"OBJECT"。拿这份输出直接喂 jsonschema.validate，连校验都起不来，check_schema 直接抛 SchemaError: 'INTEGER' is not valid under any of the given schemas。也就是说 Gemini 老路的产物是 OpenAPI 3.0 方言，不再是标准 JSON Schema，不能直接丢回 JSON Schema 生态的工具里。

**递归模型丢约束。** 这是最危险的一条。MRecursive 的 children.items 原来是 {"$ref": "#/$defs/MRecursive"}；SDK 的 visited_refs 在处理自引用时返回 None，对应的 _recurse 拿到 {} 就写进 items。实测变换后的 schema 里 children.items 就是空的 {}。后果：载荷 {"value": 1, "children": [{"value": "not-int", "children": []}]} 在源 schema 下 FAIL，在 Gemini 变换后的 schema 下 PASS——子节点的 value 写成字符串也拦不住。官方文档站打不开，这一条我只标实测，不替它解释。

## 八、同一条约束，三家各留下什么

把 13 个模型的对比结果压成一张表（✅ 保留原关键字，🟡 改写或降级，❌ 抛错）：

| 关键字 | 源 schema | OpenAI | Anthropic | Gemini |
|---|---|---|---|---|
| additionalProperties（false） | 按模型 | ✅ 补为 false | ✅ 补为 false | ✅ 仅原有字段保留 |
| additionalProperties（字典） | {"type":"integer"} | ✅ 原样保留 | 🟡 改成 false，字段变空对象 | ❌ Developer API 抛 ValueError |
| 有默认值的字段进 required | 否 | 🟡 改成必须 | ✅ 保持原样 | ✅ 保持原样 |
| default | 保留 | 🟡 只删 null | 🟡 搬进 description | ✅ 保留（nullable 字段除外） |
| pattern | 保留 | ✅ 保留 | 🟡 搬进 description | ✅ 保留 |
| minimum / maximum | 保留 | ✅ 保留 | 🟡 搬进 description | ✅ 保留 |
| minLength / maxLength | 保留 | ✅ 保留 | 🟡 搬进 description | ✅ 保留 |
| multipleOf | 保留 | ✅ 保留 | 🟡 搬进 description | ❌ extra_forbidden |
| minItems | 保留 | ✅ 保留 | 🟡 仅 0 / 1 保留 | ✅ 保留 |
| maxItems | 保留 | ✅ 保留 | 🟡 搬进 description | ✅ 保留 |
| prefixItems（元组） | 保留 | ✅ 保留 | 🟡 搬进 description | ❌ extra_forbidden |
| 整数 enum | 保留 | ✅ 保留 | ✅ 保留（去掉 type） | ❌ string_type；直接传枚举类可 |
| $defs / $ref | 保留 | ✅ 保留（带兄弟键时内联） | ✅ 保留 | 🟡 全部展开内联 |
| 自引用递归 | 保留 | ✅ 保留 | ✅ 保留（官方标为不支持） | 🟡 items 退化空 {} |
| 自定义 format | 保留 | ✅ 保留 | 🟡 仅 10 个白名单 | ✅ 原样传字符串 |
| 未知关键字的处置 | — | 不动 | 搬进 description | 抛 ValidationError |

表里有两处值得单独说。OpenAI 的「保留」只代表 SDK 没删，服务端认不认那些关键字本机验不了——官方只承认「strict 下支持一个子集」，具体清单要以它们的 Structured Outputs 指南为准；Anthropic 的官方文档则明确把数值约束、字符串约束、除 0/1 以外的数组约束、递归 schema 都列在 Not supported 里，并写明直接传原始 schema 会收到 400。Gemini 那一列的「✅ 保留」同理，只代表 Schema 模型收得下。

## 九、六个真实报错，原文照抄

**1. Gemini 的 additionalProperties 报错**（MDict，Developer API 模式；原文就是两个逗号）：

```
ValueError: additionalProperties is only supported in Gemini Enterprise Agent Platform mode, , not in Gemini Developer API mode.
```

**2. Gemini 的 multipleOf 报错**（MConstraints）：

```
ValidationError: 1 validation error for Schema
properties.ratio.multipleOf
  Extra inputs are not permitted [type=extra_forbidden, input_value=0.01, input_type=float]
```

**3. Gemini 的 prefixItems 报错**（MTuple）：

```
ValidationError: 1 validation error for Schema
properties.pair.prefixItems
  Extra inputs are not permitted [type=extra_forbidden, input_value=[{'type': 'integer'}, {'type': 'string'}], input_type=list]
```

**4. Gemini 的整数枚举报错**（MLitInt，MEnumInt 同形）：

```
ValidationError: 2 validation errors for Schema
properties.n.enum.0
  Input should be a valid string [type=string_type, input_value=1, input_type=int]
properties.n.enum.1
  Input should be a valid string [type=string_type, input_value=2, input_type=int]
```

**5. Gemini 输出喂回 jsonschema 的报错**（类型大写）：

```
jsonschema.exceptions.SchemaError: 'INTEGER' is not valid under any of the given schemas
```

第六个留给 Anthropic，是客户端兜底那一步的原文：pydantic_core._pydantic_core.ValidationError: 1 validation error for MConstraints，细节是 count 字段 Input should be greater than or equal to 1 [type=greater_than_equal, input_value=0, input_type=int]。

## 十、照着改：同一份模型喂三家的写法

1. **OpenAI 侧**：把有默认值的字段显式写出来，或者改成 Optional[...] = None，别指望 strict 会替你保留「可以省略」。发送前先跑一遍 to_strict_json_schema(Model)，断言 required 集合是你想要的；dict[str, int] 在 OpenAI 这边 additionalProperties 不会被改成 false（它只补缺不覆盖），要么改成嵌套模型，要么接受这条规则不在 schema 里。

2. **Anthropic 侧**：约束留在 pydantic 模型上没问题，但要知道它只在你调用 parse() 时由客户端兜底；直接传 dict 给 output_config.format 就没有这层兜底。dict 字段一律换掉，按官方写法改成 [{"key": ..., "value": ...}] 的数组；多出来的字段会被 additionalProperties: false 挡下，这一点与 pydantic 默认的「忽略多余字段」不一致。

3. **Gemini 侧**：multipleOf 改写成 minimum/maximum 加业务侧校验；元组 tuple[int, str] 换成两个具名字段或 list[Union[...]]；整数枚举先在模型里转成字符串枚举，或者只把枚举类直接传给 response_schema；dict 字段在 Developer API 下不可用，改数组或显式固定键；自引用树结构不要指望 children.items 还有约束。长远看，SDK 注释已经指向 response_json_schema 这条原生 JSON Schema 的新路。

4. **通用一条**：把三家转换函数的输出在测试里打印出来存档。这层改写是本地纯函数，不需要凭据、不需要网络，适合放进 CI 当一个快照断言——required 变没变、additionalProperties 补没补、description 里有没有多出花括号，一次断言就看得见。

## 十一、本文没测到的部分

没有 API 凭据，没有发过任何真实请求，所以「服务端收到改写后的 schema 会不会 400」一律没验；OpenAI 与 Gemini 的文档站本机不可达，两家关于「支持哪些关键字」的官方清单我没读到，只能以 SDK 发行版为据。只测了 Python SDK 的三个版本，没测 TypeScript、Java、Ruby；没测流式接口、没测 tool calling 的 strict 分支、没测 Anthropic 的 stream() 辅助函数；模型只取了 13 个常见写法，没覆盖 const、oneOf、allOf、patternProperties 这些更冷的关键字。版本号会变，升级 SDK 前建议按第十节第 4 条把三家的变换结果重新打印一遍。

## 十二、常见问题

**Q：为什么我写的 b: str = "x" 到了 OpenAI 那边变成必填？**

strict 模式下 SDK 会把每个对象的 required 重写成全部属性名。默认值只影响 pydantic 本地解析，不影响发出去的 schema。要么接受每次都显式给出该字段，要么用 Optional 显式表达「可以没有」。

**Q：Anthropic 把 minimum 删了，是不是约束就不生效了？**

分两层看：发给 Claude 的 schema 里确实没有了，服务端不再靠它约束输出；但 SDK 的 parse() 在拿到响应后会用你原来的 pydantic 模型再校验一次，所以越界值会在本地抛 ValidationError，而不是静默通过。用原始 dict 直接传 output_config.format 就没有这层兜底。

**Q：Gemini 为什么连 multipleOf 都过不去？**

response_schema 走的是 types.Schema 这套 OpenAPI 3.0 子集，字段表里有 minimum、maximum、pattern，没有 multipleOf、prefixItems；模型配置又是 extra='forbid'，多一个字段就是 ValidationError。改用 response_json_schema 那条原生 JSON Schema 的路，或把约束挪到业务校验里。

**Q：dict[str, int] 三家都能用吗？**

三家都不省心。OpenAI 的 SDK 保留你写的 additionalProperties: {"type": "integer"}（strict 要求 false 的那条它不替你改）；Anthropic 把它改成 false 并把 properties 清空，结果是只能返回 {}；Gemini 在 Developer API 下直接抛 ValueError。要么枚举键，要么按官方建议改成键值对数组。
