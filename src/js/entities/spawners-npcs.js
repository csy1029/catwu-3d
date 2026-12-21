function createPedColors() {
  return {
    shirt: PED_SHIRT_COLORS[Math.floor(game.rng() * PED_SHIRT_COLORS.length) % PED_SHIRT_COLORS.length],
    pants: PED_PANTS_COLORS[Math.floor(game.rng() * PED_PANTS_COLORS.length) % PED_PANTS_COLORS.length],
    skin: PED_SKIN_COLORS[Math.floor(game.rng() * PED_SKIN_COLORS.length) % PED_SKIN_COLORS.length],
    hair: PED_HAIR_COLORS[Math.floor(game.rng() * PED_HAIR_COLORS.length) % PED_HAIR_COLORS.length],
  };
}

function spawnPedestrian(opts) {
  const options = opts || {};
  const side = options.x != null ? Math.sign(options.x) || 1 : (options.side != null ? options.side : (game.rng() < 0.5 ? -1 : 1));
  const x = options.x != null
    ? clamp(options.x, BOUNDS.minX, BOUNDS.maxX)
    : side * (WALK_ZONES.sideMinAbs + game.rng() * (WALK_ZONES.sideMaxAbs - WALK_ZONES.sideMinAbs));
  const z = options.z != null ? clamp(options.z, -20, BOUNDS.maxZ) : randomAheadZ(12, 50);
  const dirZ = options.dirZ != null ? Math.sign(options.dirZ) || 1 : (game.rng() < 0.5 ? -1 : 1);
  const speed = options.speed != null ? options.speed : randRange(CONFIG.pedWalkSpeedMin, CONFIG.pedWalkSpeedMax);
  const colors = options.colors || createPedColors();
  const model = createPedestrianModel(colors);
  const startYaw = dirZ > 0 ? 0 : Math.PI;
  model.root.position.set(x, 0, z);
  model.root.rotation.y = startYaw;
  scene.add(model.root);
  const heldFood = options.heldFood !== false &&
    (options.heldFood === true || CONFIG.pedHeldFoodChance >= 1 ||
      game.rng() < CONFIG.pedHeldFoodChance);
  let heldFoodMesh = null;
  if (heldFood) {
    heldFoodMesh = createPedHeldFoodModel();
    model.rig.add(heldFoodMesh);
  }
  const ped = Object.assign({
    id: game.nextPedId++,
    eid: options.eid || (world.shared && world.authority ? worldMakeEid('ped') : null),
    areaId: options.areaId || game.areaId,
    x, z, yaw: startYaw, targetYaw: startYaw,
    side, dirZ, speed, state: 'walking',
    walkPhase: options.walkPhase != null ? Number(options.walkPhase) : game.rng() * TAU,
    seed: options.seed != null ? Number(options.seed) : game.rng() * TAU,
    fleeTimer: 0, fleeDirX: 0, fleeDirZ: 1, colors,
    heldFood, heldFoodType: options.heldFoodType || 'normal', heldFoodMesh,
    worldVersion: 0,
  }, model);
  game.peds.push(ped);
  return ped;
}

function destroyPedestrian(ped) {
  if (!ped) return;
  if (ped.root && ped.root.parent) ped.root.parent.remove(ped.root);
}

function removePedHeldFood(ped) {
  if (!ped) return false;
  const hadFood = !!ped.heldFood;
  ped.heldFood = false;
  if (ped.heldFoodMesh && ped.heldFoodMesh.parent) {
    ped.heldFoodMesh.parent.remove(ped.heldFoodMesh);
  }
  ped.heldFoodMesh = null;
  return hadFood;
}

function removePedestrian(ped) {
  const index = game.peds.indexOf(ped);
  if (index >= 0) game.peds.splice(index, 1);
  destroyPedestrian(ped);
}

function getDogSpawnDelay(first) {
  const weight = Number(getEffectiveSpawnWeights().dogs) || 0;
  if (!(weight > 0) || !CONFIG.dogsEnabled) return Infinity;
  const base = first
    ? randRange(CONFIG.dogFirstSpawnMin, CONFIG.dogFirstSpawnMax)
    : randRange(CONFIG.dogRespawnMin, CONFIG.dogRespawnMax);
  return weightToInterval(base, weight);
}

