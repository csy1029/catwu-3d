// ============================================================
// 地图区域、可进入房屋与轻量室内
// ============================================================
function getAreaById(id) {
  return WORLD_AREA_BY_ID[id] || null;
}

function getCurrentArea() {
  return getAreaById(game.areaId) || WORLD_AREAS[0];
}

function getRegionsForArea(areaId) {
  return REGIONS.filter((region) => region.areaId === areaId);
}

function getTerrainDefForArea(area) {
  const target = typeof area === 'string' ? getAreaById(area) : area;
  return target ? (TERRAIN_DEFS[target.terrainId] || TERRAIN_DEFS.city) : TERRAIN_DEFS.city;
}

function getTerrainSpawnWeights(area) {
  const target = typeof area === 'string' ? getAreaById(area) : (area || getCurrentArea());
  const weights = target ? TERRAIN_SPAWN_WEIGHTS[target.terrainId] : null;
  return weights || TERRAIN_SPAWN_WEIGHTS.city;
}

function getSeasonId() {
  if (!CONFIG.seasonsEnabled) return 'spring';
  const id = game && game.season ? game.season.id : null;
  return SEASON_DEFS[id] ? id : 'spring';
}

function getSeasonDef() {
  return SEASON_DEFS[getSeasonId()] || SEASON_DEFS.spring;
}

function getSeasonSpawnModifiers() {
  const def = getSeasonDef();
  return def && def.spawn ? def.spawn : { cats: 1, pedestrians: 1, foods: 1, trucks: 1, dogs: 1 };
}

function getEffectiveSpawnWeights(area) {
  const terrain = getTerrainSpawnWeights(area);
  const season = getSeasonSpawnModifiers();
  return {
    cats: (Number(terrain.cats) || 0) * (Number(season.cats) || 1),
    pedestrians: (Number(terrain.pedestrians) || 0) * (Number(season.pedestrians) || 1),
    foods: (Number(terrain.foods) || 0) * (Number(season.foods) || 1),
    trucks: (Number(terrain.trucks) || 0) * (Number(season.trucks) || 1),
    dogs: (Number(terrain.dogs) || 0) * (Number(season.dogs) || 1),
  };
}

function weightToCount(base, weight) {
  const value = Number(weight);
  if (!(value > 0)) return 0;
  return Math.max(1, Math.round(Math.max(0, Number(base) || 0) * value));
}

function weightToInterval(base, weight) {
  const value = Math.max(0.1, Number(weight) || 1);
  return Math.max(0.2, (Number(base) || 0) / value);
}

function getAreaHouseCount(areaId) {
  return HOUSES.reduce((count, house) => count + (house.areaId === areaId ? 1 : 0), 0);
}

function getRegionAtZ(z) {
  const clamped = clamp(z, BOUNDS.minZ, BOUNDS.maxZ);
  const areaId = game.areaId || 'city';
  let regions = getRegionsForArea(areaId);
  if (regions.length === 0) regions = getRegionsForArea('city');
  regions = regions.slice().sort((a, b) => a.minZ - b.minZ);
  for (let i = 0; i < regions.length; i++) {
    if (clamped < regions[i].maxZ || i === regions.length - 1) return regions[i];
  }
  return regions[regions.length - 1] || REGIONS[0];
}

function getRegionById(id) {
  return REGIONS.find((region) => region.id === id) || null;
}

function getHouseById(id) {
  return HOUSES.find((house) => house.id === id) || null;
}

function getInteriorByHouseId(id) {
  return INTERIORS.find((interior) => interior.houseId === id) || null;
}

function getCurrentHouse() {
  return game.currentHouseId ? getHouseById(game.currentHouseId) : null;
}

function getCurrentInterior() {
  return game.currentHouseId ? getInteriorByHouseId(game.currentHouseId) : null;
}

function getCurrentRegion() {
  return getRegionById(game.currentRegionId) || getRegionsForArea(game.areaId || 'city')[0] || REGIONS[0];
}

