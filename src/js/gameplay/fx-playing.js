function applyHitFeedback(target, attacker, options) {
  if (!target || !target.root) return;
  const opts = options || {};
  const targetPos = target.root.position;
  const attackerPos = attacker && attacker.root ? attacker.root.position : targetPos;
  let dx = targetPos.x - attackerPos.x;
  let dz = targetPos.z - attackerPos.z;
  let length = Math.hypot(dx, dz);
  if (length < 0.001) {
    dx = Math.sin(Number(target.yaw) || 0);
    dz = Math.cos(Number(target.yaw) || 0);
    length = 1;
  }
  target.fxHit = {
    age: 0,
    duration: Math.max(0.18, Number(opts.duration) || 0.4),
    dirX: dx / length,
    dirZ: dz / length,
    knockback: Math.max(0, Number(opts.knockback != null ? opts.knockback : CONFIG.hitKnockback) || 0),
    shake: Math.max(0, Number(opts.shake != null ? opts.shake : CONFIG.hitShake) || 0),
  };
  spawnHitFlashFx(target);
}

function startCatGrapple(cat, duration) {
  if (!cat || !cat.root) return false;
  game.grapple = {
    kind: 'cat',
    cat,
    age: 0,
    duration: Math.max(0.2, Number(duration) || Number(CONFIG.catGrappleDuration) || 0.85),
  };
  return true;
}

function startPvpGrapple(remote, duration) {
  if (!remote || !remote.root) return false;
  game.grapple = {
    kind: 'pvp',
    remote,
    cat: null,
    age: 0,
    duration: duration == null ? Infinity : Math.max(0.2, Number(duration) || 0.85),
  };
  return true;
}

function spawnFightDust(other, duration) {
  if (!game.player || !other || !other.root) return null;
  const x = (game.player.root.position.x + other.root.position.x) * 0.5;
  const z = (game.player.root.position.z + other.root.position.z) * 0.5;
  return spawnDustFx(x, z, { duration: duration == null ? CONFIG.dustLifetime : duration });
}

function updateGrapple(dt) {
  if (!game.grapple) return;
  const grapple = game.grapple;
  if (grapple.kind === 'pvp') {
    if (!grapple.remote || !network.remote.has(game.pvp.opponentId)) {
      game.grapple = null;
      return;
    }
  } else if (!grapple.cat || grapple.cat.state === 'removed') {
    game.grapple = null;
    return;
  }
  grapple.age += dt;
  if (grapple.age >= grapple.duration) game.grapple = null;
}

function getGrappleOffset(target) {
  const grapple = game.grapple;
  if (!grapple || !target) return { x: 0, z: 0, rot: 0 };
  const other = grapple.kind === 'pvp' ? grapple.remote : grapple.cat;
  if (!other || !other.root) return { x: 0, z: 0, rot: 0 };
  if (target !== game.player && target !== other) return { x: 0, z: 0, rot: 0 };
  const t = clamp(grapple.age / grapple.duration, 0, 1);
  const a = other.root.position;
  const b = game.player && game.player.root ? game.player.root.position : a;
  let dx = a.x - b.x;
  let dz = a.z - b.z;
  let length = Math.hypot(dx, dz);
  if (length < 0.001) {
    dx = 1;
    dz = 0;
    length = 1;
  }
  const nx = dx / length;
  const nz = dz / length;
  const toward = Math.sin(Math.PI * t) * Math.max(0, Number(CONFIG.catGrappleOverlap) || 0.32);
  const jitter = Math.sin(t * Math.PI * 9) * Math.max(0, Number(CONFIG.catGrappleJitter) || 0.06);
  const side = target === game.player ? 1 : -1;
  return {
    x: nx * toward + (-nz) * jitter * side,
    z: nz * toward + nx * jitter * side,
    rot: Math.sin(t * Math.PI * 8) * 0.045,
  };
}

function getHitVisualOffset(target) {
  const hit = target && target.fxHit;
  if (!hit) return { x: 0, z: 0, rot: 0 };
  const t = clamp(hit.age / hit.duration, 0, 1);
  const push = Math.sin(Math.PI * t) * (hit.knockback || 0);
  const shake = Math.sin(t * Math.PI * 9) * (hit.shake || 0) * (1 - t);
  return { x: hit.dirX * push, z: hit.dirZ * push, rot: shake };
}

