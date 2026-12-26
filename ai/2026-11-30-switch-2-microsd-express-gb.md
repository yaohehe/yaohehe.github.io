---
title: "Switch 2 扩容账：五张 microSD Express 卡的每 GB 单价"
lang: zh-Hans
slug: 2026-11-30-switch-2-microsd-express-gb
published: 2026-11-30
html_url: https://yaohehe.github.io/2026-11-30-switch-2-microsd-express-gb.html
kind: affiliate
tags: [Switch 2, microSD Express, 存储扩展]
has_affiliate_links: true
---

任天堂官网的 Switch 2 规格页上，存储那一栏只有一行字：256 GB (UFS)，后面挂着一个星号，说明一部分容量留给系统。同一页再往下几行，microSD Express 卡槽写得更硬：只兼容 microSD Express 卡，最高 2 TB；不兼容 microSD Express 的普通 microSD 卡，只能用来从主机复制截图和视频。

这两行把扩容的规则定死了。容量不是想加多少就加多少，卡也不是随便买一张就能用。你在货架上看到的那张便宜 microSD，插进去之后既不装游戏也不存存档，只当读卡器用。

我实际做的是把美亚五张卡的商品页逐张打开，把 buybox 价、标称读写、速度等级、质保条款逐行抄下来对照，再把每 GB 单价算出来。算术结果和直觉相反：容量越大，每 GB 反而越贵。256GB 段最低 0.215 美元，1TB 段是 0.283 美元，涨了三成。

