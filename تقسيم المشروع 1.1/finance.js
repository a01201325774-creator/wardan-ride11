/* ══════════════════════════════════════════════
   finance.js — وردان رايد
   نظام الماليات والعمولات
   ★ الرسوم = صفر الآن — الهيكل جاهز للتفعيل لاحقاً
   يُتحكم فيه بالكامل من Firebase Remote Config
   ══════════════════════════════════════════════ */

// ══════════════════════════════════════════
// COMMISSION CONFIG — يُقرأ من Remote Config
// القيم الافتراضية = صفر (لا رسوم حالياً)
// ══════════════════════════════════════════
let _commissionConfig = {
  enabled:  true,    // مفتاح تشغيل/إيقاف الرسوم كلياً
  amount:   0,       // مبلغ العمولة الثابت بالجنيه (0–999)
  minFee:   0,       // حد أدنى للرسوم بالجنيه
  maxFee:   999,     // حد أقصى للرسوم بالجنيه
};

// ══════════════════════════════════════════
// تحميل إعدادات العمولة من Remote Config
// يُستدعى من loadRemoteConfig في ui-handlers.js
// ══════════════════════════════════════════
export function loadCommissionConfig(rcValues = {}) {
  _commissionConfig = {
    enabled: (rcValues.commission_enabled ?? 'false') === 'true',
    amount:  parseFloat(rcValues.commission_amount ?? '0')  || 0,
    minFee:  parseFloat(rcValues.commission_min    ?? '0')  || 0,
    maxFee:  parseFloat(rcValues.commission_max    ?? '999')|| 999,
  };
}

// ══════════════════════════════════════════
// calcCommission — حساب رسوم التطبيق على رحلة
// ★ يرجع صفر دائماً لو commission_enabled = false
// ★ عمولة ثابتة بالجنيه من Firebase Remote Config
// ══════════════════════════════════════════
export function calcCommission(fareAmount) {
  const fare = parseFloat(fareAmount) || 0;
  if (!_commissionConfig.enabled || fare <= 0) return 0;

  let fee = _commissionConfig.amount;
  
  // تطبيق الحد الأدنى والأقصى
  if (fee < _commissionConfig.minFee) {
    fee = _commissionConfig.minFee;
  }
  if (fee > _commissionConfig.maxFee) {
    fee = _commissionConfig.maxFee;
  }
  
  return Math.round(fee * 100) / 100; // تقريب لأقرب قرش
}

// ══════════════════════════════════════════
// calcNetProfit — صافي ربح السائق
// ══════════════════════════════════════════
export function calcNetProfit(fareAmount) {
  const fare = parseFloat(fareAmount) || 0;
  const fee  = calcCommission(fare);
  return Math.round((fare - fee) * 100) / 100;
}

// ══════════════════════════════════════════
// buildProfitBreakdown — HTML بطاقة الأرباح للسائق
// تظهر في كل كارت رحلة
// ══════════════════════════════════════════
export function buildProfitBreakdown(fareAmount) {
  const fare   = parseFloat(fareAmount) || 0;
  const fee    = calcCommission(fare);
  const net    = calcNetProfit(fare);
  const isZero = fee === 0;

  return `
  <div class="profit-breakdown">
    <div class="profit-row">
      <span class="profit-label"><i class="ti ti-coin"></i> سعر الرحلة</span>
      <span class="profit-val">${fare} جنيه</span>
    </div>
    <div class="profit-row">
      <span class="profit-label"><i class="ti ti-percentage"></i> رسوم التطبيق</span>
      <span class="profit-val ${isZero ? 'profit-zero' : 'profit-fee'}">
        ${isZero ? '<span class="profit-free-badge">مجاناً الآن</span>' : `${fee} جنيه`}
      </span>
    </div>
    <div class="profit-divider"></div>
    <div class="profit-row profit-net-row">
      <span class="profit-label"><i class="ti ti-wallet"></i> صافي ربحك</span>
      <span class="profit-net-val">${net} جنيه</span>
    </div>
  </div>`;
}

// ══════════════════════════════════════════
// getCommissionConfig — للقراءة الخارجية
// ══════════════════════════════════════════
export function getCommissionConfig() {
  return { ..._commissionConfig };
}
