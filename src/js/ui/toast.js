// ============================================================
// UI 同步
// ============================================================
let mashPulseTimer = 0;

function hideToastNow() {
  if (els.toast) {
    els.toast.hidden = true;
    els.toast.textContent = '';
  }
  uiCache.toastUntil = 0;
  uiCache.toastText = '';
}

function showToast(text, seconds) {
  if (!els.toast) return;
  els.toast.textContent = text;
  els.toast.hidden = false;
  uiCache.toastText = text;
  uiCache.toastUntil = game.clock + (seconds == null ? 1.8 : seconds);
}

function updateToastVisibility() {
  if (els.toast && !els.toast.hidden && game.clock >= uiCache.toastUntil) {
    els.toast.hidden = true;
  }
}

function resetEncounterUI() {
  if (!els.encounterPanel) return;
  els.opponentName.textContent = '—';
  els.encounterSub.textContent = '选择你的行动';
  if (els.encounterTypeHint) {
    els.encounterTypeHint.hidden = true;
    els.encounterTypeHint.textContent = '';
  }
  els.btnAttack.disabled = false;
  els.btnBlock.disabled = false;
  els.btnEscape.disabled = false;
  els.btnAttack.classList.remove('selected');
  els.btnBlock.classList.remove('selected');
  els.btnEscape.classList.remove('selected');
  els.reveal.hidden = true;
  els.revealPlayer.textContent = '—';
  els.revealAiName.textContent = '—';
  els.revealAi.textContent = '—';
  els.outcomeText.hidden = true;
  els.outcomeText.textContent = '';
}

function resetDuelUI(catName) {
  if (!els.duelPanel) return;
  els.duelAiName.textContent = catName || '对手';
  if (els.duelTypeHint) {
    els.duelTypeHint.hidden = true;
    els.duelTypeHint.textContent = '';
  }
  els.duelPlayerValue.textContent = '0';
  els.duelAiValue.textContent = '0';
  els.duelTargets.forEach((el) => { el.textContent = String(CONFIG.duelTarget); });
  els.duelPlayerBar.style.width = '0%';
  els.duelAiBar.style.width = '0%';
  els.duelPlayerTrack.setAttribute('aria-valuenow', '0');
  els.duelAiTrack.setAttribute('aria-valuenow', '0');
  els.duelCountdown.textContent = CONFIG.duelDuration.toFixed(1) + ' 秒';
  els.btnMash.disabled = false;
  els.btnMash.classList.remove('pressed');
  els.duelResult.hidden = true;
  els.duelResult.textContent = '';
  uiCache.duelKey = '';
}

function pulseMashButton() {
  if (!els.btnMash) return;
  els.btnMash.classList.add('pressed');
  if (mashPulseTimer) window.clearTimeout(mashPulseTimer);
  mashPulseTimer = window.setTimeout(() => {
    els.btnMash.classList.remove('pressed');
  }, 70);
}

function compactDuelResultText(duel) {
  if (!duel || duel.phase !== 'result') return '';
  if (duel.result === 'win') return duel.isDog ? '反杀成功！' : '老吴赢了！';
  if (duel.result === 'lose') return duel.isDog ? '被大狗拽住了…' : '老吴输了…';
  if (duel.result === 'draw') return '平局，退开';
  return '结算中…';
}

function compactPvpResultText(p) {
  if (!p || p.phase !== 'result') return '';
  if (!p.result || p.result.tie) return '平局，退开';
  return p.result.winnerId === p.result.selfId ? '获胜！' : '落败…';
}

function updatePvpUI(force) {
  const p = game.pvp;
  if (!els.pvpPanel || !p) return;
  const target = Math.max(1, Number(CONFIG.pvpMashTarget) || 100);
  const remaining = p.phase === 'mashing'
    ? Math.max(0, (Number(CONFIG.pvpMashSeconds) || 5) - (p.elapsed || 0))
    : 0;
  const key = [
    p.phase, Math.round(remaining * 10), p.selfTaps || 0, p.otherTaps || 0,
    p.opponentName || '', p.resultText || '', target,
  ].join('|');
  if (!force && key === uiCache.pvpKey) return;
  uiCache.pvpKey = key;
  if (els.pvpSelfName) els.pvpSelfName.textContent = network.selfName || '老吴';
  if (els.pvpOpponentName) els.pvpOpponentName.textContent = p.opponentName || '猫友';
  if (els.pvpSelfValue) els.pvpSelfValue.textContent = String(p.selfTaps || 0);
  if (els.pvpOpponentValue) els.pvpOpponentValue.textContent = String(p.otherTaps || 0);
  if (els.pvpPanel) {
    els.pvpPanel.querySelectorAll('.pvp-target').forEach((el) => { el.textContent = String(target); });
  }
  if (els.pvpSelfBar) els.pvpSelfBar.style.width = Math.min(100, (p.selfTaps / target) * 100).toFixed(1) + '%';
  if (els.pvpOpponentBar) els.pvpOpponentBar.style.width = Math.min(100, (p.otherTaps / target) * 100).toFixed(1) + '%';
  if (els.pvpSelfTrack) els.pvpSelfTrack.setAttribute('aria-valuenow', String(Math.floor(p.selfTaps || 0)));
  if (els.pvpOpponentTrack) els.pvpOpponentTrack.setAttribute('aria-valuenow', String(Math.floor(p.otherTaps || 0)));
  if (els.pvpCountdown) {
    els.pvpCountdown.textContent = p.phase === 'mashing'
      ? remaining.toFixed(1) + ' 秒'
      : (p.phase === 'settling' ? '结算中' : (p.phase === 'result' ? '结果' : '0.0 秒'));
  }
  if (els.btnPvpMash) els.btnPvpMash.disabled = !(game.mode === 'pvp' && p.phase === 'mashing');
  if (els.pvpResult) {
    els.pvpResult.hidden = !p.resultText;
    els.pvpResult.textContent = compactPvpResultText(p);
  }
}

function updateDuelUI(force) {
  const duel = game.duel;
  if (!duel || !els.duelPanel) return;
  const target = duel.target || CONFIG.duelTarget;
  const p = clamp(duel.playerProgress, 0, target);
  const a = clamp(duel.aiProgress, 0, target);
  const remaining = duel.phase === 'active' ? Math.max(0, CONFIG.duelDuration - game.modeTime) : 0;
  const key = [
    Math.round(p * 10), Math.round(a * 10), remaining.toFixed(1),
    duel.phase, duel.result || '', duel.text || '', target,
  ].join('|');
  if (!force && key === uiCache.duelKey) return;
  uiCache.duelKey = key;
  els.duelAiName.textContent = duel.opponentLabel || catLabel(duel.cat);
  els.duelTargets.forEach((el) => { el.textContent = String(target); });
  els.duelPlayerValue.textContent = String(Math.floor(p));
  els.duelAiValue.textContent = String(Math.floor(a));
  els.duelPlayerBar.style.width = ((p / target) * 100).toFixed(1) + '%';
  els.duelAiBar.style.width = ((a / target) * 100).toFixed(1) + '%';
  els.duelPlayerTrack.setAttribute('aria-valuenow', String(Math.floor(p)));
  els.duelAiTrack.setAttribute('aria-valuenow', String(Math.floor(a)));
  if (duel.phase === 'active') {
    els.duelCountdown.textContent = remaining.toFixed(1) + ' 秒';
    els.btnMash.disabled = false;
    els.duelResult.hidden = true;
  } else {
    els.duelCountdown.textContent = '结算中';
    els.btnMash.disabled = true;
    els.duelResult.hidden = false;
    els.duelResult.textContent = compactDuelResultText(duel);
  }
}
