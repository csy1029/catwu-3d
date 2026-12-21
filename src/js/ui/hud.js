function updateHUD() {
  if (!els.hpPill) return;
  const maxHp = getMaxHp();
  const hp = clamp(game.hp, 0, maxHp);
  const structureKey = maxHp.toFixed(2);
  if (uiCache.heartsKey !== structureKey) {
    els.hearts.textContent = '';
    const heartCount = Math.max(1, Math.ceil(maxHp - 0.000001));
    for (let i = 0; i < heartCount; i++) {
      const heart = document.createElement('span');
      heart.className = 'heart';
      const base = document.createElement('span');
      base.className = 'heart-base';
      base.textContent = HEART_CHAR;
      const fill = document.createElement('span');
      fill.className = 'heart-fill';
      fill.textContent = HEART_CHAR;
      heart.appendChild(base);
      heart.appendChild(fill);
      els.hearts.appendChild(heart);
    }
    uiCache.heartsKey = structureKey;
    uiCache.heartFillKey = '';
  }

  const hpVisual = Math.round(clamp(hp, 0, maxHp) * 20) / 20;
  const fillKey = hpVisual + '|' + structureKey;
  if (uiCache.heartFillKey !== fillKey) {
    const hearts = els.hearts.children;
    for (let i = 0; i < hearts.length; i++) {
      const fill = hearts[i].lastElementChild;
      if (fill) fill.style.width = (clamp(hpVisual - i, 0, 1) * 100).toFixed(1) + '%';
    }
    const hpText = Math.round(hp * 100) / 100;
    const maxText = Math.round(maxHp * 100) / 100;
    els.hpPill.setAttribute('aria-label', '生命值 ' + hpText + ' / ' + maxText);
    uiCache.heartFillKey = fillKey;
  }

  const maxStamina = getMaxStamina();
  const staminaKey = Math.round(game.stamina * 10) + '|' + maxStamina;
  if (uiCache.staminaKey !== staminaKey) {
    const pct = clamp((game.stamina / maxStamina) * 100, 0, 100);
    els.staminaFill.style.width = pct.toFixed(1) + '%';
    els.staminaValue.textContent = String(Math.round(game.stamina));
    const low = game.stamina < CONFIG.lowStaminaThreshold;
    els.staminaFill.classList.toggle('low', low);
    els.staminaTrack.parentElement.classList.toggle('stamina-low', low);
    els.staminaTrack.setAttribute('aria-valuenow', String(Math.round(game.stamina)));
    els.staminaTrack.setAttribute('aria-valuemax', String(maxStamina));
    uiCache.staminaKey = staminaKey;
  }

  const scoreKey = String(game.score);
  if (uiCache.scoreKey !== scoreKey) {
    els.score.textContent = scoreKey;
    if (game.mode === 'gameover') els.finalScore.textContent = scoreKey;
    uiCache.scoreKey = scoreKey;
  }

  const gumText = game.gum <= 0
    ? '用完了'
    : (game.gumCooldown > 0 ? '冷却 ' + game.gumCooldown.toFixed(1) + 's' : '就绪');
  const gumKey = game.gum + '|' + gumText;
  if (uiCache.gumKey !== gumKey) {
    els.gumCount.textContent = '×' + game.gum;
    els.gumStatus.textContent = gumText;
    els.gumPill.classList.toggle('cooling', game.gum > 0 && game.gumCooldown > 0);
    els.gumPill.classList.toggle('empty-gum', game.gum <= 0);
    els.gumPill.setAttribute('aria-label', '口香糖 ' + game.gum + ' 个，' + gumText);
    uiCache.gumKey = gumKey;
  }

  const progress = getPlayerProgress();
  const progressKey = [
    progress.level, Math.floor(progress.xp), progress.needed,
    progress.maxed ? 'max' : progress.maxLevel,
  ].join('|');
  if (uiCache.progressKey !== progressKey) {
    els.playerLevel.textContent = 'Lv.' + progress.level + '/' + progress.maxLevel;
    const xpText = progress.maxed ? 'MAX' : Math.floor(progress.xp) + '/' + progress.needed;
    els.xpValue.textContent = xpText;
    els.xpFill.style.width = (progress.ratio * 100).toFixed(1) + '%';
    els.xpFill.classList.toggle('maxed', progress.maxed);
    els.xpTrack.setAttribute('aria-valuemax', String(progress.maxed ? 1 : progress.needed));
    els.xpTrack.setAttribute('aria-valuenow', String(progress.maxed ? 1 : Math.floor(progress.xp)));
    els.levelPill.setAttribute('aria-label', '等级 ' + progress.level + ' / ' + progress.maxLevel + '，' + (progress.maxed ? '经验已满' : '经验 ' + Math.floor(progress.xp) + ' / ' + progress.needed));
    uiCache.progressKey = progressKey;
  }

  const attributes = game.attributes || { intelligence: 1, charm: 1, strength: 1 };
  const combatType = normalizeCombatTypeValue(game.playerCombatType) || 'balanced';
  const combatTypeDef = COMBAT_TYPE_DEFS[combatType] || COMBAT_TYPE_DEFS.balanced;
  const attributeKey = [
    attributes.intelligence, attributes.charm, attributes.strength, combatType,
  ].join('|');
  if (uiCache.attributeKey !== attributeKey) {
    if (els.attrIntelligence) els.attrIntelligence.textContent = String(attributes.intelligence);
    if (els.attrCharm) els.attrCharm.textContent = String(attributes.charm);
    if (els.attrStrength) els.attrStrength.textContent = String(attributes.strength);
    if (els.attributePill) {
      els.attributePill.setAttribute('aria-label',
        '智力 ' + attributes.intelligence + '，魅力 ' + attributes.charm + '，力量 ' + attributes.strength);
    }
    if (els.playerTypeLabel) els.playerTypeLabel.textContent = combatTypeDef.name;
    if (els.playerTypePill) {
      els.playerTypePill.className = 'hud-pill type-pill type-' + combatType;
      els.playerTypePill.setAttribute('aria-label', '猫类型 ' + combatTypeDef.name);
    }
    uiCache.attributeKey = attributeKey;
  }

  updateSkillHud();
}

