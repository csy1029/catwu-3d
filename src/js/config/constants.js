// ============================================================
// 可调参数：手感、难度、节奏都在这里改
// ============================================================
const CONFIG = {
  // 基础与生命
  maxHp: 3,
  maxStamina: 100,
  staminaDrainPerSecond: 4.0,     // 移动时每秒消耗体力
  staminaDrainMultiplier: 0.72,   // 阶段一：移动体力消耗倍率（约 -28%）
  staminaRegenPerSecond: 1.4,     // 每秒自然恢复体力（移动时也会缓慢回复，净消耗仍为负）
  staminaRegenMultiplier: 1.05,   // 阶段一：自然恢复倍率（略增）
  lowStaminaThreshold: 25,        // 体力低于此值时开始减速
  lowStaminaSpeedFactor: 0.55,    // 体力为 0 时的移动速度倍率（不会完全停住）
  moveSpeed: 7.0,                 // 老吴移动速度（世界单位/秒）

  // 口香糖
  gumStart: 2,                    // 初始口香糖数量
  gumHeal: 1,                     // 每次恢复的生命
  gumCooldown: 3.0,               // 使用后的冷却（秒）

  // 遭遇
  encounterDistance: 2.7,         // 与猫的 2D 距离小于此值进入遭遇判定
  encounterCooldown: 1.2,         // 一场遭遇结束后的全局冷却（秒）
  encounterTriggerChance: 1,      // 进入判定后真正触发遭遇的概率（保证每只猫都可互动）
  encounterMissCooldown: 1.5,     // 未触发时同一只猫的冷却（秒）
  escapeCooldown: 8,              // 逃跑后同一只猫的遭遇冷却（秒）
  escapeStaminaCost: 5,           // 逃跑消耗的体力
  escapeBackstep: 2.4,            // 逃跑时玩家后撤距离
  aiAttackChance: 0.55,           // AI 选择攻击的概率
  enemyBlockChance: 0.45,         // 玩家攻击、猫格挡时，猫成功防住的概率
  playerBlockChance: 0.55,        // 玩家格挡、猫攻击时，玩家成功防住的概率
  encounterResolveDelay: 1.1,     // 非狂点遭遇的结算展示时长（秒）
  // 模块 8：同区域猫密度攻击修正（只影响 AI 选择攻击的概率）
  regionCatDensityStep: 0.02,     // 每多一只同区域其他猫，攻击概率 +2%
  regionCatDensityMaxBonus: 0.10, // 同区域密度攻击概率最高 +10%

  // 狂点对决
  duelDuration: 5.0,              // 倒计时（秒）
  duelTarget: 100,                // 进度条目标值
  duelTapGain: 5,                 // 玩家每次狂点增加的进度
  duelAiRate: 13,                 // AI 每秒自动增加的进度
  duelResultDelay: 1.4,           // 胜负揭晓后的停留时长（秒）
  // 体验调整第三阶段：好友联机“吴一把”PvP
  pvpEnabled: true,
  pvpTriggerDistance: 2.6,        // 双方玩家猫靠近到该距离触发约战提示
  pvpInviteCooldown: 5,           // 同一对玩家拒绝/超时后的冷却（秒）
  pvpInviteTimeout: 10,           // 邀请未处理自动拒绝（秒）
  pvpMashSeconds: 5,              // 狂点时长（秒）
  pvpSettleMs: 350,               // 狂点结束后等待最终进度的毫秒数
  pvpMashTarget: 100,             // 进度条显示目标（胜负按实际点击数）
  pvpResultCooldown: 8,           // 结算后同一对玩家冷却（秒）
  pvpResultDuration: 2.0,         // 结算结果面板停留时长（秒）
  pvpResultWaitMs: 3000,          // 非发起方等待结算结果的超时（毫秒）
  pvpWinScore: 2,                 // 胜者分数
  pvpWinXp: 10,                   // 胜者经验
  pvpLoseHp: 1,                   // 败者扣血
  pvpMinHp: 1,                    // 败者最低生命（不永久死亡）

  // 大卡车
  truckSpeed: 9.0,                // 卡车沿车道行驶的速度（世界单位/秒）
  maxTrucks: 3,                   // 桌面端同时存在的卡车上限
  maxTrucksMobile: 2,             // 手机 / 低配设备同时存在的卡车上限
  truckHalfWidth: 1.25,           // 卡车碰撞半宽
  truckHalfLength: 3.4,           // 卡车碰撞半长
  truckCollisionPadding: 0.42,    // 玩家碰撞半径（叠加到卡车半宽/半长上）
  truckSpawnAhead: 42,            // 卡车在玩家前方多远刷新
  truckSpawnMinInterval: 2.6,     // 相邻两辆卡车的最小刷新间隔（秒）
  truckSpawnMaxInterval: 4.8,     // 相邻两辆卡车的最大刷新间隔（秒）
  truckInitialDelay: 2.2,         // 开局后第一辆后续卡车的出现延迟（秒）
  truckSquashDuration: 1.0,       // 猫饼动画时长（秒）

  // 路人
  maxPedestrians: 5,              // 桌面端路人上限
  maxPedestriansMobile: 3,        // 手机 / 低配设备路人上限
  initialPedestrians: 3,          // 开局路人数量（不会超过上限）
  pedWalkSpeedMin: 0.65,          // 路人最慢步行速度
  pedWalkSpeedMax: 1.15,          // 路人最快步行速度
  hissDistance: 3.4,              // 哈气生效距离
  hissCooldown: 0.9,              // 哈气冷却（秒）
  hissAmbientCooldown: 1.75,      // 无目标环境哈气冷却（秒）
  hissForceFightCooldown: 3.0,    // 对未战斗猫强制开战冷却（秒）
  hissSoundVolume: 0.12,          // 合成“哈！”音量（不盖过老吴音效）
  hissSoundDuration: 0.26,        // 合成“哈！”时长（秒）
  pedFleeSpeed: 5.6,              // 路人逃跑速度
  pedFleeDuration: 0.85,          // 路人逃跑动画时长（秒）
  pedRespawnMin: 1.5,             // 路人重新刷新的最小延迟（秒）
  pedRespawnMax: 3.2,             // 路人重新刷新的最大延迟（秒）
  pedHeldFoodChance: 1.0,         // 机制“偷吃”：路人手里带食物的比例
  pedReactionWeights: { flee: 0.5, argue: 0.2, photo: 0.15, dropFood: 0.15 },
  pedArgueSeconds: 0.85,          // 骂骂咧咧追两步的时长
  pedArgueSpeed: 2.8,             // 骂骂咧咧追赶速度
  pedPhotoSeconds: 1.4,           // 掏手机拍照停留时长
  pedShockSeconds: 1.1,           // 吓得丢食物后的僵住时长
  prankPanicRadius: 8.5,          // 恶作剧声响恐慌半径
  prankMaxTargets: 8,             // 一次恶作剧最多影响目标数
  prankObjectCooldown: 12,        // 单个恶作剧物体冷却（秒）
  prankChainCooldown: 0.35,       // 全局恶作剧连锁冷却（秒）
  prankScore: 2,                  // 每次恶作剧得分（不走经验）
  prankLowCatMaxLevel: 4,         // 被吓跑的低等级猫上限
  prankHighCatInvestigateChance: 0.65,
  prankCatFleeSpeed: 4.5,
  prankCatInvestigateSpeed: 1.6,
  prankCatScareSeconds: 2.4,
  prankCatInvestigateSeconds: 3.2,
  prankDogInvestigateSeconds: 3.6,
  prankTruckBrakeSeconds: 2.2,
  prankTruckHornSeconds: 1.1,
  prankTruckBrakeFactor: 0.25,

  // 食物
  foodHeal: 30,                   // 吃食物恢复的体力
  foodEatDistance: 2.2,           // 吃食物距离
  foodLifetime: 20,               // 食物存在时长（秒）
  maxFoods: 5,                    // 食物最大数量，超过时移除最旧的一份
  maxFoodsMobile: 3,              // 手机 / 低配设备食物上限
  initialFoods: 2,                // 开局随机放置的食物数量
  // 特殊食物（模块 4：鱼干、猫薄荷）
  specialFoodChance: 0.22,        // 新生成食物中是特殊食物的概率
  chocolateFoodChance: 0.03,      // 非特殊食物中巧克力出现的概率（不改变鱼干/猫薄荷的特殊概率）
  chocolateSpawnMultiplier: 1.35, // 阶段一：巧克力刷新概率倍率
  specialFoodLifetime: 20,        // 特殊食物存在时长（秒）
  fishJerkyDuration: 10,          // 鱼干加速持续时间（秒）
  fishJerkySpeedBonus: 0.2,       // 鱼干移动速度加成
  catnipDuration: 10,             // 猫薄荷狂点加成持续时间（秒）
  catnipTapBonus: 0.15,           // 猫薄荷每次点击进度加成
  // 昼夜循环与刷新权重（模块 3）
  dayNightEnabled: true,
  dayNightPhaseSeconds: 120,      // 每个阶段（白天/夜晚）持续秒数
  dayNightStartPhase: 'day',      // 每局从白天开始
  dayCatLevelWeights: [1.2, 1.2, 1.1, 1.1, 0.9, 0.9, 0.8, 0.8],   // 下标 0 对应 Lv.1
  nightCatLevelWeights: [0.8, 0.8, 0.9, 0.9, 1.1, 1.1, 1.2, 1.2],
  dayPedestrianLimitMultiplier: 1.0,
  nightPedestrianLimitMultiplier: 0.8,
  foodRespawnMin: 8,              // 街道食物自动补充的基础最小间隔
  foodRespawnMax: 14,             // 街道食物自动补充的基础最大间隔
  foodSpawnMultiplier: 0.70,      // 阶段一：地图普通食物自动刷新倍率（只影响自动补充）
  dayFoodRespawnMultiplier: 1.0,
  nightFoodRespawnMultiplier: 1.5,

  // 季节循环（Phase 4）
  seasonsEnabled: true,
  seasonDurationSeconds: 180,     // 每个季节持续秒数
  seasonStart: 'spring',          // spring | summer | autumn | winter
  winterFreezeEnabled: true,      // 冬季夜晚户外是否会冻死
  winterFreezeSeconds: 20,        // 冬季夜晚户外连续停留多久后冻死（秒）

  // 其他猫
  maxCats: 5,                     // 桌面端其他猫上限
  maxCatsMobile: 4,               // 手机 / 低配设备其他猫上限
  initialCats: 4,                 // 开局其他猫数量（不会超过上限）
  catRespawnDelay: 3.2,           // 猫离场后补充新猫的延迟（秒）

  // 大狗（Phase 3）：2D 判定、只威胁玩家、不进室内
  dogsEnabled: true,              // 是否启用大狗
  maxDogs: 1,                     // 同时存在的大狗上限
  dogSpawnAheadMin: 26,           // 自动生成时位于玩家前方的距离下限
  dogSpawnAheadMax: 46,           // 自动生成时位于玩家前方的距离上限
  dogFirstSpawnMin: 8,            // 进入新地形后第一只大狗出现的最短延迟（秒）
  dogFirstSpawnMax: 14,           // 进入新地形后第一只大狗出现的最长延迟（秒）
  dogRespawnMin: 18,              // 后续生成间隔下限（秒）
  dogRespawnMax: 30,              // 后续生成间隔上限（秒）
  dogAggroRange: 8.5,             // 2D 察觉距离
  dogAlertSeconds: 0.7,           // 发现玩家后的警觉时间（秒）
  dogPatrolSpeed: 1.8,            // 巡逻速度
  dogChaseSpeed: 7.8,             // 追击速度；略快于基础玩家速度
  dogRetreatSpeed: 4.0,           // 被吓退/咬人后后退速度
  dogGiveUpRange: 17,             // 超过此距离后逐渐放弃追击
  dogGiveUpSeconds: 2.2,          // 连续远离多久后放弃追击
  dogBiteRange: 1.15,             // 咬到玩家的 2D 距离
  dogBiteDamage: 1,               // 咬伤扣除的生命
  dogBiteRetreatSeconds: 2.6,     // 咬人后后退时间
  dogScareSeconds: 5.0,           // 哈气吓退持续时间
  dogHouseSafeSeconds: 6.0,       // 进入/离开猫屋后不被立即追击的宽限时间
  dogWarnRange: 14,               // 提示条显示大狗警告的范围
  dogLevelMin: 1,                 // 大狗等级下限
  dogLevelMax: 5,                 // 大狗等级上限
  dogCounterScore: 2,             // 反杀大狗得分
  dogDuelEnabled: true,           // 等级足够时进入大狗狂点对抗
  dogSwallowDuration: 1.35,       // 大狗吞咬动画总时长（秒）
  dogSwallowJawOpen: 0.95,        // 大狗张嘴角度（弧度）
  dogSwallowPullDistance: 1.15,   // 大狗扑近距离
  dogSwallowCatScale: 0.16,       // 猫被吞前缩小的最小比例
  dogSwallowChew: 0.12,           // 闭嘴咀嚼抖动幅度
  // 动画增强第二阶段：猫爪/受击反馈
  clawDuration: 0.38,             // 凭空猫爪出现到消失的时长（秒）
  clawScale: 1.0,                 // 猫爪整体大小倍率
  clawMaxCount: 3,                // 同屏猫爪上限
  clawMobileMaxCount: 2,          // 手机/低配同屏猫爪上限
  hitFlashMaxCount: 4,            // 同屏受击闪红上限
  hitFlashMobileMaxCount: 2,      // 手机/低配同屏闪红上限
  hitKnockback: 0.35,             // 受击视觉击退距离（只影响模型）
  hitShake: 0.12,                 // 受击抖动幅度
  hitFlashDuration: 0.18,         // 闪红持续时间（秒）
  catGrappleDuration: 0.85,       // 本地猫遭遇短缠斗时长（秒）
  catGrappleOverlap: 0.32,        // 缠斗时双方视觉靠拢距离
  catGrappleJitter: 0.06,         // 缠斗左右抖动幅度
  dustCount: 12,                  // 每次灰尘粒子数量（桌面）
  dustMobileCount: 6,             // 每次灰尘粒子数量（手机/低配）
  dustLifetime: 0.8,              // 灰尘生命周期（秒）
  dustSpread: 1.0,                // 灰尘水平扩散半径
  dustRise: 0.55,                 // 灰尘上升距离
  dustPuffSize: 0.16,             // 单粒灰尘大小
  dustMaxGroups: 6,               // 同屏灰尘组上限
  dustMobileMaxGroups: 3,         // 手机/低配同屏灰尘组上限
  dogPatrolTurnMin: 1.6,          // 巡逻随机转向的最短间隔
  dogPatrolTurnMax: 4.6,          // 巡逻随机转向的最长间隔

  // 巧克力（Phase 5）：可拾取道具，按 G 扔出吸引/拖住大狗
  chocolateEnabled: true,         // 是否启用巧克力
  chocolateMaxHeld: 3,            // 最多携带数量
  chocolateMaxPickups: 1,         // 街上同时存在的巧克力拾取物上限
  chocolateFirstSpawnMin: 18,     // 开局第一份巧克力的最短延迟（秒）
  chocolateFirstSpawnMax: 26,     // 开局第一份巧克力的最长延迟（秒）
  chocolateRespawnMin: 24,        // 拾取后下一份的延迟下限（秒）
  chocolateRespawnMax: 36,        // 拾取后下一份的延迟上限（秒）
  chocolatePickupLifetime: 45,    // 拾取物存在时长（秒）
  chocolatePickupRadius: 1.3,     // 自动拾取距离
  chocolateThrowDistance: 7,      // 默认向前扔出的距离
  chocolateThrowFlight: 0.45,     // 抛物线飞行时间（秒）
  chocolateThrowCooldown: 0.8,    // 两次扔出之间的冷却（秒）
  chocolateLureRadius: 14,        // 大狗能闻到巧克力的距离
  chocolateLureSpeed: 5.2,        // 大狗冲向巧克力时的速度
  chocolateLureEatRange: 1.2,     // 大狗吃到巧克力的距离
  chocolateLureLifetime: 18,      // 地上巧克力存在时长（秒）
  chocolateDistractSeconds: 8,    // 大狗吃下巧克力后不再追咬的时间

  // 其他猫等级与经验（第一阶段成长系统）
  catLevelMin: 1,
  catLevelMax: 8,
  catXpByLevel: [0, 10, 20, 35, 55, 80, 110, 145, 185],
  catLevelAiAttackBonus: 0.015,   // 猫每高 1 级，AI 选择攻击概率的绝对加成
  catLevelBlockBonus: 0.015,      // 猫每高 1 级，猫格挡成功率的绝对加成
  catLevelDuelRateBonus: 0.02,    // 猫每高 1 级，狂点 AI 速度的相对加成
  // 阶段一：其他猫的区域游荡
  catWanderEnabled: true,
  catWanderSpeed: 1.25,           // 游荡移动速度（明显低于玩家）
  catWanderDangerSpeed: 2.2,      // 大狗/卡车靠近时的让路速度
  catWanderPauseMin: 0.9,         // 到达目标后停顿下限（秒）
  catWanderPauseMax: 2.2,         // 到达目标后停顿上限（秒）
  catWanderRadius: 7,             // 单次选点最大距离
  catWanderPointMinDistance: 2.2, // 选点相对当前位置的最小距离
  catWanderPointSpacing: 1.2,     // 选点与其他猫的最小间距
  catWanderDangerRadius: 4.5,     // 大狗/卡车接近后的让路半径
  catWanderUpdateHz: 24,          // 桌面端游荡更新频率
  catWanderMobileHz: 10,          // 手机/低配端游荡更新频率

  // 玩家等级与经验（第一阶段成长系统）
  playerMaxLevel: 15,
  playerXpBase: 50,               // 1 级升 2 级所需经验
  playerXpStep: 40,               // 每高 1 级，升级所需经验增加

  // 修改二/三/四：三属性与类型克制
  initialAttributes: { intelligence: 1, charm: 1, strength: 1 },
  typeLeadThreshold: 2,           // 最高属性领先第二/最低至少多少才成为专精类型
  catTypeWeights: { intelligence: 0.25, charm: 0.25, strength: 0.25, balanced: 0.25 },
  bossCatTypeWeights: { intelligence: 0.3, charm: 0.3, strength: 0.3, balanced: 0.1 },
  typeCounterBonus: 0.15,         // 克制方战力加成（0.15 = +15%）
  typeChanceCap: 0.95,            // 类型加成后的格挡/攻击成功率上限

  // 区域 Boss 与随机房间结果
  bossEnabled: true,
  bossLevel: 10,
  bossLevelMin: 9,
  bossLevelMax: 12,
  bossXpReward: 200,
  bossRewardGum: 1,
  bossRewardHp: 1,
  bossSpawnX: 0,
  roomResultsEnabled: true,
  roomResultWeights: { empty: 0.25, food: 0.2, friend: 0.2, rest: 0.15, gum: 0.2 },
  roomResultFoodStamina: 30,
  roomResultFriendHp: 1,
  roomResultRestStamina: 30,
  roomResultRestHp: 1,
  roomResultGum: 1,

  // 大卡车等级与反杀（第三阶段）
  truckLevelMin: 3,
  truckLevelMax: 10,
  truckLevelSpeedBonus: 0.015,     // 每高 1 级，卡车速度相对增加
  truckLevelCollisionBonus: 0.01,  // 每高 1 级，碰撞判定范围相对增加
  counterTruckUnlockLevel: 6,      // 玩家等级达到此值即可尝试反杀
  counterTruckBaseChance: 0.8,     // 无“卡车猎手”时的反杀成功率
  counterTruckHunterChance: 1,     // 有“卡车猎手”时的反杀成功率
  counterTruckCooldown: 10,        // 反杀冷却（秒）
  counterTruckXp: 100,             // 反杀成功奖励经验
  counterTruckStaminaHeal: 20,     // 反杀成功回复体力
  counterTruckDuration: 1.0,       // 反杀动画时长（秒）
  // 模块 6：反杀卡车后的额外掉落
  counterDropFoodChance: 0.7,      // 掉落食物概率
  counterDropGumChance: 0.3,       // 掉落口香糖概率
  counterDropLifetime: 20,         // 掉落物存在时间（秒）
  counterDropGumMax: 3,            // 口香糖落地拾取物最大数量
  counterDropPickupDistance: 1.25, // 口香糖自动拾取距离

  // 地图区域与可进入的房屋（阶段 0 前置）
  houseApproachHalfDepth: 2.8,     // 门口附近允许走到建筑前脸的 Z 范围
  houseApproachInset: 0.4,         // 可走到建筑前脸前多少距离
  roofHeight: 5.92,                // 猫屋屋顶行走高度
  roofLadderOffsetZ: 1.72,         // 爬梯相对门中心向 +Z 偏移
  roofLadderRange: 1.35,           // 地面/屋顶爬梯互动距离
  roofCachePickupRadius: 1.25,     // 屋顶拾取物半径
  houseInteractRangeX: 1.8,        // 门交互 X 范围
  houseInteractRangeZ: 1.5,        // 门交互 Z 范围

  // 联机：WebSocket(Node) / MQTT / PeerJS；静态站默认走 MQTT，失败回退 PeerJS
  networkEnabled: !(window.__LAOWU_NETWORK_CONFIG__ && window.__LAOWU_NETWORK_CONFIG__.mode === 'offline'),
  networkMode: (window.__LAOWU_NETWORK_CONFIG__ && window.__LAOWU_NETWORK_CONFIG__.mode) || 'wss',
  networkWsUrl: (window.__LAOWU_NETWORK_CONFIG__ && window.__LAOWU_NETWORK_CONFIG__.wsUrl) || '',
  networkWsPath: (window.__LAOWU_NETWORK_CONFIG__ && window.__LAOWU_NETWORK_CONFIG__.wsPath) || '/ws',
  networkPeerOptions: (window.__LAOWU_NETWORK_CONFIG__ && window.__LAOWU_NETWORK_CONFIG__.peerOptions) || {},
  networkMqttOptions: (window.__LAOWU_NETWORK_CONFIG__ && window.__LAOWU_NETWORK_CONFIG__.mqtt) || {},
  networkWsTimeoutMs: 8000,
  networkStateIntervalMs: 100,
  networkHeartbeatIntervalMs: 5000,
  networkHeartbeatTimeoutMs: 20000,
  networkReconnectAttempts: 2,
  networkReconnectDelayMs: 800,
  networkRemoteNameDistance: 26,
  networkRemoteNameDistanceMobile: 18,
  networkMaxPlayers: 4,
  networkPeerPrefix: 'laowu-',
  networkRoomCodeLength: 6,
  worldSyncEnabled: true,
  worldTickHz: 10,
  worldSnapshotChunkSize: 3,
  // 房屋隐藏道具（模块 9）
  houseHiddenItemMin: 1,           // 每间房最少隐藏道具数
  houseHiddenItemMax: 2,           // 每间房最多隐藏道具数
  houseHiddenItemPickupRadius: 1.25, // 靠近自动拾取距离
  houseHiddenItemRespawnSeconds: 0, // 0=整局只生成一次；>0=收完后等待 N 秒再生成
  // 猫窝休息（模块 2：可重复休息 + 冷却）
  catNestRestStamina: 30,          // 休息恢复体力
  catNestRestHp: 1,                // 休息恢复生命
  catNestRestCooldown: 60,         // 同一间猫窝的冷却（秒）
  catNestInteractDistance: 1.7,    // 靠近猫窝可休息的距离

  // 镜头与画质
  cameraFollow: 5.5,              // 镜头跟随平滑系数
  cameraYawSpeed: 0.005,           // 鼠标/触摸水平旋转速度（弧度/像素）
  cameraPitchSpeed: 0.0045,        // 俯仰旋转速度（弧度/像素）
  cameraPitchDefault: 0.48,        // 默认俯仰
  cameraPitchMin: 0.18,            // 俯仰下限（不能贴地）
  cameraPitchMax: 1.05,            // 俯仰上限
  cameraDistanceDesktop: 10.4,     // 桌面默认距离
  cameraDistancePortrait: 13.3,    // 竖屏默认距离
  cameraDistanceMin: 6,            // 缩放下限
  cameraDistanceMax: 18,           // 缩放上限
  cameraZoomWheelStep: 0.8,        // 滚轮缩放步长
  cameraTargetHeight: 1.2,         // 环绕中心高度
  cameraMinHeight: 1.1,            // 镜头最低高度
  cameraCollisionMargin: 0.35,     // 镜头与可行走边界的距离
  maxPixelRatio: 2,               // 桌面端渲染像素比上限
  maxPixelRatioMobile: 1.5,       // 手机 / 低配设备渲染像素比上限

  // 大世界区域切换
  areaGateMargin: 0.65,           // 距离边界多近且持续向外走时切换区域
  areaEntryInset: 7,              // 进入地形后从该地形入口内缩的距离
  areaSwitchCooldown: 0.5,        // 切换后的防抖时间（秒）

  // 音频（固定本地资源，缺失时自动回退到合成音效）
  audioSrc: 'assets/laowu.mp3',
  audioFallbackSrc: 'laowu.mp3',
  hissAudioSrc: 'assets/hiss.mp3',
  eatAudioSrc: 'assets/eat.mp3',
};
