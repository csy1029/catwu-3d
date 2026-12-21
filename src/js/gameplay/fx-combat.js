function getCatFxColor(attacker) {
  if (attacker === game.player) return PLAYER_PALETTE && PLAYER_PALETTE.body ? PLAYER_PALETTE.body : '#F2A346';
  if (attacker && attacker.palette && attacker.palette.body) return attacker.palette.body;
  return '#F2A346';
}

function removeTempFx(entry) {
  if (!entry) return;
  if (entry.group && entry.group.parent) entry.group.parent.remove(entry.group);
  if (entry.geometries) {
    for (const geometry of entry.geometries) {
      if (geometry && typeof geometry.dispose === 'function') geometry.dispose();
    }
  }
  if (entry.material && typeof entry.material.dispose === 'function') entry.material.dispose();
}

function recycleTempFx(entry) {
  if (!entry) return;
  if (entry.group && entry.group.parent) entry.group.parent.remove(entry.group);
  if (entry.group) entry.group.visible = false;
  entry.age = 0;
  const kind = entry.kind;
  const pool = game.fxPool && game.fxPool[kind];
  if (pool && pool.length < 8) {
    pool.push(entry);
  } else {
    removeTempFx(entry);
  }
}

function clearTempFx() {
  if (!game.tempFx) return;
  for (const entry of game.tempFx) removeTempFx(entry);
  game.tempFx.length = 0;
  if (game.fxPool) {
    for (const kind of Object.keys(game.fxPool)) {
      for (const entry of game.fxPool[kind]) removeTempFx(entry);
      game.fxPool[kind].length = 0;
    }
  }
}

function createClawFxEntry() {
  const material = new THREE.MeshBasicMaterial({
    color: 0xf2a346, transparent: true, opacity: 0.95, depthWrite: false,
  });
  const sphereGeometry = new THREE.SphereGeometry(0.2, 8, 6);
  const clawGeometry = new THREE.ConeGeometry(0.055, 0.2, 5);
  const group = new THREE.Group();
  const palm = new THREE.Mesh(sphereGeometry, material);
  palm.scale.set(1.08, 0.68, 0.92);
  group.add(palm);
  const toeOffsets = [
    [-0.2, 0.03, 0.18], [-0.07, 0.07, 0.27], [0.07, 0.07, 0.27], [0.2, 0.03, 0.18],
  ];
  for (const [x, y, z] of toeOffsets) {
    const toe = new THREE.Mesh(sphereGeometry, material);
    toe.position.set(x, y, z);
    toe.scale.set(0.55, 0.48, 0.62);
    group.add(toe);
    const claw = new THREE.Mesh(clawGeometry, material);
    claw.position.set(x, y + 0.02, z + 0.14);
    claw.rotation.x = Math.PI / 2;
    group.add(claw);
  }
  return {
    kind: 'claw', group, material,
    geometries: [sphereGeometry, clawGeometry],
    age: 0, duration: 0.38, baseScale: 1,
  };
}

function acquireClawFxEntry() {
  const pool = game.fxPool && game.fxPool.claw;
  if (pool && pool.length) {
    game.fxStats.reused.claw += 1;
    return pool.pop();
  }
  game.fxStats.created.claw += 1;
  return createClawFxEntry();
}