function updateSkillHud() {
  if (!els.skillsRow || !els.skillChips || !els.counterPill) return;
  const owned = SKILL_DEFS.filter((skill) => getSkillStacks(skill.id) > 0);
  const skillsKey = owned.map((skill) => skill.id + ':' + getSkillStacks(skill.id)).join(',');
  if (uiCache.skillsKey !== skillsKey) {
    els.skillChips.textContent = '';
    for (const def of owned) {
      const count = getSkillStacks(def.id);
      const chip = document.createElement('span');
      chip.className = 'skill-chip';
      chip.title = def.name + ' ×' + count + '：' + def.desc;
      chip.setAttribute('aria-label', def.name + ' ' + count + ' 层：' + def.desc);
      const icon = document.createElement('span');
      icon.className = 'skill-icon';
      icon.textContent = def.icon;
      const name = document.createElement('span');
      name.className = 'skill-chip-name';
      name.textContent = def.shortName;
      chip.appendChild(icon);
      chip.appendChild(name);
      if (count > 1) {
        const stack = document.createElement('span');
        stack.className = 'skill-chip-stack';
        stack.textContent = '×' + count;
        chip.appendChild(stack);
      }
      els.skillChips.appendChild(chip);
    }
    const more = document.createElement('span');
    more.className = 'skill-chip skill-chip-more';
    more.hidden = true;
    els.skillChips.appendChild(more);
    els.skillsRow.hidden = owned.length === 0;
    fitSkillChips(more);
    uiCache.skillsKey = skillsKey;
  }

  const counter = getCounterTruckStatus();
  const counterChance = Math.round(getCounterTruckChance() * 100);
  const counterKey = counter.text + '|' + counter.unlocked + '|' + counter.ready + '|' + counterChance;
  if (uiCache.counterKey !== counterKey) {
    els.counterStatus.textContent = counter.text;
    els.counterPill.classList.toggle('locked', !counter.unlocked);
    els.counterPill.classList.toggle('cooling', counter.unlocked && !counter.ready);
    els.counterPill.classList.toggle('ready', counter.ready);
    els.counterPill.setAttribute('aria-label', '反杀卡车 ' + counter.text);
    els.counterPill.title = counter.unlocked
      ? '反杀卡车：' + counter.text + '（成功率 ' + counterChance + '%）'
      : '反杀卡车：6 级或拥有“卡车猎手”后解锁';
    uiCache.counterKey = counterKey;
  }
}

function fitSkillChips(more) {
  if (!els.skillChips || !more) return;
  const chips = Array.from(els.skillChips.querySelectorAll('.skill-chip:not(.skill-chip-more)'));
  if (chips.length === 0) return;
  const available = els.skillChips.clientWidth;
  if (!(available > 0)) return;
  if (els.skillChips.scrollWidth <= available) {
    more.hidden = true;
    return;
  }
  more.hidden = false;
  let shown = chips.length;
  for (let i = chips.length - 1; i >= 1; i--) {
    chips[i].style.display = 'none';
    shown -= 1;
    more.textContent = '+' + (chips.length - shown);
    if (els.skillChips.scrollWidth <= available) break;
  }
  const hiddenNames = chips.slice(shown).map((chip) => chip.getAttribute('aria-label') || '').join('；');
  more.title = '还有 ' + (chips.length - shown) + ' 个技能：' + hiddenNames;
  more.setAttribute('aria-label', '还有 ' + (chips.length - shown) + ' 个技能');
}

