// ============================================================
// 地图区域与可进入的房屋（阶段 0 前置）
// 不另开独立地图/关卡：3 个区域沿当前长街连续分布。
// ============================================================
const REGIONS = [
  { id: 'old_street', name: '旧街', areaId: 'city', minZ: BOUNDS.minZ, maxZ: 60, bossZ: 51 },
  { id: 'market_street', name: '商街', areaId: 'city', minZ: 60, maxZ: 130, bossZ: 121 },
  { id: 'new_street', name: '新街', areaId: 'city', minZ: 130, maxZ: BOUNDS.maxZ, bossZ: 191 },
  { id: 'rural', name: '农村', areaId: 'rural', minZ: BOUNDS.minZ, maxZ: BOUNDS.maxZ, bossZ: 185 },
  { id: 'plains', name: '平原', areaId: 'plains', minZ: BOUNDS.minZ, maxZ: BOUNDS.maxZ, bossZ: 185 },
  { id: 'industrial', name: '工业区', areaId: 'industrial', minZ: BOUNDS.minZ, maxZ: BOUNDS.maxZ, bossZ: 185 },
  { id: 'park', name: '公园林地', areaId: 'park', minZ: BOUNDS.minZ, maxZ: BOUNDS.maxZ, bossZ: 185 },
  { id: 'town', name: '居民区', areaId: 'town', minZ: BOUNDS.minZ, maxZ: BOUNDS.maxZ, bossZ: 185 },
];

const TERRAIN_DEFS = {
  city: {
    id: 'city', name: '城市', ground: 0x9f8c73, road: 0x585459, shoulder: 0xdfc8a8,
    fence: 0x6e5a46, leaf: 0x6e9c77, building: 0xb59a78, accent: 0x4d7d8c,
  },
  rural: {
    id: 'rural', name: '农村', ground: 0x87945d, road: 0x6b6051, shoulder: 0xa99a77,
    fence: 0x846544, leaf: 0x5f8653, building: 0xa57452, accent: 0xd0a34e,
  },
  plains: {
    id: 'plains', name: '平原', ground: 0x96a96c, road: 0x5e6370, shoulder: 0xb9a77d,
    fence: 0x9a8562, leaf: 0x75975d, building: 0x9e8a6f, accent: 0x7ea2b8,
  },
  industrial: {
    id: 'industrial', name: '工业区', ground: 0x737477, road: 0x4f5157, shoulder: 0x999794,
    fence: 0x54585f, leaf: 0x6b7b67, building: 0x85898e, accent: 0xc4663d,
  },
  park: {
    id: 'park', name: '公园林地', ground: 0x5e895b, road: 0x55595e, shoulder: 0x9f8f70,
    fence: 0x7d6845, leaf: 0x5b8c59, building: 0x9b8668, accent: 0x7fa58d,
  },
  town: {
  id: 'town', name: '居民区', ground: 0x978a70, road: 0x5d5861, shoulder: 0xd1bd99,
    fence: 0x8c6b4b, leaf: 0x6f9468, building: 0xbf8e69, accent: 0x6f7eaf,
  },
};

const WORLD_AREAS = [
  {
    id: 'city', terrainId: 'city', name: '城市', rootName: 'world_city',
    regionIds: ['old_street', 'market_street', 'new_street'], houseCount: 3, prev: null, next: 'rural',
  },
  {
    id: 'rural', terrainId: 'rural', name: '农村', rootName: 'world_rural',
    regionIds: ['rural'], houseCount: 2, prev: 'city', next: 'plains',
  },
  {
    id: 'plains', terrainId: 'plains', name: '平原', rootName: 'world_plains',
    regionIds: ['plains'], houseCount: 1, prev: 'rural', next: 'industrial',
  },
  {
    id: 'industrial', terrainId: 'industrial', name: '工业区', rootName: 'world_industrial',
    regionIds: ['industrial'], houseCount: 0, prev: 'plains', next: 'park',
  },
  {
    id: 'park', terrainId: 'park', name: '公园林地', rootName: 'world_park',
    regionIds: ['park'], houseCount: 1, prev: 'industrial', next: 'town',
  },
  {
  id: 'town', terrainId: 'town', name: '居民区', rootName: 'world_town',
    regionIds: ['town'], houseCount: 2, prev: 'park', next: null,
  },
];
const WORLD_AREA_BY_ID = {};
for (const area of WORLD_AREAS) WORLD_AREA_BY_ID[area.id] = area;

