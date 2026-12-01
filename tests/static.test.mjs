// اختبارات ثابتة: بتمنع الأنماط اللي كانت بتكسر التطبيق
// (هاندلرز inline، CSS من جوه JS، عناصر مفقودة)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const jsFiles = readdirSync(join(ROOT, 'js')).filter(f => f.endsWith('.js'));
const js = jsFiles.map(f => readFileSync(join(ROOT, 'js', f), 'utf8')).join('\n');

test('مفيش هاندلرز inline في HTML', () => {
  const bad = html.match(/\son(click|change|input|submit|load|error|keyup|keydown|blur|focus)\s*=/gi);
  assert.equal(bad, null, 'لقيت: ' + (bad || []).join(', '));
});

test('مفيش javascript: في href', () => {
  assert.equal(/href\s*=\s*["']javascript:/i.test(html), false);
});

test('مفيش onclick مبني بالسترنج في JS', () => {
  // النمط القديم: onclick="fn(' + JSON.stringify(x) + ')"
  const bad = js.match(/onclick\s*=\s*\\?["']/g);
  assert.equal(bad, null, 'عدد الحالات: ' + (bad ? bad.length : 0));
});

test('مفيش CSS محقون من JS', () => {
  assert.equal(/\.style\.cssText/.test(js), false, 'style.cssText');
  assert.equal(/createElement\(\s*['"]style['"]\s*\)/.test(js), false, 'createElement(style)');
  assert.equal(/insertRule/.test(js), false, 'insertRule');
});

// عناصر بتتخلق وقت التشغيل من JS (مش في HTML)
const DYNAMIC_IDS = new Set([
  'cancelAlertOverlay', 'notifGuideModal', 'notifGuideOk',
  'cancelAlertOk', 'adminEmailSearch', 'archiveBtn'
]);

test('كل getElementById موجود في index.html', () => {
  const ids = new Set(DYNAMIC_IDS);
  for (const m of html.matchAll(/\sid\s*=\s*["']([^"']+)["']/g)) ids.add(m[1]);
  // أي id بيتحط من JS كمان
  for (const m of js.matchAll(/\.id\s*=\s*['"]([^'"]+)['"]/g)) ids.add(m[1]);
  const missing = new Set();
  for (const m of js.matchAll(/getElementById\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    if (!ids.has(m[1])) missing.add(m[1]);
  }
  assert.deepEqual([...missing], [], 'عناصر ناقصة: ' + [...missing].join(', '));
});

test('مفيش قراءة لكل الرحلات المكتملة (done)', () => {
  assert.equal(/['"]done['"]\s*\)/.test(js), false);
  assert.equal(/orderByChild\(\s*['"]status['"]\s*\)[\s\S]{0,80}equalTo\(\s*['"]done['"]/.test(js),
    false, 'في listener بيقرأ كل الرحلات المكتملة');
});

test('الصور والأيقونات كلها موجودة', () => {
  for (const m of html.matchAll(/(?:src|href)\s*=\s*["']([^"'#:]+\.(?:css|js|png|svg|json|ico))["']/g)) {
    const p = m[1].replace(/^\.?\//, '');
    assert.doesNotThrow(() => readFileSync(join(ROOT, p)), 'ملف ناقص: ' + p);
  }
});
