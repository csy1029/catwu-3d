function worldUpdateAreaPeds(store, areaId, dt, ref) {
  const limits = getLimits();
  for (let i = store.peds.length - 1; i >= 0; i--) {
    const ped = store.peds[i];
    if (ped.state === 'walking') {
      ped.z += ped.dirZ * ped.speed * dt;
      ped.walkPhase += dt * (2.2 + ped.speed * 2.1);
      const minZ = BOUNDS.minZ + 4;
      const maxZ = BOUNDS.maxZ - 4;
      if (ped.z > maxZ) {
        ped.z = maxZ;
        ped.dirZ = -1;
        ped.targetYaw = Math.PI;
      } else if (ped.z < minZ) {
        ped.z = minZ;
        ped.dirZ = 1;
        ped.targetYaw = 0;
      }
      ped.x = clamp(ped.x, BOUNDS.minX, BOUNDS.maxX);
      ped.yaw = angleLerp(ped.yaw, ped.targetYaw, 1 - Math.exp(-9 * dt));
    } else if (ped.state === 'fleeing') {
      ped.fleeTimer = Math.max(0, (ped.fleeTimer || 0) - dt);
      ped.x = clamp(ped.x + (ped.fleeDirX || 0) * CONFIG.pedFleeSpeed * dt, BOUNDS.minX, BOUNDS.maxX);
      ped.z = clamp(ped.z + (ped.fleeDirZ || 0) * CONFIG.pedFleeSpeed * dt, BOUNDS.minZ + 1, BOUNDS.maxZ - 1);
      ped.walkPhase += dt * 23;
      ped.yaw = angleLerp(ped.yaw, ped.targetYaw, 1 - Math.exp(-15 * dt));
      if (ped.fleeTimer <= 0) {
        if (game.peds.indexOf(ped) >= 0) game.peds.splice(game.peds.indexOf(ped), 1);
        destroyPedestrian(ped);
        store.pedSpawnTimer = Math.min(store.pedSpawnTimer || 0, randRange(CONFIG.pedRespawnMin, CONFIG.pedRespawnMax));
      }
    } else if (ped.state === 'arguing') {
      ped.argueTimer = Math.max(0, (ped.argueTimer || 0) - dt);
      if (ref) {
        const dx = ref.x - ped.x;
        const dz = ref.z - ped.z;
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > 0.65) {
          const step = Math.min(d - 0.65, (Number(CONFIG.pedArgueSpeed) || 2.8) * dt);
          ped.x = clamp(ped.x + (dx / d) * step, BOUNDS.minX, BOUNDS.maxX);
          ped.z = clamp(ped.z + (dz / d) * step, BOUNDS.minZ + 1, BOUNDS.maxZ - 1);
          ped.walkPhase += dt * 15;
        }
        ped.targetYaw = Math.atan2(dx, dz);
      }
      ped.yaw = angleLerp(ped.yaw, ped.targetYaw, 1 - Math.exp(-12 * dt));
      if (ped.argueTimer <= 0) ped.state = 'walking';
    } else if (ped.state === 'photo') {
      ped.photoTimer = Math.max(0, (ped.photoTimer || 0) - dt);
      if (ref) ped.targetYaw = yawTo(ped.x, ped.z, ref.x, ref.z);
      ped.yaw = angleLerp(ped.yaw, ped.targetYaw, 1 - Math.exp(-10 * dt));
      if (ped.photoTimer <= 0) ped.state = 'walking';
    } else if (ped.state === 'shocked') {
      ped.shockTimer = Math.max(0, (ped.shockTimer || 0) - dt);
      if (ped.shockTimer <= 0) ped.state = 'walking';
    }
    if (ped.root) {
      ped.root.position.set(ped.x, 0, ped.z);
      ped.root.rotation.y = ped.yaw;
    }
  }
  if (game.autoSpawn && store.peds.length < limits.maxPedestrians) {
    store.pedSpawnTimer -= dt;
    if (store.pedSpawnTimer <= 0) {
      const pos = worldRandomAreaPosition(areaId);
      const ped = spawnPedestrian({ x: pos.x, z: pos.z, side: Math.sign(pos.x) || 1, dirZ: game.rng() < 0.5 ? -1 : 1 });
      store.pedSpawnTimer = ped ? randRange(CONFIG.pedRespawnMin, CONFIG.pedRespawnMax) : 0.8;
    }
  } else if (game.autoSpawn) {
    store.pedSpawnTimer = Math.max(0.2, store.pedSpawnTimer);
  }
}

