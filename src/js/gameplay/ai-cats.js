// ============================================================
// 世界更新
// ============================================================
function getMoveInput() {
  let x = 0;
  let z = 0;
  // 镜头从老吴身后朝 +Z 看，因此屏幕“左”对应世界 +X，屏幕“右”对应世界 -X。
  if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) x += 1;
  if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) x -= 1;
  if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) z += 1;
  if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) z -= 1;
  x -= joystick.x;
  z += joystick.z;
  const len = Math.sqrt(x * x + z * z);
  if (len > 1) {
    x /= len;
    z /= len;
  }
  const yaw = game.location === 'street' && game.camera ? Number(game.camera.yaw) || 0 : 0;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    x: x * cos + z * sin,
    z: x * sin + z * cos,
    len: Math.min(1, len),
  };
}

// 模块 1：贪吃性格会缓慢靠近附近食物；其他性格不影响移动。
function getCatWanderBounds() {
  const regions = getRegionsForArea(game.areaId);
  const minZ = regions.length ? regions[0].minZ : BOUNDS.minZ;
  const maxZ = regions.length ? regions[regions.length - 1].maxZ : BOUNDS.maxZ;
  return {
    minX: BOUNDS.minX + 0.25,
    maxX: BOUNDS.maxX - 0.25,
    minZ: minZ + 2,
    maxZ: maxZ - 2,
  };
}

function getCatWanderHz() {
  const small = coarsePointer ||
    window.innerWidth < 900 ||
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) ||
    (navigator.deviceMemory && navigator.deviceMemory <= 2);
  return Math.max(2, Number(small ? CONFIG.catWanderMobileHz : CONFIG.catWanderUpdateHz) || (small ? 10 : 24));
}

