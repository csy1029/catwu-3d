function pvpResetState() {
  if (game.grapple && game.grapple.kind === 'pvp') game.grapple = null;
  game.pvp = {
    phase: 'idle', offerPeerId: '', opponentId: '', opponentName: '', matchId: '',
    authority: false, deadline: 0, selfTaps: 0, otherTaps: 0, elapsed: 0,
    settleLeft: 0, resultWait: 0, resultTimer: 0, applied: false, result: null, resultText: '',
  };
}

function pvpNameFor(id) {
  const peer = network.peers.get(id);
  if (peer && peer.name) return peer.name;
  const remote = network.remote.get(id);
  if (remote && remote.name) return remote.name;
  return '猫友';
}

function pvpSetPairCooldown(peerId, seconds) {
  if (!peerId) return;
  const until = game.clock + Math.max(0, Number(seconds) || 0);
  game.pvpCooldowns[peerId] = Math.max(Number(game.pvpCooldowns[peerId] || 0), until);
}

function pvpMakeMatchId() {
  return String(network.selfId || 'cat').slice(0, 12) + '-' +
    Date.now().toString(36) + '-' +
    Math.floor(Math.random() * 1e6).toString(36);
}

function pvpFindNearbyPeer() {
  if (!CONFIG.pvpEnabled || !network.active || game.mode !== 'playing' ||
      game.location !== 'street' || isPlayerOnRoof()) return null;
  const range = Math.max(0.8, Number(CONFIG.pvpTriggerDistance) || 2.6);
  let best = null;
  for (const remote of network.remote.values()) {
    const state = remote.state;
    if (!state || state.mode !== 'playing') continue;
    if (state.location !== 'street' || (Number(state.elevation) || 0) > 0.5) continue;
    if (state.areaId !== game.areaId) continue;
    const d = dist2D(game.player.x, game.player.z, state.x, state.z);
    if (d <= range && (!best || d < best.distance)) {
      best = { id: remote.id, name: remote.name || pvpNameFor(remote.id), distance: d };
    }
  }
  return best;
}

function pvpUpdateOffer() {
  const p = game.pvp;
  if (!CONFIG.pvpEnabled || !network.active || game.mode !== 'playing' ||
      game.location !== 'street' || isPlayerOnRoof()) {
    if (p.phase === 'offer') {
      p.phase = 'idle';
      p.offerPeerId = '';
      refreshUI(true);
    }
    return;
  }
  const peer = pvpFindNearbyPeer();
  if (p.phase === 'offer') {
    if (!peer || peer.id !== p.offerPeerId) {
      p.phase = 'idle';
      p.offerPeerId = '';
      refreshUI(true);
    }
    return;
  }
  if (p.phase !== 'idle' || !peer) return;
  if (game.clock < Number(game.pvpCooldowns[peer.id] || 0)) return;
  p.phase = 'offer';
  p.offerPeerId = peer.id;
  p.opponentName = peer.name;
  refreshUI(true);
}

function pvpOfferYes() {
  const p = game.pvp;
  if (!network.active || p.phase !== 'offer' || !p.offerPeerId) return false;
  const opponentId = p.offerPeerId;
  const opponentName = pvpNameFor(opponentId);
  p.phase = 'outgoing';
  p.opponentId = opponentId;
  p.opponentName = opponentName;
  p.matchId = pvpMakeMatchId();
  p.authority = true;
  p.deadline = game.clock + Math.max(1, Number(CONFIG.pvpInviteTimeout) || 10);
  p.offerPeerId = '';
  networkSendPvp('invite', { matchId: p.matchId, name: network.selfName }, opponentId);
  refreshUI(true);
  showToast('已向 ' + opponentName + ' 发出吴一把邀请', 1.4);
  return true;
}

function pvpOfferNo() {
  const p = game.pvp;
  if (p.phase !== 'offer' || !p.offerPeerId) return false;
  const opponentId = p.offerPeerId;
  networkSendPvp('decline', { reason: 'offer-no' }, opponentId);
  pvpSetPairCooldown(opponentId, CONFIG.pvpInviteCooldown);
  pvpResetState();
  refreshUI(true);
  return true;
}

function pvpReceiveInvite(from, data) {
  if (!network.active || !from || from === network.selfId) return false;
  const p = game.pvp;
  if (game.mode !== 'playing') {
    networkSendPvp('reject', { matchId: data && data.matchId, reason: 'busy' }, from);
    return false;
  }
  if (p.phase === 'mashing' || p.phase === 'settling' || p.phase === 'result') return false;
  const matchId = String((data && data.matchId) || '').slice(0, 64);
  if (!matchId) return false;
  if (p.phase === 'outgoing' && p.opponentId === from) {
    if (network.selfId < from) return false;
  } else if (p.phase !== 'idle' && p.phase !== 'offer') {
    networkSendPvp('reject', { matchId, reason: 'busy' }, from);
    return false;
  }
  p.phase = 'incoming';
  p.offerPeerId = '';
  p.opponentId = from;
  p.opponentName = (data && data.name) || pvpNameFor(from);
  p.matchId = matchId;
  p.authority = false;
  p.deadline = game.clock + Math.max(1, Number(CONFIG.pvpInviteTimeout) || 10);
  refreshUI(true);
  return true;
}

