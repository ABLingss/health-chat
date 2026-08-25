# 个性化健康仪表盘 MVP：产品与技术方案

更新时间：2026-08-25

## 1. 一句话结论

先做一个“2 分钟得到第一份结果、之后逐步补全”的 local-first H5：健康档案保存在用户设备，Node 云函数只负责保护 DeepSeek 密钥、限流和生成结构化建议。前端采用 Vite + TypeScript + Preact，后端首选腾讯云 CloudBase HTTP 云函数，云数据库暂只保存账号、权益、订单和可选的加密备份元数据；不要在 MVP 阶段把全部健康数据默认上传。

> 当前开发必须以 [MVP 范围](mvp-scope.md) 为准。本长文中的 VIP、商城、云备份、实验室、设备和小程序内容都是后续方向，不进入首版，也不应提前搭建。

这个产品的核心不是聊天框，也不是把 `get-based` 原样复制过来，而是下面这个闭环：

```text
启发式采集 → 数据质量/风险校验 → 确定性计算 → AI 个性化解释
     ↑                                            ↓
每日 20 秒签到 ← 行动完成反馈 ← 今日营养/运动卡片 ← 用户选择
```

`get-based` 应被当成领域知识库和数据模型参考。它已经覆盖实验室、身体指标、饮食、运动、睡眠、压力、环境、月经周期、补剂药物、可穿戴设备和 AI context；但它的完整 PWA、同步、基因、设备和高级分析架构远超本 MVP 所需。

## 2. 产品定位与北极星指标

### 2.1 对用户的承诺

“每天告诉我今天最值得做的 3 件事，并解释为什么适合我。”

不是“输入越多越专业”，而是“每多输入一项，都能看见建议为何变得更准确”。建议必须可执行、可替换、可反馈：吃什么、吃多少、什么时候吃；做什么运动、多久、强度如何；如果条件不允许，有什么替代方案。

### 2.2 第一阶段目标用户

优先选择一个窄人群验证，不要同时服务所有健康问题。推荐顺序：

1. 20–45 岁、希望减脂/增肌/改善精力、无复杂慢病的人。
2. 有体检指标、愿意持续记录的人。
3. 后续再扩展代谢风险、女性周期、慢病辅助管理。

复杂疾病、孕期、进食障碍、未成年人、严重肾肝疾病等人群，MVP 只做风险提示和就医建议，不自动生成激进营养目标。

### 2.3 北极星指标

推荐使用“连续 7 天完成至少 1 条建议的用户比例”，而不是消息数、填写字段数或 AI token 数。

辅助漏斗：

- 进入引导 → 完成最低档案。
- 完成档案 → 看见第一份今日计划。
- 看见计划 → 勾选/替换一条行动。
- 次日返回 → 完成签到。
- 第 7 天 → 看见周总结并触达 VIP 价值。

## 3. 信息架构

产品最终保持四个一级入口：

| 入口 | MVP 内容 | 后续内容 |
| --- | --- | --- |
| 健康分析 | 健康概览、数据完整度、优先问题、趋势、风险边界 | 实验室趋势、设备数据、周期分析、报告导入 |
| 每日建议 | 今日 3 项行动、饮食方案、运动方案、替换与反馈 | 周计划、购物清单、外食识别、教练式跟进 |
| 商城 | MVP 只做与建议分离的静态精选页 | SKU、订单、优惠、联盟推广、履约 |
| 我的 | 档案、目标、隐私、权益、导入导出 | 微信登录、支付、家庭档案、设备连接 |

首页默认打开“每日建议”，顶部用一张健康概览卡解释建议依据。聊天是二级能力：“为什么这样建议我？”、“帮我换成便利店能买到的”。不要把聊天当首页，因为空白输入框不能告诉新用户下一步做什么。

## 4. 启发式新用户引导

### 4.1 核心原则

