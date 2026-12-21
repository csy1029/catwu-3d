// 模块 9：房屋隐藏道具（生成、拾取、可选冷却重生）
function ensureHouseState(houseId) {
  if (!game.houseStates || typeof game.houseStates !== 'object') game.houseStates = {};
  if (!game.houseStates[houseId]) {
    game.houseStates[houseId] = {
      hiddenItems: [], hiddenRespawnAt: 0, nestReadyAt: 0,
      roomResult: null, roomResultApplied: false,
    };
  }
  return game.houseStates[houseId];
}

function rollHouseRoomResult() {
  if (!CONFIG.roomResultsEnabled) return 'empty';
  const weights = CONFIG.roomResultWeights || {};
  let total = 0;
  for (const id of HOUSE_ROOM_RESULT_IDS) total += Math.max(0, Number(weights[id]) || 0);
  if (!(total > 0)) return 'empty';
  let roll = game.rng() * total;
  for (const id of HOUSE_ROOM_RESULT_IDS) {
    roll -= Math.max(0, Number(weights[id]) || 0);
    if (roll < 0) return id;
  }
  return 'empty';
}

function applyHouseRoomResult(house) {
  if (!house) return null;
  const state = ensureHouseState(house.id);
  if (state.roomResultApplied) return state.roomResult || 'empty';
  if (!state.roomResult) state.roomResult = rollHouseRoomResult();
  const result = state.roomResult;
  const def = HOUSE_ROOM_RESULT_DEFS[result] || HOUSE_ROOM_RESULT_DEFS.empty;
  state.roomResultApplied = true;
  const gains = [];
  if (result === 'food' || result === 'rest') {
    const amount = Math.max(0, Number(result === 'food' ? CONFIG.roomResultFoodStamina : CONFIG.roomResultRestStamina) || 0);
    const before = game.stamina;
    game.stamina = Math.min(getMaxStamina(), game.stamina + amount);
    const gained = Math.round(game.stamina - before);
    if (gained > 0) gains.push('体力 +' + gained);
  }
  if (result === 'friend' || result === 'rest') {
    const amount = Math.max(0, Number(result === 'friend' ? CONFIG.roomResultFriendHp : CONFIG.roomResultRestHp) || 0);
    const before = game.hp;
    game.hp = Math.min(getMaxHp(), game.hp + amount);
    const gained = Math.round(game.hp - before);
    if (gained > 0) gains.push('生命 +' + gained);
  }
  if (result === 'gum') {
    const amount = Math.max(0, Math.floor(Number(CONFIG.roomResultGum) || 0));
    if (amount > 0) {
      game.gum += amount;
      gains.push('口香糖 +' + amount);
    }
  }
  showToast('房间结果：' + def.name + (gains.length ? '，' + gains.join('、') : ''), 2.2);
  return result;
}

function forceHouseRoomResult(houseId, result) {
  const house = getHouseById(houseId);
  if (!house || !HOUSE_ROOM_RESULT_DEFS[result]) return false;
  const state = ensureHouseState(house.id);
  state.roomResult = result;
  state.roomResultApplied = false;
  return true;
}

function getHouseRoomResultName(houseId) {
  const state = game.houseStates ? game.houseStates[houseId] : null;
  const result = state && state.roomResult ? state.roomResult : null;
  return result && HOUSE_ROOM_RESULT_DEFS[result] ? HOUSE_ROOM_RESULT_DEFS[result].name : '';
}

function pickHiddenItemDef() {
  let total = 0;
  for (const def of HIDDEN_ITEM_DEFS) total += Math.max(0, Number(def.weight) || 0);
  if (!(total > 0)) return HIDDEN_ITEM_DEFS[0];
  let roll = game.rng() * total;
  for (const def of HIDDEN_ITEM_DEFS) {
    roll -= Math.max(0, Number(def.weight) || 0);
    if (roll < 0) return def;
  }
  return HIDDEN_ITEM_DEFS[HIDDEN_ITEM_DEFS.length - 1];
}