function normalizeDogLevel(value) {
  const min = Math.max(1, Math.floor(Number(CONFIG.dogLevelMin) || 1));
  const max = Math.max(min, Math.floor(Number(CONFIG.dogLevelMax) || 5));
  const raw = Number(value);
  return clamp(Number.isFinite(raw) ? Math.round(raw) : min, min, max);
}

function pickDogLevel() {
  const min = Math.max(1, Math.floor(Number(CONFIG.dogLevelMin) || 1));
  const max = Math.max(min, Math.floor(Number(CONFIG.dogLevelMax) || 5));
  return min + Math.floor(game.rng() * (max - min + 1));
}

function spawnDog(opts) {
  const options = opts || {};
  if (!CONFIG.dogsEnabled) return null;
  if (world.shared && !options.eid) {
    let count = 0;
    for (const area of WORLD_AREAS) count += worldArea(area.id).dogs.length;
    if (count >= Math.max(1, Math.round(Number(CONFIG.maxDogs) || 1))) return null;
  }
  if (game.dogs.length >= Math.max(1, Math.round(Number(CONFIG.maxDogs) || 1))) return null;
  const x = options.x != null
    ? clamp(Number(options.x), BOUNDS.minX, BOUNDS.maxX)
    : pickWalkX();
  const z = options.z != null
    ? clamp(Number(options.z), BOUNDS.minZ + 1, BOUNDS.maxZ - 1)
    : randomAheadZ(CONFIG.dogSpawnAheadMin, CONFIG.dogSpawnAheadMax);
  const level = normalizeDogLevel(options.level != null ? options.level : pickDogLevel());
  const model = createDogModel('大狗 Lv.' + level);
  const angle = options.yaw != null ? Number(options.yaw) : game.rng() * TAU;
  const dirX = options.dirX != null ? Number(options.dirX) : Math.sin(angle);
  const dirZ = options.dirZ != null ? Number(options.dirZ) : Math.cos(angle);
  model.root.position.set(x, 0, z);
  model.root.rotation.y = Math.atan2(dirX, dirZ);
  scene.add(model.root);
  const dog = Object.assign({
    id: game.nextDogId++,
    eid: options.eid || (world.shared && world.authority ? worldMakeEid('dog') : null),
    areaId: options.areaId || game.areaId,
    level,
    label: '大狗 Lv.' + level,
    x, z, yaw: Math.atan2(dirX, dirZ), targetYaw: Math.atan2(dirX, dirZ),
    state: options.state || 'patrol',
    alertTimer: 0,
    retreatTimer: 0,
    ignoreUntil: 0,
    loseTimer: 0,
    lureTargetId: null,
    distractTimer: 0,
    investigateTimer: 0,
    investigateX: 0,
    investigateZ: 0,
    dirX, dirZ,
    patrolTimer: options.patrolTimer != null ? Number(options.patrolTimer) : randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax),
    biteCount: 0,
    walkPhase: options.walkPhase != null ? Number(options.walkPhase) : game.rng() * TAU,
    seed: options.seed != null ? Number(options.seed) : game.rng() * TAU,
    worldVersion: 0,
  }, model);
  game.dogs.push(dog);
  return dog;
}

function destroyDog(dog) {
  if (!dog) return;
  if (dog.root && dog.root.parent) dog.root.parent.remove(dog.root);
  disposeNameSprite(dog.nameSprite);
}

function removeDog(dog) {
  const index = game.dogs.indexOf(dog);
  if (index >= 0) game.dogs.splice(index, 1);
  destroyDog(dog);
}

function counterKillDog(dog) {
  if (!dog) return false;
  const x = dog.x;
  const z = dog.z;
  removeDog(dog);
  game.nearDog = null;
  game.dogCounterKills = (game.dogCounterKills || 0) + 1;
  game.mechanicStats.dogCounters = (game.mechanicStats.dogCounters || 0) + 1;
  game.dogSpawnTimer = Math.min(game.dogSpawnTimer, getDogSpawnDelay(false));
  addScore(CONFIG.dogCounterScore);
  spawnSkillTriggerEffect('dogCounter', x, z);
  spawnFloatingText('反杀大狗！', x, z, {
    fontSize: 28, scaleX: 2.6, scaleY: 0.78, startY: 2.7, rise: 1.0, duration: 1.8,
  });
  showToast('反杀大狗！这就是大狗？不过如此', 2.0);
  unlockAchievement('dogCounter');
  syncUI(true);
  return true;
}

