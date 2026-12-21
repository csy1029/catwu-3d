# 《橘猫老吴》3D

一款基于 **Three.js + WebSocket / PeerJS** 的浏览器 3D 动作休闲游戏。控制橘猫老吴在多地形街区游走、进食、探索房屋与屋顶、躲避卡车与大狗、与 NPC 猫博弈对决，并支持本地成就存档与多人联机同游。

> **AI 助手接手本项目请先阅读：[docs/AI-HANDOFF.md](docs/AI-HANDOFF.md)**

## 快速开始

### 方式一：Node.js 本地部署（含 WebSocket 联机，推荐）

```powershell
npm install
npm start
```

启动后访问：
- 本机游玩：<http://localhost:8787/>
- 启动说明 / 手机扫码页：<http://localhost:8787/tools/play.html>
- 健康检查：<http://localhost:8787/health>
- WebSocket 端点：`ws://localhost:8787/ws`

### 方式二：Windows 一键启动（免装 Node，仅静态与扫码页）

双击根目录的 `start-game.cmd`，会自动启动 PowerShell 静态服务并在浏览器打开扫码启动页。

### 方式三：Render 免费云部署（24 小时公网访问）

把仓库连接到 Render，Render 会读取根目录的 `render.yaml` 创建一个 Free Web Service，同一服务同时托管前端页面和 `/ws` WebSocket。

```powershell
npm ci
npm run build
npm start
```

云端构建/启动命令分别为 `npm ci && npm run build` 与 `npm start`，Node 版本由 `.node-version` 固定。Render 免费实例会在空闲 15 分钟后休眠，需要按 [联机部署说明](docs/NETWORK-DEPLOY.md) 使用外部监控每 5 分钟访问 `/health` 保活。部署后的检查命令：

```powershell
npm run verify:deploy -- https://laowu-3d.onrender.com
```

### 方式四：直接打开

直接用现代浏览器打开 [index.html](index.html)（无需构建工具）。

## 目录总览

```text
CatWu/
├── assets/          # 静态资源（laowu.mp3、hiss.mp3、eat.mp3、qrcode.js）
├── config/          # 运行时配置（network-config.js）
├── docs/            # 全部项目文档（含 AI-HANDOFF.md）
├── server/          # Node.js WebSocket 房间服务（server.js + lib/）
├── src/             # 前端源码（css/ + js/ 8 大领域目录 + main.js，共 49 模块）
├── tools/           # 构建（build.js）、自动化校验（verify.js / verify-deploy.js）与本地启动工具
├── vendor/          # 第三方依赖（three.min.js、peerjs.min.js）
├── package.json     # 根启动/构建脚本与 ws 依赖
├── render.yaml      # Render Blueprint 部署配置
├── .node-version    # Render 使用的 Node.js 版本
├── index.html       # 3D 游戏主入口
├── README.md        # 项目总览（根目录唯一文档）
└── start-game.cmd  # Windows 一键启动脚本
```

## 自动化校验

```powershell
node tools/verify.js
```

检查 `index.html` 资源引用、JS 逐文件与合并语法、跨文件 hoisting、服务端语法及超 450 行文件提示。

部署到云端后可执行 `npm run verify:deploy -- <站点地址>`，检查 `/health`、页面、音频与 WSS 建房/加入。

## 文档导航

- [AI 接手指南](docs/AI-HANDOFF.md)（架构约束、任务定位表、验证流程）
- [完整文件树](docs/FILE-TREE.md)
- [3D 版设计文档](docs/DESIGN.md)
- [联机部署说明](docs/NETWORK-DEPLOY.md)
- [WebSocket 服务端说明](server/README.md)
- [项目打包说明](docs/PACKAGE-NOTES.txt)
