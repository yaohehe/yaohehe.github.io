---
title: "LM Studio Local AI Agent Development Pitfalls"
lang: en
slug: 2026-05-07-lm-studio-local-ai-agent-development-pitfalls-the--en
published: 2026-05-07
html_url: https://yaohehe.github.io/2026-05-07-lm-studio-local-ai-agent-development-pitfalls-the--en.html
kind: technical
tags: [LM Studio, Agent Development, Local LLM]
has_affiliate_links: false
---

The first trap: I used a 3B model for testing, assuming it would work fine for a simple agent demo. The error was immediate:

```
[LM Studio] Model does not support tool calling. Please use a model with tool-calling capability.
```

The error message is clear, but I had no idea this was a constraint when I picked the model. LM Studio's Hub has hundreds of models, and not all of them can execute .act() or .respond() with tools.

**My experience**: I tested Qwen2.5-7B-Instruct and llama3-8B side by side — Qwen performed noticeably better on tool-calling tasks. Official guidance from the docs:

- 3B models: generally don't support tool calling
- 7B: the entry threshold
- 14B+: better performance for complex agent tasks

Downloading the right model:

```
lms get qwen2.5-7b-instruct
# or explicitly
lms get lmstudio-community/Qwen2.5-7B-Instruct-GGUF
```

Check downloaded models:

```
lms ls
```

See currently loaded models:

```
lms ps
```

## Trap 2: GPU Offload Ratio — Default Will OOM You

Second trap: GPU memory. On an 8GB VRAM machine, running default lms load qwen2.5-7b caused an immediate OOM:

```
[LM Studio] Out of memory error: Requested to load 7B model with 8192MB, but available is 6144MB
```

The issue: --gpu=auto on an 8GB card won't leave enough headroom. In my testing, I found that leaving 2GB for the system and offloading 70% was the sweet spot. Correct configuration:

```
# Reserve 2GB for system, offload 70% to GPU
lms load qwen2.5-7b-instruct --gpu=0.7

# Or explicitly cap VRAM
lms load qwen2.5-7b-instruct --gpu=6.0
```

Code equivalent:

```
const model = await client.llm.model("qwen2.5-7b-instruct", {
  gpuOffload: 0.7, // 70% GPU offload
});
```

**Rule of thumb from my testing**: 7B model needs 6-7GB VRAM (if you have 8GB total). 13B+ models need 12GB+.

## Trap 3: Zod Version Mismatch — v4 Will Break Your Code

This one cost me 30 minutes. My project had zod@4 installed, but the SDK requires zod@3:

```
The current code expects zod v3, but found zod v4
```

Two fixes:

**Option 1**: Downgrade Zod (recommended)

```
npm uninstall zod
npm install zod@3
```

**Option 2**: Pin the version in package.json

```
{
  "dependencies": {
    "@lmstudio/sdk": "latest",
    "zod": "^3.0.0"
  }
}
```

If you already have zod v4, use npx zod@3 for temporary downgrade, or isolate versions in a [Docker](https://www.docker.com/?ref=YOUR_REF_CODE) container.

## Trap 4: Server Not Running — lms server start Is Not Optional

This was the dumbest trap: I wrote complete Agent code but forgot to start the local server.

Error:

```
[LM Studio] Connection refused: localhost:1234
Is the server running? Start it with 'lms server start'
```

Your code looks like:

```
const client = new LMStudioClient(); // defaults to localhost:1234
```

But the server won't auto-start. You need two terminals:

**Terminal 1: Start the server**

```
lms server start
# Output looks like:
# Server is running at http://localhost:1234
# API docs available at http://localhost:1234/api-docs
```

**Terminal 2: Run your code**

```
import { LMStudioClient } from "@lmstudio/sdk";

const client = new LMStudioClient();
const model = await client.llm.model("qwen2.5-7b-instruct");
const result = await model.respond("Hello");
console.log(result.content);
```

To use a different port:

```
lms server start --port 8080
```

And in code:

```
const client = new LMStudioClient({ port: 8080 });
```

## Trap 5: Model Loading Timing — Load Before Call

The last trap is timing. I wrote code but the model wasn't downloaded yet:

```
# Check if model exists locally first
lms ls
# If not, download it
lms get qwen2.5-7b-instruct
```

Correct sequence:

1. lms server start — start the server

2. lms load qwen2.5-7b-instruct — load the model in another terminal

3. Or let the code auto-load:

```
// First call auto-loads the model
const model = await client.llm.model("qwen2.5-7b-instruct");
// If model doesn't exist locally, it auto-downloads
```

But auto-download is slow. I always pre-download with lms get before running my agent code.

## Complete Minimal Working Example

Here's the minimal code that works after 90 minutes of debugging. I actually ran this on my machine:

```
import { LMStudioClient, tool } from "@lmstudio/sdk";
import { z } from "zod"; // Note: zod v3, NOT v4

const client = new LMStudioClient();

const multiplyTool = tool({
  name: "multiply",
  description: "Given two numbers a and b, returns their product",
  parameters: {
    a: z.number(),
    b: z.number()
  },
  implementation: ({ a, b }) => a * b,
});

async function main() {
  // 1. Ensure server is running: lms server start
  // 2. Ensure model is downloaded: lms get qwen2.5-7b-instruct
  // 3. Load model (if not loaded elsewhere)
  await client.llm.load("qwen2.5-7b-instruct", { gpuOffload: 0.7 });

  const model = await client.llm.model("qwen2.5-7b-instruct");

  const result = await model.act(
    "Calculate 12345 × 67890",
    [multiplyTool],
    {
      onMessage: (msg) => console.log("AI:", msg.toString()),
    }
  );
}

main().catch(console.error);
```

Run:

```
node your-script.js
```

## Quick Checklist: 5 Traps at a Glance

| Trap | Symptom | Fix |
|---|---|---|
| Wrong model | `Model does not support tool calling` | Use 7B+ model, Qwen2.5-7B recommended |
| GPU OOM | `Out of memory` | Add `--gpu=0.7` or reduce to `0.6` |
| Zod version | `expects zod v3` | `npm install zod@3` |
| Server not running | `Connection refused: localhost:1234` | Run `lms server start` first |
| Model not loaded | `Model not found` | Run `lms get` then `lms load` |

---

**Disclosure**: This is personal experience writing. LM Studio is a third-party tool. No commercial relationship. This article may contain affiliate links — purchases through these links may earn a small commission at no extra cost to you.
