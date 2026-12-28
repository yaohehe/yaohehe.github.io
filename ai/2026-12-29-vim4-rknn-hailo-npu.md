---
title: "VIM4 RKNN Hailo：板载 NPU 与外接加速器的驱动接口矩阵"
lang: zh-Hans
slug: 2026-12-29-vim4-rknn-hailo-npu
published: 2026-12-29
html_url: https://yaohehe.github.io/2026-12-29-vim4-rknn-hailo-npu.html
kind: technical
tags: [单板机, NPU驱动, 边缘推理]
has_affiliate_links: false
---

一块单板机的产品页写着「3.2 TOPS 内置 NPU」，你可能照着最新教程刷了系统、拉了 SDK，最后才发现板子根本没有这颗 NPU。这类落差不是算力标称夸不夸张的问题，而是三道更早生效的门：硬件版本与内核是否匹配、模型编译器属于哪一代驱动栈、权重经哪条接口进来。

上一篇我们按 TOPS 分母与内存带宽算了「解码天花板」，回答的是标称数字怎么读。这一篇换一层：回答「这块板子到底能不能装、由谁来编译、数据从哪条总线过」。我把 Khadas、BeagleBoard、Rockchip、Hailo 四家官方页当天逐条核过，再用 Python 3.13.14 的 Decimal 按官方总线数字复算权重搬运代价。本机没有单板机硬件，所有速率均为官方文档数值与算术推导，不是实机跑分；本文不含任何联盟链接。

*板载与外接加速器五步核对 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 上一篇答算力，这一篇答能不能装

两篇文章的分工需要说清，否则容易看成重复。上一篇（12-28）的起点是「标称 3.2 TOPS 怎么换算成 token/s」，核心变量是 INT8 稠密或稀疏、内存带宽与算术强度，属于算力口径与 Roofline 算术层。本文不重算那张解码上限表，而是把问题前移到部署之前：

- **板级存在性**：同一个产品名下可能存在有无 NPU 的两个硬件版本，软件检测比外壳标签可靠。
- **驱动与格式门**：Arm 板卡、Rockchip 板卡、外接 PCIe 卡分别使用不同编译器与模型格式，跨代不通用。
- **接口与驻留门**：权重放在板内 DDR、挂在 M.2 卡上还是每次经 USB 送入，决定接口带宽是不是真瓶颈。

四家官方来源的取证边界如下表，凡官方页未给出的数字，本文一律标「未给」，不用二手摘要反推。

| 官方来源 | 本轮状态 | 能证明的事实 | 不能证明的事实 |
|---|---|---|---|
| docs.khadas.com（VIM4 版本识别、VIM3/VIM4 NPU SDK 与应用） | 200 | 硬件版本、内核分支、SDK 标签、模型格式、编译位置 | 无实机推理帧率 |
| khadas.com/vim4 与 /vim3 产品页 | 200 | CPU、内存频率位宽、M.2 与 KBI 组合接口、板级 TOPS 口径 | 无板级实测吞吐 |
| beagleboard.org/boards/beagleplay | 200 | AM625 规格、GPU 算力、板载扩展口清单 | 未标 USB 版本，无 NPU |
| github.com/airockchip/rknn-toolkit2 与 hailo.ai Hailo-8 页 | 200 | SDK 版本与 Python 支持表、芯片列表、Hailo-8 内存架构与功耗 | 无跨板性能对拍 |

## 第一道门：板级版本与内核，先于任何 TOPS

Khadas 官方文档把 VIM4 明确分成两个版本：V12 无 NPU，V13A 及之后才是「New VIM4 with NPU」。差异不只是板号，CPU 也从 A311D2 变成 A311D2-N0D（封装 C、新 ISP 核），CPU ID 标签由 360b 变为 360c。官方给了两条 Linux 下的识别命令：

```
grep -ohm1 360[b|c].* /proc/cpu*
cat /sys/devices/soc0/revision
```

前一条读到 360b 对应无 NPU 的 VIM4，360c 对应 New VIM4；后一条的 CPU Revision 分别为 36:b 与 36:c。官方还提醒 CPU ID 标签在芯片顶部中央，可能需要先拆散热片才能看到，所以软件识别比看丝印更省事。VIM4 NPU SDK 与应用两页都把同一句话写在开头：「Only New VIM4 supports NPU」。

版本确认之后还有内核日期这道门。VIM4 NPU 模型转换文档当前对应 ddk-3.4.7.7，并写明「If your kernel is older than 241129, please use branch npu-ddk-1.7.5.5」；NPU 应用页则要求转换工具版本标签 ddk-3.4.7.7 或更高。也就是说，内核早于 241129 的旧系统即使装上新版 SDK，也处在官方支持矩阵之外。

