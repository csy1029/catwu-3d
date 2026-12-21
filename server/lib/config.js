const fs = require('fs');
const path = require('path');

function parsePort(value) {
  if (value === undefined || value === null || String(value).trim() === '') return 8787;
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : NaN;
}

function originFromUrl(value) {
  try {
    return new URL(String(value)).origin;
  } catch (error) {
    return '';
  }
}

function normalizeOrigin(value) {
  const raw = String(value || '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  if (raw === '*') return '*';
  return originFromUrl(raw) || raw;
}

const PORT = parsePort(process.env.PORT);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_PLAYERS = Math.max(1, Math.min(16, Math.floor(Number(process.env.MAX_PLAYERS) || 4)));
const MAX_ROOMS = Math.max(1, Math.min(1000, Math.floor(Number(process.env.MAX_ROOMS) || 100)));
const ROOM_TTL_MS = Math.max(60 * 1000, Number(process.env.ROOM_TTL_MS) || 2 * 60 * 60 * 1000);
const ROOM_SWEEP_MS = Math.max(1000, Number(process.env.ROOM_SWEEP_MS) || 30 * 1000);
const RECONNECT_GRACE_MS = Math.max(1000, Number(process.env.RECONNECT_GRACE_MS) || 60000);
const HEARTBEAT_INTERVAL_MS = Math.max(1000, Number(process.env.HEARTBEAT_INTERVAL_MS) || 15000);
const HEARTBEAT_TIMEOUT_MS = Math.max(HEARTBEAT_INTERVAL_MS * 2, Number(process.env.HEARTBEAT_TIMEOUT_MS) || 45000);
const MAX_MESSAGE_BYTES = Math.max(4096, Number(process.env.MAX_MESSAGE_BYTES) || 16384);
const STATE_RATE_LIMIT = Math.max(1, Number(process.env.STATE_RATE_LIMIT) || 25);
const PVP_RATE_LIMIT = Math.max(1, Number(process.env.PVP_RATE_LIMIT) || 40);
const WORLD_RATE_LIMIT = Math.max(1, Number(process.env.WORLD_RATE_LIMIT) || 120);
const CONTROL_RATE_LIMIT = Math.max(1, Number(process.env.CONTROL_RATE_LIMIT) || 12);
// Render provides RENDER_EXTERNAL_URL for each web service. If the deployer did
// not explicitly configure origins, only the service's own public origin is
// accepted; local development keeps the wildcard fallback.
const renderExternalUrl = String(process.env.RENDER_EXTERNAL_URL || '').trim();
const renderOrigin = renderExternalUrl ? originFromUrl(renderExternalUrl) : '';
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || renderOrigin || '*')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);
const STATIC_DIR = path.resolve(process.env.STATIC_DIR || path.join(__dirname, '..', '..'));
const SERVE_STATIC = process.env.SERVE_STATIC !== '0' && fs.existsSync(path.join(STATIC_DIR, 'index.html'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const PVP_ACTIONS = new Set(['invite', 'accept', 'decline', 'reject', 'start', 'tap', 'result', 'cancel']);
const HOST_WORLD_ACTIONS = new Set(['snapshot', 'spawn', 'delta', 'despawn', 'batch', 'env']);
const CLIENT_WORLD_ACTIONS = new Set(['hello', 'consume', 'spawn-food', 'spawn-chocolate']);

module.exports = {
  PORT,
  HOST,
  MAX_PLAYERS,
  MAX_ROOMS,
  ROOM_TTL_MS,
  ROOM_SWEEP_MS,
  RECONNECT_GRACE_MS,
  HEARTBEAT_INTERVAL_MS,
  HEARTBEAT_TIMEOUT_MS,
  MAX_MESSAGE_BYTES,
  STATE_RATE_LIMIT,
  PVP_RATE_LIMIT,
  WORLD_RATE_LIMIT,
  CONTROL_RATE_LIMIT,
  ALLOWED_ORIGINS,
  STATIC_DIR,
  SERVE_STATIC,
  MIME,
  PVP_ACTIONS,
  HOST_WORLD_ACTIONS,
  CLIENT_WORLD_ACTIONS,
};
