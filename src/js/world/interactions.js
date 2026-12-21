function tryTransitionArea(input) {
  if (!input || game.mode !== 'playing' || game.location !== 'street' || !game.player) return false;
  if (isPlayerOnRoof()) return false;
  if (game.areaSwitchCooldown > 0) return false;
  const area = getCurrentArea();
  if (game.player.z >= BOUNDS.maxZ - CONFIG.areaGateMargin && input.z > 0.15) {
    return area.next ? transitionToArea(area.next, 1) : false;
  }
  if (game.player.z <= BOUNDS.minZ + CONFIG.areaGateMargin && input.z < -0.15) {
    return area.prev ? transitionToArea(area.prev, -1) : false;
  }
  return false;
}

function findNearbyHouse() {
  if (!game.player || game.location !== 'street') return null;
  if (isPlayerOnRoof()) return null;
  let best = null;
  let bestDistance = Infinity;
  for (const house of HOUSES) {
    if (house.areaId !== game.areaId) continue;
    if (!Number.isFinite(house.doorZ)) continue;
    if (Math.abs(game.player.x - house.doorX) > CONFIG.houseInteractRangeX) continue;
    if (Math.abs(game.player.z - house.doorZ) > CONFIG.houseInteractRangeZ) continue;
    const distance = dist2D(game.player.x, game.player.z, house.doorX, house.doorZ);
    if (distance < bestDistance) {
      best = house;
      bestDistance = distance;
    }
  }
  return best;
}

function getNestCooldownRemaining(houseId) {
  if (!houseId || !game.houseStates) return 0;
  const state = ensureHouseState(houseId);
  return Math.max(0, (state.nestReadyAt || 0) - game.clock);
}

function isNearCatNest(house) {
  if (!house || game.location !== 'interior' || !game.player) return false;
  const interior = getInteriorByHouseId(house.id);
  if (!interior) return false;
  const distance = dist2D(
    game.player.x, game.player.z,
    interior.originX + interior.nestX, interior.originZ + interior.nestZ
  );
  return distance <= CONFIG.catNestInteractDistance;
}

function tryRestAtNest(houseId) {
  if (game.mode !== 'playing' || game.location !== 'interior') return false;
  const house = getHouseById(houseId);
  if (!house || !isNearCatNest(house)) return false;
  const state = ensureHouseState(house.id);
  const remaining = getNestCooldownRemaining(house.id);
  if (remaining > 0) {
    showToast('猫窝还在休息，' + remaining.toFixed(1) + ' 秒后再来');
    syncUI(true);
    return false;
  }
  const beforeStamina = game.stamina;
  const beforeHp = game.hp;
  game.stamina = Math.min(getMaxStamina(), game.stamina + CONFIG.catNestRestStamina);
  game.hp = Math.min(getMaxHp(), game.hp + CONFIG.catNestRestHp);
  state.nestReadyAt = game.clock + Math.max(0, Number(CONFIG.catNestRestCooldown) || 0);
  const gains = [];
  const staminaGained = Math.round(game.stamina - beforeStamina);
  const hpGained = Math.round((game.hp - beforeHp) * 10) / 10;
  if (staminaGained > 0) gains.push('体力 +' + staminaGained);
  if (hpGained > 0) gains.push('生命 +' + hpGained);
  showToast('休息好了' + (gains.length > 0 ? '，' + gains.join('，') : '，已经精神满满'), 1.8);
  syncUI(true);
  return true;
}

function handleRoomAction() {
  if (game.mode !== 'playing') return false;
  updateInteractionState();
  const target = game.roomInteraction;
  if (!target || target.kind !== 'rest') return false;
  return tryRestAtNest(target.houseId);
}

