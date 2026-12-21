function getSkillStacks(id) {
  return (game.skillStacks && game.skillStacks[id]) || 0;
}

function getMaxHp() {
  const street = 1 + (getSkillStacks('streetKing') > 0 ? SKILL_TUNING.streetKingPercent : 0);
  return Math.round((CONFIG.maxHp * street + getSkillStacks('thickFur') * SKILL_TUNING.thickFurHp) * 100) / 100;
}

function getMaxStamina() {
  const street = 1 + (getSkillStacks('streetKing') > 0 ? SKILL_TUNING.streetKingPercent : 0);
  return Math.round(CONFIG.maxStamina * street * 100) / 100;
}

function getMoveSpeed() {
  const street = 1 + (getSkillStacks('streetKing') > 0 ? SKILL_TUNING.streetKingPercent : 0);
  const walk = 1 + getSkillStacks('catWalk') * SKILL_TUNING.catWalkSpeedBonus;
  return CONFIG.moveSpeed * street * walk;
}

function getStaminaDrainPerSecond() {
  const base = CONFIG.staminaDrainPerSecond * Math.max(0.05, Number(CONFIG.staminaDrainMultiplier) || 1);
  return base * Math.max(0.05, 1 - getSkillStacks('slowCost') * SKILL_TUNING.slowCostReduction);
}

function getStaminaRegenPerSecond() {
  const base = CONFIG.staminaRegenPerSecond * Math.max(0.05, Number(CONFIG.staminaRegenMultiplier) || 1);
  return base * (1 + getSkillStacks('staminaRecovery') * SKILL_TUNING.staminaRecoveryBonus);
}

function getGumCooldown() {
  return Math.max(0, CONFIG.gumCooldown - getSkillStacks('gumExpert') * SKILL_TUNING.gumExpertCooldownReduction);
}

function getHissRange() {
  return CONFIG.hissDistance * (1 + getSkillStacks('menace') * SKILL_TUNING.menaceRangeBonus);
}

function getHissCooldown() {
  const cooldown = CONFIG.hissCooldown *
    (1 - getSkillStacks('hissMaster') * SKILL_TUNING.hissMasterCooldownReduction) *
    (1 - getSkillStacks('menace') * SKILL_TUNING.menaceCooldownReduction);
  return Math.max(0.05, cooldown);
}

function getFoodStaminaHeal() {
  return CONFIG.foodHeal * (1 + getSkillStacks('goodAppetite') * SKILL_TUNING.goodAppetiteStamina);
}

function getFoodHpHeal() {
  return getSkillStacks('ironStomach') * SKILL_TUNING.ironStomachHp;
}

function canEatFoodNow(food) {
  const target = food || game.nearFood || null;
  if (target && isSpecialFood(target)) return true;
  const staminaRoom = game.stamina < getMaxStamina() - 0.5;
  const hpRoom = getFoodHpHeal() > 0 && game.hp < getMaxHp() - 0.001;
  return staminaRoom || hpRoom;
}

function tryStealPedFood() {
  if (game.mode !== 'playing' || game.location !== 'street' || !game.player) return false;
  if (isPlayerOnRoof()) return false;
  const stacks = getSkillStacks('stealFood');
  if (stacks <= 0 || game.stealCooldown > 0) return false;
  const ped = findNearestPedWithFoodInRange(SKILL_TUNING.stealFoodDistance);
  if (!ped) return false;
  const chance = clamp(SKILL_TUNING.stealFoodChance * stacks, 0, 0.95);
  if (game.rng() >= chance) {
    game.stealCooldown = Math.max(0.1, SKILL_TUNING.stealFoodAttemptCooldown);
    return false;
  }
  if (!removePedHeldFood(ped)) return false;
  const staminaHeal = getFoodStaminaHeal();
  const hpHeal = getFoodHpHeal();
  const beforeStamina = game.stamina;
  const beforeHp = game.hp;
  game.stamina = Math.min(getMaxStamina(), game.stamina + staminaHeal);
  game.hp = Math.min(getMaxHp(), game.hp + hpHeal);
  const gainedStamina = Math.round(game.stamina - beforeStamina);
  const gainedHp = Math.round((game.hp - beforeHp) * 10) / 10;
  const gains = [];
  if (gainedStamina > 0) gains.push('体力 +' + gainedStamina);
  if (gainedHp > 0) gains.push('生命 +' + gainedHp);
  game.stealCooldown = Math.max(0.1, SKILL_TUNING.stealFoodSuccessCooldown);
  game.mechanicStats.steals = (game.mechanicStats.steals || 0) + 1;
  showToast('偷吃成功：叼走了路人的食物' + (gains.length ? '，' + gains.join('，') : ''), 1.9);
  syncUI(true);
  return true;
}

