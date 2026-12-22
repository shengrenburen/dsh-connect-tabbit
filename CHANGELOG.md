# Changelog

本文件记录可见的变更。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

### 修复（Round 11）

- **房间复用状态不一致**：当旧会话出现“未知工具”后，本轮若成功将原生调用转换为 DSH 工具（`usedNativeCalls = true`），会自动清除并新建房间，不再复用失败状态；仅当本轮纯文本协议调用时才复用房间。
- **工具声明被附件和长上下文挤掉**：工具段始终放在输入框正文，系统提示和历史走附件；工具表不变时复用房间不再重发，变化或新房间时重发；保留工具描述和手机工具嵌套参数说明。
- **DSH Go 重启后模型目录消失**：首次目录拉取失败时使用 `$DSH_HOME/tabbit-models-cache-<region>.json`，并补发 `llm/models-updated`。
- **移动端凭据过期**：支持 `$DSH_HOME/.tabbit-auth.json`，token 快过期时调用 `scripts/tabbit-refresh.mjs`（或 `$DSH_HOME/tabbit-refresh.mjs`）刷新。
- **记录偶发空白回复**：模型偶尔只输出思考或空内容，重试或换兼容模型可恢复；详细说明与兼容性表见 `docs/zh-CN-tabbit-integration.md`。

### 修复（Round 8）

- **账号池曾是空壳**：`pool` 只用于管理和展示，`credential()` 从不读它。
  现在池开启时真的按健康度选号，账号级失败（401/403/429）会让该号冷却，
  非账号级失败（格式错、空回复）不会误冷却好号；全冷却时回落到本机登录态。
- **签到端点全错**：按 `/api/activity/v1/activities/<key>/status` 猜的路径全部 404。
  从网页 bundle（`26793.67194027edd21198.js`）读出真实端点：
  `GET /api/commerce/activity/v1/sign-in/status?scene_codes=desktop_pet`，
  `POST /api/commerce/activity/v1/sign-in`，body 必须带 `request_no`（缺了 422）。
  实测签到成功，二次确认通过。

### 修复（Round 9）

- **国际版实际不可用**：`protocol.js` 仍把源写死成 `web.tabbit.com`，
  `region: 'global'` 的对话、用量、建房间、签到、附件上传全部打到国内域名。
  现在六处都跟随凭据的版本选源；`verify-editions.mjs` 用拦截 fetch 的方式
  断言国际版请求里不出现 .com 域名。
- **新增接线审计**（`verify-wiring.mjs`）：逐条检查九个功能是否真的接在
  执行路径上，并反向检查三个旧缺陷（写死源、trace 报错值、settings.section
  缺 label）不再复现。起因是账号池曾经「功能齐全但从不被调用」这类空壳问题，
  单元测试抓不到。

### 测试（Round 10）

- **客户端渲染测试加深**（`verify-client-render.mjs`，26 项）：上一版只测
  「加载中」首帧，那是一小段代码；真正复杂的是 status 拿到数据后的渲染分支。
  现在用带状态的 React 桩（`useState` 真的存值、`useEffect` 真的执行），
  覆盖完整数据、未登录、缺 usage、空模型、账号冷却、错误、四种签到状态，
  逐一断言不抛错且输出含预期文本。
- 测试套件增至 12 套。

## [0.3.0] - 2026-12-22

### 新增与修复
- 拦截页问原生工具调用，转换为 DSH 手机操控指令，解决“未知工具”问题
- 修复房间复用状态不一致，旧会话失败后自动重置，避免静默
- 新增模型目录磁盘缓存，解决重启后列表消失
- 新增凭据自动刷新，支持移动端凭据文件
- 新增插件集成文档（中文），兼容与使用说明
