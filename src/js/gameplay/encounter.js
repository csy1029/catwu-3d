// ============================================================
// 纯逻辑：AI 选择与四种遭遇结算
// ============================================================
function pickAIChoice(rng, catOrLevel) {
  const roll = typeof rng === 'function' ? rng() : Math.random();
  return roll < getCatAttackChanceForEncounter(catOrLevel) ? 'attack' : 'block';
}

function resolveChoices(playerChoice, aiChoice, rng, catOrLevel, modifiers) {
  if (!CHOICE_LABEL[playerChoice]) throw new RangeError('Unknown player choice: ' + playerChoice);
  if (!CHOICE_LABEL[aiChoice]) throw new RangeError('Unknown AI choice: ' + aiChoice);
  const roll = typeof rng === 'function' ? rng : Math.random;

  if (playerChoice === 'attack' && aiChoice === 'attack') {
    return { outcome: 'duel', damage: 0, score: 0, blocked: null };
  }
  if (playerChoice === 'attack' && aiChoice === 'block') {
    const modifier = modifiers && Number.isFinite(modifiers.catBlockChanceMultiplier)
      ? modifiers.catBlockChanceMultiplier
      : 1;
    const playerPower = modifiers && Number.isFinite(modifiers.playerPowerMultiplier)
      ? modifiers.playerPowerMultiplier
      : 1;
    const catPower = modifiers && Number.isFinite(modifiers.catPowerMultiplier)
      ? modifiers.catPowerMultiplier
      : 1;
    const baseBlock = clamp(getCatBlockChance(catOrLevel) * modifier, 0, 1);
    const blockChance = getTypeAdjustedBlockChance(baseBlock, catPower, playerPower);
    const blocked = roll() < blockChance;
    return blocked
      ? { outcome: 'enemyBlocked', damage: 0, score: 0, blocked: true }
      : { outcome: 'scared', damage: 0, score: 1, blocked: false };
  }
  if (playerChoice === 'block' && aiChoice === 'attack') {
    const playerPower = modifiers && Number.isFinite(modifiers.playerPowerMultiplier)
      ? modifiers.playerPowerMultiplier
      : 1;
    const catPower = modifiers && Number.isFinite(modifiers.catPowerMultiplier)
      ? modifiers.catPowerMultiplier
      : 1;
    const blockChance = getTypeAdjustedBlockChance(getPlayerBlockChance(), playerPower, catPower);
    const blocked = roll() < blockChance;
    return blocked
      ? { outcome: 'playerBlocked', damage: 0, score: 0, blocked: true }
      : { outcome: 'scratched', damage: 1, score: 0, blocked: false };
  }
  return { outcome: 'standoff', damage: 0, score: 0, blocked: null };
}

function encounterText(catName, playerChoice, aiChoice, result) {
  switch (result.outcome) {
    case 'duel':
      return '双方都选择了攻击，进入狂点对决！';
    case 'enemyBlocked':
      return catName + '防住了！双方对峙了一会儿，' + catName + '转身离开。';
    case 'scared':
      return catName + '没防住，被老吴吓跑了！得分 +1。';
    case 'playerBlocked':
      return '老吴稳稳防住了' + catName + '的攻击，' + catName + '离开了。';
    case 'scratched':
      return '没防住！老吴被' + catName + '挠了一下，生命 -1。';
    case 'standoff':
      return '两只猫互相盯着对方，对峙了一会儿后' + catName + '离开了。';
    default:
      return catName + '离开了。';
  }
}

function attemptEncounter(cat) {
  if (game.mode !== 'playing' || game.location !== 'street' || !cat || cat.state !== 'idle') return false;
  if (isPlayerOnRoof()) return false;
  if (game.clock < (cat.encounterReadyAt || 0)) return false;
  const chance = clamp(Number(CONFIG.encounterTriggerChance) || 0, 0, 1);
  if (chance < 1 && game.rng() >= chance) {
    cat.encounterReadyAt = game.clock + Math.max(0, Number(CONFIG.encounterMissCooldown) || 0);
    cat.targetYaw = yawTo(cat.x, cat.z, game.player.x, game.player.z) + Math.PI;
    return false;
  }
  return startEncounter(cat);
}

