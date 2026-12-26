---
title: "SaaS 定价的四个作用域：per user 到底按哪一段算"
lang: zh-Hans
slug: 2026-12-03-saas-per-user
published: 2026-12-03
html_url: https://yaohehe.github.io/2026-12-03-saas-per-user.html
kind: technical
tags: [订阅定价, 定价语义, 开发工具]
has_affiliate_links: false
translation_html_url: https://yaohehe.github.io/2026-12-03-saas-pricing-the-four-scopes-behind-a-per-user-pri-en.html
---

做订阅成本表的人迟早会撞上同一堵墙：价签上明明写着 $10 per user/mo, billed annually，你乘 12 得到 120，乘人数得到预算，季度末却发现账单既不是 120 的整数倍，也不是任何一个人数乘 120。

问题不在算术，在于那行字里有四个互相独立的参数，而价签只把其中一个写成大字。我在 2026-12-03 这一天抓了六张官方定价页（Figma、Sketch、Obsidian、CleanShot、TailGrids、Master.dev），把每处价格按周期、基准、席位、资格四段拆开。四段里任何一段读错，预算就会错，而且错得很安静：没有报错，只有一张对不上的账单。

本文不含联盟链接，也不推荐任何一款产品。所有数字都是抓取当天页面上的原文，价格会变，判据不会。

*读一张定价页的四步 · 依据本文步骤自绘示意图*

*文中涉及的技术标识 · 图标来自 Simple Icons（CC0）*

## 同一个 $10，两种计费形状

CleanShot 的价格表一屏里放了两件商品。左边写 CleanShot Basic $35，下面一行是 Pay once, use forever，再下面写 One year of updates 与 1 GB 存储。右边写 CleanShot Pro，档位切换是 Yearly -17% 与 Monthly，选中 Yearly 时价签是 $10 per user/mo, billed annually。

同一屏的 $35 与 $10，三种读法都说得通，但只有一种对：

- 每月付 10 美元。错，价签后面跟着 billed annually。
- 每月 10 美元、一年一次扣 120。对，但只对一个人。
- 每个席位每月 10 美元，五个人一年 600。对，而价签这一屏没有写人数。

第三种读法才是账单上的那个数。那行字里有一个词决定了这件事：per user。它既是价格单位，也是作用域。

## 作用域一：周期 —— 单价按月写，钱按年收

Sketch 的 Standard 档原文是 $12 Monthly / per Editor, billed yearly，同页下方又写一遍 $12 per editor/month, billed yearly。单位是月，周期是年，一个席位一年 144。这两个词出现在同一句里，谁修饰谁全靠语序。

Obsidian 把两种周期并排放，方便对照：Sync 是 $4 USD Per user, per month, billed annually，对面是 $5 USD Per user, per month, billed monthly；Publish 是 $8 USD Per site, per month, billed annually，对面 $10 USD Per site, per month, billed monthly。

4 与 5 之差，可以写成两个百分比：年付省 20%，月付贵 25%。同一组数字，两个答案，取决于你把谁当分母。报价单上不会告诉你它选了哪个分母。

Figma 把这条推到极端。它的定价 FAQ 写：年付 Professional 合同期内新增的座位，Figma charges you a separate monthly subscription for those seats at the monthly price。也就是说，一份年付合同里可以同时存在年价座位与月价座位，混合费率取决于你什么时候招人。

判据：先看 billed 后面那个词，再看单价单位是不是月。两个都看到了，才谈得上乘 12。

## 作用域二：基准 —— 百分号的分母不跟百分号在一起

CleanShot 的 -17% 挂在 Yearly 上。分母是什么？选中 Yearly 时页面只给你 $10，不给你月付价。反算一次：10 ÷ (1 − 0.17) = 12.05，与常见的 $12 吻合；10 ÷ 12 = 0.833，也就是 16.7%。所以 -17% 是把 16.7% 四舍五入之后的标签。这个推导能对上，但它仍然是推导，不是页面原文。

TailGrids 更直接。页头写 Black Friday Deal，后面跟 Get 50% OFF All-Access plans with this coupon at checkout，券码 BLFCM2026。两档实际价签是 $455 划掉、$199 实付，以及 $599 划掉、$349 实付。算下来是 56.26% 与 41.74%。50% 是活动标签，不是任何一档的折扣率，三个数字没有一个是 50%。

