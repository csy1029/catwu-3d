function updateSpawnTimers(dt) {
  if (!game.autoSpawn || world.shared) return;
  const limits = getLimits();
  const weights = limits.effectiveWeights || getEffectiveSpawnWeights();
  if (!world.shared) ensureRegionBoss();
  if (!world.shared && getNormalCatCount() < limits.maxCats) {
    game.catSpawnTimer -= dt;
    if (game.catSpawnTimer <= 0) {
      const cat = spawnCatAheadRandom();
      game.catSpawnTimer = cat ? weightToInterval(CONFIG.catRespawnDelay, weights.cats) : 0.8;
    }
  } else {
    game.catSpawnTimer = weightToInterval(CONFIG.catRespawnDelay, weights.cats);
  }

  if (game.peds.length < limits.maxPedestrians) {
    game.pedSpawnTimer -= dt;
    if (game.pedSpawnTimer <= 0) {
      const ped = spawnPedestrianAheadRandom();
      game.pedSpawnTimer = weightToInterval(
        randRange(CONFIG.pedRespawnMin, CONFIG.pedRespawnMax),
        weights.pedestrians
      );
      if (!ped) game.pedSpawnTimer = 0.8;
    }
  }

  if (!world.shared && game.foods.length < limits.maxFoods) {
    game.foodSpawnTimer -= dt;
    if (game.foodSpawnTimer <= 0) {
      const x = pickWalkX();
      const z = randomAheadZ(12, 46);
      spawnFood({ x, z, source: 'wild' });
      game.foodSpawnTimer = getFoodSpawnInterval();
    }
  } else {
    game.foodSpawnTimer = Math.max(0.2, game.foodSpawnTimer);
  }

  if (game.trucks.length < limits.maxTrucks) {
    game.truckSpawnTimer -= dt;
    if (game.truckSpawnTimer <= 0) {
      const truck = spawnTruckAheadIfClear();
      game.truckSpawnTimer = truck
        ? weightToInterval(
          randRange(CONFIG.truckSpawnMinInterval, CONFIG.truckSpawnMaxInterval),
          weights.trucks
        )
        : 0.9;
    }
  }

  const dogWeight = Number(weights.dogs) || 0;
  if (CONFIG.dogsEnabled && dogWeight > 0) {
    const maxDogs = Math.max(1, Math.round(Number(CONFIG.maxDogs) || 1));
    if (game.dogs.length < maxDogs) {
      game.dogSpawnTimer -= dt;
      if (game.dogSpawnTimer <= 0) {
        const dog = spawnDogAheadRandom();
        game.dogSpawnTimer = dog ? getDogSpawnDelay(false) : 1.2;
      }
    }
  }
}

function spawnTruckAheadIfClear() {
  const lanes = game.rng() < 0.5 ? [0, 1] : [1, 0];
  const z = Math.min(ENV.maxZ - 4, game.player.z + CONFIG.truckSpawnAhead + randRange(-2, 8));
  for (const laneIndex of lanes) {
    let clear = true;
    for (const truck of game.trucks) {
      if (truck.laneIndex === laneIndex && Math.abs(truck.z - z) < 17) {
        clear = false;
        break;
      }
    }
    if (clear) return spawnTruck({ laneIndex, z });
  }
  return null;
}

function updateTrucks(dt) {
  for (let i = game.trucks.length - 1; i >= 0; i--) {
    const truck = game.trucks[i];
    truck.brakeTimer = Math.max(0, (truck.brakeTimer || 0) - dt);
    truck.hornTimer = Math.max(0, (truck.hornTimer || 0) - dt);
    const factor = truck.brakeTimer > 0
      ? clamp(Number(CONFIG.prankTruckBrakeFactor) || 0.25, 0.05, 1)
      : 1;
    truck.z -= truck.speed * factor * dt;
    if (truck.z < game.player.z - 30 || truck.z < ENV.minZ - 8) {
      removeTruck(truck);
    }
  }
}

