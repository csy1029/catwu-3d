# 公网部署与联机说明（Render）

## 1. 部署形态

采用 **Render 单个 Web Service（Free 计划）**：

- 前端静态页和 WebSocket 联机由同一个 Node.js 服务提供，同源访问；
- 计划地址：<https://laowu-3d.onrender.com/>，WebSocket：`wss://laowu-3d.onrender.com/ws`；
- 健康检查：`/health`；页面入口：`/`；WebSocket 端点：`/ws`；
- 构建命令：`npm ci && npm run build`；启动命令：`npm start`（即 `node server/server.js`）；
- 运行时：Node.js 24（由 `.node-version` 指定），Render 自动注入 `PORT`。

房间和玩家状态保存在 Node 进程内存中，因此**只能运行一个实例**。Render Free 实例本身就是单实例；不要开启横向扩容，否则同一房间码可能被分配到不同实例。

> `laowu-3d` 是首选的 Render 服务名。如果该子域名已被占用，请在 Render 中换一个名字，并同步修改 `render.yaml` 里的 `name`、`PUBLIC_WS_URL`、`ALLOWED_ORIGINS`。

## 2. 本地启动与验证

```powershell
npm ci
npm run build
$env:PORT = '8787'
$env:HOST = '127.0.0.1'
$env:STATIC_DIR = 'dist'
npm start
```

- 本机访问：<http://127.0.0.1:8787/>
- 健康检查：<http://127.0.0.1:8787/health>
- 自动验证 HTTP、静态页面、音频资源和 WSS 建房/加入：

```powershell
node tools/verify-deploy.js http://127.0.0.1:8787
```

仅做源码静态校验：

```powershell
npm run verify
```

**生产模式必须提供 `PORT`**：`NODE_ENV=production` 且没有 `PORT` 时，服务会报错退出；本地不设置 `NODE_ENV` 时默认端口为 8787。服务监听地址由 `HOST` 控制，默认 `0.0.0.0`。

## 3. 部署到 Render

### 前提

1. 一个 Render 账号。官方 Free 计划本身是 $0，但新账号或部分地区在创建 Web Service 时可能被 Render 要求先添加付款方式（API/Blueprint 会返回 `need_payment_info`）用于验证；遇到这种情况需要先在 Render Billing 中添加付款方式，以控制台实际要求为准；
2. 项目已推送到 Render 支持且你能选择的 Git 仓库（如 GitHub / GitLab / Bitbucket），仓库根目录包含 `render.yaml`。

### 使用 Blueprint 一键创建

1. 把本项目提交并推送到 Git 仓库；
2. 打开 Render Dashboard → **New** → **Blueprint**；
3. 选择仓库，Render 会自动读取根目录的 `render.yaml`；
4. 确认资源预览：一个名为 `laowu-3d` 的 Free Web Service，区域 `singapore`；
5. 点击 **Deploy Blueprint**，等待构建完成；
6. 打开 `https://laowu-3d.onrender.com/health`，应返回 `{"ok":true,"ws":true,...}`。

### 手动创建（与 Blueprint 等价）

如果不想用 Blueprint，也可以在 Render Dashboard → **New** → **Web Service** 中手动填写：

| 配置项 | 值 |
| --- | --- |
| Runtime | Node |
| Plan | Free |
| Region | Singapore |
| Build Command | `npm ci && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/health` |

并设置第 4 节中的环境变量。`PORT` 不需要手动设置，Render 会自动注入。

## 4. 环境变量与前端连接地址

`render.yaml` 已写入以下变量：

| 变量 | 值 | 说明 |
| --- | --- | --- |
| `NODE_ENV` | `production` | 生产模式；缺少 `PORT` 时启动失败，避免误用固定端口 |
| `HOST` | `0.0.0.0` | 监听所有网卡，Render 才能转发公网流量 |
| `PORT` | 不设置 | **由 Render 自动注入**（默认 10000）；代码只读取 `process.env.PORT` |
| `STATIC_DIR` | `dist` | `npm run build` 生成的生产前端目录 |
| `SERVE_STATIC` | `1` | 同一个服务同时托管前端 |
| `PUBLIC_WS_URL` | `wss://laowu-3d.onrender.com/ws` | 构建时注入前端；换域名时同步修改 |
| `ALLOWED_ORIGINS` | `https://laowu-3d.onrender.com` | 允许的页面来源，逗号分隔 |
| `MAX_PLAYERS` | `4` | 单房间人数上限 |
| `MAX_ROOMS` | `100` | 最大房间数 |

前端 WebSocket 地址的解析链：

1. 构建时环境变量 `PUBLIC_WS_URL` 被 `tools/build.js` 写入 `window.__LAOWU_WS_URL`；
2. 如果未设置 `PUBLIC_WS_URL`，`src/js/network/transport.js` 使用当前页面同源的 `wss://<当前域名>/ws`；
3. `mode: 'wss'` 连接失败时回退 PeerJS/WebRTC；联机不可用时仍可进入单机游戏。

