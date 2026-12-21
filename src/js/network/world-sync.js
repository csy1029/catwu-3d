function worldOnSnapshotChunk(message) {
  if (!message || !message.snapshotId) return;
  const id = message.snapshotId;
  if (!world.snapshotBuffer || world.snapshotBuffer.id !== id) {
    world.snapshotBuffer = {
      id,
      total: Math.max(1, Number(message.total) || 1),
      chunks: new Array(Math.max(1, Number(message.total) || 1)).fill(null),
      epoch: message.epoch,
      seed: message.seed,
      seq: message.seq,
      worldVersion: message.worldVersion,
      environment: message.environment || null,
    };
  }
  if (message.index >= 0 && message.index < world.snapshotBuffer.total) {
    world.snapshotBuffer.chunks[message.index] = Array.isArray(message.entities) ? message.entities : [];
  }
  if (world.snapshotBuffer.chunks.some((chunk) => !Array.isArray(chunk))) return;
  const entities = [];
  for (const chunk of world.snapshotBuffer.chunks) entities.push(...chunk);
  world.pendingSnapshot = {
    epoch: world.snapshotBuffer.epoch,
    seed: world.snapshotBuffer.seed,
    seq: world.snapshotBuffer.seq,
    worldVersion: world.snapshotBuffer.worldVersion,
    environment: world.snapshotBuffer.environment || message.environment || null,
    entities,
  };
  world.snapshotBuffer = null;
  if (world.shared && world.started && !world.authority) worldApplyPendingSnapshot();
}

function worldHandleRequest(message, fromId) {
  if (!world.authority || !world.shared) return;
  if (message.action === 'hello') {
    worldSendSnapshot();
  } else if (message.action === 'spawn-food') {
    const areaId = WORLD_AREA_BY_ID[message.areaId] ? message.areaId : game.areaId;
    worldUseArea(areaId, () => {
      spawnFood({
        x: message.x != null ? message.x : undefined,
        z: message.z != null ? message.z : undefined,
        type: message.type || undefined,
        life: message.life != null ? message.life : undefined,
        source: message.source || 'ped',
      });
    }, { noDanger: true });
    worldBroadcastChanges();
  } else if (message.action === 'spawn-chocolate') {
    const areaId = WORLD_AREA_BY_ID[message.areaId] ? message.areaId : game.areaId;
    worldUseArea(areaId, () => {
      spawnChocolatePickup({
        x: message.x != null ? message.x : undefined,
        z: message.z != null ? message.z : undefined,
        life: message.life != null ? message.life : undefined,
      });
    }, { noDanger: true });
    worldBroadcastChanges();
  } else if (message.action === 'consume') {
    const kind = String(message.kind || '');
    const eid = String(message.eid || '');
    if (!kind || !eid) return;
    if (worldRemoveByEid(kind, eid)) worldSendDespawn(kind, eid);
    if (kind === 'dog') {
      world.dogSpawnTimer = getDogSpawnDelay(false);
      worldSendEnvironment();
    }
  }
}

function worldHandleNetworkMessage(message) {
  if (!message || message.t !== 'world') return;
  const action = message.action;
  if (world.authority) {
    if (message.from && message.from !== network.selfId) {
      worldHandleRequest(message, message.from);
    }
    return;
  }
  if (action === 'snapshot') {
    worldOnSnapshotChunk(message);
  } else if (action === 'spawn' || action === 'delta') {
    if (world.shared && world.started) worldApplyEntityData(message.entity);
  } else if (action === 'despawn') {
    if (world.shared && world.started) worldRemoveByEid(message.kind || '', message.eid);
  } else if (action === 'batch') {
    if (!world.shared || !world.started) return;
    for (const update of message.updates || []) {
      if (update && update.entity) worldApplyEntityData(update.entity);
    }
    for (const item of message.removed || []) {
      if (item && item.eid) worldRemoveByEid(item.kind || '', item.eid);
    }
  } else if (action === 'env') {
    if (world.shared) worldApplyEnvironment(message.environment);
  }
}


function worldEnvironmentData() {
  return {
    dayNight: {
      phase: game.dayNight && game.dayNight.phase === 'night' ? 'night' : 'day',
      timeLeft: game.dayNight ? Math.max(0, Number(game.dayNight.timeLeft) || 0) : 0,
    },
    season: {
      id: game.season && SEASON_DEFS[game.season.id] ? game.season.id : 'spring',
      timeLeft: game.season ? Math.max(0, Number(game.season.timeLeft) || 0) : 0,
    },
    dogSpawnTimer: Number.isFinite(world.dogSpawnTimer) ? Math.max(0, world.dogSpawnTimer) : -1,
  };
}

