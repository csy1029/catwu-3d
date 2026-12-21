// ============================================================
// 大卡车与猫饼
// ============================================================
function triggerTruckHit(truck, options) {
  if (game.mode !== 'playing' || game.location !== 'street' || !truck) return false;
  const opts = options || {};
  clearInputState();
  game.player.moving = false;
  game.player.moveAmount = 0;
  game.player.targetYaw = 0;
  game.player.jumpY = 0;
  game.player.elevation = 0;
  game.player.roofId = null;
  game.nearPed = null;
  game.nearFood = null;
  game.trucked = {
    truck,
    elapsed: 0,
    startX: game.player.x,
    startZ: game.player.z,
    targetX: truck.x,
    targetZ: truck.z - truck.halfLength - 0.25,
    shake: 0.22,
    counterFailed: !!opts.counterFailed,
  };
  game.mode = 'trucked';
  game.modeTime = 0;
  showToast(opts.counterFailed ? '反杀失败！被大卡车卷到车底了！' : '被大卡车卷到车底了！', 1.1);
  refreshUI(true);
  syncUI(true);
  return true;
}

function handleTruckCollision(truck) {
  if (game.mode !== 'playing' || game.location !== 'street' || !truck) return false;
  if (isCounterTruckUnlocked() && game.counterCooldown <= 0) {
    game.counterCooldown = CONFIG.counterTruckCooldown;
    const chance = getCounterTruckChance();
    if (chance >= 1 || game.rng() < chance) {
      startCounterTruck(truck);
      return true;
    }
    triggerTruckHit(truck, { counterFailed: true });
    return true;
  }
  triggerTruckHit(truck);
  return true;
}

function checkTruckCollision() {
  if (isPlayerOnRoof()) return false;
  const px = game.player.x;
  const pz = game.player.z;
  for (const truck of game.trucks) {
    const scale = getTruckCollisionScale(truck);
    const halfWidth = (truck.halfWidth + CONFIG.truckCollisionPadding) * scale;
    const halfLength = (truck.halfLength + CONFIG.truckCollisionPadding) * scale;
    if (Math.abs(px - truck.x) < halfWidth && Math.abs(pz - truck.z) < halfLength) {
      handleTruckCollision(truck);
      return true;
    }
  }
  return false;
}

function resolveTruckPancake() {
  const tr = game.trucked;
  if (!tr) return;
  const truck = tr.truck;
  if (getSkillStacks('pancakeResist') > 0 && !game.pancakeResistUsed) {
    game.pancakeResistUsed = true;
    game.reason = '';
    game.hp = Math.min(getMaxHp(), SKILL_TUNING.pancakeResistReviveHp);
    game.trucked = null;
    if (truck) removeTruck(truck);
    game.player.flatten = 0;
    game.player.flattenTarget = 0;
    game.player.targetYaw = 0;
    game.player.jumpY = 0;
    game.player.elevation = 0;
    game.player.roofId = null;
    game.player.moving = false;
    spawnSkillTriggerEffect('pancakeResist', game.player.x, game.player.z);
    showToast('猫饼抗性发动！以 1 点生命从猫饼复活', 2.0);
    setMode('playing');
    return;
  }
  endGame('truck');
}

function updateTrucked(dt) {
  const tr = game.trucked;
  if (!tr) return;
  tr.elapsed += dt;
  if (tr.shake > 0) tr.shake = Math.max(0, tr.shake - dt);
  const moveT = easeOutCubic(clamp(tr.elapsed / 0.34, 0, 1));
  game.player.x = lerp(tr.startX, tr.targetX, moveT);
  game.player.z = lerp(tr.startZ, tr.targetZ, moveT);
  game.player.targetYaw = Math.PI;
  game.player.flatten = easeOutCubic(clamp(tr.elapsed / 0.36, 0, 1));
  game.player.moving = false;
  if (tr.elapsed >= CONFIG.truckSquashDuration) {
    resolveTruckPancake();
  }
}

function startCounterTruck(truck) {
  if (game.mode !== 'playing' || !truck) return false;
  clearInputState();
  const player = game.player;
  player.moving = false;
  player.moveAmount = 0;
  player.targetYaw = 0;
  player.flatten = 0;
  game.nearPed = null;
  game.nearFood = null;
  game.trucked = null;
  const side = truck.x >= 0 ? -1 : 1;
  game.counterTruck = {
    truck,
    elapsed: 0,
    duration: Math.max(0.3, CONFIG.counterTruckDuration),
    startX: player.x,
    startZ: player.z,
    targetX: truck.x + side * 2.6,
    targetZ: truck.z - 1.2,
    shake: 0.22,
  };
  player.jumpY = 0;
  player.elevation = 0;
  player.roofId = null;
  if (truck.labelSprite) truck.labelSprite.visible = false;
  game.mode = 'counterTruck';
  game.modeTime = 0;
  showToast('反杀卡车！', 1.1);
  refreshUI(true);
  syncUI(true);
  return true;
}

function updateCounterTruck(dt) {
  const ct = game.counterTruck;
  if (!ct) return;
  ct.elapsed += dt;
  if (ct.shake > 0) ct.shake = Math.max(0, ct.shake - dt);
  const player = game.player;
  const t = clamp(ct.elapsed / Math.max(0.2, ct.duration), 0, 1);
  const moveT = easeOutCubic(clamp(t / 0.8, 0, 1));
  player.x = lerp(ct.startX, ct.targetX, moveT);
  player.z = lerp(ct.startZ, ct.targetZ, moveT);
  player.jumpY = Math.sin(Math.PI * t) * 2.7;
  player.targetYaw = 0;
  player.flatten = 0;
  player.moving = false;
  const truck = ct.truck;
  if (truck) {
    const tiltT = easeInCubic(clamp((t - 0.22) / 0.68, 0, 1));
    truck.root.rotation.z = tiltT * Math.PI * 0.55;
    const squashT = easeInCubic(clamp((t - 0.35) / 0.6, 0, 1));
    truck.rig.scale.set(1 + 0.12 * squashT, 1 - 0.86 * squashT, 1 + 0.05 * squashT);
    truck.rig.position.y = -0.08 * squashT;
  }
  if (t >= 1) finishCounterTruck();
}

function finishCounterTruck() {
  const ct = game.counterTruck;
  if (!ct) return;
  const player = game.player;
  const truck = ct.truck;
  player.x = ct.targetX;
  player.z = ct.targetZ;
  player.jumpY = 0;
  player.flatten = 0;
  player.targetYaw = 0;
  player.moving = false;
  game.counterTruck = null;
  if (truck) removeTruck(truck);
  const beforeStamina = game.stamina;
  game.stamina = Math.min(getMaxStamina(), game.stamina + CONFIG.counterTruckStaminaHeal);
  const staminaGained = Math.round(game.stamina - beforeStamina);
  spawnFloatingText('反杀卡车！+' + CONFIG.counterTruckXp + ' 经验', player.x, player.z, {
    fontSize: 26, scaleX: 2.6, scaleY: 0.78, startY: 2.6, rise: 1.0, duration: 1.8,
  });
  const drop = spawnCounterDrop();
  showToast(
    '反杀卡车！' + (staminaGained > 0 ? '体力 +' + staminaGained : '') +
    (drop ? ' · 掉落' + drop.name : ''),
    1.8
  );
  gainXp(CONFIG.counterTruckXp);
  recordCounterSuccess();
  setMode('playing');
  maybeOpenLevelUp();
}