function clearDogs() {
  for (const dog of game.dogs.slice()) removeDog(dog);
  game.dogs.length = 0;
}

function calmDogsForHouse() {
  for (const dog of game.dogs) {
    dog.state = 'patrol';
    dog.alertTimer = 0;
    dog.retreatTimer = 0;
    dog.loseTimer = 0;
    dog.lureTargetId = null;
    dog.distractTimer = 0;
    dog.biteCooldown = 0;
    dog.ignoreUntil = Math.max(dog.ignoreUntil || 0, game.clock + CONFIG.dogHouseSafeSeconds);
    dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
  }
}

function spawnDogAheadRandom() {
  return spawnDog({
    x: pickWalkX(),
    z: randomAheadZ(CONFIG.dogSpawnAheadMin, CONFIG.dogSpawnAheadMax),
  });
}

function findNearestDogInRange(maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const dog of game.dogs) {
    const d = dist2D(game.player.x, game.player.z, dog.x, dog.z);
    if (d < bestDist) {
      best = dog;
      bestDist = d;
    }
  }
  return best;
}

function findNearestIdleCatInRange(maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const cat of game.cats) {
    if (cat.state !== 'idle') continue;
    const d = dist2D(game.player.x, game.player.z, cat.x, cat.z);
    if (d < bestDist) {
      best = cat;
      bestDist = d;
    }
  }
  return best;
}

function scareDog(dog) {
  if (!dog) return;
  dog.state = 'retreat';
  dog.alertTimer = 0;
  dog.retreatTimer = CONFIG.dogScareSeconds;
  dog.loseTimer = 0;
  dog.lureTargetId = null;
  dog.distractTimer = 0;
  dog.ignoreUntil = Math.max(dog.ignoreUntil || 0, game.clock + CONFIG.dogScareSeconds + 1.0);
  let dx = dog.x - game.player.x;
  let dz = dog.z - game.player.z;
  let len = Math.sqrt(dx * dx + dz * dz);
  if (len < 0.001) {
    dx = 1;
    dz = 0;
    len = 1;
  }
  dog.dirX = dx / len;
  dog.dirZ = dz / len;
  dog.targetYaw = Math.atan2(dog.dirX, dog.dirZ);
}

function fillInitialPedestrians() {
  const limits = getLimits();
  const target = Math.min(CONFIG.initialPedestrians, limits.maxPedestrians);
  if (target > 0) {
    spawnPedestrian({ x: -8.7, z: 16.5, dirZ: 1, speed: 0.82 });
  }
  let guard = 0;
  while (game.peds.length < target && guard++ < 60) {
    const side = game.rng() < 0.5 ? -1 : 1;
    const x = side * randRange(WALK_ZONES.sideMinAbs, WALK_ZONES.sideMaxAbs);
    const z = randomAheadZ(16, 58);
    if (!isClearOf(x, z, 9, [game.cats, game.peds])) continue;
    spawnPedestrian({ x, z });
  }
  while (game.peds.length < target) {
    spawnPedestrian({ z: randomAheadZ(16, 62) });
  }
  game.pedSpawnTimer = weightToInterval(
    randRange(CONFIG.pedRespawnMin, CONFIG.pedRespawnMax),
    getEffectiveSpawnWeights().pedestrians
  );
}

function spawnPedestrianAheadRandom() {
  const limits = getLimits();
  let guard = 0;
  while (guard++ < 30) {
    const side = game.rng() < 0.5 ? -1 : 1;
    const x = side * randRange(WALK_ZONES.sideMinAbs, WALK_ZONES.sideMaxAbs);
    const z = randomAheadZ(12, 50);
    if (!isClearOf(x, z, 8, [game.cats, game.peds])) continue;
    return spawnPedestrian({ x, z });
  }
  if (game.peds.length >= limits.maxPedestrians) return null;
  return spawnPedestrian({ z: randomAheadZ(12, 50) });
}

