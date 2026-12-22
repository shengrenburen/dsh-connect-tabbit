# 页问（Tabbit）接入 DSH 与工具调用修复记录
本文记录把本机已登录的页问浏览器（Tabbit）接入 DeepSeek Harness（DSH）的过程，
以及排查「模型说没有工具 / 返回未知工具 / 有思考没正文」时实际做过的修复。

## 核心功能
- 自动凭据刷新（核心重点，自动执行）：**每7天自动检测**（无需手动触发） Token 过期，从本机页问客户端提取，无需手动操作；
- 拦截原生工具调用：把页问的 mcp__phone_* 转换成 DSH 手机操控指令，解决“未知工具”；
- 修复会话复用：旧对话失败后新开即可；
- 模型缓存：解决 DSH Go 重启后列表消失

## 1. 接入前提
- 已安装 DSH，且能加载 Cordis 插件（DSH Go 的 profile 名为 `web`）。
- 已登录页问（国内版 `web.tabbit.com`，国际版 `web.tabbit.ai`，账号不通用）。
- 插件只读取凭据，不会把 token、cookie、手机号写进配置或仓库。

## 2. 凭据来源
`lib/auth.js` 按顺序解析：
1. 环境变量：国内版 `TABBIT_TOKEN` + `TABBIT_USER_ID`；国际版前缀为 `TABBIT_GLOBAL_`。
2. `$DSH_HOME/.tabbit-auth.json`（文件权限 600）。
3. 浏览器 cookie 数据库（浏览器退出时可用；App-Bound v20 cookie 会回落）。
4. 官方 `tabbit-cli`（浏览器运行时走它拿明文 cookie）。
### 手机 / Linux 无头客户端
DSH Go 跑在 Android 的 Ubuntu 环境里，无法直接读取 Android 上的浏览器 cookie，
因此可以从本机已登录的页问 Linux 客户端提取凭据：
```bash
node scripts/tabbit-refresh.mjs
```
脚本通过临时的无头浏览器 + CDP 读取 cookie，只写 `$DSH_HOME/.tabbit-auth.json`，
不打印任何凭据值。它支持这些环境变量：`DSH_HOME`、`TABBIT_EDITION`、
`TABBIT_PROFILE_DIR`、`TABBIT_BROWSER_BIN`、`TABBIT_DEBUG_PORT`。
插件发现 token 过期（默认提前 12 小时）时，会优先调用
`$DSH_HOME/tabbit-refresh.mjs`；没有这个文件时使用插件自带的
`scripts/tabbit-refresh.mjs`。
### 相关配置
模型选择默认项和记忆选项由宿主 `agentDefaultModel` 管；插件不需要把 key 写进
`cordis.patch.yml`，页问版本在插件配置里用 `region: cn` / `global` 切换。

## 3. 安装与验证
从本仓库安装到 DSH：
```bash
dsh plugin --profile web add github:shengrenburen/dsh-connect-tabbit
```
安装后重启 DSH Go，验证：
1. 模型选择器出现 Tabbit 系列模型（如 LongCat-2.0 ×0.1）；
2. 发「打开抖音」指令，正常返回结果，不再显示“未知工具”；
3. 若失败，新开对话重试（旧会话状态可能残留）。

## 4. 已知限制与排查
- 模型兼容性：LongCat-2.0、GLM-5.4 稳定，DeepSeek-V4.1-Flash 偶发原生调用，已兜底；
- 会话失败：新开对话即可，无需重置插件；
- 凭据错误：运行 `tabbit-refresh.mjs` 刷新，或重新登录页问浏览器。