function updateUpgradeUI() {
  if (!els.upgradeScreen || !game.upgrade) return;
  const from = Math.max(1, game.upgrade.fromLevel);
  const to = Math.max(from + 1, game.upgrade.toLevel);
  els.upgradeTitle.textContent = 'Lv.' + from + ' → Lv.' + to;
  els.upgradeSub.textContent = '老吴升到了 Lv.' + to + '！选择一项技能带入街头。';
  const progress = getPlayerProgress();
  const xpText = progress.maxed ? 'MAX' : Math.floor(progress.xp) + '/' + progress.needed;
  els.upgradeXpFill.style.width = (progress.ratio * 100).toFixed(1) + '%';
  els.upgradeXpFill.classList.toggle('maxed', progress.maxed);
  els.upgradeXpValue.textContent = xpText;
  els.upgradeXpTrack.setAttribute('aria-valuemax', String(progress.maxed ? 1 : progress.needed));
  els.upgradeXpTrack.setAttribute('aria-valuenow', String(progress.maxed ? 1 : Math.floor(progress.xp)));
  els.skillCards.textContent = '';
  const choices = Array.isArray(game.upgrade.choices) ? game.upgrade.choices : [];
  for (const def of choices) {
    const count = getSkillStacks(def.id);
    const skillType = SKILL_TYPE_DEFS[def.type] || SKILL_TYPE_DEFS.intelligence;
    const attributeDef = ATTRIBUTE_DEFS[skillType.attr] || ATTRIBUTE_DEFS.intelligence;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'skill-card';
    card.setAttribute('data-skill-id', def.id);
    card.setAttribute('aria-label', def.name + '，' + skillType.name + '，选择后' + attributeDef.name + ' +1：' + def.desc + '。当前 ' + count + ' / ' + def.maxStacks + ' 层');
    if (game.upgrade.selected) card.disabled = true;
    const head = document.createElement('span');
    head.className = 'skill-card-head';
    const icon = document.createElement('span');
    icon.className = 'skill-icon';
    icon.textContent = def.icon;
    const name = document.createElement('span');
    name.className = 'skill-card-name';
    name.textContent = def.name;
    head.appendChild(icon);
    head.appendChild(name);
    const typeTag = document.createElement('span');
    typeTag.className = 'skill-type-tag type-' + def.type;
    typeTag.textContent = skillType.name + ' · ' + attributeDef.name + ' +1';
    const desc = document.createElement('span');
    desc.className = 'skill-card-desc';
    desc.textContent = def.desc;
    const stack = document.createElement('span');
    stack.className = 'skill-card-stack';
    stack.textContent = '当前 ' + count + ' / ' + def.maxStacks + ' 层';
    card.appendChild(head);
    card.appendChild(typeTag);
    card.appendChild(desc);
    card.appendChild(stack);
    els.skillCards.appendChild(card);
  }
  els.upgradeNote.textContent = '三选一：选择一张技能卡后立即生效，不能跳过';
}

function updateColdHUD() {
  if (!els.coldRow) return;
  const active = isWinterNightRisk() && game.location === 'street' &&
    game.mode !== 'menu' && game.mode !== 'gameover';
  els.coldRow.hidden = !active;
  if (!active) return;
  const remaining = getWinterExposureRemaining();
  const text = remaining.toFixed(1) + 's';
  if (els.coldCountdown && els.coldCountdown.textContent !== text) {
    els.coldCountdown.textContent = text;
  }
  if (els.coldPill) {
    els.coldPill.setAttribute('aria-label', '寒冷倒计时 ' + remaining.toFixed(1) + ' 秒');
  }
}