// Phase 2：地形专属刷新权重。1 表示沿用基础上限/间隔；
// 小于 1 减少数量并放慢刷新，大于 1 增加数量并加快刷新。
const TERRAIN_SPAWN_WEIGHTS = {
  city: { cats: 1, pedestrians: 1, foods: 1, trucks: 1, dogs: 0.5 },
  rural: { cats: 0.8, pedestrians: 0.55, foods: 1.3, trucks: 0.65, dogs: 1 },
  plains: { cats: 0.55, pedestrians: 0.4, foods: 1.45, trucks: 0.5, dogs: 0.55 },
  industrial: { cats: 0.75, pedestrians: 0.45, foods: 0.85, trucks: 1.35, dogs: 0.85 },
  park: { cats: 0.9, pedestrians: 0.7, foods: 1.25, trucks: 0.45, dogs: 0.8 },
  town: { cats: 0.7, pedestrians: 0.75, foods: 1, trucks: 0.75, dogs: 0.95 },
};

const HOUSE_ROOM_RESULT_DEFS = {
  empty: { name: '空房', desc: '没有额外事件' },
  food: { name: '食物房', desc: '恢复体力' },
  friend: { name: '猫友房', desc: '恢复生命' },
  rest: { name: '休息房', desc: '免费休息一次' },
  gum: { name: '口香糖房', desc: '口香糖 +1' },
};
const HOUSE_ROOM_RESULT_IDS = Object.keys(HOUSE_ROOM_RESULT_DEFS);

// 每间房子对应后面建筑生成时的一扇真实门（buildingZ 为建筑中心 Z，side 为街道一侧）。
// doorZ 在 buildEnvironment() 生成装饰门时记录，避免门与外观错位。
const HOUSES = [
  {
    id: 'house_old', name: '旧街猫屋', areaId: 'city', regionId: 'old_street', side: -1, buildingZ: 41,
    doorX: 0, doorZ: null,
    colors: { door: 0x6b4a34, frame: 0xd9b27a, awning: 0xc45a3f, rug: 0xa64f38, floor: 0x8a6748, wall: 0xf0dfc0, trim: 0x6e4a33 },
  },
  {
    id: 'house_market', name: '商街猫屋', areaId: 'city', regionId: 'market_street', side: 1, buildingZ: 92,
    doorX: 0, doorZ: null,
    colors: { door: 0x4d4f86, frame: 0xe0c079, awning: 0x4d7d8c, rug: 0x5c6fa6, floor: 0x7f6652, wall: 0xf2e3c9, trim: 0x4f4b6f },
  },
  {
    id: 'house_new', name: '新街猫屋', areaId: 'city', regionId: 'new_street', side: -1, buildingZ: 143,
    doorX: 0, doorZ: null,
    colors: { door: 0x4c6b56, frame: 0xe5cf99, awning: 0x8f6a3d, rug: 0x8d6b4c, floor: 0x76624e, wall: 0xe9e2c8, trim: 0x4f5d4a },
  },
  {
    id: 'house_rural_a', name: '麦田猫屋', areaId: 'rural', regionId: 'rural', side: -1, buildingZ: 44,
    doorX: 0, doorZ: null,
    colors: { door: 0x6f4b32, frame: 0xd8b47c, awning: 0x7f9a54, rug: 0xa56d43, floor: 0x8b6b4b, wall: 0xdcc49b, trim: 0x5c4a38 },
  },
  {
    id: 'house_rural_b', name: '谷仓猫屋', areaId: 'rural', regionId: 'rural', side: 1, buildingZ: 128,
    doorX: 0, doorZ: null,
    colors: { door: 0x5f4935, frame: 0xd5b780, awning: 0x8b6b43, rug: 0x946344, floor: 0x806650, wall: 0xd8bf97, trim: 0x513e31 },
  },
  {
    id: 'house_plains_a', name: '平原猫屋', areaId: 'plains', regionId: 'plains', side: 1, buildingZ: 86,
    doorX: 0, doorZ: null,
    colors: { door: 0x6a5638, frame: 0xdcc490, awning: 0x9b8a5f, rug: 0xa4875b, floor: 0x8a7555, wall: 0xe3d1aa, trim: 0x61513c },
  },
  {
    id: 'house_park_a', name: '林间猫屋', areaId: 'park', regionId: 'park', side: -1, buildingZ: 96,
    doorX: 0, doorZ: null,
    colors: { door: 0x3f5c4a, frame: 0xcdd09a, awning: 0x6c8d63, rug: 0x7b6e4a, floor: 0x7b6850, wall: 0xd6d1b0, trim: 0x4d5a43 },
  },
  {
    id: 'house_town_a', name: '居民区猫屋A', areaId: 'town', regionId: 'town', side: 1, buildingZ: 36,
    doorX: 0, doorZ: null,
    colors: { door: 0x5b4360, frame: 0xe0be8e, awning: 0xb37455, rug: 0x9f6a5a, floor: 0x80664f, wall: 0xe5d3b8, trim: 0x5d4750 },
  },
  {
    id: 'house_town_b', name: '居民区猫屋B', areaId: 'town', regionId: 'town', side: -1, buildingZ: 134,
    doorX: 0, doorZ: null,
    colors: { door: 0x4f5b72, frame: 0xdcc29a, awning: 0x8a6a7b, rug: 0x7f6a72, floor: 0x7c6752, wall: 0xe2d2ba, trim: 0x4d4a5b },
  },
];
const ROOF_DEFS = [];

