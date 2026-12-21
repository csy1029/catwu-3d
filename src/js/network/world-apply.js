function worldApplyCatData(cat, data) {
  if (!cat || !data) return;
  cat.x = Number(data.x) || 0;
  cat.z = Number(data.z) || 0;
  cat.yaw = Number(data.yaw) || 0;
  cat.targetYaw = Number(data.targetYaw != null ? data.targetYaw : cat.yaw) || 0;
  cat.level = data.level || cat.level;
  cat.combatType = data.combatType || cat.combatType;
  cat.isBoss = !!data.isBoss;
  cat.xpReward = data.xpReward != null ? Number(data.xpReward) : cat.xpReward;
  cat.xpGranted = !!data.xpGranted;
  cat.areaId = data.areaId || cat.areaId || game.areaId;
  cat.worldVersion = data.v || cat.worldVersion || 0;
  if (data.wander) {
    cat.wander = Object.assign({}, cat.wander || {}, data.wander);
  }
  if (cat.state !== 'encounter' && cat.state !== 'duel') {
    const incomingState = data.state || 'idle';
    cat.state = (incomingState === 'scared' || incomingState === 'investigate') ? incomingState : 'idle';
    // 不要用房主的 game.clock 时间戳覆盖客户端本地冷却，否则新加入客户端会被长期锁住无法互动。
    cat.seekingFood = !!data.seekingFood;
  }
  if (cat.root) cat.root.position.set(cat.x, 0, cat.z);
}

function worldApplyPedData(ped, data) {
  if (!ped || !data) return;
  ped.x = Number(data.x) || 0;
  ped.z = Number(data.z) || 0;
  ped.yaw = Number(data.yaw) || 0;
  ped.targetYaw = Number(data.targetYaw != null ? data.targetYaw : ped.yaw) || 0;
  ped.side = Number(data.side) || ped.side;
  ped.dirZ = Number(data.dirZ) || ped.dirZ;
  ped.speed = Number(data.speed) || ped.speed;
  ped.state = data.state || 'walking';
  ped.walkPhase = Number(data.walkPhase) || 0;
  ped.seed = Number(data.seed) || 0;
  ped.fleeTimer = Number(data.fleeTimer) || 0;
  ped.fleeDirX = Number(data.fleeDirX) || 0;
  ped.fleeDirZ = Number(data.fleeDirZ) || 1;
  ped.reaction = data.reaction || '';
  ped.argueTimer = Number(data.argueTimer) || 0;
  ped.photoTimer = Number(data.photoTimer) || 0;
  ped.shockTimer = Number(data.shockTimer) || 0;
  ped.areaId = data.areaId || ped.areaId || game.areaId;
  ped.worldVersion = data.v || ped.worldVersion || 0;
  if (data.heldFood === false) removePedHeldFood(ped);
  ped.heldFoodType = data.heldFoodType || ped.heldFoodType || 'normal';
  if (ped.root) {
    ped.root.position.set(ped.x, 0, ped.z);
    ped.root.rotation.y = ped.yaw;
  }
}

function worldApplyDogData(dog, data) {
  if (!dog || !data) return;
  dog.x = Number(data.x) || 0;
  dog.z = Number(data.z) || 0;
  dog.yaw = Number(data.yaw) || 0;
  dog.targetYaw = Number(data.targetYaw != null ? data.targetYaw : dog.yaw) || 0;
  dog.level = data.level || dog.level;
  dog.label = data.label || dog.label;
  dog.state = data.state || 'patrol';
  dog.alertTimer = Number(data.alertTimer) || 0;
  dog.retreatTimer = Number(data.retreatTimer) || 0;
  dog.ignoreUntil = Number(data.ignoreUntil) || 0;
  dog.loseTimer = Number(data.loseTimer) || 0;
  dog.distractTimer = Number(data.distractTimer) || 0;
  dog.investigateTimer = Number(data.investigateTimer) || 0;
  dog.investigateX = Number(data.investigateX) || 0;
  dog.investigateZ = Number(data.investigateZ) || 0;
  dog.dirX = Number(data.dirX) || 0;
  dog.dirZ = Number(data.dirZ) || 1;
  dog.patrolTimer = Number(data.patrolTimer) || 0;
  dog.biteCooldown = Number(data.biteCooldown) || 0;
  dog.biteCount = Number(data.biteCount) || 0;
  dog.walkPhase = Number(data.walkPhase) || 0;
  dog.seed = Number(data.seed) || 0;
  dog.areaId = data.areaId || dog.areaId || game.areaId;
  dog.worldVersion = data.v || dog.worldVersion || 0;
  if (dog.root) {
    dog.root.position.set(dog.x, 0, dog.z);
    dog.root.rotation.y = dog.yaw;
  }
}

