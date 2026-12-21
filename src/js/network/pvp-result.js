function pvpStepApart() {
  const p = game.pvp;
  const remote = network.remote.get(p.opponentId);
  if (!remote || !remote.state || !game.player) return;
  const dx = game.player.x - Number(remote.state.x || 0);
  const dz = game.player.z - Number(remote.state.z || 0);
  const d = Math.hypot(dx, dz);
  if (d < 0.01) return;
  if (d < Math.max(1.2, Number(CONFIG.pvpTriggerDistance) || 2.6)) {
    const push = Math.min(1.4, 2.6 - d);
    game.player.x = clamp(game.player.x + (dx / d) * push, BOUNDS.minX, BOUNDS.maxX);
    game.player.z = clamp(game.player.z + (dz / d) * push, BOUNDS.minZ, BOUNDS.maxZ);
    game.player.root.position.set(game.player.x, 0, game.player.z);
  }
}

function pvpApplyResult(data) {
  const p = game.pvp;
  if (!p || p.applied || game.mode !== 'pvp') return false;
  const selfId = network.selfId;
  const opponentId = p.opponentId;
  const taps = data && data.taps && typeof data.taps === 'object' ? data.taps : {};
  if (taps[selfId] != null) p.selfTaps = Math.max(0, Number(taps[selfId]) || 0);
  if (taps[opponentId] != null) p.otherTaps = Math.max(0, Number(taps[opponentId]) || 0);
  const winnerId = data && data.winnerId ? String(data.winnerId) : null;
  const tie = !winnerId;
  p.applied = true;
  if (tie) {
    p.resultText = '吴一把平局：双方退开，不扣血、不给经验。';
  } else if (winnerId === selfId) {
    const score = addScore(CONFIG.pvpWinScore);
    gainXp(CONFIG.pvpWinXp);
    p.resultText = '吴一把获胜！+' + score + ' 分，+' + CONFIG.pvpWinXp + ' 经验。';
  } else {
    const before = game.hp;
    game.hp = Math.max(Math.max(1, Number(CONFIG.pvpMinHp) || 1), game.hp - Math.max(0, Number(CONFIG.pvpLoseHp) || 1));
    const lost = Math.max(0, before - game.hp);
    p.resultText = lost > 0
      ? '吴一把落败：生命 -' + lost + '（最低保留 ' + Math.max(1, Number(CONFIG.pvpMinHp) || 1) + '，不会永久死亡）。'
      : '吴一把落败：生命已保护在最低 ' + Math.max(1, Number(CONFIG.pvpMinHp) || 1) + ' 点，不会永久死亡。';
  }
  p.result = {
    winnerId,
    tie,
    selfId,
    opponentId,
    selfTaps: p.selfTaps,
    otherTaps: p.otherTaps,
  };
  p.phase = 'result';
  p.resultTimer = Math.max(0.2, Number(CONFIG.pvpResultDuration) || 2.0);
  const opponent = network.remote.get(opponentId);
  if (tie) {
    if (opponent) spawnFightDust(opponent, 0.5);
  } else if (opponent) {
    if (winnerId === selfId) {
      spawnCatClawFx(game.player, opponent, { duration: 0.32 });
      applyHitFeedback(opponent, game.player, { knockback: 0.34, duration: 0.36 });
    } else {
      spawnCatClawFx(opponent, game.player, { duration: 0.36 });
      applyHitFeedback(game.player, opponent, { duration: 0.36 });
    }
    spawnFightDust(opponent, 0.5);
  }
  if (game.grapple && game.grapple.kind === 'pvp') game.grapple = null;
  pvpSetPairCooldown(opponentId, CONFIG.pvpResultCooldown);
  if (tie) pvpStepApart();
  refreshUI(true);
  syncUI(true);
  updatePvpUI(true);
  return true;
}

function pvpEndBattle() {
  if (game.mode !== 'pvp') return false;
  if (game.grapple && game.grapple.kind === 'pvp') game.grapple = null;
  const hadLevelUp = (game.pendingLevelUps || 0) > 0;
  pvpResetState();
  game.mode = 'playing';
  game.modeTime = 0;
  refreshUI(true);
  syncUI(true);
  if (hadLevelUp) maybeOpenLevelUp();
  return true;
}

function pvpCancelBattle(message) {
  const wasPvp = game.mode === 'pvp';
  if (game.grapple && game.grapple.kind === 'pvp') game.grapple = null;
  pvpResetState();
  if (wasPvp) {
    game.mode = 'playing';
    game.modeTime = 0;
  }
  refreshUI(true);
  syncUI(true);
  if (message) showToast(message, 1.8);
}

function pvpHandleOpponentLeft(id) {
  const p = game.pvp;
  if (!p || !id) return;
  if (p.phase === 'offer' && p.offerPeerId === id) {
    pvpResetState();
    refreshUI(true);
    return;
  }
  if (p.opponentId !== id) return;
  if (game.grapple && game.grapple.kind === 'pvp') game.grapple = null;
  const wasActive = game.mode === 'pvp' || p.phase === 'outgoing' || p.phase === 'incoming' || p.phase === 'accepted';
  pvpSetPairCooldown(id, CONFIG.pvpInviteCooldown);
  if (game.mode === 'pvp') {
    game.mode = 'playing';
    game.modeTime = 0;
  }
  pvpResetState();
  refreshUI(true);
  syncUI(true);
  if (wasActive) showToast('猫友已离开，吴一把取消', 1.8);
}

