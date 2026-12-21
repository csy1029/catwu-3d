const crypto = require('crypto');
const { RECONNECT_GRACE_MS } = require('./config');

const rooms = new Map();

function safeSend(ws, message) {
  if (!ws || ws.readyState !== ws.OPEN) return false;
  try {
    ws.send(JSON.stringify(message));
    return true;
  } catch (error) {
    return false;
  }
}

function roomPlayerCount() {
  let count = 0;
  for (const room of rooms.values()) count += room.clients.size;
  return count;
}

function normalizeRoom(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function normalizeName(value) {
  return String(value || '猫友').trim().slice(0, 12) || '猫友';
}

function peerInfo(meta) {
  return { id: meta.id, name: meta.name };
}

function broadcast(room, message, exceptWs) {
  for (const ws of room.clients.values()) {
    if (ws === exceptWs) continue;
    safeSend(ws, message);
  }
}

function roomTouch(room) {
  room.lastActiveAt = Date.now();
}

function roomClose(room, message) {
  for (const clientWs of room.clients.values()) {
    safeSend(clientWs, { t: 'error', code: 'host-left', message: message || '房间已结束' });
    try { clientWs.close(4001, 'host-left'); } catch (error) { /* ignore */ }
  }
  rooms.delete(room.code);
}

function makeResumeToken() {
  return crypto.randomBytes(18).toString('hex');
}

function collectPeers(room, excludeWs) {
  const peers = [];
  for (const clientWs of room.clients.values()) {
    if (clientWs === excludeWs) continue;
    if (clientWs.meta && clientWs.meta.id) peers.push(peerInfo(clientWs.meta));
  }
  return peers;
}

function leaveRoom(ws, options) {
  const meta = ws.meta;
  if (!meta || !meta.room) return;
  const room = rooms.get(meta.room);
  meta.room = null;
  if (!room) return;
  const wasHost = room.hostId === meta.id;
  room.clients.delete(meta.id);
  const allowResume = !!(options && options.allowResume);
  if (allowResume && meta.resumeToken) {
    room.resumeTokens.set(meta.id, {
      token: meta.resumeToken,
      expiresAt: Date.now() + RECONNECT_GRACE_MS,
    });
  } else {
    room.resumeTokens.delete(meta.id);
  }
  roomTouch(room);
  if (room.clients.size === 0) {
    rooms.delete(room.code);
    return;
  }
  broadcast(room, { t: 'peer-leave', id: meta.id });
  if (wasHost) {
    const nextWs = room.clients.values().next().value;
    if (nextWs && nextWs.meta && nextWs.meta.id) {
      room.hostId = nextWs.meta.id;
      broadcast(room, { t: 'host', hostId: room.hostId });
    }
  }
}

function allowRate(ws, key, limit) {
  const now = Date.now();
  if (!ws.meta.rate || now - ws.meta.rate.windowStart >= 1000) {
    ws.meta.rate = { windowStart: now, buckets: {} };
  }
  const buckets = ws.meta.rate.buckets;
  buckets[key] = (buckets[key] || 0) + 1;
  return buckets[key] <= limit;
}

function sanitizeState(state) {
  if (!state || typeof state !== 'object') return null;
  const num = (value, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const text = (value, max) => String(value == null ? '' : value).slice(0, max);
  const x = num(state.x, NaN);
  const z = num(state.z, NaN);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return {
    x, z,
    yaw: num(state.yaw, 0),
    areaId: text(state.areaId, 24),
    location: text(state.location, 24),
    elevation: num(state.elevation, 0),
    roofId: state.roofId == null ? null : text(state.roofId, 40),
    mode: text(state.mode, 32),
    action: text(state.action, 24),
    moving: !!state.moving,
    moveAmount: num(state.moveAmount, 0),
    level: num(state.level, 1),
    combatType: text(state.combatType, 16),
    hp: num(state.hp, 1),
    stamina: num(state.stamina, 1),
    score: num(state.score, 0),
    name: text(state.name, 12),
  };
}

module.exports = {
  rooms,
  safeSend,
  roomPlayerCount,
  normalizeRoom,
  normalizeName,
  peerInfo,
  broadcast,
  roomTouch,
  roomClose,
  makeResumeToken,
  collectPeers,
  leaveRoom,
  allowRate,
  sanitizeState,
};