const INTERIORS = HOUSES.map((house, index) => {
  house.interiorId = 'interior_' + house.id;
  return {
    id: house.interiorId,
    houseId: house.id,
    originX: 600 + index * 260,
    originZ: -600,
    halfWidth: 9,
    halfDepth: 6.5,
    walkInset: 0.8,
    spawnX: 0,
    spawnZ: -3.2,
    nestX: -4.9,
    nestZ: -2.6,
  };
});

// 模块 9：室内隐藏道具的候选落点（室内本地坐标，避开出生点）。
const HOUSE_HIDDEN_ITEM_SPOTS = [
  { x: -7.2, z: -4.6 },
  { x: 7.2, z: -4.4 },
  { x: -2.6, z: 4.9 },
  { x: 6.8, z: 0.2 },
  { x: 0.6, z: 4.6 },
  { x: -7.0, z: 1.8 },
];

const PLAYER_PALETTE = {
  name: '老吴', body: '#F2A346', dark: '#C9752B', light: '#FFD18C', belly: '#FFE4BE',
  ear: '#F4A2A2', eye: '#7CAB63', nose: '#D77773', collar: '#D94B3D', pattern: 'tabby',
};

const ROSTER = [
  { name: '黑豆', body: '#454958', dark: '#2C303B', belly: '#9096A8', ear: '#D88A9D', eye: '#FFD166', nose: '#E5A3AA', collar: '#F2C14E', pattern: 'tabby' },
  { name: '雪球', body: '#F4EFE6', dark: '#CEC5B7', belly: '#FFFFFF', ear: '#F2B4C1', eye: '#6AB0E8', nose: '#E8A0A8', collar: '#6C8FE8', pattern: 'tabby' },
  { name: '灰灰', body: '#8E97A6', dark: '#69717F', belly: '#D7DBE1', ear: '#E4A6B2', eye: '#FFD166', nose: '#D9949D', collar: '#F08A65', pattern: 'tabby' },
  { name: '奶茶', body: '#D6AF88', dark: '#B18660', belly: '#FFF0DB', ear: '#EBAEB8', eye: '#6FBF8B', nose: '#C98F83', collar: '#A96E4B', pattern: 'tabby' },
  { name: '三花', body: '#F3E7D5', dark: '#6F665D', belly: '#FFFDF8', ear: '#F0B2BE', eye: '#E8B84A', nose: '#E39AA1', collar: '#E85D75', pattern: 'calico', patchA: '#4A4650', patchB: '#D98A4A' },
  { name: '蓝莓', body: '#7483B2', dark: '#52608C', belly: '#C5CDEB', ear: '#DCA7BC', eye: '#F6E27A', nose: '#D69BA6', collar: '#F4D35E', pattern: 'tabby' },
  { name: '可可', body: '#7C5341', dark: '#593829', belly: '#D8B59F', ear: '#D9A3A4', eye: '#8FD3B6', nose: '#B9827A', collar: '#4ECDC4', pattern: 'tabby' },
  { name: '汤圆', body: '#F1E0B9', dark: '#CFB88A', belly: '#FFFBF0', ear: '#F3AEB7', eye: '#7F9E6A', nose: '#D9989A', collar: '#E36A6A', pattern: 'tabby' },
  { name: '布丁', body: '#E8C262', dark: '#C59C3F', belly: '#FFF3CE', ear: '#F1A6A6', eye: '#7A5C3E', nose: '#CC8B80', collar: '#2A9D8F', pattern: 'tabby' },
  { name: '云朵', body: '#D7E1EA', dark: '#ADBCCB', belly: '#FFFFFF', ear: '#EAB8C5', eye: '#5B8E7D', nose: '#D7AAB3', collar: '#F28482', pattern: 'tabby' },
  { name: '芝麻', body: '#4E4845', dark: '#35302D', belly: '#A18F84', ear: '#C9949A', eye: '#F7B267', nose: '#C78A8A', collar: '#F25F5C', pattern: 'tabby' },
  { name: '年糕', body: '#E8BEB5', dark: '#C7978F', belly: '#FFF1ED', ear: '#F0A0AA', eye: '#4F9D8D', nose: '#CF7F86', collar: '#7B6BC9', pattern: 'tabby' },
];

