#!/usr/bin/env node
/* بناء بسيط: نسخ الملفات لـ dist/ وختم رقم إصدار الـ cache
   في sw.js ببصمة محتوى، عشان أي تحديث يمسح الكاش القديم. */
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

const SITE = ['index.html', 'offline.html', 'manifest.json', 'sw.js', 'css', 'js', 'icon-96.png', 'icon-192.png', 'icon-512.png'];

function hashDir(path, hash) {
  for (const name of readdirSync(path).sort()) {
    const p = join(path, name);
    const st = statSync(p);
    if (st.isDirectory()) hashDir(p, hash);
    else if (/\.(js|css|html|json)$/.test(name)) hash.update(readFileSync(p));
  }
}

const hash = createHash('sha256');
for (const item of SITE) {
  if (item === 'sw.js') continue;
  const p = join(ROOT, item);
  try { statSync(p).isDirectory() ? hashDir(p, hash) : hash.update(readFileSync(p)); } catch (e) {}
}
const version = 'wr-' + hash.digest('hex').slice(0, 10);

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
for (const item of SITE) {
  const src = join(ROOT, item);
  try { cpSync(src, join(DIST, item), { recursive: true }); } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}

const swPath = join(DIST, 'sw.js');
const sw = readFileSync(swPath, 'utf8').replace(/const VERSION\s*=\s*'[^']*';/, `const VERSION = '${version}';`);
writeFileSync(swPath, sw);

console.log('✔ dist/ جاهز — إصدار الكاش:', version);
