// ============================================================
// 音频：只在遭遇其他猫时播放，缺失/失败只 console.warn
// ============================================================
const audio = {
  el: null,
  unlocked: false,
  loaded: false,
  failed: false,
  candidateIndex: -1,
  warnings: 0,
  warnedLoad: false,
  warnedPlay: false,
  primeAttempts: 0,
  encounterAttempts: 0,
  primeFailures: 0,
  playFailures: 0,
  primeToken: 0,
};

const hissAudio = {
  ctx: null,
  lastPlayedAt: -1,
};

function ensureAudioCtx() {
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!hissAudio.ctx) hissAudio.ctx = new AudioCtor();
    const ctx = hissAudio.ctx;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try { ctx.resume().catch(() => {}); } catch (error) {}
    }
    return ctx;
  } catch (error) {
    return null;
  }
}

function playToneSfx(startFreq, endFreq, duration, volume, type, cooldownSec) {
  try {
    const ctx = ensureAudioCtx();
    if (!ctx) return false;
    const now = ctx.currentTime;
    const key = type + ':' + startFreq + ':' + endFreq;
    if (!hissAudio.sfxTimes) hissAudio.sfxTimes = {};
    if (cooldownSec && now - (hissAudio.sfxTimes[key] || -10) < cooldownSec) return false;
    hissAudio.sfxTimes[key] = now;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.005, Math.min(0.18, volume || 0.06)), now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
    return true;
  } catch (error) {
    return false;
  }
}

function playInteractSfx() {
  return playToneSfx(420, 620, 0.11, 0.06, 'triangle', 0.2);
}

function playAlertSfx() {
  return playToneSfx(360, 560, 0.14, 0.055, 'square', 0.9);
}

function playScareSfx() {
  return playToneSfx(560, 240, 0.18, 0.05, 'sine', 0.7);
}

function playHissWebAudio() {
  try {
    const ctx = ensureAudioCtx();
    if (!ctx) return false;
    const now = ctx.currentTime;
    const duration = Math.max(0.08, Number(CONFIG.hissSoundDuration) || 0.26);
    const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      const falloff = Math.pow(1 - i / frames, 1.8);
      data[i] = (Math.random() * 2 - 1) * falloff;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, now);
    filter.Q.setValueAtTime(0.85, now);
    const gain = ctx.createGain();
    const volume = Math.max(0.01, Math.min(0.3, Number(CONFIG.hissSoundVolume) || 0.12));
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + duration);
    hissAudio.lastPlayedAt = now;
    return true;
  } catch (error) {
    return false;
  }
}

function playHissSpeechFallback() {
  try {
    if (typeof window.speechSynthesis === 'undefined' ||
        typeof window.SpeechSynthesisUtterance === 'undefined') return false;
    if (navigator.userActivation && navigator.userActivation.hasBeenActive === false) return false;
    if (window.speechSynthesis.speaking) return false;
    const utterance = new window.SpeechSynthesisUtterance('哈');
    utterance.lang = 'zh-CN';
    utterance.volume = 0.35;
    utterance.rate = 1.3;
    utterance.pitch = 1.05;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch (error) {
    return false;
  }
}

const sfxClips = {
  hiss: { el: null, failed: false, tried: false },
  eat: { el: null, failed: false, tried: false },
};

function playFixedSfxClip(slotKey, src, volume, fallbackFn) {
  const slot = sfxClips[slotKey];
  if (!slot || !src || slot.failed) return false;
  try {
    if (!slot.el) {
      slot.el = new Audio(src);
      slot.el.preload = 'none';
      slot.el.addEventListener('error', () => { slot.failed = true; });
    }
    slot.tried = true;
    slot.el.volume = Math.max(0.05, Math.min(1, volume == null ? 0.85 : volume));
    slot.el.currentTime = 0;
    const promise = slot.el.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => {
        slot.failed = true;
        if (typeof fallbackFn === 'function') fallbackFn();
      });
    }
    return true;
  } catch (error) {
    slot.failed = true;
    return false;
  }
}

function playChewWebAudio() {
  try {
    const ctx = ensureAudioCtx();
    if (!ctx) return false;
    const now = ctx.currentTime;
    const offsets = [0, 0.13, 0.27];
    for (const off of offsets) {
      const start = now + off;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220 + off * 180, start);
      osc.frequency.exponentialRampToValueAtTime(110, start + 0.08);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.1);
    }
    return true;
  } catch (error) {
    return false;
  }
}