function updateActionButtons() {
  if (!els.btnGum) return;
  const playing = game.mode === 'playing';
  const nearPed = !!game.nearPed;
  const nearCat = !!game.nearCat;
  const nearDog = !!game.nearDog;
  const nearFood = !!game.nearFood;
  const gumReady = playing && game.hp < getMaxHp() - 0.000001 && game.gum > 0 && game.gumCooldown <= 0;
  const hissReady = playing && game.hissCooldown <= 0;
  const eatReady = playing && nearFood && canEatFoodNow(game.nearFood);
  const nearFoodDef = game.nearFood ? getFoodTypeDef(game.nearFood) : null;
  const key = [
    playing, nearPed, nearCat, nearDog, game.nearDog ? game.nearDog.state : '', nearFood, gumReady, hissReady, eatReady,
    nearFoodDef ? nearFoodDef.name : '',
    game.gum, Math.round(game.hp * 10), Math.round(game.stamina * 10),
    game.gumCooldown > 0 ? game.gumCooldown.toFixed(1) : '',
    game.hissCooldown > 0 ? game.hissCooldown.toFixed(1) : '',
  ].join('|');
  if (key === uiCache.actionKey) return;
  uiCache.actionKey = key;
  els.btnGum.disabled = !gumReady;
  els.btnHiss.disabled = !hissReady;
  els.btnEat.disabled = !eatReady;
  els.btnGum.title = gumReady ? '嚼口香糖，恢复 1 点生命' : (game.gum <= 0 ? '口香糖用完了' : (game.hp >= getMaxHp() - 0.000001 ? '生命已满' : '暂时不可用'));
  els.btnHiss.title = hissReady
    ? (nearDog
      ? '哈气，吓退附近大狗'
      : (nearCat
        ? '哈气，激怒附近猫强制开战'
        : (nearPed ? '哈气，吓跑附近路人' : '哈气（无目标也会发出“哈！”）')))
    : '哈气冷却中';
  els.btnHiss.setAttribute('aria-label', nearCat ? '哈气，激怒附近猫强制开战' : '哈气');
  els.btnEat.title = eatReady
    ? (nearFoodDef && nearFoodDef.deadly
      ? '吃掉' + nearFoodDef.name
      : (nearFoodDef && nearFoodDef.buffType
        ? '吃掉' + nearFoodDef.name + '，获得临时增益'
        : (getFoodHpHeal() > 0 ? '吃掉附近食物，恢复体力并回血' : '吃掉附近食物，恢复体力')))
    : (nearFood ? '暂时不可用' : '靠近食物后才能吃');
}

function updateInteractButton() {
  if (!els.btnInteract) return;
  const target = game.mode === 'playing' ? game.interaction : null;
  const roomLocal = game.mode === 'playing' && game.location === 'interior' &&
    game.roomInteraction && game.roomInteraction.kind === 'rest';
  const key = [
    game.mode, game.location, target ? target.kind : 'none',
    target ? (target.houseId || target.gapId || target.prankId || target.roofId || target.label || '') : '', showTouchUI ? 'touch' : 'desktop', roomLocal ? 'room-local' : '',
  ].join('|');
  if (uiCache.interactionKey === key) return;
  uiCache.interactionKey = key;
  els.btnInteract.hidden = !target;
  if (!target) return;
  const house = target.kind === 'enter-house' || target.kind === 'exit-house'
    ? getHouseById(target.houseId)
    : null;
  els.interactLabel.textContent = target.label;
  const roomSuffix = target.kind === 'squeeze'
    ? '（猫是液体）'
    : (target.kind === 'prank'
      ? '（恶作剧）'
      : (target.kind === 'roof-up' || target.kind === 'roof-down'
        ? '（屋顶路线）'
        : (house ? house.name : '')));
  els.btnInteract.setAttribute('aria-label', target.label + roomSuffix);
  els.btnInteract.title = target.label + roomSuffix + (roomLocal ? '（点按钮）' : '（E）');
}

function updateRoomActionButton() {
  if (!els.btnRoomAction) return;
  const target = game.mode === 'playing' && game.location === 'interior' &&
    game.roomInteraction && game.roomInteraction.kind === 'rest'
    ? game.roomInteraction
    : null;
  const cooldownKey = target ? Math.ceil(target.cooldown * 10) : 0;
  const key = [
    game.mode, game.location, target ? target.kind : 'none',
    target ? target.houseId : '', target && target.ready ? 'ready' : 'cooling', cooldownKey,
  ].join('|');
  if (uiCache.roomActionKey === key) return;
  uiCache.roomActionKey = key;
  els.btnRoomAction.hidden = !target;
  if (els.interactKeycap) els.interactKeycap.hidden = !!target;
  if (!target) return;
  els.roomActionLabel.textContent = target.label;
  els.btnRoomAction.disabled = !target.ready;
  els.btnRoomAction.title = target.ready
    ? '在猫窝休息' + (showTouchUI ? '' : '（E）')
    : '猫窝冷却中 ' + target.cooldown.toFixed(1) + ' 秒';
  els.btnRoomAction.setAttribute(
    'aria-label',
    target.ready ? '在猫窝休息' : '猫窝休息冷却中 ' + target.cooldown.toFixed(1) + ' 秒'
  );
}