function finalizeHouseLayout() {
  ROOF_DEFS.length = 0;
  for (const house of HOUSES) {
    if (!Number.isFinite(house.doorZ)) house.doorZ = house.buildingZ;
    house.doorX = house.side * (ENV.buildingFront - 0.14);
    house.doorY = 1.1;
    house.approachMaxAbsX = ENV.buildingFront - CONFIG.houseApproachInset;
    const side = house.side;
    const ladderZ = house.doorZ + (Number(CONFIG.roofLadderOffsetZ) || 1.72);
    const roof = {
      id: 'roof_' + house.id,
      houseId: house.id,
      name: house.name + '屋顶',
      areaId: house.areaId,
      side,
      height: Number(CONFIG.roofHeight) || 5.92,
      ladderGroundX: side * (ENV.buildingFront - 0.55),
      ladderRoofX: side * 15.35,
      ladderZ,
      minX: side > 0 ? 15.15 : -20.35,
      maxX: side > 0 ? 20.35 : -15.15,
      minZ: house.doorZ - 4.6,
      maxZ: house.doorZ + 4.6,
      cacheX: side * 18.2,
      cacheZ: house.doorZ - 3.2,
      cacheType: ['fishJerky', 'catnip', 'gum'][ROOF_DEFS.length % 3],
    };
    ROOF_DEFS.push(roof);
    house.roofId = roof.id;
  }
}

function getPlayerStreetBoundsAt(z) {
  let minX = BOUNDS.minX;
  let maxX = BOUNDS.maxX;
  for (const house of HOUSES) {
    if (house.areaId !== game.areaId) continue;
    if (!Number.isFinite(house.doorZ)) continue;
    if (Math.abs(z - house.doorZ) > CONFIG.houseApproachHalfDepth) continue;
    const edge = ENV.buildingFront - CONFIG.houseApproachInset;
    if (house.side > 0) maxX = Math.max(maxX, edge);
    else minX = Math.min(minX, -edge);
  }
  if (getSkillStacks('catLiquid') > 0) {
    for (const gap of SQUEEZE_GAPS) {
      if (gap.areaId !== game.areaId) continue;
      if (Math.abs(z - gap.z) > gap.halfZ) continue;
      if (gap.side > 0) maxX = Math.max(maxX, gap.outerX);
      else minX = Math.min(minX, -gap.outerX);
    }
  }
  return { minX, maxX, minZ: BOUNDS.minZ, maxZ: BOUNDS.maxZ };
}

function findNearbySqueezeGap() {
  if (game.mode !== 'playing' || game.location !== 'street' || !game.player) return null;
  if (isPlayerOnRoof()) return null;
  if (getSkillStacks('catLiquid') <= 0) return null;
  const player = game.player;
  let best = null;
  let bestDistance = Infinity;
  for (const gap of SQUEEZE_GAPS) {
    if (gap.areaId !== game.areaId) continue;
    if (Math.sign(player.x) !== gap.side && Math.abs(player.x) > 0.3) continue;
    if (Math.abs(player.z - gap.z) > gap.halfZ) continue;
    const gapX = gap.side * (Math.abs(player.x) > 12.4 ? (gap.outerX - 0.4) : 12.0);
    const distance = Math.hypot(player.x - gapX, player.z - gap.z);
    if (distance < 2.2 && distance < bestDistance) {
      best = gap;
      bestDistance = distance;
    }
  }
  return best;
}

function findNearbyPrank() {
  if (game.mode !== 'playing' || game.location !== 'street' || !game.player) return null;
  if (isPlayerOnRoof()) return null;
  const player = game.player;
  let best = null;
  let bestDistance = Infinity;
  for (const def of PRANK_DEFS) {
    if (def.areaId !== game.areaId || def.x == null) continue;
    if ((game.prankCooldowns[def.id] || 0) > game.clock) continue;
    const distance = dist2D(player.x, player.z, def.x, def.z);
    if (distance < 2.15 && distance < bestDistance) {
      best = def;
      bestDistance = distance;
    }
  }
  return best;
}

