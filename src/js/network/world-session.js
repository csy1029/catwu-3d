function worldRandomSeed() {
  try {
    if (window.crypto && window.crypto.getRandomValues) {
      const value = new Uint32Array(1);
      window.crypto.getRandomValues(value);
      return value[0] || 1;
    }
  } catch (error) { /* ignore */ }
  return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0 || 1;
}

function worldMakeEid(kind) {
  world.seq += 1;
  return kind + '-' + (world.epoch || 1) + '-' + world.seq;
}

function worldEnsureAreas() {
  if (!world.areaState || typeof world.areaState !== 'object') world.areaState = {};
  for (const area of WORLD_AREAS) {
    if (!world.areaState[area.id]) {
      world.areaState[area.id] = {
        cats: [], foods: [], chocolatePickups: [],
        peds: [], dogs: [], trucks: [],
        catSpawnTimer: 0, foodSpawnTimer: 0, chocolateSpawnTimer: 0,
        pedSpawnTimer: 0, truckSpawnTimer: 0,
        seeded: false,
      };
    }
  }
}

function worldArea(areaId) {
  worldEnsureAreas();
  return world.areaState[areaId] || world.areaState.city;
}

function worldClearFoodModel(food) {
  if (food && food.root && food.root.parent) food.root.parent.remove(food.root);
}

function worldClearChocolateModel(pickup) {
  if (!pickup) return;
  if (pickup.labelSprite) disposeNameSprite(pickup.labelSprite);
  if (pickup.root && pickup.root.parent) pickup.root.parent.remove(pickup.root);
}

function worldClearArea(areaId) {
  const store = worldArea(areaId);
  for (const cat of store.cats.slice()) destroyCat(cat);
  store.cats.length = 0;
  for (const food of store.foods.slice()) worldClearFoodModel(food);
  store.foods.length = 0;
  for (const pickup of store.chocolatePickups.slice()) worldClearChocolateModel(pickup);
  store.chocolatePickups.length = 0;
  for (const ped of store.peds.slice()) destroyPedestrian(ped);
  store.peds.length = 0;
  for (const dog of store.dogs.slice()) destroyDog(dog);
  store.dogs.length = 0;
  for (const truck of store.trucks.slice()) {
    if (truck.labelSprite) disposeNameSprite(truck.labelSprite);
    if (truck.root && truck.root.parent) truck.root.parent.remove(truck.root);
  }
  store.trucks.length = 0;
  store.seeded = false;
}

function worldClearAll() {
  if (!world.areaState) return;
  for (const area of WORLD_AREAS) worldClearArea(area.id);
  world.serialized.clear();
  world.entityVersions.clear();
  world.snapshotBuffer = null;
  world.pendingSnapshot = null;
  world.dogSpawnTimer = Infinity;
  world.envTimer = 0;
}

function worldSetAreaView(areaId) {
  const store = worldArea(areaId);
  game.areaId = areaId;
  game.cats = store.cats;
  game.foods = store.foods;
  game.chocolatePickups = store.chocolatePickups;
  game.peds = store.peds;
  game.dogs = store.dogs;
  game.trucks = store.trucks;
}

function worldAreaBounds(areaId) {
  const regions = getRegionsForArea(areaId);
  const minZ = regions.length ? regions[0].minZ : BOUNDS.minZ;
  const maxZ = regions.length ? regions[regions.length - 1].maxZ : BOUNDS.maxZ;
  return { minZ: minZ + 3, maxZ: maxZ - 3 };
}

function worldRandomAreaPosition(areaId) {
  const bounds = worldAreaBounds(areaId);
  let last = { x: 0, z: clamp(bounds.minZ + 1, BOUNDS.minZ + 2, BOUNDS.maxZ - 2) };
  for (let attempt = 0; attempt < 10; attempt++) {
    const z = bounds.minZ + game.rng() * Math.max(0.1, bounds.maxZ - bounds.minZ);
    const pos = { x: pickWalkX(), z: clamp(z, BOUNDS.minZ + 2, BOUNDS.maxZ - 2) };
    last = pos;
    const ref = worldAreaReference(areaId);
    if (!ref || dist2D(pos.x, pos.z, ref.x, ref.z) >= 10) return pos;
  }
  return last;
}

