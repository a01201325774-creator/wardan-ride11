import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCommissionConfig, calcCommission, calcNetProfit, getCommissionConfig }
  from '../js/finance.js';

test('العمولة: مقفولة افتراضياً', () => {
  loadCommissionConfig({});
  assert.equal(getCommissionConfig().enabled, false);
  assert.equal(calcCommission(100), 0);
});

test('العمولة: نسبة مئوية لما تتفعّل', () => {
  loadCommissionConfig({
    commission_enabled: 'true',
    commission_rate: '10',
    commission_min: '0',
    commission_max: '999'
  });
  assert.equal(calcCommission(100), 10);
  assert.equal(calcCommission(55), 5.5);
  assert.equal(calcNetProfit(100), 90);
});

test('العمولة: الحد الأدنى والأقصى', () => {
  loadCommissionConfig({
    commission_enabled: 'true',
    commission_rate: '10',
    commission_min: '3',
    commission_max: '20'
  });
  assert.equal(calcCommission(10), 3);    // 1 جنيه → أقل من الحد الأدنى
  assert.equal(calcCommission(500), 20);  // 50 جنيه → أعلى من الحد الأقصى
  assert.equal(calcCommission(100), 10);  // جوّه النطاق
});

test('العمولة: مش بتزيدش عن قيمة الرحلة', () => {
  loadCommissionConfig({
    commission_enabled: 'true',
    commission_rate: '100',
    commission_min: '0',
    commission_max: '999'
  });
  assert.equal(calcCommission(7), 7);
  assert.equal(calcNetProfit(7), 0);
});

test('العمولة: صفر للرحلات الصفرية', () => {
  loadCommissionConfig({ commission_enabled: 'true', commission_rate: '10' });
  assert.equal(calcCommission(0), 0);
  assert.equal(calcCommission(-5), 0);
});

test('العمولة: max أقل من min بيتصلح', () => {
  loadCommissionConfig({
    commission_enabled: 'true', commission_rate: '10',
    commission_min: '5', commission_max: '2'
  });
  // max (2) أقل من min (5) → بيتصلح لـ 5، فالرسوم بتتقصّ على 5
  assert.equal(calcCommission(100), 5);
});
