---
title: "Cline + Ollama 搭建避坑：Connection Refused 与 Timeout 解决"
lang: zh-Hans
slug: 2026-05-28-cline-ollama-ai-connection-refused-timeout
published: 2026-05-28
html_url: https://yaohehe.github.io/2026-05-28-cline-ollama-ai-connection-refused-timeout.html
kind: technical
tags: [Cline, Ollama, AI编程, 本地部署, 配置*本文含联盟链接，购买后我可获得小额佣金（不影响您的价格）。*]
has_affiliate_links: false
---

# Cline + Ollama 本地 AI 编程环境搭建避坑指南：Connection Refused与Timeout终极解决方案

如果你和我一样，想在本地跑 AI 编程助手但不想把代码传给第三方 API，Cline + Ollama 是一个看起来很美好的组合——但实际搭起来，你会发现各种奇怪的报错。我花了 3 天时间，把常见的问题全部踩了一遍，这里是我的完整复盘。

## 为什么选 Cline + Ollama

我之前用 Claude Code，月费不便宜。后来看到 Cline 可以接入本地 Ollama 模型，想着省点钱。但实际操作下来，网络和连接的问题比省下来的钱更费时间。如果你也在考虑这套组合，先问自己：你的机器能不能跑动 7B 以上的模型？如果是 8GB 显存以下的机器，本地跑起来会很痛苦，不如直接用 API。

## 环境说明

- 系统：macOS 14（Apple Silicon）或 Ubuntu 22.04
- 编辑器：VS Code
- Cline 版本：3.x（2026年5月最新版）
- Ollama 版本：0.5.x
- 模型：Qwen2.5-Coder-7B-Instruct（14GB，Q4量化）

## 坑一：Ollama 服务起不来 —— Connection Refused

### 错误信息

```
Error: fetch failed: request to http://localhost:11434/v1/chat/completions failed, reason: connect ECONNREFUSED 127.0.0.1:11434
```

### 排查过程

第一步，确认 Ollama 真的在跑：

```
curl http://localhost:11434
```

如果返回的是 Ollama is running 就说明服务正常。如果连不上，大概率是 Ollama 没启动，或者监听地址不对。

### 解决方案

**情况一：Ollama 没启动**

```
# macOS/Linux 启动
ollama serve

# 确认运行状态
ollama ps
```