function getPlayerBlockChance() {
  return clamp(CONFIG.playerBlockChance + getSkillStacks('hardBlock') * SKILL_TUNING.hardBlockChance, 0, 1);
}

function getDuelTapGain(duel) {
  let gain = CONFIG.duelTapGain * (1 + getSkillStacks('quickPaw') * SKILL_TUNING.quickPawTapGain);
  if (duel && duel.taps >= SKILL_TUNING.comboThreshold) {
    gain += CONFIG.duelTapGain * SKILL_TUNING.comboBonus * getSkillStacks('combo');
  }
  if (game.buffs.catnip > 0) gain *= 1 + CONFIG.catnipTapBonus;
  if (duel && Number.isFinite(duel.playerPowerMultiplier)) {
    gain *= Math.max(1, duel.playerPowerMultiplier);
  }
  return gain;
}

function getPlayerSpeedBuffMultiplier() {
  return game.buffs.fishJerky > 0 ? 1 + CONFIG.fishJerkySpeedBonus : 1;
}

function getActiveBuffHintText() {
  const parts = [];
  if (game.buffs.fishJerky > 0) parts.push('鱼干 ' + game.buffs.fishJerky.toFixed(1) + 's');
  if (game.buffs.catnip > 0) parts.push('薄荷 ' + game.buffs.catnip.toFixed(1) + 's');
  return parts.join(' · ');
}

function applyTimedBuff(buffType) {
  if (buffType === 'fishJerky') {
    game.buffs.fishJerky = CONFIG.fishJerkyDuration;
    return '移动加速 ' + CONFIG.fishJerkyDuration + ' 秒';
  }
  if (buffType === 'catnip') {
    game.buffs.catnip = CONFIG.catnipDuration;
    return '狂点加成 ' + CONFIG.catnipDuration + ' 秒';
  }
  return '';
}

function updateTimedBuffs(dt) {
  game.buffs.fishJerky = Math.max(0, game.buffs.fishJerky - dt);
  game.buffs.catnip = Math.max(0, game.buffs.catnip - dt);
}

function getTruckSpeedForLevel(level) {
  const lv = clamp(Number.isFinite(level) ? level : CONFIG.truckLevelMin, CONFIG.truckLevelMin, CONFIG.truckLevelMax);
  return CONFIG.truckSpeed * (1 + Math.max(0, lv - CONFIG.truckLevelMin) * CONFIG.truckLevelSpeedBonus);
}

function getTruckCollisionScale(truck) {
  const lv = truck && Number.isFinite(truck.level) ? truck.level : CONFIG.truckLevelMin;
  const levelScale = 1 + Math.max(0, lv - CONFIG.truckLevelMin) * CONFIG.truckLevelCollisionBonus;
  const stealthScale = Math.max(0.2, 1 - getSkillStacks('stealth') * SKILL_TUNING.stealthCollisionReduction);
  return levelScale * stealthScale;
}

function isCounterTruckUnlocked() {
  return game.level >= CONFIG.counterTruckUnlockLevel || getSkillStacks('truckHunter') > 0;
}

function getCounterTruckChance() {
  return getSkillStacks('truckHunter') > 0 ? CONFIG.counterTruckHunterChance : CONFIG.counterTruckBaseChance;
}

function getCounterTruckStatus() {
  if (!isCounterTruckUnlocked()) return { unlocked: false, ready: false, text: '未解锁' };
  if (game.counterCooldown > 0) return { unlocked: true, ready: false, text: '冷却 ' + game.counterCooldown.toFixed(1) + 's' };
  return { unlocked: true, ready: true, text: '就绪' };
}

