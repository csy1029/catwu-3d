function createDefaultRecords() {
  const achievements = {};
  for (const def of ACHIEVEMENT_DEFS) achievements[def.id] = false;
  return {
    version: 1,
    bestLevel: 1,
    bestScore: 0,
    bestCatStreak: 0,
    totalCatDefeats: 0,
    totalCounterKills: 0,
    firstCounter: false,
    achievements,
  };
}

function normalizeRecords(raw) {
  const base = createDefaultRecords();
  if (!raw || typeof raw !== 'object') return base;
  base.bestLevel = clamp(
    Math.floor(Number(raw.bestLevel) || 1), 1,
    Math.max(1, Math.floor(CONFIG.playerMaxLevel))
  );
  base.bestScore = Math.max(0, Math.floor(Number(raw.bestScore) || 0));
  base.bestCatStreak = Math.max(0, Math.floor(Number(raw.bestCatStreak) || 0));
  base.totalCatDefeats = Math.max(0, Math.floor(Number(raw.totalCatDefeats) || 0));
  base.totalCounterKills = Math.max(0, Math.floor(Number(raw.totalCounterKills) || 0));
  const ach = raw.achievements && typeof raw.achievements === 'object' ? raw.achievements : {};
  for (const def of ACHIEVEMENT_DEFS) base.achievements[def.id] = !!ach[def.id];
  base.firstCounter = !!raw.firstCounter || base.achievements.firstCounter;
  return base;
}

function loadRecords() {
  try {
    if (!window.localStorage) return createDefaultRecords();
    const raw = window.localStorage.getItem(RECORDS_STORAGE_KEY);
    return raw ? normalizeRecords(JSON.parse(raw)) : createDefaultRecords();
  } catch (error) {
    return createDefaultRecords();
  }
}