因此：

- **同域单服务（默认）**：`PUBLIC_WS_URL` 可留空，也可以明确写成服务域名；
- **前端独立静态托管**：把 `PUBLIC_WS_URL` 改成后端地址，并把 `ALLOWED_ORIGINS` 改成前端站点域名；
- 不要把 `localhost`、`127.0.0.1` 或临时隧道地址写入正式配置。

修改 `PUBLIC_WS_URL` 后需要重新部署（重新执行构建）才会生效。`ALLOWED_ORIGINS` 留空且 Render 注入 `RENDER_EXTERNAL_URL` 时，服务端会自动只接受该服务的公开来源；本地开发才保留 `*` 兜底。

## 5. 验证跨网联机

1. 在电脑连接 WiFi，打开 `https://laowu-3d.onrender.com/`，进入「联机同游」，创建一个房间码；
2. 在手机**关闭 WiFi、使用 4G/5G**，打开同一地址，输入同一个房间码加入；
3. 确认两台设备上能互相看到玩家、移动、状态变化；让房主离开确认房主迁移；
4. 服务器端自动检查：

```powershell
npm run verify:deploy -- https://laowu-3d.onrender.com
```

该脚本会检查 `/health`、首页、老吴音频资源和 WSS 创建/加入房间。

### 单机回退与音频缺失

- 打开页面后阻断 `/ws` 或让它连接失败（也可用 `?ws=wss://invalid.invalid/ws` 或 `?net=peer` 调试），点击「开始游戏」仍可单机游玩；
- 将 `assets/laowu.mp3` 临时改名或让请求返回 404，游戏不会崩溃，只会降级/跳过老吴音效（`src/js/core/audio.js` 已有错误捕获，部署不改变玩法逻辑）。

## 6. 保活：避免 Render Free 休眠

Render 的 Free Web Service 在 **连续 15 分钟没有任何入站流量**（HTTP 请求或 WebSocket 消息）后会休眠；下一次请求需要约 1 分钟冷启动。因此，仅访问一次链接并不等于 24 小时在线。

推荐用一个**不依赖本机的外部免费监控**定时访问 `/health`：

### 方案 A：UptimeRobot（推荐）

1. 注册 <https://uptimerobot.com/>（免费计划即可，不需要绑卡）；
2. **Add New Monitor** → Monitor Type 选 **HTTP(S)**；
3. Friendly Name 填 `laowu-3d`；
4. URL 填 `https://laowu-3d.onrender.com/health`；
5. Monitoring Interval 选 **5 minutes**；
6. 保存并绑定告警邮箱。

每 5 分钟一次请求小于 15 分钟休眠阈值，Free 实例就能保持唤醒。Render 每工作区每月有 **750 实例小时**，一个服务全天运行约 744 小时/月，足够保持一个实例。

### 方案 B：cron-job.org

1. 注册 <https://cron-job.org/>；
2. 新建 Cronjob，URL 为 `https://laowu-3d.onrender.com/health`；
3. 执行间隔设为每 5 分钟，请求方法 GET，开启执行结果通知并保存。

### 注意事项

- **不要用本机的计划任务/脚本保活**：电脑关机或休眠时保活也会停止，失去云端部署的意义；
- 频率不需要高于 5 分钟；超过 15 分钟一次就可能在两次检查之间休眠；
- 保活只能防止“空闲休眠”，不能避免 Render 的部署、维护、重启或平台故障；Free 实例不提供可用性 SLA；
- 如果某次监控请求失败导致休眠，下次请求会先冷启动约 1 分钟（Render 可能显示加载页）；
- 如果将来要求严格不休眠，可把实例升级到付费计划（本项目按免费、无需绑卡方案部署）；免费额度用尽时 Render 也会暂停 Free 服务。

## 7. 可选：前后端拆开部署

如果希望 Node 服务整体不可用时，静态页面仍能打开并单机游玩，可以额外建立一个 Render Static Site：

- Static Site 的构建命令仍为 `npm ci && npm run build`，Publish Directory 为 `dist`；
- 后端 Web Service 设置 `SERVE_STATIC=0`；
- 前端构建时设置 `PUBLIC_WS_URL=wss://<后端服务>.onrender.com/ws`；
- 后端设置 `ALLOWED_ORIGINS=https://<静态站点>.onrender.com`。

当前方案默认采用更简单的同域单服务；如果后续需要这个可用性级别，可以再拆分。

## 8. 平台参考

- Render Free 限制、休眠与 750 小时额度：<https://render.com/docs/free>
- Render Node.js 版本：<https://render.com/docs/node-version>
- Render WebSocket：<https://render.com/docs/websocket>
- Render 默认环境变量：<https://render.com/docs/environment-variables>