function shuffleInPlace(array, rng) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = array[i];
    array[i] = array[j];
    array[j] = tmp;
  }
  return array;
}

function reorderOfferToAvoidAdjacent(cards) {
  if (cards.length !== 3) return cards;
  if (cards[0].id === cards[1].id && cards[1].id !== cards[2].id) return [cards[0], cards[2], cards[1]];
  if (cards[1].id === cards[2].id && cards[0].id !== cards[1].id) return [cards[1], cards[0], cards[2]];
  return cards;
}

function rollSkillChoices() {
  const available = SKILL_DEFS.filter((skill) => getSkillStacks(skill.id) < skill.maxStacks);
  if (available.length === 0) return [];
  let choices = [];
  for (let attempt = 0; attempt < 6; attempt++) {
    const pool = shuffleInPlace(available.slice(), game.rng);
    choices = pool.slice(0, Math.min(3, pool.length));
    if (choices.length < 3) {
      const stackables = available.filter((skill) => skill.maxStacks > 1);
      if (stackables.length === 0) break;
      while (choices.length < 3) {
        let candidates = stackables;
        if (choices.length > 0) {
          const lastId = choices[choices.length - 1].id;
          const notSame = stackables.filter((skill) => skill.id !== lastId);
          if (notSame.length > 0) candidates = notSame;
        }
        choices.push(candidates[Math.floor(game.rng() * candidates.length)]);
      }
    }
    choices = reorderOfferToAvoidAdjacent(choices);
    const key = choices.map((skill) => skill.id).sort().join('|');
    if (key !== game.lastSkillOfferKey || available.length <= 3) break;
  }
  game.lastSkillOfferKey = choices.map((skill) => skill.id).sort().join('|');
  return choices;
}

function applySkill(skillId) {
  const def = SKILL_BY_ID[skillId];
  if (!def) return false;
  const stacks = getSkillStacks(skillId);
  if (stacks >= def.maxStacks) return false;
  const oldMaxHp = getMaxHp();
  const oldMaxStamina = getMaxStamina();
  game.skillStacks[skillId] = stacks + 1;
  const typeDef = SKILL_TYPE_DEFS[def.type];
  if (typeDef && typeDef.attr && game.attributes) {
    game.attributes[typeDef.attr] = (Number(game.attributes[typeDef.attr]) || 0) + 1;
    recalculatePlayerCombatType();
  }
  const newMaxHp = getMaxHp();
  const newMaxStamina = getMaxStamina();
  if (skillId === 'thickFur') {
    game.hp = Math.min(newMaxHp, game.hp + SKILL_TUNING.thickFurHp);
  } else if (skillId === 'streetKing') {
    game.hp = Math.min(newMaxHp, game.hp + Math.max(0, newMaxHp - oldMaxHp));
    game.stamina = Math.min(newMaxStamina, game.stamina + Math.max(0, newMaxStamina - oldMaxStamina));
  } else if (skillId === 'pancakeResist') {
    game.pancakeResistUsed = false;
  }
  game.hp = clamp(game.hp, 0, getMaxHp());
  game.stamina = clamp(game.stamina, 0, getMaxStamina());
  if (skillId === 'nightOwl') applyDayNightEnvironment();
  syncUI(true);
  return true;
}

function chooseSkill(skillId) {
  if (game.mode !== 'levelup' || !game.upgrade || game.upgrade.selected) return false;
  if (!game.upgrade.choices.some((skill) => skill.id === skillId)) return false;
  game.upgrade.selected = true;
  if (!applySkill(skillId)) {
    game.upgrade.selected = false;
    return false;
  }
  game.pendingLevelUps = Math.max(0, game.pendingLevelUps - 1);
  if (game.pendingLevelUps > 0) {
    const nextChoices = rollSkillChoices();
    if (nextChoices.length === 0) {
      game.pendingLevelUps = 0;
      game.upgrade = null;
      setMode('playing');
      showToast('所有技能都已达到上限，老吴继续前进', 1.8);
      return true;
    }
    setUpgradeStep(nextChoices);
    refreshUI(true);
    syncUI(true);
  } else {
    game.upgrade = null;
    setMode('playing');
  }
  return true;
}

