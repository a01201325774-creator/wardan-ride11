/* ══════════════════════════════════════════════
   finance.js — وردان رايد
   نموذج العمولة — مصدر واحد للحقيقة
   ══════════════════════════════════════════════
   ★ v30: نموذج واحد واضح = نسبة مئوية من قيمة الرحلة،
   بحد أدنى وحد أقصى بالجنيه. القيم كلها من Firebase
   Remote Config، وأسماء المفاتيح هي المرجع الوحيد:

     commission_enabled : "true" | "false"
     commission_rate    : نسبة مئوية من قيمة الرحلة (مثال "10")
     commission_min     : حد أدنى للرسوم بالجنيه
     commission_max     : حد أقصى للرسوم بالجنيه

   ملاحظة: المفتاح القديم commission_amount (مبلغ ثابت) اتشال،
   وكان هو سبب إن العمولة كانت بتتحسب صفر دايماً.
   ══════════════════════════════════════════════ */

import { num, money } from './utils.js';

export const COMMISSION_KEYS = {
  enabled: 'commission_enabled',
  rate:    'commission_rate',
  min:     'commission_min',
  max:     'commission_max'
};

// الافتراضي: الرسوم مقفولة لحد ما تتفعّل من الكونسول
let _cfg = {
  enabled: false,
  rate:    0,
  min:     0,
  max:     999
};

export function loadCommissionConfig(rcValues = {}) {
  const enabled = String(rcValues[COMMISSION_KEYS.enabled] ?? 'false').trim() === 'true';
  const rate    = Math.max(0, num(rcValues[COMMISSION_KEYS.rate], 0));
  const min     = Math.max(0, num(rcValues[COMMISSION_KEYS.min], 0));
  let   max     = Math.max(0, num(rcValues[COMMISSION_KEYS.max], 999));
  if (max > 0 && max < min) max = min;          // حد أقصى أقل من الأدنى = خطأ إعداد
  _cfg = { enabled, rate, min, max };
  return { ..._cfg };
}

export function getCommissionConfig() { return { ..._cfg }; }

// ══════════════════════════════════════════
// calcCommission — رسوم التطبيق على رحلة
// نسبة من قيمة الرحلة، مقصوصة بين min و max
// ══════════════════════════════════════════
export function calcCommission(fareAmount) {
  const fare = num(fareAmount);
  if (!_cfg.enabled || fare <= 0 || _cfg.rate <= 0) return 0;

  let fee = (fare * _cfg.rate) / 100;
  if (_cfg.min > 0 && fee < _cfg.min) fee = _cfg.min;
  if (_cfg.max > 0 && fee > _cfg.max) fee = _cfg.max;
  if (fee > fare) fee = fare;                    // ما تزيدش عن قيمة الرحلة نفسها
  return Math.round(fee * 100) / 100;
}

export function calcNetProfit(fareAmount) {
  const fare = num(fareAmount);
  return Math.round((fare - calcCommission(fare)) * 100) / 100;
}

// ══════════════════════════════════════════
// buildProfitBreakdown — بطاقة تفصيل الأرباح
// ══════════════════════════════════════════
export function buildProfitBreakdown(fareAmount) {
  const fare   = num(fareAmount);
  const fee    = calcCommission(fare);
  const net    = calcNetProfit(fare);
  const isZero = fee === 0;

  return `
  <div class="profit-breakdown">
    <div class="profit-row">
      <span class="profit-label"><i class="ti ti-coin"></i> سعر الرحلة</span>
      <span class="profit-val">${money(fare)} جنيه</span>
    </div>
    <div class="profit-row">
      <span class="profit-label"><i class="ti ti-percentage"></i> رسوم التطبيق</span>
      <span class="profit-val ${isZero ? 'profit-zero' : 'profit-fee'}">
        ${isZero ? '<span class="profit-free-badge">مجاناً الآن</span>' : `${money(fee)} جنيه`}
      </span>
    </div>
    <div class="profit-divider"></div>
    <div class="profit-row profit-net-row">
      <span class="profit-label"><i class="ti ti-wallet"></i> صافي ربحك</span>
      <span class="profit-net-val">${money(net)} جنيه</span>
    </div>
  </div>`;
}
