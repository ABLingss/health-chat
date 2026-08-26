# health-chat

轻量、local-first 的个性化健康分析与每日营养运动建议 MVP。

当前已包含可运行的移动端 H5 MVP：六步引导、确定性健康计算、安全降级、每日三条建议、完成/跳过/替换、IndexedDB 持久化，以及可选的 DeepSeek 云函数增强。

- [当前唯一开发范围：MVP](docs/mvp-scope.md)
- [产品与技术方案](docs/product-technical-plan.md)
- [健康档案 v1 示例](docs/health-profile-v1.example.json)

开发时以 `mvp-scope.md` 为准；产品与技术方案只提供后续决策背景，不代表首版范围。

## 本地运行

要求 Node.js 22+：

```bash
npm install
npm run dev:api   # 终端 1：本地运行 DeepSeek 云函数（支持流式）
npm run dev       # 终端 2：前端开发服务器
```

打开终端提示的本地地址即可。`dev:api` 在 8787 端口运行同一份云函数代码，vite 会把 `/v1/daily-plan` 代理过去；未运行或未配置时前端自动使用完整的本地规则计划，不影响演示。

## 验证与构建

```bash
npm test
npm run test:e2e
npm run check
npm run build
```

首次运行端到端测试前执行 `npm exec playwright install --with-deps chromium`。静态站点输出到 `dist/`，Node 云函数单文件输出到 `functions/api/dist/index.mjs`，二者可独立部署。

## DeepSeek 云函数（可选）

1. 复制 `.env.example` 中的变量到云函数平台 Secret/环境变量，填写 `DEEPSEEK_API_KEY`。默认模型 `deepseek-v4-flash`，开启 Thinking（`DEEPSEEK_REASONING_EFFORT=high`），可通过环境变量调整模型、`DEEPSEEK_MAX_TOKENS` 与 `DEEPSEEK_TIMEOUT_MS`。
2. 将 `functions/api/dist/index.mjs` 部署为 Node 22 云函数，入口为 `index.handler`。
3. 把站点的同源 `/v1/daily-plan` 路径路由到该函数。

API key 只由服务端读取，不能使用 `VITE_` 前缀。前端仅在用户主动勾选云端 AI 同意后发送去标识化摘要，并以 SSE 流式展示模型的思考与润色文本；最终仍以安全规则校验为准。高风险安全模式完全不调用模型。云函数不记录请求体或健康字段，模型失败、超时或输出不合规时回退为确定性规则计划。

## 数据与医疗边界

- 健康档案、签到和计划默认只存于浏览器 IndexedDB；没有注册、登录或默认云同步。
- “我的”页可导出全部本地数据，也可一键彻底清空。
- 所有数值先由本地确定性规则计算；LLM 只可润色已经通过安全规则的建议文案。
- 产品提供一般健康教育与生活方式支持，不提供诊断、停药、处方剂量或紧急医疗服务。

主要代码边界：

```text
src/domain/       平台无关 TypeScript：计算、安全规则、计划、schema
src/adapters/     IndexedDB 与 HTTP 边缘适配
src/ui/           Preact H5 界面
functions/api/    无 Express 的 Node 云函数代理
```
