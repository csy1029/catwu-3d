// ============================================================
// 重置、开局与模式切换
// ============================================================
function getDefaultCameraDistance() {
  const width = Math.max(1, window.innerWidth || 1);
  const height = Math.max(1, window.innerHeight || 1);
  return width / height < 0.82 ? CONFIG.cameraDistancePortrait : CONFIG.cameraDistanceDesktop;
}

function resetCameraOrbitState() {
  game.camera = {
    yaw: 0,
    pitch: clamp(Number(CONFIG.cameraPitchDefault) || 0.48, CONFIG.cameraPitchMin, CONFIG.cameraPitchMax),
    distance: clamp(getDefaultCameraDistance(), CONFIG.cameraDistanceMin, CONFIG.cameraDistanceMax),
  };
}

function resetCameraOrbitPointers() {
  cameraOrbitInput.pointers.clear();
  cameraOrbitInput.dragPointerId = null;
  cameraOrbitInput.lastX = 0;
  cameraOrbitInput.lastY = 0;
  cameraOrbitInput.pinchDistance = 0;
}

function clearInputState() {
  keysDown.clear();
  joystick.x = 0;
  joystick.z = 0;
  joystick.active = false;
  joystick.pointerId = null;
  els.joystickKnob.style.transform = 'translate(0px, 0px)';
  resetCameraOrbitPointers();
}

function resetGameState(mode) {
  clearInputState();
  hideToastNow();
  clearAchievementPopups();
  clearAllEffects();
  if (typeof clearTempFx === 'function') clearTempFx();
  clearFloaters();
  for (const cat of game.cats.slice()) destroyCat(cat);
  for (const ped of game.peds.slice()) destroyPedestrian(ped);
  for (const dog of game.dogs.slice()) destroyDog(dog);
  for (const food of game.foods.slice()) {
    if (food.root && food.root.parent) food.root.parent.remove(food.root);
  }
  for (const truck of game.trucks.slice()) {
    if (truck.labelSprite) disposeNameSprite(truck.labelSprite);
    if (truck.root && truck.root.parent) truck.root.parent.remove(truck.root);
  }
  clearCounterLoot();
  clearChocolatePickups();
  clearChocolateLures();
  game.cats.length = 0;
  game.peds.length = 0;
  game.dogs.length = 0;
  game.foods.length = 0;
  game.trucks.length = 0;
  worldPrepareSession();
  game.chocolates = 0;
  game.chocolatePickups.length = 0;
  game.chocolateLures.length = 0;
  game.nextCatId = 1;
  game.nextPedId = 1;
  game.nextDogId = 1;
  game.nextFoodId = 1;
  game.nextTruckId = 1;
  game.nextLootId = 1;
  game.nextChocolateId = 1;
  game.encounter = null;
  game.duel = null;
  game.trucked = null;
  game.counterTruck = null;
  game.location = 'street';
  game.currentHouseId = null;
  game.areaId = 'city';
  game.areaSwitchCooldown = 0;
  game.dogSpawnTimer = getDogSpawnDelay(true);
  game.nearDog = null;
  resetCameraOrbitState();
  game.regionBosses = {};
  for (const region of REGIONS) {
    game.regionBosses[region.id] = { spawned: false, defeated: false, catId: null };
  }
  game.interaction = null;
  game.roomInteraction = null;
  game.savedStreetPose = null;
  game.dayNight = {
    phase: CONFIG.dayNightEnabled && CONFIG.dayNightStartPhase === 'night' ? 'night' : 'day',
    timeLeft: Math.max(1, Number(CONFIG.dayNightPhaseSeconds) || 120),
  };
  game.season = {
    id: SEASON_DEFS[CONFIG.seasonStart] ? CONFIG.seasonStart : 'spring',
    timeLeft: Math.max(1, Number(CONFIG.seasonDurationSeconds) || 180),
  };
  game.coldTimer = 0;
  game.foodSpawnTimer = getFoodSpawnInterval();
  game.chocolateSpawnTimer = randRange(CONFIG.chocolateFirstSpawnMin, CONFIG.chocolateFirstSpawnMax);
  game.chocolateCooldown = 0;
  game.buffs = { fishJerky: 0, catnip: 0 };
  resetHouseHiddenItems();
  game.nearPed = null;
  game.nearCat = null;
  game.nearFood = null;
  game.skillStacks = {};
  game.attributes = createInitialAttributes();
  game.playerCombatType = 'balanced';
  recalculatePlayerCombatType();
  game.catStreak = 0;
  game.nineLivesCooldown = 0;
  game.revengeTimer = 0;
  game.counterCooldown = 0;
  game.pancakeResistUsed = false;
  game.playDeadCooldown = 0;
  game.networkAction = null;
  game.stealCooldown = 0;
  game.catLifeUsed = false;
  game.dogCounterKills = 0;
  game.mechanicStats = { squeezes: 0, steals: 0, playDeads: 0, dogCounters: 0, pranks: 0, roofCaches: 0 };
  game.prankCooldowns = {};
  game.prankChainCooldown = 0;
  game.lastPrankResult = null;
  game.roofCacheCollected = {};
  resetRoofCaches();
  game.lastSkillOfferKey = '';
  game.hp = getMaxHp();
  game.stamina = getMaxStamina();
  game.score = 0;
  game.level = 1;
  game.xp = 0;
  game.pendingLevelUps = 0;
  game.upgrade = null;
  game.gum = CONFIG.gumStart;
  game.gumCooldown = 0;
  game.hissCooldown = 0;
  game.hissSoundPlays = 0;
  game.pvp = {
    phase: 'idle', offerPeerId: '', opponentId: '', opponentName: '', matchId: '',
    authority: false, deadline: 0, selfTaps: 0, otherTaps: 0, elapsed: 0,
    settleLeft: 0, resultWait: 0, resultTimer: 0, applied: false, result: null, resultText: '',
  };
  game.pvpCooldowns = {};
  game.dogEat = null;
  if (typeof clearTempFx === 'function') clearTempFx();
  game.tempFx.length = 0;
  game.fxPool = { claw: [], flash: [], dust: [] };
  game.fxStats = { created: { claw: 0, flash: 0, dust: 0 }, reused: { claw: 0, flash: 0, dust: 0 } };
  game.grapple = null;
  game.encounterCooldown = 0;
  game.reason = '';
  game.autoSpawn = true;
  game.catSpawnTimer = CONFIG.catRespawnDelay;
  game.truckSpawnTimer = CONFIG.truckInitialDelay;
  game.mode = mode;
  game.modeTime = 0;

  destroyPlayerRecord();
  game.player = createPlayerRecord();
  game.currentRegionId = getRegionAtZ(game.player.z).id;
  applyDayNightEnvironment();
  applySeasonEnvironment();

  if (!world.shared) fillInitialCats();
  if (!world.shared) fillInitialPedestrians();
  if (!world.shared) fillInitialFoods();
  if (!world.shared) spawnTruck({ laneIndex: 1, z: game.player.z + 36 });
  game.truckSpawnTimer = randRange(CONFIG.truckSpawnMinInterval, CONFIG.truckSpawnMaxInterval);
  game.pedSpawnTimer = randRange(CONFIG.pedRespawnMin, CONFIG.pedRespawnMax);
  worldStartSession();
  resetDuelUI();
  resetEncounterUI();
  if (els.endTitle) els.endTitle.textContent = '被猫挠败了';
  if (els.endSub) els.endSub.textContent = '老吴的毛都炸了，先舔舔伤口吧。';
  if (els.finalScore) els.finalScore.textContent = '0';
  resetCameraImmediate();
  refreshUI(true);
  syncUI(true);
}

