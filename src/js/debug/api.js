window.__laowu = {
  CONFIG,
  BOUNDS,
  REGIONS,
  WORLD_AREAS,
  WORLD_AREA_BY_ID,
  TERRAIN_DEFS,
  TERRAIN_SPAWN_WEIGHTS,
  SEASON_ORDER,
  SEASON_DEFS,
  WORLD_ROOTS,
  HOUSES,
  INTERIORS,
  HOUSE_ROOM_RESULT_DEFS,
  HOUSE_ROOM_RESULT_IDS,
  CAT_PERSONALITY_DEFS,
  FOOD_TYPES,
  HIDDEN_ITEM_DEFS,
  SKILL_DEFS,
  SKILL_TUNING,
  SKILL_BY_ID,
  ATTRIBUTE_DEFS,
  SKILL_TYPE_DEFS,
  COMBAT_TYPE_DEFS,
  COMBAT_TYPE_IDS,
  classifyCombatType,
  getCombatPowerMultiplier,
  getCombatTypeMatchup,
  getTypeAdjustedBlockChance,
  pickAIChoice,
  resolveChoices,
  start: startGame,
  getState: getDebugState,
  setRandom(fn) {
    if (typeof fn === 'function') game.rng = fn;
  },
  choose(choice) { return chooseAction(choice); },
  duelTap() { return duelTap(); },
  useGum() { return useGum(); },
  hiss() { return tryHiss(); },
  eat() { return tryEat(); },
  pvpOfferYes() { return pvpOfferYes(); },
  pvpOfferNo() { return pvpOfferNo(); },
  pvpAccept() { return pvpAcceptInvite(); },
  pvpReject() { return pvpRejectInvite(); },
  pvpCancel() { return pvpCancelInvite(); },
  pvpTap() { return pvpTap(); },
  teleport(x, z) {
    if (!game.player) return;
    if (typeof x === 'number' && isFinite(x)) game.player.x = clamp(x, BOUNDS.minX, BOUNDS.maxX);
    if (typeof z === 'number' && isFinite(z)) game.player.z = clamp(z, BOUNDS.minZ, BOUNDS.maxZ);
    game.player.root.position.set(game.player.x, 0, game.player.z);
    resetCameraImmediate();
  },
  travelToArea(areaId, direction) {
    const target = getAreaById(areaId);
    if (!target || target.id === game.areaId) return false;
    let dir = direction;
    if (dir == null) {
      const fromIndex = WORLD_AREAS.findIndex((area) => area.id === game.areaId);
      const toIndex = WORLD_AREAS.findIndex((area) => area.id === target.id);
      dir = toIndex >= fromIndex ? 1 : -1;
    }
    return transitionToArea(target.id, dir);
  },
  setCameraOrbit(values) {
    const next = values || {};
    if (!game.camera) resetCameraOrbitState();
    if (next.yaw != null && Number.isFinite(Number(next.yaw))) game.camera.yaw = Number(next.yaw);
    if (next.pitch != null && Number.isFinite(Number(next.pitch))) {
      game.camera.pitch = clamp(Number(next.pitch), CONFIG.cameraPitchMin, CONFIG.cameraPitchMax);
    }
    if (next.distance != null && Number.isFinite(Number(next.distance))) {
      game.camera.distance = clamp(Number(next.distance), CONFIG.cameraDistanceMin, CONFIG.cameraDistanceMax);
    }
    resetCameraImmediate();
    return Object.assign({}, game.camera);
  },
  teleportToHouseDoor(houseKey) {
    if (!game.player || game.mode !== 'playing') return false;
    const house = typeof houseKey === 'number'
      ? HOUSES[houseKey]
      : (HOUSES.find((item) => item.id === houseKey) || HOUSES.find((item) => item.name === houseKey));
    if (!house || !Number.isFinite(house.doorZ)) return false;
    clearInputState();
    if (house.areaId && house.areaId !== game.areaId) {
      suspendBossesForArea(game.areaId);
      clearAreaStreetEntities();
      game.areaId = house.areaId;
      if (world.shared) worldSetAreaView(house.areaId);
      game.dogSpawnTimer = getDogSpawnDelay(true);
      updateWorldAreaVisibility();
    }
    game.location = 'street';
    game.currentHouseId = null;
    game.savedStreetPose = null;
    game.player.x = house.side * (ENV.buildingFront - 1.0);
    game.player.z = house.doorZ;
    game.player.yaw = 0;
    game.player.targetYaw = 0;
    game.player.moving = false;
    game.player.moveAmount = 0;
    game.player.root.position.set(game.player.x, 0, game.player.z);
    updateCurrentRegionState();
    updateInteractionState();
    resetCameraImmediate();
    refreshUI(true);
    syncUI(true);
    return true;
  },
  teleportToRoofLadder(roofKey) {
    if (!game.player || game.mode !== 'playing') return false;
    const roof = ROOF_DEFS.find((item) => item.id === roofKey) || ROOF_DEFS.find((item) => item.houseId === roofKey);
    if (!roof) return false;
    clearInputState();
    if (roof.areaId !== game.areaId) {
      suspendBossesForArea(game.areaId);
      clearAreaStreetEntities();
      game.areaId = roof.areaId;
      if (world.shared) worldSetAreaView(roof.areaId);
      game.dogSpawnTimer = getDogSpawnDelay(true);
      updateWorldAreaVisibility();
    }
    game.location = 'street';
    game.currentHouseId = null;
    game.savedStreetPose = null;
    game.player.x = roof.ladderGroundX;
    game.player.z = roof.ladderZ;
    game.player.elevation = 0;
    game.player.roofId = null;
    game.player.yaw = 0;
    game.player.targetYaw = 0;
    game.player.moving = false;
    game.player.moveAmount = 0;
    game.player.root.position.set(game.player.x, 0, game.player.z);
    updateCurrentRegionState();
    updateInteractionState();
    resetCameraImmediate();
    refreshUI(true);
    syncUI(true);
    return true;
  },
  teleportInteriorLocal(localX, localZ) {
    if (!game.player || game.mode !== 'playing' || game.location !== 'interior') return false;
    const interior = getCurrentInterior();
    const bounds = interior && interior.bounds;
    if (!interior || !bounds) return false;
    if (typeof localX === 'number' && isFinite(localX)) {
      game.player.x = clamp(interior.originX + localX, bounds.minX, bounds.maxX);
    }
    if (typeof localZ === 'number' && isFinite(localZ)) {
      game.player.z = clamp(interior.originZ + localZ, bounds.minZ, bounds.maxZ);
    }
    game.player.root.position.set(game.player.x, 0, game.player.z);
    resetCameraImmediate();
    return true;
  },
  interact() { return handleInteract(); },
  escape: () => escapeEncounter(),
  rest: () => handleRoomAction(),
  clearLoot: () => clearCounterLoot(),
  setDayNightPhase(phase) {
    setDayNightPhaseState(phase, true);
    refreshUI();
    syncUI(true);
  },
  getDayNightPhase,
  setSeason(seasonId, resetTimer) {
    const def = setSeasonState(seasonId, resetTimer !== false);
    if (!def) return false;
    showToast('季节切换：' + def.fullName, 1.8);
    refreshUI(true);
    syncUI(true);
    return true;
  },
  getSeasonDef,
  getSeasonId,
  getSeasonSpawnModifiers,
  getEffectiveSpawnWeights,
  getFoodRespawnInterval,
  getFoodSpawnInterval,
  getChocolateFoodChance,
  getLimits,
  getTerrainSpawnWeights,
  getAreaHouseCount,
  pickCatLevel,
  getRecords: () => JSON.parse(JSON.stringify(records)),
  clearRecords: () => clearSavedRecords(),
  getAchievementDefs: () => ACHIEVEMENT_DEFS.map((def) => Object.assign({}, def)),
  unlockAchievement: (id) => unlockAchievement(id),
  getNightOwlDetectionMultiplier,
  getCatEncounterRange,
  getDogAggroRange,
  getPedReactionDefs: () => PED_REACTION_DEFS.map((def) => Object.assign({}, def)),
  getPrankDefs: () => PRANK_DEFS.map((def) => ({
    id: def.id, areaId: def.areaId, side: def.side, z: def.z, type: def.type,
    label: def.label, action: def.action, x: def.x != null ? def.x : def.side * 10.75,
  })),
  triggerPrank: (id) => triggerPrank(id),
  getDogCounterKills: () => game.dogCounterKills || 0,
  openMultiplayerScreen: () => networkOpenScreen(),
  closeMultiplayerScreen: () => networkCloseScreen(),
  createRoom: (code, name) => {
    if (els.multiplayerRoom && typeof code === 'string') els.multiplayerRoom.value = code;
    if (els.multiplayerName && typeof name === 'string') els.multiplayerName.value = name;
    return networkCreateRoom();
  },
  joinRoom: (code, name) => {
    if (els.multiplayerRoom && typeof code === 'string') els.multiplayerRoom.value = code;
    if (els.multiplayerName && typeof name === 'string') els.multiplayerName.value = name;
    return networkJoinRoom();
  },
  leaveRoom: () => networkLeaveRoom(true),
  simulateNetworkDrop: () => {
    if (network.mqttClient) {
      network.manualClose = false;
      try { network.mqttClient.end(true); } catch (error) { /* ignore */ }
      return true;
    }
    if (!network.ws) return false;
    network.manualClose = false;
    network.ws.close();
    return true;
  },
  getNetworkState: () => ({
    active: network.active, connecting: network.connecting, kind: network.kind, role: network.role,
    reconnecting: !!network.reconnecting, reconnectAttempts: network.reconnectAttempts || 0,
    room: network.room, selfId: network.selfId, hostId: network.hostId, selfName: network.selfName,
    peers: Array.from(network.peers.values()).map((peer) => ({ id: peer.id, name: peer.name })),
    remoteCount: network.remote.size, status: network.status,
    stateSentCount: network.stateSentCount || 0,
    stateSkippedCount: network.stateSkippedCount || 0,
    mqttConnected: !!(network.mqttClient && network.mqttClient.connected),
    mqttChannel: network.mqttChannel || '',
    mqttBroker: network.kind === 'mqtt' ? networkMqttOptions().brokerUrl : '',
  }),
  hasNetworkServer: () => networkHasWsServer(),
  getNetworkConfig: () => ({
    enabled: CONFIG.networkEnabled,
    mode: CONFIG.networkMode,
    wsUrl: networkWsUrl(),
    wsPath: CONFIG.networkWsPath,
    heartbeatIntervalMs: CONFIG.networkHeartbeatIntervalMs,
    heartbeatTimeoutMs: CONFIG.networkHeartbeatTimeoutMs,
    maxPlayers: CONFIG.networkMaxPlayers,
    peerOptions: CONFIG.networkPeerOptions,
    mqtt: CONFIG.networkMqttOptions,
  }),
  getRoofDefs: () => ROOF_DEFS.map((roof) => ({
    id: roof.id, houseId: roof.houseId, name: roof.name, areaId: roof.areaId, side: roof.side,
    height: roof.height, ladderGroundX: roof.ladderGroundX, ladderRoofX: roof.ladderRoofX, ladderZ: roof.ladderZ,
    minX: roof.minX, maxX: roof.maxX, minZ: roof.minZ, maxZ: roof.maxZ,
    cacheX: roof.cacheX, cacheZ: roof.cacheZ, cacheType: roof.cacheType, cacheName: roof.cacheName || '',
  })),
  climbRoof: (id) => tryClimbRoof(id),
  descendRoof: (id) => tryDescendRoof(id),
  teleportRoof: (x, z) => teleportPlayerOnRoof(x, z),
  squeezeGaps: SQUEEZE_GAPS.map((gap) => Object.assign({}, gap)),
  squeezeGap: (id) => trySqueezeGap(id),
  tryStealPedFood: () => tryStealPedFood(),
  playDead: (kind) => tryPlayDead(kind),
  getRegionAtZ,
  getPlayerStreetBoundsAt,
  setStamina(value) {
    if (typeof value === 'number' && isFinite(value)) game.stamina = clamp(value, 0, getMaxStamina());
    syncUI(true);
  },
  setHp(value) {
    if (typeof value === 'number' && isFinite(value)) game.hp = clamp(value, 0, getMaxHp());
    syncUI(true);
  },
  setGum(value) {
    if (typeof value === 'number' && isFinite(value)) game.gum = Math.max(0, Math.floor(value));
    syncUI(true);
  },
  setAutoSpawn(enabled) {
    game.autoSpawn = !!enabled;
  },
  gainXp: (amount) => gainXp(amount),
  addScore: (amount) => addScore(amount),
  chooseSkill: (skillId) => chooseSkill(skillId),
  grantSkill(skillId) {
    const def = SKILL_BY_ID[skillId];
    if (!def) return false;
    return applySkill(skillId);
  },
  rollSkillChoices: () => rollSkillChoices(),
  getSkillStacks,
  getMaxHp,
  getMaxStamina,
  getMoveSpeed,
  getPlayerSpeedBuffMultiplier,
  getStaminaDrainPerSecond,
  getStaminaRegenPerSecond,
  getGumCooldown,
  getHissRange,
  getHissCooldown,
  getFoodStaminaHeal,
  getFoodHpHeal,
  getPlayerBlockChance,
  getDuelTapGain,
  getTruckSpeedForLevel,
  getTruckCollisionScale,
  getCounterTruckChance,
  getCounterTruckStatus,
  isCounterTruckUnlocked,
  setPlayerLevel(value, xpValue) {
    const maxLevel = Math.max(1, Math.floor(CONFIG.playerMaxLevel));
    const level = clamp(Math.floor(Number(value) || 1), 1, maxLevel);
    game.level = level;
    game.xp = level >= maxLevel ? 0 : Math.max(0, Number(xpValue) || 0);
    game.pendingLevelUps = 0;
    game.upgrade = null;
    if (game.mode === 'levelup') {
      setMode('playing');
    } else {
      refreshUI(true);
      syncUI(true);
    }
  },
  xpForCat,
  xpToNextLevel,
  getCatAttackChance,
  getRegionCatDensityBonus,
  getCatAttackChanceForEncounter,
  getCatBlockChance,
  getCatDuelAiRate,
  damage(amount) { applyDamage(Number(amount) || 0); },
  spawnCat: (opts) => spawnCat(opts),
  spawnPedestrian: (opts) => spawnPedestrian(opts),
  spawnDog: (opts) => spawnDog(opts),
  spawnFood: (opts) => spawnFood(opts),
  spawnChocolatePickup: (opts) => spawnChocolatePickup(opts),
  giveChocolate: (count) => addChocolate(count == null ? 1 : count),
  setChocolates: (count) => setChocolateCount(count),
  throwChocolate: (target) => throwChocolate(target),
  clearChocolatePickups: () => clearChocolatePickups(),
  clearChocolateLures: () => clearChocolateLures(),
  spawnTruck: (opts) => spawnTruck(opts),
  forceEncounter(opts) {
    if (game.mode !== 'playing' || game.location !== 'street') return false;
    const options = Object.assign({
      x: game.player.x,
      z: game.player.z + 0.6,
      level: 1,
    }, opts || {});
    const cat = spawnCat(options);
    if (!cat) return false;
    game.encounterCooldown = 0;
    return startEncounter(cat);
  },
  spawnBoss(regionId) {
    return spawnRegionBoss(regionId, true);
  },
  forceHouseRoomResult(houseId, result) {
    return forceHouseRoomResult(houseId, result);
  },
  forceTruckCollision(truckId) {
    const truck = truckId != null
      ? game.trucks.find((item) => item.id === truckId)
      : game.trucks[0];
    if (!truck) return false;
    return handleTruckCollision(truck);
  },
  setCounterCooldown(seconds) {
    const value = Number(seconds);
    game.counterCooldown = Number.isFinite(value) ? Math.max(0, value) : 0;
    syncUI(true);
  },
  setNineLivesCooldown(seconds) {
    const value = Number(seconds);
    game.nineLivesCooldown = Number.isFinite(value) ? Math.max(0, value) : 0;
    syncUI(true);
  },
  setRevengeTimer(seconds) {
    const value = Number(seconds);
    game.revengeTimer = Number.isFinite(value) ? Math.max(0, value) : 0;
    syncUI(true);
  },
  clearCats() { for (const cat of game.cats.slice()) removeCat(cat); },
  clearPeds() { for (const ped of game.peds.slice()) removePedestrian(ped); },
  clearDogs() { for (const dog of game.dogs.slice()) removeDog(dog); },
  clearFoods() { for (const food of game.foods.slice()) removeFood(food); },
  clearTrucks() { for (const truck of game.trucks.slice()) removeTruck(truck); },
};
