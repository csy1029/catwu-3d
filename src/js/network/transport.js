// ============================================================
// 第四阶段：联机（WebSocket 优先 + PeerJS 回退）
// 同一应用层协议：create/join → welcome/peer-join/peer-leave → state
// ============================================================
const NETWORK_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const networkVendorLoads = {};

function networkLoadVendorScript(file) {
  const src = 'vendor/' + file;
  if (networkVendorLoads[src]) return networkVendorLoads[src];
  networkVendorLoads[src] = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      delete networkVendorLoads[src];
      reject(Object.assign(new Error('联机库加载失败：' + file), { code: 'vendor-load-failed' }));
    };
    document.head.appendChild(script);
  });
  return networkVendorLoads[src];
}

async function networkEnsurePeerJs() {
  if (typeof window.Peer === 'function') return true;
  await networkLoadVendorScript('peerjs.min.js');
  if (typeof window.Peer !== 'function') {
    throw Object.assign(new Error('PeerJS 未加载'), { code: 'peerjs-missing' });
  }
  return true;
}

async function networkEnsureMqtt() {
  const mqttLoad = networkMqttAvailable()
    ? Promise.resolve()
    : networkLoadVendorScript('mqtt.min.js');
  const pakoLoad = window.pako
    ? Promise.resolve()
    : networkLoadVendorScript('pako.min.js').catch(() => { /* pako 压缩可选 */ });
  await mqttLoad;
  if (!networkMqttAvailable()) {
    throw Object.assign(new Error('MQTT.js 未加载'), { code: 'mqtt-missing' });
  }
  await pakoLoad;
  return true;
}

function networkMakeId() {
  return 'p' + Math.random().toString(36).slice(2, 9);
}

function networkNormalizeRoom(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function networkGenerateRoom() {
  const len = Math.max(4, Math.floor(Number(CONFIG.networkRoomCodeLength) || 5));
  let code = '';
  for (let i = 0; i < len; i++) {
    code += NETWORK_CODE_CHARS[Math.floor(Math.random() * NETWORK_CODE_CHARS.length)];
  }
  return code;
}

function networkGetName() {
  const value = els.multiplayerName ? String(els.multiplayerName.value || '').trim().slice(0, 12) : '';
  return value || '猫友';
}

function networkSetStatus(text) {
  network.status = String(text || '');
  if (els.multiplayerStatus) els.multiplayerStatus.textContent = network.status;
}

function networkEndpointText() {
  if (!CONFIG.networkEnabled || CONFIG.networkMode === 'offline') return '联机已关闭，当前只使用单机模式。';
  const ws = networkWsUrl();
  if (CONFIG.networkMode === 'mqtt') {
    const opts = networkMqttOptions();
    return '传输：公共 MQTT over WSS 中继（' + opts.brokerUrl + '）；失败自动回退 PeerJS / 单机。';
  }
  if (CONFIG.networkMode === 'webrtc') return '传输：PeerJS / WebRTC（可配置公共信令与 STUN/TURN）。';
  return '传输：WebSocket / WSS；服务器：' + (ws || '未配置（将探测同源 /health，失败后回退 WebRTC）。');
}

function networkUpdateEndpointText() {
  if (els.multiplayerEndpoint) els.multiplayerEndpoint.textContent = networkEndpointText();
}

async function networkCopyText(value, label) {
  const text = String(value || '');
  if (!text) {
    networkSetStatus('没有可复制的' + label);
    return false;
  }
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      networkSetStatus('已复制' + label + '：' + text);
      showToast('已复制' + label, 1.4);
      return true;
    }
  } catch (error) { /* fall through to legacy copy */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (ok) {
      networkSetStatus('已复制' + label + '：' + text);
      showToast('已复制' + label, 1.4);
      return true;
    }
  } catch (error) { /* ignore */ }
  networkSetStatus('复制失败，请长按输入框手动复制' + label);
  return false;
}

