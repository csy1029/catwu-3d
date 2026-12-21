function initThree() {
  if (!window.THREE) throw new Error('Three.js 加载失败：请确认 vendor/three.min.js 存在。');
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xf2b783, 34, 95);
  shadowGeometry = new THREE.CircleGeometry(1, 16);
  camera = new THREE.PerspectiveCamera(55, 1, 0.1, 180);
  cameraDesired = new THREE.Vector3();
  cameraLookCurrent = new THREE.Vector3();
  cameraLookTarget = new THREE.Vector3();
  renderer = new THREE.WebGLRenderer({ canvas: els.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  if (THREE.ACESFilmicToneMapping !== undefined) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
  }
  hemiLight = new THREE.HemisphereLight(0xfff3df, 0x846b58, 0.76);
  scene.add(hemiLight);
  sunLight = new THREE.DirectionalLight(0xfff0d2, 0.56);
  sunLight.position.set(12, 22, 8);
  scene.add(sunLight);
  fillLight = new THREE.DirectionalLight(0xffc98f, 0.16);
  fillLight.position.set(-10, 8, -12);
  scene.add(fillLight);
  buildWorld();
  threeReady = true;
}

const TAU = Math.PI * 2;

function getDayNightPhase() {
  if (!CONFIG.dayNightEnabled) return 'day';
  return game.dayNight && game.dayNight.phase === 'night' ? 'night' : 'day';
}

function isWinterNightRisk() {
  return !!CONFIG.winterFreezeEnabled && getSeasonId() === 'winter' && getDayNightPhase() === 'night';
}

function getWinterFreezeThreshold() {
  return Math.max(0.1, Number(CONFIG.winterFreezeSeconds) || 20);
}

function getWinterExposureRemaining() {
  return Math.max(0, getWinterFreezeThreshold() - (game.coldTimer || 0));
}

function updateWinterExposure(dt) {
  if (!isWinterNightRisk() || game.location !== 'street') {
    game.coldTimer = 0;
    return;
  }
  game.coldTimer = Math.max(0, Number(game.coldTimer) || 0) + dt;
  if (game.coldTimer >= getWinterFreezeThreshold()) {
    game.coldTimer = getWinterFreezeThreshold();
    game.hp = 0;
    endGame('cold');
    unlockAchievement('winterFreeze');
  }
}

function getNightOwlDetectionMultiplier() {
  return getDayNightPhase() === 'night' && getSkillStacks('nightOwl') > 0
    ? SKILL_TUNING.nightOwlDetectionMultiplier
    : 1;
}

function getCatEncounterRange() {
  return CONFIG.encounterDistance * getNightOwlDetectionMultiplier();
}

function getDogAggroRange() {
  return CONFIG.dogAggroRange * getNightOwlDetectionMultiplier();
}

function applyDayNightEnvironment() {
  const phase = getDayNightPhase();
  const preset = DAY_NIGHT_PRESETS[phase] || DAY_NIGHT_PRESETS.day;
  const nightVision = phase === 'night' && getSkillStacks('nightOwl') > 0
    ? 1 + SKILL_TUNING.nightOwlVisionBonus
    : 1;
  if (els.shell) els.shell.classList.toggle('night', phase === 'night');
  if (scene && scene.fog && scene.fog.color) scene.fog.color.setHex(preset.fogColor);
  if (hemiLight) {
    hemiLight.color.setHex(preset.hemiSky);
    hemiLight.groundColor.setHex(preset.hemiGround);
    hemiLight.intensity = preset.hemiIntensity * nightVision;
  }
  if (sunLight) {
    sunLight.color.setHex(preset.sunColor);
    sunLight.intensity = preset.sunIntensity * nightVision;
  }
  if (fillLight) {
    fillLight.color.setHex(preset.fillColor);
    fillLight.intensity = preset.fillIntensity * nightVision;
  }
}

function rebuildSeasonParticles(def) {
  if (!els.seasonFx) return;
  const kind = def && def.particles ? def.particles : 'petal';
  const baseCount = Math.max(0, Math.round(Number(def && def.particleCount) || 0));
  const count = Math.round(baseCount * (coarsePointer ? 0.55 : 1));
  els.seasonFx.innerHTML = '';
  els.seasonFx.dataset.season = def ? def.id : '';
  const colors = def && Array.isArray(def.particleColors) && def.particleColors.length
    ? def.particleColors
    : ['#ffffff'];
  for (let i = 0; i < count; i++) {
    const span = document.createElement('span');
    span.className = 'season-particle ' + kind;
    const size = kind === 'snow' ? 3 + Math.random() * 4
      : (kind === 'mote' ? 3 + Math.random() * 3 : 6 + Math.random() * 6);
    const duration = (kind === 'snow' ? 8 : (kind === 'leaf' ? 10 : 9)) + Math.random() * 5;
    span.style.left = (Math.random() * 104 - 2).toFixed(2) + '%';
    span.style.width = size.toFixed(1) + 'px';
    span.style.height = (kind === 'leaf' ? size * 0.62 : size).toFixed(1) + 'px';
    span.style.animationDuration = duration.toFixed(2) + 's';
    span.style.animationDelay = (-Math.random() * duration).toFixed(2) + 's';
    span.style.setProperty('--drift', ((Math.random() * 2 - 1) * (kind === 'leaf' ? 100 : 60)).toFixed(0) + 'px');
    span.style.setProperty('--spin', (180 + Math.random() * 540).toFixed(0) + 'deg');
    span.style.setProperty('--pc', colors[i % colors.length]);
    els.seasonFx.appendChild(span);
  }
}

