# 页问（Tabbit）接入 DSH 与工具调用修复记录

本文记录把本机已登录的页问浏览器（Tabbit）接入 DeepSeek Harness（DSH）的过程，
以及排查「模型说没有工具 / 返回未知工具 / 有思考没正文」时实际做过的修复。
环境以 DSH Go（Android）上的 Cordis profile 为准，桌面端思路相同。

⚠️ **手机环境关键限制**：
自动凭据刷新目前**只能在有桌面版 Tabbit 浏览器的环境下工作**；手机上无法执行脚本读取 browser profile，
需要手动维护凭证，或在桌面端刷新后把 token 传到手机。

## 核心修复（手机端可用）
1. **拦截原生工具调用**：页问模型直接发 `mcp__phone_*` 调用时，插件自动转换成 DSH 手机操控指令，解决「未知工具」
2. **修复会话复用**：旧对话失败后，新开对话即可重置状态，解决“只思考没正文”“消息切不出来”
3. **模型目录缓存**：DSH Go 重启后，不再丢失 Tabbit 模型列表（本地缓存实现）

## 1. 接入前提
- 已安装 DSH Go，且能加载 Cordis 插件（profile 名为 `web`）
- 已登录页问（国内版 `web.tabbit.com`，国际版 `web.tabbit.ai`，账号不通用）
- 插件**只读取凭据**，不会把 token、cookie、手机号写进配置或仓库，安全可靠

## 2. 凭据来源（分环境）
### 桌面端（带浏览器）
`lib/auth.js` 按顺序解析：
1. 环境变量（`TABBIT_TOKEN` / `TABBIT_USER_ID`）
2. 浏览器 cookie 数据库（退出后可直接读）
3. 官方 `tabbit-cli`（浏览器运行时拿明文）

### 手机端（DSH Go）
- 无法直接读取 Tabbit App 数据，有两种方式：
  1. 从桌面端复制 `~/.dsh/.tabbit-auth.json` 到手机的 `/data/data/...`（或用环境变量）
  2. 设置 `TABBIT_TOKEN` / `TABBIT_USER_ID` 环境变量，手动更新

## 3. 安装步骤（手机 DSH Go）
1. 打开 DSH Go → 左上角菜单 →「插件管理」→「添加插件」
2. 输入仓库地址：`https://github.com/shengrenburen/dsh-connect-tabbit.git`
3. 确认安装，重启 DSH Go 生效

## 4. 验证与使用
- 模型选择器出现 Tabbit 系列模型（推荐 `LongCat-2.0 ×0.1`，兼容性最高）
- 发指令：`打开抖音`，正常返回结果，不会再显示「未知工具」
- 若失败，新开对话重试（旧会话状态可能残留）

## 5. 故障排查
- 凭据错误：检查 token 是否过期，重新在桌面端登录页问，复制新凭证
- 模型列表空：确认 Tabbit 浏览器在运行，或用 `TABBIT_TOKEN` 环境变量
- 工具调用失败：新开对话重试，切换兼容模型