function startEncounter(cat) {
  if (game.mode !== 'playing' || game.location !== 'street' || !cat || cat.state !== 'idle') return false;
  if (isPlayerOnRoof()) return false;
  clearInputState();
  game.mode = 'encounter';
  game.modeTime = 0;
  game.player.moving = false;
  game.player.moveAmount = 0;
  game.nearPed = null;
  game.nearCat = null;
  game.nearFood = null;
  game.trucked = null;
  cat.state = 'encounter';
  if (typeof playInteractSfx === 'function') playInteractSfx();
  cat.targetYaw = yawTo(cat.x, cat.z, game.player.x, game.player.z);
  game.player.targetYaw = yawTo(game.player.x, game.player.z, cat.x, cat.z);
  const matchup = getCombatTypeMatchup(game.playerCombatType, cat.combatType);
  game.encounter = {
    cat,
    playerChoice: null,
    aiChoice: null,
    stage: 'choosing',
    timer: 0,
    outcome: null,
    text: '',
    damage: 0,
    scoreDelta: 0,
    blocked: null,
    catAttackChance: getCatAttackChanceForEncounter(cat),
    playerCombatType: matchup.playerType,
    catCombatType: matchup.catType,
    combatPower: { player: matchup.playerPower, cat: matchup.catPower },
    typeHint: matchup.text,
  };
  startCatGrapple(cat, CONFIG.catGrappleDuration);
  if (typeof playLaowu === 'function') playLaowu();
  refreshUI(true);
  syncUI(true);
  return true;
}

function chooseAction(choice) {
  if (game.mode !== 'encounter' || !game.encounter || game.encounter.stage !== 'choosing') return false;
  if (!CHOICE_LABEL[choice]) return false;
  const enc = game.encounter;
  const cat = enc.cat;
  const revengeArmed = choice === 'attack' && getSkillStacks('revenge') > 0 && game.revengeTimer > 0;
  const aiChoice = pickAIChoice(game.rng, cat);
  const modifiers = {
    catBlockChanceMultiplier: revengeArmed ? 1 - SKILL_TUNING.revengeBonus : 1,
    playerPowerMultiplier: enc.combatPower ? enc.combatPower.player : 1,
    catPowerMultiplier: enc.combatPower ? enc.combatPower.cat : 1,
  };
  const result = resolveChoices(choice, aiChoice, game.rng, cat, modifiers);

  enc.playerChoice = choice;
  enc.aiChoice = aiChoice;
  enc.outcome = result.outcome;
  enc.damage = result.damage;
  enc.scoreDelta = result.score;
  enc.blocked = result.blocked;
  enc.revengeArmed = revengeArmed;
  enc.text = encounterText(cat.name, choice, aiChoice, result);
  if (result.outcome === 'playerBlocked' && getSkillStacks('thickSkin') > 0) {
    enc.thickSkinBounce = true;
    enc.text = '厚脸皮反弹！' + cat.name + '被弹开，吓得直接逃跑了。';
  }
  if (revengeArmed) spawnSkillTriggerEffect('revengeStrike', cat.x, cat.z);
  if (revengeArmed) game.revengeTimer = 0;

  if (result.outcome === 'duel') {
    startDuel(cat);
    return true;
  }

  enc.stage = 'resolving';
  enc.timer = 0;
  if (result.score > 0) addScore(result.score);
  if (result.damage > 0) {
    applyDamage(result.damage);
    spawnCatClawFx(cat, game.player);
    applyHitFeedback(game.player, cat);
  }
  if (result.outcome === 'scared') {
    spawnCatClawFx(game.player, cat, { duration: 0.32 });
    applyHitFeedback(cat, game.player, { knockback: 0.24, duration: 0.3 });
  }
  if (result.outcome === 'scared' || result.outcome === 'playerBlocked') {
    awardCatDefeatXp(cat);
  }
  refreshUI(true);
  syncUI(true);
  return true;
}