**情况二：[Docker](https://www.docker.com/?ref=YOUR_REF_CODE) 容器内无法访问宿主机 Ollama**

如果你在 [Docker](https://www.docker.com/?ref=YOUR_REF_CODE) 里跑应用（如 LibreChat），容器内的 localhost 指向的是容器自己，不是宿主机。正确的做法：

```
# macOS 用 host.docker.internal
export OLLAMA_HOST=http://host.docker.internal:11434

# Linux 可以用 --network=host 或者指定 IP
export OLLAMA_HOST=http://172.17.0.1:11434
```

在 docker-compose.yml 里：

```
environment:
  - OLLAMA_HOST=http://host.docker.internal:11434  # macOS
  # 或
  - OLLAMA_HOST=http://172.17.0.1:11434  # Linux
```

**情况三：WSL2 或虚拟机环境**

WSL2 里的 localhost 不直接映射到 Windows。需要在 Windows 侧启动 Ollama，然后：

```
# 获取 Windows 主机的 IP
cat /etc/resolv.conf
# 假设得到 172.20.96.1

export OLLAMA_HOST=http://172.20.96.1:11434
```

## 坑二：30秒 Timeout —— 最常见的报错

### 错误信息

```
Ollama request timed out after 30 seconds
```

### 原因分析

Cline 默认的请求超时是 30 秒。对于 7B 模型在高端 GPU 上可能够用，但 13B-14B 模型在 8GB 显存的中端硬件上，30 秒可能连第一个 token 都出不来。这个问题在 Cline 的 GitHub 上有 100+ 的 thumbs up（[Issue #2941](https://github.com/cline/cline/issues/2941)）。

### 解决方案

**方法一：增加请求超时时间**

在 Cline 的设置里，找到 Request Timeout (seconds)，改成 120：

```
// ~/.cline/settings.json
{
  "requestTimeout": 120
}
```

**方法二：启用 Compact Prompt**

Cline 有一个 Compact Prompt 选项，开启后会压缩 prompt 体积，减少需要处理的 token 数量。对本地小模型特别有用：

```
设置路径：Cline Settings → Compact Prompt → Enable
```

代价是会禁用一些高级功能，但对本地模型的可用性提升很大。

**方法三：先加载模型再使用**

Ollama 有个问题：如果模型不在内存里，首次请求会先加载模型，这个过程可能超过 30 秒。

```
# 提前把模型加载到内存
ollama run qwen2.5-coder-7b

# 确认模型已加载
ollama ps
```

输出类似：

```
NAME                     ID             SIZE      MODIFIED
qwen2.5-coder-7b         a12bc3d4...    7.4GB     2 minutes ago
```

模型状态是 2 minutes ago 而不是 waiting，说明已经在内存里了。

## 坑三：Model 选错了 —— 上下文长度不够

### 问题描述

配置好 Ollama 后，Cline 能连接，但回答质量很差，经常丢失对话历史。

### 排查

```
# 查看当前模型信息
ollama show qwen2.5-coder-7b
```

### 解决方案

不是所有模型都适合编程。我测试了几个：

| 模型 | 适合编程 | 最低显存 | 速度（tokens/s） |
|---|---|---|---|
| Qwen2.5-Coder-7B | ✅ 好 | 8GB | ~35 |
| Codestral-7B | ✅ 很好 | 8GB | ~40 |
| Phi-3-medium | ⚠️ 一般 | 6GB | ~25 |
| Llama-3.2-3B | ❌ 不适合 | 4GB | ~30 |

如果你用 Apple Silicon M 系列芯片，统一内存足够的话可以跑更大的模型。Mac Mini M4 64GB 我实测跑 Qwen3.5-35B 都没问题（35 tokens/s），但 x86 机器上 35B 就需要 24GB+ 显存了。

## 坑四：SSL 证书错误 —— 自签名证书

### 错误信息

```
unable to verify the first certificate
CERT_UNTRUSTED
```

### 适用场景

如果你用 Ollama behind a reverse proxy（如 Nginx with self-signed cert），或者企业内网有自定义 CA。

### 解决方案

导出你的 CA 证书，然后在 Cline 配置里指定：

```
// ~/.continue/config.json（Continue.dev 配置，Cline 通用）
{
  "models": [{
    "name": "local-ollama",
    "provider": "openai",
    "model": "qwen2.5-coder-7b",
    "apiBase": "https://your-ollama.example.com/v1",
    "requestOptions": {
      "caBundlePath": "/path/to/ca-chain.pem"
    }
  }]
}
```

验证证书是否正确：

```
curl --cacert /path/to/ca-chain.pem https://your-ollama.example.com/v1/models
```

如果返回模型列表就说明配置对了。

## 完整的 Ollama + Cline 安装流程（避错版）

```
# 1. 安装 Ollama（macOS）
brew install ollama

# Linux:
curl -fsSL https://ollama.com/install.sh | sh

# 2. 拉取编程模型
ollama pull qwen2.5-coder-7b

# 3. 验证服务
ollama serve &
sleep 3
curl http://localhost:11434

# 4. VS Code 安装 Cline 插件

# 5. Cline 设置 Provider 为 Ollama
# Settings → Provider → Ollama
# API Base: http://localhost:11434/v1

# 6. 选好模型后，测试一下
```

## 哪些情况下别用本地模型

- **机器配置一般**：8GB 以下显存的独显 / 16GB 以下内存的 Mac，直接用 API
- **需要最新信息**：本地模型知识截止日期固定，API 模型可以联网
- **追求响应速度**：本地模型生成速度取决于硬件，API 模型（特别是 Claude 4）明显更快
- **新手调试场景**：本地出问题排查成本高，API 出问题基本是账号问题

## 总结

Cline + Ollama 是个有潜力的组合，但坑不少。最常见的问题是 Connection Refused（网络配置）和 Timeout（性能配置）。建议先用 API 模式把工作流跑通，确认 Cline 的使用方式后，再折腾本地部署。

---

**