价格与库存均以发稿时的商品页为准，汇率与促销会变，下单前请自行复核。本文含 [Amazon](https://www.amazon.com/?tag=techpassive-20) 联盟链接，通过链接下单本站可能获得佣金，商品价格不受影响。

*选卡四步核对 · 依据本文步骤自绘示意图*

## 官方规格里那两行才是门槛

先把官方原文摆出来，后面所有判断都从这里出发。存储栏是 256 GB (UFS)，星号注脚写「A portion of the storage is reserved for use by the system」，也就是系统先拿走一部分，用户拿到手的不是完整的 256GB。

卡槽那行是「Compatible with microSD Express cards only (up to 2 TB)」，紧跟一句「microSD memory cards that are not compatible with microSD Express can only be used to copy screenshots and videos from Nintendo Switch」。

这两句话合起来，等于给扩容设了两道闸：容量上限 2TB，介质类型限定 microSD Express。

Express 和普通 microSD 的差别不在容量，在总线。普通 microSD 走 UHS-I，理论 104 MB/s；microSD Express 在同样的卡形里加了一组 PCIe 通道，SD 7.1 规范下用 PCIe Gen3 单通道，配上 NVMe 协议。这也是为什么这批卡的标称读速能写到 800 MB/s 以上，而普通 UHS-I 卡普遍停在 100 到 200 MB/s。

再算一层：PCIe Gen3 单通道的原始速率是 8 GT/s，用 128b/130b 编码，有效带宽约 984.6 MB/s。这是物理上限。所以你在商品页上看到 890、880、800 这些数字，全都在 90% 上下徘徊，没有一家敢写 1 GB/s。

回头看 10 月那篇 SD 卡的横评，当时按 UHS-II 与 SD Express 两代分档，结论是「设备决定上限」。Switch 2 把这句反过来用了：卡的上限由卡自己给，能不能跑到由主机决定。想补这一层背景，可以先读[那篇 SD Express 与 UHS-II 的对照](https://yaohehe.github.io/2026-10-07-2026-sd-uhs-ii-sd-express.html)。

## TL;DR：先定容量段，再核速度等级

🧮 **预算优先、只装十几个游戏**：TEAMGROUP APEX 256GB，$54.99（截至发稿）。800/700 MB/s，PCIe Gen3x1 + NVMe 1.3，V30、U3、A1，五张里每 GB 成本最低的一张。

⚡ **想要页面上最高的读速数字**：Integral Gamer's Edge X 256GB，$56.94（截至发稿）。标 890/750 MB/s，比上面那张贵 1.95 美元，读速宣称高 90 MB/s。

📦 **要附转接卡套、要长期质保**：GIGASTONE 256GB，$79.99（截至发稿）。880/650 MB/s，附 microSD 转 SD 卡套，五年有限质保。它是三张 256GB 里价最高的，差价在附件和保修条款上。

🎮 **要官方授权标识、容量翻倍**：SanDisk 512GB，$129.99（截至发稿）。880/650 MB/s，页面明确写 Officially licensed for Nintendo Switch 2，终身有限质保。

🗄 **一次装完整个库、不打算再换**：SanDisk 1TB，$289.99（截至发稿）。880/800 MB/s，V90，终身有限质保。它的速度宣称有一个前提写在卖点里，第七节拆。

五张卡都在 2TB 上限内，都能插进 Switch 2 的卡槽。差别只在容量、单价、标注口径与保修。

## 256GB 段之一：$54.99 的 TEAMGROUP

TEAMGROUP APEX 256GB 是这五张里把总线写进卖点的一张：PCIe Gen3x1 配 NVMe 1.3，标 800 MB/s 读、700 MB/s 写，型号 TAPMSDE256GIV30A102。商品页在[这个链接](https://www.amazon.com/dp/B0F5Q393F5?tag=techpassive-20)，发稿时 buybox 价 $54.99。

它的规格表有一处栏目名对不上：Read Speed 800 megabytes per second，紧接着 Media Speed 700 megabytes per second。Media Speed 不是标准字段，按数值和卖点里的 700 MB/s 写入对照，这里填的应该是写入速度。参数表用了非标准栏名，说明这张表是人工填的，不是从规范文档里导出的。

第二个要注意的是速度等级那一行：Class 10 加 V30。这两个都是 UHS 时代的指标。V30 的意思是持续写入不低于 30 MB/s，而这张卡宣称写入 700 MB/s，两者差 23 倍。等级标注不等于性能上限，它只是给录像场景兜底的最低保证。放在游戏机里，这个数字基本不起作用。

第三个是质保：页面只写 Limited Warranty，没给年限。同段的另外两张都写了具体年限，这一栏留空，属于信息披露不完整。

*TEAMGROUP APEX 256GB microSD Express 官方产品图 主图 · 图片来源：官方页面 / 品牌官网*

*TEAMGROUP APEX 256GB microSD Express 官方产品图 细节 1 · 图片来源：官方页面 / 品牌官网*

*TEAMGROUP APEX 256GB microSD Express 官方产品图 细节 2 · 图片来源：官方页面 / 品牌官网*

*TEAMGROUP APEX 256GB microSD Express 官方产品图 细节 3 · 图片来源：官方页面 / 品牌官网*

*TEAMGROUP APEX 256GB microSD Express 官方产品图 细节 4 · 图片来源：官方页面 / 品牌官网*

*TEAMGROUP APEX 256GB microSD Express 官方产品图 细节 5 · 图片来源：官方页面 / 品牌官网*

*TEAMGROUP APEX 256GB microSD Express 官方产品图 细节 6 · 图片来源：官方页面 / 品牌官网*

## 256GB 段之二：$56.94 的 Integral

Integral Gamer's Edge X 256GB 的标题里塞了六个参数：890MB/s Read、750MB/s Write、4K Video、A2、NVMe PCIe。商品页在[这里](https://www.amazon.com/dp/B0FC6Z6HQF?tag=techpassive-20)，发稿时 buybox 价 $56.94。

问题出在 A2 这个标上。标题写 A2，卖点第二条写的是 A1 Performance Class Certified，理由是「优化应用启动速度」。同一个页面，标题给 A2，正文给 A1。应用性能等级 A1 与 A2 的区别在随机读写 IOPS 门槛，A2 的要求更高。买家按标题买，拿到的是不是 A2，页面自己没给出一致答案。

第二个是「8x faster than UHS-I microSD Cards」这句。UHS-I 卡的理论上限是 104 MB/s，890 除以 104 等于 8.56，算术对得上。但它没写对照组是哪一张卡、在什么设备上测的。这类倍数说法在存储行业里默认指理论上限之比，不是实测文件传输。

第三个是质保条款：规格表写 Warranty Type Lifetime，比同段另外两张都长。这一栏是它相对 $54.99 那张的主要差价来源之一。

*Integral Gamer's Edge X 256GB microSD Express 官方产品图 主图 · 图片来源：官方页面 / 品牌官网*

*Integral Gamer's Edge X 256GB microSD Express 官方产品图 细节 1 · 图片来源：官方页面 / 品牌官网*

*Integral Gamer's Edge X 256GB microSD Express 官方产品图 细节 2 · 图片来源：官方页面 / 品牌官网*

*Integral Gamer's Edge X 256GB microSD Express 官方产品图 细节 3 · 图片来源：官方页面 / 品牌官网*

*Integral Gamer's Edge X 256GB microSD Express 官方产品图 细节 4 · 图片来源：官方页面 / 品牌官网*

*Integral Gamer's Edge X 256GB microSD Express 官方产品图 细节 5 · 图片来源：官方页面 / 品牌官网*

*Integral Gamer's Edge X 256GB microSD Express 官方产品图 细节 6 · 图片来源：官方页面 / 品牌官网*

## 256GB 段之三：$79.99 的 GIGASTONE

GIGASTONE 256GB 是这一段里价最高的一张，$79.99（截至发稿），商品页在[这个地址](https://www.amazon.com/dp/B0FQJCWKRW?tag=techpassive-20)。标 880 MB/s 读、650 MB/s 写，SD 7.1，V30、U3、Class 10，五年有限质保，附 microSD 转 SD 卡套。

它比 Integral 贵 23 美元，比 TEAMGROUP 贵 25 美元。差价买到的是转接卡套和五年质保，读写数字并不是这一段最高的。按每 GB 算，它是五张里第二贵的，0.312 美元/GB，只比 1TB 那张低一点。

转接卡套这条要单独说。microSD Express 的 PCIe 通道走的是 microSD 卡背面那排附加触点，普通的 microSD 转 SD 卡套只是把 UHS 引脚引到 SD 尺寸上，不引 PCIe。所以把这张卡塞进卡套、再插进 SD 卡读卡器，速度会回落到 UHS-I 档位，跑不出 880 MB/s。这个卡套的用处是让卡能插进老式 SD 槽做数据搬运，不是让老设备获得 Express 速度。

反过来，Switch 2 的卡槽本来就是 microSD 规格，卡套在这台机器上一次都用不上。买它等于买了一个只能给别的设备用的配件。

*GIGASTONE 256GB microSD Express 官方产品图 主图 · 图片来源：官方页面 / 品牌官网*

*GIGASTONE 256GB microSD Express 官方产品图 细节 1 · 图片来源：官方页面 / 品牌官网*

*GIGASTONE 256GB microSD Express 官方产品图 细节 2 · 图片来源：官方页面 / 品牌官网*

*GIGASTONE 256GB microSD Express 官方产品图 细节 3 · 图片来源：官方页面 / 品牌官网*

*GIGASTONE 256GB microSD Express 官方产品图 细节 4 · 图片来源：官方页面 / 品牌官网*

*GIGASTONE 256GB microSD Express 官方产品图 细节 5 · 图片来源：官方页面 / 品牌官网*

## 512GB：SanDisk 那张官方授权卡

SanDisk 512GB 的页面第一句就是 OFFICIALLY READY FOR NINTENDO SWITCH 2，规格表里也重复了一遍 Officially licensed for Nintendo Switch 2。商品页在[这里](https://www.amazon.com/dp/B0GRWN18WL?tag=techpassive-20)，发稿时 buybox 价 $129.99，页面另标列表价 $199.99。

标称 880 MB/s 读、650 MB/s 写，型号 SDSQXFN-512G-GR6ZN，终身有限质保，重量 0.27 克。它的读写数字和 GIGASTONE 那张 256GB 完全相同，容量翻倍，单价从 0.312 降到 0.254 美元/GB。

速度等级这一栏值得单独看：Class 10，没有 V 等级。同系列 1TB 那张标的是 V90。写入宣称 650 MB/s 却只挂 Class 10（最低 10 MB/s），这个组合说明厂方对 512GB 这一档的最低写入保证给得比较保守，或者干脆没做 V 等级认证。

官方授权的实际价值在于兼容性背书。任天堂官网对第三方配件有一句「无法保证所有产品的功能」，授权卡等于把这句话从「不保证」变成「厂商担保」。对一张要长期插在主机里的卡，这个背书比 90 MB/s 的读速差更值钱。

*SanDisk 512GB microSD Express 官方产品图 主图 · 图片来源：官方页面 / 品牌官网*

*SanDisk 512GB microSD Express 官方产品图 细节 1 · 图片来源：官方页面 / 品牌官网*

*SanDisk 512GB microSD Express 官方产品图 细节 2 · 图片来源：官方页面 / 品牌官网*

*SanDisk 512GB microSD Express 官方产品图 细节 3 · 图片来源：官方页面 / 品牌官网*

*SanDisk 512GB microSD Express 官方产品图 细节 4 · 图片来源：官方页面 / 品牌官网*

*SanDisk 512GB microSD Express 官方产品图 细节 5 · 图片来源：官方页面 / 品牌官网*

*SanDisk 512GB microSD Express 官方产品图 细节 6 · 图片来源：官方页面 / 品牌官网*

## 1TB：$289.99 与它的读卡器前提

SanDisk 1TB 是这一组里容量最大、单价也最高的一张，$289.99（截至发稿），商品页在[这个链接](https://www.amazon.com/dp/B0H5T9DX5N?tag=techpassive-20)。标 880 MB/s 读、800 MB/s 写，V90，终身有限质保，型号 SDSQXF8-1T00-GNCNN。

它的卖点里有一句藏得很深：传 60 分钟 4K UHD（30 fps）素材不到 15 秒，条件后面跟着括号，要配 SANDISK PRO-READER SD Express Dual Card，另售。那个括号是关键——15 秒的成绩要配一个另售的读卡器才成立。主机里跑不出这个数字，因为主机不是读卡器。

更值得抄下来的是另一句：在 microSD UHS-I 与 UHS-II 设备上以 UHS-I 速度运行。厂方自己承认，这张卡插进老设备就退回 UHS-I。Express 是双向的，卡和设备都得支持，缺一边就掉档。你手里那台笔记本的内置卡槽，绝大多数只到 UHS-II。

V90 这个等级是五张里独有的一项。V90 要求持续写入不低于 90 MB/s，对应 8K 录制的门槛。放在 Switch 2 上，这个等级用不到，它更像是对产品定位的说明。

*SanDisk 1TB microSD Express 官方产品图 主图 · 图片来源：官方页面 / 品牌官网*

*SanDisk 1TB microSD Express 官方产品图 细节 1 · 图片来源：官方页面 / 品牌官网*

*SanDisk 1TB microSD Express 官方产品图 细节 2 · 图片来源：官方页面 / 品牌官网*

*SanDisk 1TB microSD Express 官方产品图 细节 3 · 图片来源：官方页面 / 品牌官网*

*SanDisk 1TB microSD Express 官方产品图 细节 4 · 图片来源：官方页面 / 品牌官网*

*SanDisk 1TB microSD Express 官方产品图 细节 5 · 图片来源：官方页面 / 品牌官网*

*SanDisk 1TB microSD Express 官方产品图 细节 6 · 图片来源：官方页面 / 品牌官网*

## 每 GB 单价：容量翻倍，单价反而涨

把五个 buybox 价按 1024 进制折算，得到这张表：

| 卡 | 页面价 | 容量 | 每 GB | 标称读/写 | 速度等级 |
|---|---|---|---|---|---|
| TEAMGROUP APEX 256GB | $54.99 | 256 GB | 0.215 | 800 / 700 | C10 V30 U3 A1 |
| Integral 256GB | $56.94 | 256 GB | 0.222 | 890 / 750 | A1（标题写 A2） |
| GIGASTONE 256GB | $79.99 | 256 GB | 0.312 | 880 / 650 | C10 V30 U3 |
| SanDisk 512GB | $129.99 | 512 GB | 0.254 | 880 / 650 | C10 U3 |
| SanDisk 1TB | $289.99 | 1024 GB | 0.283 | 880 / 800 | C10 V90 U3 |

同容量段内部先看：三张 256GB 从 0.215 到 0.312，跨度 45%。这个差距不来自速度，890 与 800 的读速差只值 1.95 美元；差距来自保修条款和附件。

跨容量段看，曲线是往上走的：256GB 0.215，512GB 0.254（涨 18%），1TB 0.283（再涨 11%）。这和 SSD 市场「容量越大单价越低」的常识相反。

原因在供给结构。microSD Express 是 2024 年才量产的介质，1TB 这一档的颗粒与主控成本都还在高位，产量也远小于 256GB。你为 1TB 付的不只是容量，还有这一档的稀缺性。

所以「买大容量更划算」在这批卡上不成立。如果你的游戏库只有十几个游戏，256GB 段那张的每 GB 成本明显更低。

## 三个标注陷阱

第一，**等级标注和宣称速度不是一回事**。五张卡里四张标 V30 或 C10，只有 1TB 那张标 V90。V30 的意思是持续写入不低于 30 MB/s，C10 是 10 MB/s。这些数字是录像场景的兜底保证，不是性能上限。看到 V30 就以为卡慢，或者看到 700 MB/s 就以为等级没用，两种读法都错。

第二，**参数表的栏目名可能是人工填的**。TEAMGROUP 那张表里 Media Speed 700 这一栏，标准字段里没有这个名字，按卖点推断是写入速度。同类现象还有 GIGASTONE 把 Flash Memory Type 填成 microSD Express，而 SanDisk 两张填的是 Micro SDXC Memory——同一类产品，三家填了三种。

第三，**转接卡套不会把 UHS 变成 PCIe**。GIGASTONE 附的卡套只能让卡插进 SD 槽，不会给老设备加上 PCIe 通道。这条对买卡的人最实际：如果你打算用笔记本内置槽往卡里拷游戏，先确认那槽支持 SD Express，否则你会看到 100 MB/s 左右的速度，和标称的 880 差一个数量级。

顺手说一句线材侧的同类问题：USB-C 线缆的 240W 与 40Gbps 也是两张表在说话，[那篇线缆横评](https://yaohehe.github.io/2026-11-29-usb-c-240w-40gbps.html)把三个数字各归哪张表拆过一遍。

## 怎么选：按游戏库算

先估体积。Switch 2 的游戏卡带版不占内部存储，数字版才占。主流大作数字版单个体积在 10 到 30GB 区间，第一方大作偏大。按 20GB 一部算，256GB 卡能装十来部，512GB 装二十多部，1TB 装五十部上下。这个算法粗糙，但足够分出档位。

再定预算顺序。如果目标是先能装下、不折腾，256GB 段的 TEAMGROUP 每 GB 最低，$54.99 是五张里门槛最低的入场价。如果你在意页面上的读速数字，Integral 多花 1.95 美元换 90 MB/s 的宣称值。如果你要官方授权背书，直接跳到 512GB 那张。

最后核一遍这三个问题：卡是不是 microSD Express（不是就装不了游戏）、容量在 2TB 以内、主机里有没有足够空间插拔。第三点常被忽略，Switch 2 的卡槽在机身下方，戴着厚壳可能插不到底。

顺带一提桌面端的同类判断：[KVM 那篇](https://yaohehe.github.io/2026-11-27-kvm-8k-edid-usb.html)讲的是标题上的参数谁在决定手感，思路和这里的标注口径是一回事。

## FAQ

**Q：普通的 microSD 卡能不能插 Switch 2？**

能插，但只能用来复制截图和视频。任天堂官网原文限定卡槽「只兼容 microSD Express 卡」，非 Express 卡不能装游戏、不能存存档。

**Q：256GB 够用吗？**

看你怎么买游戏。数字版为主、常年同时装五六个大作的，256GB 加上主机自带的 256GB（扣除系统占用后更少）大致够；喜欢囤库的，直接上 512GB 或 1TB。

**Q：为什么 1TB 每 GB 比 256GB 贵？**

microSD Express 的 1TB 档产量小、颗粒成本高。按本次五个 buybox 价折算，256GB 段 0.215 美元/GB，1TB 段 0.283 美元/GB，容量翻四倍，单价反而涨三成。

**Q：microSD Express 卡能用普通读卡器读吗？**

能读，但会退回 UHS-I 速度。SanDisk 在自己页面写明「在 microSD UHS-I 与 UHS-II 设备上以 UHS-I 速度运行」。要跑满 880 MB/s，得配支持 SD Express 的读卡器，那类读卡器是另一个价位。

**Q：$499.99 的 Mario Kart World 套装值不值？**

任天堂 11 月 12 日的官方公告写明：套装含主机、Mario Kart World 完整下载版、90 天 Nintendo Switch Online 个人会员，建议零售价 $499.99，比原价省 $50，活动期 11 月 22 日到 12 月 5 日。要不要买取决于你是否需要那个游戏和会员，主机本身的存储限制不会因为套装而改变。
