// ============================================================
// 口香糖、哈气、吃食物、体力
// ============================================================
function getSpeedFactor() {
  if (game.stamina >= CONFIG.lowStaminaThreshold) return 1;
  return lerp(CONFIG.lowStaminaSpeedFactor, 1, clamp(game.stamina / CONFIG.lowStaminaThreshold, 0, 1));
}

function updateSkillTimers(dt) {
  if (game.revengeTimer > 0) game.revengeTimer = Math.max(0, game.revengeTimer - dt);
  if (game.nineLivesCooldown > 0) game.nineLivesCooldown = Math.max(0, game.nineLivesCooldown - dt);
  if (game.counterCooldown > 0) game.counterCooldown = Math.max(0, game.counterCooldown - dt);
  if (game.playDeadCooldown > 0) game.playDeadCooldown = Math.max(0, game.playDeadCooldown - dt);
  if (game.stealCooldown > 0) game.stealCooldown = Math.max(0, game.stealCooldown - dt);
}

function findNearestPedInRange(maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const ped of game.peds) {
    if (ped.state !== 'walking') continue;
    const d = dist2D(game.player.x, game.player.z, ped.x, ped.z);
    if (d < bestDist) {
      best = ped;
      bestDist = d;
    }
  }
  return best;
}

function findNearestPedWithFoodInRange(maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const ped of game.peds) {
    if (ped.state !== 'walking' || ped.heldFood === false) continue;
    const d = dist2D(game.player.x, game.player.z, ped.x, ped.z);
    if (d < bestDist) {
      best = ped;
      bestDist = d;
    }
  }
  return best;
}

function findNearestFoodInRange(maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const food of game.foods) {
    const d = dist2D(game.player.x, game.player.z, food.x, food.z);
    if (d < bestDist) {
      best = food;
      bestDist = d;
    }
  }
  return best;
}

function useGum() {
  if (game.mode !== 'playing') return false;
  if (game.hp >= getMaxHp() - 0.000001) {
    showToast('生命已满，不用嚼口香糖');
    return false;
  }
  if (game.gum <= 0) {
    showToast('口香糖用完了');
    return false;
  }
  if (game.gumCooldown > 0) {
    showToast('口香糖冷却中 ' + game.gumCooldown.toFixed(1) + ' 秒');
    return false;
  }
  game.hp = Math.min(getMaxHp(), game.hp + CONFIG.gumHeal);
  game.gum -= 1;
  game.gumCooldown = getGumCooldown();
  setNetworkAction('gum', 0.8);
  showToast('嚼口香糖：生命 +' + CONFIG.gumHeal);
  syncUI(true);
  return true;
}

function pickPedReaction() {
  const weights = CONFIG.pedReactionWeights || {};
  const defs = PED_REACTION_DEFS;
  let total = 0;
  for (const def of defs) total += Math.max(0, Number(weights[def.id]) || 0);
  if (total <= 0) return defs[0];
  let roll = game.rng() * total;
  for (const def of defs) {
    const weight = Math.max(0, Number(weights[def.id]) || 0);
    if (roll < weight) return def;
    roll -= weight;
  }
  return defs[defs.length - 1];
}

function startPedFlee(ped, fromX, fromZ) {
  if (!ped) return;
  ped.state = 'fleeing';
  ped.fleeTimer = CONFIG.pedFleeDuration;
  let dx = ped.x - fromX;
  let dz = ped.z - fromZ;
  let len = Math.sqrt(dx * dx + dz * dz);
  if (len < 0.001) {
    dx = ped.side || 1;
    dz = ped.dirZ || 1;
    len = Math.sqrt(dx * dx + dz * dz);
  }
  ped.fleeDirX = dx / len;
  ped.fleeDirZ = dz / len;
  ped.targetYaw = Math.atan2(ped.fleeDirX, ped.fleeDirZ);
}

function applyPedHissReaction(ped) {
  const reactionDef = pickPedReaction();
  const reaction = reactionDef.id;
  ped.reaction = reaction;
  const hasHeldFood = ped.heldFood !== false;
  if (reaction === 'flee') {
    startPedFlee(ped, game.player.x, game.player.z);
    const extraFoods = getSkillStacks('greedy') * SKILL_TUNING.greedyExtraFood;
    const foodTotal = hasHeldFood ? 1 + extraFoods : 0;
    if (hasHeldFood) removePedHeldFood(ped);
    for (let i = 0; i < foodTotal; i++) {
      const angle = (i / Math.max(1, foodTotal)) * TAU + 0.4;
      const radius = i === 0 ? 0 : 0.62;
      dropFoodAt(
        clamp(ped.x + Math.cos(angle) * radius, BOUNDS.minX, BOUNDS.maxX),
        clamp(ped.z + Math.sin(angle) * radius, BOUNDS.minZ, BOUNDS.maxZ),
        'ped'
      );
    }
    return { reaction, hasHeldFood, foodTotal };
  }
  if (reaction === 'argue') {
    ped.state = 'arguing';
    ped.argueTimer = Math.max(0.1, Number(CONFIG.pedArgueSeconds) || 0.85);
    ped.targetYaw = yawTo(ped.x, ped.z, game.player.x, game.player.z);
    return { reaction, hasHeldFood, foodTotal: 0 };
  }
  if (reaction === 'photo') {
    ped.state = 'photo';
    ped.photoTimer = Math.max(0.1, Number(CONFIG.pedPhotoSeconds) || 1.4);
    ped.targetYaw = yawTo(ped.x, ped.z, game.player.x, game.player.z);
    return { reaction, hasHeldFood, foodTotal: 0 };
  }
  ped.state = 'shocked';
  ped.shockTimer = Math.max(0.1, Number(CONFIG.pedShockSeconds) || 1.1);
  ped.targetYaw = yawTo(ped.x, ped.z, game.player.x, game.player.z);
  if (hasHeldFood) {
    const type = ped.heldFoodType || 'normal';
    removePedHeldFood(ped);
    spawnFood({ x: ped.x, z: ped.z, type, source: 'ped' });
  }
  return { reaction, hasHeldFood, foodTotal: hasHeldFood ? 1 : 0 };
}