function updateHitFeedback(dt) {
  const targets = [game.player];
  for (const cat of game.cats) targets.push(cat);
  for (const remote of network.remote.values()) targets.push(remote);
  for (const target of targets) {
    if (!target || !target.fxHit) continue;
    target.fxHit.age += dt;
    if (target.fxHit.age >= target.fxHit.duration) delete target.fxHit;
  }
}

function updateTempFx(dt) {
  for (let i = game.tempFx.length - 1; i >= 0; i--) {
    const entry = game.tempFx[i];
    entry.age += dt;
    const t = clamp(entry.age / entry.duration, 0, 1);
    if (t >= 1) {
      recycleTempFx(entry);
      game.tempFx.splice(i, 1);
      continue;
    }
    if (entry.kind === 'claw') {
      const grow = easeOutCubic(clamp(t / 0.28, 0, 1));
      const fade = easeOutCubic(clamp((t - 0.58) / 0.42, 0, 1));
      entry.group.scale.setScalar(entry.baseScale * (0.15 + 0.85 * grow) * (1 - 0.8 * fade));
      entry.group.rotation.z = Math.sin(t * Math.PI * 2) * 0.28;
      entry.material.opacity = 0.95 * (1 - fade * 0.92);
    } else if (entry.kind === 'flash') {
      const scale = 0.8 + t * 0.7;
      entry.group.scale.set(scale, scale * 1.1, scale);
      entry.material.opacity = Math.max(0, (1 - t) * 0.5);
    } else if (entry.kind === 'dust') {
      const spreadT = easeOutCubic(t);
      for (const particle of entry.particles) {
        if (!particle.mesh.visible) continue;
        const localT = clamp((entry.age - particle.delay) / Math.max(0.1, entry.duration - particle.delay), 0, 1);
        const rise = entry.rise * easeOutCubic(localT);
        particle.mesh.position.set(
          particle.dirX * spreadT,
          rise + Math.sin(localT * Math.PI * 2 + particle.phase) * 0.04,
          particle.dirZ * spreadT
        );
        particle.mesh.scale.setScalar(particle.puff * (0.4 + spreadT * 1.15));
      }
      entry.material.opacity = Math.max(0, (1 - t) * 0.55);
    }
  }
}

