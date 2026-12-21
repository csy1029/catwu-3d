# 项目文件树（《橘猫老吴》3D）

> 注：未列出生成的 `dist/`、根目录 `node_modules/` 和本地日志。

```text
CatWu/
├── assets/
│   ├── eat.mp3                       # 吃东西 / 被大狗嚼嚼嚼音效（BV1WVLxzeEzQ）
│   ├── hiss.mp3                      # 哈气音效（BV1xXMc6NEPX 纯享版）
│   ├── laowu.mp3                     # 老吴猫叫音效（BV1iXN8emEMr，可多路叠加）
│   ├── qrcode-generator-LICENSE.txt
│   └── qrcode.js                     # 启动页二维码生成库
├── config/
│   └── network-config.js             # 联机地址与模式配置
├── docs/
│   ├── AI-HANDOFF.md                 # AI 接手指南（架构约束与操作说明）
│   ├── DESIGN.md                     # 3D 版设计文档
│   ├── FILE-TREE.md                  # 本文档（项目文件树）
│   ├── NETWORK-DEPLOY.md             # 联机部署说明
│   └── PACKAGE-NOTES.txt             # 项目打包说明
├── server/
│   ├── lib/
│   │   ├── config.js                 # 环境变量与 MIME 配置
│   │   ├── http.js                   # HTTP 健康检查、CORS 与静态托管
│   │   ├── rooms.js                  # 房间生命周期、限流与状态清洗
│   │   └── ws-handlers.js            # WebSocket 消息路由
│   ├── README.md                     # 服务端说明
│   └── server.js                     # 服务端入口
├── src/
│   ├── css/
│   │   ├── base.css                  # 基础重置与画布
│   │   ├── controls.css              # 摇杆、动作按钮、紧凑狂点 HUD
│   │   ├── encounter.css             # 遭遇与对决面板
│   │   ├── hud.css                   # 状态栏与提示气泡
│   │   ├── overlays.css              # 开始/结束遮罩、升级暂停页
│   │   └── responsive.css            # 响应式布局
│   └── js/
│       ├── config/
│       │   ├── constants.js          # 可调参数 CONFIG
│       │   ├── regions.js            # 区域、房屋、地形、季节、角色常量
│       │   └── skills.js             # 技能池、属性与克制类型
│       ├── core/
│       │   ├── audio.js              # 音频与哈气合成
│       │   ├── dom.js                # DOM 引用缓存
│       │   ├── engine.js             # Three.js 场景、灯光与几何/材质缓存
│       │   └── state.js              # 设备检测与全局状态
│       ├── debug/
│       │   ├── api.js                # window.__laowu 测试/调试接口
│       │   └── state.js              # getDebugState 状态快照
│       ├── entities/
│       │   ├── models.js             # 猫、狗、行人、卡车、食物 3D 模型与玩家实体
│       │   ├── spawners-cats.js      # 普通猫与 Boss 生成
│       │   ├── spawners-npcs.js      # 行人、大狗、食物与巧克力生成
│       │   └── spawners-trucks-fx.js # 卡车、光环、气泡与飘字
│       ├── gameplay/
│       │   ├── ai-cats.js            # 移动输入、猫游荡/性格行为差异与恶作剧反应
│       │   ├── ai-update.js          # 定时刷怪与卡车/行人/大狗/食物更新
│       │   ├── dog-swallow.js        # 大狗吞咽机制（触发嚼嚼嚼音效）
│       │   ├── duel.js               # 狂点对决逻辑（开战与每 3 次点击触发老吴）
│       │   ├── encounter.js          # AI 选择与遭遇结算（触发老吴与互动音效）
│       │   ├── fx-combat.js          # 爪痕/闪光/尘土特效池与生成
│       │   ├── fx-playing.js         # 受击反馈、扭打与主玩法帧更新
│       │   ├── items.js              # 口香糖、哈气、进食与体力
│       │   ├── progression.js        # 等级、性格与属性克制概率
│       │   ├── progression-skills.js # 技能加成、Buff、升级三选一与 Boss 奖励
│       │   ├── session.js            # 重置、开局与模式切换
│       │   └── trucks.js             # 卡车撞击、猫饼与反制
│       ├── network/
│       │   ├── connection.js         # 连接、重连与联机界面
│       │   ├── pvp.js                # 玩家间 PvP 状态、邀请与狂点驱动
│       │   ├── pvp-result.js         # PvP 结算、断线取消与消息路由
│       │   ├── transport.js          # 连接管理、心跳重连与本地动作状态
│       │   ├── transport-messages.js # 消息分发、广播与 PeerJS/WS 绑定
│       │   ├── transport-mqtt.js     # 公共 MQTT 中继、批量压缩队列与房主/访客握手
│       │   ├── transport-remotes.js  # 远端玩家模型、铭牌与插值
│       │   ├── world-apply.js        # 远端实体状态与快照应用
│       │   ├── world-authority-ai.js # 权威端路人/卡车/恶犬 AI 驱动
│       │   ├── world-session.js      # 共享世界区域管理与会话启动
│       │   ├── world-snapshot.js     # 状态快照序列化、分片发送与事件广播
│       │   └── world-sync.js         # 分片接收、环境同步与权威切换
│       ├── runtime/
│       │   ├── controls.js           # 键盘、虚拟摇杆、视角拖拽
│       │   └── loop.js               # 镜头插值、自适应降 DPR、主循环与 resize
│       ├── ui/
│       │   ├── hints.js              # 动态操作提示与 UI 刷新
│       │   ├── hud.js                # HUD、技能栏、升级页与互动按钮
│       │   └── toast.js              # Toast 通知、遭遇/PvP 面板同步
│       ├── world/
│       │   ├── areas.js              # 区域、房屋、室内与屋顶辅助
│       │   ├── environment.js        # Three.js 初始化、昼夜与四季
│       │   ├── houses.js             # 房间结果、隐藏道具与区域切换
│       │   ├── interactions.js       # 钻缝、恶作剧、进出房屋与休息
│       │   ├── records.js            # 本地存档、成就弹窗与刷怪边界
│       │   ├── street.js             # 基础街道环境
│       │   └── terrain-build.js      # 多地形区块实例化与雪覆盖
│       └── main.js                   # 启动入口
├── tools/
│   ├── build.js                      # 生成 dist/ 生产前端的构建脚本
│   ├── play.html                     # 启动说明与手机扫码页
│   ├── play-server.ps1               # 本地 PowerShell 静态启动服务
│   ├── verify-deploy.js              # 公网 HTTP/WSS 部署验证脚本
│   └── verify.js                     # 自动化回归校验脚本
├── vendor/
│   ├── MQTTJS-LICENSE.txt
│   ├── PAKO-LICENSE.txt
│   ├── PEERJS-LICENSE.txt
│   ├── mqtt.min.js                   # MQTT over WebSocket 客户端
│   ├── pako.min.js                   # MQTT 批次 gzip 压缩
│   ├── peerjs.min.js                 # PeerJS 联机回退库
│   ├── THREE-LICENSE.txt
│   └── three.min.js                  # Three.js 渲染引擎
├── .env.example                      # Render/本地环境变量示例
├── .gitignore
├── .node-version                     # 可选 Node 自托管使用的 Node.js 版本
├── .nojekyll                         # GitHub Pages 关闭 Jekyll 处理
├── index.html                        # 3D 游戏主入口
├── package-lock.json
├── package.json                      # 根启动/构建脚本与 ws 依赖
├── README.md                         # 根目录唯一文档（总览入口）
├── render.yaml                       # 可选 Render Blueprint 自托管配置
└── start-game.cmd                    # Windows 一键启动脚本
```
