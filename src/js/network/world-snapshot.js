function worldSerializeCat(cat) {
  return {
    kind: 'cat', eid: cat.eid, areaId: cat.areaId || game.areaId,
    rosterIndex: cat.rosterIndex, name: cat.name, level: cat.level,
    personality: cat.personality ? cat.personality.id : null,
    combatType: cat.combatType, isBoss: !!cat.isBoss,
    bossRegionId: cat.bossRegionId || null,
    x: Math.round(cat.x * 100) / 100, z: Math.round(cat.z * 100) / 100,
    yaw: Math.round((cat.yaw || 0) * 1000) / 1000,
    targetYaw: Math.round((cat.targetYaw || 0) * 1000) / 1000,
    state: cat.state || 'idle',
    encounterReadyAt: Number(cat.encounterReadyAt) || 0,
    seekingFood: !!cat.seekingFood,
    wander: cat.wander ? {
      mode: cat.wander.mode || 'pause',
      timer: Math.round((cat.wander.timer || 0) * 100) / 100,
      targetX: Math.round((cat.wander.targetX != null ? cat.wander.targetX : cat.x) * 100) / 100,
      targetZ: Math.round((cat.wander.targetZ != null ? cat.wander.targetZ : cat.z) * 100) / 100,
      speed: cat.wander.speed,
    } : null,
    scale: cat.scale, seed: cat.seed,
    xpReward: cat.xpReward, xpGranted: !!cat.xpGranted,
  };
}

function worldSerializeFood(food) {
  return {
    kind: 'food', eid: food.eid, areaId: food.areaId || game.areaId,
    type: food.type, x: Math.round(food.x * 100) / 100, z: Math.round(food.z * 100) / 100,
    life: Math.max(0, Number(food.life) || 0), maxLife: food.maxLife,
    phase: food.phase, source: food.source || 'random',
  };
}

function worldSerializeChocolate(pickup) {
  return {
    kind: 'chocolate', eid: pickup.eid, areaId: pickup.areaId || game.areaId,
    x: Math.round(pickup.x * 100) / 100, z: Math.round(pickup.z * 100) / 100,
    life: Math.max(0, Number(pickup.life) || 0), maxLife: pickup.maxLife, phase: pickup.phase,
  };
}

function worldSerializePed(ped) {
  return {
    kind: 'ped', eid: ped.eid, areaId: ped.areaId || game.areaId,
    x: Math.round(ped.x * 100) / 100, z: Math.round(ped.z * 100) / 100,
    yaw: Math.round((ped.yaw || 0) * 1000) / 1000,
    targetYaw: Math.round((ped.targetYaw || 0) * 1000) / 1000,
    side: ped.side, dirZ: ped.dirZ, speed: ped.speed, state: ped.state || 'walking',
    walkPhase: ped.walkPhase, seed: ped.seed, colors: ped.colors,
    fleeTimer: ped.fleeTimer || 0, fleeDirX: ped.fleeDirX || 0, fleeDirZ: ped.fleeDirZ || 1,
    heldFood: ped.heldFood !== false, heldFoodType: ped.heldFoodType || 'normal',
    reaction: ped.reaction || '', argueTimer: ped.argueTimer || 0,
    photoTimer: ped.photoTimer || 0, shockTimer: ped.shockTimer || 0,
  };
}

function worldSerializeDog(dog) {
  return {
    kind: 'dog', eid: dog.eid, areaId: dog.areaId || game.areaId,
    level: dog.level, label: dog.label || ('大狗 Lv.' + dog.level),
    x: Math.round(dog.x * 100) / 100, z: Math.round(dog.z * 100) / 100,
    yaw: Math.round((dog.yaw || 0) * 1000) / 1000,
    targetYaw: Math.round((dog.targetYaw || 0) * 1000) / 1000,
    state: dog.state || 'patrol', alertTimer: dog.alertTimer || 0,
    retreatTimer: dog.retreatTimer || 0, ignoreUntil: dog.ignoreUntil || 0,
    loseTimer: dog.loseTimer || 0, distractTimer: dog.distractTimer || 0,
    investigateTimer: dog.investigateTimer || 0,
    investigateX: dog.investigateX || 0, investigateZ: dog.investigateZ || 0,
    dirX: dog.dirX || 0, dirZ: dog.dirZ || 1, patrolTimer: dog.patrolTimer || 0,
    biteCooldown: dog.biteCooldown || 0, biteCount: dog.biteCount || 0,
    walkPhase: dog.walkPhase || 0, seed: dog.seed || 0,
  };
}