function getRoofById(roofId) {
  return ROOF_DEFS.find((roof) => roof.id === roofId) || null;
}

function isPlayerOnRoof() {
  return !!(game.player && (Number(game.player.elevation) || 0) > 0.5);
}

function resetRoofCaches() {
  game.roofCacheCollected = {};
  for (const roof of ROOF_DEFS) {
    if (roof.cacheRoot) roof.cacheRoot.visible = true;
  }
}

function findNearbyRoofLadder() {
  if (game.mode !== 'playing' || game.location !== 'street' || !game.player || isPlayerOnRoof()) return null;
  const player = game.player;
  const range = Math.max(0.5, Number(CONFIG.roofLadderRange) || 1.35);
  let best = null;
  let bestDistance = Infinity;
  for (const roof of ROOF_DEFS) {
    if (roof.areaId !== game.areaId) continue;
    const distance = dist2D(player.x, player.z, roof.ladderGroundX, roof.ladderZ);
    if (distance < range && distance < bestDistance) {
      best = roof;
      bestDistance = distance;
    }
  }
  return best;
}

function findNearbyRoofExit() {
  if (game.mode !== 'playing' || game.location !== 'street' || !game.player || !isPlayerOnRoof()) return null;
  const roof = getRoofById(game.player.roofId);
  if (!roof) return null;
  const distance = dist2D(game.player.x, game.player.z, roof.ladderRoofX, roof.ladderZ);
  return distance < Math.max(0.5, Number(CONFIG.roofLadderRange) || 1.35) ? roof : null;
}

function tryClimbRoof(roofId) {
  if (game.mode !== 'playing' || game.location !== 'street' || !game.player || isPlayerOnRoof()) return false;
  const roof = getRoofById(roofId);
  if (!roof || roof.areaId !== game.areaId) return false;
  const range = Math.max(0.5, Number(CONFIG.roofLadderRange) || 1.35);
  if (dist2D(game.player.x, game.player.z, roof.ladderGroundX, roof.ladderZ) > range) return false;
  const player = game.player;
  clearInputState();
  player.x = roof.ladderRoofX;
  player.z = roof.ladderZ;
  player.elevation = roof.height;
  player.roofId = roof.id;
  player.jumpY = 0;
  player.flatten = 0;
  player.moving = false;
  player.moveAmount = 0;
  game.nearPed = null;
  game.nearDog = null;
  game.nearFood = null;
  updateInteractionState();
  resetCameraImmediate();
  showToast('爬上' + roof.name + '，大狗和卡车够不到你', 1.6);
  syncUI(true);
  return true;
}

function tryDescendRoof(roofId) {
  if (game.mode !== 'playing' || game.location !== 'street' || !game.player || !isPlayerOnRoof()) return false;
  const roof = getRoofById(roofId || game.player.roofId);
  if (!roof) return false;
  const player = game.player;
  clearInputState();
  player.x = roof.ladderGroundX;
  player.z = roof.ladderZ;
  player.elevation = 0;
  player.roofId = null;
  player.jumpY = 0;
  player.flatten = 0;
  player.moving = false;
  player.moveAmount = 0;
  updateInteractionState();
  resetCameraImmediate();
  showToast('从' + roof.name + '爬回街道', 1.25);
  syncUI(true);
  return true;
}

function teleportPlayerOnRoof(x, z) {
  if (!isPlayerOnRoof()) return false;
  const roof = getRoofById(game.player.roofId);
  if (!roof) return false;
  if (typeof x === 'number' && isFinite(x)) game.player.x = clamp(x, roof.minX, roof.maxX);
  if (typeof z === 'number' && isFinite(z)) game.player.z = clamp(z, roof.minZ, roof.maxZ);
  game.player.root.position.set(game.player.x, roof.height, game.player.z);
  resetCameraImmediate();
  return true;
}

