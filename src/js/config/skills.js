// ============================================================
// 技能池与技能数值（第二阶段）
// 技能池、顺序、名称、说明、图标和叠加上限都在这里改。
// ============================================================
const SKILL_DEFS = [
  { id: 'thickFur', name: '厚毛', shortName: '厚毛', icon: '毛', type: 'strength', maxStacks: 3, desc: '生命上限 +1，并立即回复 1 点生命。' },
  { id: 'quickPaw', name: '快爪', shortName: '快爪', icon: '爪', type: 'intelligence', maxStacks: 3, desc: '狂点对决每次点击进度 +20%。' },
  { id: 'hardBlock', name: '硬格挡', shortName: '硬挡', icon: '挡', type: 'intelligence', maxStacks: 2, desc: '格挡成功率 +15%。' },
  { id: 'slowCost', name: '慢消耗', shortName: '慢耗', icon: '耗', type: 'strength', maxStacks: 2, desc: '移动体力消耗 -20%。' },
  { id: 'goodAppetite', name: '好胃口', shortName: '胃口', icon: '胃', type: 'strength', maxStacks: 2, desc: '吃食物恢复体力 +30%。' },
  { id: 'gumExpert', name: '口香糖专家', shortName: '糖专', icon: '糖', type: 'intelligence', maxStacks: 2, desc: '口香糖回血冷却 -1 秒。' },
  { id: 'hissMaster', name: '哈气大师', shortName: '哈气', icon: '哈', type: 'charm', maxStacks: 2, desc: '哈气冷却 -20%。' },
  { id: 'staminaRecovery', name: '耐力恢复', shortName: '耐力', icon: '耐', type: 'intelligence', maxStacks: 2, desc: '体力自然恢复 +30%。' },
  { id: 'truckHunter', name: '卡车猎手', shortName: '猎车', icon: '猎', type: 'strength', maxStacks: 1, desc: '解锁反杀卡车，反杀成功率变为 100%。' },
  { id: 'nineLives', name: '九命', shortName: '九命', icon: '命', type: 'strength', maxStacks: 1, desc: '受到致命伤害时免疫一次并回复 1 点生命，冷却 30 秒。' },
  { id: 'ironStomach', name: '铁胃', shortName: '铁胃', icon: '铁', type: 'strength', maxStacks: 2, desc: '吃食物额外恢复 1 点生命；满体力但未满血时也能吃。' },
  { id: 'catWalk', name: '猫步', shortName: '猫步', icon: '步', type: 'strength', maxStacks: 2, desc: '移动速度 +15%。' },
  { id: 'stealth', name: '潜行', shortName: '潜行', icon: '潜', type: 'intelligence', maxStacks: 2, desc: '大卡车碰撞判定范围缩小 20%（只作用于卡车碰撞）。' },
  { id: 'intimidation', name: '老吴震慑', shortName: '震慑', icon: '震', type: 'charm', maxStacks: 2, desc: '遭遇时对方猫选择攻击的概率降低 10 个百分点。' },
  { id: 'combo', name: '连击', shortName: '连击', icon: '连', type: 'intelligence', maxStacks: 2, desc: '狂点对决连续点击满 5 次后，后续每次点击进度额外 +10%。' },
  { id: 'clawSharpening', name: '磨爪', shortName: '磨爪', icon: '磨', type: 'strength', maxStacks: 2, desc: '狂点对决获胜后回复 20 点体力。' },
  { id: 'thickSkin', name: '厚脸皮', shortName: '厚皮', icon: '皮', type: 'charm', maxStacks: 1, desc: '格挡成功时反弹，让对方猫直接逃跑并给经验。' },
  { id: 'greedy', name: '贪吃', shortName: '贪吃', icon: '吃', type: 'charm', maxStacks: 2, desc: '路人掉落食物数量 +1。' },
  { id: 'menace', name: '威吓', shortName: '威吓', icon: '威', type: 'charm', maxStacks: 2, desc: '哈气范围 +30%，哈气冷却 -10%。' },
  { id: 'rejuvenation', name: '回春', shortName: '回春', icon: '春', type: 'charm', maxStacks: 1, desc: '脱战状态下每秒缓慢回复 0.5 点生命。' },
  { id: 'streetKing', name: '街头之王', shortName: '街王', icon: '王', type: 'charm', maxStacks: 1, desc: '生命、体力、移动速度各提升 5%。' },
  { id: 'pancakeResist', name: '猫饼抗性', shortName: '饼抗', icon: '饼', type: 'strength', maxStacks: 1, desc: '被卡车撞成猫饼后，整局第一次机会以 1 点生命复活。' },
  { id: 'revenge', name: '复仇', shortName: '复仇', icon: '仇', type: 'intelligence', maxStacks: 1, desc: '受伤后 10 秒内，下一次攻击 +30%：狂点起始进度 +30%，或让本猫格挡率相对降低 30%。' },
  { id: 'catLiquid', name: '猫是液体', shortName: '液体', icon: '液', type: 'strength', maxStacks: 1, desc: '可钻过栅栏、管道和小缝隙，躲开大狗或抄近路；靠近缝隙按 E/互动按钮。' },
  { id: 'nightOwl', name: '夜猫子', shortName: '夜猫', icon: '夜', type: 'intelligence', maxStacks: 1, desc: '夜间视野更亮；夜间其他猫和大狗的察觉范围缩小 20%。' },
  { id: 'playDead', name: '装死', shortName: '装死', icon: '装', type: 'charm', maxStacks: 1, desc: '被大狗或高等级猫盯上时，按 E/互动按钮装死，有概率让对方离开；冷却 20 秒。' },
  { id: 'stealFood', name: '偷吃', shortName: '偷吃', icon: '偷', type: 'charm', maxStacks: 2, desc: '靠近路人手里的食物时有概率直接叼走吃掉，不触发哈气。' },
  { id: 'catLife', name: '九命不是这么用的', shortName: '猫命', icon: '重', type: 'intelligence', maxStacks: 1, desc: '首次普通死亡时以 Lv.1 重开本局，随机保留 1 个技能；不抵消巧克力/冬夜冻死；整局一次。' },
];

