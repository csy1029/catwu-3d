/*
 * Build the production front-end bundle (used by GitHub Pages and optional Node hosting).
 *
 * The source tree keeps its front-end modules as separate files for
 * development. This build inlines the app CSS and JS into one HTML document and
 * leaves three.js as a direct vendor script and copies PeerJS/MQTT.js/pako
 * for on-demand multiplayer loading. This keeps single-player first load small.
 *
 * PUBLIC_WS_URL (optional, build-time) is written into the page as
 * window.__LAOWU_WS_URL. When it is empty, the client derives
 * wss://<current host>/ws at runtime.
 *
 * Usage: npm run build
 * Output: dist/
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const indexPath = path.join(root, 'index.html');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function escapeScript(code) {
  return code.replace(/<\/script/gi, '<\\/script');
}

function escapeStyle(code) {
  return code.replace(/<\/style/gi, '<\\/style');
}

function readPublicWsUrl() {
  const raw = String(process.env.PUBLIC_WS_URL || '').trim();
  if (!raw) return '';
  let parsed;
  try {
    parsed = new URL(raw);
  } catch (error) {
    throw new Error('PUBLIC_WS_URL is not a valid URL: ' + raw);
  }
  if (parsed.protocol !== 'wss:' && parsed.protocol !== 'ws:') {
    throw new Error('PUBLIC_WS_URL must start with wss:// or ws://');
  }
  if (parsed.protocol === 'ws:') {
    console.warn('[build] WARN: PUBLIC_WS_URL uses ws://; HTTPS pages will reject it. Use wss:// in production.');
  }
  return raw;
}

let html = fs.readFileSync(indexPath, 'utf8');

const cssHrefs = Array.from(html.matchAll(/<link rel="stylesheet" href="([^"]+)">\r?\n?/g), (m) => m[1]);
if (cssHrefs.length === 0) throw new Error('No stylesheet links found in index.html');

const scriptSrcs = Array.from(html.matchAll(/<script src="([^"]+)"><\/script>\r?\n?/g), (m) => m[1]);
const localScripts = scriptSrcs.filter((src) => !src.startsWith('vendor/'));
const vendorScripts = scriptSrcs.filter((src) => src.startsWith('vendor/'));
if (localScripts.length === 0) throw new Error('No application scripts found in index.html');

const publicWsUrl = readPublicWsUrl();
const wsBootstrap = publicWsUrl
  ? 'window.__LAOWU_WS_URL = ' + JSON.stringify(publicWsUrl) + ';\n'
  : '';

const css = cssHrefs.map((href) => `/* ${href} */\n${read(href).trim()}\n`).join('\n');
html = html.replace(/<link rel="stylesheet" href="[^"]+">\r?\n?/g, '');
html = html.replace('</head>', () => `<style>\n${escapeStyle(css)}</style>\n</head>`);

const js = wsBootstrap + localScripts.map((src) => `/* ${src} */\n${read(src).trim()}\n;\n`).join('\n');
html = html.replace(/<script src="(?!vendor\/)[^"]+"><\/script>\r?\n?/g, '');
html = html.replace('</body>', () => `<script>\n${escapeScript(js)}</script>\n</body>`);

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(dist, 'index.html'), html, 'utf8');
for (const dir of ['vendor', 'assets']) {
  fs.cpSync(path.join(root, dir), path.join(dist, dir), { recursive: true });
}

const htmlKB = (Buffer.byteLength(html) / 1024).toFixed(1);
const cssKB = (Buffer.byteLength(css) / 1024).toFixed(1);
const jsKB = (Buffer.byteLength(js) / 1024).toFixed(1);
console.log(`dist/index.html: ${htmlKB} KB (inline CSS ${cssKB} KB, inline app JS ${jsKB} KB)`);
console.log(`inline stylesheets: ${cssHrefs.length}, inline app scripts: ${localScripts.length}`);
console.log(`direct vendor scripts kept: ${vendorScripts.join(', ')}`);
console.log('lazy vendor files copied: vendor/peerjs.min.js, vendor/mqtt.min.js, vendor/pako.min.js');
console.log('WebSocket URL: ' + (publicWsUrl || 'same-origin (derived at runtime)'));
