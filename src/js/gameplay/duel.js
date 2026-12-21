// ============================================================
// 狂点对决
// ============================================================
function startDuel(cat) {
  if (!game.encounter) return;
  game.encounter.stage = 'duel';
  cat.state = 'duel';
  cat.targetYaw = yawTo(cat.x, cat.z, game.player.x, game.player.z);
  game.player.targetYaw = yawTo(game.player.x, game.player.z, cat.x, cat.z);
  const combatPower = game.encounter.combatPower || { player: 1, cat: 1 };
  game.duel = {
    cat,
    target: CONFIG.duelTarget,
    aiRate: getCatDuelAiRate(cat) * Math.max(1, combatPower.cat || 1),
    playerPowerMultiplier: Math.max(1, combatPower.player || 1),
    catPowerMultiplier: Math.max(1, combatPower.cat || 1),
    typeHint: game.encounter.typeHint || '',
    playerProgress: game.encounter && game.encounter.revengeArmed
      ? CONFIG.duelTarget * SKILL_TUNING.revengeBonus
      : 0,
    aiProgress: 0,
    taps: 0,
    phase: 'active',
    result: null,
    resultTimer: 0,
    text: '',
  };
  clearInputState();
  game.mode = 'duel';
  game.modeTime = 0;
  startCatGrapple(cat, Infinity);
  spawnFightDust(cat);
  if (typeof playLaowu === 'function') playLaowu();
  resetDuelUI(catLabel(cat));
  if (els.duelHeading) els.duelHeading.textContent = '双方都选了攻击！';
  refreshUI(true);
  updateDuelUI(true);
  syncUI(true);
}

function getDogDuelAiRate(dog) {
  const level = Math.max(1, Math.floor(Number(dog && dog.level) || 1));
  return CONFIG.duelAiRate * (1 + (level - 1) * CONFIG.catLevelDuelRateBonus);
}

function startDogDuel(dog) {
  if (!dog || !CONFIG.dogDuelEnabled) return false;
  clearInputState();
  dog.state = 'duel';
  if (typeof playLaowu === 'function') playLaowu();
  dog.targetYaw = yawTo(dog.x, dog.z, game.player.x, game.player.z);
  game.player.targetYaw = yawTo(game.player.x, game.player.z, dog.x, dog.z);
  game.duel = {
    isDog: true,
    dog,
    cat: null,
    opponentLabel: dog.label || ('大狗 Lv.' + (dog.level || 1)),
    target: CONFIG.duelTarget,
    aiRate: getDogDuelAiRate(dog),
    playerPowerMultiplier: 1,
    catPowerMultiplier: 1,
    typeHint: '',
    playerProgress: 0,
    aiProgress: 0,
    taps: 0,
    phase: 'active',
    result: null,
    resultTimer: 0,
    text: '',
  };
  game.mode = 'duel';
  game.modeTime = 0;
  game.player.moving = false;
  game.player.moveAmount = 0;
  resetDuelUI(game.duel.opponentLabel);
  if (els.duelHeading) els.duelHeading.textContent = '大狗扑上来了！';
  refreshUI(true);
  updateDuelUI(true);
  syncUI(true);
  return true;
}

function duelTap() {
  if (game.mode !== 'duel' || !game.duel || game.duel.phase !== 'active') return false;
  const duel = game.duel;
  const gain = getDuelTapGain(duel);
  duel.taps += 1;
  if (duel.taps % 3 === 0 && typeof playLaowu === 'function') playLaowu();
  duel.playerProgress = Math.min(duel.target, duel.playerProgress + gain);
  pulseMashButton();
  if (duel.playerProgress >= duel.target) {
    endDuel('win');
  } else {
    updateDuelUI(true);
  }
  return true;
}

