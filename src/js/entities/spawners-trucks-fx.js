function spawnTruck(opts) {
  const options = opts || {};
  const truckLevel = options.level != null
    ? clamp(Math.round(options.level), CONFIG.truckLevelMin, CONFIG.truckLevelMax)
    : pickTruckLevel();
  const laneIndex = options.laneIndex != null ? (options.laneIndex % 2 + 2) % 2 : (game.rng() < 0.5 ? 0 : 1);
  const x = options.x != null ? options.x : ENV.laneX[laneIndex];
  const z = options.z != null
    ? options.z
    : Math.min(ENV.maxZ - 4, game.player.z + CONFIG.truckSpawnAhead + randRange(-2, 8));
  const speed = options.speed != null ? options.speed : getTruckSpeedForLevel(truckLevel);
  const cabColor = options.cabColor != null
    ? options.cabColor
    : TRUCK_CAB_COLORS[Math.floor(game.rng() * TRUCK_CAB_COLORS.length) % TRUCK_CAB_COLORS.length];
  const cargoColor = options.cargoColor != null
    ? options.cargoColor
    : TRUCK_CARGO_COLORS[Math.floor(game.rng() * TRUCK_CARGO_COLORS.length) % TRUCK_CARGO_COLORS.length];
  const model = createTruckModel(cabColor, cargoColor);
  const label = makeNameSprite('卡车 Lv.' + truckLevel, false);
  label.scale.set(1.58, 0.474, 1);
  label.position.set(0, 4.15, -0.3);
  label.renderOrder = 18;
  model.root.add(label);
  model.root.position.set(x, 0, z);
  scene.add(model.root);
  const truck = Object.assign({
    id: game.nextTruckId++,
    eid: options.eid || (world.shared && world.authority ? worldMakeEid('truck') : null),
    areaId: options.areaId || game.areaId,
    laneIndex, x, z, speed, level: truckLevel,
    state: options.state || 'active',
    age: options.age != null ? Number(options.age) : 0,
    cabColor, cargoColor,
    halfWidth: CONFIG.truckHalfWidth,
    halfLength: CONFIG.truckHalfLength,
    labelSprite: label,
    brakeTimer: 0,
    hornTimer: 0,
    worldVersion: 0,
  }, model);
  game.trucks.push(truck);
  return truck;
}

function removeTruck(truck) {
  const index = game.trucks.indexOf(truck);
  if (index >= 0) game.trucks.splice(index, 1);
  if (truck && truck.labelSprite) disposeNameSprite(truck.labelSprite);
  if (truck && truck.root && truck.root.parent) truck.root.parent.remove(truck.root);
}

function clearAllEffects() {
  for (const effect of game.effects) {
    if (effect.mesh.parent) effect.mesh.parent.remove(effect.mesh);
    if (effect.mesh.geometry) effect.mesh.geometry.dispose();
    if (effect.mesh.material) effect.mesh.material.dispose();
  }
  game.effects.length = 0;
  clearTempFx();
}

function spawnGroundRing(x, z, color, duration) {
  const geometry = new THREE.RingGeometry(0.5, 0.68, 24);
  const material = new THREE.MeshBasicMaterial({
    color: color == null ? 0xfff0b8 : color,
    transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.06, z);
  scene.add(mesh);
  game.effects.push({ mesh, age: 0, duration: duration == null ? 0.45 : duration, kind: 'ring' });
}

function spawnHissRing(x, z) {
  spawnGroundRing(x, z, 0xfff0b8);
}

function spawnHissBubble() {
  if (!game.player) return;
  const yaw = Number(game.player.yaw) || 0;
  const elevation = Number(game.player.elevation) || 0;
  const x = clamp(game.player.x + Math.sin(yaw) * 0.9, BOUNDS.minX - 0.6, BOUNDS.maxX + 0.6);
  const z = clamp(game.player.z + Math.cos(yaw) * 0.9, BOUNDS.minZ - 0.6, BOUNDS.maxZ + 0.6);
  spawnFloatingText('哈！', x, z, {
    fontSize: 28,
    scaleX: 1.45,
    scaleY: 0.44,
    startY: elevation + 1.85,
    rise: 0.35,
    duration: 1.0,
  });
}

function spawnSkillTriggerEffect(kind, x, z) {
  const def = SKILL_TRIGGER_FX[kind];
  if (!def) return;
  spawnGroundRing(x, z, def.color, 0.58);
  spawnFloatingText(def.label, x, z, {
    fontSize: 30, scaleX: 2.2, scaleY: 0.66, startY: 2.8, rise: 0.9, duration: 1.6,
  });
}

function spawnFloatingText(text, x, z, options) {
  if (!threeReady || !scene) return;
  const opts = options || {};
  const sprite = makeNameSprite(text, false, opts);
  const startY = opts.startY != null ? opts.startY : 2.2;
  sprite.position.set(x, startY, z);
  sprite.scale.set(opts.scaleX != null ? opts.scaleX : 1.8, opts.scaleY != null ? opts.scaleY : 0.54, 1);
  scene.add(sprite);
  game.floaters.push({
    sprite,
    age: 0,
    duration: opts.duration != null ? opts.duration : 1.35,
    startY,
    rise: opts.rise != null ? opts.rise : 1.15,
    text,
  });
}

function spawnXpFloater(amount, x, z) {
  spawnFloatingText('+' + amount + ' 经验', x, z);
}

function clearFloaters() {
  for (const floater of game.floaters) {
    if (floater.sprite) disposeNameSprite(floater.sprite);
  }
  game.floaters.length = 0;
}
