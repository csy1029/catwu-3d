#!/usr/bin/env node
'use strict';

/*
 * Smoke-test a deployed game service over HTTP + WSS.
 * Usage: node tools/verify-deploy.js https://laowu-3d.onrender.com
 */
const WebSocket = require('ws');

const input = process.argv[2];
if (!input) {
  console.error('Usage: node tools/verify-deploy.js https://<service>.onrender.com');
  process.exit(2);
}

let base;
try {
  base = new URL(input);
} catch (error) {
  console.error('Invalid URL: ' + input);
  process.exit(2);
}
if (base.protocol !== 'https:' && base.protocol !== 'http:') {
  console.error('URL must start with http:// or https://');
  process.exit(2);
}

const origin = base.origin;
const wsBase = new URL(base.toString());
wsBase.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
wsBase.pathname = '/ws';
wsBase.search = '';
wsBase.hash = '';

async function checkHttp() {
  const healthResponse = await fetch(new URL('/health', base), { redirect: 'follow' });
  if (!healthResponse.ok) throw new Error('/health HTTP ' + healthResponse.status);
  const health = await healthResponse.json();
  if (health.ok !== true || health.ws !== true) throw new Error('/health did not report ok=true and ws=true');
  console.log('health OK: ok=' + health.ok + ' ws=' + health.ws + ' port=' + health.port);

  const pageResponse = await fetch(new URL('/', base), { redirect: 'follow' });
  if (!pageResponse.ok) throw new Error('/ HTTP ' + pageResponse.status);
  const html = await pageResponse.text();
  if (!html.includes('橘猫老吴')) throw new Error('index page did not contain the game title');
  console.log('page OK: HTTP ' + pageResponse.status + ', ' + html.length + ' chars');

  const audioResponse = await fetch(new URL('/assets/laowu.mp3', base), { method: 'HEAD', redirect: 'follow' });
  if (!audioResponse.ok) throw new Error('/assets/laowu.mp3 HTTP ' + audioResponse.status);
  console.log('audio asset OK: HTTP ' + audioResponse.status);
}

function openSocket(role) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(wsBase.toString(), { headers: { Origin: origin } });
    const timer = setTimeout(() => {
      socket.terminate();
      reject(new Error(role + ' WebSocket timed out'));
    }, 15000);
    socket.once('open', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('error', (error) => {
      clearTimeout(timer);
      reject(new Error(role + ' WebSocket error: ' + error.message));
    });
  });
}

function waitForMessage(socket, predicate, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Timed out waiting for ' + label));
    }, 15000);
    const onMessage = (raw) => {
      let message;
      try {
        message = JSON.parse(raw.toString());
      } catch (error) {
        return;
      }
      if (predicate(message)) {
        cleanup();
        resolve(message);
      }
    };
    const onError = (error) => {
      cleanup();
      reject(new Error(label + ' error: ' + error.message));
    };
    const onClose = () => {
      cleanup();
      reject(new Error(label + ' closed before the expected message'));
    };
    function cleanup() {
      clearTimeout(timer);
      socket.off('message', onMessage);
      socket.off('error', onError);
      socket.off('close', onClose);
    }
    socket.on('message', onMessage);
    socket.once('error', onError);
    socket.once('close', onClose);
  });
}

async function checkWebSocket() {
  const room = 'V' + Math.random().toString(36).slice(2, 7).toUpperCase();
  const host = await openSocket('host');
  const guest = await openSocket('guest');
  try {
    const hostWelcome = waitForMessage(host, (m) => m.t === 'welcome', 'host welcome');
    host.send(JSON.stringify({ t: 'create', room, id: 'host-' + room, name: '老吴' }));
    await hostWelcome;

    const guestWelcome = waitForMessage(guest, (m) => m.t === 'welcome', 'guest welcome');
    const hostSawPeer = waitForMessage(host, (m) => m.t === 'peer-join', 'host peer-join');
    guest.send(JSON.stringify({ t: 'join', room, id: 'guest-' + room, name: '三花' }));
    const guestState = await guestWelcome;
    if (!Array.isArray(guestState.peers) || guestState.peers.length < 1) {
      throw new Error('guest welcome did not include the host peer');
    }
    await hostSawPeer;
    console.log('WSS room OK: create -> join -> peer-join (room ' + room + ')');

    host.send(JSON.stringify({ t: 'leave' }));
    guest.send(JSON.stringify({ t: 'leave' }));
  } finally {
    try { host.close(); } catch (error) { /* ignore */ }
    try { guest.close(); } catch (error) { /* ignore */ }
  }
}

(async () => {
  try {
    await checkHttp();
    await checkWebSocket();
    console.log('DEPLOY VERIFY PASSED');
  } catch (error) {
    console.error('DEPLOY VERIFY FAILED: ' + (error && error.message ? error.message : error));
    process.exit(1);
  }
})();
