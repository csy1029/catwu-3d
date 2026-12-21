#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const MAX_LINES_WARN = 450;

function rel(p) {
  return path.relative(ROOT, p).replace(/\\/g, '/');
}

function walkJs(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJs(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out.sort();
}

function stripQuery(u) {
  return String(u || '').split(/[?#]/)[0];
}

function main() {
  let errors = 0;
  const htmlPath = path.join(ROOT, 'index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');

  const hrefs = [...html.matchAll(/href="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((h) => !/^https?:\/\//i.test(h) && !h.startsWith('data:'))
    .map(stripQuery);

  const srcs = [...html.matchAll(/src="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((s) => !/^https?:\/\//i.test(s) && !s.startsWith('data:'))
    .map(stripQuery);

  // 1. Asset existence & duplicate check
  const seenSrc = new Set();
  for (const f of [...hrefs, ...srcs]) {
    const abs = path.join(ROOT, f);
    if (!fs.existsSync(abs)) {
      console.error(`[ERROR] Missing asset referenced in index.html: ${f}`);
      errors++;
    }
  }
  for (const s of srcs) {
    if (seenSrc.has(s)) {
      console.error(`[ERROR] Duplicate <script> tag in index.html: ${s}`);
      errors++;
    }
    seenSrc.add(s);
  }
  console.log(`Asset check: ${hrefs.length} CSS links, ${srcs.length} script tags, ${errors} errors`);

  // 1b. Lazy-loaded multiplayer vendor files (injected at runtime by transport.js)
  const lazyVendor = ['vendor/peerjs.min.js', 'vendor/mqtt.min.js', 'vendor/pako.min.js'];
  for (const f of lazyVendor) {
    if (!fs.existsSync(path.join(ROOT, f))) {
      console.error(`[ERROR] Missing lazy vendor asset: ${f}`);
      errors++;
    }
  }
  console.log(`Lazy vendor check: ${lazyVendor.length} files`);

  // 2. Orphan check in src/js/
  const gameScripts = srcs.filter((s) => s.startsWith('src/js/'));
  const gameSet = new Set(gameScripts);
  const diskScripts = walkJs(path.join(ROOT, 'src', 'js')).map(rel);
  const orphans = diskScripts.filter((f) => !gameSet.has(f));
  if (orphans.length) {
    console.warn(`[WARN] Unreferenced files in src/js/: ${orphans.join(', ')}`);
  }

  // 3. Individual + combined JS syntax check
  const parts = [];
  const lineCounts = [];
  for (const s of gameScripts) {
    const code = fs.readFileSync(path.join(ROOT, s), 'utf8');
    try {
      new vm.Script(code, { filename: s });
    } catch (err) {
      console.error(`[ERROR] Syntax error in ${s}: ${err.message}`);
      errors++;
    }
    const lines = code.split(/\r?\n/).length;
    lineCounts.push({ file: s, lines });
    parts.push(`/* === ${s} === */\n${code}`);
  }
  const combined = parts.join('\n');
  try {
    new vm.Script(combined, { filename: 'combined-game.js' });
  } catch (err) {
    console.error(`[ERROR] Combined JS syntax error: ${err.message}`);
    errors++;
  }
  console.log(`Combined JS check: ${gameScripts.length} modules, ${combined.split(/\r?\n/).length} lines`);

  // 4. Cross-file hoisting scan
  const fnFile = new Map();
  gameScripts.forEach((file, idx) => {
    const txt = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const m of txt.matchAll(/^function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/gm)) {
      fnFile.set(m[1], idx);
    }
  });
  let hoistIssues = 0;
  gameScripts.forEach((file, idx) => {
    const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split(/\r?\n/);
    lines.forEach((line, ln) => {
      if (/^(\s|\/\/|\/\*|\*|function\s)/.test(line)) return;
      for (const m of line.matchAll(/\b([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/g)) {
        const name = m[1];
        if (fnFile.has(name) && fnFile.get(name) > idx) {
          console.error(`[ERROR] Hoisting issue: ${file}:${ln + 1} calls ${name}() (defined later in ${gameScripts[fnFile.get(name)]})`);
          hoistIssues++;
          errors++;
        }
      }
    });
  });
  console.log(`Hoisting check: ${hoistIssues} issues`);

  // 5. Server syntax check
  const serverFiles = [
    path.join(ROOT, 'server', 'server.js'),
    ...walkJs(path.join(ROOT, 'server', 'lib')),
  ].filter((f) => fs.existsSync(f));
  for (const f of serverFiles) {
    const code = fs.readFileSync(f, 'utf8');
    try {
      new vm.Script(code, { filename: rel(f) });
    } catch (err) {
      console.error(`[ERROR] Server syntax error in ${rel(f)}: ${err.message}`);
      errors++;
    }
  }
  console.log(`Server syntax check: ${serverFiles.length} files OK`);

  // 6. Config & file size warnings
  const netCfg = path.join(ROOT, 'config', 'network-config.js');
  if (fs.existsSync(netCfg)) {
    const code = fs.readFileSync(netCfg, 'utf8');
    try {
      new vm.Script(code, { filename: 'config/network-config.js' });
    } catch (err) {
      console.error(`[ERROR] Syntax error in config/network-config.js: ${err.message}`);
      errors++;
    }
  }

  const large = lineCounts.filter((x) => x.lines > MAX_LINES_WARN).sort((a, b) => b.lines - a.lines);
  if (large.length) {
    console.warn(`[WARN] Files over ${MAX_LINES_WARN} lines (${large.length}):`);
    for (const item of large) console.warn(`  - ${item.file}: ${item.lines} lines`);
  } else {
    console.log(`File size check: all src/js modules <= ${MAX_LINES_WARN} lines`);
  }

  if (errors > 0) {
    console.error(`Verify FAILED with ${errors} error(s).`);
    process.exit(1);
  }
  console.log('Verify PASSED.');
}

main();