// 修改二/三/四：玩家三属性、技能类型与猫类型。
const ATTRIBUTE_DEFS = {
  intelligence: { name: '智力', icon: '智' },
  charm: { name: '魅力', icon: '魅' },
  strength: { name: '力量', icon: '力' },
};
const ATTRIBUTE_IDS = ['intelligence', 'charm', 'strength'];
const SKILL_TYPE_DEFS = {
  intelligence: { name: '智力型', attr: 'intelligence' },
  charm: { name: '魅力型', attr: 'charm' },
  strength: { name: '力量型', attr: 'strength' },
};
const COMBAT_TYPE_DEFS = {
  intelligence: { name: '智力型', shortName: '智力', icon: '智', beats: 'strength' },
  charm: { name: '魅力型', shortName: '魅力', icon: '魅', beats: 'intelligence' },
  strength: { name: '力量型', shortName: '力量', icon: '力', beats: 'charm' },
  balanced: { name: '均衡型', shortName: '均衡', icon: '衡', beats: null },
};
const COMBAT_TYPE_IDS = ['intelligence', 'charm', 'strength', 'balanced'];

function createInitialAttributes() {
  const source = CONFIG.initialAttributes || {};
  const out = {};
  for (const id of ATTRIBUTE_IDS) {
    const value = Number(source[id]);
    out[id] = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 1;
  }
  return out;
}