function updateInteractionState() {
  if (game.mode !== 'playing') {
    game.interaction = null;
    game.roomInteraction = null;
    return null;
  }
  if (game.location === 'interior') {
    const house = getCurrentHouse();
    if (house && isNearCatNest(house)) {
      const remaining = getNestCooldownRemaining(house.id);
      game.roomInteraction = {
        kind: 'rest',
        houseId: house.id,
        label: '休息',
        ready: remaining <= 0,
        cooldown: remaining,
      };
    } else {
      game.roomInteraction = null;
    }
    game.interaction = house ? {
      kind: 'exit-house',
      houseId: house.id,
      label: '离开',
    } : null;
    return game.interaction;
  }
  if (isPlayerOnRoof()) {
    const roof = findNearbyRoofExit();
    game.roomInteraction = null;
    game.interaction = roof ? {
      kind: 'roof-down',
      roofId: roof.id,
      label: '下梯',
    } : null;
    return game.interaction;
  }
  game.roomInteraction = null;
  const squeezeGap = findNearbySqueezeGap();
  if (squeezeGap) {
    const player = game.player;
    const outside = squeezeGap.side * player.x > 12.45;
    game.interaction = {
      kind: 'squeeze',
      gapId: squeezeGap.id,
      label: outside ? '钻回' : '钻过',
    };
    return game.interaction;
  }
  const playDeadDog = getPlayDeadDogTarget();
  if (playDeadDog) {
    game.interaction = {
      kind: 'play-dead',
      dogId: playDeadDog.id,
      label: '装死',
    };
    return game.interaction;
  }
  const prank = findNearbyPrank();
  if (prank) {
    game.interaction = {
      kind: 'prank',
      prankId: prank.id,
      label: prank.action,
    };
    return game.interaction;
  }
  const roofUp = findNearbyRoofLadder();
  if (roofUp) {
    game.interaction = {
      kind: 'roof-up',
      roofId: roofUp.id,
      label: '爬梯',
    };
    return game.interaction;
  }
  const house = findNearbyHouse();
  game.interaction = house ? {
    kind: 'enter-house',
    houseId: house.id,
    label: '进入',
  } : null;
  return game.interaction;
}

function enterHouse(houseId) {
  if (game.mode !== 'playing' || game.location !== 'street') return false;
  const house = getHouseById(houseId);
  const interior = house ? getInteriorByHouseId(house.id) : null;
  if (!house || !interior || (house.areaId && house.areaId !== game.areaId)) return false;
  const player = game.player;
  game.savedStreetPose = {
    x: player.x,
    z: player.z,
    yaw: player.yaw,
    targetYaw: player.targetYaw,
    regionId: game.currentRegionId,
  };
  clearInputState();
  game.coldTimer = 0;
  game.location = 'interior';
  game.currentHouseId = house.id;
  game.currentRegionId = house.regionId;
  game.nearPed = null;
  game.nearDog = null;
  game.nearFood = null;
  calmDogsForHouse();
  player.x = interior.spawnWorldX;
  player.z = interior.spawnWorldZ;
  player.yaw = 0;
  player.targetYaw = 0;
  player.walkPhase = 0;
  player.moveAmount = 0;
  player.moving = false;
  player.flatten = 0;
  player.flattenTarget = 0;
  player.jumpY = 0;
  player.elevation = 0;
  player.roofId = null;
  maybeRespawnHouseHiddenItems(house);
  applyHouseRoomResult(house);
  updateInteractionState();
  resetCameraImmediate();
  refreshUI(true);
  syncUI(true);
  return true;
}

function exitHouse() {
  if (game.mode !== 'playing' || game.location !== 'interior') return false;
  const house = getCurrentHouse();
  const saved = game.savedStreetPose;
  const player = game.player;
  clearInputState();
  game.location = 'street';
  game.currentHouseId = null;
  game.nearPed = null;
  game.nearDog = null;
  game.nearFood = null;
  calmDogsForHouse();
  if (saved) {
    player.x = saved.x;
    player.z = saved.z;
    player.yaw = saved.yaw;
    player.targetYaw = saved.targetYaw;
  } else if (house) {
    player.x = house.side * (ENV.buildingFront - 1.0);
    player.z = house.doorZ;
    player.yaw = 0;
    player.targetYaw = 0;
  }
  player.walkPhase = 0;
  player.moveAmount = 0;
  player.moving = false;
  player.elevation = 0;
  player.roofId = null;
  game.savedStreetPose = null;
  updateCurrentRegionState();
  updateInteractionState();
  resetCameraImmediate();
  refreshUI(true);
  syncUI(true);
  return true;
}