function endDuel(result) {
  const duel = game.duel;
  if (!duel || duel.phase !== 'active') return;
  duel.phase = 'result';
  duel.result = result;
  duel.resultTimer = 0;
  if (duel.isDog) {
    const dog = duel.dog;
    if (result === 'win') {
      if (dog) {
        counterKillDog(dog);
        duel.dog = null;
      }
      duel.text = '老吴赢了！大狗被反杀了！';
    } else if (result === 'lose') {
      duel.text = '老吴输了，被大狗叼住了……';
    } else {
      duel.text = '平局！大狗退了半步，谁也没得手。';
    }
    refreshUI(true);
    updateDuelUI(true);
    syncUI(true);
    return;
  }
  const catName = duel.cat ? duel.cat.name : '对手';
  if (duel.cat) spawnFightDust(duel.cat, 0.5);
  if (result === 'win') {
    addScore(1);
    awardCatDefeatXp(duel.cat);
    spawnCatClawFx(game.player, duel.cat, { duration: 0.32 });
    applyHitFeedback(duel.cat, game.player, { knockback: 0.3, duration: 0.32 });
    const clawStacks = getSkillStacks('clawSharpening');
    if (clawStacks > 0) {
      const beforeStamina = game.stamina;
      game.stamina = Math.min(getMaxStamina(), game.stamina + clawStacks * SKILL_TUNING.clawSharpeningStamina);
      const restored = Math.round(game.stamina - beforeStamina);
      if (restored > 0) showToast('磨爪：体力 +' + restored);
    }
    duel.text = '老吴赢了！' + catName + '被吓跑了，得分 +1。';
  } else if (result === 'lose') {
    applyDamage(1);
    spawnCatClawFx(duel.cat, game.player, { duration: 0.36 });
    applyHitFeedback(game.player, duel.cat);
    duel.text = '老吴输了，被' + catName + '挠了一下，生命 -1。';
  } else {
    duel.text = '平局！双方各退一步，谁也没受伤。';
  }
  refreshUI(true);
  updateDuelUI(true);
  syncUI(true);
}

function finishDuel() {
  const duel = game.duel;
  if (!duel) return;
  const cat = duel.cat || (game.encounter && game.encounter.cat);
  const dog = duel.dog || null;
  game.duel = null;
  game.encounter = null;
  if (game.grapple && game.grapple.kind !== 'pvp') game.grapple = null;
  game.encounterCooldown = CONFIG.encounterCooldown;
  if (duel.isDog) {
    if (duel.result === 'lose' && dog) {
      beginDogSwallow(dog, { fromDuel: true });
      return;
    }
    if (duel.result === 'draw' && dog) {
      scareDog(dog);
    }
    setMode('playing');
    game.encounterCooldown = CONFIG.encounterCooldown;
    maybeOpenLevelUp();
    return;
  }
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

function updateDuel(dt) {
  const duel = game.duel;
  if (!duel) return;
  if (duel.phase === 'active') {
    const elapsed = game.modeTime;
    // 倒计时结束时，AI 的最终进度正好是 aiRate × duelDuration（不超过目标值），
    // 这样玩家按到同一进度时会出现可验证的平局。
    const cappedElapsed = Math.min(elapsed, CONFIG.duelDuration);
    const aiRate = Number.isFinite(duel.aiRate) ? duel.aiRate : getCatDuelAiRate(duel.cat);
    duel.aiProgress = Math.min(duel.target, cappedElapsed * aiRate);
    if (duel.playerProgress >= duel.target) {
      endDuel('win');
    } else if (duel.aiProgress >= duel.target) {
      endDuel('lose');
    } else if (elapsed >= CONFIG.duelDuration) {
      if (duel.playerProgress > duel.aiProgress) endDuel('win');
      else if (duel.playerProgress < duel.aiProgress) endDuel('lose');
      else endDuel('draw');
    }
    updateDuelUI(false);
  } else {
    duel.resultTimer += dt;
    updateDuelUI(false);
    if (duel.resultTimer >= CONFIG.duelResultDelay) finishDuel();
  }
}