- 先承诺结果，再索取数据：开场先让用户选目标，并展示“约 2 分钟生成第一版”。
- 一屏一个决策，选项优先，必要时才输入文字。
- 每一页说明用途，例如“睡眠会改变今天训练强度”。
- 允许“不知道/稍后填写”；未知值必须保留为 `null`，不能猜测成正常。
- 先最小可用，再渐进补全。一次塞 80 个字段会显著降低转化，也会产生敷衍数据。
- 敏感字段在出现时解释隐私边界和是否会发送到 AI。

### 4.2 三层采集

#### Level 0：第一份建议所需，约 2 分钟

- 核心目标：减脂、增肌、精力、睡眠、体检改善、运动表现。
- 出生年份或年龄段、出生性别、身高、体重。
- 日常活动水平、每周运动次数、可用时间。
- 饮食类型、过敏/禁忌、最不愿改变的习惯。
- 已知疾病、处方药、孕期/哺乳、伤病限制的安全筛查。
- 昨晚睡眠、今日精力、今日可用运动时间。

完成后立即输出第一版，不要求注册。

#### Level 1：提高个性化，约 5–8 分钟，可拆成任务

- 腰围、体脂、血压、静息心率、体重趋势。
- 典型三餐、蛋白质/饮水估计、咖啡因、酒精、外食频率。
- 训练类型、经验、器械、伤病、喜欢/讨厌的运动。
- 睡眠时间、质量、压力、日照和久坐。
- 症状、家族史、补剂、月经/绝经状态。
- 预算、烹饪条件、城市/可得食材。

每完成一个模块，展示“建议准确度”提升以及发生变化的具体建议。

#### Level 2：高价值深度数据

- 体检/实验室数据：日期、数值、单位、实验室参考区间、是否空腹。
- 可穿戴设备：步数、睡眠、HRV、静息心率，以 7/30 天摘要为主。
- 历史目标与干预效果。
- 医生限制、疾病阶段、更完整药物剂量和时间线。
- 后续可选基因、周期和环境数据，但不进入首版。

### 4.3 自适应追问逻辑

问题由规则树选择，不让 LLM 自由决定所有追问：

- 选择减脂 → 询问目标速度、既往减重、饥饿与饮食限制。
- 选择增肌 → 询问训练经验、器械、蛋白来源、伤病。
- 报告高血压/降压药 → 询问近期血压和医生限制，关闭高强度默认建议。
- 女性且处于相关年龄 → 自愿询问周期/孕期；不默认推断。
- 睡眠不足或 HRV 显著低于个人基线 → 当天降低训练强度并优先恢复。
- 有肾病、肝病、进食障碍风险、孕期等 → 进入安全模式，不给高蛋白、强热量缺口或补剂剂量建议。

### 4.4 每日签到

控制在 20 秒：睡眠、精力、压力、酸痛、食欲、体重（可选）、今天可用时间、特殊安排。用户可以只点 5 个刻度和一个计划按钮。每日建议使用“长期档案 + 近 7 天趋势 + 今日签到”，而不是每次把全部历史原文塞给模型。

## 5. 建议生成逻辑

### 5.1 必须是混合引擎

建议分四层：

1. 数据规范化：单位、日期、空值、异常格式、重复记录。
2. 确定性计算：BMI、BMR/TDEE、目标能量区间、蛋白质区间、水分、训练量、睡眠差、趋势等。
3. 安全与冲突规则：疾病、药物、过敏、伤病、孕期、实验室红旗、建议互斥。
4. LLM：解释优先级、结合偏好组织餐食/运动、提供替代项、生成友好语言。

LLM 不应负责算基础热量、不应自行判断药物相互作用、不应把缺失数据当正常，也不应独立决定医疗红旗。

### 5.2 每日输出契约

后端要求模型返回 JSON，并再次校验：