function pvpHandleNetworkLost() {
  const p = game.pvp;
  if (!p) return;
  const active = game.mode === 'pvp' || p.phase === 'offer' || p.phase === 'outgoing' ||
    p.phase === 'incoming' || p.phase === 'accepted';
  if (game.mode === 'pvp') {
    game.mode = 'playing';
    game.modeTime = 0;
  }
  pvpResetState();
  refreshUI(true);
  syncUI(true);
  if (active) showToast('联机断开，吴一把取消；继续单机游玩', 1.8);
}

function pvpExpireInvitation() {
  const p = game.pvp;
  if (!p.opponentId || !p.deadline) return;
  if (p.phase !== 'outgoing' && p.phase !== 'incoming' && p.phase !== 'accepted') return;
  if (game.clock < p.deadline) return;
  if (p.phase === 'incoming') {
    networkSendPvp('reject', { matchId: p.matchId, reason: 'timeout' }, p.opponentId);
  } else {
    networkSendPvp('cancel', { matchId: p.matchId, reason: 'timeout' }, p.opponentId);
  }
  pvpSetPairCooldown(p.opponentId, CONFIG.pvpInviteCooldown);
  pvpResetState();
  refreshUI(true);
  showToast('吴一把邀请超时', 1.8);
}

function pvpAbortForMode() {
  const p = game.pvp;
  if (p.phase === 'offer') {
    pvpResetState();
    refreshUI(true);
    return;
  }
  if (p.phase === 'outgoing' || p.phase === 'incoming' || p.phase === 'accepted') {
    if (p.opponentId) {
      networkSendPvp(p.phase === 'incoming' ? 'reject' : 'cancel',
        { matchId: p.matchId, reason: 'mode' }, p.opponentId);
    }
    pvpSetPairCooldown(p.opponentId, CONFIG.pvpInviteCooldown);
    pvpResetState();
    refreshUI(true);
  }
}

function networkHandlePvpMessage(message) {
  if (!message || message.t !== 'pvp') return false;
  const from = String(message.from || '');
  const to = String(message.to || '');
  if (!from || from === network.selfId) return false;
  if (to && to !== network.selfId) return false;
  const p = game.pvp;
  const action = String(message.action || '');
  const data = message.data && typeof message.data === 'object' ? message.data : {};
  const match = String(data.matchId || '');
  if (action === 'invite') return pvpReceiveInvite(from, data);
  if (action === 'decline') {
    if (p.offerPeerId === from || p.opponentId === from) {
      pvpSetPairCooldown(from, CONFIG.pvpInviteCooldown);
      pvpResetState();
      refreshUI(true);
    }
    return true;
  }
  if (action === 'accept') {
    if (p.phase === 'outgoing' && p.opponentId === from && p.matchId === match) {
      return pvpStartAuthority();
    }
    return false;
  }
  if (action === 'reject') {
    if ((p.phase === 'outgoing' || p.phase === 'accepted') && p.opponentId === from && p.matchId === match) {
      pvpSetPairCooldown(from, CONFIG.pvpInviteCooldown);
      pvpResetState();
      refreshUI(true);
      showToast('对方拒绝了吴一把', 1.6);
      return true;
    }
    return false;
  }
  if (action === 'start') {
    if (p.phase === 'accepted' && p.opponentId === from && p.matchId === match) {
      pvpBeginBattle(false, from, data.name || pvpNameFor(from), match);
      return true;
    }
    return false;
  }
  if (action === 'tap') {
    if (game.mode === 'pvp' && p.opponentId === from && p.matchId === match) {
      p.otherTaps = Math.max(p.otherTaps, Math.max(0, Number(data.taps) || 0));
      updatePvpUI(true);
      return true;
    }
    return false;
  }
  if (action === 'result') {
    if (game.mode === 'pvp' && p.opponentId === from && p.matchId === match) {
      return pvpApplyResult(data);
    }
    return false;
  }
  if (action === 'cancel') {
    const wasActive = game.mode === 'pvp' || p.phase === 'outgoing' || p.phase === 'incoming' || p.phase === 'accepted';
    if (p.opponentId === from) {
      pvpSetPairCooldown(from, CONFIG.pvpInviteCooldown);
      if (game.mode === 'pvp') {
        game.mode = 'playing';
        game.modeTime = 0;
      }
      pvpResetState();
      refreshUI(true);
      syncUI(true);
      if (wasActive) showToast('吴一把已取消', 1.6);
    }
    return true;
  }
  return false;
}

function pvpUpdate(dt) {
  if (!CONFIG.pvpEnabled) return;
  if (game.mode === 'pvp') {
    pvpUpdateBattle(dt);
    return;
  }
  if (game.mode === 'playing') {
    pvpUpdateOffer();
    pvpExpireInvitation();
    return;
  }
  pvpAbortForMode();
}