function worldUpdateAreaTrucks(store, areaId, dt) {
  const limits = getLimits();
  for (let i = store.trucks.length - 1; i >= 0; i--) {
    const truck = store.trucks[i];
    truck.brakeTimer = Math.max(0, (truck.brakeTimer || 0) - dt);
    truck.hornTimer = Math.max(0, (truck.hornTimer || 0) - dt);
    truck.age = (truck.age || 0) + dt;
    const factor = truck.brakeTimer > 0
      ? clamp(Number(CONFIG.prankTruckBrakeFactor) || 0.25, 0.05, 1)
      : 1;
    truck.z -= truck.speed * factor * dt;
    if (truck.z < BOUNDS.minZ - 8) {
      if (game.trucks.indexOf(truck) >= 0) game.trucks.splice(game.trucks.indexOf(truck), 1);
      if (truck.labelSprite) disposeNameSprite(truck.labelSprite);
      if (truck.root && truck.root.parent) truck.root.parent.remove(truck.root);
    }
  }
  if (game.autoSpawn && store.trucks.length < limits.maxTrucks) {
    store.truckSpawnTimer -= dt;
    if (store.truckSpawnTimer <= 0) {
      const laneIndex = game.rng() < 0.5 ? 0 : 1;
      const z = BOUNDS.maxZ - 4;
      const truck = spawnTruck({ laneIndex, z });
      const weights = getEffectiveSpawnWeights(areaId);
      store.truckSpawnTimer = truck
        ? weightToInterval(randRange(CONFIG.truckSpawnMinInterval, CONFIG.truckSpawnMaxInterval), weights.trucks)
        : 0.9;
    }
  } else if (game.autoSpawn) {
    store.truckSpawnTimer = Math.max(0.2, store.truckSpawnTimer);
  }
}

function worldFindDog() {
  for (const area of WORLD_AREAS) {
    const store = worldArea(area.id);
    if (store.dogs.length) return { dog: store.dogs[0], store, areaId: area.id };
  }
  return null;
}

