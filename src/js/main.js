function setStartReady(ready) {
  if (!els.btnStart) return;
  els.btnStart.disabled = !ready;
  els.btnStart.textContent = ready ? '开始游戏' : '加载中…';
  els.btnStart.setAttribute('aria-busy', ready ? 'false' : 'true');
  if (els.btnMultiplayer) {
    els.btnMultiplayer.disabled = !ready || !CONFIG.networkEnabled;
    els.btnMultiplayer.title = CONFIG.networkEnabled ? '' : '联机已关闭，当前只玩单机';
  }
}

function setBootProgress(percent, text) {
  const fill = document.getElementById('boot-loader-fill');
  const label = document.getElementById('boot-loader-text');
  if (fill) fill.style.width = Math.max(5, Math.min(100, Number(percent) || 0)) + '%';
  if (label && text) label.textContent = text;
}

function hideBootLoader() {
  const loader = document.getElementById('boot-loader');
  if (!loader) return;
  loader.classList.add('is-done');
  setTimeout(() => { loader.hidden = true; }, 320);
}

function init() {
  try {
    setBootProgress(15, '读取存档与交互事件…');
    records = loadRecords();
    bindEvents();
    setBootProgress(35, '准备音效系统…');
    initAudio();
    setBootProgress(58, '构建 3D 街区与模型…');
    initThree();
    setBootProgress(82, '适配画面与角色状态…');
    onResize();
    refreshRecordsUI();
    resetGameState('menu');
    lastTime = nowMs();
    setBootProgress(100, '准备就绪');
    setStartReady(true);
    hideBootLoader();
    requestAnimationFrame(frame);
  } catch (error) {
    hideBootLoader();
    showFatalError(error);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