```json
{
  "summary": "今天优先恢复并维持蛋白摄入",
  "confidence": "medium",
  "dataGaps": ["缺少近 7 天体重趋势"],
  "nutrition": {
    "targets": { "caloriesKcal": [1750, 1900], "proteinG": [90, 105] },
    "actions": [
      {
        "id": "n1",
        "title": "午餐增加一掌心蛋白质",
        "why": "当前估计蛋白摄入低于目标",
        "how": "鸡胸、鱼、豆腐三选一",
        "alternatives": ["无糖豆浆 + 鸡蛋"],
        "evidenceRefs": ["profile.diet.proteinEstimateG", "computed.proteinTarget"]
      }
    ]
  },
  "movement": {
    "readiness": "reduced",
    "actions": []
  },
  "safety": {
    "mode": "general_wellness",
    "notices": [],
    "seekCare": []
  },
  "followUpQuestion": "你今天午餐更可能在食堂还是便利店？"
}
```

每条建议都要能追溯到输入字段或确定性计算。模型输出出现未知字段、非法范围或医疗禁区时，服务端丢弃并回退到规则模板。

### 5.3 AI context 压缩

不要发送整个数据库。由纯 TypeScript `buildHealthContext()` 生成版本化快照：

- `stableProfile`：低频变化的目标、体型、饮食偏好、疾病/过敏/药物。
- `trendSummary`：7/30 天聚合值和变化，不发全部原始点。
- `today`：每日签到和现实约束。
- `computed`：规则引擎算好的区间、风险标记和依据。
- `previousPlanFeedback`：昨天完成/替换/跳过的动作。

以快照哈希作为缓存键。相同上下文一天只生成一次主计划；替换某一餐时只发送该动作和必要上下文。

## 6. 技术选型

### 6.1 推荐栈

| 层 | 选择 | 原因 |
| --- | --- | --- |
| Web 构建 | Vite + TypeScript | 静态产物、开发快、部署面广 |
| UI | Preact + JSX | React 心智模型但体积小；比纯 DOM 更容易维护多步表单 |
| 状态 | Preact Signals 或小型自建 store | 不引入 Redux；领域数据仍是普通对象 |
| 校验 | Valibot | 轻量、可组合，客户端与 Node 共用 schema |
| 本地数据 | IndexedDB + `idb` | 可存结构化健康档案、历史、缓存；localStorage 只放偏好和版本号 |
| 样式 | 原生 CSS variables + CSS modules | 无大型 UI kit，方便未来重做小程序视图 |
| 图表 | uPlot 按需懒加载 | 趋势图性能和体积优于完整图表套件；首屏不加载 |
| API | 一个 Node/TypeScript HTTP 云函数 | 隐藏 DeepSeek 密钥、限流、缓存、权益校验、输出校验 |
| 首选部署 | 腾讯云 CloudBase 静态托管 + HTTP 云函数 | Web 与微信小程序都有官方接入路径、国内链路更直接 |
| LLM | OpenAI-compatible provider adapter，首个实现 DeepSeek | 只替换 `baseUrl/model/key` 和少量能力配置即可换供应商 |
| 测试 | Vitest；关键流程再加 Playwright | 先覆盖规则、schema、prompt contract 和 onboarding 分支 |

生产依赖应控制在约 5 个：`preact`、`@preact/signals`、`valibot`、`idb`，以及按需 `uplot`。不要安装 Next.js、NestJS、Prisma、Redux、Tailwind 大型插件链或通用 Agent 框架。

### 6.2 为什么不是“100% 纯前端”

共享 DeepSeek API key 放在浏览器或小程序包里一定可被提取和盗刷。CORS、代码压缩、环境变量和域名白名单都不能保密。因此正确边界是“静态前端 + 一个极薄的无状态 API 函数”，不是传统重后端。

云函数只做：鉴权/匿名设备令牌、频率限制、请求大小限制、去标识化检查、provider 调用、流式转发、JSON 校验、用量记录。健康计算和 UI 全在客户端；密钥和付费权益必须在服务端。

### 6.3 Node 还是 curl

- `curl` 用于调试、健康检查和复现 API 请求。
- 正式接口用原生 Node `fetch`，不需要 OpenAI SDK，也不需要 Express。
- 一个 `POST /v1/daily-plan` 和一个 `POST /v1/chat` 即可起步。
- 使用 Web 标准 `Request/Response` 和 SSE，后续可移植到 Cloudflare Worker、Vercel Function 或腾讯云函数。

### 6.4 数据库结论