| 板卡 / 版本 | SoC 与官方算力口径 | NPU 存在性 | 关键接口事实 |
|---|---|---|---|
| VIM4（V12） | A311D2 | 无 | 官方版本表 NPU 列写 no |
| New VIM4（V13A 起） | A311D2-N0D，3.2 TOPS | 有，需 360c 或 36:c 识别 | 8GB 64-bit 2016MHz LPDDR4X |
| VIM3 | A311D，5.0 TOPS | 有 | M.2 插座；KBI 在 PCIe 与 USB 3.0 之间切换 |
| BeaglePlay | TI AM625，GPU >8 GFLOPs | 官方规格表未列 NPU | mikroBUS/Grove/QWIIC，USB 未标版本 |

BeaglePlay 那一行值得单独说。它官方 Chipset Features 里的「>8 GFLOPs」属于 PowerVR Rogue AXE-1-16M GPU（OpenGL ES 3.1 / Vulkan 1.2），旁边还有最高 333MHz 的 PRU 子系统与最高 400MHz 的 Cortex-M4F；Board Features 列出 2GB DDR4、16GB eMMC、千兆以太网、HDMI 与 mikroBUS/Grove/QWIIC 扩展，既没有 NPU 条目，也没有 PCIe 或 M.2 插槽。把 GPU 的 GFLOPs 当成 NPU 的 TOPS，是最常见的一类口径错位。

## 第二道门：模型格式与驱动栈不跨代

同一家厂商的两代板子，NPU 工具链也不是一套。VIM3 走 aml_npu_sdk 加 Acuity 工具包：官方给出的 Docker 镜像是 numbqq/npu-vim3，转换脚本分三步，0_import_model.sh 支持 TensorFlow、Caffe、TensorFlow Lite、ONNX、Keras、PyTorch、Darknet，1_quantize_model.sh 量化到 int8、int16、uint8，最后的 2_export_case_code.sh 要按芯片填优化目标——VIM3 用 VIPNANOQI_PID0X88，VIM3L 用 VIPNANOQI_PID0X99。文档还特别写明：Linux 代码现在全部在设备端本地编译，主机端编译不再支持，linux_sdk 目录已完全移除。

VIM4 换成了另一套：numbqq/npu-vim4 容器、vim4_npu_sdk-ddk-3.4.7.7-250508.tgz 与 adla-toolkit-binary，转换产物是 .adla 文件，示例目录按 Caffe、Darknet、MXNet、Paddle、Keras、PyTorch、TensorFlow、TFLite、ONNX 分列。应用示例页还有两条容易踩的限制：Linux 下只支持 OpenCV4；YOLO 系列示例只在桌面环境下运行。

把视野放到别的 SoC，分裂同样存在。Rockchip 官方 airockchip/rknn-toolkit2 当前版本 v2.5.0，支持的 Python 是 3.6 到 3.12，支持平台列出 RK3588、RK3576、RK3566/RK3568、RK3562、RV1103/RV1106、RV1103B/RV1106B、RV1126B、RK2118；README 明确写「RKNN-Toolkit2 is not compatible with RKNN-Toolkit」，RK1808、RV1109、RV1126、RK3399Pro 要退回旧仓；大模型部署另有 RKNN-LLM SDK。v2.5.0 变更里还提到修复 dma-buf/fd 与错误路径内存泄漏，说明 NPU 与主机内存之间走的是内核 dma-buf 路径。

| 驱动栈 | 目标芯片 / 形态 | 模型格式与编译器 | 官方版本或环境门 |
|---|---|---|---|
| Amlogic aml_npu_sdk | VIM3 / VIM3L 板载 NPU | Acuity 工具链，导出须填 PID0X88 或 PID0X99 | 板端本地编译，linux_sdk 已移除 |
| Amlogic adla-toolkit-binary | New VIM4 板载 NPU | 转成 .adla | 内核 241129 分界；示例需 ddk-3.4.7.7 以上 |
| RKNN-Toolkit2 v2.5.0 | RK3588/RK3576/RK3568 等 8 系列 | PC 端转 RKNN，板端 C/Python Runtime | Python 3.6–3.12；与 v1 不兼容 |
| Hailo AI Software Suite | Hailo-8 M.2 / PCIe 卡 | Dataflow Compiler 编译，HailoRT 运行 | 支持 TF/TFLite/Keras/PyTorch/ONNX，x86/ARM，Linux/Windows |

## 第三道门：接口规格与权重驻留