function spawnFood(opts) {
  const options = opts || {};
  if (world.shared && !world.authority && !options.eid) {
    worldRequestSpawnFood(options);
    return { type: resolveFoodType(options.type != null ? options.type : 'normal') };
  }
  const maxFoods = getLimits().maxFoods;
  if (game.foods.length >= maxFoods && game.foods.length > 0) {
    removeFood(game.foods[0]);
  }
  const x = options.x != null ? clamp(options.x, BOUNDS.minX, BOUNDS.maxX) : pickWalkX();
  const z = options.z != null ? clamp(options.z, BOUNDS.minZ, BOUNDS.maxZ) : randomAheadZ(12, 46);
  const type = resolveFoodType(options.type != null ? options.type : pickFoodType(options.source || 'random'));
  const typeDef = getFoodTypeDef(type);
  const defaultLife = CONFIG[typeDef.lifetimeKey] != null ? CONFIG[typeDef.lifetimeKey] : CONFIG.foodLifetime;
  const model = createFoodModel(type);
  model.root.position.set(x, 0, z);
  scene.add(model.root);
  const food = Object.assign({
    id: game.nextFoodId++,
    eid: options.eid || (world.shared && world.authority ? worldMakeEid('food') : null),
    areaId: options.areaId || game.areaId,
    x, z,
    type,
    life: options.life != null ? options.life : defaultLife,
    maxLife: options.life != null ? options.life : defaultLife,
    phase: options.phase != null ? Number(options.phase) : game.rng() * TAU,
    source: options.source || 'random',
    worldVersion: 0,
  }, model);
  game.foods.push(food);
  return food;
}

function dropFoodAt(x, z, source) {
  return spawnFood({ x, z, source: source || 'ped' });
}

function removeFood(food) {
  const index = game.foods.indexOf(food);
  if (index >= 0) game.foods.splice(index, 1);
  if (food && food.root && food.root.parent) food.root.parent.remove(food.root);
}

// Phase 5：巧克力可在街道自动拾取，按 G / 点按钮向镜头前方扔出，吸引并拖住大狗。
function spawnChocolatePickup(opts) {
  if (!CONFIG.chocolateEnabled) return null;
  const options = opts || {};
  if (world.shared && !world.authority && !options.eid) {
    worldSendMessage({
      action: 'spawn-chocolate',
      areaId: options.areaId || game.areaId,
      x: options.x != null ? Number(options.x) : null,
      z: options.z != null ? Number(options.z) : null,
      life: options.life != null ? Number(options.life) : null,
    });
    return null;
  }
  const maxPickups = Math.max(1, Math.round(Number(CONFIG.chocolateMaxPickups) || 1));
  if (game.chocolatePickups.length >= maxPickups) removeChocolatePickup(game.chocolatePickups[0]);
  const x = options.x != null
    ? clamp(Number(options.x), BOUNDS.minX, BOUNDS.maxX)
    : pickWalkX();
  const z = options.z != null
    ? clamp(Number(options.z), BOUNDS.minZ + 1, BOUNDS.maxZ - 1)
    : randomAheadZ(12, 36);
  const model = createChocolateModel(true);
  model.root.position.set(x, 0, z);
  scene.add(model.root);
  const life = options.life != null ? Math.max(0.1, Number(options.life) || 0.1) : CONFIG.chocolatePickupLifetime;
  const pickup = Object.assign({
    id: game.nextChocolateId++,
    eid: options.eid || (world.shared && world.authority ? worldMakeEid('chocolate') : null),
    areaId: options.areaId || game.areaId,
    x, z, life, maxLife: life,
    phase: options.phase != null ? Number(options.phase) : game.rng() * TAU,
    worldVersion: 0,
  }, model);
  game.chocolatePickups.push(pickup);
  return pickup;
}

function removeChocolatePickup(pickup) {
  const index = game.chocolatePickups.indexOf(pickup);
  if (index >= 0) game.chocolatePickups.splice(index, 1);
  if (pickup && pickup.labelSprite) disposeNameSprite(pickup.labelSprite);
  if (pickup && pickup.root && pickup.root.parent) pickup.root.parent.remove(pickup.root);
}

function clearChocolatePickups() {
  for (const pickup of game.chocolatePickups.slice()) removeChocolatePickup(pickup);
  game.chocolatePickups.length = 0;
}