function networkCopyRoomCode() {
  const typed = networkNormalizeRoom(els.multiplayerRoom ? els.multiplayerRoom.value : '');
  const room = typed || network.room;
  if (els.multiplayerRoom && room) els.multiplayerRoom.value = room;
  return networkCopyText(room, '房间码');
}

function networkCopyEndpoint() {
  let value = networkWsUrl() || '未配置';
  if (CONFIG.networkMode === 'mqtt') value = networkMqttOptions().brokerUrl;
  else if (CONFIG.networkMode === 'webrtc') value = 'PeerJS / WebRTC';
  return networkCopyText(value, '服务器地址');
}

function networkStartHeartbeat() {
  networkStopHeartbeat();
  if (!network.active || network.kind !== 'websocket') return;
  network.lastMessageAt = performance.now();
  const interval = Math.max(1000, Number(CONFIG.networkHeartbeatIntervalMs) || 5000);
  network.heartbeatTimer = window.setInterval(() => {
    if (!network.active || network.kind !== 'websocket') return;
    const timeout = Math.max(interval * 2, Number(CONFIG.networkHeartbeatTimeoutMs) || 20000);
    if (performance.now() - network.lastMessageAt > timeout) {
      networkHandleDisconnect('心跳超时');
      return;
    }
    networkSendRaw({ t: 'hb', ts: Date.now() });
  }, interval);
}

function networkStopReconnect() {
  if (network.reconnectTimer) {
    window.clearTimeout(network.reconnectTimer);
    network.reconnectTimer = null;
  }
}

function networkStopHeartbeat() {
  if (network.heartbeatTimer) {
    window.clearInterval(network.heartbeatTimer);
    network.heartbeatTimer = null;
  }
}

function networkSetBusy(busy) {
  const value = !!busy;
  if (els.btnCreateRoom) els.btnCreateRoom.disabled = value;
  if (els.btnJoinRoom) els.btnJoinRoom.disabled = value;
  if (els.btnCreateRoom) els.btnCreateRoom.textContent = value ? '连接中…' : '创建房间';
  if (els.btnJoinRoom) els.btnJoinRoom.textContent = value ? '连接中…' : '加入房间';
}

function networkWsUrl() {
  if (CONFIG.networkWsUrl) return CONFIG.networkWsUrl;
  if (window.__LAOWU_WS_URL) return window.__LAOWU_WS_URL;
  try {
    const query = new URLSearchParams(location.search).get('ws');
    if (query) return query;
  } catch (error) { /* ignore */ }
  if (location.protocol === 'file:') return '';
  const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return scheme + '//' + location.host + (CONFIG.networkWsPath || '/ws');
}

function networkHealthUrl() {
  const ws = networkWsUrl();
  if (!ws) return '';
  try {
    const parsed = new URL(ws);
    const httpScheme = parsed.protocol === 'wss:' ? 'https:' : 'http:';
    return httpScheme + '//' + parsed.host + '/health';
  } catch (error) {
    return '';
  }
}

function networkShouldTryWebSocket() {
  if (!CONFIG.networkEnabled) return false;
  if (CONFIG.networkMode !== 'wss') return false;
  let query = null;
  try { query = new URLSearchParams(location.search); } catch (error) { /* ignore */ }
  const forcePeer = query && (query.get('net') === 'peer' || query.get('peer') === '1');
  if (forcePeer) return false;
  if (query && query.get('net') === 'mqtt') return false;
  if (CONFIG.networkWsUrl || window.__LAOWU_WS_URL || (query && query.get('ws'))) return true;
  return location.protocol === 'http:' || location.protocol === 'https:';
}

function networkShouldTryMqtt() {
  if (!CONFIG.networkEnabled) return false;
  let query = null;
  try { query = new URLSearchParams(location.search); } catch (error) { /* ignore */ }
  if (query && (query.get('net') === 'peer' || query.get('peer') === '1')) return false;
  if (query && query.get('net') === 'mqtt') return true;
  return CONFIG.networkMode === 'mqtt';
}