function worldSerializeTruck(truck) {
  return {
    kind: 'truck', eid: truck.eid, areaId: truck.areaId || game.areaId,
    level: truck.level, laneIndex: truck.laneIndex,
    x: Math.round(truck.x * 100) / 100, z: Math.round(truck.z * 100) / 100,
    speed: truck.speed, state: truck.state || 'active', age: truck.age || 0,
    cabColor: truck.cabColor, cargoColor: truck.cargoColor,
    brakeTimer: truck.brakeTimer || 0, hornTimer: truck.hornTimer || 0,
  };
}

function worldSerializedBase() {
  const map = new Map();
  for (const area of WORLD_AREAS) {
    const store = worldArea(area.id);
    for (const cat of store.cats) if (cat.eid) map.set(cat.eid, worldSerializeCat(cat));
    for (const food of store.foods) if (food.eid) map.set(food.eid, worldSerializeFood(food));
    for (const pickup of store.chocolatePickups) if (pickup.eid) map.set(pickup.eid, worldSerializeChocolate(pickup));
    for (const ped of store.peds) if (ped.eid) map.set(ped.eid, worldSerializePed(ped));
    for (const dog of store.dogs) if (dog.eid) map.set(dog.eid, worldSerializeDog(dog));
    for (const truck of store.trucks) if (truck.eid) map.set(truck.eid, worldSerializeTruck(truck));
  }
  return map;
}

function worldSendMessage(message) {
  if (!world.shared || !network.active) return false;
  return networkSendRaw(Object.assign({ t: 'world', from: network.selfId }, message));
}

function worldSendSnapshot() {
  if (!world.shared || !world.authority) return;
  const baseEntities = worldSerializedBase();
  const entities = Array.from(baseEntities.values()).map((entity) => {
    const version = (world.entityVersions.get(entity.eid) || 0) + 1;
    world.entityVersions.set(entity.eid, version);
    return Object.assign({}, entity, { v: version });
  });
  for (const [eid, base] of baseEntities.entries()) {
    world.serialized.set(eid, JSON.stringify(base));
  }
  const chunkSize = Math.max(1, Math.round(Number(CONFIG.worldSnapshotChunkSize) || 12));
  const chunks = [];
  for (let i = 0; i < entities.length; i += chunkSize) {
    chunks.push(entities.slice(i, i + chunkSize));
  }
  if (!chunks.length) chunks.push([]);
  const snapshotId = (world.snapshotId || 0) + 1;
  world.snapshotId = snapshotId;
  for (let index = 0; index < chunks.length; index++) {
    worldSendMessage({
      action: 'snapshot',
      snapshotId,
      epoch: world.epoch,
      worldVersion: world.version,
      seed: world.seed,
      seq: world.seq,
      index,
      total: chunks.length,
      entities: chunks[index],
      environment: worldEnvironmentData(),
    });
  }
}

function worldBroadcastChanges() {
  if (!world.shared || !world.authority || !world.started) return;
  const current = worldSerializedBase();
  let changed = false;
  const updates = [];
  const removed = [];
  for (const [eid, base] of current.entries()) {
    const json = JSON.stringify(base);
    const previous = world.serialized.get(eid);
    if (previous === json) continue;
    changed = true;
    const version = (world.entityVersions.get(eid) || 0) + 1;
    world.entityVersions.set(eid, version);
    world.serialized.set(eid, json);
    const entity = Object.assign({}, base, { v: version });
    updates.push({ action: previous ? 'delta' : 'spawn', entity });
  }
  for (const eid of Array.from(world.serialized.keys())) {
    if (current.has(eid)) continue;
    changed = true;
    world.serialized.delete(eid);
    world.entityVersions.delete(eid);
    removed.push({ eid, kind: String(eid).split('-')[0] });
  }
  if (changed) {
    world.version += 1;
    const maxPerBatch = 8;
    for (let i = 0; i < updates.length; i += maxPerBatch) {
      worldSendMessage({
        action: 'batch',
        worldVersion: world.version,
        updates: updates.slice(i, i + maxPerBatch),
        removed: i === 0 ? removed.slice(0, maxPerBatch) : [],
      });
    }
    const removedStart = updates.length ? maxPerBatch : 0;
    if (removed.length > removedStart) {
      for (let i = removedStart; i < removed.length; i += maxPerBatch) {
        worldSendMessage({
          action: 'batch',
          worldVersion: world.version,
          updates: [],
          removed: removed.slice(i, i + maxPerBatch),
        });
      }
    }
  }
}