function worldAreaReference(areaId) {
  if (game.areaId === areaId && game.player) {
    return { id: network.selfId, x: game.player.x, z: game.player.z, level: game.level };
  }
  let best = null;
  for (const remote of network.remote.values()) {
    const state = remote.state;
    if (!state || state.areaId !== areaId) continue;
    if (state.location && state.location !== 'street') continue;
    if (state.mode && state.mode !== 'playing') continue;
    if (!best) best = { id: remote.id, x: Number(state.x) || 0, z: Number(state.z) || 0, level: state.level || 1 };
  }
  return best;
}

function worldUseArea(areaId, fn, options) {
  const store = worldArea(areaId);
  const saved = {
    areaId: game.areaId, cats: game.cats, foods: game.foods,
    chocolatePickups: game.chocolatePickups, peds: game.peds, dogs: game.dogs, trucks: game.trucks,
  };
  game.areaId = areaId;
  game.cats = store.cats;
  game.foods = store.foods;
  game.chocolatePickups = store.chocolatePickups;
  game.peds = store.peds;
  game.dogs = store.dogs;
  game.trucks = store.trucks;
  if (options && options.noDanger) {
    game.dogs = [];
    game.trucks = [];
  }
  try {
    return fn(store);
  } finally {
    game.areaId = saved.areaId;
    game.cats = saved.cats;
    game.foods = saved.foods;
    game.chocolatePickups = saved.chocolatePickups;
    game.peds = saved.peds;
    game.dogs = saved.dogs;
    game.trucks = saved.trucks;
  }
}

function worldNetworkReady() {
  return !!(CONFIG.worldSyncEnabled && network.active &&
    (network.kind === 'websocket' || network.kind === 'peerjs' || network.kind === 'mqtt') &&
    (network.role === 'host' || network.role === 'client'));
}

function worldPrepareSession() {
  const shared = worldNetworkReady();
  const hasWorldModels = WORLD_AREAS.some((area) => {
    const store = world.areaState && world.areaState[area.id];
    return !!(store && (store.cats.length || store.foods.length || store.chocolatePickups.length ||
      store.peds.length || store.dogs.length || store.trucks.length));
  });
  if (world.shared || hasWorldModels) worldClearAll();
  world.shared = shared;
  world.authority = !!(shared && (network.role === 'host' || network.hostId === network.selfId));
  world.started = false;
  world.epoch = (world.epoch || 0) + 1;
  world.seq = 0;
  world.version = 0;
  world.tick = 0;
  world.tickAccumulator = 0;
  world.mqttBroadcastAccumulator = 0;
  world.serialized.clear();
  world.entityVersions.clear();
  world.snapshotBuffer = null;
  world.pendingSnapshot = null;
  world.areaState = {};
  if (shared) {
    worldEnsureAreas();
    worldSetAreaView('city');
    world.seed = world.authority ? worldRandomSeed() : 0;
    world.rng = world.authority ? mulberry32(world.seed) : Math.random;
    game.rng = world.authority ? world.rng : Math.random;
  } else {
    // 兜底：清空数组前确保所有当前场景实体均已从 Three.js 场景移除，防止残留静止幽灵模型
    if (Array.isArray(game.cats)) { for (const cat of game.cats.slice()) destroyCat(cat); }
    if (Array.isArray(game.peds)) { for (const ped of game.peds.slice()) destroyPedestrian(ped); }
    if (Array.isArray(game.dogs)) { for (const dog of game.dogs.slice()) destroyDog(dog); }
    if (Array.isArray(game.foods)) { for (const food of game.foods.slice()) worldClearFoodModel(food); }
    if (Array.isArray(game.chocolatePickups)) { for (const pickup of game.chocolatePickups.slice()) worldClearChocolateModel(pickup); }
    if (Array.isArray(game.trucks)) {
      for (const truck of game.trucks.slice()) {
        if (truck.labelSprite) disposeNameSprite(truck.labelSprite);
        if (truck.root && truck.root.parent) truck.root.parent.remove(truck.root);
      }
    }
    game.cats = [];
    game.foods = [];
    game.chocolatePickups = [];
    game.peds = [];
    game.dogs = [];
    game.trucks = [];
    game.rng = Math.random;
  }
}