function updatePedestrians(dt) {
  for (let i = game.peds.length - 1; i >= 0; i--) {
    const ped = game.peds[i];
    if (ped.state === 'walking') {
      ped.z += ped.dirZ * ped.speed * dt;
      ped.walkPhase += dt * (2.2 + ped.speed * 2.1);
      const minZ = ENV.minZ + 4;
      const maxZ = ENV.maxZ - 4;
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
      ped.fleeTimer -= dt;
      ped.x = clamp(ped.x + ped.fleeDirX * CONFIG.pedFleeSpeed * dt, BOUNDS.minX, BOUNDS.maxX);
      ped.z = clamp(ped.z + ped.fleeDirZ * CONFIG.pedFleeSpeed * dt, ENV.minZ + 1, ENV.maxZ - 1);
      ped.walkPhase += dt * 23;
      ped.yaw = angleLerp(ped.yaw, ped.targetYaw, 1 - Math.exp(-15 * dt));
      if (ped.fleeTimer <= 0) {
        removePedestrian(ped);
        game.pedSpawnTimer = Math.min(game.pedSpawnTimer, randRange(CONFIG.pedRespawnMin, CONFIG.pedRespawnMax));
      }
    } else if (ped.state === 'arguing') {
      ped.argueTimer = Math.max(0, (ped.argueTimer || 0) - dt);
      const dx = game.player.x - ped.x;
      const dz = game.player.z - ped.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > 0.65) {
        const step = Math.min(d - 0.65, (Number(CONFIG.pedArgueSpeed) || 2.8) * dt);
        ped.x = clamp(ped.x + (dx / d) * step, BOUNDS.minX, BOUNDS.maxX);
        ped.z = clamp(ped.z + (dz / d) * step, ENV.minZ + 1, ENV.maxZ - 1);
        ped.walkPhase += dt * 15;
      }
      ped.targetYaw = Math.atan2(dx, dz);
      ped.yaw = angleLerp(ped.yaw, ped.targetYaw, 1 - Math.exp(-12 * dt));
      if (ped.argueTimer <= 0) ped.state = 'walking';
    } else if (ped.state === 'photo') {
      ped.photoTimer = Math.max(0, (ped.photoTimer || 0) - dt);
      ped.targetYaw = yawTo(ped.x, ped.z, game.player.x, game.player.z);
      ped.yaw = angleLerp(ped.yaw, ped.targetYaw, 1 - Math.exp(-10 * dt));
      if (ped.photoTimer <= 0) ped.state = 'walking';
    } else if (ped.state === 'shocked') {
      ped.shockTimer = Math.max(0, (ped.shockTimer || 0) - dt);
      if (ped.shockTimer <= 0) ped.state = 'walking';
    }
  }
}

function updateDogChocolateLure(dog, lure, dt) {
  const dx = lure.x - dog.x;
  const dz = lure.z - dog.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  dog.targetYaw = Math.atan2(dx, dz);
  if (d <= CONFIG.chocolateLureEatRange) {
    removeChocolateLure(lure);
    dog.state = 'distracted';
    dog.lureTargetId = null;
    dog.distractTimer = Math.max(0.1, Number(CONFIG.chocolateDistractSeconds) || 8);
    dog.ignoreUntil = Math.max(dog.ignoreUntil || 0, game.clock + dog.distractTimer);
    dog.loseTimer = 0;
    showToast('大狗吃下巧克力，暂时不追了', 1.7);
    return 0;
  }
  const speed = Math.max(0.1, Number(CONFIG.chocolateLureSpeed) || 5.2);
  const step = Math.min(d, speed * dt);
  dog.x = clamp(dog.x + (dx / d) * step, BOUNDS.minX, BOUNDS.maxX);
  dog.z = clamp(dog.z + (dz / d) * step, BOUNDS.minZ + 1, BOUNDS.maxZ - 1);
  return speed;
}

