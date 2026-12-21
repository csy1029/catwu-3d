# AI 接手指南（AI-HANDOFF）

本文件用于帮助任意 AI 助手在 **30 秒内**理解《橘猫老吴》3D 项目结构、运行约束与安全修改流程。

## 1. 一句话定位

纯前端（**Three.js + PeerJS / WebSocket**）的浏览器 3D 动作休闲游戏，附带轻量级 **Node.js `ws`** 房间中继服务端。前端源码不需要构建即可运行，生产部署时再由根目录 `npm run build` 合成低请求版本。

## 2. 目录速览

- `index.html` — 游戏唯一主入口，按依赖顺序加载 `src/css/*`、`vendor/*`、`config/network-config.js`、`src/js/*`。
- `config/network-config.js` — 联机传输模式与 WSS/WebRTC 地址配置（`mode: 'wss' | 'webrtc' | 'offline'`）。
- `assets/` — 静态资源（`laowu.mp3` 老吴猫叫、`hiss.mp3` 哈气纯享、`eat.mp3` 嚼嚼嚼、`qrcode.js` 二维码库）。
- `vendor/` — 第三方库（`three.min.js`、`peerjs.min.js`），**勿手动修改**。
- `src/css/` — 6 个模块化样式表：`base`、`hud`、`controls`、`encounter`、`overlays`、`responsive`。
- `src/js/` — 按领域分为 9 个子目录 + 入口 `main.js`（共 49 个模块）：
  - `config/` — `constants.js`（全局数值 `CONFIG` 与固定音频路径）、`regions.js`（区域/地形/房屋/季节/猫性格）、`skills.js`（技能与克制）。
  - `core/` — `dom.js`（DOM 缓存 `els`）、`state.js`（全局状态 `game`/`network`/`world`）、`audio.js`（固定音频槽位、老吴叠加播放与 Web Audio 回退音效）、`engine.js`（Three.js 场景与几何/材质缓存）。
  - `entities/` — `models.js`（3D 模型工厂与玩家记录）、`spawners-cats.js`、`spawners-npcs.js`、`spawners-trucks-fx.js`。
  - `world/` — `street.js`、`areas.js`、`terrain-build.js`、`houses.js`、`interactions.js`、`environment.js`（含 ACES 色调映射与昼夜四季）、`records.js`。
  - `gameplay/` — `session.js`、`progression.js`、`progression-skills.js`、`encounter.js`、`duel.js`、`items.js`、`trucks.js`、`ai-cats.js`、`ai-update.js`、`dog-swallow.js`、`fx-combat.js`、`fx-playing.js`。
  - `network/` — `transport.js`、`transport-remotes.js`、`transport-messages.js`、`connection.js`、`world-session.js`、`world-snapshot.js`、`world-apply.js`、`world-authority-ai.js`、`world-sync.js`、`pvp.js`、`pvp-result.js`。
  - `ui/` — `toast.js`、`hud.js`、`hints.js`。
  - `runtime/` — `loop.js`（镜头插值、视觉更新、自适应降 DPR、主循环与 `onResize`）、`controls.js`（键鼠/摇杆/视角）。
  - `debug/` — `state.js`（`getDebugState`）、`api.js`（`window.__laowu` 调试接口）。
  - `main.js` — `init()` 启动入口（驱动 `#boot-loader` 分阶段进度条，先 `records = loadRecords()`，再初始化音频/场景/UI 并启动 `requestAnimationFrame(frame)`）。
- `server/` — Node.js 房间服务：`server.js` 入口 + `lib/{config,http,rooms,ws-handlers}.js`。
- `tools/` — `build.js`（生产构建）、`verify.js`（静态回归校验）、`verify-deploy.js`（公网 HTTP/WSS 验证）+ Windows 本地静态启动器（`play-server.ps1` + `play.html`）。
- 根目录 `package.json` 管理 `ws` 依赖与 `start` / `build` / `verify` / `verify:deploy` 脚本；`render.yaml` 是 Render Blueprint，`.node-version` 固定 Node.js 版本。
- `docs/` — 全部项目文档（设计文档 `DESIGN.md`、文件树 `FILE-TREE.md`、联机部署 `NETWORK-DEPLOY.md`、打包说明 `PACKAGE-NOTES.txt`）。

完整文件树见 [FILE-TREE.md](FILE-TREE.md)。