function applyDamage(amount) {
  if (!(amount > 0)) return;
  resetCatStreak();
  const nextHp = game.hp - amount;
  let savedByNineLives = false;
  if (nextHp <= 0 && getSkillStacks('nineLives') > 0 && game.nineLivesCooldown <= 0) {
    game.hp = Math.min(getMaxHp(), 1);
    game.nineLivesCooldown = SKILL_TUNING.nineLivesCooldown;
    savedByNineLives = true;
  } else {
    game.hp = Math.max(0, nextHp);
  }
  if (getSkillStacks('revenge') > 0) game.revengeTimer = SKILL_TUNING.revengeDuration;
  if (game.player) game.player.hurtFlash = 0.35;
  if (savedByNineLives) {
    spawnSkillTriggerEffect('nineLives', game.player.x, game.player.z);
    showToast('九命发动！免疫致命伤害并回复 1 点生命', 2.2);
  }
  if (getSkillStacks('revenge') > 0 && game.player) {
    spawnSkillTriggerEffect('revengeReady', game.player.x, game.player.z);
  }
  syncUI(true);
}

function finishEncounter() {
  const enc = game.encounter;
  if (!enc) return;
  const cat = enc.cat;
  game.encounter = null;
  game.encounterCooldown = CONFIG.encounterCooldown;
  if (cat) {
    if (!cat.xpGranted) resetCatStreak();
    worldConsumeEntity('cat', cat.eid);
    removeCat(cat);
    game.catSpawnTimer = Math.min(game.catSpawnTimer, CONFIG.catRespawnDelay);
  }
  if (game.hp <= 0) {
    endGame('hp');
  } else {
    setMode('playing');
    game.encounterCooldown = CONFIG.encounterCooldown;
    maybeOpenLevelUp();
  }
}

function escapeEncounter() {
  if (game.mode !== 'encounter' || !game.encounter || game.encounter.stage !== 'choosing') return false;
  const enc = game.encounter;
  const cat = enc.cat;
  const player = game.player;
  const cost = Math.max(0, Number(CONFIG.escapeStaminaCost) || 0);
  const spent = Math.min(game.stamina, cost);
  game.stamina = Math.max(0, game.stamina - spent);
  if (cat) {
    cat.state = 'idle';
    cat.encounterReadyAt = game.clock + Math.max(0, Number(CONFIG.escapeCooldown) || 0);
    cat.targetYaw = yawTo(cat.x, cat.z, player.x, player.z) + Math.PI;
    const dx = player.x - cat.x;
    const dz = player.z - cat.z;
    const distance = Math.hypot(dx, dz);
    const back = Math.max(0, Number(CONFIG.escapeBackstep) || 0);
    if (back > 0) {
      const nx = distance > 0.001 ? dx / distance : 0;
      const nz = distance > 0.001 ? dz / distance : 1;
      const nextZ = clamp(player.z + nz * back, BOUNDS.minZ, BOUNDS.maxZ);
      const bounds = getPlayerStreetBoundsAt(nextZ);
      player.x = clamp(player.x + nx * back, bounds.minX, bounds.maxX);
      player.z = nextZ;
    }
  }
  resetCatStreak();
  game.encounter = null;
  game.encounterCooldown = CONFIG.encounterCooldown;
  updateCurrentRegionState();
  setMode('playing');
  showToast('逃跑成功' + (spent > 0 ? '，体力 -' + spent : ''), 1.4);
  return true;
}

function canPlayDeadAgainstCat(cat) {
  if (!cat) return false;
  return getSkillStacks('playDead') > 0 && cat.level > game.level;
}

function getPlayDeadCatTarget() {
  if (game.mode !== 'encounter' || !game.encounter) return null;
  const enc = game.encounter;
  if (enc.stage !== 'choosing') return null;
  return canPlayDeadAgainstCat(enc.cat) ? enc.cat : null;
}

