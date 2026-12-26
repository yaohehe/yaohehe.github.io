---
title: "strict 模式的受支持关键字边界：三家 SDK 实测六个报错"
lang: zh-Hans
slug: 2026-12-22-strict-sdk
published: 2026-12-22
html_url: https://yaohehe.github.io/2026-12-22-strict-sdk.html
kind: technical
tags: [结构化输出, JSON Schema, 踩坑复盘]
has_affiliate_links: false
---

本文不涉及任何推广链接，只记录我在本机复现并经官方文档与官方 issue 交叉核对的 strict 模式关键字边界。

**TL;DR**：strict 模式不是一份通用的 JSON Schema 子集，而是三家各自实现的一套语法约束。我实际测试的结论是：同一个 oneOf 在 OpenAI SDK 里被静默跳过严格递归、在 Anthropic 官方口径里直接 400、在 google-genai 里要么抛 ValueError 要么静默变成空 Schema()；extra="allow" 会让 OpenAI SDK 放过 additionalProperties: true；自引用 $ref 带兄弟 description 会直接 RecursionError。下面六个报错全部有复现命令与改法。

*严格 Schema 离线排错链路 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 环境、版本与证据边界

所有实测在 Windows 11 + CPython 3.13.14 上完成，依赖装在同一隔离目录 tmp/sdenv，版本逐一定死：

- openai 3.71.0（openai.lib._pydantic.to_strict_json_schema 与私有 _ensure_strict_json_schema）
- anthropic 2.22.0（Anthropic().messages.parse 的本地参数检查）
- google-genai 3.11.0（types.JSONSchema / types.Schema.from_json_schema）
- pydantic 2.14.4、jsonschema 4.26.0

复现命令（不需要任何 API Key，全部是本地构造与本地校验）：

```
python -m pip install "openai==3.71.0" "anthropic==2.22.0" "google-genai==3.11.0" "pydantic==2.14.4" "jsonschema==4.26.0"
python -c "from openai.lib._pydantic import to_strict_json_schema; print(to_strict_json_schema.__name__)"
```

证据分三层：**官方文档**（Anthropic「Structured outputs schema rules」与「Troubleshooting structured outputs」、OpenAI「Structured model outputs」）、**官方仓库 issue**（openai/openai-python#2740、#4272、googleapis/python-genai#1807）、**本机实测**。我没有调用任何远端模型，因此凡涉及服务端 400 的报错，都明确标出「来自官方 issue 原文」还是「本机复现」，不把两者混写。这与我此前在 [pydantic 合同生成层](https://yaohehe.github.io/2026-12-14-pydantic-212-schema-22-13.html) 里坚持的口径一致：先分清声明、转换与校验三层，再谈谁放过了坏数据。

## 三家 strict 并不是同一份 JSON Schema 子集

最容易踩的坑，是把「strict 模式」当成 JSON Schema 的一个标准化 profile。实际并不是。

Anthropic 官方文档把支持与不支持逐条列清：支持基础七种类型、enum / const、anyOf / allOf、$ref / $defs / definitions、default、九种字符串 format、pattern 以及数组 minItems（仅 0 和 1）；明确返回 400 的包括递归 $defs、oneOf、not、与 type / properties 同层的 anyOf、冲突的 allOf、复杂类型枚举、外部 $ref、数值约束（minimum / maximum / multipleOf）、超过 minItems 0/1 的数组约束，以及 additionalProperties 非 false。同一页还写了一句极关键的话：**API 接受 minLength 与 maxLength，但不强制执行**，所以字符串长度必须自己在业务代码里补校验。

OpenAI 的入口则是 text.format 里 type: "json_schema" 加 strict: true（旧端点为 response_format.json_schema.strict），官方要求每个对象显式 additionalProperties: false 且 required 覆盖全部 properties；SDK 侧靠 to_strict_json_schema／_ensure_strict_json_schema 做本地改写，其源码只递归 $defs、definitions、properties、items、anyOf、allOf 与带兄弟键的 $ref。