function updateRoofCachePickup() {
  if (!isPlayerOnRoof() || game.mode !== 'playing') return false;
  const player = game.player;
  const roof = getRoofById(player.roofId);
  if (!roof || game.roofCacheCollected[roof.id]) return false;
  const distance = dist2D(player.x, player.z, roof.cacheX, roof.cacheZ);
  if (distance > Math.max(0.4, Number(CONFIG.roofCachePickupRadius) || 1.25)) return false;
  game.roofCacheCollected[roof.id] = true;
  if (roof.cacheRoot) roof.cacheRoot.visible = false;
  game.mechanicStats.roofCaches = (game.mechanicStats.roofCaches || 0) + 1;
  if (roof.cacheType === 'gum') {
    game.gum += 1;
    showToast('屋顶拾取：口香糖 +1', 1.4);
  } else {
    const buffText = applyTimedBuff(roof.cacheType);
    showToast('屋顶拾取：' + roof.cacheName + (buffText ? '（' + buffText + '）' : ''), 1.5);
  }
  syncUI(true);
  return true;
}

function updatePrankVisuals() {
  for (const def of PRANK_DEFS) {
    if (!def.root) continue;
    const pivot = def.root.userData && def.root.userData.tiltPivot;
    if (!pivot) continue;
    const tipped = (game.prankCooldowns[def.id] || 0) > game.clock;
    pivot.rotation.z = tipped ? def.side * -0.72 : 0;
    pivot.rotation.x = tipped ? 0.12 : 0;
  }
}

function buildHouseEntrances(parent, areaId) {
  const root = parent || scene;
  for (const house of HOUSES) {
    if (areaId && house.areaId !== areaId) continue;
    if (!Number.isFinite(house.doorZ)) continue;
    const colors = house.colors;
    const frontX = house.side * (ENV.buildingFront - 0.14);
    const frameX = house.side * (ENV.buildingFront - 0.22);
    // 门框、门板、门口地垫
    addBox(root, 0.18, 2.55, 0.18, getMaterial(colors.frame), frameX, 1.275, house.doorZ - 0.84);
    addBox(root, 0.18, 2.55, 0.18, getMaterial(colors.frame), frameX, 1.275, house.doorZ + 0.84);
    addBox(root, 0.22, 0.24, 1.86, getMaterial(colors.frame), frameX, 2.67, house.doorZ);
    addBox(root, 0.06, 2.08, 1.34, getMaterial(colors.door), frontX, 1.1, house.doorZ);
    addBox(root, 0.95, 0.05, 1.7, getMaterial(colors.rug), house.side * (ENV.buildingFront - 0.95), 0.035, house.doorZ);
    // 小壁灯
    addBox(root, 0.12, 0.22, 0.22, getBasicMaterial(0xffe5a3), house.side * (ENV.buildingFront - 0.30), 2.12, house.doorZ - 1.02);
    const sign = makeNameSprite(house.name, false, { fontSize: 30 });
    sign.material.depthTest = true;
    sign.scale.set(1.35, 0.405, 1);
    sign.position.set(house.side * (ENV.buildingFront - 0.1), 3.28, house.doorZ);
    sign.renderOrder = 18;
    root.add(sign);
  }
}

function buildRegionSigns(parent) {
  const root = parent || scene;
  const cityRegions = getRegionsForArea('city');
  for (let i = 1; i < cityRegions.length; i++) {
    const region = cityRegions[i];
    for (const side of [-1, 1]) {
      const x = side * 10.65;
      const z = region.minZ - 0.55;
      addBox(root, 0.12, 2.7, 0.12, getMaterial(0x4d4038), x, 1.35, z);
      const sign = makeNameSprite(region.name, false, { fontSize: 30 });
      sign.material.depthTest = true;
      sign.scale.set(1.25, 0.375, 1);
      sign.position.set(x, 3.2, z);
      sign.renderOrder = 18;
      root.add(sign);
    }
  }
}