function updateDogs(dt) {
  if (!CONFIG.dogsEnabled || !game.player) return;
  const player = game.player;
  for (let i = game.dogs.length - 1; i >= 0; i--) {
    const dog = game.dogs[i];
    dog.biteCooldown = Math.max(0, (dog.biteCooldown || 0) - dt);
    const dx = player.x - dog.x;
    const dz = player.z - dog.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const safe = game.clock < (dog.ignoreUntil || 0) || isPlayerOnRoof();
    let speed = CONFIG.dogPatrolSpeed;

    const activeLure = CONFIG.chocolateEnabled && dog.state !== 'retreat' && dog.state !== 'distracted'
      ? findNearestChocolateLure(dog.x, dog.z, CONFIG.chocolateLureRadius)
      : null;

    if (dog.state === 'distracted') {
      dog.distractTimer = Math.max(0, (dog.distractTimer || 0) - dt);
      speed = 0;
      if (dog.distractTimer <= 0) {
        dog.state = 'patrol';
        dog.lureTargetId = null;
        dog.loseTimer = 0;
        dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
      }
    } else if (dog.state === 'lured') {
      const target = dog.lureTargetId != null
        ? game.chocolateLures.find((lure) => lure.id === dog.lureTargetId) || null
        : null;
      if (!target) {
        dog.state = 'patrol';
        dog.lureTargetId = null;
        dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
        speed = 0;
      } else {
        speed = updateDogChocolateLure(dog, target, dt);
      }
    } else if (activeLure && !safe) {
      dog.state = 'lured';
      dog.lureTargetId = activeLure.id;
      dog.loseTimer = 0;
      showToast('大狗闻到巧克力了！', 1.2);
      speed = updateDogChocolateLure(dog, activeLure, dt);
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
      if (!safe && dist <= getDogAggroRange()) {
        dog.state = 'alert';
        dog.alertTimer = CONFIG.dogAlertSeconds;
        dog.loseTimer = 0;
        dog.targetYaw = Math.atan2(dx, dz);
        showToast('大狗盯上老吴了！', 1.3);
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
      dog.targetYaw = Math.atan2(dx, dz);
        if (safe || dist > getDogAggroRange() * 1.5) {
        dog.state = 'patrol';
        dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
      } else {
        dog.alertTimer -= dt;
        if (dog.alertTimer <= 0) {
          dog.state = 'chase';
          dog.loseTimer = 0;
          showToast('大狗开始追老吴了！快跑、哈气或躲进猫屋', 1.6);
        }
      }
      speed = 0;
    } else if (dog.state === 'chase') {
      if (safe) {
        dog.state = 'patrol';
        dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
      } else {
        if (dist > CONFIG.dogGiveUpRange) {
          dog.loseTimer += dt;
          if (dog.loseTimer >= CONFIG.dogGiveUpSeconds) {
            dog.state = 'patrol';
            dog.ignoreUntil = Math.max(dog.ignoreUntil || 0, game.clock + 1.2);
            dog.patrolTimer = randRange(CONFIG.dogPatrolTurnMin, CONFIG.dogPatrolTurnMax);
            continue;
          }
        } else {
          dog.loseTimer = 0;
        }
        if (dist <= CONFIG.dogBiteRange) {
          if (dog.biteCooldown <= 0) {
            if (game.level <= (dog.level || 1)) {
              beginDogSwallow(dog, { reason: 'level' });
              return;
            }
            if (CONFIG.dogDuelEnabled) {
              startDogDuel(dog);
              return;
            }
            counterKillDog(dog);
            return;
          }
          speed = 0;
        } else {
          const chaseSpeed = CONFIG.dogChaseSpeed;
          dog.x = clamp(dog.x + (dx / dist) * chaseSpeed * dt, BOUNDS.minX, BOUNDS.maxX);
          dog.z = clamp(dog.z + (dz / dist) * chaseSpeed * dt, BOUNDS.minZ + 1, BOUNDS.maxZ - 1);
          dog.targetYaw = Math.atan2(dx, dz);
          speed = chaseSpeed;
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
    }
    dog.yaw = angleLerp(dog.yaw, dog.targetYaw, 1 - Math.exp(-8 * dt));
    dog.walkPhase += dt * (2.4 + speed * 1.7);
  }
}

function updateFoods(dt) {
  for (let i = game.foods.length - 1; i >= 0; i--) {
    const food = game.foods[i];
    food.life -= dt;
    if (food.life <= 0) removeFood(food);
  }
}

