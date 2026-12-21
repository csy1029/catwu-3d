// ============================================================
// 第一阶段：猫等级、经验与玩家升级
// ============================================================
function normalizeCatLevel(value, allowBoss) {
  const raw = typeof value === 'number' ? value : (value && value.level);
  const level = Number.isFinite(raw) ? Math.round(raw) : 1;
  const min = allowBoss ? Math.max(1, Number(CONFIG.bossLevelMin) || 9) : CONFIG.catLevelMin;
  const max = allowBoss ? Math.max(min, Number(CONFIG.bossLevelMax) || 12) : CONFIG.catLevelMax;
  return clamp(level, min, max);
}

function pickCatLevel() {
  const min = Math.round(CONFIG.catLevelMin);
  const max = Math.round(CONFIG.catLevelMax);
  const weights = getDayNightPhase() === 'night'
    ? CONFIG.nightCatLevelWeights
    : CONFIG.dayCatLevelWeights;
  if (!Array.isArray(weights)) {
    return clamp(min + Math.floor(game.rng() * (max - min + 1)), CONFIG.catLevelMin, CONFIG.catLevelMax);
  }
  let total = 0;
  for (let level = min; level <= max; level++) {
    total += Math.max(0, Number(weights[level - min]) || 0);
  }
  if (!(total > 0)) {
    return clamp(min + Math.floor(game.rng() * (max - min + 1)), CONFIG.catLevelMin, CONFIG.catLevelMax);
  }
  let roll = game.rng() * total;
  for (let level = min; level <= max; level++) {
    roll -= Math.max(0, Number(weights[level - min]) || 0);
    if (roll < 0) return clamp(level, CONFIG.catLevelMin, CONFIG.catLevelMax);
  }
  return clamp(max, CONFIG.catLevelMin, CONFIG.catLevelMax);
}

function pickTruckLevel() {
  const min = Math.round(CONFIG.truckLevelMin);
  const max = Math.round(CONFIG.truckLevelMax);
  return clamp(min + Math.floor(game.rng() * (max - min + 1)), min, max);
}

function xpForCat(level) {
  const normalized = normalizeCatLevel(level);
  const table = CONFIG.catXpByLevel;
  return table && table[normalized] != null ? table[normalized] : 0;
}

function xpToNextLevel(level) {
  const normalized = Math.max(1, Math.floor(Number(level) || 1));
  return CONFIG.playerXpBase + (normalized - 1) * CONFIG.playerXpStep;
}

function normalizeCatPersonality(value) {
  if (value === null) return null;
  if (typeof value === 'string') return CAT_PERSONALITY_BY_ID[value] || null;
  if (value && typeof value === 'object') return CAT_PERSONALITY_BY_ID[value.id] || null;
  return null;
}

function pickCatPersonality() {
  const defs = CAT_PERSONALITY_DEFS;
  let total = 0;
  for (const def of defs) total += Math.max(0, Number(def.weight) || 0);
  if (!(total > 0)) return defs[0] || null;
  let roll = game.rng() * total;
  for (const def of defs) {
    roll -= Math.max(0, Number(def.weight) || 0);
    if (roll < 0) return def;
  }
  return defs[defs.length - 1] || null;
}

function getCatPersonality(catOrLevel) {
  if (!catOrLevel || typeof catOrLevel !== 'object') return null;
  return catOrLevel.personality || null;
}

function catLabelText(name, level, personality, combatType, isBoss) {
  const normalized = normalizeCatLevel(level, isBoss);
  const icon = personality && personality.icon ? personality.icon + ' ' : '';
  const bossPrefix = isBoss ? '★ ' : '';
  const typeId = normalizeCombatTypeValue(combatType) || 'balanced';
  const typeDef = COMBAT_TYPE_DEFS[typeId] || COMBAT_TYPE_DEFS.balanced;
  return bossPrefix + icon + name + ' Lv.' + normalized + '·' + typeDef.icon;
}

function catLabel(cat) {
  if (!cat) return '对手';
  return catLabelText(cat.name, cat.level, cat.personality, cat.combatType, cat.isBoss);
}

function getCatStatLevel(catOrLevel) {
  const isBoss = !!(catOrLevel && typeof catOrLevel === 'object' && catOrLevel.isBoss);
  return normalizeCatLevel(catOrLevel, isBoss);
}

function getCatAttackChance(catOrLevel) {
  const level = getCatStatLevel(catOrLevel);
  const base = CONFIG.aiAttackChance + (level - 1) * CONFIG.catLevelAiAttackBonus;
  const personality = getCatPersonality(catOrLevel);
  const shift = personality ? personality.attackChance || 0 : 0;
  return clamp(base + shift - getSkillStacks('intimidation') * SKILL_TUNING.intimidationAttackChanceReduction, 0, 1);
}