async function networkHasWsServer() {
  if (!networkShouldTryWebSocket() || typeof fetch !== 'function') return false;
  let query = null;
  try { query = new URLSearchParams(location.search); } catch (error) { /* ignore */ }
  const explicit = !!(CONFIG.networkWsUrl || window.__LAOWU_WS_URL || (query && query.get('ws')));
  if (explicit) return true;
  const probeUrl = explicit
    ? networkHealthUrl()
    : ((location.protocol === 'http:' || location.protocol === 'https:') ? location.href : '');
  if (!probeUrl) return false;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => { if (controller) controller.abort(); }, 900);
  try {
    const response = await fetch(probeUrl, {
      method: explicit ? 'GET' : 'HEAD',
      cache: 'no-store',
      signal: controller ? controller.signal : undefined,
    });
    if (!response || !response.ok) return false;
    if (!explicit) return response.headers.get('X-Laowu-WS') === '1';
    const data = await response.json();
    return !!(data && data.ok && data.ws);
  } catch (error) {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function networkTransportLabel() {
  if (network.kind === 'websocket') return /^wss:/i.test(network.ws && network.ws.url ? network.ws.url : '') ? 'WSS' : 'WS';
  if (network.kind === 'peerjs') return network.role === 'host' ? 'PeerJS·主机' : 'PeerJS';
  if (network.kind === 'mqtt') return network.role === 'host' ? 'MQTT·房主' : 'MQTT';
  return '—';
}

function networkUpdateHud() {
  if (!els.networkHud) return;
  const show = (network.active || network.reconnecting) && game.mode !== 'menu' && game.mode !== 'gameover';
  els.networkHud.hidden = !show;
  if (!show) return;
  if (els.networkRoomLabel) els.networkRoomLabel.textContent = '房间 ' + (network.room || '—') + (network.reconnecting ? '（重连中）' : '');
  if (els.networkTransportLabel) els.networkTransportLabel.textContent = network.reconnecting ? '重连中' : networkTransportLabel();
  if (els.networkCountLabel) els.networkCountLabel.textContent = network.reconnecting ? '连接中…' : ((network.peers.size + 1) + ' 人');
}

function setNetworkAction(kind, seconds) {
  if (!kind) return;
  game.networkAction = {
    kind: String(kind),
    until: game.clock + Math.max(0.15, Number(seconds) || 0.8),
  };
}

function getNetworkActionState() {
  if (!game.player) return 'idle';
  const mode = game.mode;
  if (mode === 'encounter') {
    if (game.encounter && game.encounter.outcome === 'playDead') return 'playDead';
    if (game.networkAction && game.networkAction.kind === 'playDead' && game.clock < game.networkAction.until) return 'playDead';
    return 'encounter';
  }
  if (mode === 'duel') return 'duel';
  if (mode === 'pvp') return 'pvp';
  if (mode === 'dogEat') return 'dogEat';
  if (mode === 'levelup') return 'levelup';
  if (mode === 'gameover') return 'down';
  if (mode === 'trucked') return 'trucked';
  if (mode === 'counterTruck') return 'counterTruck';
  if (mode === 'menu') return 'menu';
  if (game.networkAction && game.clock < game.networkAction.until) return game.networkAction.kind;
  return game.player.moving ? 'walk' : 'idle';
}

function networkSelfState() {
  const player = game.player;
  if (!player) return null;
  return {
    x: player.x,
    z: player.z,
    yaw: player.yaw,
    areaId: game.areaId,
    location: game.location,
    elevation: Number(player.elevation) || 0,
    roofId: player.roofId || null,
    mode: game.mode,
    action: getNetworkActionState(),
    moving: !!player.moving,
    moveAmount: Number(player.moveAmount) || 0,
    level: game.level,
    combatType: normalizeCombatTypeValue(game.playerCombatType) || 'balanced',
    hp: game.hp,
    stamina: game.stamina,
    score: game.score,
    name: network.selfName,
  };
}