// 模块 1：猫性格/派系。数值均为相对普通猫的小幅修正，按需调整。
const CAT_PERSONALITY_DEFS = [
  {
    id: 'timid', name: '胆小', icon: '胆', weight: 1,
    attackChance: -0.06, blockChance: -0.06, duelRate: 1,
    foodSeekRadius: 0, foodSeekSpeed: 0,
  },
  {
    id: 'aggressive', name: '好斗', icon: '斗', weight: 1,
    attackChance: 0.07, blockChance: 0, duelRate: 1,
    foodSeekRadius: 0, foodSeekSpeed: 0,
  },
  {
    id: 'glutton', name: '贪吃', icon: '吃', weight: 1,
    attackChance: 0, blockChance: -0.05, duelRate: 1,
    foodSeekRadius: 8, foodSeekSpeed: 0.55,
  },
  {
    id: 'lazy', name: '懒散', icon: '懒', weight: 1,
    attackChance: 0, blockChance: 0.06, duelRate: 0.92,
    foodSeekRadius: 0, foodSeekSpeed: 0,
  },
];
const CAT_PERSONALITY_BY_ID = {};
for (const personality of CAT_PERSONALITY_DEFS) CAT_PERSONALITY_BY_ID[personality.id] = personality;

// 模块 4：普通食物与特殊食物定义；效果时长/加成在 CONFIG。
const FOOD_TYPES = {
  normal: { name: '小鱼', icon: '鱼', special: false, lifetimeKey: 'foodLifetime' },
  fishJerky: { name: '鱼干', icon: '干', special: true, lifetimeKey: 'specialFoodLifetime', buffType: 'fishJerky' },
  catnip: { name: '猫薄荷', icon: '薄', special: true, lifetimeKey: 'specialFoodLifetime', buffType: 'catnip' },
  chocolate: { name: '巧克力', icon: '巧', special: true, deadly: true, lifetimeKey: 'specialFoodLifetime' },
};

// 模块 9：房屋隐藏道具池。
const HIDDEN_ITEM_DEFS = [
  { type: 'gum', name: '口香糖', icon: '糖', weight: 1 },
  { type: 'fishJerky', name: '鱼干', icon: '干', weight: 1 },
  { type: 'catnip', name: '猫薄荷', icon: '薄', weight: 1 },
];