function worldApplyTruckData(truck, data) {
  if (!truck || !data) return;
  truck.x = Number(data.x) || 0;
  truck.z = Number(data.z) || 0;
  truck.laneIndex = data.laneIndex != null ? Number(data.laneIndex) : truck.laneIndex;
  truck.speed = Number(data.speed) || truck.speed;
  truck.level = data.level || truck.level;
  truck.state = data.state || truck.state || 'active';
  truck.age = Number(data.age) || 0;
  truck.brakeTimer = Number(data.brakeTimer) || 0;
  truck.hornTimer = Number(data.hornTimer) || 0;
  truck.areaId = data.areaId || truck.areaId || game.areaId;
  truck.worldVersion = data.v || truck.worldVersion || 0;
  if (truck.root) {
    truck.root.position.set(truck.x, 0, truck.z);
  }
}


function worldApplyEntityData(data) {
  if (!data || !data.eid || data.kind == null) return;
  const kind = data.kind;
  const areaId = data.areaId || game.areaId;
  const existing = worldFindEntity(kind, data.eid);
  if (existing) {
    if (Number(data.v) && Number(existing.entity.worldVersion) > Number(data.v)) return;
    if (kind === 'cat') worldApplyCatData(existing.entity, data);
    else if (kind === 'food') {
      const food = existing.entity;
      food.x = Number(data.x) || 0;
      food.z = Number(data.z) || 0;
      food.life = Math.max(0, Number(data.life) || 0);
      food.worldVersion = data.v || food.worldVersion || 0;
      if (food.root) food.root.position.set(food.x, 0, food.z);
    } else if (kind === 'chocolate') {
      const pickup = existing.entity;
      pickup.x = Number(data.x) || 0;
      pickup.z = Number(data.z) || 0;
      pickup.life = Math.max(0, Number(data.life) || 0);
      pickup.worldVersion = data.v || pickup.worldVersion || 0;
      if (pickup.root) pickup.root.position.set(pickup.x, 0, pickup.z);
    } else if (kind === 'ped') {
      worldApplyPedData(existing.entity, data);
    } else if (kind === 'dog') {
      worldApplyDogData(existing.entity, data);
    } else if (kind === 'truck') {
      worldApplyTruckData(existing.entity, data);
    }
    return;
  }
  worldUseArea(areaId, () => {
    if (kind === 'cat') {
      const cat = spawnCat({
        eid: data.eid, x: data.x, z: data.z, yaw: data.yaw,
        rosterIndex: data.rosterIndex, level: data.level,
        personality: data.personality || undefined,
        combatType: data.combatType, isBoss: data.isBoss,
        bossRegionId: data.bossRegionId, scale: data.scale, seed: data.seed,
      });
      if (cat) {
        cat.x = Number(data.x) || 0;
        cat.z = Number(data.z) || 0;
        cat.yaw = Number(data.yaw) || 0;
        cat.targetYaw = Number(data.targetYaw != null ? data.targetYaw : cat.yaw) || 0;
        const incomingState = data.state || 'idle';
        cat.state = (incomingState === 'scared' || incomingState === 'investigate') ? incomingState : 'idle';
        cat.encounterReadyAt = 0;
        cat.seekingFood = !!data.seekingFood;
        cat.xpReward = data.xpReward != null ? Number(data.xpReward) : cat.xpReward;
        cat.xpGranted = !!data.xpGranted;
        cat.worldVersion = data.v || 0;
        if (data.wander) cat.wander = Object.assign({}, cat.wander || {}, data.wander);
        if (cat.root) cat.root.position.set(cat.x, 0, cat.z);
      }
    } else if (kind === 'food') {
      const food = spawnFood({
        eid: data.eid, x: data.x, z: data.z, type: data.type,
        life: data.life, phase: data.phase, source: data.source,
      });
      if (food) {
        food.areaId = areaId;
        food.worldVersion = data.v || 0;
      }
    } else if (kind === 'chocolate') {
      const pickup = spawnChocolatePickup({
        eid: data.eid, x: data.x, z: data.z, life: data.life, phase: data.phase,
      });
      if (pickup) {
        pickup.areaId = areaId;
        pickup.worldVersion = data.v || 0;
      }
    } else if (kind === 'ped') {
      const ped = spawnPedestrian({
        eid: data.eid, areaId: areaId, x: data.x, z: data.z,
        dirZ: data.dirZ, side: data.side, speed: data.speed,
        colors: data.colors, heldFood: data.heldFood,
        heldFoodType: data.heldFoodType, seed: data.seed, walkPhase: data.walkPhase,
      });
      if (ped) {
        ped.state = data.state || 'walking';
        ped.yaw = Number(data.yaw) || ped.yaw;
        ped.targetYaw = Number(data.targetYaw != null ? data.targetYaw : ped.yaw) || 0;
        ped.fleeTimer = Number(data.fleeTimer) || 0;
        ped.fleeDirX = Number(data.fleeDirX) || 0;
        ped.fleeDirZ = Number(data.fleeDirZ) || 1;
        ped.reaction = data.reaction || '';
        ped.argueTimer = Number(data.argueTimer) || 0;
        ped.photoTimer = Number(data.photoTimer) || 0;
        ped.shockTimer = Number(data.shockTimer) || 0;
        ped.worldVersion = data.v || 0;
        if (ped.root) {
          ped.root.position.set(ped.x, 0, ped.z);
          ped.root.rotation.y = ped.yaw;
        }
      }
    } else if (kind === 'dog') {
      const dog = spawnDog({
        eid: data.eid, areaId: areaId, x: data.x, z: data.z,
        level: data.level, state: data.state, seed: data.seed,
        yaw: data.yaw, dirX: data.dirX, dirZ: data.dirZ,
        patrolTimer: data.patrolTimer,
      });
      if (dog) {
        dog.label = data.label || dog.label;
        dog.state = data.state || dog.state;
        worldApplyDogData(dog, data);
      }
    } else if (kind === 'truck') {
      const truck = spawnTruck({
        eid: data.eid, areaId: areaId, x: data.x, z: data.z,
        laneIndex: data.laneIndex, level: data.level, speed: data.speed,
        cabColor: data.cabColor, cargoColor: data.cargoColor,
      });
      if (truck) {
        truck.state = data.state || 'active';
        truck.age = Number(data.age) || 0;
        worldApplyTruckData(truck, data);
      }
    }
  });
}

function worldApplyPendingSnapshot() {
  const pending = world.pendingSnapshot;
  if (!pending) return;
  worldClearAll();
  worldEnsureAreas();
  world.epoch = pending.epoch || world.epoch;
  world.seed = pending.seed || world.seed;
  world.seq = pending.seq || 0;
  world.version = pending.worldVersion || 0;
  worldApplyEnvironment(pending.environment);
  world.snapshotBuffer = null;
  world.pendingSnapshot = null;
  for (const entity of pending.entities || []) worldApplyEntityData(entity);
  worldSetAreaView(game.areaId);
  world.started = true;
  worldUpdateSharedVisibility();
}