function createHiddenItemModel(def) {
  const root = new THREE.Group();
  if (def.type === 'gum') {
    const gumMat = getMaterial(0xff8db5, { emissive: 0x9b3f66, emissiveIntensity: 0.4 });
    const accent = getBasicMaterial(0xfff0f6);
    const base = addBox(root, 0.34, 0.18, 0.28, gumMat, 0, 0.28, 0);
    base.rotation.y = 0.25;
    addBox(root, 0.16, 0.1, 0.32, accent, 0, 0.3, 0);
  } else {
    const model = createFoodModel(def.type === 'fishJerky' ? 'fishJerky' : 'catnip');
    model.root.scale.setScalar(0.72);
    root.add(model.root);
  }
  const label = makeNameSprite(def.name, false, { fontSize: 26 });
  label.scale.set(1.35, 0.405, 1);
  label.position.set(0, 1.14, 0);
  label.renderOrder = 19;
  root.add(label);
  return { root, labelSprite: label };
}

function removeHouseHiddenItem(item) {
  if (!item) return;
  if (item.labelSprite) disposeNameSprite(item.labelSprite);
  if (item.root && item.root.parent) item.root.parent.remove(item.root);
  item.root = null;
  item.labelSprite = null;
}

function clearHouseHiddenItems(houseId) {
  const state = game.houseStates && game.houseStates[houseId];
  if (!state) return;
  for (const item of state.hiddenItems) removeHouseHiddenItem(item);
  state.hiddenItems = [];
  state.hiddenRespawnAt = 0;
}

function generateHouseHiddenItems(house) {
  const state = ensureHouseState(house.id);
  clearHouseHiddenItems(house.id);
  const interior = getInteriorByHouseId(house.id);
  if (!interior || !interior.root) return;
  const spots = shuffleInPlace(HOUSE_HIDDEN_ITEM_SPOTS.slice(), game.rng);
  const min = Math.max(0, Math.floor(CONFIG.houseHiddenItemMin));
  const max = Math.max(min, Math.floor(CONFIG.houseHiddenItemMax));
  const count = Math.min(spots.length, clamp(min + Math.floor(game.rng() * (max - min + 1)), min, max));
  for (let i = 0; i < count; i++) {
    const def = pickHiddenItemDef();
    const spot = spots[i];
    const model = createHiddenItemModel(def);
    model.root.position.set(spot.x, 0, spot.z);
    interior.root.add(model.root);
    state.hiddenItems.push({
      id: house.id + '_item_' + (i + 1),
      type: def.type,
      name: def.name,
      icon: def.icon,
      localX: spot.x,
      localZ: spot.z,
      collected: false,
      root: model.root,
      labelSprite: model.labelSprite,
    });
  }
  state.hiddenRespawnAt = 0;
}

function resetHouseHiddenItems() {
  if (game.houseStates) {
    for (const house of HOUSES) clearHouseHiddenItems(house.id);
  }
  game.houseStates = {};
  for (const house of HOUSES) generateHouseHiddenItems(house);
}

function maybeRespawnHouseHiddenItems(house) {
  const state = ensureHouseState(house.id);
  const cooldown = Math.max(0, Number(CONFIG.houseHiddenItemRespawnSeconds) || 0);
  if (!(cooldown > 0) || !(state.hiddenRespawnAt > 0) || game.clock < state.hiddenRespawnAt) return;
  if (state.hiddenItems.some((item) => !item.collected)) return;
  generateHouseHiddenItems(house);
}

function collectHouseHiddenItem(house, state, item) {
  item.collected = true;
  removeHouseHiddenItem(item);
  if (item.type === 'gum') {
    game.gum += 1;
    showToast('拾取：口香糖 +1');
  } else {
    const buffType = item.type === 'fishJerky' ? 'fishJerky' : 'catnip';
    const buffText = applyTimedBuff(buffType);
    showToast('拾取：' + item.name + (buffText ? '（' + buffText + '）' : ''));
  }
  if (state.hiddenItems.every((hidden) => hidden.collected)) {
    const cooldown = Math.max(0, Number(CONFIG.houseHiddenItemRespawnSeconds) || 0);
    state.hiddenRespawnAt = cooldown > 0 ? game.clock + cooldown : 0;
  }
  syncUI(true);
}

function updateHouseHiddenItemPickup() {
  if (game.mode !== 'playing' || game.location !== 'interior') return;
  const house = getCurrentHouse();
  const interior = getCurrentInterior();
  if (!house || !interior) return;
  const state = ensureHouseState(house.id);
  maybeRespawnHouseHiddenItems(house);
  for (const item of state.hiddenItems) {
    if (item.collected) continue;
    const distance = dist2D(
      game.player.x, game.player.z,
      interior.originX + item.localX, interior.originZ + item.localZ
    );
    if (distance <= CONFIG.houseHiddenItemPickupRadius) {
      collectHouseHiddenItem(house, state, item);
      return;
    }
  }
}