function pickCatWanderTarget(cat) {
  const bounds = getCatWanderBounds();
  const minDistance = Math.max(0.5, Number(CONFIG.catWanderPointMinDistance) || 2.2);
  const maxRadius = Math.max(minDistance + 0.2, Number(CONFIG.catWanderRadius) || 7);
  const spacing = Math.max(0.2, Number(CONFIG.catWanderPointSpacing) || 1.2);
  for (let attempt = 0; attempt < 10; attempt++) {
    const angle = game.rng() * TAU;
    const distance = randRange(minDistance, maxRadius);
    const tx = clamp(cat.x + Math.cos(angle) * distance, bounds.minX, bounds.maxX);
    const tz = clamp(cat.z + Math.sin(angle) * distance, bounds.minZ, bounds.maxZ);
    if (dist2D(cat.x, cat.z, tx, tz) < minDistance * 0.55) continue;
    let clear = true;
    for (const other of game.cats) {
      if (other === cat) continue;
      if (dist2D(tx, tz, other.x, other.z) < spacing) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    cat.wander.mode = 'move';
    cat.wander.targetX = tx;
    cat.wander.targetZ = tz;
    cat.wander.timer = 0;
    cat.wander.speed = Math.max(0.25, Number(CONFIG.catWanderSpeed) || 1.25);
    cat.wander.wary = false;
    return true;
  }
  // 兜底：避免多只猫扎堆时间距检测全部失败而永久停住不动
  const fallbackAngle = game.rng() * TAU;
  const fallbackDist = randRange(minDistance * 0.7, maxRadius * 0.8);
  cat.wander.mode = 'move';
  cat.wander.targetX = clamp(cat.x + Math.cos(fallbackAngle) * fallbackDist, bounds.minX, bounds.maxX);
  cat.wander.targetZ = clamp(cat.z + Math.sin(fallbackAngle) * fallbackDist, bounds.minZ, bounds.maxZ);
  cat.wander.timer = 0;
  cat.wander.speed = Math.max(0.25, Number(CONFIG.catWanderSpeed) || 1.25);
  cat.wander.wary = false;
  return true;
}

function getCatWanderDanger(cat) {
  const radius = Math.max(1, Number(CONFIG.catWanderDangerRadius) || 4.5);
  let dx = 0;
  let dz = 0;
  let found = false;
  for (const dog of game.dogs) {
    if (dog.state !== 'alert' && dog.state !== 'chase') continue;
    const d = dist2D(cat.x, cat.z, dog.x, dog.z);
    if (d > radius) continue;
    const len = Math.max(0.001, d);
    dx += (cat.x - dog.x) / len;
    dz += (cat.z - dog.z) / len;
    found = true;
  }
  for (const truck of game.trucks) {
    const d = dist2D(cat.x, cat.z, truck.x, truck.z);
    if (d > radius * 0.85) continue;
    const len = Math.max(0.001, d);
    dx += (cat.x - truck.x) / len;
    dz += (cat.z - truck.z) / len;
    found = true;
  }
  if (!found) return null;
  const length = Math.hypot(dx, dz);
  if (length < 0.001) return null;
  return { x: dx / length, z: dz / length };
}

function updateCatWander(dt) {
  if (!CONFIG.catWanderEnabled) return;
  const bounds = getCatWanderBounds();
  const stepDt = Math.min(Math.max(0, dt), 0.1);
  const canAggro = !world.shared && game.mode === 'playing' && game.location === 'street' &&
    !isPlayerOnRoof() && game.player && game.encounterCooldown <= 0;
  for (const cat of game.cats) {
    if (cat.state !== 'idle' || cat.seekingFood) {
      cat.chasingPlayer = false;
      cat.moveSpeed = cat.seekingFood && cat.personality ? (Number(cat.personality.foodSeekSpeed) || 1.2) : 0;
      continue;
    }
    if (!cat.wander) {
      cat.wander = { mode: 'pause', timer: 0.4, targetX: cat.x, targetZ: cat.z, speed: CONFIG.catWanderSpeed };
    }
    const wasChasing = !!cat.chasingPlayer;
    cat.chasingPlayer = false;
    cat.moveSpeed = 0;
    const wander = cat.wander;
    const danger = getCatWanderDanger(cat);
    const pId = cat.personality ? cat.personality.id : 'lazy';
    const hasNearbyFood = pId === 'glutton' && game.foods.some((f) => dist2D(cat.x, cat.z, f.x, f.z) <= 4.6);
    const aggroRange = cat.isBoss ? 8.8
      : pId === 'aggressive' ? 7.6
      : pId === 'glutton' ? (hasNearbyFood ? 5.2 : 4.2)
      : pId === 'timid' ? 0
      : 3.2;
    const chaseSpeed = cat.isBoss ? 3.1
      : pId === 'aggressive' ? 2.85
      : pId === 'glutton' ? (hasNearbyFood ? 2.5 : 2.1)
      : 1.75;
    const distToPlayer = canAggro ? dist2D(cat.x, cat.z, game.player.x, game.player.z) : Infinity;
    const readyToFight = game.clock >= (cat.encounterReadyAt || 0);
    if (danger) {
      wander.mode = 'move';
      wander.speed = Math.max(0.5, Number(CONFIG.catWanderDangerSpeed) || 2.2);
      wander.targetX = clamp(cat.x + danger.x * 3.2, bounds.minX, bounds.maxX);
      wander.targetZ = clamp(cat.z + danger.z * 3.2, bounds.minZ, bounds.maxZ);
      wander.wary = true;
    } else if (canAggro && pId === 'timid' && !cat.isBoss && distToPlayer <= 4.8 && distToPlayer > 0.1) {
      // 胆小猫：玩家靠近时主动后退闪避
      const fleeSpeed = 2.35;
      const fx = (cat.x - game.player.x) / distToPlayer;
      const fz = (cat.z - game.player.z) / distToPlayer;
      cat.x = clamp(cat.x + fx * fleeSpeed * stepDt, bounds.minX, bounds.maxX);
      cat.z = clamp(cat.z + fz * fleeSpeed * stepDt, bounds.minZ, bounds.maxZ);
      cat.targetYaw = Math.atan2(fx, fz);
      cat.moveSpeed = fleeSpeed;
      wander.mode = 'pause';
      wander.wary = true;
      if (!cat.timidFleeNotified) {
        cat.timidFleeNotified = true;
        if (typeof playScareSfx === 'function') playScareSfx();
      }
      continue;
    } else if (canAggro && readyToFight && aggroRange > 0 && distToPlayer <= aggroRange && distToPlayer > 0.1) {
      // 好斗/护食/Boss 主动迎上并发起遭遇
      cat.chasingPlayer = true;
      const dx = game.player.x - cat.x;
      const dz = game.player.z - cat.z;
      const step = Math.min(distToPlayer, chaseSpeed * stepDt);
      cat.x = clamp(cat.x + (dx / distToPlayer) * step, bounds.minX, bounds.maxX);
      cat.z = clamp(cat.z + (dz / distToPlayer) * step, bounds.minZ, bounds.maxZ);
      cat.targetYaw = Math.atan2(dx, dz);
      cat.moveSpeed = chaseSpeed;
      wander.mode = 'pause';
      wander.wary = false;
      if (!wasChasing && typeof playAlertSfx === 'function') playAlertSfx();
      continue;
    } else if (wander.mode === 'pause') {
      cat.timidFleeNotified = false;
      wander.timer = Math.max(0, (wander.timer || 0) - stepDt);
      if (wander.timer <= 0) {
        pickCatWanderTarget(cat);
      }
    }
    if (wander.mode === 'move') {
      const dx = wander.targetX - cat.x;
      const dz = wander.targetZ - cat.z;
      const distance = Math.hypot(dx, dz);
      if (distance <= 0.12) {
        wander.mode = 'pause';
        wander.timer = randRange(
          Math.max(0.1, Number(CONFIG.catWanderPauseMin) || 0.9),
          Math.max(0.1, Number(CONFIG.catWanderPauseMax) || 2.2)
        );
        wander.wary = false;
      } else {
        const speed = Math.max(0.1, wander.speed || 1.25);
        const step = Math.min(distance, speed * stepDt);
        cat.x = clamp(cat.x + (dx / distance) * step, bounds.minX, bounds.maxX);
        cat.z = clamp(cat.z + (dz / distance) * step, bounds.minZ, bounds.maxZ);
        cat.targetYaw = Math.atan2(dx, dz);
        cat.moveSpeed = speed;
      }
    }
  }
}

function updateCatPrankReactions(dt) {
  for (const cat of game.cats) {
    if (cat.state === 'scared') {
      cat.reactTimer = Math.max(0, (cat.reactTimer || 0) - dt);
      const dx = cat.x - (cat.reactX != null ? cat.reactX : game.player.x);
      const dz = cat.z - (cat.reactZ != null ? cat.reactZ : game.player.z);
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > 0.35) {
        const step = Math.min(d, (Number(cat.reactSpeed) || 4.5) * dt);
        cat.x = clamp(cat.x + (dx / d) * step, BOUNDS.minX, BOUNDS.maxX);
        cat.z = clamp(cat.z + (dz / d) * step, BOUNDS.minZ, BOUNDS.maxZ);
      }
      cat.targetYaw = Math.atan2(dx, dz);
      if (cat.reactTimer <= 0) {
        cat.state = 'idle';
        cat.encounterReadyAt = Math.max(cat.encounterReadyAt || 0, game.clock + 1.5);
      }
    } else if (cat.state === 'investigate') {
      cat.reactTimer = Math.max(0, (cat.reactTimer || 0) - dt);
      const dx = (cat.reactX != null ? cat.reactX : game.player.x) - cat.x;
      const dz = (cat.reactZ != null ? cat.reactZ : game.player.z) - cat.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      const stopDistance = 1.8;
      if (d > stopDistance) {
        const step = Math.min(d - stopDistance, (Number(cat.reactSpeed) || 1.6) * dt);
        cat.x = clamp(cat.x + (dx / d) * step, BOUNDS.minX, BOUNDS.maxX);
        cat.z = clamp(cat.z + (dz / d) * step, BOUNDS.minZ, BOUNDS.maxZ);
      }
      cat.targetYaw = Math.atan2(dx, dz);
      if (cat.reactTimer <= 0) cat.state = 'idle';
    }
  }
}