function handleInteract() {
  if (game.mode !== 'playing') return false;
  const target = updateInteractionState();
  if (!target) return false;
  if (target.kind === 'enter-house') return enterHouse(target.houseId);
  if (target.kind === 'exit-house') return exitHouse();
  if (target.kind === 'squeeze') return trySqueezeGap(target.gapId);
  if (target.kind === 'play-dead') return tryPlayDead('dog');
  if (target.kind === 'prank') return triggerPrank(target.prankId);
  if (target.kind === 'roof-up') return tryClimbRoof(target.roofId);
  if (target.kind === 'roof-down') return tryDescendRoof(target.roofId);
  return false;
}

function trySqueezeGap(gapId) {
  if (game.mode !== 'playing' || game.location !== 'street' || !game.player) return false;
  if (getSkillStacks('catLiquid') <= 0) return false;
  const gap = SQUEEZE_GAPS.find((item) => item.id === gapId && item.areaId === game.areaId);
  if (!gap) return false;
  const player = game.player;
  if (gap.side * player.x <= 0 && Math.abs(player.x) > 0.3) return false;
  if (Math.abs(player.z - gap.z) > gap.halfZ) return false;
  const outside = gap.side * player.x > 12.45;
  player.x = gap.side * (outside ? 11.8 : gap.outerX);
  player.moving = false;
  player.moveAmount = 0;
  game.mechanicStats.squeezes = (game.mechanicStats.squeezes || 0) + 1;
  spawnGroundRing(player.x, player.z, 0x9fdcff);
  showToast('猫是液体！' + (outside ? '钻回街道' : '钻过' + gap.label), 1.5);
  resetCameraImmediate();
  updateInteractionState();
  syncUI(true);
  return true;
}

