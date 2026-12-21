# 公网部署与联机说明（GitHub Pages + 公共 MQTT / PeerJS）

## 1. 当前公网部署

当前公网入口：**<https://csy1029.github.io/catwu-3d/>**

- 前端由 **GitHub Pages** 托管，构建产物位于仓库的 `gh-pages` 分支根目录；源码在 `main` 分支；
- 不需要项目作者/玩家的电脑开机，也不需要自己的服务器、Node 进程或隧道；
- GitHub Pages 页面会自动切换到 `mode: 'mqtt'`，联机传输顺序为：

```text
公共 MQTT over WSS 中继 → PeerJS 公共云 → 单机
```

- 如果 MQTT 与 PeerJS 均不可用，房间界面会提示失败，但「开始游戏」仍可进入单机模式；游戏进行中联机断开也会自动回到单机继续玩；
- 不需要绑定信用卡。公共 MQTT broker 与 PeerJS 公共云都是免费公共基础设施，但没有可用性 SLA，属于尽力而为方案。

## 2. 模式与回退顺序

`config/network-config.js` 是唯一联机入口配置：

| `mode` | 行为 |
|---|---|
| `wss` | 配置了 Node WebSocket 服务时优先 WSS，WSS 不可用则回退 PeerJS |
| `mqtt` | 优先公共 MQTT over WSS 中继，MQTT 不可用则回退 PeerJS |
| `webrtc` | 直接使用 PeerJS / 公共 WebRTC |
| `offline` | 关闭联机，只玩单机 |

GitHub Pages 域名（`*.github.io`）在未显式指定 `mode` 时自动设为 `mqtt`。

本地或调试时可以强制切换传输：

- `?net=peer`：跳过 MQTT/WSS，直接使用 PeerJS；
- `?net=mqtt`：在任意页面强制尝试公共 MQTT 中继；
- 联机界面会显示当前传输类型：`MQTT` / `MQTT·房主` / `PeerJS·主机` / `WSS` 等。

## 3. 公共 MQTT 中继

### 3.1 默认配置

默认使用无需账号的公共 EMQX broker：

```js
mqtt: {
  brokerUrl: 'wss://broker.emqx.io:8084/mqtt',
  topicPrefix: 'catwu3d/v1',
  keepalive: 30,
  connectTimeoutMs: 8000,
  connectAttempts: 2,
  claimWaitMs: 900,
  joinTimeoutMs: 5000,
  batchMs: 200,
  batchMaxBytes: 20000,
  broadcastHz: 4
}
```

所有参数都可以在 `config/network-config.js` 中修改；修改后需要重新构建并发布。房主与访客必须使用同一个 `brokerUrl` 和 `topicPrefix` 才能见面。

### 3.2 房主权威与消息路由

房间采用“房主浏览器即服务端”的星型结构：

1. 房主创建一个随机通道并订阅房间的 `up` 主题；访客订阅自己的 `c/<channel>` 主题、房主控制主题和 `down` 主题；
2. 访客先向 `up` 发布 `join`，房主校验房间容量和玩家 ID 后，直接向该访客发送 `welcome`；
3. 房主把玩家状态、PvP、世界状态和玩家进出消息统一发到 `down` 主题；消息可带排除通道，避免把某个访客自己的消息回传给他；
4. 访客无法直接互连，所有访客消息都经房主校验、处理后再广播；
5. 房主浏览器负责共享世界：NPC 猫、卡车、大狗、路人、食物、巧克力都由房主生成、模拟并广播；访客只应用房主快照/增量，不自行确定世界；
6. 房主收到访客的 `hello` 时会重新发送完整世界快照；访客应用快照后再跟随增量更新。

房主游戏模拟仍以 10 Hz 运行；MQTT 模式下世界广播降到 4 Hz（`broadcastHz`），位置由客户端插值。访客状态、房主状态、PvP 与世界更新都在内存中按 `batchMs` 合并后发布；较大的批次会用 `pako` gzip 压缩并通过 QoS 1 发送。这样可以在公共 broker 的单条消息大小和发送速率限制内保持同步。

### 3.3 退出与容错

- 房主正常离开（返回菜单/点击离开房间）时会发布 `host-left`；其他访客收到后结束房间并继续单机；
- 房主直接关闭页面或网络异常断开时，MQTT broker 通过 Last Will 发布 `host-left`；访客校验房主 ID 后结束房间；
- 访客断开由访客的 Last Will 或在离开时发布的 `leave` 通知房主，房主清理其远端玩家模型；
- 房主退出后其他玩家可回到菜单重新创建/加入房间；
- 访客连接到 broker 失败或握手超时会自动回退 PeerJS；PeerJS 也不可用时保持单机可用；
- MQTT 连接断开不会自动重连房间，而是直接回到单机，避免在公共中继上产生“半掉线”的共享世界。

### 3.4 公共 broker 注意事项

- 公共 broker 是共享测试基础设施，可能限速、丢包、短暂不可用或调整策略；本项目已通过批量发送、压缩和降低世界广播频率来适配，但不能承诺 24 小时无故障；
- 房间码不是身份认证，消息会经过公共 broker。请只用于无敏感信息的游戏房间；
- 如果 EMQX 公共 broker 当前网络不可达，可尝试 PeerJS（`?net=peer`），或把 `brokerUrl` 换成其他公共/自有 MQTT over WSS broker；更换 broker 后两端必须一致；
- 如果将来要严格保证可用性与固定入口，应改为自有后端（Node WSS 或支持 WebSocket 的云函数/边缘运行时），而不是依赖公共测试 broker。

