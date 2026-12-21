function computeHintText() {
  const mode = game.mode;
  if (mode === 'encounter' && game.encounter) {
    return game.encounter.stage === 'choosing' ? '选择「攻击」「格挡」或「逃跑」' : '结算中……';
  }
  if (mode === 'duel') return '';
  if (mode === 'trucked') {
    return game.trucked && game.trucked.counterFailed
      ? '反杀失败！被大卡车卷到了车底……'
      : '被大卡车卷到了车底……';
  }
  if (mode === 'counterTruck') return '反杀卡车！';
  if (mode !== 'playing') return '';
  const buffText = getActiveBuffHintText();
  const buffSuffix = buffText ? ' · ' + buffText : '';
  if (game.location === 'interior') {
    const house = getCurrentHouse();
    const houseName = house ? house.name : '屋里';
    if (game.roomInteraction && game.roomInteraction.kind === 'rest') {
      if (!game.roomInteraction.ready) {
        return houseName + ' · 猫窝冷却 ' + game.roomInteraction.cooldown.toFixed(1) + ' 秒' + buffSuffix;
      }
      if (showTouchUI) return houseName + ' · 点「休息」' + buffSuffix;
      return houseName + ' · 按 E 休息（离开请点「离开」）' + buffSuffix;
    }
    const resultName = house ? getHouseRoomResultName(house.id) : '';
    const resultSuffix = resultName ? ' · ' + resultName : '';
    return (showTouchUI ? houseName + resultSuffix + ' · 点右下「离开」' : houseName + resultSuffix + ' · 按 E 离开') + buffSuffix;
  }
  if (game.interaction && game.interaction.kind === 'enter-house') {
    const house = getHouseById(game.interaction.houseId);
    const houseName = house ? house.name : '猫屋';
    return (showTouchUI ? '点「进入」' + houseName : '按 E 进入' + houseName) + buffSuffix;
  }
  if (game.interaction && game.interaction.kind === 'squeeze') {
    const gap = SQUEEZE_GAPS.find((item) => item.id === game.interaction.gapId);
    const label = gap ? gap.label : '缝隙';
    const action = game.interaction.label || '钻过';
    return (showTouchUI ? '点「' + action + '」' : '按 E ' + action) + '·' + label + '（猫是液体）' + buffSuffix;
  }
  if (game.interaction && game.interaction.kind === 'play-dead') {
    return (showTouchUI ? '点「装死」' : '按 E 装死') + '骗过大狗' +
      (game.playDeadCooldown > 0 ? '（冷却 ' + game.playDeadCooldown.toFixed(1) + 's）' : '') + buffSuffix;
  }
  if (isPlayerOnRoof()) {
    const roof = getRoofById(game.player.roofId);
    const name = roof ? roof.name : '屋顶';
    if (game.interaction && game.interaction.kind === 'roof-down') {
      return (showTouchUI ? '点「下梯」' : '按 E 下梯') + '回到街道 · ' + name + buffSuffix;
    }
    return name + (showTouchUI ? ' · 走到「爬梯」处点「下梯」' : ' · 走到爬梯处按 E 下梯') + buffSuffix;
  }
  if (game.interaction && game.interaction.kind === 'prank') {
    const prank = PRANK_DEFS.find((item) => item.id === game.interaction.prankId);
    const label = prank ? prank.label : '东西';
    const action = game.interaction.label || '推';
    return (showTouchUI ? '点「' + action + '」' : '按 E ' + action) + label + '，制造声响' + buffSuffix;
  }
  if (game.interaction && game.interaction.kind === 'roof-up') {
    return (showTouchUI ? '点「爬梯」' : '按 E 爬梯') + '上屋顶，躲开大狗和卡车' + buffSuffix;
  }
  const threatDog = game.dogs.find((dog) =>
    (dog.state === 'alert' || dog.state === 'chase') &&
    dist2D(game.player.x, game.player.z, dog.x, dog.z) <= CONFIG.dogWarnRange
  );
  if (threatDog) {
    const action = showTouchUI
      ? (game.chocolates > 0 ? '点「哈气」、点「巧克力」或跑进猫屋' : '点「哈气」或跑进猫屋')
      : (game.chocolates > 0 ? '按 H 哈气、按 G 扔巧克力或跑进猫屋' : '按 H 哈气或跑进猫屋');
    return (threatDog.state === 'alert' ? '大狗盯上老吴了！' : '大狗追来了！') + action + buffSuffix;
  }
  const busyDog = game.dogs.find((dog) =>
    (dog.state === 'lured' || dog.state === 'distracted') &&
    dist2D(game.player.x, game.player.z, dog.x, dog.z) <= CONFIG.dogWarnRange
  );
  if (busyDog) {
    return (busyDog.state === 'lured' ? '大狗被巧克力吸引了！' : '大狗吃下巧克力了！')
      + (showTouchUI ? '趁现在快走' : '趁现在快走') + buffSuffix;
  }
  const parts = [];
  if (game.nearPed) {
    const cd = game.hissCooldown;
    if (showTouchUI) {
      parts.push(cd > 0 ? '点「哈气」吓跑路人（冷却 ' + cd.toFixed(1) + ' 秒）' : '点「哈气」吓跑路人');
    } else {
      parts.push(cd > 0 ? '按 H 哈气（冷却 ' + cd.toFixed(1) + ' 秒）' : '按 H 哈气');
    }
  }
  if (game.nearCat) {
    parts.push(showTouchUI ? '点「哈气」激怒附近猫' : '按 H 哈气激怒附近猫');
  }
  if (game.nearDog) {
    if (game.chocolates > 0) {
      parts.push(showTouchUI ? '点「哈气」或「巧克力」' : '按 H 哈气或 G 扔巧克力');
    } else {
      parts.push(showTouchUI ? '点「哈气」吓退大狗' : '按 H 哈气吓退大狗');
    }
  }
  if (game.nearFood) {
    const foodDef = getFoodTypeDef(game.nearFood);
    const staminaRoom = game.stamina < getMaxStamina() - 0.5;
    const hpRoom = getFoodHpHeal() > 0 && game.hp < getMaxHp() - 0.001;
    if (foodDef.deadly) {
      parts.push(showTouchUI ? '点「吃」' + foodDef.name : '按 F 吃' + foodDef.name);
    } else if (foodDef.buffType) {
      const buffName = foodDef.buffType === 'fishJerky' ? '加速' : '狂点加成';
      parts.push(showTouchUI ? '点「吃」' + foodDef.name + '（' + buffName + '）' : '按 F 吃' + foodDef.name + '（' + buffName + '）');
    } else if (!staminaRoom && !hpRoom) {
      parts.push(showTouchUI ? '点「吃」（体力已满）' : '按 F 吃（体力已满）');
    } else if (!staminaRoom && hpRoom) {
      parts.push(showTouchUI ? '点「吃」回血' : '按 F 吃（回血）');
    } else {
      parts.push(showTouchUI ? '点「吃」恢复体力' : '按 F 吃东西');
    }
  }
  if (buffText) parts.push(buffText);
  const region = getCurrentRegion();
  const season = getSeasonDef();
  const prefix = (season && season.name ? season.name + ' · ' : '') + (region ? region.name + ' · ' : '');
  if (parts.length > 0) return prefix + parts.join(' · ');
  if (showTouchUI) return prefix + '左下摇杆移动 · 右下按钮互动';
  return prefix + 'WASD / 方向键移动 · Q 口香糖 · H 哈气 · F 吃';
}