function worldUpdateDogAI(dog, areaId, dt, ref) {
  if (!dog || !CONFIG.dogsEnabled) return;
  dog.biteCooldown = Math.max(0, (dog.biteCooldown || 0) - dt);
  const dx = ref ? ref.x - dog.x : 0;
  const dz = ref ? ref.z - dog.z : 1;
  const dist = ref ? Math.sqrt(dx * dx + dz * dz) : Infinity;
  const safe = game.clock < (dog.ignoreUntil || 0);
  let speed = CONFIG.dogPatrolSpeed;
  if (dog.state === 'distracted') {
    dog.distractTimer = Math.max(0, (dog.distractTimer || 0) - dt);
    speed = 0;
    if (dog.distractTimer <= 0) {
      dog.state = 'patrol';
      dog.loseTimer = 0;
      dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
    }
  } else if (dog.state === 'investigate') {
    dog.investigateTimer = Math.max(0, (dog.investigateTimer || 0) - dt);
    const ix = (dog.investigateX != null ? dog.investigateX : dog.x) - dog.x;
    const iz = (dog.investigateZ != null ? dog.investigateZ : dog.z) - dog.z;
    const idist = Math.sqrt(ix * ix + iz * iz);
    if (idist > 1.15) {
      const step = Math.min(idist - 1.15, Math.max(1.5, CONFIG.dogPatrolSpeed * 0.9) * dt);
      dog.x = clamp(dog.x + (ix / idist) * step, BOUNDS.minX, BOUNDS.maxX);
      dog.z = clamp(dog.z + (iz / idist) * step, BOUNDS.minZ + 1, BOUNDS.maxZ - 1);
      dog.targetYaw = Math.atan2(ix, iz);
      speed = Math.max(1.5, CONFIG.dogPatrolSpeed * 0.9);
    } else {
      dog.targetYaw = Math.atan2(ix, iz);
    }
    if (dog.investigateTimer <= 0) {
      dog.state = 'patrol';
      dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
    }
  } else if (dog.state === 'patrol') {
    if (!safe && ref && dist <= getDogAggroRange()) {
      dog.state = 'alert';
      dog.alertTimer = CONFIG.dogAlertSeconds;
      dog.loseTimer = 0;
      dog.targetYaw = Math.atan2(dx, dz);
    } else {
      dog.patrolTimer -= dt;
      if (dog.patrolTimer <= 0) {
        const angle = game.rng() * TAU;
        dog.dirX = Math.sin(angle);
        dog.dirZ = Math.cos(angle);
        dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
      }
      const nextX = dog.x + dog.dirX * CONFIG.dogPatrolSpeed * dt;
      const nextZ = dog.z + dog.dirZ * CONFIG.dogPatrolSpeed * dt;
      if (nextX < BOUNDS.minX || nextX > BOUNDS.maxX || nextZ < BOUNDS.minZ + 2 || nextZ > BOUNDS.maxZ - 2) {
        dog.dirX *= -1;
        dog.dirZ *= -1;
        dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
      }
      dog.x = clamp(dog.x + dog.dirX * CONFIG.dogPatrolSpeed * dt, BOUNDS.minX, BOUNDS.maxX);
      dog.z = clamp(dog.z + dog.dirZ * CONFIG.dogPatrolSpeed * dt, BOUNDS.minZ + 2, BOUNDS.maxZ - 2);
      dog.targetYaw = Math.atan2(dog.dirX, dog.dirZ);
      speed = CONFIG.dogPatrolSpeed;
    }
  } else if (dog.state === 'alert') {
    if (ref) dog.targetYaw = Math.atan2(dx, dz);
    if (safe || !ref || dist > getDogAggroRange() * 1.5) {
      dog.state = 'patrol';
      dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
    } else {
      dog.alertTimer -= dt;
      if (dog.alertTimer <= 0) {
        dog.state = 'chase';
        dog.loseTimer = 0;
      }
    }
    speed = 0;
  } else if (dog.state === 'chase') {
    if (safe || !ref) {
      dog.state = 'patrol';
      dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
    } else {
      if (dist > CONFIG.dogGiveUpRange) {
        dog.loseTimer += dt;
        if (dog.loseTimer >= CONFIG.dogGiveUpSeconds) {
          dog.state = 'patrol';
          dog.ignoreUntil = Math.max(dog.ignoreUntil || 0, game.clock + 1.2);
          dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
          speed = 0;
        }
      } else {
        dog.loseTimer = 0;
      }
      if (dog.state === 'chase') {
        if (dist <= CONFIG.dogBiteRange) {
          dog.targetYaw = Math.atan2(dx, dz);
          speed = 0;
        } else if (dist > 0.001) {
          dog.x = clamp(dog.x + (dx / dist) * CONFIG.dogChaseSpeed * dt, BOUNDS.minX, BOUNDS.maxX);
          dog.z = clamp(dog.z + (dz / dist) * CONFIG.dogChaseSpeed * dt, BOUNDS.minZ + 1, BOUNDS.maxZ - 1);
          dog.targetYaw = Math.atan2(dx, dz);
          speed = CONFIG.dogChaseSpeed;
        }
      }
    }
  } else if (dog.state === 'retreat') {
    dog.retreatTimer -= dt;
    dog.x = clamp(dog.x + dog.dirX * CONFIG.dogRetreatSpeed * dt, BOUNDS.minX, BOUNDS.maxX);
    dog.z = clamp(dog.z + dog.dirZ * CONFIG.dogRetreatSpeed * dt, BOUNDS.minZ + 1, BOUNDS.maxZ - 1);
    dog.targetYaw = Math.atan2(dog.dirX, dog.dirZ);
    speed = CONFIG.dogRetreatSpeed;
    if (dog.retreatTimer <= 0) {
      dog.state = 'patrol';
      dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
    }
  } else {
    dog.state = 'patrol';
    dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
  }
  dog.yaw = angleLerp(dog.yaw, dog.targetYaw, 1 - Math.exp(-8 * dt));
  dog.walkPhase += dt * (2.4 + speed * 1.7);
  if (dog.root) {
    dog.root.position.set(dog.x, 0, dog.z);
    dog.root.rotation.y = dog.yaw;
  }
}