function updateCatPersonalityBehavior(dt) {
  for (const cat of game.cats) {
    cat.seekingFood = false;
    if (cat.state !== 'idle' || !cat.personality) continue;
    const seekRadius = Number(cat.personality.foodSeekRadius) || 0;
    const seekSpeed = Number(cat.personality.foodSeekSpeed) || 0;
    if (!(seekRadius > 0) || !(seekSpeed > 0) || game.foods.length === 0) continue;
    let target = null;
    let bestDistance = Infinity;
    for (const food of game.foods) {
      const distance = dist2D(cat.x, cat.z, food.x, food.z);
      if (distance <= seekRadius && distance < bestDistance) {
        target = food;
        bestDistance = distance;
      }
    }
    if (!target) continue;
    cat.seekingFood = true;
    cat.targetYaw = yawTo(cat.x, cat.z, target.x, target.z);
    if (bestDistance > 0.55) {
      const step = Math.min(bestDistance - 0.55, seekSpeed * dt);
      cat.x = clamp(cat.x + ((target.x - cat.x) / bestDistance) * step, BOUNDS.minX, BOUNDS.maxX);
      cat.z = clamp(cat.z + ((target.z - cat.z) / bestDistance) * step, BOUNDS.minZ, BOUNDS.maxZ);
    }
  }
}