function startGame() {
  if (!threeReady) return;
  primeAudio();
  if (typeof document.activeElement !== 'undefined' && document.activeElement && document.activeElement.blur) {
    document.activeElement.blur();
  }
  // 从主菜单进入单机游戏时，直接激活当前预览场景中的所有实体（不重置 game.clock，避免时间轴回跳）。
  // 联机房间必须走完整重置，让 worldPrepareSession() 建立房主权威 / 访客共享世界。
  if (game.mode === 'menu' && !world.shared && !worldNetworkReady() && game.player) {
    clearInputState();
    hideToastNow();
    game.mode = 'playing';
    game.modeTime = 0;
    game.encounterCooldown = 0;
    game.gumCooldown = 0;
    game.hissCooldown = 0;
    game.areaSwitchCooldown = 0;
    game.playDeadCooldown = 0;
    game.stealCooldown = 0;
    game.prankChainCooldown = 0;
    game.player.moving = false;
    game.player.moveAmount = 0;
    for (const cat of game.cats) {
      if (!cat || cat.state === 'removed') continue;
      cat.state = 'idle';
      cat.encounterReadyAt = 0;
      cat.wanderAccumulator = 0;
      cat.chasingPlayer = false;
      cat.seekingFood = false;
      cat.moveSpeed = 0;
      cat.moveBlend = 0;
      cat.walkPhase = cat.walkPhase || cat.seed || 0;
      cat.renderX = cat.x;
      cat.renderZ = cat.z;
      if (cat.wander) {
        cat.wander.mode = 'pause';
        cat.wander.timer = 0.05 + (cat.id % 4) * 0.08;
      }
    }
    for (const ped of game.peds) {
      if (!ped) continue;
      ped.renderX = ped.x;
      ped.renderZ = ped.z;
      ped.speed = Math.max(Number(ped.speed) || 0, Number(CONFIG.pedWalkSpeedMin) || 1.1);
    }
    for (const dog of game.dogs) {
      if (!dog) continue;
      dog.renderX = dog.x;
      dog.renderZ = dog.z;
    }
    lastTime = nowMs();
    updateCurrentRegionState();
    updateInteractionState();
    resetCameraImmediate();
    refreshUI(true);
    syncUI(true);
    return;
  }
  resetGameState('playing');
}

