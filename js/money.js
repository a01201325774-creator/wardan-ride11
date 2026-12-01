/* ══════════════════════════════════════════════
   money.js — وردان رايد
   حساب المديونية كدالة نقية (بدون Firebase وبدون DOM)
   عشان تبقى قابلة للاختبار
   ══════════════════════════════════════════════ */

import { calcCommission } from './finance.js';
import { num } from './utils.js';

export function lastApprovedUpTo(settlements = []) {
  return settlements
    .filter(s => s && s.status === 'approved')
    .reduce((max, s) => Math.max(max, num(s.upTo, 0)), 0);
}

/**
 * المديونية = رصيد افتتاحي (لو مفيش تسوية معتمدة)
 *           + مجموع عمولات الرحلات المنتهية بعد آخر تسوية معتمدة
 */
export function computeOwed({ doneTrips = [], settlements = [], openingBalance = 0 } = {}) {
  const upTo = lastApprovedUpTo(settlements);
  const opening = upTo > 0 ? 0 : Math.max(0, num(openingBalance));

  const tripsOwed = doneTrips.reduce((sum, r) => {
    const when = num(r.doneAt, num(r.id, 0));
    if (upTo > 0 && when <= upTo) return sum;
    const fare = num(r.acceptedPrice, num(r.driverOffer, num(r.price, 0)));
    return sum + calcCommission(fare);
  }, 0);

  return Math.round((opening + tripsOwed) * 100) / 100;
}

export function isDriverBlocked(owed, limit) {
  const l = num(limit);
  return l > 0 && num(owed) >= l;
}