Master.dev 换了一个基准：首页原文 Save 37% over individual plans with 10 team members or more。分母是单人价，不是标价。同一句话里还有第二个作用域：10 人起。

判据：百分比出现的地方，找它的分母。找不到分母就自己反算，并在表里把这一格标成推导值，别和原文混在一列。

## 作用域三：席位 —— per user、per editor、per site 不是同一种人

Obsidian 同一张页上有两种 per：Sync 是 per user，Publish 是 per site。一个站点十个人用，Publish 只算一次，Sync 算十次。两行价格挨着放，单位不同。

Figma 在同一档里给出三种席位三个价：Full seat $16/mo、Dev seat $12/mo、Collab seat $3/mo，各带一份 AI 额度。Organization 与 Enterprise 的价签直接标 Billed annually，Full seat 分别是 $55/mo 与 $90/mo。你说「我们有八个人」，这句话在 Figma 里不构成一个可以乘的数量，得先回答八个人里几个要编辑、几个只看。

TailGrids 的两档是一次性买断：单用户 $199，5 人 $349。折成每席位是 $199 与 $69.80，团队档每席位便宜 64.9%。注意方向：团队档的标称折扣 41.74% 比单用户档的 56.26% 更小，而每席位实付反而更便宜。如果按「折扣越大越划算」排序，会选错。

Sketch 的 Mac-only 授权是 per seat $120，不是每人每月，也不含协作、共享与在线预览那几项。

判据：把所有价格换算成每席位每年，再排序。换算之前不要比价，比出来的名次是假的。

## 作用域四：资格 —— 折扣写在条款里，不在价签上

Obsidian 的 FAQ 原文：Students, faculty members, and nonprofit employees are eligible for a 40% discount on Obsidian Sync and Publish. We do not offer any other discounts or promotions。两句话，两个作用域：折扣只作用于 Sync 与 Publish 两项附加服务，商用授权不在内；而且明确说没有别的折扣，所以不必再找。

Sketch 的 NPO 折扣是 50%，作用对象写得更窄：either a yearly Standard subscription or a Mac-only license purchase。月付 Standard 不在内，Professional 也不在内。同一页上 50% 这个数字看着比 Obsidian 的 40% 大方，实际能用的范围小得多。

CleanShot 同页给两种资格两种比例：学生 30%，要用学校邮箱；PixelSnap 2 老客户 20%。价格表上看不出这两条，它们在 FAQ 与折扣区里。

Sketch 还有一种不是折扣的资格限制：From 15 July 2026, we can no longer support direct purchases from customers in India。同一个 URL，不同地区走不了同一条购买路径。

判据：折扣前面那句主语，比折扣后面的数字更重要。谁、哪一档、哪一期，三个都得有。

## 四个作用域乘起来：三年总成本的排序会翻转

把上面四段固定成同一条基线，算 CleanShot 的两种形状。Basic 是 $35 一次性，含一年更新，之后 Optional renewal at $19 per year；Pro 是 $10 每席位每月、按年收款，一个人一年 120。

| 年限 | Pro 订阅 | Basic 买断 + 续更新 | 倍数 |
|---|---|---|---|
| 1 年 | 120 | 35 | 3.43× |
| 3 年 | 360 | 73 | 4.93× |
| 5 年 | 600 | 111 | 5.41× |

倍数随年限拉大，看起来买断稳赢。但 Basic 与 Pro 不是同一档：Pro 多出来的是无限云存储、自定义品牌与团队功能（集中管理、SSO、SCIM），这几行只出现在订阅列。所以这 287 美元省下的是功能，不是纯溢价。

Sketch 同理：Standard 一年 144，Mac-only 120 含一年更新、Yours to keep, forever。第一年买断便宜 16.7%，第三年差 312，但协作功能只在订阅侧。

Obsidian 的差额小得多：年付一年 48，月付一年 60，三年差 36。同一家公司，同一个产品，只因为计费周期不同。

Figma 这一格算不出来：年付合同加中途加座，成本是年价座位与月价座位的混合，而月价在年付视图里不显示。这不是我算错，是价签上没有那个数。遇到这种情况，正确的动作是回去问销售，而不是拿年价乘人数交差。