// 模块 6：反杀卡车后的额外掉落（食物或口香糖）
function removeCounterLoot(loot) {
  if (!loot) return;
  const index = game.lootItems.indexOf(loot);
  if (index >= 0) game.lootItems.splice(index, 1);
  if (loot.labelSprite) disposeNameSprite(loot.labelSprite);
  if (loot.root && loot.root.parent) loot.root.parent.remove(loot.root);
  loot.root = null;
  loot.labelSprite = null;
}

function clearCounterLoot() {
  for (const loot of game.lootItems.slice()) removeCounterLoot(loot);
}

function spawnCounterDrop() {
  const foodWeight = Math.max(0, Number(CONFIG.counterDropFoodChance) || 0);
  const gumWeight = Math.max(0, Number(CONFIG.counterDropGumChance) || 0);
  const total = foodWeight + gumWeight;
  if (!(total > 0)) return null;
  const roll = game.rng() * total;
  const dropFood = roll < foodWeight;
  const player = game.player;
  const x = clamp(player.x + (game.nextLootId % 2 ? 1.1 : -1.1), BOUNDS.minX, BOUNDS.maxX);
  const z = clamp(player.z + 1.6, BOUNDS.minZ, BOUNDS.maxZ);
  if (dropFood) {
    const food = spawnFood({ x, z, source: 'counter', life: CONFIG.counterDropLifetime });
    const def = getFoodTypeDef(food);
    return { kind: 'food', name: def.name, x, z };
  }
  if (!(CONFIG.counterDropGumMax > 0)) return null;
  while (game.lootItems.length >= CONFIG.counterDropGumMax) {
    removeCounterLoot(game.lootItems[0]);
  }
  const def = HIDDEN_ITEM_DEFS.find((item) => item.type === 'gum') || HIDDEN_ITEM_DEFS[0];
  const model = createHiddenItemModel(def);
  model.root.position.set(x, 0, z);
  scene.add(model.root);
  const loot = {
    id: game.nextLootId++,
    type: 'gum',
    name: def.name,
    x, z,
    life: CONFIG.counterDropLifetime,
    maxLife: CONFIG.counterDropLifetime,
    phase: (game.nextLootId * 1.7) % TAU,
    root: model.root,
    labelSprite: model.labelSprite,
  };
  game.lootItems.push(loot);
  return { kind: 'gum', name: def.name, x, z };
}

function updateCounterLoot(dt) {
  for (let i = game.lootItems.length - 1; i >= 0; i--) {
    const loot = game.lootItems[i];
    loot.life -= dt;
    if (loot.life <= 0) {
      removeCounterLoot(loot);
      continue;
    }
    if (loot.root) {
      loot.root.position.y = Math.sin(game.clock * 2.4 + loot.phase) * 0.06;
      loot.root.scale.setScalar(loot.life < 4 ? Math.max(0.65, loot.life / 4) : 1);
    }
    const distance = dist2D(game.player.x, game.player.z, loot.x, loot.z);
    if (distance <= CONFIG.counterDropPickupDistance) {
      game.gum += 1;
      showToast('拾取：口香糖 +1');
      removeCounterLoot(loot);
      syncUI(true);
    }
  }
}

function updateCurrentRegionState() {
  if (!game.player) return;
  const region = getRegionAtZ(game.player.z);
  if (region && region.id !== game.currentRegionId) game.currentRegionId = region.id;
}

function suspendBossesForArea(areaId) {
  for (const region of getRegionsForArea(areaId)) {
    const state = game.regionBosses && game.regionBosses[region.id];
    if (state && state.spawned && !state.defeated) {
      state.spawned = false;
      state.catId = null;
    }
  }
}