## 4. 构建与发布 GitHub Pages

源码修改后：

```powershell
npm ci
npm run verify
npm run build
```

`npm run build` 会生成 `dist/`：

- 内联 6 个 CSS 和全部业务 JS；
- 保留 `vendor/three.min.js`、`vendor/peerjs.min.js`、`vendor/mqtt.min.js`、`vendor/pako.min.js`；
- 复制 `assets/`；
- `index.html` 只直接加载 Three.js；PeerJS、MQTT.js 与 pako 由 `src/js/network/transport.js` 在进入联机时按需加载，因此单机首屏不下载联机库。

把 `dist/` 的内容发布到 `gh-pages` 分支根目录，并确保其中包含 `.nojekyll`；GitHub Pages 设置为 **Deploy from a branch → gh-pages → / (root)**。推送后等待 GitHub Pages 构建完成，再刷新页面。

> 当前部署由代理通过 GitHub API 更新 `gh-pages` 分支；`main` 分支只保存源码。不要往 `gh-pages` 分支提交源码文件，也不要手动覆盖其中的构建产物而不同步源码。

## 5. 验证

1. 静态校验与构建：

```powershell
npm run verify
npm run build
```

2. 浏览器运行态：
   - 用桌面浏览器打开 <https://csy1029.github.io/catwu-3d/>；
   - 进入「联机同游」，创建一个房间码；
   - 用另一个浏览器窗口或手机打开同一地址，输入相同房间码加入；
   - 确认双方 HUD 人数、玩家移动、共享世界（猫/卡车/路人/食物/巧克力）一致；
   - 触发一次“吴一把”邀请→应战→结算；
   - 让房主退出，确认访客收到“房主已离开”提示并回到单机；访客应能继续游玩并回到菜单重新开房；
   - 打开 DevTools Console 应无未预期错误（调试强制断网时，浏览器打印 broker 连接失败属于预期）。

3. 回退验证：
   - `?net=peer` 强制 PeerJS；
   - 将 `mqtt.brokerUrl` 临时改为不可达地址并构建，确认自动回退 PeerJS；再阻断 PeerJS，确认仍可单机。

4. 跨网验收：
   - 电脑连 WiFi 创建房间，手机关闭 WiFi 使用 4G/5G 打开同一 GitHub Pages 地址并加入同一房间码；
   - 电脑关机/关闭浏览器后，手机重新打开页面仍应能打开静态游戏页面；房主退出后房间结束；
   - 公共 broker 的可用性以实际网络为准；如手机端不能连接某公共 broker，请改用可访问的 WSS broker 或 PeerJS。

5. 仅当使用可选的 Node WebSocket 服务时，才执行：

```powershell
npm run verify:deploy -- http://127.0.0.1:8787
```

它检查 `/health`、首页、音频和 WSS 建房/加入；GitHub Pages 静态站没有这些服务端端点，不适用该命令。

## 6. 可选：Node.js WebSocket 自托管

本地完整服务（前端 + `/ws`）：

```powershell
npm install
npm start
```

默认地址为 <http://localhost:8787/>，健康检查 `/health`，WebSocket 端点 `/ws`。Node 服务使用进程内存保存房间，只应运行单实例；生产环境需由平台注入 `PORT`，`HOST` 默认 `0.0.0.0`。前端使用 Node 服务时设置 `mode: 'wss'`，构建时可通过 `PUBLIC_WS_URL` 指定 WSS 地址，并通过 `ALLOWED_ORIGINS` 限制来源。

仓库保留了 `render.yaml` 作为 Render 自托管示例，但 Render 目前不是本项目采用的公网方案；Render 的新账号/部分地区可能在创建服务时要求先添加付款方式并返回 `need_payment_info`。如果决定使用 Render，请按 Render 控制台实际要求处理，并参考仓库内 `.env.example`。

## 7. 故障排查

| 现象 | 处理 |
|---|---|
| 一直显示“正在连接公共 MQTT 中继…” | 公共 broker 连接慢或被限流。稍后重试、刷新页面，或使用 `?net=peer` |
| 加入失败：房主未响应 | 确认房间码、房主页面仍然打开，且双方使用同一站点和相同 `brokerUrl` |
| 加入失败：房间已满/玩家 ID 重复 | 换房间码或刷新后重试 |
| 进入游戏后世界不同步 | 房主浏览器是唯一权威；检查房主页面是否被关闭/休眠、是否仍在房间内；刷新访客重新加入 |
| 房主退出后提示房间结束 | 预期行为；访客继续单机，可回菜单重新开房 |
| GitHub Pages 还是旧版本 | 等待 Pages 部署完成（通常几十秒到几分钟），并用硬刷新/无痕窗口检查缓存 |
| vendor 文件 404 | 重新构建并确保 `vendor/mqtt.min.js`、`vendor/pako.min.js`、`vendor/peerjs.min.js` 都在发布分支 |