function isTransientStreetHint(text) {
  if (!text) return false;
  return text.endsWith('WASD / 方向键移动 · Q 口香糖 · H 哈气 · F 吃') ||
    text.endsWith('左下摇杆移动 · 右下按钮互动');
}

function updateHint() {
  if (!els.hint) return;
  const text = computeHintText();
  const now = game.clock;
  if (text !== uiCache.hint) {
    uiCache.hint = text;
    els.hint.textContent = text;
    const transient = isTransientStreetHint(text);
    uiCache.hintTransient = transient;
    uiCache.hintFadeAt = transient ? now + 4.0 : 0;
    uiCache.hintHideAt = transient ? now + 4.35 : 0;
    els.hint.classList.remove('hint-fading');
  }
  const row = els.hint.parentElement;
  if (!row) return;
  if (!text) {
    row.hidden = true;
    els.hint.classList.remove('hint-fading');
    return;
  }
  if (!uiCache.hintTransient) {
    row.hidden = false;
    els.hint.classList.remove('hint-fading');
    return;
  }
  if (now >= uiCache.hintHideAt) {
    row.hidden = true;
    els.hint.classList.remove('hint-fading');
    return;
  }
  row.hidden = false;
  els.hint.classList.toggle('hint-fading', now >= uiCache.hintFadeAt);
}

