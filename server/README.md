# 橘猫老吴 3D 联机服务器

基于 **Node.js (>=20) + `ws`** 的轻量级 WebSocket 房间与消息中继服务，不进行服务端物理模拟。依赖与启动脚本统一放在项目根目录的 `package.json`，服务可同时托管前端静态文件。

> 这是**可选的局域网/自托管路径**。当前公网入口 <https://csy1029.github.io/catwu-3d/> 由 GitHub Pages 托管，联机走公共 MQTT / PeerJS，不经过本 Node 服务。

## 目录结构

```text
server/
├── server.js            # 服务入口：HTTP/WS 挂载、心跳、房间清理与优雅退出
├── lib/
│   ├── config.js        # 环境变量解析、MIME 与动作白名单
│   ├── http.js          # /health、CORS、ETag/304 缓存策略与静态托管（含路径防穿越校验）
│   ├── rooms.js         # 房间管理、重连令牌、频次限流与状态清洗
│   └── ws-handlers.js   # WebSocket 消息路由（hb/resume/create/join/state/world/pvp/leave）
└── README.md
```

## 本地启动

```powershell
# 在项目根目录安装依赖（ws）并启动
npm install
npm start

# 等价于
node server/server.js
```

默认监听：`http://0.0.0.0:8787/`（生产模式必须由平台注入 `PORT`）；`HOST` 默认 `0.0.0.0`。
- 健康检查：`GET /health`
- WebSocket 端点：`/ws`（自托管生产环境通过 HTTPS/WSS 入口访问）

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---:|---|
| `PORT` | `8787`（仅本地兜底） | 监听端口；`NODE_ENV=production` 时必须显式提供，托管平台通常会自动注入 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `MAX_PLAYERS` | `4` | 单房间人数上限（1–16） |
| `MAX_ROOMS` | `100` | 服务器最大房间数上限（1–1000） |
| `ROOM_TTL_MS` | `7200000` | 房间无活动过期清理时间（ms） |
| `ROOM_SWEEP_MS` | `30000` | 过期扫描周期（ms） |
| `RECONNECT_GRACE_MS` | `60000` | 断线重连令牌有效时长（ms） |
| `HEARTBEAT_INTERVAL_MS` | `15000` | 服务端 Ping 心跳周期（ms） |
| `HEARTBEAT_TIMEOUT_MS` | `45000` | 心跳超时断开时间（ms） |
| `MAX_MESSAGE_BYTES` | `16384` | 单条 WS 消息最大字节数 |
| `STATE_RATE_LIMIT` | `25` | 玩家状态每秒上限 |
| `PVP_RATE_LIMIT` | `40` | PvP 消息每秒上限 |
| `WORLD_RATE_LIMIT` | `120` | 世界同步消息每秒上限 |
| `CONTROL_RATE_LIMIT` | `12` | 建房/加入/重连控制消息每秒上限 |
| `ALLOWED_ORIGINS` | 平台公开来源或 `*` | 允许的页面来源（逗号分隔）；存在 `RENDER_EXTERNAL_URL` 且未显式设置时自动使用该来源 |
| `SERVE_STATIC` | `1`（若存在 `index.html`） | 是否托管静态文件（纯 WS 部署建议设为 `0`） |
| `STATIC_DIR` | 项目根目录 | 静态文件根目录；自托管可使用 `dist` |

## 消息协议

WebSocket 与 PeerJS 适配器共享同一应用层 JSON 协议：

| 类型 `t` | 方向 | 说明 |
|---|---|---|
| `create` / `join` | C → S | 创建或加入房间（房间码、玩家 ID、昵称） |
| `resume` | C → S | 断线重连（携带 `resumeToken`） |
| `welcome` | S → C | 房间码、自身 ID、房主 ID、在线玩家列表、新重连令牌 |
| `peer-join` / `peer-leave` | S → C | 玩家进出广播 |
| `host` | S → C | 房主迁移通知 |
| `state` | 双向 | 玩家位置、朝向、区域、屋顶高度、模式、动作、等级、生命/体力、分数 |
| `world` | 双向 | 房主权威世界同步（房主：`snapshot/spawn/delta/despawn/batch/env`；客户端：`hello/consume/spawn-food/spawn-chocolate`） |
| `pvp` | 双向 | 「吴一把」对决（`invite/accept/decline/reject/start/tap/result/cancel`） |
| `hb` | 双向 | 应用层心跳 |
| `leave` | C → S | 主动离开房间（不保留重连令牌） |

常见错误码：`origin-not-allowed`、`bad-json`、`rate-limited`、`already-in-room`、`bad-room`、`server-full`、`room-exists`、`room-not-found`、`room-full`、`duplicate-id`、`resume-failed`、`bad-pvp-action`、`host-left`。

## 健康检查与日志

- `GET /health` 返回 `ok`、`status`、`ws`、`rooms`、`maxRooms`、`players`、`maxPlayers`、`wsClients`、`uptimeSec`、`memoryMb`、`port`、`serverTime`。
- 静态资源缓存：`vendor/` 与 `assets/` 返回 `public, max-age=86400`，其余业务文件返回 `no-cache` 并附带 `ETag`（支持 `304` 协商缓存）。
- 服务端已记录房间创建/满员拒绝、`ws.on('error')`、`uncaughtException` 与 `unhandledRejection` 日志。

当前公网 GitHub Pages + MQTT/PeerJS 架构、可选 Node 自托管部署与验证步骤见 [docs/NETWORK-DEPLOY.md](../docs/NETWORK-DEPLOY.md)。