function classifyCombatType(attributes, threshold) {
  const attrs = attributes || {};
  const rawThreshold = threshold == null ? Number(CONFIG.typeLeadThreshold) : Number(threshold);
  const leadThreshold = Number.isFinite(rawThreshold) ? Math.max(0, rawThreshold) : 2;
  const ranked = ATTRIBUTE_IDS.map((id) => ({ id, value: Number(attrs[id]) || 0 }))
    .sort((a, b) => b.value - a.value);
  const max = ranked[0] ? ranked[0].value : 0;
  const second = ranked[1] ? ranked[1].value : 0;
  const min = ranked[2] ? ranked[2].value : 0;
  return (max - second >= leadThreshold && max - min >= leadThreshold)
    ? ranked[0].id
    : 'balanced';
}

function normalizeCombatTypeValue(value) {
  if (value && typeof value === 'object') value = value.id || value.combatType || value.type;
  return COMBAT_TYPE_DEFS[value] ? value : null;
}

function pickCatCombatType(options) {
  const opts = options || {};
  const fixed = normalizeCombatTypeValue(opts.combatType);
  if (fixed) return fixed;
  const configured = opts.isBoss ? CONFIG.bossCatTypeWeights : CONFIG.catTypeWeights;
  const weights = configured || CONFIG.catTypeWeights || {};
  let total = 0;
  for (const id of COMBAT_TYPE_IDS) {
    total += Math.max(0, Number(weights[id]) || 0);
  }
  if (!(total > 0)) return 'balanced';
  let roll = game.rng() * total;
  for (const id of COMBAT_TYPE_IDS) {
    roll -= Math.max(0, Number(weights[id]) || 0);
    if (roll < 0) return id;
  }
  return 'balanced';
}

function recalculatePlayerCombatType() {
  game.playerCombatType = classifyCombatType(game.attributes);
  return game.playerCombatType;
}

const SKILL_BY_ID = {};
for (const skill of SKILL_DEFS) SKILL_BY_ID[skill.id] = skill;

const SKILL_TUNING = {
  thickFurHp: 1,
  quickPawTapGain: 0.2,
  hardBlockChance: 0.15,
  slowCostReduction: 0.2,
  goodAppetiteStamina: 0.3,
  gumExpertCooldownReduction: 1,
  hissMasterCooldownReduction: 0.2,
  staminaRecoveryBonus: 0.3,
  ironStomachHp: 1,
  catWalkSpeedBonus: 0.15,
  stealthCollisionReduction: 0.2,
  intimidationAttackChanceReduction: 0.1,
  comboThreshold: 5,
  comboBonus: 0.1,
  clawSharpeningStamina: 20,
  greedyExtraFood: 1,
  menaceRangeBonus: 0.3,
  menaceCooldownReduction: 0.1,
  rejuvenationHpPerSecond: 0.5,
  streetKingPercent: 0.05,
  nineLivesCooldown: 30,
  revengeDuration: 10,
  revengeBonus: 0.3,
  pancakeResistReviveHp: 1,
  nightOwlDetectionMultiplier: 0.8,
  nightOwlVisionBonus: 0.35,
  playDeadChance: 0.65,
  playDeadCooldown: 20,
  stealFoodChance: 0.22,
  stealFoodDistance: 2.3,
  stealFoodAttemptCooldown: 1.2,
  stealFoodSuccessCooldown: 3.0,
};