function updatePlaying(dt) {
  const player = game.player;
  game.gumCooldown = Math.max(0, game.gumCooldown - dt);
  game.hissCooldown = Math.max(0, game.hissCooldown - dt);
  game.encounterCooldown = Math.max(0, game.encounterCooldown - dt);
  game.areaSwitchCooldown = Math.max(0, game.areaSwitchCooldown - dt);
  game.prankChainCooldown = Math.max(0, (game.prankChainCooldown || 0) - dt);

  const input = getMoveInput();
  const moving = input.len > 0.08;
  const onRoof = isPlayerOnRoof();
  player.moving = moving;
  if (moving) {
    const factor = getSpeedFactor();
    const step = getMoveSpeed() * factor * getPlayerSpeedBuffMultiplier() * dt;
    if (onRoof) {
      const roof = getRoofById(player.roofId);
      if (roof) {
        player.x = clamp(player.x + input.x * step, roof.minX, roof.maxX);
        player.z = clamp(player.z + input.z * step, roof.minZ, roof.maxZ);
      }
    } else if (game.location === 'interior') {
      const interior = getCurrentInterior();
      if (interior && interior.bounds) {
        player.x = clamp(player.x + input.x * step, interior.bounds.minX, interior.bounds.maxX);
        player.z = clamp(player.z + input.z * step, interior.bounds.minZ, interior.bounds.maxZ);
      }
    } else {
      let nextZ = clamp(player.z + input.z * step, BOUNDS.minZ, BOUNDS.maxZ);
      if (Math.abs(player.x) > BOUNDS.maxX) {
        // 已经走到建筑前的门廊时，Z 方向停在门廊范围内，避免被夹回人行道造成瞬移。
        const side = player.x > 0 ? 1 : -1;
        const recessHouse = HOUSES.find((house) => house.side === side &&
          Math.abs(player.z - house.doorZ) <= CONFIG.houseApproachHalfDepth);
        if (recessHouse) {
          nextZ = clamp(
            nextZ,
            recessHouse.doorZ - CONFIG.houseApproachHalfDepth,
            recessHouse.doorZ + CONFIG.houseApproachHalfDepth
          );
        }
      }
      const streetBounds = getPlayerStreetBoundsAt(nextZ);
      player.x = clamp(player.x + input.x * step, streetBounds.minX, streetBounds.maxX);
      player.z = nextZ;
    }
    player.targetYaw = Math.atan2(input.x, input.z);
    player.walkPhase += dt * (3.5 + 8.5 * factor) * input.len;
    player.moveAmount = input.len;
  } else {
    player.moveAmount = 0;
  }
  if (!onRoof && tryTransitionArea(input)) return;

  let stamina = game.stamina + getStaminaRegenPerSecond() * dt;
  if (moving) stamina -= getStaminaDrainPerSecond() * dt * clamp(input.len, 0, 1);
  game.stamina = clamp(stamina, 0, getMaxStamina());
  const rejuvenationStacks = getSkillStacks('rejuvenation');
  if (rejuvenationStacks > 0 && game.hp < getMaxHp()) {
    game.hp = Math.min(getMaxHp(), game.hp + SKILL_TUNING.rejuvenationHpPerSecond * rejuvenationStacks * dt);
  }
  player.speedFactor = getSpeedFactor();

  if (game.location === 'interior') {
    game.coldTimer = 0;
  game.nearPed = null;
  game.nearCat = null;
  game.nearDog = null;
  game.nearFood = null;
    updateHouseHiddenItemPickup();
    updateInteractionState();
    return;
  }

  updateCurrentRegionState();
  updateSpawnTimers(dt);
  if (!world.shared) updateTrucks(dt);
  if (!onRoof && checkTruckCollision()) return;
  if (!world.shared) {
    updatePedestrians(dt);
    updateDogs(dt);
  }
  if (game.mode !== 'playing') return;
  if (!world.shared) updateFoods(dt);
  updateCounterLoot(dt);
  if (!world.shared) {
    updateCatPrankReactions(dt);
    updateCatPersonalityBehavior(dt);
    updateCatWander(dt);
  } else {
    worldUpdateChocolatePickup(dt);
  }

  game.nearPed = onRoof ? null : findNearestPedInRange(getHissRange());
  game.nearCat = onRoof ? null : findNearestIdleCatInRange(getHissRange());
  game.nearDog = onRoof ? null : findNearestDogInRange(getHissRange());
  game.nearFood = onRoof ? null : findNearestFoodInRange(CONFIG.foodEatDistance);
  if (!onRoof) tryStealPedFood();
  updateRoofCachePickup();
  updateInteractionState();

  if (!onRoof && game.encounterCooldown <= 0) {
    for (const cat of game.cats) {
      if (cat.state !== 'idle') continue;
      if (dist2D(player.x, player.z, cat.x, cat.z) > getCatEncounterRange()) continue;
      if (game.clock < (cat.encounterReadyAt || 0)) continue;
      if (attemptEncounter(cat)) {
        return;
      }
    }
  }
}

function updateMenu(dt) {
  // 开始界面背景保持轻微动态：行人散步、卡车驶过，不做碰撞与遭遇判定。
  for (const truck of game.trucks) {
    truck.z -= truck.speed * dt;
    if (truck.z < game.player.z - 24) {
      truck.z = game.player.z + randRange(42, 58);
      truck.laneIndex = game.rng() < 0.5 ? 0 : 1;
      truck.x = ENV.laneX[truck.laneIndex];
    }
  }
  for (const ped of game.peds) {
    if (ped.state !== 'walking') continue;
    ped.z += ped.dirZ * ped.speed * dt;
    ped.walkPhase += dt * (2.2 + ped.speed * 2.1);
    if (ped.z > ENV.maxZ - 4) { ped.z = ENV.maxZ - 4; ped.dirZ = -1; ped.targetYaw = Math.PI; }
    if (ped.z < ENV.minZ + 4) { ped.z = ENV.minZ + 4; ped.dirZ = 1; ped.targetYaw = 0; }
    ped.yaw = angleLerp(ped.yaw, ped.targetYaw, 1 - Math.exp(-9 * dt));
  }
}