Gemini 的 google-genai 3.11.0 提供了两套互不相同的入口：response_schema 走 types.Schema（26 个字段），response_json_schema 接受原生 JSON Schema；中间转换 types.Schema.from_json_schema 先过 types.JSONSchema（24 个字段）的 Pydantic 白名单。raise_error_on_unsupported_field 默认为 False，这正是静默改写的高发区。

三家差异不是「谁更严格」，而是**拒绝的位置不同**：Anthropic 在服务语法编译期返回 400，OpenAI 在本地 SDK 转换期改写或漏改，Gemini 在 Pydantic 模型解析期就拒收未知关键字。要系统理解「声明与校验为什么不是一回事」，可以接着看 [JSON Schema 文档校验八处放行](https://yaohehe.github.io/2026-11-19-json-schema.html)；而 [三家 SDK 如何改写 Pydantic 模型](https://yaohehe.github.io/2026-12-17-pydantic-schema-sdk.html) 讲的上游变换层，正是本文六个报错的发生地。

## Troubleshooting：六个真实报错与改法

下面每条都给出「报错原文 → 触发条件 → 原因 → 可复制改法」。标【本机复现】的是我在这台机器上跑出来的；标【官方 issue 原文】的是服务端报错，我未持有凭据，不冒充实测。

### 报错 1：`additionalProperties` 为 true，SDK 没有修【本机复现 + 官方 issue】

触发代码：

```
from pydantic import BaseModel, ConfigDict
from openai.lib._pydantic import to_strict_json_schema

class AllowModel(BaseModel):
    model_config = ConfigDict(extra="allow")
    field: str

print(to_strict_json_schema(AllowModel))
```

本机输出里 "additionalProperties": true 原封不动留着。原因在 openai 3.71.0 的 _ensure_strict_json_schema：它只在 "additionalProperties" not in json_schema 时才补 False，遇到显式 True 不覆盖。把它送进服务端，官方 issue openai/openai-python#2740 给出的 400 原文是：

```
BadRequestError: Error code: 400 - {'error': {'message': "Invalid schema for response_format 'MyClass': In context=(), 'additionalProperties' is required to be supplied and to be false.", 'type': 'invalid_request_error', 'param': 'response_format', 'code': None}}
```

改法：把 extra="allow" 改回 extra="forbid"（或默认 ignore），或在发请求前递归强制：

```
def close_objects(schema):
    if isinstance(schema, dict):
        if schema.get("type") == "object":
            schema["additionalProperties"] = False
        for v in schema.values():
            close_objects(v)
    elif isinstance(schema, list):
        for v in schema:
            close_objects(v)
    return schema
```

### 报错 2：自引用 `$ref` 带兄弟 `description` 直接爆栈【本机复现 + 官方 issue】

```
from pydantic import BaseModel, Field
from openai.lib._pydantic import to_strict_json_schema

class Tree(BaseModel):
    child: "Tree" = Field(description="a child")

Tree.model_rebuild()
to_strict_json_schema(Tree)   # RecursionError
```

本机报错原文：RecursionError: maximum recursion depth exceeded。对照实验：把 Tree 换成 next: "Node | None" = Field(default=None, description="next node")，$ref 被包在 anyOf 里、不带兄弟键，同一函数正常返回。

原因是 _ensure_strict_json_schema 遇到 $ref 且有超过一个键时，先解析目标定义，再用当前字典的同名键覆盖后原地回写并继续递归，没有任何「当前正在展开哪个 $ref」的访问集合；自引用且带兄弟键时展开永远不收敛。这正是 openai/openai-python#4272（2026-11-15 仍 open）记录的第一条缺陷。改法：把 description 移到被引用模型自身，或让 $ref 不带兄弟键（用 anyOf 包装）；若必须用自引用，先自己写带 seen 集合的展开器再送 strict 转换。

### 报错 3：`oneOf` 内联对象被静默跳过严格递归【本机复现 + 官方 issue】

直接调用 _ensure_strict_json_schema 处理一份带内联 oneOf 的字典，产物里顶层补了 "additionalProperties": false，但 oneOf 分支里的对象既没有 additionalProperties: false，也没有补全 required。同样的事发生在 prefixItems 上。原因就是前面列出的递归白名单里没有 oneOf 与 prefixItems（openai/openai-python#4272 第三条）。

而 Anthropic 官方口径更直接：oneOf 属于「Unsupported features」，返回 400，要求改用 anyOf。也就是说同一份 oneOf，OpenAI SDK 侧是**静默漏改**，Anthropic 侧是**明确拒绝**——前者比后者更危险，因为本地全绿。改法：把判别联合改写为带判别字段的 anyOf 扁平结构，并在发送前递归自查每个对象节点。

### 报错 4：`one_of` 在 Gemini 里抛 ValueError，默认参数下却静默变空 Schema【本机复现】

```
from google.genai import types

js = {"oneOf": [{"type": "string"}, {"type": "integer"}]}
obj = types.JSONSchema.model_validate(js)
types.Schema.from_json_schema(json_schema=obj, api_option="GEMINI_API",
                              raise_error_on_unsupported_field=True)
```

报错原文：

```
ValueError: JSONSchema field "one_of" is not supported by the Schema object. And the "raise_error_on_unsupported_field" argument is set to True. If you still want to convert it into the Schema object, please either remove the field "one_of" from the JSONSchema object, leave the "raise_error_on_unsupported_field" unset, or try using response_json_schema instead.
```

把 raise_error_on_unsupported_field=True 去掉，同一行**不抛任何异常**，返回 Schema() ——一个空对象，约束全部消失。types.JSONSchema 有 24 个字段、types.Schema 有 26 个，差集是 one_of / unique_items（只在前者）与 example / nullable / property_ordering（只在后者）；from_json_schema 的 docstring 也写着「not included in the JSONSchema class are ignored」。改法：打开 raise_error_on_unsupported_field=True，或者改用 response_json_schema 直接传原生 JSON Schema。

### 报错 5：`multipleOf` 等五个关键字连 `JSONSchema` 都进不去【本机复现】

我用十个常见关键字跑 types.JSONSchema.model_validate，multipleOf、patternProperties、propertyNames、prefixItems、unevaluatedProperties 五个直接抛 ValidationError: ... Extra inputs are not permitted（50%）；加上报错 4 的 oneOf，**六成用例在严格开关下被拦**。报错原文示例：

```
1 validation error for JSONSchema
properties.a.multipleOf
  Extra inputs are not permitted [type=extra_forbidden, input_value=0.5, input_type=float]
```

这与 Anthropic 官方「数值约束返回 400」在结论上一致，但拒绝层完全不同：Gemini 在 Pydantic 解析期就拒，根本没到 API。改法：数值与数组元组约束一律移到解码后的业务校验层，不要指望语法约束替你兜底。

### 报错 6：大写类型喂给 jsonschema 抛 SchemaError【本机复现 + 官方 issue】

from_json_schema 产出的 Schema 里类型是枚举大写形态（<Type.INTEGER: 'INTEGER'>）。把它序列化成字典直接喂 jsonschema 4.26.0：

```
SchemaError: 'INTEGER' is not valid under any of the given schemas
On schema['properties']['a']['type']: 'INTEGER'
```

原因：jsonschema 按 JSON Schema 元模式校验，只认小写 integer。改法：转换前先 lower 化类型字段，或者干脆走 response_json_schema 保留原始小写类型。另一个真实边界来自 googleapis/python-genai#1807：复杂联合类型在 GEMINI_API 与 VERTEX_AI 两个后端表现不同，Vertex 侧服务端报 400 INVALID_ARGUMENT ... schema didn't specify the schema type field，所以切换 api_option 后必须重新验一遍，不能假定结果一致。

### 附：Anthropic 侧两条官方明确记载的错误

Anthropic 官方文档把两条精确文案写得很清楚，我照录而不冒充本机实测：一是 output_format 从 beta 迁到 output_config.format 后，Python SDK v1.0+ 传 schema 字典会抛 TypeError（本机 anthropic 2.22.0 实测原文为 ` output_format must be a type; pass a schema dict as output_config={'format': ...} instead ）；二是语法规模超限时返回 Schema is too complex for compilation.，显式限额为每请求 20 个 strict 工具、24 个可选参数、16 个联合类型参数，编译超时 180 秒。此外，超过 Claude 5.5 的模型还可能返回 stop_reason: "schema_enforcement_failed"`，官方要求直接丢弃响应且不要执行其中的工具调用。

## 三层边界对照：关键字到底在哪一层被拒

把六个报错按「拒绝发生的位置」重排，比按供应商排更利于排障：

| 关键字 / 写法 | OpenAI SDK 3.71.0 本机 | Anthropic 官方文档 | google-genai 3.11.0 本机 |
|---|---|---|---|
| additionalProperties: true | extra="allow" 时不覆盖 | 400，必须 false | 转换为空 Schema(type=OBJECT) |
| oneOf | 内联分支不递归，静默漏改 | 400，改用 anyOf | 严格开关抛 ValueError，默认返回 Schema() |
| multipleOf | Pydantic 可产出，需服务端判 | 400，数值约束不支持 | ValidationError 进不了 JSONSchema |
| prefixItems | 内联分支不递归 | 数组约束仅 minItems 0/1 | ValidationError 进不了 JSONSchema |
| pattern | 原样透传 | 支持有限正则子集 | 保留 pattern 字段 |
| minLength / maxLength | 原样透传 | 接受但不强制 | 保留 min_length / max_length |
| 自引用 $ref + 兄弟键 | RecursionError | 递归 $defs 返回 400 | 另见官方 issue #1807 的后端差异 |

表中最值得盯的是「静默」那一列：Gemini 默认 raise_error_on_unsupported_field=False 会把 oneOf 变成空 Schema()，OpenAI SDK 不遍历内联 oneOf / prefixItems，Anthropic 接受 minLength / maxLength 却不执行。三者都不会给你一个「我放弃了这条约束」的提示，所以**下游二次校验不是可选项**。

## 一份可离线复现的诊断脚本

下面这段脚本不联网、不花 token，能在改动 schema 后先跑一遍本地闸门。它与我写文章时用的 tmp/strict-probe*.py 同口径：

```
from pydantic import BaseModel, ConfigDict
from openai.lib._pydantic import to_strict_json_schema
from google.genai import types
import jsonschema

class Draft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str

def check(model_cls):
    raw = model_cls.model_json_schema()
    oa = to_strict_json_schema(model_cls)
    assert oa.get("additionalProperties") is False, "OpenAI strict: 顶层未封死"
    for node in (oa.get("$defs") or {}).values():
        if node.get("type") == "object":
            assert node.get("additionalProperties") is False, "OpenAI strict: $defs 未封死"
    g = types.Schema.from_json_schema(
        json_schema=types.JSONSchema.model_validate(raw),
        raise_error_on_unsupported_field=True,
    )
    jsonschema.validate({"code": "A1"}, {"type": "object", "properties": {"code": {"type": "string"}}})
    print("Local strict gate OK:", oa.get("title"), g.type)

check(Draft)
```

如果这段脚本在你的 Draft 上抛 RecursionError 或 ValidationError，先别急着改 API 参数——问题在本地转换层，换供应商也救不了。

## 什么时候该换 response_json_schema

google-genai 3.11.0 的 GenerateContentConfig 同时提供 response_schema（可接收 types.Schema、Pydantic 类型或字典）与 response_json_schema（Optional[Any]）。前者会经过 types.Schema 的字段裁剪，后者按 SDK docstring 的建议直接传 JSON Schema，适合两种场景：

- 你的 schema 使用了 oneOf / unique_items 这类 JSONSchema 有而 Schema 没有的字段，且你确认目标模型支持原生 JSON Schema；
- 你需要在不同供应商之间共享同一份原始 JSON Schema，不希望某一家 SDK 先做一次静态裁剪。

代价是：绕过 types.Schema 的同时也绕过了它的本地字段检查，服务端是否接受要看具体模型与后端（再次提醒 #1807 的 GEMINI_API / VERTEX_AI 差异）。所以我的做法是**双轨**：默认走 response_schema + raise_error_on_unsupported_field=True 做本地闸门，只有确需原生字段时才切 response_json_schema，并在切换后补一次真实请求验证。

## 选型决策：先定关键字，再定供应商

反过来从业务约束挑供应商，比写完 schema 再四处打补丁省事得多：

- 需要 pattern、有限正则、anyOf / allOf 与 $ref 复用：Anthropic 官方清单覆盖最明确，但要避开递归 $defs、oneOf 与数值约束，并把 minLength / maxLength 放到业务层。
- 需要 Pydantic 模型直接驱动、且字段尽量扁平：OpenAI 的 to_strict_json_schema 本地改写最省事，但务必避免 extra="allow" 与自引用 $ref + 兄弟描述。
- 需要原生 JSON Schema 直通或 Vertex / Gemini 双后端：优先评估 response_json_schema，并把 api_option 当成独立变量分别验证。
- 三家都要支持：只取交集——type、properties、required、additionalProperties: false、items、enum / const、description / title，可选项一律用 ["<type>", "null"] 表达并全部列入 required，任何数值、长度、正则约束都在解码后二次校验。

本篇补的是「上游变换之后，关键字边界在哪一层被拒」这一层，不再重答上游 Pydantic 模型怎么被改写。

## 上线前的十一条自查

- 锁定并打印四个版本号：openai、anthropic、google-genai、pydantic。
- 每个对象节点（含 $defs 与嵌套 items）都有 additionalProperties: false，Pydantic 侧不含 extra="allow"。
- 每个对象的 required 覆盖全部 properties，可选项用 ["<type>", "null"] 表达。
- 全文搜 oneOf 与 prefixItems；有则改写为 anyOf 或扁平数组，并对内联对象补严格字段。
- 全文搜 $ref 且同一字典还有其他键；有则把兄弟键移到目标定义，或改 anyOf 包装。
- 搜 multipleOf / minimum / maximum / minItems / maxItems / uniqueItems，全部移到业务层校验。
- Gemini 路径显式传 raise_error_on_unsupported_field=True，不要留在默认 False。
- 不要直接把 types.Schema 的枚举大写类型喂给 jsonschema；先 lower 化或走原生 JSON Schema。
- Anthropic 路径用 output_config 而非 beta 的 output_format 字典；只解析 stop_reason == "end_turn" 的响应。
- 超限时按官方顺序处理：减少 strict 工具、减少可选参数、扁平化嵌套、拆分请求，而不是盲目重试。
- 把「语法合法」与「业务合法」分开断言：strict 只保证前者，后者永远由你自己的校验器负责。

## FAQ

**Q：strict 模式能替代业务层校验吗？**

A：不能。Anthropic 官方明确写着 minLength / maxLength 接受但不强制执行；OpenAI 官方文档也提醒应用仍需校验 schema 未表达的业务规则。语法合法与业务合法是两件事。

**Q：为什么 Pydantic 生成的 schema 在本地全绿，发到服务端却 400？**

A：两类原因最常见。一是本地 SDK 转换漏改，例如 extra="allow" 留下 additionalProperties: true（#2740）或内联 oneOf 未递归（#4272）；二是服务端子集比 JSON Schema 窄，例如 oneOf、not、数值约束。自测时先把发出去的最终 schema 字典打印出来，不要只看模型定义。

**Q：raise_error_on_unsupported_field 应该长期打开吗？**

A：在 response_schema 路径上建议常开并纳入 CI。它默认 False 时，oneOf 会被静默转换成空 Schema()，没有任何异常或日志，问题要到线上才暴露。

**Q：三家都支持的最小交集是什么？**

A：type、properties、required、additionalProperties: false、items、enum / const、description / title，根必须是 object。可选项写成可空联合并列入 required；日期与邮箱等 format 各家允许集合不完全一致，跨供应商时建议仅作注释并自行校验格式。

## 结语

strict 模式真正的坑，不在「某家不支持某个关键字」，而在**拒绝发生在不同层，且两处静默、一处报错**：Gemini 把 oneOf 变成空 Schema()，OpenAI SDK 不递归内联 oneOf / prefixItems，Anthropic 则要等服务端 400。把版本号、最终 schema 字典与二次校验三件事固定下来，就能把这六个报错挡在上线之前。