function createFlashFxEntry() {
  const geometry = new THREE.SphereGeometry(0.5, 8, 6);
  const material = new THREE.MeshBasicMaterial({
    color: 0xff4a3d, transparent: true, opacity: 0.5, depthWrite: false, depthTest: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  return {
    kind: 'flash', group: mesh, material, geometries: [geometry],
    age: 0, duration: 0.18,
  };
}

function acquireFlashFxEntry() {
  const pool = game.fxPool && game.fxPool.flash;
  if (pool && pool.length) {
    game.fxStats.reused.flash += 1;
    return pool.pop();
  }
  game.fxStats.created.flash += 1;
  return createFlashFxEntry();
}

function createDustFxEntry() {
  const maxCount = Math.max(2, Math.floor(Math.max(
    Number(CONFIG.dustCount) || 12,
    Number(CONFIG.dustMobileCount) || 6
  )));
  const geometry = new THREE.SphereGeometry(1, 6, 4);
  const material = new THREE.MeshBasicMaterial({
    color: 0xd8c8b5, transparent: true, opacity: 0.55, depthWrite: false,
  });
  const group = new THREE.Group();
  const particles = [];
  for (let i = 0; i < maxCount; i++) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    group.add(mesh);
    particles.push({ mesh, dirX: 0, dirZ: 0, delay: 0, puff: 0.1, phase: 0 });
  }
  return {
    kind: 'dust', group, material, geometries: [geometry],
    particles, age: 0, duration: 0.8, spread: 1, rise: 0.55, count: 0,
  };
}

function acquireDustFxEntry() {
  const pool = game.fxPool && game.fxPool.dust;
  if (pool && pool.length) {
    game.fxStats.reused.dust += 1;
    return pool.pop();
  }
  game.fxStats.created.dust += 1;
  return createDustFxEntry();
}

function spawnHitFlashFx(target) {
  if (!threeReady || !scene || !target || !target.root) return;
  const small = getLimits().small;
  const max = Math.max(1, Number(small ? CONFIG.hitFlashMobileMaxCount : CONFIG.hitFlashMaxCount) || 4);
  const flashes = game.tempFx.filter((entry) => entry.kind === 'flash');
  if (flashes.length >= max) {
    recycleTempFx(flashes[0]);
    game.tempFx.splice(game.tempFx.indexOf(flashes[0]), 1);
  }
  const entry = acquireFlashFxEntry();
  const mesh = entry.group;
  mesh.position.copy(target.root.position);
  mesh.position.y += 0.9;
  mesh.scale.set(0.8, 0.9, 0.8);
  mesh.visible = true;
  entry.material.opacity = 0.5;
  entry.age = 0;
  entry.duration = Math.max(0.08, Number(CONFIG.hitFlashDuration) || 0.18);
  scene.add(mesh);
  game.tempFx.push(entry);
}

function spawnCatClawFx(attacker, target, options) {
  if (!threeReady || !scene || !target || !target.root) return null;
  const opts = options || {};
  const max = Math.max(1, Number(getLimits().small ? CONFIG.clawMobileMaxCount : CONFIG.clawMaxCount) || 3);
  const claws = game.tempFx.filter((entry) => entry.kind === 'claw');
  if (claws.length >= max) {
    recycleTempFx(claws[0]);
    game.tempFx.splice(game.tempFx.indexOf(claws[0]), 1);
  }
  const targetPos = target.root.position;
  const attackerPos = attacker && attacker.root ? attacker.root.position : targetPos;
  let dx = attackerPos.x - targetPos.x;
  let dz = attackerPos.z - targetPos.z;
  let length = Math.hypot(dx, dz);
  if (length < 0.001) {
    dx = Math.sin(Number(target.yaw) || 0);
    dz = Math.cos(Number(target.yaw) || 0);
    length = 1;
  }
  const toAttackerX = dx / length;
  const toAttackerZ = dz / length;
  const entry = acquireClawFxEntry();
  const material = entry.material;
  const group = entry.group;
  material.color.set(getCatFxColor(attacker));
  material.opacity = 0.95;
  group.position.set(
    targetPos.x + toAttackerX * Math.min(0.42, length * 0.42),
    targetPos.y + 1.12,
    targetPos.z + toAttackerZ * Math.min(0.42, length * 0.42)
  );
  group.rotation.y = Math.atan2(toAttackerX, toAttackerZ);
  group.rotation.z = 0;
  group.scale.setScalar(Math.max(0.05, Number(CONFIG.clawScale) || 1) * 0.18);
  group.visible = true;
  scene.add(group);
  entry.age = 0;
  entry.duration = Math.max(0.18, Number(opts.duration) || Number(CONFIG.clawDuration) || 0.38);
  entry.baseScale = Math.max(0.1, Number(CONFIG.clawScale) || 1);
  game.tempFx.push(entry);
  return entry;
}

function spawnDustFx(x, z, options) {
  if (!threeReady || !scene) return null;
  const opts = options || {};
  const limits = getLimits();
  const maxGroups = Math.max(1, Number(limits.small ? CONFIG.dustMobileMaxGroups : CONFIG.dustMaxGroups) || 6);
  const dusts = game.tempFx.filter((entry) => entry.kind === 'dust');
  if (dusts.length >= maxGroups) {
    recycleTempFx(dusts[0]);
    game.tempFx.splice(game.tempFx.indexOf(dusts[0]), 1);
  }
  const count = Math.max(2, Math.floor(Number(opts.count != null
    ? opts.count
    : (limits.small ? CONFIG.dustMobileCount : CONFIG.dustCount)) || 12));
  const duration = Math.max(0.25, Number(opts.duration) || Number(CONFIG.dustLifetime) || 0.8);
  const spread = Math.max(0.2, Number(CONFIG.dustSpread) || 1.0);
  const rise = Math.max(0.1, Number(CONFIG.dustRise) || 0.55);
  const size = Math.max(0.05, Number(CONFIG.dustPuffSize) || 0.16);
  const entry = acquireDustFxEntry();
  const material = entry.material;
  const group = entry.group;
  group.position.set(x, 0.06, z);
  group.visible = true;
  material.opacity = 0.55;
  for (let i = 0; i < entry.particles.length; i++) {
    const particle = entry.particles[i];
    if (i >= count) {
      particle.mesh.visible = false;
      continue;
    }
    const angle = (i / count) * TAU + Math.random() * 0.45;
    const radius = spread * (0.35 + Math.random() * 0.65);
    particle.dirX = Math.cos(angle) * radius;
    particle.dirZ = Math.sin(angle) * radius;
    particle.delay = Math.random() * 0.12;
    particle.puff = size * (0.65 + Math.random() * 0.7);
    particle.phase = Math.random() * TAU;
    particle.mesh.visible = true;
    particle.mesh.position.set(0, 0, 0);
    particle.mesh.scale.setScalar(0.01);
  }
  scene.add(group);
  entry.age = 0;
  entry.duration = duration;
  entry.spread = spread;
  entry.rise = rise;
  entry.count = count;
  game.tempFx.push(entry);
  return entry;
}