## 3. 关键约束（修改前必读）

1. **禁止引入 ES Modules**：必须保持 classic `<script src="...">` 写法，以确保 `index.html` 在 `file://` 与 HTTP(S) 下均能直接运行。生产构建只把现有脚本和样式合并到 `dist/`，不改变模块语法和加载顺序。
2. **注意跨文件函数提升顺序**：所有脚本共享全局作用域，但按 `<script>` 标签顺序逐个执行。**不要**在模块顶层直接调用定义在后续文件中的函数；应在 `init()` 或运行时函数中调用（如 `records = loadRecords()` 放在 `src/js/main.js`）。
3. **禁止重复声明顶层标识符**：不要在不同 `src/js/*.js` 文件中定义同名顶层 `const` / `let` / `function`。
4. **复用 Three.js 缓存**：创建几何体与材质优先使用 `src/js/core/engine.js` 的 `getBoxGeometry` / `getCylinderGeometry` / `getConeGeometry` / `getIcosahedronGeometry` / `getMaterial` / `getBasicMaterial`，避免在生成循环中直接 `new THREE.*`。
5. **保持服务端依赖与启动命令同步**：若在 `server/lib/` 新增模块，确认它在仓库内、`npm start` 可加载，并运行 `node tools/verify.js`；Render 构建命令仍为 `npm ci && npm run build`，启动命令为 `npm start`。
6. **不要把 `localhost`、临时隧道地址或长期 TURN 凭据写死进 `config/network-config.js`**。前端 WSS 地址由 `PUBLIC_WS_URL`（构建时）或当前页面同源推导，部署在 `render.yaml` 中配置。
7. **Render 单实例约束**：房间状态在 Node 进程内存，不能横向扩容；生产环境必须由平台注入 `PORT`，服务绑定 `0.0.0.0`。

## 4. 常见任务修改定位表

| 需求 | 直接修改的文件 |
|---|---|
| 调整移速、体力、刷怪、冷却、难度 | `src/js/config/constants.js` |
| 调整/新增技能或克制属性 | `src/js/config/skills.js` |
| 调整区域、房屋、季节、猫阵容 | `src/js/config/regions.js` |
| 修改 3D 模型或玩家外观 | `src/js/entities/models.js` |
| 修改遭遇博弈 / 狂点对决 | `src/js/gameplay/encounter.js`、`src/js/gameplay/duel.js` |
| 修改音频槽位或音效叠加 | `src/js/config/constants.js`、`src/js/core/audio.js`、`assets/{laowu,hiss,eat}.mp3` |
| 修改猫性格游荡/追击/护食 | `src/js/gameplay/ai-cats.js`、`src/js/config/regions.js` |
| 修改升级与选技逻辑 | `src/js/gameplay/progression.js`、`src/js/gameplay/progression-skills.js` |
| 修改昼夜/四季/寒冷暴露 | `src/js/world/environment.js` |
| 修改联机同步或 PvP | `src/js/network/*` + `server/lib/ws-handlers.js` |
| 修改 HUD、提示或响应式样式 | `src/js/ui/*` + `src/css/*.css` |
| 新增 JS 文件 | 放入对应 `src/js/<domain>/` 后，在 `index.html` 按依赖顺序添加 `<script src="...">`，并同步更新 `docs/FILE-TREE.md` |

## 5. 启动与验证标准流程

### 启动本地完整服务（游戏 + WebSocket）

```powershell
npm install
npm start
```

访问 <http://localhost:8787/>，健康检查 <http://localhost:8787/health>。

### 每次修改后的最小验证清单

```powershell
node tools/verify.js
```

1. **自动化脚本校验**：`tools/verify.js` 自动覆盖资源引用与重复检查、孤立模块检查、逐文件及合并后 JS 语法检查、跨文件 hoisting 扫描、服务端语法检查及超 450 行文件提示。
2. **运行态检查**：启动 `node server/server.js`，验证 `/`、`/health` 及修改过的静态资源返回 `200`，浏览器控制台 **0 报错**、游戏可从菜单正常点击「开始游戏」进入 3D 场景。
3. **生产构建检查**：`npm run build` 生成 `dist/`；需要验证云端地址时执行 `npm run verify:deploy -- <URL>`（Render 部署步骤与保活见 `docs/NETWORK-DEPLOY.md`）。