MVP 不选“一个云数据库保存所有东西”，而是分层：

| 数据 | MVP 存储 | 原因 |
| --- | --- | --- |
| 健康档案、每日签到、建议历史 | 浏览器 IndexedDB | 最低成本、隐私好、无需登录即可试用 |
| API 密钥 | 云函数环境变量/Secret | 绝不下发客户端 |
| 匿名额度、用量、幂等键 | CloudBase 文档数据库 | 结构简单、Node/小程序接入直接 |
| 用户、VIP 权益、订单 | CloudBase 文档数据库，支付上线时服务端写入 | 权益不能信任客户端状态 |
| 商品目录 | 静态 JSON 起步，后续 CloudBase | MVP 无需 CMS |
| 可选云备份 | 客户端加密后的 blob + 元数据 | 服务端不应默认看见完整健康档案 |
| 复杂运营分析/财务报表 | 达到真实规模后迁移 MySQL/Postgres | MVP 不为假设规模付复杂度成本 |

如果产品面向海外且不计划微信生态，Cloudflare Pages + Worker + D1 会更便宜；D1 是按读写行和存储计费的 serverless SQLite。但当前明确要迁移微信小程序，CloudBase 同时提供 Web、小程序 SDK、云函数、数据库和 HTTP 入口，优先级更高。

### 6.5 可迁移架构

```text
packages/domain (纯 TypeScript，无 DOM、无 wx、无 Node)
  schemas/        健康档案、签到、计划输出
  calculations/   BMR/TDEE/目标区间/趋势
  safety/         风险规则和降级
  context/        LLM context 构建与压缩
  plans/          本地模板、输出归一化

apps/web (Preact)
  pages/ components/ adapters/indexeddb adapters/http

apps/miniprogram (后续原生微信或轻框架)
  pages/ components/ adapters/wx-storage adapters/wx-cloud

functions/api (Node/TypeScript)
  routes/ providers/deepseek auth/ quota/ validation/
```

未来能复用的是 schema、计算、规则、context、API contract 和测试，不是 Web 组件。H5 DOM 与小程序 WXML/WXSS 不同，强行追求 UI 代码 100% 复用，会把首版拖进跨端框架的约束。等 H5 验证交互后，再决定用原生小程序还是 Taro/uni-app。

## 7. DeepSeek 接入设计

DeepSeek 当前提供 OpenAI-compatible 的 `/chat/completions` 接口，因此 provider adapter 只需标准 messages、model、stream 和 token 参数。API key 只存在云函数 secret 中。

建议接口：

```text
POST /v1/daily-plan
Authorization: Bearer <anonymous-or-user-token>
Idempotency-Key: <profileHash:date:promptVersion>

body:
  contextVersion
  promptVersion
  locale
  timezone
  healthContext
```

服务端防护：

- 单设备、单 IP、单用户分层限流；匿名额度更低。
- 请求体硬上限，拒绝任意 URL、工具调用和用户自定义 system prompt。
- provider 超时、重试最多一次；不要在 429 时指数重试造成费用放大。
- 日志默认不记录 body、健康字段和模型完整回答，只记录 request ID、耗时、token、状态和版本。
- 每日主报告缓存；聊天限制轮数并使用摘要。
- provider adapter 支持能力表：`streaming`、`jsonMode`、`reasoning`、`maxTokensField`。
- 输出经 schema 校验与 safety post-check，不合格时使用客户端规则模板降级。

## 8. 安全、隐私与医疗边界

这是健康产品的核心功能，不是页脚免责声明：

- 明确展示哪些数据仅在设备、哪些会发给 AI、哪些会备份。
- 首次调用云 AI 前单独同意；支持撤回、导出和清空。
- 不采集不需要的姓名、身份证、地址；生日可默认只存年月或年龄段。
- 输入自由文本前做提示，避免填写真实姓名、医院号、联系方式。
- 本地档案提供可选 passphrase 加密；但不要承诺浏览器环境“绝对安全”。
- 云备份只上传客户端加密密文，密钥由用户持有。
- 危急症状、极端血压/血糖等走固定规则，展示即时就医提示，不等待 LLM。
- 不诊断、不停药、不调整处方剂量，不对补剂作治疗承诺。
- 所有建议展示置信度、缺失数据和适用边界。
- 商城商品不得因为佣金提高健康推荐优先级；推荐和广告必须有清晰标识。