function playEatSfx() {
  if (playFixedSfxClip('eat', CONFIG.eatAudioSrc, 0.9, playChewWebAudio)) return true;
  return playChewWebAudio();
}

function playHissHa() {
  const fallback = () => {
    if (!playHissWebAudio()) playHissSpeechFallback();
  };
  if (playFixedSfxClip('hiss', CONFIG.hissAudioSrc, 0.9, fallback)) return true;
  if (playHissWebAudio()) return true;
  return playHissSpeechFallback();
}

function warnAudio(message) {
  audio.warnings += 1;
  if (!audio.warnedLoad) {
    audio.warnedLoad = true;
    console.warn('[老吴音效] ' + message);
  }
}

function loadAudioCandidate(index) {
  const candidates = [CONFIG.audioSrc, CONFIG.audioFallbackSrc];
  if (!audio.el || index >= candidates.length) {
    audio.failed = true;
    warnAudio('laowu.mp3 缺失或无法加载，游戏继续运行。');
    return;
  }
  audio.candidateIndex = index;
  audio.loaded = false;
  audio.failed = false;
  try {
    audio.el.src = candidates[index];
    audio.el.load();
  } catch (error) {
    loadAudioCandidate(index + 1);
  }
}

function initAudio() {
  audio.el = els.audioEl;
  if (!audio.el) return;
  audio.el.preload = 'none';
  audio.el.addEventListener('loadeddata', () => { audio.loaded = true; });
  audio.el.addEventListener('canplaythrough', () => { audio.loaded = true; });
  audio.el.addEventListener('error', () => {
    const candidates = [CONFIG.audioSrc, CONFIG.audioFallbackSrc];
    if (audio.candidateIndex + 1 < candidates.length) {
      loadAudioCandidate(audio.candidateIndex + 1);
    } else {
      audio.failed = true;
      warnAudio('laowu.mp3 缺失或无法加载，游戏继续运行。');
    }
  });
}

function primeAudio() {
  audio.unlocked = true; // 只在玩家点击“开始游戏 / 重新开始”后设置为 true
  audio.primeAttempts += 1;
  if (!audio.el) return;
  if (audio.candidateIndex < 0) {
    audio.el.preload = 'auto';
    loadAudioCandidate(0);
  }
  const token = ++audio.primeToken;
  try {
    audio.el.muted = true;
    const promise = audio.el.play();
    const restore = () => {
      if (token !== audio.primeToken) return;
      try {
        audio.el.pause();
        audio.el.currentTime = 0;
      } catch (error) { /* 音频元素可能尚未就绪 */ }
      audio.el.muted = false;
    };
    if (promise && typeof promise.then === 'function') {
      promise.then(restore, () => {
        if (token !== audio.primeToken) return;
        audio.primeFailures += 1;
        audio.el.muted = false;
      });
    } else {
      restore();
    }
  } catch (error) {
    if (token === audio.primeToken) {
      audio.primeFailures += 1;
      audio.el.muted = false;
    }
  }
}

const MAX_LAOWU_VOICES = 8;

function playLaowu() {
  if (!audio.unlocked) return;
  audio.encounterAttempts += 1;
  audio.primeToken += 1; // 让尚未完成的“解锁静音播放”失效，避免误暂停遭遇音效
  if (!audio.el || audio.failed) return;
  if (!audio.activeVoices) audio.activeVoices = [];
  const onFail = () => {
    audio.playFailures += 1;
    if (!audio.warnedPlay) {
      audio.warnedPlay = true;
      audio.warnings += 1;
      console.warn('[老吴音效] laowu.mp3 播放失败，游戏继续运行。');
    }
  };
  try {
    const src = audio.el.currentSrc || audio.el.src || CONFIG.audioSrc;
    // 清理已结束的声道；同时叠加超过上限时只回收最早结束/最旧的一条
    while (audio.activeVoices.length >= MAX_LAOWU_VOICES) {
      const oldest = audio.activeVoices.shift();
      if (oldest) {
        try { oldest.pause(); } catch (error) {}
      }
    }
    const voice = new Audio(src);
    voice.muted = false;
    voice.volume = 1;
    const cleanup = () => {
      const idx = audio.activeVoices.indexOf(voice);
      if (idx >= 0) audio.activeVoices.splice(idx, 1);
    };
    voice.addEventListener('ended', cleanup, { once: true });
    voice.addEventListener('error', cleanup, { once: true });
    audio.activeVoices.push(voice);
    const promise = voice.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => {
        cleanup();
        onFail();
      });
    }
  } catch (error) {
    onFail();
  }
}