function getPlayerProgress() {
  const maxLevel = Math.max(1, Math.floor(CONFIG.playerMaxLevel));
  const level = clamp(Math.floor(game.level) || 1, 1, maxLevel);
  const maxed = level >= maxLevel;
  const needed = xpToNextLevel(level);
  const xp = maxed ? needed : clamp(game.xp, 0, needed);
  return {
    level,
    maxLevel,
    maxed,
    needed,
    xp,
    ratio: needed > 0 ? clamp(xp / needed, 0, 1) : 1,
  };
}

function maybeOpenLevelUp() {
  if (game.mode !== 'playing' || game.upgrade || !(game.pendingLevelUps > 0)) return false;
  const choices = rollSkillChoices();
  if (choices.length === 0) {
    game.pendingLevelUps = 0;
    game.upgrade = null;
    showToast('所有技能都已达到上限，老吴继续前进', 1.8);
    syncUI(true);
    return false;
  }
  clearInputState();
  game.mode = 'levelup';
  game.modeTime = 0;
  setUpgradeStep(choices);
  refreshUI(true);
  syncUI(true);
  return true;
}

function setUpgradeStep(forcedChoices) {
  const pending = Math.max(0, Math.floor(game.pendingLevelUps));
  const from = Math.max(1, game.level - pending);
  const to = Math.min(CONFIG.playerMaxLevel, from + 1);
  game.upgrade = {
    fromLevel: from,
    toLevel: to,
    choices: Array.isArray(forcedChoices) ? forcedChoices : rollSkillChoices(),
    selected: false,
  };
}

function gainXp(amount) {
  const value = Math.max(0, Number(amount) || 0);
  if (!(value > 0)) return 0;
  let gained = 0;
  if (game.level < CONFIG.playerMaxLevel) {
    game.xp += value;
    while (game.level < CONFIG.playerMaxLevel) {
      const need = xpToNextLevel(game.level);
      if (game.xp < need) break;
      game.xp -= need;
      game.level += 1;
      game.pendingLevelUps += 1;
      gained += 1;
    }
    if (game.level >= CONFIG.playerMaxLevel) game.xp = 0;
  } else {
    game.xp = 0;
  }
  recordLevelProgress();
  syncUI(true);
  maybeOpenLevelUp();
  return gained;
}

function awardCatDefeatXp(cat) {
  if (!cat || cat.xpGranted) return 0;
  cat.xpGranted = true;
  recordCatDefeat();
  const amount = Number.isFinite(cat.xpReward) ? cat.xpReward : xpForCat(cat.level);
  if (cat.isBoss) grantBossReward(cat);
  if (amount > 0) {
    spawnXpFloater(amount, cat.x, cat.z);
    gainXp(amount);
  }
  return amount;
}

function grantBossReward(cat) {
  if (!cat || !cat.isBoss || cat.bossRewardGranted) return false;
  cat.bossRewardGranted = true;
  const state = game.regionBosses && cat.bossRegionId ? game.regionBosses[cat.bossRegionId] : null;
  if (state) state.defeated = true;
  const gumGain = Math.max(0, Math.floor(Number(CONFIG.bossRewardGum) || 0));
  const hpBefore = game.hp;
  const hpCap = getMaxHp();
  if (gumGain > 0) game.gum += gumGain;
  const hpGain = Math.min(Math.max(0, hpCap - hpBefore), Math.max(0, Number(CONFIG.bossRewardHp) || 0));
  if (hpGain > 0) game.hp = Math.min(hpCap, game.hp + hpGain);
  const rewards = [];
  if (gumGain > 0) rewards.push('口香糖 +' + gumGain);
  if (hpGain > 0) rewards.push('生命 +' + hpGain.toFixed(0));
  showToast('Boss 击败！额外奖励：' + (rewards.length ? rewards.join('、') : '已领取'), 2.4);
  return true;
}