接口的选择不只是「插得上」，还要看权重放在哪里。板载 NPU 与 SoC 共用同一片内存：VIM4 官方写明 8GB LPDDR4X、2016MHz、64-bit，按 2016 MT/s 乘 8 字节得峰值 16.128 GB/s。VIM3 的 M.2 插座用于 SSD 与扩展板，另外那组 combo 接口通过 Khadas KBI 在 USB 3.0 与 PCIe 之间二选一，不能同时拿满两种协议。

外接卡走的是另一条路。Hailo-8 官方标称最高 26 TOPS、典型功耗 2.5W，形态包括 M.2 与 PCIe，并把「fully integrated on-chip memory — No External DRAM Required」写进标题；也就是权重与中间数据留在加速卡片内内存，主机通过 M.2/PCIe 送输入张量、取输出张量。它给出的框架覆盖 TensorFlow、TensorFlow Lite、Keras、PyTorch、ONNX，主机架构 x86 与 ARM，操作系统 Linux 与 Windows。

外形相似不代表接口等价。M.2 或 PCIe 卡要求板级有对应插槽与驱动支持，USB 外接则把整条协议栈挂在主机 USB 控制器下；BeaglePlay 的官方板级特性既没列 M.2/PCIe，也没给 USB 版本号，因此只能说「对外接卡的接口支持未在官方页确认」，不能替它推断一个速率。

## 我用官方数字推了一遍：权重搬一次要多久

下面这段是我实际用 CPython 3.13.14 的 Decimal 复算的算术推导，输入全部来自上述官方数字，模型体积是显式写明的假设，不代表任何真实模型的实测帧率。脚本保存在 tmp/w53-1229/interface_math.py，可原样重跑。

总线侧两个独立来源互相印证：微软官方 USB 常见问题页写明 USB 3.0 最高 5 Gbps、USB 2.0 高速 480 Mbps；TI 的 TUSB1310 USB 3.0 PHY 数据手册写明 5.0 Gbps 与 8b/10b 编码，其 PIPE 侧是 16-bit、250MHz。于是 USB 3.0 的有效载荷理论上限为 5 Gbps 乘 0.8 除以 8，等于 500 MB/s；用 PIPE 总线独立验算，16 bit 乘 250 MHz 除以 8 同样是 500 MB/s。与 VIM4 板内 16.128 GB/s 相比，差了 32.256 倍。

| 假设模型权重 | 板内 16.128 GB/s 扫一遍 | USB 3.0 500 MB/s 上限扫一遍 | USB 2.0 480 Mbps 粗上界 |
|---|---|---|---|
| 0.5B INT4，0.25 GB | 15.50 ms | 500.00 ms | 4166.67 ms |
| 1B INT4，0.50 GB | 31.00 ms | 1000.00 ms | 8333.33 ms |
| 3B INT8，3.00 GB | 186.01 ms | 6000.00 ms | 50000.00 ms |

把算术强度这个变量加进来，结论会更清楚。若算力要被数据喂饱，需要每字节参与「算力除以带宽」次运算：VIM4 板内 3.2 TOPS 对应 198.41 OP/byte（与上一篇的脊点一致），而把同一颗 3.2 TOPS NPU 放到 USB 3.0 之后，需求抬升到 6400 OP/byte；换成 Hailo-8 的 26 TOPS 与 500 MB/s 组合，需要 52000 OP/byte。这些数字说明的不是「USB 一定慢」，而是**权重如果每次推理都要过 USB，接口会先于算力饿死计算单元**。

反过来，若权重驻留在加速器片内，跨接口的就只剩激活张量。以一帧 224×224×3 的 INT8 输入为例，体积是 150528 字节，按 500 MB/s 上限只需 0.3011 ms；0.50 GB 的 1B INT4 权重是这一帧的 3321.6 倍。这正是 Hailo-8 把「无外部 DRAM」当作核心设计的原因，也是为什么不能只看 TOPS 和接口名字就断定外接一定不如板载。USB 2.0 那列是 480 Mbps 直接除以 8 得到的 60 MB/s 粗上界，实际协议开销会更高，这里只作量级参照。

## 三类方案的决策矩阵