function spawnChocolateLure(target, from) {
  if (!CONFIG.chocolateEnabled || !target) return null;
  const startX = from && Number.isFinite(Number(from.x)) ? Number(from.x) : game.player.x;
  const startZ = from && Number.isFinite(Number(from.z)) ? Number(from.z) : game.player.z;
  const targetX = clamp(Number(target.x), BOUNDS.minX, BOUNDS.maxX);
  const targetZ = clamp(Number(target.z), BOUNDS.minZ + 1, BOUNDS.maxZ - 1);
  const model = createChocolateModel(false);
  model.root.position.set(startX, 0.75, startZ);
  scene.add(model.root);
  const lure = Object.assign({
    id: game.nextChocolateId++,
    x: startX, z: startZ,
    startX, startZ,
    targetX, targetZ,
    airborne: true,
    flightTime: 0,
    flightDuration: Math.max(0.05, Number(CONFIG.chocolateThrowFlight) || 0.45),
    life: Math.max(0.1, Number(CONFIG.chocolateLureLifetime) || 18),
    maxLife: Math.max(0.1, Number(CONFIG.chocolateLureLifetime) || 18),
    phase: game.rng() * TAU,
  }, model);
  game.chocolateLures.push(lure);
  return lure;
}

function removeChocolateLure(lure) {
  const index = game.chocolateLures.indexOf(lure);
  if (index >= 0) game.chocolateLures.splice(index, 1);
  if (lure && lure.root && lure.root.parent) lure.root.parent.remove(lure.root);
}

function clearChocolateLures() {
  for (const lure of game.chocolateLures.slice()) removeChocolateLure(lure);
  game.chocolateLures.length = 0;
}

function findNearestChocolateLure(x, z, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const lure of game.chocolateLures) {
    if (lure.airborne) continue;
    const d = dist2D(x, z, lure.x, lure.z);
    if (d < bestDist) {
      best = lure;
      bestDist = d;
    }
  }
  return best;
}

function addChocolate(count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  game.chocolates = clamp((game.chocolates || 0) + n, 0, Math.max(1, Number(CONFIG.chocolateMaxHeld) || 3));
  return game.chocolates;
}

function setChocolateCount(count) {
  game.chocolates = clamp(Math.floor(Number(count) || 0), 0, Math.max(1, Number(CONFIG.chocolateMaxHeld) || 3));
  return game.chocolates;
}

function throwChocolate(target) {
  if (!CONFIG.chocolateEnabled || game.mode !== 'playing' || game.location !== 'street' || !game.player) return null;
  if (game.chocolates <= 0) {
    showToast('没有巧克力了', 1.1);
    return null;
  }
  if (game.chocolateCooldown > 0) return null;
  const player = game.player;
  let tx = null;
  let tz = null;
  if (target && Number.isFinite(Number(target.x)) && Number.isFinite(Number(target.z))) {
    tx = Number(target.x);
    tz = Number(target.z);
  } else {
    const yaw = game.camera && Number.isFinite(Number(game.camera.yaw)) ? Number(game.camera.yaw) : 0;
    tx = player.x + Math.sin(yaw) * CONFIG.chocolateThrowDistance;
    tz = player.z + Math.cos(yaw) * CONFIG.chocolateThrowDistance;
  }
  game.chocolates = Math.max(0, game.chocolates - 1);
  game.chocolateCooldown = Math.max(0.05, Number(CONFIG.chocolateThrowCooldown) || 0.8);
  const lure = spawnChocolateLure({ x: tx, z: tz }, { x: player.x, z: player.z });
  if (!lure) {
    game.chocolates += 1;
    game.chocolateCooldown = 0;
    return null;
  }
  showToast('扔出巧克力，等大狗上钩', 1.2);
  return lure;
}

function fillInitialFoods() {
  const target = Math.min(CONFIG.initialFoods, getLimits().maxFoods);
  let guard = 0;
  while (game.foods.length < target && guard++ < 50) {
    const x = pickWalkX();
    const z = randomAheadZ(14, 48);
    if (!isClearOf(x, z, 8, [game.foods])) continue;
    spawnFood({ x, z, source: 'initial' });
  }
  while (game.foods.length < target) {
    spawnFood({ x: pickWalkX(), z: randomAheadZ(12, 52), source: 'initial' });
  }
}