function tryHiss() {
  if (game.mode !== 'playing') return false;
  if (game.hissCooldown > 0) {
    showToast('哈气冷却中 ' + game.hissCooldown.toFixed(1) + ' 秒');
    return false;
  }
  const onRoof = isPlayerOnRoof();
  const target = onRoof ? null : findNearestPedInRange(getHissRange());
  const catTarget = onRoof ? null : findNearestIdleCatInRange(getHissRange());
  const dogTarget = onRoof ? null : findNearestDogInRange(getHissRange());
  const ambient = !target && !catTarget && !dogTarget;
  const baseCooldown = getHissCooldown();
  game.hissCooldown = catTarget
    ? Math.max(baseCooldown, Number(CONFIG.hissForceFightCooldown) || 3.0)
    : (ambient
      ? Math.max(baseCooldown, Number(CONFIG.hissAmbientCooldown) || 1.75)
      : baseCooldown);
  if (!onRoof) spawnHissRing(game.player.x, game.player.z);
  spawnHissBubble();
  setNetworkAction('hiss', 0.9);
  if (playHissHa()) game.hissSoundPlays = (game.hissSoundPlays || 0) + 1;
  if (dogTarget) {
    scareDog(dogTarget);
    unlockAchievement('dogDefeated');
  }
  const outcome = target ? applyPedHissReaction(target) : null;
  if (catTarget) {
    const started = startEncounter(catTarget);
    if (started) {
      showToast('哈气！附近猫被激怒，强制开战', 1.4);
      return true;
    }
  }
  if (outcome) {
    const suffix = dogTarget ? '；大狗也被吓退了' : '';
    if (outcome.reaction === 'argue') {
      showToast('哈气！路人骂骂咧咧追了两步，没有掉食物' + suffix);
    } else if (outcome.reaction === 'photo') {
      showToast('哈气！路人掏出手机拍照，没有掉食物' + suffix);
    } else if (outcome.reaction === 'dropFood') {
      showToast((outcome.hasHeldFood
        ? '哈气！路人吓得把手里的食物丢在地上'
        : '哈气！路人吓得手一抖，但手里已经没有食物了') + suffix);
    } else {
      showToast(outcome.hasHeldFood
        ? '哈气！路人被吓跑，掉下了' + outcome.foodTotal + '份食物' + suffix
        : '哈气！路人被吓跑，但手里已经没有食物了' + suffix);
    }
    syncUI(true);
    return true;
  }
  if (dogTarget) {
    showToast('哈气！大狗被吓退了');
    syncUI(true);
    return true;
  }
  showToast(catTarget ? '哈气！附近猫被激怒' : '哈气！', 0.8);
  syncUI(true);
  return true;
}

function tryEat() {
  if (game.mode !== 'playing') return false;
  if (isPlayerOnRoof()) {
    showToast('屋顶上够不到地面食物', 1.2);
    return false;
  }
  const food = findNearestFoodInRange(CONFIG.foodEatDistance);
  if (!food) {
    showToast('附近没有食物');
    return false;
  }
  const staminaHeal = getFoodStaminaHeal();
  const hpHeal = getFoodHpHeal();
  const foodType = getFoodTypeDef(food);
  if (foodType.deadly) {
    removeFood(food);
    worldConsumeEntity('food', food.eid);
    game.hp = 0;
    endGame('chocolate');
    unlockAchievement('chocolateDeath');
    return true;
  }
  const canGetStamina = game.stamina < getMaxStamina() - 0.5;
  const canGetHp = hpHeal > 0 && game.hp < getMaxHp() - 0.001;
  const canGetBuff = !!foodType.buffType;
  if (!canGetStamina && !canGetHp && !canGetBuff) {
    showToast('体力已满，先把食物留着吧');
    return false;
  }
  const before = game.stamina;
  const beforeHp = game.hp;
  game.stamina = Math.min(getMaxStamina(), game.stamina + staminaHeal);
  game.hp = Math.min(getMaxHp(), game.hp + hpHeal);
  const gained = Math.round(game.stamina - before);
  const gainedHp = Math.round((game.hp - beforeHp) * 10) / 10;
  removeFood(food);
  worldConsumeEntity('food', food.eid);
  if (typeof playEatSfx === 'function') playEatSfx();
  const gains = [];
  if (gained > 0) gains.push('体力 +' + gained);
  if (hpHeal > 0 && gainedHp > 0) gains.push('生命 +' + gainedHp);
  if (canGetBuff) {
    const buffText = applyTimedBuff(foodType.buffType);
    if (buffText) gains.push(buffText);
  }
  setNetworkAction('eat', 0.8);
  showToast('吃掉' + foodType.name + '：' + (gains.length > 0 ? gains.join('，') : '填了填肚子'));
  syncUI(true);
  return true;
}