function applyPrankPanic(source) {
  const cx = source.x;
  const cz = source.z;
  const radius = Math.max(1, Number(CONFIG.prankPanicRadius) || 8.5);
  const maxTargets = Math.max(1, Math.round(Number(CONFIG.prankMaxTargets) || 8));
  const candidates = [];
  for (const ped of game.peds) {
    if (!['walking', 'arguing', 'photo', 'shocked'].includes(ped.state)) continue;
    const d = dist2D(ped.x, ped.z, cx, cz);
    if (d <= radius) candidates.push({ kind: 'ped', item: ped, d });
  }
  for (const cat of game.cats) {
    if (cat.state !== 'idle') continue;
    const d = dist2D(cat.x, cat.z, cx, cz);
    if (d <= radius) candidates.push({ kind: 'cat', item: cat, d });
  }
  for (const dog of game.dogs) {
    if (!['patrol', 'alert'].includes(dog.state)) continue;
    const d = dist2D(dog.x, dog.z, cx, cz);
    if (d <= radius) candidates.push({ kind: 'dog', item: dog, d });
  }
  for (const truck of game.trucks) {
    const d = dist2D(truck.x, truck.z, cx, cz);
    if (d <= radius) candidates.push({ kind: 'truck', item: truck, d });
  }
  candidates.sort((a, b) => a.d - b.d);
  let pedsPanic = 0;
  let catsFled = 0;
  let catsInvestigate = 0;
  let dogsAttracted = 0;
  let trucksReacted = 0;
  let affected = 0;
  for (const candidate of candidates) {
    if (affected >= maxTargets) break;
    if (candidate.kind === 'ped') {
      startPedFlee(candidate.item, cx, cz);
      pedsPanic++;
      affected++;
    } else if (candidate.kind === 'cat') {
      const cat = candidate.item;
      const lowMax = Math.max(1, Number(CONFIG.prankLowCatMaxLevel) || 4);
      if (cat.level <= lowMax) {
        cat.state = 'scared';
        cat.reactX = cx;
        cat.reactZ = cz;
        cat.reactTimer = Math.max(0.5, Number(CONFIG.prankCatScareSeconds) || 2.4);
        cat.reactSpeed = Math.max(1, Number(CONFIG.prankCatFleeSpeed) || 4.5);
        const dx = cat.x - cx;
        const dz = cat.z - cz;
        cat.targetYaw = Math.atan2(dx, dz);
        catsFled++;
        affected++;
      } else {
        const chance = clamp(Number(CONFIG.prankHighCatInvestigateChance) || 0, 0, 1);
        if (game.rng() < chance) {
          cat.state = 'investigate';
          cat.reactX = cx;
          cat.reactZ = cz;
          cat.reactTimer = Math.max(0.5, Number(CONFIG.prankCatInvestigateSeconds) || 3.2);
          cat.reactSpeed = Math.max(0.4, Number(CONFIG.prankCatInvestigateSpeed) || 1.6);
          catsInvestigate++;
          affected++;
        }
      }
    } else if (candidate.kind === 'dog') {
      const dog = candidate.item;
      dog.state = 'investigate';
      dog.investigateX = cx;
      dog.investigateZ = cz;
      dog.investigateTimer = Math.max(0.5, Number(CONFIG.prankDogInvestigateSeconds) || 3.6);
      dog.loseTimer = 0;
      dogsAttracted++;
      affected++;
    } else {
      const truck = candidate.item;
      truck.brakeTimer = Math.max(truck.brakeTimer || 0, Number(CONFIG.prankTruckBrakeSeconds) || 2.2);
      truck.hornTimer = Math.max(truck.hornTimer || 0, Number(CONFIG.prankTruckHornSeconds) || 1.1);
      trucksReacted++;
      affected++;
    }
  }
  return { pedsPanic, catsFled, catsInvestigate, dogsAttracted, trucksReacted, affected };
}

function triggerPrank(prankId) {
  if (game.mode !== 'playing' || game.location !== 'street') return false;
  const def = PRANK_DEFS.find((item) => item.id === prankId && item.areaId === game.areaId);
  if (!def || game.prankCooldowns[def.id] > game.clock) return false;
  if (game.prankChainCooldown > 0) {
    showToast('刚才的声响还没散去，稍等一下。', 1.3);
    return false;
  }
  game.prankCooldowns[def.id] = game.clock + Math.max(1, Number(CONFIG.prankObjectCooldown) || 12);
  game.prankChainCooldown = Math.max(0.1, Number(CONFIG.prankChainCooldown) || 0.35);
  game.mechanicStats.pranks = (game.mechanicStats.pranks || 0) + 1;
  spawnGroundRing(def.x, def.z, 0xffd08a);
  spawnFloatingText('哐当！', def.x, def.z, {
    fontSize: 24, scaleX: 2.2, scaleY: 0.78, startY: 2.2, rise: 0.9, duration: 1.5,
  });
  const result = applyPrankPanic(def);
  game.lastPrankResult = Object.assign({ prankId: def.id }, result);
  addScore(CONFIG.prankScore);
  const parts = [];
  if (result.pedsPanic > 0) parts.push('路人恐慌 ' + result.pedsPanic);
  if (result.catsFled > 0) parts.push('低等级猫被吓跑 ' + result.catsFled);
  if (result.catsInvestigate > 0) parts.push('高等级猫来查看 ' + result.catsInvestigate);
  if (result.dogsAttracted > 0) parts.push('大狗被吸引 ' + result.dogsAttracted);
  if (result.trucksReacted > 0) parts.push('卡车急刹/鸣笛 ' + result.trucksReacted);
  showToast('恶作剧成功！' + (parts.length ? parts.join('，') : '附近没有反应') + '，分数 +' + CONFIG.prankScore, 2.0);
  updateInteractionState();
  syncUI(true);
  return true;
}