function saveRecords() {
  try {
    if (window.localStorage) window.localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch (error) {
    // 本地存储被禁用时仍可正常游玩，只是不持久化记录。
  }
}

function getUnlockedAchievementCount() {
  return ACHIEVEMENT_DEFS.reduce((count, def) => count + (records.achievements[def.id] ? 1 : 0), 0);
}

function refreshRecordsUI() {
  if (!records) return;
  const text = '历史最佳：最高等级 Lv.' + records.bestLevel +
    ' · 最高分 ' + records.bestScore +
    ' · 成就 ' + getUnlockedAchievementCount() + '/' + ACHIEVEMENT_DEFS.length;
  const unlocked = ACHIEVEMENT_DEFS
    .filter((def) => records.achievements[def.id])
    .map((def) => def.name);
  if (els.recordNote) {
    els.recordNote.textContent = text;
    els.recordNote.hidden = false;
  }
  if (els.endRecord) {
    els.endRecord.textContent = text + (unlocked.length > 0 ? '；已解锁：' + unlocked.join('、') : '');
    els.endRecord.hidden = false;
  }
}

function clearAchievementPopups() {
  achievementPopupQueue.length = 0;
  achievementCurrent = null;
  if (els.achievementStack) els.achievementStack.textContent = '';
}

function showNextAchievementPopup() {
  if (!els.achievementStack || achievementCurrent) return;
  const def = achievementPopupQueue.shift();
  if (!def) return;
  const item = document.createElement('div');
  item.className = 'achievement-popup';
  const icon = document.createElement('span');
  icon.className = 'achievement-popup-icon';
  icon.textContent = '★';
  const body = document.createElement('div');
  body.className = 'achievement-popup-body';
  const kicker = document.createElement('span');
  kicker.className = 'achievement-popup-kicker';
  kicker.textContent = '成就解锁：';
  const name = document.createElement('strong');
  name.className = 'achievement-popup-name';
  name.textContent = def.name;
  body.appendChild(kicker);
  body.appendChild(name);
  item.appendChild(icon);
  item.appendChild(body);
  els.achievementStack.appendChild(item);
  const now = game.clock;
  achievementCurrent = {
    el: item,
    id: def.id,
    name: def.name,
    until: now + ACHIEVEMENT_POPUP_SECONDS,
    fadeAt: now + ACHIEVEMENT_POPUP_SECONDS - ACHIEVEMENT_POPUP_FADE_SECONDS,
  };
}

function enqueueAchievementPopup(def) {
  if (!def || !els.achievementStack) return;
  achievementPopupQueue.push(def);
  if (!achievementCurrent) showNextAchievementPopup();
}

function updateAchievementPopups() {
  if (!achievementCurrent) {
    if (achievementPopupQueue.length > 0) showNextAchievementPopup();
    return;
  }
  if (game.clock >= achievementCurrent.fadeAt) {
    achievementCurrent.el.classList.add('is-hiding');
  }
  if (game.clock >= achievementCurrent.until) {
    achievementCurrent.el.remove();
    achievementCurrent = null;
    if (achievementPopupQueue.length > 0) showNextAchievementPopup();
  }
}

function unlockAchievement(id) {
  const def = ACHIEVEMENT_DEFS.find((item) => item.id === id);
  if (!def || !records || records.achievements[id]) return false;
  records.achievements[id] = true;
  if (id === 'firstCounter') records.firstCounter = true;
  saveRecords();
  refreshRecordsUI();
  enqueueAchievementPopup(def);
  return true;
}

function recordLevelProgress() {
  let changed = false;
  if (game.level > records.bestLevel) {
    records.bestLevel = game.level;
    changed = true;
  }
  if (game.level >= 10) unlockAchievement('level10');
  if (game.level >= 15) unlockAchievement('level15');
  if (changed) {
    saveRecords();
    refreshRecordsUI();
  }
}

function recordScoreProgress() {
  let changed = false;
  if (game.score > records.bestScore) {
    records.bestScore = game.score;
    changed = true;
  }
  if (game.score >= 20) unlockAchievement('score20');
  if (changed) {
    saveRecords();
    refreshRecordsUI();
  }
}

function addScore(amount) {
  const value = Math.max(0, Number(amount) || 0);
  if (!(value > 0)) return 0;
  game.score += value;
  recordScoreProgress();
  return value;
}

function recordCatDefeat() {
  game.catStreak = (game.catStreak || 0) + 1;
  if (game.catStreak > records.bestCatStreak) records.bestCatStreak = game.catStreak;
  records.totalCatDefeats += 1;
  if (game.catStreak >= 5) unlockAchievement('streak5');
  saveRecords();
  refreshRecordsUI();
}

function resetCatStreak() {
  if (game.catStreak > 0) game.catStreak = 0;
}

function recordCounterSuccess() {
  records.totalCounterKills += 1;
  if (!records.firstCounter) {
    records.firstCounter = true;
    unlockAchievement('firstCounter');
  }
  saveRecords();
  refreshRecordsUI();
}

function finalizeRunRecords() {
  if (game.level > records.bestLevel) records.bestLevel = game.level;
  if (game.score > records.bestScore) records.bestScore = game.score;
  saveRecords();
  refreshRecordsUI();
}

function clearSavedRecords() {
  records = createDefaultRecords();
  try {
    if (window.localStorage) window.localStorage.removeItem(RECORDS_STORAGE_KEY);
  } catch (error) {}
  refreshRecordsUI();
  clearAchievementPopups();
}

function getLimits() {
  const small = coarsePointer ||
    window.innerWidth < 900 ||
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) ||
    (navigator.deviceMemory && navigator.deviceMemory <= 2);
  const terrainWeights = getTerrainSpawnWeights();
  const seasonWeights = getSeasonSpawnModifiers();
  const effectiveWeights = getEffectiveSpawnWeights();
  const pedBase = small ? CONFIG.maxPedestriansMobile : CONFIG.maxPedestrians;
  const pedMultiplier = getDayNightPhase() === 'night'
    ? CONFIG.nightPedestrianLimitMultiplier
    : CONFIG.dayPedestrianLimitMultiplier;
  return {
    small: !!small,
    maxTrucks: weightToCount(small ? CONFIG.maxTrucksMobile : CONFIG.maxTrucks, effectiveWeights.trucks),
    maxPedestrians: weightToCount(pedBase * pedMultiplier, effectiveWeights.pedestrians),
    maxCats: weightToCount(small ? CONFIG.maxCatsMobile : CONFIG.maxCats, effectiveWeights.cats),
    maxFoods: weightToCount(small ? CONFIG.maxFoodsMobile : CONFIG.maxFoods, effectiveWeights.foods),
    maxDogs: Math.max(1, Math.round(Number(CONFIG.maxDogs) || 1)),
    terrainWeights,
    seasonWeights,
    effectiveWeights,
  };
}

function randRange(min, max) {
  return min + game.rng() * (max - min);
}

function pickWalkX() {
  if (game.rng() < 0.16) {
    return (game.rng() * 2 - 1) * WALK_ZONES.medianMaxAbs;
  }
  const side = game.rng() < 0.5 ? -1 : 1;
  return side * (WALK_ZONES.sideMinAbs + game.rng() * (WALK_ZONES.sideMaxAbs - WALK_ZONES.sideMinAbs));
}

function randomAheadZ(minAhead, maxAhead) {
  let lo = Math.max(-6, game.player.z + minAhead);
  let hi = Math.min(BOUNDS.maxZ - 6, game.player.z + maxAhead);
  if (lo > hi) {
    lo = -6;
    hi = BOUNDS.maxZ - 6;
  }
  return lo + game.rng() * (hi - lo);
}

function isClearOf(x, z, minDist, lists) {
  if (dist2D(x, z, game.player.x, game.player.z) < minDist) return false;
  for (const list of lists) {
    for (const entry of list) {
      if (dist2D(x, z, entry.x, entry.z) < minDist) return false;
    }
  }
  return true;
}

function chooseFreeRosterIndex() {
  const used = new Set(game.cats.map((cat) => cat.rosterIndex));
  const free = [];
  for (let i = 0; i < ROSTER.length; i++) if (!used.has(i)) free.push(i);
  if (free.length === 0) return -1;
  return free[Math.floor(game.rng() * free.length) % free.length];
}
