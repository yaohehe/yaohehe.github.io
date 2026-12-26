---
title: "Pi Agent Framework配置踩坑全记录：我是如何在OpenClaw底层踩完所有坑的"
lang: zh-Hans
slug: 2026-05-25-pi-agent-framework-openclaw
published: 2026-05-25
html_url: https://yaohehe.github.io/2026-05-25-pi-agent-framework-openclaw.html
kind: technical
tags: [pi, OpenClaw, Agent框架, TypeScript, 配置]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-05-25-pi-agent-framework-configuration-pitfalls-4-real-p-en.html
---

## 架构概览

pi-agent项目分4层：

| 包 | 功能 |
|---|---|
| `pi-ai` | 多LLM Provider通信（OpenAI/Anthropic/Ollama） |
| `pi-agent-core` | Agent循环+工具调用+状态管理 |
| `pi-coding-agent` | 完整coding agent CLI（内置文件工具） |
| `pi-tui` | 终端UI层 |

安装命令：

```
npm install @earendil-works/pi-ai @earendil-works/pi-agent-core @earendil-works/pi-coding-agent
```

Node.js >= 18.0.0（pi-agent-core依赖fetch API）。

## 坑一：pi-ai多Provider切换时API Key读取失败

**症状**：配置了OpenAI和Anthropic两个Provider，但模型总是调用错误的Provider。

**错误信息**：

```
Error: No valid API key found for provider: anthropic
```

**原因**：pi-ai按环境变量顺序读取Provider配置，OPENAI_API_KEY和ANTHROPIC_API_KEY没有正确导出。

**解决**：在项目根目录创建.env文件：

```
# .env
OPENAI_API_KEY=sk-xxx
ANTHROPIC_API_KEY=sk-ant-xxx
OLLAMA_BASE_URL=http://localhost:11434
```

然后在代码中加载：

```
import { config } from 'dotenv';
config();

// 或者手动设置
import { setGlobalConfig } from '@earendil-works/pi-ai';
setGlobalConfig({
  providers: {
    openai: { apiKey: process.env.OPENAI_API_KEY },
    anthropic: { apiKey: process.env.ANTHROPIC_API_KEY }
  }
});
```

验证Provider配置：

```
import { listProviders } from '@earendil-works/pi-ai';
console.log(listProviders());
// 输出: ['openai', 'anthropic', 'ollama']
```

## 坑二：pi-agent-core状态持久化后Session恢复失败

**症状**：手动保存Session后重新启动，状态恢复了但工具调用历史全部丢失。

**原因**：pi-agent-core默认只保存状态快照，不保存工具调用的完整历史。要记录完整历史需要配置SessionPersistence。

**解决**：创建持久化配置：

```
import { FileSessionStore } from '@earendil-works/pi-agent-core';

const sessionStore = new FileSessionStore({
  sessionDir: './sessions',  // 存储目录
  maxSessions: 50,            // 最多保留50个Session
  compactionThreshold: 0.7    // 上下文压缩阈值（70%时触发）
});
```

启动Agent时注入：

```
import { Agent } from '@earendil-works/pi-agent-core';

const agent = new Agent({
  store: sessionStore,
  model: {
    provider: 'anthropic',
    name: 'claude-sonnet-4-20250514'
  }
});
```

每次交互后自动保存。手动保存：

```
await agent.saveSession('my-session-id');
```

恢复Session：

```
const agent = await Agent.restore('my-session-id', { store: sessionStore });
```

## 坑三：pi-coding-agent内置工具与自定义工具冲突

**症状**：注册了自定义的file-search工具，但运行时报错"工具名冲突"。

**错误信息**：

```
Error: Tool 'file-search' conflicts with built-in tool of the same name
```

**原因**：pi-coding-agent内置了6个工具（read/write/edit/search/bash/task），注册同名工具会冲突。

**解决**：有两个方案：

**方案A**：在配置中禁用内置工具

```
import { CodingAgentConfig } from '@earendil-works/pi-coding-agent';

const config: CodingAgentConfig = {
  disableBuiltInTools: ['search'],  // 禁用search工具
  tools: [myCustomFileSearchTool]    // 替换为自定义工具
};
```

**方案B**：换个工具名

```
const customSearchTool = {
  name: 'custom-file-search',  // 不冲突的命名
  description: 'Search files with custom logic',
  handler: async (query) => { /* ... */ }
};
```

建议用方案B，保留内置search工具的备用功能。

## 坑四：Session恢复后上下文窗口耗尽

**症状**：恢复了一个有大量历史的Session，模型响应变慢甚至报context_length_exceeded。

**原因**：Session历史全部加载到上下文，旧Session历史太长导致token爆表。

**解决**：配置上下文压缩（Compaction）。

```
import { Agent } from '@earendil-works/pi-agent-core';

const agent = new Agent({
  store: sessionStore,
  model: { provider: 'anthropic', name: 'claude-sonnet-4-20250514' },
  compaction: {
    enabled: true,
    threshold: 0.75,           // 上下文达到75%时触发压缩
    preserveRecent: 10,         // 保留最近10轮对话
    summarizeOlder: true        // 旧对话压缩为摘要
  }
});
```

触发手动压缩：

```
await agent.compactContext();
// 查看当前token使用量
console.log(agent.getContextUsage());
// 输出: { used: 160000, limit: 200000, percentage: 80% }
```

压缩策略说明：

| 策略 | 效果 |
|---|---|
| `preserveRecent: 10` | 保留最近10轮完整记录 |
| `summarizeOlder: true` | 10轮之前的内容压缩为摘要 |
| 自定义`filter` | 可以过滤掉某些工具调用（如只读日志） |

## 完整配置示例

```
import dotenv from 'dotenv';
dotenv.config();

import { Agent } from '@earendil-works/pi-agent-core';
import { CodingAgentConfig } from '@earendil-works/pi-coding-agent';
import { FileSessionStore } from '@earendil-works/pi-agent-core';

const sessionStore = new FileSessionStore({
  sessionDir: './sessions',
  maxSessions: 50
});

const config: CodingAgentConfig = {
  model: {
    provider: 'anthropic',
    name: 'claude-sonnet-4-20250514'
  },
  store: sessionStore,
  compaction: {
    enabled: true,
    threshold: 0.75,
    preserveRecent: 10,
    summarizeOlder: true
  },
  tools: [customTool1, customTool2],
  disableBuiltInTools: []
};

const agent = new Agent(config);
```

## 验证安装

安装完成后验证所有包：

```
node -e "
const piAi = require('@earendil-works/pi-ai');
const piAgent = require('@earendil-works/pi-agent-core');
const piCoding = require('@earendil-works/pi-coding-agent');
console.log('pi-ai:', piAi.listProviders ? 'OK' : 'FAIL');
console.log('pi-agent-core:', piAgent.Agent ? 'OK' : 'FAIL');
console.log('pi-coding-agent:', piCoding.CodingAgent ? 'OK' : 'FAIL');
"
```

输出三行OK说明安装成功。

## 总结

pi-agent是个设计良好的模块化框架，踩的4个坑都和配置有关：

1. **多Provider切换**：确保.env文件存在且API Key正确导出

2. **Session持久化**：使用FileSessionStore并配置compaction

3. **工具冲突**：自定义工具避免与内置工具同名

4. **上下文耗尽**：配置compaction.threshold自动压缩历史

实际使用中，Session压缩是最容易忽略的配置——历史Session超过10个后务必要配置压缩策略，否则上下文窗口会在最关键的时候爆掉。

---

👉 如果你想快速体验AI Agent开发，推荐使用MiniMax API作为后端：

**相关资源**：