在正式公开运营、接入支付或处理可识别健康信息前，应做中国适用的隐私、个人信息保护、广告、医疗健康内容和电商合规评估。产品文案应定位为一般健康教育与生活方式支持，而非在线诊疗。

## 9. 商业化设计

### 9.1 免费层

- 完成档案和健康概览。
- 每日 3 条基础行动。
- 7 天历史、基础替换、有限追问。
- 本地导出和删除。

### 9.2 VIP 的真实价值

不要只卖“更多 AI 文字”。更合理的付费点：

- 7/30 天趋势和周计划。
- 更细的宏量营养目标、餐食替换、外食/便利店方案。
- 渐进式训练计划、恢复调整和完成反馈。
- 体检数据趋势和结构化报告。
- 多目标权衡、更多档案、云端加密同步。
- 更高聊天额度只是附加项。

付费触发应出现在用户已经看见价值之后：第 3–7 天周总结、尝试查看趋势、请求第二个替代方案时。不要在首份结果前拦截。

### 9.3 推广和商城

MVP 商城只用静态商品列表和明确的“推广/可能获得佣金”标签，先验证点击，不先做库存、购物车和履约。推荐依据要可解释，允许用户查看不含推广商品的方案。支付和订单建立后，状态只能由支付回调在服务端更新。

## 10. 分析与实验

只采集最小匿名事件，不包含健康值和自由文本：

```text
onboarding_started
onboarding_step_completed {stepId}
first_plan_generated
plan_action_viewed {category}
plan_action_completed {category}
plan_action_replaced {category, reasonCode}
daily_checkin_completed
paywall_viewed {trigger}
subscription_started {plan}
affiliate_clicked {productId, placement}
```

首批实验：引导 2 分钟 vs 5 分钟；今日 3 项 vs 完整日程；第 3 天 vs 第 7 天展示周总结。不要一开始做复杂推荐算法，先用完成率和次日/7 日回访验证价值。

## 11. MVP 范围与路线图

### Phase 0：3–5 天，交互原型

- 移动端优先的四 Tab 壳。
- Level 0 引导和演示档案。
- 规则生成的假数据今日计划。
- 可点击完成/替换，验证展示逻辑。

### Phase 1：1–2 周，可演示 MVP

- IndexedDB、schema 版本、导入导出。
- Level 0 + 部分 Level 1。
- 确定性计算与基础 safety rules。
- Node 云函数接 DeepSeek，结构化输出和 fallback。
- 每日签到、计划缓存、7 天历史。

### Phase 2：1–2 周，验证留存和付费

- 匿名设备额度和可选登录。
- 周总结、VIP entitlement、支付占位流程。
- 静态商城/推广埋点。
- 隐私中心、AI 同意、清空与日志脱敏。

### Phase 3：数据验证后

- 体检报告导入、设备摘要、微信登录与支付。
- 建立 `apps/miniprogram`，直接复用 domain 包和 API contract。
- 根据真实字段查询和运营需求决定是否引入 MySQL/Postgres。

明确不进入首版：基因解析、完整可穿戴 OAuth、多模型 Agent、RAG、社交、医生端、多租户管理后台、复杂库存和物流。

## 12. 关键 rebuttal

### “输入越详细越好”

对分析质量成立，对首次转化不成立。首屏要求大量健康信息会造成退出和低质量乱填。正确方案是最小档案立即给价值，再用“补一项、改善一项建议”的反馈逐步收集。

### “全部纯前端，直接调用 DeepSeek”

个人本机 demo 可以让开发者自己输入 key；公开 MVP 使用你的共享 key 不可以。任何浏览器或小程序中的密钥都能被提取。一个薄云函数是安全底线，不是架构膨胀。

### “直接把 get-based 改成新产品最快”