function worldApplyEnvironment(data) {
  if (!data) return;
  if (data.dayNight) {
    const oldPhase = game.dayNight && game.dayNight.phase;
    game.dayNight = {
      phase: data.dayNight.phase === 'night' ? 'night' : 'day',
      timeLeft: Math.max(1, Number(data.dayNight.timeLeft) || Number(CONFIG.dayNightPhaseSeconds) || 120),
    };
    if (oldPhase && oldPhase !== game.dayNight.phase) game.coldTimer = 0;
    applyDayNightEnvironment();
  }
  if (data.season && SEASON_DEFS[data.season.id]) {
    const oldSeason = game.season && game.season.id;
    game.season = {
      id: data.season.id,
      timeLeft: Math.max(1, Number(data.season.timeLeft) || Number(CONFIG.seasonDurationSeconds) || 180),
    };
    if (oldSeason && oldSeason !== game.season.id) game.coldTimer = 0;
    applySeasonEnvironment();
  }
  if (data.dogSpawnTimer != null) {
    world.dogSpawnTimer = Number(data.dogSpawnTimer) < 0 ? Infinity : Number(data.dogSpawnTimer);
  }
}

function worldSendEnvironment() {
  if (!world.shared || !world.authority) return;
  worldSendMessage({ action: 'env', environment: worldEnvironmentData() });
}

function worldUpdateEnvironment(dt) {
  if (CONFIG.dayNightEnabled && game.dayNight) {
    game.dayNight.timeLeft -= dt;
    if (game.dayNight.timeLeft <= 0) {
      game.dayNight.phase = game.dayNight.phase === 'night' ? 'day' : 'night';
      game.dayNight.timeLeft = Math.max(1, Number(CONFIG.dayNightPhaseSeconds) || 120);
      game.coldTimer = 0;
      applyDayNightEnvironment();
    }
  }
  if (CONFIG.seasonsEnabled && game.season) {
    game.season.timeLeft -= dt;
    if (game.season.timeLeft <= 0) {
      const index = Math.max(0, SEASON_ORDER.indexOf(game.season.id));
      const nextId = SEASON_ORDER[(index + 1) % SEASON_ORDER.length];
      if (SEASON_DEFS[nextId]) {
        game.season.id = nextId;
        game.season.timeLeft = Math.max(1, Number(CONFIG.seasonDurationSeconds) || 180);
        game.coldTimer = 0;
        applySeasonEnvironment();
      }
    }
  }
}

