const http = require('http');
const { WebSocketServer } = require('ws');
const {
  PORT,
  HOST,
  MAX_PLAYERS,
  MAX_ROOMS,
  ROOM_TTL_MS,
  ROOM_SWEEP_MS,
  HEARTBEAT_INTERVAL_MS,
  HEARTBEAT_TIMEOUT_MS,
  MAX_MESSAGE_BYTES,
  SERVE_STATIC,
  STATIC_DIR,
  ALLOWED_ORIGINS,
} = require('./lib/config');
const { isOriginAllowed, createHttpHandler } = require('./lib/http');
const { rooms, safeSend, roomPlayerCount, roomClose, leaveRoom } = require('./lib/rooms');
const { handleMessage } = require('./lib/ws-handlers');

const server = http.createServer(createHttpHandler(() => ({
  rooms: rooms.size,
  players: roomPlayerCount(),
  wsClients: wss.clients.size,
})));

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MESSAGE_BYTES });

wss.on('connection', (ws, req) => {
  ws.meta = {
    room: null,
    id: null,
    name: '猫友',
    isAlive: true,
    lastSeen: Date.now(),
    rate: null,
    resumeToken: '',
  };
  if (!isOriginAllowed(req && req.headers ? req.headers.origin : '')) {
    safeSend(ws, { t: 'error', code: 'origin-not-allowed', message: '当前页面来源不被联机服务器允许' });
    try { ws.close(1008, 'origin'); } catch (error) { /* ignore */ }
    return;
  }
  ws.on('pong', () => {
    ws.meta.isAlive = true;
    ws.meta.lastSeen = Date.now();
  });
  ws.on('message', (raw) => handleMessage(ws, raw));
  ws.on('close', () => leaveRoom(ws, { allowResume: true }));
  ws.on('error', (error) => {
    console.warn('[laowu-network] ws error (room=' + (ws.meta.room || '-') + ', id=' + (ws.meta.id || '-') + '):', error && error.message ? error.message : error);
  });
});

const heartbeatTimer = setInterval(() => {
  const now = Date.now();
  for (const ws of wss.clients) {
    if (!ws.meta) continue;
    if (now - ws.meta.lastSeen > HEARTBEAT_TIMEOUT_MS || !ws.meta.isAlive) {
      try { ws.terminate(); } catch (error) { /* ignore */ }
      continue;
    }
    ws.meta.isAlive = false;
    try { ws.ping(); } catch (error) { /* ignore */ }
  }
}, HEARTBEAT_INTERVAL_MS);

const roomSweepTimer = setInterval(() => {
  const now = Date.now();
  for (const room of Array.from(rooms.values())) {
    for (const [id, entry] of Array.from(room.resumeTokens.entries())) {
      if (!entry || entry.expiresAt < now) room.resumeTokens.delete(id);
    }
    if (now - room.lastActiveAt > ROOM_TTL_MS) {
      roomClose(room, '房间长时间无人活动，已结束');
    }
  }
}, ROOM_SWEEP_MS);

function shutdown() {
  clearInterval(heartbeatTimer);
  clearInterval(roomSweepTimer);
  for (const ws of wss.clients) {
    try { ws.close(1001, 'server-shutdown'); } catch (error) { /* ignore */ }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
process.on('uncaughtException', (error) => {
  console.error('[laowu-network] uncaughtException:', error && error.stack ? error.stack : error);
});
process.on('unhandledRejection', (reason) => {
  console.error('[laowu-network] unhandledRejection:', reason);
});

if (process.env.NODE_ENV === 'production' && !String(process.env.PORT || '').trim()) {
  console.error('[laowu-network] PORT environment variable is required when NODE_ENV=production');
  process.exit(1);
}
if (!Number.isInteger(PORT)) {
  console.error('[laowu-network] Invalid PORT environment variable: ' + process.env.PORT);
  process.exit(1);
}

server.listen(PORT, HOST, () => {
  console.log('[laowu-network] listening on http://' + HOST + ':' + PORT + '/');
  console.log('[laowu-network] WebSocket endpoint: /ws (wss required behind HTTPS reverse proxy)');
  console.log('[laowu-network] maxPlayers=' + MAX_PLAYERS + ' maxRooms=' + MAX_ROOMS + ' heartbeat=' + HEARTBEAT_INTERVAL_MS + 'ms/' + HEARTBEAT_TIMEOUT_MS + 'ms static=' + SERVE_STATIC);
  console.log('[laowu-network] staticDir=' + STATIC_DIR + ' publicOrigin=' + (ALLOWED_ORIGINS.includes('*') ? '*' : ALLOWED_ORIGINS.join(',')));
});