| 维度 | SoC 内 NPU（VIM3 / New VIM4 / RK3588） | M.2 或 PCIe 外接（Hailo-8 类） | USB 外接 |
|---|---|---|---|
| 算力口径 | VIM3 5.0 / New VIM4 3.2 TOPS；RKNN 平台未统一给单一数字 | Hailo-8 最高 26 TOPS、典型 2.5W | 取决于外接卡本身，主机 USB 不产生算力 |
| 驱动入口 | 板级 SDK 与内核驱动，VIM4 内核 241129 分界，RKNN 需内核驱动 | Hailo Dataflow Compiler 与 HailoRT | 需主机 OS 与 USB 运行时同时支持 |
| 模型格式 | .adla / Acuity PID 导出 / RKNN，彼此不通用 | Dataflow 编译产物 | 随外接卡生态而定 |
| 数据通路 | 与 CPU 共享板内 DDR（VIM4 16.128 GB/s 峰值） | M.2/PCIe，权重可驻留卡上片内内存 | 经 USB 3.0 500 MB/s 理论上限或更慢 USB 2.0 |
| 主要失败模式 | 买错硬件版本、内核与 SDK 跨代、PID 填错 | 板级无对应插槽、驱动不支持宿主 OS | 插在 USB 2.0 口、权重不驻留导致接口饿死 |

## Troubleshooting：四个官方明写的失败条件

以下四条均为官方文档原文写明的失败条件或硬性约束，不是本机硬件黑盒复现的崩溃日志；每条都给出对应的判定与处置路径。

**报错一：「Only New VIM4 supports NPU」**

出现在 VIM4 NPU SDK 与 NPU Applications 两页开头。原因是 V12 版 A311D2 没有 NPU，只有 V13A 起的 A311D2-N0D 才有。先跑 grep -ohm1 360[b|c].* /proc/cpu* 与 cat /sys/devices/soc0/revision，360c 或 36:c 才继续装 SDK；360b 或 36:b 直接停手，不要反复刷机。

**报错二：「If your kernel is older than 241129, please use branch npu-ddk-1.7.5.5.」**

VIM4 NPU 模型转换文档原文。原因是新转换工具 ddk-3.4.7.7 与旧内核不匹配，而示例应用又要求 ddk-3.4.7.7 或更高。处置是先查内核日期，旧内核切到 npu-ddk-1.7.5.5 分支；要跑新示例则先升级到与 3.4.7.7 匹配的内核，再统一工具版本。

**报错三：「RKNN-Toolkit2 is not compatible with RKNN-Toolkit」**

来自 airockchip/rknn-toolkit2 README 的 Notes。RK1808、RV1109、RV1126、RK3399Pro 仍在旧仓 rknn-toolkit 体系，直接拿 v2.5.0 转出的 RKNN 模型部署会失败。处置是按芯片系列选栈：新平台用 Toolkit2 v2.5.0（Python 3.6–3.12），旧平台回退 v1 三件仓库；如果要部署大模型，另看 RKNN-LLM。

**报错四：「host compilation is no longer supported. Therefore, the contents of linux_sdk have been completely removed.」**

来自 VIM3 NPU SDK 文档的 SDK Structure 段。照旧教程在 x86 主机上找 linux_sdk 交叉编译，会直接找不到目录。处置是按官方流程在 Docker 容器 numbqq/npu-vim3 里用 acuity-toolkit 转换模型，再到板端本地编译应用程序；导出时按 VIM3 与 VIM3L 分别填 VIPNANOQI_PID0X88 与 VIPNANOQI_PID0X99。

补充两条环境限制，同样出自官方：VIM4 NPU 应用页写 Linux「Only supports OpenCV4」且「Yolo series only support running under the desktop environment」，无桌面环境的精简系统跑 YOLO 示例会缺依赖。

## 买板前的四问：一张核对清单

把四道门压成四个可以当场回答的问题，比先比 TOPS 有用得多：

- **问硬件**：CPU ID 是 360b 还是 360c，Revision 是 36:b 还是 36:c？VIM4 只有后者有 NPU。
- **问内核与工具**：内核日期是否到 241129，SDK 标签是 ddk-3.4.7.7 还是 npu-ddk-1.7.5.5？两者要配套。
- **问模型格式**：目标板要 .adla、Acuity PID 导出还是 RKNN？同一家厂商的跨代产物也不通用，转换环境是 Docker、板端还是 PC 端？
- **问接口与驻留**：板级有没有 M.2 或 PCIe，KBI 当前切到哪一侧，USB 是 3.0 还是 2.0？模型权重是驻留加速器片内内存，还是每次推理从主机 DDR 搬运？

## 取证边界与来源清单

本文可回溯的一手来源如下，均于 2026-12-29 实际打开并核对正文：

