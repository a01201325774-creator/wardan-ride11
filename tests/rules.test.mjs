// اختبارات قواعد Firebase — بتتأكد إن القواعد مطابقة للكود
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const rules = JSON.parse(readFileSync(join(ROOT, 'database.rules.json'), 'utf8')).rules;
const cfg = readFileSync(join(ROOT, 'js/firebase-config.js'), 'utf8');

test('القواعد ملف JSON صالح وفيه المسارات اللي الكود بيستخدمها', () => {
  for (const p of ['requests', 'drivers', 'settlements', 'archive']) {
    assert.ok(rules[p], 'مسارات ناقصة في القواعد: ' + p);
  }
});

test('مفيش قراءة أو كتابة مفتوحة للكل', () => {
  const text = JSON.stringify(rules);
  assert.equal(/":\s*true/.test(text), false, 'في قاعدة بتسمح للكل');
});

test('الجذر مقفول', () => {
  assert.equal(rules['.read'], false);
  assert.equal(rules['.write'], false);
});

test('إيميل المشرف في القواعد = الإيميل في الكود', () => {
  const m = cfg.match(/ADMIN_EMAIL\s*=\s*"([^"]+)"/);
  assert.ok(m, 'ADMIN_EMAIL مش موجود في firebase-config.js');
  assert.ok(JSON.stringify(rules).includes(m[1]),
    'إيميل المشرف في القواعد مش مطابق للكود: ' + m[1]);
});

test('الرصيد owedBalance مستحيل يتكتب من العميل', () => {
  assert.equal(rules.drivers.$uid.owedBalance['.write'], false);
  assert.equal(rules.drivers.$uid.owedBalance['.validate'], false);
});

test('الموافقة isApproved للمشرف بس', () => {
  const w = rules.drivers.$uid.isApproved['.write'];
  assert.ok(w.includes('a01201325774@gmail.com'));
  assert.ok(!w.includes('auth.uid'), 'السائق يقدر يوافق على نفسه');
});

test('الرحلات فيها فهارس للفلاتر المستخدمة', () => {
  assert.deepEqual(rules.requests['.indexOn'], ['status', 'riderUid', 'driverUid']);
  assert.deepEqual(rules.settlements['.indexOn'], ['driverUid', 'status']);
});

test('التسويات: السائق يشوف تسوياته بس', () => {
  const r = rules.settlements['.read'];
  assert.ok(r.includes('query.orderByChild'));
  assert.ok(r.includes('driverUid'));
});

test('مفيش مسار بيسمح بكتابة طلب مش بتاعك', () => {
  const w = rules.requests.$rid['.write'];
  assert.ok(w.includes("data.child('riderUid').val() === auth.uid"));
  assert.ok(w.includes("data.child('driverUid').val() === auth.uid"));
});

test('حالات الطلب محدودة بالقيم المعروفة', () => {
  const v = rules.requests.$rid.status['.validate'];
  for (const s of ['pending', 'bidding', 'accepted', 'inprogress', 'done',
                   'cancelled_by_driver', 'cancelled_by_rider', 'cancelled_by_system']) {
    assert.ok(v.includes(s), 'حالة ناقصة: ' + s);
  }
});
