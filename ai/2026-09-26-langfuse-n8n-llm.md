---
title: "我用 Langfuse 给自托管 n8n 工作流加上了全链路追踪：从瞎猜到看得见每一次 LLM 调用的完整复盘"
lang: zh-Hans
slug: 2026-09-26-langfuse-n8n-llm
published: 2026-09-26
html_url: https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html
kind: technical
tags: [Langfuse, 可观测性, 自托管, Docker]
has_affiliate_links: false
---

我的 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 实例跑在自托管环境里，上面挂着三条内容自动化流程。上个月它们开始变得"不听话"：同样是每天 6 点触发，有时 40 秒跑完，有时要 3 分钟，偶尔还会静默失败——工作流显示绿色，但下游文章根本没生成。

我花了整整一个周末才定位到问题。根本原因不是 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 本身，而是**我没有任何可观测性**：我不知道哪一步慢、哪次 LLM 调用在重试、token 到底烧在了哪里。

这篇文章是我给自托管 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 接入 Langfuse 的完整记录。所有命令和配置都来自我实际跑通的环境，本文没有任何联盟链接或商业推广。

## 为什么 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 的默认日志不够用

[n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 自带的执行记录（Executions）能告诉你工作流整体成功还是失败，但当你调用了 LLM，它留下的信息极其有限：

- 你看到"AI Agent 节点耗时 87 秒"，但不知道这 87 秒里是**一次慢调用**还是**五次重试**
- 你看不到 prompt 的实际内容，也就无法复盘"为什么这次输出跑偏了"
- token 消耗是一笔糊涂账，直到月底账单出来才吓一跳

我最初的做法是在每个 HTTP 节点后加一个 Code 节点，手动打印状态码。这个土办法的问题很明显：**它会污染工作流结构，而且每次改 prompt 都要同步改日志代码**。

我需要的是一个旁路方案：不改业务逻辑，就能看到每一次 LLM 调用的输入、输出、耗时和 token。

## 前置条件与架构选择

在动手之前需要确认三件事：

**1. [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 的部署方式**

我的是 Docker Compose 部署。如果你用 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) Cloud，下面的自托管步骤不适用，但 Langfuse 接入的配置项是通用的。

**2. Langfuse 的部署位置**

Langfuse 有 Cloud 和自托管两种。我从一开始就选自托管，理由是工作流里的 prompt 包含我的内容策略，不适合外发。自托管可以用官方的 Docker Compose 一键起。

**3. 网络连通性**

这是最容易忽略的一点。[n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 容器要能访问 Langfuse 的地址。如果你和我一样把两者放在同一台机器上，用 Docker 网络互通即可；如果分开部署，注意不要用 localhost——因为**容器内的 localhost 指向容器自己**。

## 第一步：起一个自托管 Langfuse

Langfuse 官方仓库提供了 Docker Compose 方案。我在一台 2C4G 的机器上直接拉取官方 compose 文件启动：

```
git clone https://github.com/langfuse/langfuse.git
cd langfuse
docker compose up -d
```

启动后默认监听 3000 端口。**这里有个坑**：如果你的 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 也占了 3000，需要先改端口映射。我的环境里 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 用的是 5678，所以没冲突。

启动完成后访问 Langfuse 的 Web 界面，创建组织、项目，然后在项目设置里生成一对 API Key：Public Key 和 Secret Key。**这两个值只显示一次，先存好。**

## 第二步：把 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 接到 Langfuse

这里我踩了第一个真实的坑，先说结论再说过程。

**报错一：连接被拒绝（ECONNREFUSED）**

我第一次配置时，在 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 的环境变量里填了 LANGFUSE_HOST=http://localhost:3000，结果工作流一跑就报错：

```
Error: connect ECONNREFUSED 127.0.0.1:3000
```

原因很直接：[n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 跑在 Docker 容器里，容器内的 localhost 是容器自身，不是宿主机。**修复方法**是把地址改宿主机在 Docker 网络里的名字。如果你用 docker-compose 编排两个服务，可以直接用服务名：

```
LANGFUSE_HOST=http://langfuse-server:3000
```

因为我的 Langfuse 是用它自己的 compose 起的独立栈，我选择把 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 容器加入同一个 Docker 网络，然后在 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 里用容器名加端口访问。改完重启 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 容器，连接立刻通了。

**报错二：[n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 的 AI 节点不产生 trace**

连接通了之后，我期待在 Langfuse 里看到数据，结果**一片空白**。工作流明明跑了，Langfuse 里什么都没有。

排查后发现：**[n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 的 Langfuse 集成需要通过对应的节点或显式配置追踪，不是全局开关**。仅设置环境变量不足以让所有 AI 调用自动上报。[n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 社区里有专门的讨论帖讲这个（来源：community.[n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html).io 的 "Capturing [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) flows with observability" 与 "Deep [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) observability with OpenTelemetry" 两篇）。

我的解决路径是采用 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 的 Langfuse 专用节点/集成方式，把需要追踪的 LLM 调用显式挂上去。Langfuse 官方文档中有一页专门讲 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 节点用法（来源：langfuse.com/docs/prompt-management/features/[n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html)-node），按它配置后，trace 立刻出现了。社区还有一个第三方包 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html)-nodes-openai-langfuse（来源：github.com/rorubyy/[n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html)-nodes-openai-langfuse），但考虑到维护活跃度，我最终选了官方路径。

## 第三步：读 trace 找出真正的瓶颈

接好之后，我第一次真正"看见"了工作流。三个发现直接解决了我最初的问题：

**发现一：慢的不是 LLM，是重试**

我一直以为 3 分钟那次是模型慢。看 trace 才发现，那次是同一个调用**重试了四次**，每次都超时。根因是我的 prompt 太长导致处理时间超过了默认超时。**把超时阈值调上去之后，重试消失，单次耗时稳定在 45 秒左右。**

**发现二：token 消耗高度集中**

按 token 排序后我看到，三条流程里有一条占了 **70% 以上的 token 消耗**，而它产出的文章质量并不比别人高。**我直接把那条流程的 prompt 砍掉了三分之一冗余上下文，月度消耗明显下降。**

**发现三：静默失败有了痕迹**

之前那些"绿色但没产出"的执行，在 trace 里显示 LLM 返回了空字符串。这不是 [n8n](https://yaohehe.github.io/2026-09-26-langfuse-n8n-llm.html) 的 bug，是模型在特定输入下返回了空响应。**知道这一点之后，我在工作流里加了一个空值校验分支，问题再没出现过。**

## 踩坑清单（可直接照做）

我把这次接入的经验整理成一份检查清单：

- **不要用 localhost 连接跨容器服务**，用 Docker 服务名或容器名
- **API Key 只显示一次**，创建后立即存入密钥管理，不要写在 compose 文件里提交
- **环境变量不等于自动追踪**，需要在工作流里显式挂接 Langfuse 节点
- **Langfuse 自身也要持久化**，默认 compose 用的是容器内数据库，重启会丢数据，生产环境务必挂载 volume
- **先看重试次数再看单次耗时**，很多"慢"其实是重试堆出来的

## 值不值得做

我的答案是值得，但有前提。

如果你只有一两条简单工作流、LLM 调用很少，为它专门起一个 Langfuse 实例维护成本偏高。但只要你的工作流满足以下任一条，我就建议做：

- 有多个 LLM 调用串联，需要定位是哪一步拖慢的
- 对 token 成本敏感，需要知道钱花在哪
- 出现过"执行成功但结果不对"的静默失败

接入本身花了我大约两个小时（包括踩两个坑的时间），但它在之后的每一次排查里都在省时间。**从"瞎猜哪里慢了"到"打开 Langfuse 看一眼"，这个转变本身的价值，比任何单次优化都大。**