function worldAuthorityUpdate(dt) {
  if (!world.shared || !world.authority || !world.started || !game.player || game.mode === 'menu') return;
  const interval = 1 / Math.max(1, Number(CONFIG.worldTickHz) || 10);
  world.tickAccumulator += dt;
  if (world.tickAccumulator < interval) return;
  const step = Math.min(0.5, world.tickAccumulator);
  world.tickAccumulator = 0;
  const savedArea = game.areaId;
  const limits = getLimits();
  worldUpdateEnvironment(step);
  for (const area of WORLD_AREAS) {
    worldUseArea(area.id, (store) => {
      const ref = worldAreaReference(area.id);
      worldUpdateAreaPeds(store, area.id, step, ref);
      worldUpdateAreaTrucks(store, area.id, step);
      updateCatWander(step);
      updateCatPersonalityBehavior(step);
      for (let i = store.foods.length - 1; i >= 0; i--) {
        const food = store.foods[i];
        food.life -= step;
        if (food.life <= 0) removeFood(food);
      }
      for (let i = store.chocolatePickups.length - 1; i >= 0; i--) {
        const pickup = store.chocolatePickups[i];
        pickup.life -= step;
        if (pickup.life <= 0) removeChocolatePickup(pickup);
      }
      if (game.autoSpawn) {
        const weights = getEffectiveSpawnWeights(area.id);
        if (store.cats.length < limits.maxCats) {
          store.catSpawnTimer -= step;
          if (store.catSpawnTimer <= 0) {
            const pos = worldRandomAreaPosition(area.id);
            const cat = spawnCat({ x: pos.x, z: pos.z });
            store.catSpawnTimer = cat
              ? weightToInterval(CONFIG.catRespawnDelay, weights.cats)
              : 0.8;
          }
        } else {
          store.catSpawnTimer = weightToInterval(CONFIG.catRespawnDelay, weights.cats);
        }
        if (store.foods.length < limits.maxFoods) {
          store.foodSpawnTimer -= step;
          if (store.foodSpawnTimer <= 0) {
            const pos = worldRandomAreaPosition(area.id);
            spawnFood({ x: pos.x, z: pos.z, source: 'wild' });
            store.foodSpawnTimer = getFoodSpawnInterval();
          }
        } else {
          store.foodSpawnTimer = Math.max(0.2, store.foodSpawnTimer);
        }
        if (store.chocolatePickups.length < Math.max(1, Math.round(Number(CONFIG.chocolateMaxPickups) || 1))) {
          store.chocolateSpawnTimer -= step;
          if (store.chocolateSpawnTimer <= 0) {
            const pos = worldRandomAreaPosition(area.id);
            const pickup = spawnChocolatePickup({ x: pos.x, z: pos.z });
            store.chocolateSpawnTimer = pickup
              ? randRange(CONFIG.chocolateRespawnMin, CONFIG.chocolateRespawnMax)
              : 0.8;
          }
        } else {
          store.chocolateSpawnTimer = Math.max(0.5, store.chocolateSpawnTimer);
        }
      }
    }, { noDanger: true });
  }
  worldSetAreaView(savedArea);
  const dogInfo = worldFindDog();
  if (dogInfo) {
    worldUseArea(dogInfo.areaId, () => {
      worldUpdateDogAI(dogInfo.dog, dogInfo.areaId, step, worldAreaReference(dogInfo.areaId));
    }, { noDanger: true });
  } else if (game.autoSpawn && CONFIG.dogsEnabled) {
    if (!Number.isFinite(world.dogSpawnTimer)) world.dogSpawnTimer = getDogSpawnDelay(true);
    world.dogSpawnTimer -= step;
    if (world.dogSpawnTimer <= 0) {
      const spawnArea = (game.location === 'street' && game.areaId) ||
        (worldAreaReference('city') ? 'city' : (WORLD_AREAS[0] && WORLD_AREAS[0].id) || 'city');
      worldUseArea(spawnArea, () => {
        const pos = worldRandomAreaPosition(spawnArea);
        spawnDog({ x: pos.x, z: pos.z, state: 'patrol' });
      }, { noDanger: true });
      world.dogSpawnTimer = getDogSpawnDelay(false);
    }
  }
  world.envTimer += step;
  if (world.envTimer >= 1) {
    world.envTimer = 0;
    worldSendEnvironment();
  }
  world.tick += 1;
  if (network.kind === 'mqtt') {
    world.mqttBroadcastAccumulator = (world.mqttBroadcastAccumulator || 0) + step;
    const mqttInterval = 1 / Math.max(1, Number(networkMqttOptions().broadcastHz) || 4);
    if (world.mqttBroadcastAccumulator >= mqttInterval) {
      world.mqttBroadcastAccumulator = 0;
      worldBroadcastChanges();
    }
  } else {
    worldBroadcastChanges();
  }
  worldUpdateSharedVisibility();
}

function worldPromoteAuthority() {
  if (!world.shared || world.authority) return;
  world.authority = true;
  world.started = true;
  world.epoch = (world.epoch || 0) + 1;
  world.seed = worldRandomSeed();
  world.seq = 0;
  world.rng = mulberry32(world.seed);
  game.rng = world.rng;
  world.serialized.clear();
  world.entityVersions.clear();
  worldEnsureAreas();
  worldSetAreaView(game.areaId);
  if (!Number.isFinite(world.dogSpawnTimer)) world.dogSpawnTimer = getDogSpawnDelay(true);
  world.envTimer = 0;
  worldSendSnapshot();
  worldUpdateSharedVisibility();
}

function worldDemoteAuthority() {
  if (!world.shared || !world.authority) return;
  world.authority = false;
  world.rng = Math.random;
  game.rng = Math.random;
  world.serialized.clear();
  world.entityVersions.clear();
  worldRequestSnapshot();
}

function worldEndSession() {
  if (world.shared) worldClearAll();
  world.shared = false;
  world.authority = false;
  world.started = false;
  world.snapshotBuffer = null;
  world.pendingSnapshot = null;
}
