# dsh-opendesign-monitor

一个独立的 DeepSeek Harness（DSH）插件：在左侧栏底部、设置区上方，用一张单独的卡片显示 **OpenDesign Cloud 钱包余额** 和 **Coding Plan 用量窗口**（5 小时 / 7 天）及重置倒计时。

它不依赖 `dsh-usage`、`dsh-balance-hub` 或其他插件，也不修改它们。

## 兼容性

- 适用 DSH：`^0.4.0-rc.2`（已在 DSH 0.4.0-rc.2 验证）。
- 0.1.0 声明 `^0.4.0-rc.1`；0.1.1 起最低版本提升到 `0.4.0-rc.2`。

## 搜索关键词

OpenDesign 余额 / OpenDesign 用量 / OpenDesign 配额 / Coding Plan 额度 / Coding Plan 用量 / 5 小时窗口 / 7 天窗口 / 重置时间 / 刷新时间 / 余额监控 / 用量监控 / OpenDesign Cloud / vela / DSH 插件 / DeepSeek Harness 插件 / dsh-opendesign-monitor / opendesign-balance / opendesign-usage / quota-monitor。

## 显示内容

卡片固定在侧栏底部，主题自适应，语言跟随页面：

```
OpenDesign  GO                      $1.10
5小时 · 已用 13.0%              2 小时后重置
7天   · 已用 4.4%               6 天后重置
今日 $0.00              更新于 23:31  刷新
```

- 钱包余额：`$` 金额，来自 `vela billing summary --format json` 的 `balanceUsd`。
- 今日消费：`todayConsumedUsd`。
- 5 小时窗口：`durationSeconds = 18000`；7 天窗口：`durationSeconds = 604800`。
- 已用百分比 = `usedCredits / limitCredits`；重置倒计时来自 `resetsAt`，悬停可看精确时间与 credits 明细。
- 每 30 秒自动刷新（可由配置调整），页面重新可见时立即刷新，也可点「刷新」。
- 读取失败时显示具体错误，不会把失败显示成 0。

## 前置条件

1. 有一个 OpenDesign Cloud 工作空间，并已使用 OpenDesign 的 Coding Plan 套餐模型。
2. 本机有官方 `vela` CLI。可以来自 OpenDesign 桌面端，也可以单独安装 npm 包 `@powerformer/vela-cli`。
3. 已运行 `vela login` 完成设备授权。插件复用 `vela` 的本地登录态，不读取也不保存 control key 或 API key。

插件按以下顺序查找 `vela`：

1. 配置的 `velaPath`
2. 环境变量 `OPENDESIGN_VELA_PATH`
3. `$DSH_HOME/bin/vela(.exe)`（Windows 下为 `vela.exe`）
4. OpenDesign 桌面端默认安装目录
5. `PATH`

## 安装

发布到 npm 后：

```shell
dsh plugin --profile desktop add dsh-opendesign-monitor
```

也可以从本地目录或安装包安装：

```shell
dsh plugin --profile desktop add <本插件目录或 tgz>
```

或在 DSH 的 **插件** 页面通过 **添加插件** 输入包名或本地路径。

## 配置（可选）

一般不需要配置：插件会自动查找 `vela`，并通过 `vela team-projects list` 自动获取当前工作空间的 `workspaceId`。

需要覆盖时，在 `$DSH_HOME/profiles/<profile>/cordis.patch.yml` 中加入：

```yaml
- id: opendesign-monitor
  config:
    velaPath: 'D:\AI\dsh\bin\vela.exe'
    workspaceId: 'your-workspace-id'
    intervalSeconds: 30
    cacheTtlSeconds: 20
```

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `velaPath` | 自动查找 | `vela` 可执行文件路径 |
| `workspaceId` | 自动发现 | OpenDesign 工作空间 ID；自动发现失败时填写 |
| `intervalSeconds` | `30` | 卡片轮询间隔，10–3600 秒 |
| `cacheTtlSeconds` | `20` | 宿主侧缓存时间，0–600 秒 |

也可用环境变量 `OPENDESIGN_VELA_PATH`、`OPENDESIGN_WORKSPACE_ID` 覆盖对应项。

## 工作方式

Host 半区在 `apply` 中注册两个需要已登录会话才能访问的接口：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/opendesign-usage/state` | 返回钱包与 Coding Plan 状态（带 20 秒缓存） |
| `POST` | `/api/opendesign-usage/refresh` | 强制刷新（5 秒内不重复执行） |

Host 调用：

- `vela billing summary --format json`：钱包余额与今日消费。
- `vela team-projects list`：自动发现 workspace ID。
- `vela billing preflight --workspace-id <id> --format json`：Coding Plan 窗口与 `resetsAt`。

Client 半区在侧栏底部创建独立卡片，轮询上述接口。数据全部在本机通过 `vela` 获取，不经过本插件作者的服务器。

## 安全与隐私

- 不保存、不返回、不显示任何 API key 或 control key。
- 接口使用 DSH 的登录会话鉴权，其他网页不能直接读取。
- 只执行本机 `vela` 的这些只读子命令。

## 故障排查

| 卡片显示 | 原因与处理 |
| --- | --- |
| 未找到 vela CLI… | 安装 OpenDesign 或 `@powerformer/vela-cli`，并设置 `velaPath` 或 `OPENDESIGN_VELA_PATH` |
| OpenDesign 未登录… | 在本机终端运行 `vela login` 完成设备授权 |
| 未获取到套餐窗口 | 检查账号是否有 Coding Plan 套餐，或手动配置 `workspaceId` |
| 未找到 workspace ID | 运行 `vela team-projects list` 确认有工作空间，或配置 `workspaceId` |
| `—` | 对应字段缺失或查询失败，悬停可看错误信息 |

## 限制

- 只展示 OpenDesign 接口实际返回的窗口：Go 套餐有 5 小时和 7 天窗口，Plus / Pro / Max 通常只有 7 天窗口。
- 卡片挂载在 DSH 侧栏底部的现有 DOM 位置（与 `dsh-usage` 相同的做法）。DSH 如果调整侧栏结构，需要适配选择器。
- 这是社区插件，不是 OpenDesign 或 DeepSeek 的官方产品。

## License

MIT

## 更新记录

- 0.1.1：支持 DSH 0.4.0-rc.2；增强搜索关键词、别名与描述。
- 0.1.0：首次发布。