function pvpAcceptInvite() {
  const p = game.pvp;
  if (!network.active || p.phase !== 'incoming') return false;
  p.phase = 'accepted';
  p.deadline = game.clock + Math.max(2, Number(CONFIG.pvpInviteTimeout) || 10);
  networkSendPvp('accept', { matchId: p.matchId, name: network.selfName }, p.opponentId);
  refreshUI(true);
  showToast('已应战，等待吴一把开始', 1.2);
  return true;
}

function pvpRejectInvite() {
  const p = game.pvp;
  if (p.phase !== 'incoming' || !p.opponentId) return false;
  networkSendPvp('reject', { matchId: p.matchId, reason: 'reject' }, p.opponentId);
  pvpSetPairCooldown(p.opponentId, CONFIG.pvpInviteCooldown);
  pvpResetState();
  refreshUI(true);
  return true;
}

function pvpCancelInvite() {
  const p = game.pvp;
  if ((p.phase !== 'outgoing' && p.phase !== 'accepted') || !p.opponentId) return false;
  networkSendPvp('cancel', { matchId: p.matchId, reason: 'cancel' }, p.opponentId);
  pvpSetPairCooldown(p.opponentId, CONFIG.pvpInviteCooldown);
  pvpResetState();
  refreshUI(true);
  return true;
}

function pvpStartAuthority() {
  const p = game.pvp;
  if (p.phase !== 'outgoing' || !p.opponentId || !p.matchId) return false;
  const opponentId = p.opponentId;
  const opponentName = p.opponentName;
  const matchId = p.matchId;
  pvpBeginBattle(true, opponentId, opponentName, matchId);
  networkSendPvp('start', { matchId, name: network.selfName }, opponentId);
  return true;
}

function pvpBeginBattle(authority, opponentId, opponentName, matchId) {
  const p = game.pvp;
  p.phase = 'mashing';
  p.authority = !!authority;
  p.opponentId = opponentId;
  p.opponentName = opponentName || pvpNameFor(opponentId);
  p.matchId = matchId;
  p.selfTaps = 0;
  p.otherTaps = 0;
  p.elapsed = 0;
  p.settleLeft = 0;
  p.resultWait = 0;
  p.resultTimer = 0;
  p.applied = false;
  p.result = null;
  p.resultText = '';
  p.offerPeerId = '';
  p.deadline = 0;
  clearInputState();
  game.mode = 'pvp';
  game.modeTime = 0;
  game.player.moving = false;
  game.player.moveAmount = 0;
  const opponent = network.remote.get(opponentId);
  if (opponent) {
    startPvpGrapple(opponent);
    spawnFightDust(opponent);
  }
  refreshUI(true);
  syncUI(true);
}

function pvpTap() {
  const p = game.pvp;
  if (game.mode !== 'pvp' || p.phase !== 'mashing') return false;
  p.selfTaps += 1;
  if (p.selfTaps % 3 === 0 && typeof playLaowu === 'function') playLaowu();
  networkSendPvp('tap', { matchId: p.matchId, taps: p.selfTaps }, p.opponentId);
  if (els.btnPvpMash) {
    els.btnPvpMash.classList.add('pressed');
    window.setTimeout(() => { if (els.btnPvpMash) els.btnPvpMash.classList.remove('pressed'); }, 70);
  }
  updatePvpUI(true);
  return true;
}

function pvpUpdateBattle(dt) {
  const p = game.pvp;
  if (!p || game.mode !== 'pvp') return;
  if (p.phase === 'mashing') {
    p.elapsed = Math.min(Number(CONFIG.pvpMashSeconds) || 5, p.elapsed + dt);
    if (p.elapsed >= (Number(CONFIG.pvpMashSeconds) || 5)) {
      p.phase = 'settling';
      p.settleLeft = Math.max(0.05, (Number(CONFIG.pvpSettleMs) || 350) / 1000);
      p.resultWait = Math.max(1, (Number(CONFIG.pvpResultWaitMs) || 3000) / 1000);
      networkSendPvp('tap', { matchId: p.matchId, taps: p.selfTaps }, p.opponentId);
    }
    updatePvpUI(false);
  } else if (p.phase === 'settling') {
    p.settleLeft -= dt;
    p.resultWait -= dt;
    if (p.authority) {
      if (p.settleLeft <= 0) pvpFinishAuthority();
    } else if (p.resultWait <= 0) {
      pvpCancelBattle('吴一把结算超时，已回到游戏');
    }
    updatePvpUI(false);
  } else if (p.phase === 'result') {
    p.resultTimer -= dt;
    if (p.resultTimer <= 0) pvpEndBattle();
    updatePvpUI(false);
  }
}

function pvpFinishAuthority() {
  const p = game.pvp;
  if (!p || p.phase !== 'settling' || !p.authority) return;
  const selfId = network.selfId;
  const winnerId = p.selfTaps > p.otherTaps
    ? selfId
    : (p.otherTaps > p.selfTaps ? p.opponentId : null);
  const data = {
    matchId: p.matchId,
    selfId,
    opponentId: p.opponentId,
    winnerId,
    taps: { [selfId]: p.selfTaps, [p.opponentId]: p.otherTaps },
  };
  networkSendPvp('result', data, p.opponentId);
  pvpApplyResult(data);
}

