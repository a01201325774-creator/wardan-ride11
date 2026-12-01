// اختبارات منطق الرحلات على مستوى الدوال النقية المساعدة
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ST, CLAIMABLE_STATUSES } from '../js/utils.js';

test('الحالات القابلة للقبول هي المفتوحة بس', () => {
  assert.deepEqual(CLAIMABLE_STATUSES, [ST.PENDING, ST.BIDDING]);
});

test('الحالة النهائية مش قابلة للقبول', () => {
  for (const s of [ST.ACCEPTED, ST.INPROGRESS, ST.DONE, ST.REJECTED,
                   ST.CANCELLED_BY_DRIVER, ST.CANCELLED_BY_RIDER, ST.CANCELLED_BY_SYSTEM]) {
    assert.ok(!CLAIMABLE_STATUSES.includes(s), s);
  }
});