function buildInteriors() {
  for (const interior of INTERIORS) {
    const house = getHouseById(interior.houseId);
    const colors = house ? house.colors : null;
    if (!colors) continue;
    const root = new THREE.Group();
    root.position.set(interior.originX, 0, interior.originZ);
    scene.add(root);
    root.visible = false;
    interior.root = root;

    // 室内暗色底板，遮住室外天空；房间本体是开顶的轻量剖面。
    addBox(root, 48, 0.06, 48, getMaterial(0x1b1310), 0, -0.22, 0);
    addBox(root, 18, 0.24, 13, getMaterial(colors.floor), 0, -0.10, 0);
    // 靠镜头一侧只保留矮墙，避免挡住室内视野。
    addBox(root, 18, 0.55, 0.35, getMaterial(colors.wall), 0, 0.275, -6.5);
    addBox(root, 18, 2.7, 0.35, getMaterial(colors.wall), 0, 1.35, 6.5);
    addBox(root, 0.35, 2.7, 13, getMaterial(colors.wall), -9, 1.35, 0);
    addBox(root, 0.35, 2.7, 13, getMaterial(colors.wall), 9, 1.35, 0);
    // 踢脚线与房间装饰
    addBox(root, 17.3, 0.18, 0.12, getMaterial(colors.trim), 0, 0.32, -6.3);
    addBox(root, 17.3, 0.18, 0.12, getMaterial(colors.trim), 0, 0.32, 6.3);
    addBox(root, 5.2, 0.035, 3.2, getMaterial(colors.rug), 0, 0.055, 0.1);
    addBox(root, 2.6, 1.7, 0.8, getMaterial(colors.trim), -6.2, 0.85, 5.75);
    addBox(root, 2.2, 0.15, 1.2, getMaterial(colors.trim), 4.2, 1.0, 3.0);
    addBox(root, 0.16, 0.95, 0.16, getMaterial(colors.trim), 3.35, 0.5, 3.48);
    addBox(root, 0.16, 0.95, 0.16, getMaterial(colors.trim), 5.05, 0.5, 3.48);
    addBox(root, 0.16, 0.95, 0.16, getMaterial(colors.trim), 3.35, 0.5, 2.52);
    addBox(root, 0.16, 0.95, 0.16, getMaterial(colors.trim), 5.05, 0.5, 2.52);
    addBox(root, 2.2, 1.2, 0.06, getBasicMaterial(0xffe6a8), 2.2, 1.85, 6.28);
    // 猫窝休息点（模块 2）
    addMesh(
      root, getCylinderGeometry(0.95, 1.05, 0.16, 12),
      getMaterial(0x9e6b4c), interior.nestX, 0.08, interior.nestZ
    );
    addMesh(
      root, getCylinderGeometry(0.70, 0.78, 0.10, 12),
      getMaterial(0xffe6c4), interior.nestX, 0.19, interior.nestZ
    );
    addBox(root, 0.66, 0.12, 0.34, getMaterial(colors.rug), interior.nestX + 0.45, 0.27, interior.nestZ + 0.25);
    const nestLabel = makeNameSprite('猫窝', false, { fontSize: 26 });
    nestLabel.scale.set(1.02, 0.306, 1);
    nestLabel.position.set(interior.nestX, 1.05, interior.nestZ);
    nestLabel.renderOrder = 18;
    root.add(nestLabel);
    interior.bounds = {
      minX: interior.originX - interior.halfWidth + interior.walkInset,
      maxX: interior.originX + interior.halfWidth - interior.walkInset,
      minZ: interior.originZ - interior.halfDepth + interior.walkInset,
      maxZ: interior.originZ + interior.halfDepth - interior.walkInset,
    };
    interior.spawnWorldX = interior.originX + interior.spawnX;
    interior.spawnWorldZ = interior.originZ + interior.spawnZ;
  }
}

function updateInteriorVisibility() {
  for (const interior of INTERIORS) {
    if (!interior.root) continue;
    interior.root.visible = game.location === 'interior' && game.currentHouseId === interior.houseId;
  }
}
