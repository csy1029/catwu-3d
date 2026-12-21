const {
  MAX_PLAYERS,
  MAX_ROOMS,
  STATE_RATE_LIMIT,
  PVP_RATE_LIMIT,
  WORLD_RATE_LIMIT,
  CONTROL_RATE_LIMIT,
  PVP_ACTIONS,
  HOST_WORLD_ACTIONS,
  CLIENT_WORLD_ACTIONS,
} = require('./config');
const {
  rooms,
  safeSend,
  normalizeRoom,
  normalizeName,
  broadcast,
  roomTouch,
  makeResumeToken,
  collectPeers,
  leaveRoom,
  allowRate,
  sanitizeState,
} = require('./rooms');

function sendWelcome(ws, room, peers) {
  safeSend(ws, {
    t: 'welcome',
    room: room.code,
    selfId: ws.meta.id,
    hostId: room.hostId,
    peers,
    maxPlayers: MAX_PLAYERS,
    resumeToken: ws.meta.resumeToken,
  });
}

function handleResume(ws, message) {
  if (!allowRate(ws, 'control', CONTROL_RATE_LIMIT)) {
    safeSend(ws, { t: 'error', code: 'rate-limited', message: '请求过于频繁，请稍后再试' });
    return;
  }
  if (ws.meta.room) return;
  const roomCode = normalizeRoom(message.room);
  const id = String(message.id || '').slice(0, 32);
  const token = String(message.token || '').slice(0, 128);
  const name = normalizeName(message.name);
  const room = rooms.get(roomCode);
  if (!room) {
    safeSend(ws, { t: 'error', code: 'room-not-found', message: '房间不存在' });
    return;
  }
  const saved = room.resumeTokens.get(id);
  if (!saved || saved.token !== token || saved.expiresAt < Date.now()) {
    room.resumeTokens.delete(id);
    safeSend(ws, { t: 'error', code: 'resume-failed', message: '重连凭证已失效，请重新加入房间' });
    return;
  }
  const oldWs = room.clients.get(id);
  if (!oldWs && room.clients.size >= MAX_PLAYERS) {
    safeSend(ws, { t: 'error', code: 'room-full', message: '房间已满（最多 ' + MAX_PLAYERS + ' 人）' });
    return;
  }
  if (oldWs && oldWs !== ws) {
    oldWs.meta.room = null;
    try { oldWs.close(4000, 'resumed'); } catch (error) { /* ignore */ }
  }
  const peers = collectPeers(room, oldWs);
  room.clients.set(id, ws);
  room.resumeTokens.delete(id);
  roomTouch(room);
  ws.meta.room = roomCode;
  ws.meta.id = id;
  ws.meta.name = name;
  ws.meta.resumeToken = makeResumeToken();
  sendWelcome(ws, room, peers);
  broadcast(room, { t: 'peer-join', peer: { id, name } }, ws);
}