它的领域覆盖值得复用，但完整代码包含大量当前不需要的同步、加密、实验室、基因、设备和高级 AI 机制。复制整仓会让团队先维护别人的复杂度。应先提炼字段、规则和 context contract，等需要报告导入时再定向移植模块。

### “让 LLM 直接读所有数据并每天给建议”

成本高、结果不稳定、难测试，也容易出现单位和医疗错误。数值目标与安全边界必须确定性计算，LLM 负责表达、组合和替代。这样同一输入的基础目标可复现，模型也容易更换。

### “现在用 Taro/uni-app，后面就不用迁移”

跨端框架可以复用部分视图，但会提前锁定组件、路由和插件生态，而现在连核心引导是否有效都未验证。先保持领域层纯 TS；Web UI 小而可丢弃。H5 验证后再根据小程序团队经验选原生/Taro/uni-app，损失可控。

### “先上 Supabase/Postgres，功能最完整”

Supabase 很适合快速获得 Auth、Postgres、Storage 和 Edge Functions，但当前 MVP 不需要完整 BaaS，且未来重点是微信生态。它会增加一个境外平台依赖和固定生产成本。若未来转向海外、多关系查询或运营后台，再采用 Postgres 很合理。

### “VIP 解锁更多营养建议”

更多建议经常意味着更多决策负担。用户愿意为持续效果、趋势、计划调整、方便的替代方案和数据同步付费，而不是为更长的模型输出付费。免费版给少而可执行，VIP 给连续性和深度。

### “商城直接嵌进健康建议最容易变现”

短期点击可能提高，长期会破坏信任，并带来广告/功效表述风险。建议引擎先产出营养或行为需求，再由独立商品匹配层提供可选商品；自然食物和非商业替代必须同时存在。

## 13. 验收标准

首个可演示版本满足以下条件才算完成：

- 新用户不注册，2 分钟内看到基于自己数据的计划。
- 首份计划至少引用 3 个用户输入，并显示缺失数据。
- 用户可替换、完成或跳过每条行动，次日建议会使用反馈。
- 无网络/LLM 失败时仍有规则版建议。
- DeepSeek key 不出现在静态资源、网络响应或日志。
- 清空数据后本地档案、计划和缓存均删除。
- 危险输入触发固定安全提示，不生成普通减脂/训练计划。
- 移动端 360 px 宽度可完整操作，首屏不加载图表和聊天模块。
- provider、storage、platform 都通过 adapter 隔离，domain 测试不依赖 DOM/Node/wx。

## 14. 参考依据

- DeepSeek 官方 API 采用 OpenAI-compatible 的 Chat Completions 形式，可直接用标准 HTTP/Node 调用：[DeepSeek API Docs](https://api-docs.deepseek.com/)
- CloudBase 云函数支持 Node.js、HTTP、自动伸缩和按使用量计费：[腾讯云 CloudBase 云函数](https://cloud.tencent.com/document/product/876/46899)
- CloudBase 同时支持 Web、小程序、数据库、静态托管和 HTTP 访问入口：[CloudBase 应用场景](https://cloud.tencent.com/document/product/876/20232)
- CloudBase 小程序 SDK 内置在微信小程序运行框架中：[CloudBase 小程序端 SDK](https://cloud.tencent.com/document/product/876/19385)
- 海外备选 D1 是 SQLite 语义的 serverless 数据库，按查询与存储计费：[Cloudflare D1](https://developers.cloudflare.com/d1/)
- Supabase 的优势是 Postgres、Auth、Storage 和 Edge Functions 一体化，但生产方案有固定平台费用：[Supabase Pricing](https://supabase.com/pricing)

## 15. 子代理执行约束

本仓库后续所有委派给子代理的边界明确任务，都必须显式使用全局 `luna_worker`，不能使用匿名或默认子代理。适合拆给 `luna_worker` 的任务包括：单个 schema、单个表单步骤、单条 safety rule、单个 provider adapter、单组测试。架构整合、医疗边界、跨模块数据契约和最终验收由主协调代理负责。
