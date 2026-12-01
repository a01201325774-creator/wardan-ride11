import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCommissionConfig } from '../js/finance.js';
import { computeOwed, lastApprovedUpTo, isDriverBlocked } from '../js/money.js';

loadCommissionConfig({ commission_enabled: 'true', commission_rate: '10', commission_min: '0', commission_max: '999' });

const trip = (id, price, doneAt) => ({ id, acceptedPrice: price, doneAt, status: 'done' });

test('المديونية: مجموع عمولات الرحلات', () => {
  const owed = computeOwed({
    doneTrips: [trip(1, 100, 1000), trip(2, 50, 2000)],
    settlements: []
  });
  assert.equal(owed, 15); // 10 + 5
});

test('المديونية: الرصيد الافتتاحي بيتحسب لو مفيش تسوية', () => {
  const owed = computeOwed({ doneTrips: [trip(1, 100, 1000)], settlements: [], openingBalance: 40 });
  assert.equal(owed, 50);
});

test('المديونية: التسوية المعتمدة بتسدد اللي قبلها بس', () => {
  const owed = computeOwed({
    doneTrips: [trip(1, 100, 1000), trip(2, 100, 3000)],
    settlements: [{ status: 'approved', upTo: 2000, amount: 10 }],
    openingBalance: 999
  });
  assert.equal(owed, 10); // رحلة رقم 2 بس + الرصيد القديم اتصفّر
});

test('المديونية: التسوية المرفوضة مش بتسدد', () => {
  const owed = computeOwed({
    doneTrips: [trip(1, 100, 1000)],
    settlements: [{ status: 'rejected', upTo: 5000, amount: 10 }]
  });
  assert.equal(owed, 10);
});

test('lastApprovedUpTo: بياخد أحدث تسوية معتمدة', () => {
  assert.equal(lastApprovedUpTo([
    { status: 'approved', upTo: 100 },
    { status: 'pending',  upTo: 900 },
    { status: 'approved', upTo: 500 }
  ]), 500);
});

test('منع القبول عند تجاوز الحد', () => {
  assert.equal(isDriverBlocked(60, 50), true);
  assert.equal(isDriverBlocked(50, 50), true);
  assert.equal(isDriverBlocked(49, 50), false);
  assert.equal(isDriverBlocked(999, 0), false); // الحد صفر = مفيش منع
});