function handleCreateOrJoin(ws, message) {
  if (!allowRate(ws, 'control', CONTROL_RATE_LIMIT)) {
    safeSend(ws, { t: 'error', code: 'rate-limited', message: '请求过于频繁，请稍后再试' });
    return;
  }
  if (ws.meta.room) {
    safeSend(ws, { t: 'error', code: 'already-in-room', message: '已经在房间中' });
    return;
  }
  const roomCode = normalizeRoom(message.room);
  const id = String(message.id || '').slice(0, 32);
  const name = normalizeName(message.name);
  if (roomCode.length < 4 || roomCode.length > 8 || !id) {
    safeSend(ws, { t: 'error', code: 'bad-room', message: '房间码或玩家 ID 无效' });
    return;
  }
  if (message.t === 'create') {
    if (rooms.size >= MAX_ROOMS) {
      safeSend(ws, { t: 'error', code: 'server-full', message: '服务器房间已满，请稍后再试' });
      console.warn('[laowu-network] rejected room create: server-full (' + rooms.size + '/' + MAX_ROOMS + ')');
      return;
    }
    if (rooms.has(roomCode)) {
      safeSend(ws, { t: 'error', code: 'room-exists', message: '房间码已存在' });
      return;
    }
    const room = {
      code: roomCode,
      hostId: id,
      clients: new Map([[id, ws]]),
      resumeTokens: new Map(),
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
    };
    rooms.set(roomCode, room);
    console.info('[laowu-network] room created: ' + roomCode + ' (total=' + rooms.size + ')');
    ws.meta.room = roomCode;
    ws.meta.id = id;
    ws.meta.name = name;
    ws.meta.resumeToken = makeResumeToken();
    sendWelcome(ws, room, []);
    return;
  }
  const room = rooms.get(roomCode);
  if (!room) {
    safeSend(ws, { t: 'error', code: 'room-not-found', message: '房间不存在' });
    return;
  }
  if (room.clients.size >= MAX_PLAYERS) {
    safeSend(ws, { t: 'error', code: 'room-full', message: '房间已满（最多 ' + MAX_PLAYERS + ' 人）' });
    return;
  }
  if (room.clients.has(id)) {
    safeSend(ws, { t: 'error', code: 'duplicate-id', message: '玩家 ID 重复' });
    return;
  }
  const peers = collectPeers(room, null);
  room.clients.set(id, ws);
  roomTouch(room);
  ws.meta.room = roomCode;
  ws.meta.id = id;
  ws.meta.name = name;
  ws.meta.resumeToken = makeResumeToken();
  room.resumeTokens.delete(id);
  sendWelcome(ws, room, peers);
  broadcast(room, { t: 'peer-join', peer: { id, name } }, ws);
}

function handleRoomMessage(ws, room, message) {
  if (message.t === 'state') {
    if (!allowRate(ws, 'state', STATE_RATE_LIMIT)) return;
    const state = sanitizeState(message.state);
    if (!state) return;
    broadcast(room, { t: 'state', from: ws.meta.id, state }, ws);
    return;
  }
  if (message.t === 'world') {
    if (!allowRate(ws, 'world', WORLD_RATE_LIMIT)) return;
    const action = String(message.action || '');
    if (ws.meta.id === room.hostId) {
      if (!HOST_WORLD_ACTIONS.has(action)) return;
      broadcast(room, Object.assign({}, message, { t: 'world', from: ws.meta.id }), ws);
    } else {
      if (!CLIENT_WORLD_ACTIONS.has(action)) return;
      const hostWs = room.clients.get(room.hostId);
      if (hostWs) safeSend(hostWs, Object.assign({}, message, { t: 'world', from: ws.meta.id }));
    }
    return;
  }
  if (message.t === 'pvp') {
    if (!allowRate(ws, 'pvp', PVP_RATE_LIMIT)) return;
    const action = String(message.action || '').slice(0, 32);
    if (!PVP_ACTIONS.has(action)) {
      safeSend(ws, { t: 'error', code: 'bad-pvp-action', message: '无效的吴一把消息' });
      return;
    }
    const to = String(message.to || '').slice(0, 32);
    if (!to) return;
    broadcast(room, {
      t: 'pvp',
      from: ws.meta.id,
      to,
      action,
      data: message.data && typeof message.data === 'object' ? message.data : {},
    }, ws);
    return;
  }
  if (message.t === 'leave') {
    leaveRoom(ws, { allowResume: false });
  }
}

function handleMessage(ws, raw) {
  ws.meta.lastSeen = Date.now();
  let message;
  try {
    message = JSON.parse(String(raw));
  } catch (error) {
    safeSend(ws, { t: 'error', code: 'bad-json', message: '消息格式错误' });
    return;
  }
  if (!message || typeof message !== 'object') return;
  if (message.t === 'hb') {
    safeSend(ws, { t: 'hb', ts: Date.now() });
    return;
  }
  if (message.t === 'resume') {
    handleResume(ws, message);
    return;
  }
  if (message.t === 'create' || message.t === 'join') {
    handleCreateOrJoin(ws, message);
    return;
  }
  if (!ws.meta.room) return;
  const room = rooms.get(ws.meta.room);
  if (!room) return;
  roomTouch(room);
  handleRoomMessage(ws, room, message);
}

module.exports = { handleMessage };