function clearAreaStreetEntities() {
  if (!world.shared) for (const cat of game.cats.slice()) removeCat(cat);
  if (!world.shared) for (const ped of game.peds.slice()) removePedestrian(ped);
  if (!world.shared) clearDogs();
  if (!world.shared) for (const food of game.foods.slice()) removeFood(food);
  if (!world.shared) for (const truck of game.trucks.slice()) removeTruck(truck);
  clearCounterLoot();
  if (!world.shared) clearChocolatePickups();
  clearChocolateLures();
  clearAllEffects();
  clearFloaters();
  game.grapple = null;
  game.nearPed = null;
  game.nearCat = null;
  game.nearDog = null;
  game.nearFood = null;
  game.interaction = null;
  game.roomInteraction = null;
  game.catSpawnTimer = 0.6;
  game.pedSpawnTimer = 0.6;
  game.foodSpawnTimer = 1.1;
  game.truckSpawnTimer = 1.2;
  game.dogSpawnTimer = Infinity;
  game.chocolateSpawnTimer = randRange(CONFIG.chocolateFirstSpawnMin, CONFIG.chocolateFirstSpawnMax);
  game.chocolateCooldown = 0;
}

function seedAreaEntities(direction) {
  if (!game.autoSpawn || !game.player) return;
  const sign = direction >= 0 ? 1 : -1;
  const limits = getLimits();
  const weights = limits.effectiveWeights || getEffectiveSpawnWeights();
  const catTarget = Math.min(limits.maxCats, weightToCount(3, weights.cats));
  const pedTarget = Math.min(limits.maxPedestrians, weightToCount(2, weights.pedestrians));
  const foodTarget = Math.min(limits.maxFoods, weightToCount(2, weights.foods));
  const aheadZ = (min, max) => clamp(
    game.player.z + sign * randRange(min, max),
    BOUNDS.minZ + 3,
    BOUNDS.maxZ - 3
  );
  for (let i = 0; i < (world.shared ? 0 : catTarget); i++) {
    spawnCat({
      x: pickWalkX(),
      z: aheadZ(12, 34),
      yaw: sign > 0 ? Math.PI : 0,
    });
  }
  for (let i = 0; i < (world.shared ? 0 : pedTarget); i++) {
    const side = game.rng() < 0.5 ? -1 : 1;
    spawnPedestrian({
      x: side * randRange(WALK_ZONES.sideMinAbs, WALK_ZONES.sideMaxAbs),
      z: aheadZ(14, 36),
      dirZ: sign,
      speed: randRange(CONFIG.pedWalkSpeedMin, CONFIG.pedWalkSpeedMax),
    });
  }
  for (let i = 0; i < (world.shared ? 0 : foodTarget); i++) {
    spawnFood({
      x: pickWalkX(),
      z: aheadZ(16, 42),
      source: 'wild',
    });
  }
}

function transitionToArea(areaId, direction) {
  if (game.mode !== 'playing' || game.location !== 'street' || !game.player) return false;
  const target = getAreaById(areaId);
  if (!target || target.id === game.areaId) return false;
  const oldArea = getCurrentArea();
  const sign = direction >= 0 ? 1 : -1;
  clearInputState();
  suspendBossesForArea(oldArea.id);
  clearAreaStreetEntities();
  game.areaId = target.id;
  if (world.shared) worldSetAreaView(target.id);
  game.location = 'street';
  game.currentHouseId = null;
  game.savedStreetPose = null;
  game.currentRegionId = getRegionsForArea(target.id)[0]
    ? getRegionsForArea(target.id)[0].id
    : game.currentRegionId;
  const entryZ = sign > 0
    ? BOUNDS.minZ + CONFIG.areaEntryInset
    : BOUNDS.maxZ - CONFIG.areaEntryInset;
  const bounds = getPlayerStreetBoundsAt(entryZ);
  game.player.x = clamp(game.player.x, bounds.minX, bounds.maxX);
  game.player.z = entryZ;
  game.player.root.position.set(game.player.x, 0, game.player.z);
  game.player.yaw = sign > 0 ? 0 : Math.PI;
  game.player.targetYaw = game.player.yaw;
  game.player.moving = false;
  game.player.moveAmount = 0;
  game.player.walkPhase = 0;
  game.player.jumpY = 0;
  game.player.elevation = 0;
  game.player.roofId = null;
  game.player.flatten = 0;
  game.camera.yaw = sign > 0 ? 0 : Math.PI;
  game.areaSwitchCooldown = Math.max(0, Number(CONFIG.areaSwitchCooldown) || 0);
  game.dogSpawnTimer = getDogSpawnDelay(true);
  updateCurrentRegionState();
  updateWorldAreaVisibility();
  if (world.shared) worldUpdateSharedVisibility();
  if (game.autoSpawn) seedAreaEntities(sign);
  resetCameraImmediate();
  refreshUI(true);
  syncUI(true);
  showToast('进入：' + target.name, 1.6);
  return true;
}