function setMode(mode) {
  clearInputState();
  game.mode = mode;
  game.modeTime = 0;
  refreshUI(true);
  syncUI(true);
}

function tryCatLifeRebirth(reason) {
  if (getSkillStacks('catLife') <= 0 || game.catLifeUsed) return false;
  if (reason === 'chocolate' || reason === 'cold') return false;
  const owned = SKILL_DEFS.filter((def) => def.id !== 'catLife' && getSkillStacks(def.id) > 0);
  const kept = owned.length > 0
    ? owned[Math.min(owned.length - 1, Math.floor(game.rng() * owned.length))]
    : null;
  game.catLifeUsed = true;
  const trucked = game.trucked;
  const tr = trucked && trucked.truck ? trucked.truck : null;
  if (tr) removeTruck(tr);
  if (trucked) {
    game.player.x = trucked.startX;
    game.player.z = trucked.startZ;
  }
  game.trucked = null;
  game.counterTruck = null;
  game.encounter = null;
  game.duel = null;
  game.upgrade = null;
  game.pendingLevelUps = 0;
  game.level = 1;
  game.xp = 0;
  game.score = 0;
  game.catStreak = 0;
  game.skillStacks = {};
  game.attributes = createInitialAttributes();
  if (kept) {
    game.skillStacks[kept.id] = 1;
    const typeDef = SKILL_TYPE_DEFS[kept.type];
    if (typeDef && typeDef.attr) {
      game.attributes[typeDef.attr] = (Number(game.attributes[typeDef.attr]) || 0) + 1;
    }
  }
  recalculatePlayerCombatType();
  game.buffs = { fishJerky: 0, catnip: 0 };
  game.gum = CONFIG.gumStart;
  game.gumCooldown = 0;
  game.nineLivesCooldown = 0;
  game.revengeTimer = 0;
  game.counterCooldown = 0;
  game.pancakeResistUsed = false;
  game.playDeadCooldown = 0;
  game.networkAction = null;
  game.stealCooldown = 0;
  game.lastSkillOfferKey = '';
  game.reason = '';
  game.hp = getMaxHp();
  game.stamina = getMaxStamina();
  game.chocolates = 0;
  clearChocolatePickups();
  clearChocolateLures();
  clearInputState();
  if (game.player) {
    game.player.moving = false;
    game.player.moveAmount = 0;
    game.player.flatten = 0;
    game.player.flattenTarget = 0;
    game.player.jumpY = 0;
    game.player.elevation = 0;
    game.player.roofId = null;
  }
  calmDogsForHouse();
  game.encounterCooldown = Math.max(2, Number(CONFIG.encounterCooldown) || 0);
  if (kept && kept.id === 'nightOwl') applyDayNightEnvironment();
  setMode('playing');
  updateCurrentRegionState();
  updateInteractionState();
  resetCameraImmediate();
  spawnSkillTriggerEffect('catLife', game.player.x, game.player.z);
  showToast('九命不是这么用的！以 Lv.1 重开本局' + (kept ? '，保留「' + kept.name + '」' : ''), 2.8);
  return true;
}

function endGame(reason) {
  if (game.mode === 'gameover') return;
  if (reason !== 'chocolate' && reason !== 'cold' && tryCatLifeRebirth(reason)) return;
  finalizeRunRecords();
  game.reason = reason;
  clearInputState();
  game.mode = 'gameover';
  game.modeTime = 0;
  if (els.endTitle) {
    if (reason === 'truck') {
      els.endTitle.textContent = '变成猫饼了';
      els.endSub.textContent = '老吴被大卡车卷到车底，压成了一张猫饼……';
    } else if (reason === 'dog') {
      els.endTitle.textContent = '被大狗嚼嚼嚼了';
      els.endSub.textContent = '老吴被大狗张嘴吞下，连猫饼都没剩下……';
    } else if (reason === 'chocolate') {
      els.endTitle.textContent = '吃了巧克力';
      els.endSub.textContent = '猫不能吃巧克力，这次真的没救了。';
    } else if (reason === 'cold') {
      els.endTitle.textContent = '你变成了定冻基';
      els.endSub.textContent = '冬天夜晚在户外待太久，被冻死了。';
    } else {
      els.endTitle.textContent = '被猫挠败了';
      els.endSub.textContent = '老吴被猫挠败了，先舔舔伤口再战吧。';
    }
    els.finalScore.textContent = String(game.score);
  }
  refreshUI(true);
  syncUI(true);
}