- https://docs.khadas.com/products/sbc/vim4/configurations/identify-version（200）：V12 / V13A、A311D2-N0D、360b/360c、两条识别命令。
- https://docs.khadas.com/products/sbc/vim4/npu/npu-sdk 与 /products/sbc/vim4/npu/npu-applications（200）：Only New VIM4 supports NPU、内核 241129 分界、.adla、OpenCV4 与桌面环境限制。
- https://docs.khadas.com/products/sbc/vim3/npu/npu-sdk（200）：Acuity 三步脚本、PID0X88/PID0X99、linux_sdk 移除。
- https://www.khadas.com/vim4 与 https://www.khadas.com/vim3（200）：8GB 2016MHz 64-bit LPDDR4X、M.2、KBI 组合接口、A311D 5.0 TOPS。
- https://www.beagleboard.org/boards/beagleplay（200）：AM625、GPU >8 GFLOPs、板级扩展口，无 NPU/PCIe/M.2 条目。
- https://github.com/airockchip/rknn-toolkit2（raw README 200）：v2.5.0、Python 3.6–3.12、芯片列表与 v1 不兼容声明。
- https://hailo.ai/products/ai-accelerators/hailo-8-ai-accelerator/（200）：26 TOPS、典型 2.5W、片内内存无外部 DRAM、M.2/PCIe、框架与 OS 支持。
- https://learn.microsoft.com/en-us/windows-hardware/drivers/usbcon/usb-faq--introductory-level（200）与 https://www.ti.com/lit/ds/symlink/tusb1310.pdf（200）：USB 3.0 5 Gbps、USB 2.0 480 Mbps、8b/10b、PIPE 16-bit × 250MHz。

两处边界需要交代清楚：第一，Coral 官网产品页在本机 302 跳转至无法连接的域名，因此本文不引用其具体型号的 TOPS 与接口参数，也不据此下断言；第二，板级带宽与 USB 有效载荷都是官方数字或总线理论上限，权重搬运时间表是算术推导，不等于任何板卡的实测推理耗时。关于 TOPS 分母与解码上限的完整推导，见上一篇单板机算力文章。

## FAQ

**Q：** VIM4 产品页写着 3.2 TOPS，为什么我的板子检测不到 NPU？

**A：** 只有 V13A 及之后的 New VIM4（A311D2-N0D）带 NPU，V12 版 A311D2 没有。用 grep -ohm1 360[b|c].* /proc/cpu* 看是否 360c，或 cat /sys/devices/soc0/revision 看是否 36:c；360b 或 36:b 属于无 NPU 版本。

**Q：** VIM3 的 M.2 插槽和 USB 3.0 能同时满速使用吗？

**A：** 官方产品页把 USB 3.0 与 PCIe 描述为通过 Khadas KBI 切换的 combo 接口，两者是二选一；M.2 插座另用于 SSD 与扩展板。实际同时使用情况应查对应载板原理图与官方说明，本文不替它推断并发带宽。

**Q：** 外接 M.2 加速器一定比板载 NPU 慢吗？

**A：** 不能这样推断。Hailo-8 官方把 26 TOPS 与「无外部 DRAM、权重全部片内集成」并列，若权重驻留在卡上，主机经 M.2/PCIe 只传输入与输出张量；按本文算术推导，一帧 224×224×3 INT8 输入在 USB 3.0 500 MB/s 理论上限下仅 0.3011 ms。真正决定瓶颈的是权重是否每次都要从主机搬运，以及驱动栈是否支持你的板卡与系统。

**Q：** RKNN-Toolkit2 v2.5.0 能直接部署到 RK3399Pro 吗？

**A：** 不能。官方 README 明确把 RK3399Pro 与 RK1808、RV1109、RV1126 指向旧版 rknn-toolkit 仓库，并写明 Toolkit2 与 Toolkit 不兼容；v2.5.0 的支持列表从 RK3562/RK3566/RK3568 系列开始。

## 相关阅读与结语

- [单板机 3.2 TOPS 怎么读：VIM4 官方口径冲突与解码天花板](https://yaohehe.github.io/2026-12-28-32-tops-vim4.html)
- [AI mini PC 的 NPU 列到底买了什么](https://yaohehe.github.io/2026-12-02-2026-ai-mini-pc-npu.html)
- [ONNX 输入输出签名的四个来源](https://yaohehe.github.io/2026-11-29-onnx-graphinput-initializer-opset.html)
- [程序员单板机横评：树莓派 5、Orange Pi 5 与 Radxa Rock 5](https://yaohehe.github.io/2026-10-02-2026-raspberry-pi-5-vs-orange-pi-5-vs-radxa-rock-5.html)

算力数字是结果，不是起点。先按官方命令确认板级版本，再让内核、SDK 分支与模型格式对齐，最后才算接口和权重驻留；这三道门任何一道没过，TOPS 再高也不会变成你的推理速度。