// 模块 8：同区域其他猫越多，猫选择攻击的概率略高；最高 +10%。
function getRegionCatDensityBonus(catOrRegionId) {
  let regionId = game.currentRegionId;
  let excludeId = null;
  if (catOrRegionId && typeof catOrRegionId === 'object') {
    if (Number.isFinite(catOrRegionId.z)) regionId = getRegionAtZ(catOrRegionId.z).id;
    excludeId = catOrRegionId.id;
  } else if (typeof catOrRegionId === 'string') {
    regionId = catOrRegionId;
  }
  let otherCats = 0;
  for (const cat of game.cats) {
    if (!cat || cat.state === 'removed') continue;
    if (excludeId != null && cat.id === excludeId) continue;
    if (!Number.isFinite(cat.z)) continue;
    if (getRegionAtZ(cat.z).id === regionId) otherCats += 1;
  }
  const step = Math.max(0, Number(CONFIG.regionCatDensityStep) || 0);
  const maxBonus = Math.max(0, Number(CONFIG.regionCatDensityMaxBonus) || 0);
  return Math.min(maxBonus, otherCats * step);
}

function getCatAttackChanceForEncounter(catOrLevel) {
  const base = getCatAttackChance(catOrLevel);
  if (!catOrLevel || typeof catOrLevel !== 'object') return base;
  return clamp(base + getRegionCatDensityBonus(catOrLevel), 0, 1);
}

function getCombatPowerMultiplier(attackerType, defenderType) {
  const attacker = normalizeCombatTypeValue(attackerType) || 'balanced';
  const defender = normalizeCombatTypeValue(defenderType) || 'balanced';
  const def = COMBAT_TYPE_DEFS[attacker];
  if (def && def.beats && def.beats === defender) {
    return 1 + Math.max(0, Number(CONFIG.typeCounterBonus) || 0);
  }
  return 1;
}

function getCombatTypeMatchup(playerType, catType) {
  const player = normalizeCombatTypeValue(playerType) || 'balanced';
  const cat = normalizeCombatTypeValue(catType) || 'balanced';
  const playerDef = COMBAT_TYPE_DEFS[player] || COMBAT_TYPE_DEFS.balanced;
  const catDef = COMBAT_TYPE_DEFS[cat] || COMBAT_TYPE_DEFS.balanced;
  const playerPower = getCombatPowerMultiplier(player, cat);
  const catPower = getCombatPowerMultiplier(cat, player);
  const bonusPercent = Math.round(Math.max(0, Number(CONFIG.typeCounterBonus) || 0) * 100);
  let text = '双方类型无克制';
  if (player === 'balanced' || cat === 'balanced') {
    text = '均衡型无克制';
  } else if (player === cat) {
    text = '双方同为' + playerDef.name + '，无克制';
  } else if (playerDef.beats === cat) {
    text = '你的' + playerDef.shortName + '克制' + catDef.shortName + '，战力 +' + bonusPercent + '%';
  } else if (catDef.beats === player) {
    text = '对手' + catDef.shortName + '克制你的' + playerDef.shortName + '，对手战力 +' + bonusPercent + '%';
  }
  return {
    playerType: player,
    catType: cat,
    playerPower,
    catPower,
    bonusPercent,
    text,
  };
}

function getTypeAdjustedBlockChance(baseChance, defenderPower, attackerPower) {
  const base = clamp(Number(baseChance) || 0, 0, 1);
  const defender = Math.max(1, Number(defenderPower) || 1);
  const attacker = Math.max(1, Number(attackerPower) || 1);
  const cap = clamp(Number(CONFIG.typeChanceCap) || 0.95, 0, 1);
  if (defender > 1.000001) return clamp(base * defender, 0, cap);
  if (attacker > 1.000001) {
    const attackSuccess = clamp((1 - base) * attacker, 0, cap);
    return clamp(1 - attackSuccess, 0, 1);
  }
  return base;
}

function getCatBlockChance(catOrLevel) {
  const level = getCatStatLevel(catOrLevel);
  const personality = getCatPersonality(catOrLevel);
  const shift = personality ? personality.blockChance || 0 : 0;
  return clamp(CONFIG.enemyBlockChance + (level - 1) * CONFIG.catLevelBlockBonus + shift, 0, 0.95);
}

function getCatDuelAiRate(catOrLevel) {
  const level = getCatStatLevel(catOrLevel);
  const personality = getCatPersonality(catOrLevel);
  const rate = personality && Number.isFinite(personality.duelRate) ? personality.duelRate : 1;
  return CONFIG.duelAiRate * (1 + (level - 1) * CONFIG.catLevelDuelRateBonus) * rate;
}