function worldFindEntity(kind, eid) {
  if (!eid) return null;
  for (const area of WORLD_AREAS) {
    const store = worldArea(area.id);
    const list = kind === 'cat' ? store.cats
      : (kind === 'food' ? store.foods
        : (kind === 'chocolate' ? store.chocolatePickups
          : (kind === 'ped' ? store.peds
            : (kind === 'dog' ? store.dogs : store.trucks))));
    const found = list.find((item) => item.eid === eid);
    if (found) return { kind, entity: found, store, list };
  }
  return null;
}

function worldRemoveByEid(kind, eid) {
  const found = worldFindEntity(kind, eid);
  if (!found) return false;
  const index = found.list.indexOf(found.entity);
  if (index >= 0) found.list.splice(index, 1);
  if (kind === 'cat') destroyCat(found.entity);
  else if (kind === 'food') worldClearFoodModel(found.entity);
  else if (kind === 'chocolate') worldClearChocolateModel(found.entity);
  else if (kind === 'ped') destroyPedestrian(found.entity);
  else if (kind === 'dog') destroyDog(found.entity);
  else {
    if (found.entity.labelSprite) disposeNameSprite(found.entity.labelSprite);
    if (found.entity.root && found.entity.root.parent) found.entity.root.parent.remove(found.entity.root);
  }
  world.serialized.delete(eid);
  world.entityVersions.delete(eid);
  return true;
}

function worldSendDespawn(kind, eid) {
  if (!eid) return;
  worldSendMessage({ action: 'despawn', kind, eid });
}

function worldRequestSnapshot() {
  if (!world.shared || world.authority) return;
  worldSendMessage({ action: 'hello' });
}

function worldConsumeEntity(kind, eid) {
  if (!world.shared || !eid) return false;
  if (world.authority) {
    if (worldRemoveByEid(kind, eid)) worldSendDespawn(kind, eid);
    return true;
  }
  worldSendMessage({ action: 'consume', kind, eid });
  return true;
}

function worldRequestSpawnFood(options) {
  if (!world.shared || world.authority) return;
  const opts = options || {};
  worldSendMessage({
    action: 'spawn-food',
    areaId: opts.areaId || game.areaId,
    x: opts.x != null ? Number(opts.x) : null,
    z: opts.z != null ? Number(opts.z) : null,
    type: opts.type != null ? String(opts.type) : null,
    life: opts.life != null ? Number(opts.life) : null,
    source: opts.source || 'ped',
  });
}

function worldUpdateChocolatePickup(dt) {
  if (!world.shared || !game.player) return;
  const maxHeld = Math.max(1, Number(CONFIG.chocolateMaxHeld) || 3);
  for (let i = game.chocolatePickups.length - 1; i >= 0; i--) {
    const pickup = game.chocolatePickups[i];
    if (pickup.rig) pickup.rig.position.y = Math.sin(game.clock * 2.2 + pickup.phase) * 0.055;
    const d = dist2D(game.player.x, game.player.z, pickup.x, pickup.z);
    if (d > CONFIG.chocolatePickupRadius || game.chocolates >= maxHeld) continue;
    addChocolate(1);
    showToast(showTouchUI ? '捡到巧克力 ×1（点「巧克力」扔出）' : '捡到巧克力 ×1（按 G 扔出）', 1.5);
    worldConsumeEntity('chocolate', pickup.eid);
    removeChocolatePickup(pickup);
  }
}