// 模块 3：简单昼夜光照/雾色预设（天空颜色在 CSS 的 #game-shell.night）。
const DAY_NIGHT_PRESETS = {
  day: {
    hemiSky: 0xfff3df, hemiGround: 0x846b58, hemiIntensity: 0.72,
    sunColor: 0xfff0d2, sunIntensity: 0.52,
    fillColor: 0xffc98f, fillIntensity: 0.1,
    fogColor: 0xf2b783,
  },
  night: {
    hemiSky: 0xa9bcff, hemiGround: 0x27283e, hemiIntensity: 0.46,
    sunColor: 0x91a7dd, sunIntensity: 0.22,
    fillColor: 0x50608e, fillIntensity: 0.12,
    fogColor: 0x232a40,
  },
};

// Phase 4：四季循环。spawn 是叠加在地形权重与昼夜倍率上的季节修正。
const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];
const SEASON_DEFS = {
  spring: {
    id: 'spring', name: '春', fullName: '春天', className: 'season-spring',
    particles: 'petal', particleCount: 18,
    particleColors: ['#ffb8cd', '#ffd7e3', '#f79ab8'],
    foliageTint: 0xffffff, snow: false,
    spawn: { cats: 1, pedestrians: 1, foods: 1, trucks: 1, dogs: 1 },
    announce: '春天来了，气温回暖。',
  },
  summer: {
    id: 'summer', name: '夏', fullName: '夏天', className: 'season-summer',
    particles: 'mote', particleCount: 14,
    particleColors: ['#fff1a8', '#fff7cf', '#ffe28a'],
    foliageTint: 0xffffff, snow: false,
    spawn: { cats: 1.1, pedestrians: 1.1, foods: 0.95, trucks: 1, dogs: 1.05 },
    announce: '夏天来了，猫和路人更活跃。',
  },
  autumn: {
    id: 'autumn', name: '秋', fullName: '秋天', className: 'season-autumn',
    particles: 'leaf', particleCount: 22,
    particleColors: ['#d98134', '#e7a447', '#b85d32', '#f0c05f'],
    foliageTint: 0xffa64d, snow: false,
    spawn: { cats: 0.9, pedestrians: 0.85, foods: 1.2, trucks: 1, dogs: 0.95 },
    announce: '秋天来了，食物更充足，适合储备。',
  },
  winter: {
    id: 'winter', name: '冬', fullName: '冬天', className: 'season-winter',
    particles: 'snow', particleCount: 30,
    particleColors: ['#ffffff', '#e9f2ff', '#f7fbff'],
    foliageTint: 0x9aacbd, snow: true,
    spawn: { cats: 0.8, pedestrians: 0.65, foods: 0.7, trucks: 0.85, dogs: 1.15 },
    announce: '冬天来了，食物和路人变少，大狗更活跃。',
  },
};

const BUILDING_COLORS = [0xE3A987, 0xF0D1A6, 0xA8C4B6, 0xE4B7B1, 0xC9B8D8, 0xE8C88B, 0x9EBFD0, 0xD8B99B];
const AWNING_COLORS = [0xD86758, 0x4F9788, 0xE2A657, 0x7C8FBA, 0xCB7D77, 0x7F9B60, 0xE0C06B, 0x9A83B4];
const PED_SHIRT_COLORS = [0xE46F63, 0x4E9D8F, 0xF0B35A, 0x6B87C4, 0xB978B8, 0x72A86D, 0xE08A5A, 0x4B7A9E];
const PED_PANTS_COLORS = [0x3E4658, 0x5A4A42, 0x34495E, 0x4A4139, 0x2F4858, 0x564B63];
const PED_SKIN_COLORS = [0xF2C9A0, 0xE5B58A, 0xD9A273, 0xF6D3B3, 0xC88E66];
const PED_HAIR_COLORS = [0x3A2A24, 0x5A3A28, 0x2B2B33, 0x7A4E35, 0x8C8378];
const TRUCK_CAB_COLORS = [0xDD6652, 0x4E8D9C, 0xE3A84A, 0x6A7EBC, 0x8B6BA8];
const TRUCK_CARGO_COLORS = [0xF4EBDD, 0xE8E1D4, 0xD7E5E8, 0xF2DDB7];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInCubic = (t) => t * t * t;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dist2D(ax, az, bx, bz) {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}

function angleLerp(current, target, amount) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * clamp(amount, 0, 1);
}

function yawTo(fromX, fromZ, toX, toZ) {
  return Math.atan2(toX - fromX, toZ - fromZ);
}

function nowMs() {
  return performance.now();
}