function getPlayDeadDogTarget() {
  if (game.mode !== 'playing' || game.location !== 'street' || getSkillStacks('playDead') <= 0) return null;
  if (isPlayerOnRoof()) return null;
  const dog = game.nearDog || findNearestDogInRange(getHissRange());
  if (!dog) return null;
  return dog.state === 'alert' || dog.state === 'chase' ? dog : null;
}

function tryPlayDead(kind) {
  const source = kind || (game.mode === 'encounter' ? 'cat' : 'dog');
  if (getSkillStacks('playDead') <= 0) return false;
  if (game.playDeadCooldown > 0) {
    showToast('装死冷却中 ' + game.playDeadCooldown.toFixed(1) + ' 秒');
    return false;
  }
  if (source === 'cat') {
    const enc = game.encounter;
    const cat = getPlayDeadCatTarget();
    if (!cat || !enc) return false;
    game.playDeadCooldown = SKILL_TUNING.playDeadCooldown;
    setNetworkAction('playDead', 1.1);
    game.mechanicStats.playDeads = (game.mechanicStats.playDeads || 0) + 1;
    if (game.rng() < SKILL_TUNING.playDeadChance) {
      enc.stage = 'resolving';
      enc.timer = 0;
      enc.outcome = 'playDead';
      enc.playerChoice = 'playDead';
      enc.aiChoice = null;
      enc.damage = 0;
      enc.scoreDelta = 0;
      enc.blocked = null;
      enc.revengeArmed = false;
      enc.thickSkinBounce = false;
      enc.text = '老吴四脚一伸开始装死，' + cat.name + '以为没气了，转身离开了。';
      spawnSkillTriggerEffect('playDead', game.player.x, game.player.z);
      showToast('装死成功！' + cat.name + '离开了', 1.8);
      refreshUI(true);
      syncUI(true);
      return true;
    }
    showToast('装死失败！' + cat.name + '没有上当', 1.6);
    syncUI(true);
    return true;
  }
  const dog = getPlayDeadDogTarget();
  if (!dog) return false;
  game.playDeadCooldown = SKILL_TUNING.playDeadCooldown;
  setNetworkAction('playDead', 1.1);
  game.mechanicStats.playDeads = (game.mechanicStats.playDeads || 0) + 1;
  if (game.rng() < SKILL_TUNING.playDeadChance) {
    scareDog(dog);
    dog.ignoreUntil = Math.max(dog.ignoreUntil || 0, game.clock + 8);
    spawnSkillTriggerEffect('playDead', game.player.x, game.player.z);
    showToast('装死成功！大狗以为老吴没气了，转身走开', 1.9);
    unlockAchievement('dogDefeated');
  } else {
    showToast('装死失败！大狗没有上当', 1.6);
  }
  syncUI(true);
  return true;
}

function updatePlayDeadButton() {
  if (!els.btnPlayDead) return;
  const enc = game.mode === 'encounter' ? game.encounter : null;
  const cat = enc ? enc.cat : null;
  const eligible = !!enc && enc.stage === 'choosing' && canPlayDeadAgainstCat(cat);
  els.btnPlayDead.hidden = !eligible;
  if (!eligible) {
    els.btnPlayDead.disabled = true;
    return;
  }
  const cooling = game.playDeadCooldown > 0;
  els.btnPlayDead.disabled = cooling;
  els.btnPlayDead.textContent = cooling
    ? '装死冷却 ' + game.playDeadCooldown.toFixed(1) + 's'
    : (showTouchUI ? '装死' : '装死（E）');
  els.btnPlayDead.title = cooling
    ? '装死冷却中'
    : '装死：有概率让高等级猫离开';
  els.btnPlayDead.setAttribute('aria-label', els.btnPlayDead.textContent);
}

function updateEncounter(dt) {
  const enc = game.encounter;
  if (!enc) return;
  if (enc.stage === 'resolving') {
    enc.timer += dt;
    if (enc.timer >= CONFIG.encounterResolveDelay) finishEncounter();
  }
}
