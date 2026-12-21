# 《橘猫老吴》3D

一款基于 **Three.js + 公共 MQTT over WebSocket / PeerJS / 可选 Node.js WebSocket** 的浏览器 3D 动作休闲游戏。控制橘猫老吴在多地形街区游走、进食、探索房屋与屋顶、躲避卡车与大狗、与 NPC 猫博弈对决，并支持本地成就存档与多人联机同游。

**公网入口（不需要本机开机或运行服务）：<https://csy1029.github.io/catwu-3d/>**

> **AI 助手接手本项目请先阅读：[docs/AI-HANDOFF.md](docs/AI-HANDOFF.md)**

## 快速开始

### 方式一：直接访问 GitHub Pages 公网站（当前部署方式）

<https://csy1029.github.io/catwu-3d/>

- 前端由 GitHub Pages 静态托管，页面和联机中继都不依赖项目作者/玩家的电脑；
- GitHub Pages 上自动使用 `mode: 'mqtt'`：**公共 MQTT over WSS 中继 → PeerJS 公共云 → 单机**；
- 房主浏览器是房间权威：NPC 猫、卡车、大狗、路人、食物、巧克力由房主生成/模拟并广播，访客应用房主状态；
- 房主主动离开或连接断开时房间结束，其他玩家收到提示后继续单机，可重新开房；
- 游戏内仍支持“吴一把”邀请/应战、玩家同步和 PvP 结算；
- 初始单机页面只直接加载 Three.js；MQTT.js、pako 与 PeerJS 在进入联机时按需加载，减少首屏请求；
- 加 `?net=peer` 可强制走 PeerJS；加 `?net=mqtt` 可强制尝试公共 MQTT 中继。

详细传输顺序、公共 broker 参数、发布步骤与验证流程见 [联机部署说明](docs/NETWORK-DEPLOY.md)。

### 方式二：Node.js 本地 / 自托管（含 WebSocket 联机）

```powershell
npm install
npm start
```

启动后访问：
- 本机游玩：<http://localhost:8787/>
- 启动说明 / 手机扫码页：<http://localhost:8787/tools/play.html>
- 健康检查：<http://localhost:8787/health>
- WebSocket 端点：`ws://localhost:8787/ws`

Node 服务同时托管前端静态文件与 `/ws`。它现在是可选的局域网/自托管方案，不是当前公网入口。

### 方式三：Windows 一键启动（免装 Node，仅静态与扫码页）

双击根目录的 `start-game.cmd`，会自动启动 PowerShell 静态服务并在浏览器打开扫码启动页。

### 方式四：直接打开

直接用现代浏览器打开 [index.html](index.html)（无需构建工具）。

### 可选：Render 自托管

仓库仍保留 `render.yaml` 供将来选择自托管 Node 服务时使用，但它不是当前部署方案。Render 的 Free Web Service 在新账号上可能要求先添加付款方式做验证；本项目当前采用的免绑卡方案是 GitHub Pages + 公共 MQTT/PeerJS。若确实要部署 Node 单服务，再参考 [联机部署说明](docs/NETWORK-DEPLOY.md) 的可选自托管章节。

## 联机传输顺序

`config/network-config.js` 是唯一联机入口配置：

- `mode: 'wss'`：配置了 WebSocket 服务时优先 WSS，失败后回退 PeerJS；
- `mode: 'mqtt'`：优先公共 MQTT over WSS 中继，失败后回退 PeerJS；
- `mode: 'webrtc'`：直接使用 PeerJS / WebRTC；
- `mode: 'offline'`：关闭联机，仅单机。

任一联机方式失败且无法建立连接时，当前游戏仍可继续单机游玩。GitHub Pages 页面会自动选用 `mqtt` 模式。

## 目录总览

```text
CatWu/
├── assets/          # 静态资源（laowu.mp3、hiss.mp3、eat.mp3、qrcode.js）
├── config/          # 运行时配置（network-config.js）
├── docs/            # 全部项目文档（含 AI-HANDOFF.md）
├── server/          # 可选的 Node.js WebSocket 房间服务（server.js + lib/）
├── src/             # 前端源码（css/ + js/ 9 大领域目录 + main.js，共 50 模块）
├── tools/           # 构建（build.js）、自动化校验（verify.js / verify-deploy.js）与本地启动工具
├── vendor/          # 第三方依赖（three.min.js、peerjs.min.js、mqtt.min.js、pako.min.js）
├── package.json     # 根启动/构建脚本与 ws 依赖
├── render.yaml      # 可选：Render Blueprint 自托管配置
├── .node-version    # 可选 Node 自托管使用的 Node.js 版本
├── .nojekyll        # GitHub Pages 静态发布标记（gh-pages 分支同样包含）
├── index.html       # 3D 游戏主入口
├── README.md        # 项目总览（根目录唯一文档）
└── start-game.cmd   # Windows 一键启动脚本
```

GitHub Pages 由 `gh-pages` 分支根目录的构建产物提供；源码在 `main` 分支维护。

## 自动化校验

```powershell
npm run verify
```

检查 `index.html` 资源引用、JS 逐文件与合并语法、跨文件 hoisting、服务端语法及超 450 行文件提示。

```powershell
npm run build
```

生成 `dist/` 生产前端（内联 CSS/业务 JS，保留 vendor 文件），用于 GitHub Pages 或 Node 静态托管。

可选 Node 服务部署后执行 `npm run verify:deploy -- <站点地址>`，检查 `/health`、页面、音频与 WSS 建房/加入（仅适用于 Node WebSocket 服务，不适用于纯 GitHub Pages 站点）。

## 文档导航

- [AI 接手指南](docs/AI-HANDOFF.md)（架构约束、任务定位表、验证流程）
- [完整文件树](docs/FILE-TREE.md)
- [3D 版设计文档](docs/DESIGN.md)
- [联机部署说明](docs/NETWORK-DEPLOY.md)
- [WebSocket 服务端说明](server/README.md)
- [项目打包说明](docs/PACKAGE-NOTES.txt)