结论：只比单档的折扣率排不出序；把席位、周期、资格固定成一条基线，排序才会稳定。固定的顺序是先定人数与角色，再定期限，再套资格，最后才比百分比。

## 抓价页时的五个真实失败

这些是我这轮实际撞上的，原文照抄，附修法。

其一，master.dev/pricing 返回 404，正文是 404 - This page is lost :(。价格其实在首页的卖点句里（就是那句 37%）。修法：先抓首页，再在页面内找 Save 与 off，不要假定定价有独立页。

其二，certificates.dev/pricing 也是 404，正文 Page not found: /pricing。定价并进了首页。

其三，namecheap 首页返回 403，响应体 5,653 字节，正文只有一行 Just a moment... Enable JavaScript and cookies to continue。这是 CDN 的挑战页，不是缺页。修法：见到这行字就别重试同一路径，换路径或换时间，重试只会加深拦截。

其四，scrimba.com/pricing 返回 200、8,093 字节，但抽出来的文本只有一行标题 Scrimba Pricing: Free and Pro Plans。价格由前端渲染，页面有价，HTML 没有。修法：判「有没有价」不能看状态码，要看抽文本里有没有数字。

其五，也是唯一不报错的：TailGrids 的价格被拆成单字符节点，$455 在源码里是 $ 4 5 5。用美元符号加数字的正则去抓，第一个命中是 4，455 变成 4，错 113 倍，脚本不报错，日志干净，表格漂亮。修法：先去标签再合并空白，或者把正则放宽到允许中间的空格，抓到之后再去空格。

这五条的共同点是失败发生在「我以为抓到了」和「我真的抓到了」之间。抓取层可以对照 [URL 解析的七处静默改写](https://yaohehe.github.io/2026-11-28-url-urllibparse.html) 与 [HTTP 缓存与 ETag 的默认值](https://yaohehe.github.io/2026-11-17-http-cache-control-etag.html)，它们处理的是响应与解析层同一类问题；校验层可以借用 [JSON Schema 的断言边界](https://yaohehe.github.io/2026-11-19-json-schema.html) 的思路：先断言结构，再谈数值。

## 一份可复用的核对清单

- 价签上的数字乘几：乘 1、乘 12，还是乘席位数
- billed 后面是 annually 还是 monthly，单价单位是不是月
- 百分号的分母在哪一行；找不到就反算，并标注为推导
- per 后面跟的是 user、editor、seat 还是 site
- 折扣的主语：谁、哪一档、哪一期
- 续费价是否写在页面上，还是只写 contact sales
- 抓取日期，以及页面是否会按地区改价
- 结论是否已经换算成每席位每年

八条里前四条决定算得对不对，后四条决定算完之后还能不能用。

## 常见问题

**Q：年付一定比月付便宜吗？** A：多数按 20% 左右让利，Obsidian 的 Sync 与 Publish 都是这个比例（4 与 5、8 与 10）。但年付合同期内新增的座位可能按月价计费，Figma 的 FAQ 明写了这一条，混合费率要单独算。

**Q：写着 lifetime 的是永久更新吗？** A：不是。TailGrids 写 Lifetime Access and Free Updates，那是永久更新；Sketch 的 Mac-only 写 includes one year of updates 与 Yours to keep, forever，那是一年更新、永久可用。两句话听着一样，承诺的不是一件事。

**Q：为什么同一款产品在两张页上价格不同？** A：常见三种原因，都能在同一品牌下同时成立：地区（Sketch 印度区已停止直销）、席位类型（Figma 三种 seat 三个价）、折扣资格（学生与非营利）。看到价差先用这三个去解释，再怀疑自己抓错。

**Q：团队档每人更便宜，为什么标称折扣更小？** A：因为标称折扣的基准是各档自己的原价，而每席位成本跨了档位。TailGrids 的 41.74% 与 56.26% 就是这一组：折扣小，单价低。

## 结语

四个作用域其实是同一个问题：这句话作用在哪一段。价格会变，2026 年 12 月的这几个数字明年基本都不在页上了；但周期、基准、席位、资格这四问不会变。下次看到一行 $10，先把这四个空填完，再乘。