function worldSeedArea(areaId, store) {
  const limits = getLimits();
  const weights = getEffectiveSpawnWeights(areaId);
  const catTarget = Math.min(limits.maxCats, Math.max(0, Math.round(Number(CONFIG.initialCats) || 0)));
  const foodTarget = Math.min(limits.maxFoods, Math.max(0, Math.round(Number(CONFIG.initialFoods) || 0)));
  for (let i = 0; i < catTarget; i++) {
    const pos = worldRandomAreaPosition(areaId);
    spawnCat({ x: pos.x, z: pos.z });
  }
  for (let i = 0; i < foodTarget; i++) {
    const pos = worldRandomAreaPosition(areaId);
    spawnFood({ x: pos.x, z: pos.z, source: 'initial' });
  }
  if (areaId === 'city') {
    const pedTarget = Math.min(limits.maxPedestrians, 2);
    for (let i = 0; i < pedTarget; i++) {
      const pos = worldRandomAreaPosition(areaId);
      spawnPedestrian({ x: pos.x, z: pos.z, side: Math.sign(pos.x) || 1, dirZ: game.rng() < 0.5 ? -1 : 1 });
    }
    const pos = worldRandomAreaPosition(areaId);
    spawnTruck({ z: clamp(BOUNDS.maxZ - 8, BOUNDS.minZ + 4, BOUNDS.maxZ - 4) });
  }
  store.catSpawnTimer = weightToInterval(CONFIG.catRespawnDelay, weights.cats);
  store.foodSpawnTimer = getFoodSpawnInterval();
  store.chocolateSpawnTimer = randRange(CONFIG.chocolateFirstSpawnMin, CONFIG.chocolateFirstSpawnMax);
  store.pedSpawnTimer = randRange(CONFIG.pedRespawnMin, CONFIG.pedRespawnMax);
  store.truckSpawnTimer = weightToInterval(CONFIG.truckSpawnMinInterval, weights.trucks);
  store.seeded = true;
}

function worldSeedAllAreas() {
  for (const area of WORLD_AREAS) {
    worldUseArea(area.id, (store) => {
      worldSeedArea(area.id, store);
    });
  }
}

function worldStartSession() {
  if (!world.shared) return;
  worldEnsureAreas();
  worldSetAreaView(game.areaId);
  world.started = true;
  if (world.authority) {
    worldSeedAllAreas();
    worldSetAreaView(game.areaId);
    world.dogSpawnTimer = getDogSpawnDelay(true);
    world.envTimer = 0;
    worldSendSnapshot();
    worldUpdateSharedVisibility();
  } else {
    worldRequestSnapshot();
    if (world.pendingSnapshot) worldApplyPendingSnapshot();
    worldUpdateSharedVisibility();
  }
}

function worldUpdateSharedVisibility() {
  if (!world.shared) return;
  for (const area of WORLD_AREAS) {
    const store = worldArea(area.id);
    const visible = game.location === 'street' && area.id === game.areaId;
    for (const cat of store.cats) if (cat.root) cat.root.visible = visible;
    for (const food of store.foods) if (food.root) food.root.visible = visible;
    for (const pickup of store.chocolatePickups) if (pickup.root) pickup.root.visible = visible;
    for (const ped of store.peds) if (ped.root) ped.root.visible = visible;
    for (const dog of store.dogs) if (dog.root) dog.root.visible = visible;
    for (const truck of store.trucks) if (truck.root) truck.root.visible = visible;
    for (const ped of store.peds) if (ped.root) ped.root.visible = visible;
    for (const dog of store.dogs) if (dog.root) dog.root.visible = visible;
    for (const truck of store.trucks) if (truck.root) truck.root.visible = visible;
  }
}
