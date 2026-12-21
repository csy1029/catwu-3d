function spawnCat(opts) {
  const options = opts || {};
  const x = options.x != null ? clamp(options.x, BOUNDS.minX, BOUNDS.maxX) : pickWalkX();
  const z = options.z != null ? clamp(options.z, BOUNDS.minZ, BOUNDS.maxZ) : randomAheadZ(14, 52);
  let rosterIndex = options.rosterIndex != null ? options.rosterIndex : chooseFreeRosterIndex();
  if (rosterIndex == null || rosterIndex < 0) return null;
  rosterIndex = ((Math.floor(rosterIndex) % ROSTER.length) + ROSTER.length) % ROSTER.length;
  const palette = ROSTER[rosterIndex];
  const isBoss = !!options.isBoss;
  const level = normalizeCatLevel(
    options.level != null ? options.level : (isBoss ? CONFIG.bossLevel : pickCatLevel()),
    isBoss
  );
  const personality = options.personality === undefined
    ? pickCatPersonality()
    : normalizeCatPersonality(options.personality);
  const combatType = pickCatCombatType(options);
  const scale = options.scale != null
    ? Number(options.scale)
    : (isBoss ? 1.22 : 0.92 + game.rng() * 0.1);
  const model = createCatModel(palette, {
    name: catLabelText(palette.name, level, personality, combatType, isBoss),
    isPlayer: false, scale, nameFontSize: isBoss ? 32 : undefined,
  });
  const startYaw = options.yaw != null ? options.yaw : Math.PI;
  model.root.position.set(x, 0, z);
  model.root.rotation.y = startYaw;
  scene.add(model.root);
  const cat = Object.assign({
    id: game.nextCatId++,
    eid: options.eid || (world.shared && world.authority ? worldMakeEid('cat') : null),
    areaId: options.areaId || game.areaId,
    rosterIndex,
    name: palette.name,
    level,
    personality,
    combatType,
    isBoss,
    bossRegionId: options.bossRegionId || null,
    bossRewardGranted: false,
    xpReward: isBoss ? CONFIG.bossXpReward : xpForCat(level),
    xpGranted: false,
    palette,
    x, z,
    yaw: startYaw,
    targetYaw: startYaw,
    state: 'idle',
    encounterReadyAt: 0,
    seed: options.seed != null ? Number(options.seed) : game.rng() * TAU,
    scale,
    worldVersion: 0,
    seekingFood: false,
    wander: null,
    wanderAccumulator: 0,
  }, model);
  const pauseMax = Math.max(0.1, Number(CONFIG.catWanderPauseMax) || 2.2);
  cat.wander = {
    mode: 'pause',
    timer: Math.min(pauseMax, 0.4 + (cat.id % 5) * 0.14),
    targetX: x,
    targetZ: z,
    speed: Number(CONFIG.catWanderSpeed) || 1.25,
  };
  game.cats.push(cat);
  return cat;
}

function destroyCat(cat) {
  if (!cat) return;
  cat.state = 'removed';
  if (cat.root && cat.root.parent) cat.root.parent.remove(cat.root);
  disposeNameSprite(cat.nameSprite);
}

function removeCat(cat) {
  const index = game.cats.indexOf(cat);
  if (index >= 0) game.cats.splice(index, 1);
  destroyCat(cat);
}

function getNormalCatCount() {
  return game.cats.reduce((count, cat) => count + (cat.isBoss ? 0 : 1), 0);
}

function spawnRegionBoss(regionId, force) {
  if (!CONFIG.bossEnabled) return null;
  const region = getRegionById(regionId || game.currentRegionId);
  if (!region) return null;
  if (!game.regionBosses || typeof game.regionBosses !== 'object') game.regionBosses = {};
  if (!game.regionBosses[region.id]) {
    game.regionBosses[region.id] = { spawned: false, defeated: false, catId: null };
  }
  const state = game.regionBosses[region.id];
  if (state.spawned && !force) {
    return game.cats.find((cat) => cat.id === state.catId) || null;
  }
  if (force) {
    const existing = state.catId ? game.cats.find((cat) => cat.id === state.catId) : null;
    if (existing) removeCat(existing);
    state.spawned = false;
    state.defeated = false;
    state.catId = null;
  }
  const z = Number.isFinite(region.bossZ) ? region.bossZ : Math.max(BOUNDS.minZ, region.maxZ - 8);
  const x = clamp(Number(CONFIG.bossSpawnX) || 0, BOUNDS.minX, BOUNDS.maxX);
  const cat = spawnCat({
    x, z,
    level: CONFIG.bossLevel,
    isBoss: true,
    bossRegionId: region.id,
  });
  if (!cat) return null;
  state.spawned = true;
  state.catId = cat.id;
  return cat;
}

function ensureRegionBoss() {
  if (!CONFIG.bossEnabled || game.location !== 'street') return null;
  const region = getCurrentRegion();
  if (!region) return null;
  const state = game.regionBosses && game.regionBosses[region.id];
  if (!state || state.spawned) return null;
  return spawnRegionBoss(region.id);
}

function fillInitialCats() {
  const limits = getLimits();
  const target = Math.min(CONFIG.initialCats, limits.maxCats);
  if (target > 0) {
    spawnCat({ x: FIRST_CAT.x, z: FIRST_CAT.z, yaw: Math.PI });
  }
  let guard = 0;
  while (game.cats.length < target && guard++ < 80) {
    const x = pickWalkX();
    const z = randomAheadZ(15, 58);
    if (!isClearOf(x, z, 11, [game.cats])) continue;
    const before = game.cats.length;
    spawnCat({ x, z });
    if (game.cats.length === before) break;
  }
  while (game.cats.length < target) {
    if (!spawnCat({ x: pickWalkX(), z: randomAheadZ(15, 64) })) break;
  }
  game.catSpawnTimer = weightToInterval(CONFIG.catRespawnDelay, getEffectiveSpawnWeights().cats);
}

function spawnCatAheadRandom() {
  let guard = 0;
  while (guard++ < 30) {
    const x = pickWalkX();
    const z = randomAheadZ(10, 48);
    if (!isClearOf(x, z, 8, [game.cats, game.peds])) continue;
    return spawnCat({ x, z });
  }
  return spawnCat({ x: pickWalkX(), z: randomAheadZ(10, 48) });
}