function refreshUI() {
  if (!els.startScreen) return;
  const mode = game.mode;
  const enc = game.encounter;
  if (els.shell) els.shell.classList.toggle('inside-house', game.location === 'interior');
  updateInteriorVisibility();
  updateWorldAreaVisibility();
  if (mode !== 'playing') {
    game.interaction = null;
    game.roomInteraction = null;
  }
  els.startScreen.hidden = mode !== 'menu';
  els.endScreen.hidden = mode !== 'gameover';
  els.hud.hidden = mode === 'menu' || mode === 'gameover';
  els.actionBar.hidden = mode !== 'playing';
  els.actionBar.classList.toggle('mash-hidden', mode === 'duel' || mode === 'pvp');
  els.joystick.hidden = !(mode === 'playing' && showTouchUI);
  els.encounterPanel.hidden = !(mode === 'encounter' && !!enc);
  els.duelPanel.hidden = mode !== 'duel';
  if (els.pvpOfferPanel) els.pvpOfferPanel.hidden = !(mode === 'playing' && network.active && game.pvp.phase === 'offer');
  if (els.pvpInvitePanel) els.pvpInvitePanel.hidden = !(mode === 'playing' && network.active && game.pvp.phase === 'incoming');
  if (els.pvpWaitPanel) els.pvpWaitPanel.hidden = !(mode === 'playing' && network.active && (game.pvp.phase === 'outgoing' || game.pvp.phase === 'accepted'));
  if (els.pvpPanel) els.pvpPanel.hidden = mode !== 'pvp';
  els.upgradeScreen.hidden = !(mode === 'levelup' && !!game.upgrade);
  if (els.multiplayerScreen) els.multiplayerScreen.hidden = !(network.uiOpen && mode === 'menu' && !network.active);
  networkUpdateHud();

  if (els.pvpOfferPanel && !els.pvpOfferPanel.hidden) {
    if (els.pvpOfferText) {
      els.pvpOfferText.textContent = '附近的猫友 ' + (pvpNameFor(game.pvp.offerPeerId) || '猫友') +
        ' 也在看你。选择“是”发送吴一把邀请，选择“否”进入 5 秒冷却。';
    }
  }
  if (els.pvpInvitePanel && !els.pvpInvitePanel.hidden) {
    if (els.pvpInviteName) els.pvpInviteName.textContent = (game.pvp.opponentName || '猫友') + ' 邀请你吴一把';
  }
  if (els.pvpWaitPanel && !els.pvpWaitPanel.hidden) {
    if (els.pvpWaitText) {
      els.pvpWaitText.textContent = game.pvp.phase === 'accepted'
        ? '已应战，等待吴一把开始……'
        : '已邀请 ' + (game.pvp.opponentName || '猫友') + '，等待回应……';
    }
  }

  if (mode === 'encounter' && enc) {
    els.opponentName.textContent = catLabel(enc.cat);
    if (els.encounterTypeHint) {
      const typeHint = enc.typeHint || '';
      els.encounterTypeHint.textContent = typeHint;
      els.encounterTypeHint.hidden = !typeHint;
    }
    if (enc.stage === 'choosing') {
      els.encounterSub.textContent = '选择你的行动';
      els.btnAttack.disabled = false;
      els.btnBlock.disabled = false;
      els.btnEscape.disabled = false;
      els.btnAttack.classList.remove('selected');
      els.btnBlock.classList.remove('selected');
      els.btnEscape.classList.remove('selected');
      els.reveal.hidden = true;
      els.outcomeText.hidden = true;
      els.outcomeText.textContent = '';
    } else {
      els.encounterSub.textContent = '结算中……';
      els.btnAttack.disabled = true;
      els.btnBlock.disabled = true;
      els.btnEscape.disabled = true;
      els.btnAttack.classList.toggle('selected', enc.playerChoice === 'attack');
      els.btnBlock.classList.toggle('selected', enc.playerChoice === 'block');
      els.btnEscape.classList.remove('selected');
      els.reveal.hidden = false;
      els.revealPlayer.textContent = CHOICE_LABEL[enc.playerChoice] || '—';
      els.revealAiName.textContent = catLabel(enc.cat);
      els.revealAi.textContent = CHOICE_LABEL[enc.aiChoice] || '—';
      els.outcomeText.hidden = !enc.text;
      els.outcomeText.textContent = enc.text || '';
    }
  }

  if (mode === 'duel' && game.duel && els.duelTypeHint) {
    const typeHint = game.duel.typeHint || '';
    els.duelTypeHint.textContent = typeHint;
    els.duelTypeHint.hidden = !typeHint;
  }

  if (mode === 'pvp') updatePvpUI(true);

  if (mode !== 'playing' && mode !== 'trucked' && mode !== 'counterTruck') hideToastNow();
  if (mode === 'gameover') els.finalScore.textContent = String(game.score);
  if (mode === 'levelup') updateUpgradeUI();
}

function syncUI(force) {
  if (force) {
    uiCache.heartsKey = '';
    uiCache.heartFillKey = '';
    uiCache.staminaKey = '';
    uiCache.scoreKey = '';
    uiCache.gumKey = '';
    uiCache.actionKey = '';
    uiCache.hint = null;
    uiCache.duelKey = '';
    uiCache.pvpKey = '';
    uiCache.progressKey = '';
    uiCache.attributeKey = '';
    uiCache.skillsKey = null;
    uiCache.counterKey = '';
    uiCache.interactionKey = null;
    uiCache.roomActionKey = null;
  }
  updateHUD();
  updateColdHUD();
  updateActionButtons();
  updateInteractButton();
  updateRoomActionButton();
  updatePlayDeadButton();
  updateHint();
  if (game.mode === 'duel') updateDuelUI(false);
  if (game.mode === 'pvp') updatePvpUI(false);
  updateToastVisibility();
}