function applySeasonEnvironment() {
  const def = getSeasonDef();
  if (els.shell) {
    for (const id of SEASON_ORDER) {
      els.shell.classList.toggle('season-' + id, id === (def ? def.id : 'spring'));
    }
    if (def) els.shell.dataset.season = def.id;
  }
  for (const area of WORLD_AREAS) {
    const root = WORLD_ROOTS[area.id];
    if (!root) continue;
    if (root.userData.seasonSnow) root.userData.seasonSnow.visible = !!(def && def.snow);
    if (root.userData.seasonFoliageMat && def) {
      root.userData.seasonFoliageMat.color.setHex(def.foliageTint);
    }
  }
  rebuildSeasonParticles(def);
}

function setSeasonState(seasonId, resetTimer) {
  const def = SEASON_DEFS[seasonId];
  if (!def) return null;
  if (!game.season) game.season = { id: 'spring', timeLeft: CONFIG.seasonDurationSeconds };
  game.season.id = def.id;
  game.coldTimer = 0;
  if (resetTimer !== false || !Number.isFinite(game.season.timeLeft)) {
    game.season.timeLeft = Math.max(1, Number(CONFIG.seasonDurationSeconds) || 180);
  }
  applySeasonEnvironment();
  if (game.player) rebalancePedestriansForPhase();
  return def;
}

function updateSeason(dt) {
  if (!CONFIG.seasonsEnabled || !game.season) return;
  if (!Number.isFinite(game.season.timeLeft) || game.season.timeLeft <= 0) {
    game.season.timeLeft = Math.max(1, Number(CONFIG.seasonDurationSeconds) || 180);
  }
  game.season.timeLeft -= dt;
  if (game.season.timeLeft > 0) return;
  const index = Math.max(0, SEASON_ORDER.indexOf(getSeasonId()));
  const nextId = SEASON_ORDER[(index + 1) % SEASON_ORDER.length];
  const nextDef = setSeasonState(nextId, true);
  if (nextDef) {
    showToast('季节变化：' + nextDef.fullName + '。' + nextDef.announce, 2.4);
  }
}

function rebalancePedestriansForPhase() {
  if (!game.player || game.location !== 'street') return;
  const limit = getLimits().maxPedestrians;
  while (game.peds.length > limit) {
    let farthest = null;
    let farthestDistance = -1;
    for (const ped of game.peds) {
      const distance = dist2D(ped.x, ped.z, game.player.x, game.player.z);
      if (distance > farthestDistance) {
        farthestDistance = distance;
        farthest = ped;
      }
    }
    if (!farthest) break;
    removePedestrian(farthest);
  }
  if (getDayNightPhase() === 'day') {
    game.pedSpawnTimer = Math.min(game.pedSpawnTimer, 1.0);
  }
}

function setDayNightPhaseState(phase, resetTimer) {
  if (!game.dayNight) game.dayNight = { phase: 'day', timeLeft: CONFIG.dayNightPhaseSeconds };
  game.dayNight.phase = phase === 'night' ? 'night' : 'day';
  game.coldTimer = 0;
  if (resetTimer !== false) game.dayNight.timeLeft = Math.max(1, Number(CONFIG.dayNightPhaseSeconds) || 120);
  applyDayNightEnvironment();
  if (game.player) rebalancePedestriansForPhase();
}

function updateDayNight(dt) {
  if (!CONFIG.dayNightEnabled || !game.dayNight) return;
  if (!game.dayNight.timeLeft || game.dayNight.timeLeft <= 0) {
    game.dayNight.timeLeft = Math.max(1, Number(CONFIG.dayNightPhaseSeconds) || 120);
  }
  game.dayNight.timeLeft -= dt;
  if (game.dayNight.timeLeft > 0) return;
  game.dayNight.timeLeft = Math.max(1, Number(CONFIG.dayNightPhaseSeconds) || 120);
  const next = game.dayNight.phase === 'night' ? 'day' : 'night';
  game.dayNight.phase = next;
  game.coldTimer = 0;
  applyDayNightEnvironment();
  rebalancePedestriansForPhase();
}

function getFoodRespawnInterval() {
  const multiplier = getDayNightPhase() === 'night'
    ? CONFIG.nightFoodRespawnMultiplier
    : CONFIG.dayFoodRespawnMultiplier;
  const base = randRange(CONFIG.foodRespawnMin, CONFIG.foodRespawnMax) * multiplier;
  return Math.max(0.2, weightToInterval(base, getEffectiveSpawnWeights().foods));
}

function getFoodSpawnInterval() {
  const multiplier = Math.max(0.1, Number(CONFIG.foodSpawnMultiplier) || 1);
  return Math.max(0.2, getFoodRespawnInterval() / multiplier);
}