const BOUNDS = { minX: -12.3, maxX: 12.3, minZ: -14, maxZ: 200 };
const ENV = {
  minZ: -45, maxZ: 245,
  roadHalf: 6.0,
  sidewalkOuter: 15.0,
  buildingFront: 14.8,
  buildingDepth: 6.0,
  buildingWidthZ: 14.6,
  laneX: [-3.1, 3.1],
};
const WALK_ZONES = { sideMinAbs: 7.3, sideMaxAbs: 11.7, medianMaxAbs: 1.05 };
const PLAYER_START = { x: -9.3, z: 0 };
const FIRST_CAT = { x: -9.15, z: 8.5 };
const CHOICE_LABEL = { attack: '攻击', block: '格挡' };
// 机制技能“猫是液体”：每个地形一处可钻过的栅栏/管道缝隙。
const SQUEEZE_GAPS = [
  { id: 'city_pipe', areaId: 'city', side: -1, z: 70, halfZ: 1.8, outerX: 13.8, label: '排水管' },
  { id: 'rural_fence', areaId: 'rural', side: 1, z: 86, halfZ: 1.6, outerX: 13.8, label: '栅栏缝' },
  { id: 'plains_pipe', areaId: 'plains', side: -1, z: 40, halfZ: 1.6, outerX: 13.8, label: '田边管' },
  { id: 'industrial_gap', areaId: 'industrial', side: 1, z: 70, halfZ: 1.6, outerX: 13.8, label: '集装箱缝' },
  { id: 'park_fence', areaId: 'park', side: -1, z: 50, halfZ: 1.6, outerX: 13.8, label: '公园栅栏' },
  { id: 'town_gap', areaId: 'town', side: 1, z: 86, halfZ: 1.6, outerX: 13.8, label: '居民区栅栏' },
];
const PED_REACTION_DEFS = [
  { id: 'flee', name: '正常逃跑', log: '被吓跑' },
  { id: 'argue', name: '骂骂咧咧', log: '骂骂咧咧追了两步' },
  { id: 'photo', name: '掏出手机拍照', log: '掏出手机拍照' },
  { id: 'dropFood', name: '吓得丢掉食物', log: '把手里的食物丢在地上' },
];
const PRANK_DEFS = [
  { id: 'city_trash', areaId: 'city', side: -1, z: 84, type: 'trash', label: '垃圾桶', action: '推' },
  { id: 'city_box', areaId: 'city', side: 1, z: 112, type: 'box', label: '纸箱', action: '踢' },
  { id: 'rural_coop', areaId: 'rural', side: -1, z: 66, type: 'coop', label: '鸡窝', action: '踢' },
  { id: 'rural_scarecrow', areaId: 'rural', side: 1, z: 108, type: 'scarecrow', label: '稻草人', action: '推' },
  { id: 'park_bench', areaId: 'park', side: 1, z: 68, type: 'bench', label: '长椅', action: '踢' },
];
// 模块 5：技能触发时的简单表现（只影响画面，不影响数值）。
const SKILL_TRIGGER_FX = {
  nineLives: { color: 0xffe6a8, label: '九命！' },
  pancakeResist: { color: 0xffd166, label: '猫饼抗性！' },
  revengeReady: { color: 0xe2574c, label: '复仇蓄势！' },
  revengeStrike: { color: 0xff6b5a, label: '复仇一击！' },
  catLife: { color: 0x8fd3ff, label: '重开本局！' },
  playDead: { color: 0xc8b3ff, label: '装死成功！' },
  dogCounter: { color: 0xffc36b, label: '反杀大狗！' },
};
// 模块 7：本地记录与成就（最多 9 个成就）。
const RECORDS_STORAGE_KEY = 'laowu3d_records_v1';
const ACHIEVEMENT_DEFS = [
  { id: 'firstCounter', name: '大运杀手', desc: '首次成功反杀大卡车' },
  { id: 'streak5', name: '五连斩', desc: '连续击败 5 只其他猫' },
  { id: 'level10', name: '街头老手', desc: '玩家等级达到 10 级' },
  { id: 'level15', name: '满级猫生', desc: '玩家等级达到 15 级' },
  { id: 'score20', name: '高分传说', desc: '单局得分达到 20' },
  { id: 'dogDefeated', name: '大狗嚼？不过如此。', desc: '首次赶退大狗，或从大狗嘴里活下来' },
  { id: 'dogCounter', name: '这就是大狗？不过如此', desc: '玩家等级高于大狗时反杀大狗' },
  { id: 'chocolateDeath', name: '我去，不早说猫不能吃巧克力', desc: '第一次因吃巧克力死亡' },
  { id: 'winterFreeze', name: '冬将军的大手发力了，你变成了定冻基', desc: '第一次在冬季夜晚被冻死' },
];
const HEART_CHAR = '♥';
