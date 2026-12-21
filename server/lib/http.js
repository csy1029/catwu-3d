const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { ALLOWED_ORIGINS, MIME, MAX_PLAYERS, MAX_ROOMS, PORT, SERVE_STATIC, STATIC_DIR } = require('./config');

const COMPRESSIBLE_TYPES = new Set([
  'text/html',
  'text/css',
  'text/plain',
  'text/javascript',
  'application/javascript',
  'application/json',
  'application/manifest+json',
  'image/svg+xml',
]);
const gzipCache = new Map();

function acceptsGzip(req) {
  const header = String((req && req.headers && req.headers['accept-encoding']) || '');
  return header.split(',').some((part) => {
    const pieces = part.trim().toLowerCase().split(';');
    if (pieces[0].trim() !== 'gzip') return false;
    const q = pieces.slice(1).map((v) => v.trim()).find((v) => v.startsWith('q='));
    return !q || Number(q.slice(2)) > 0;
  });
}

function isCompressibleType(contentType) {
  return COMPRESSIBLE_TYPES.has(String(contentType).split(';')[0].trim().toLowerCase());
}

function isOriginAllowed(origin) {
  if (ALLOWED_ORIGINS.includes('*')) return true;
  if (!origin) return true;
  return ALLOWED_ORIGINS.includes(origin);
}

function corsOrigin(req) {
  const origin = req && req.headers ? req.headers.origin : '';
  if (ALLOWED_ORIGINS.includes('*')) return '*';
  return origin && ALLOWED_ORIGINS.includes(origin) ? origin : '';
}

function sendJson(req, res, status, value) {
  const body = JSON.stringify(value);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': corsOrigin(req) || 'null',
    'X-Laowu-WS': '1',
  };
  res.writeHead(status, headers);
  res.end(body);
}

function createHttpHandler(getStats) {
  return (req, res) => {
    const requestUrl = new URL(req.url || '/', 'http://localhost');
    if (requestUrl.pathname === '/health') {
      const stats = getStats();
      const mem = process.memoryUsage();
      sendJson(req, res, 200, {
        ok: true,
        status: 'ok',
        ws: true,
        rooms: stats.rooms,
        maxRooms: MAX_ROOMS,
        players: stats.players,
        maxPlayers: MAX_PLAYERS,
        wsClients: stats.wsClients || 0,
        uptimeSec: Math.round(process.uptime()),
        memoryMb: Math.round(mem.rss / 1048576),
        port: PORT,
        serverTime: Date.now(),
      });
      return;
    }
    if (requestUrl.pathname === '/ws') {
      sendJson(req, res, 426, { ok: false, error: 'WebSocket endpoint' });
      return;
    }
    if (!SERVE_STATIC) {
      sendJson(req, res, 404, { ok: false, error: 'Not found (static hosting disabled)' });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(req, res, 405, { ok: false, error: 'Method not allowed' });
      return;
    }

    let relative;
    try {
      relative = decodeURIComponent(requestUrl.pathname).replace(/^\/+/, '');
    } catch (error) {
      sendJson(req, res, 400, { ok: false, error: 'Bad request path' });
      return;
    }
    if (!relative || relative === '.') relative = 'index.html';
    const fullPath = path.resolve(STATIC_DIR, relative);
    if (fullPath !== STATIC_DIR && !fullPath.startsWith(STATIC_DIR + path.sep)) {
      sendJson(req, res, 403, { ok: false, error: 'Forbidden' });
      return;
    }

    fs.stat(fullPath, (statError, stat) => {
      if (statError || !stat.isFile()) {
        sendJson(req, res, 404, { ok: false, error: 'Not found' });
        return;
      }
      const normRel = relative.replace(/\\/g, '/');
      const isImmutableAsset = normRel.startsWith('vendor/') || normRel.startsWith('assets/');
      const etag = 'W/"' + stat.size + '-' + Math.floor(stat.mtimeMs) + '"';
      const contentType = MIME[path.extname(fullPath).toLowerCase()] || 'application/octet-stream';
      const compressible = isCompressibleType(contentType);
      const cacheControl = isImmutableAsset ? 'public, max-age=86400' : 'no-cache';
      const useGzip = compressible && stat.size >= 1024 && acceptsGzip(req);
      const commonHeaders = {
        'Content-Type': contentType,
        'Cache-Control': cacheControl,
        ETag: etag,
        'Access-Control-Allow-Origin': corsOrigin(req) || 'null',
        'X-Laowu-WS': '1',
      };
      if (compressible) commonHeaders.Vary = 'Accept-Encoding';
      if (req.headers['if-none-match'] === etag) {
        const notModifiedHeaders = { ETag: etag, 'Cache-Control': cacheControl };
        if (compressible) notModifiedHeaders.Vary = 'Accept-Encoding';
        res.writeHead(304, notModifiedHeaders);
        res.end();
        return;
      }
      if (!useGzip) {
        const headers = { ...commonHeaders, 'Content-Length': stat.size };
        res.writeHead(200, headers);
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        fs.createReadStream(fullPath).pipe(res);
        return;
      }
      const cacheKey = fullPath + '|' + stat.size + '|' + Math.floor(stat.mtimeMs);
      const finish = (body) => {
        const headers = { ...commonHeaders, 'Content-Encoding': 'gzip', 'Content-Length': body.length };
        res.writeHead(200, headers);
        res.end(req.method === 'HEAD' ? undefined : body);
      };
      const cached = gzipCache.get(cacheKey);
      if (cached) {
        finish(cached);
        return;
      }
      fs.readFile(fullPath, (readError, buffer) => {
        if (readError) {
          sendJson(req, res, 500, { ok: false, error: 'Read failed' });
          return;
        }
        zlib.gzip(buffer, { level: 6 }, (gzipError, compressed) => {
          if (gzipError) {
            sendJson(req, res, 500, { ok: false, error: 'Compression failed' });
            return;
          }
          if (gzipCache.size >= 100) gzipCache.clear();
          gzipCache.set(cacheKey, compressed);
          finish(compressed);
        });
      });
    });
  };
}

module.exports = {
  isOriginAllowed,
  corsOrigin,
  sendJson,
  createHttpHandler,
};
