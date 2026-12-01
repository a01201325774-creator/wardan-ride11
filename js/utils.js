/* ══════════════════════════════════════════════
   utils.js — وردان رايد
   دوال مساعدة نقية: تأمين النصوص، الوقت، الفلوس، الحالات
   لا تستورد من أي ملف في المشروع
   ══════════════════════════════════════════════ */

// ══════════════════════════════════════════
// ★ v30: ESCAPE — كل نص جاي من المستخدم لازم يعدي من هنا
// ══════════════════════════════════════════
export function esc(v) {
  if (v === null || v === undefined) return '';
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;');
}

// ★ للنصوص اللي بتتحط في سمة onclick أو data-attribute
export function escAttr(v) {
  return esc(v).replace(/\n/g, ' ');
}

// أرقام آمنة للعرض
export function num(v, fallback = 0) {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}

export function money(v) {
  const n = Math.round(num(v) * 100) / 100;
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

// ══════════════════════════════════════════
// الوقت
// ══════════════════════════════════════════
export function timeAgo(ts) {
  if (!ts) return '';
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return 'الآن';
  if (mins < 60) return `منذ ${mins} دقيقة`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `منذ ${hrs} ساعة`;
  return `منذ ${Math.floor(hrs / 24)} يوم`;
}

export function ageColor(ts) {
  if (!ts) return '#888';
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins >= 20) return '#c0392b';
  if (mins >= 10) return '#e67e22';
  return '#1D9E75';
}

export function fmtTime(ts) {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return '—'; }
}

export function fmtDateTime(ts) {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('ar-EG', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
    });
  } catch (e) { return '—'; }
}

// ══════════════════════════════════════════
// الحالات — مصدر واحد بدل نصوص مبعترة
// ══════════════════════════════════════════
export const ST = {
  PENDING:              'pending',
  BIDDING:              'bidding',
  ACCEPTED:             'accepted',
  INPROGRESS:           'inprogress',
  DONE:                 'done',
  REJECTED:             'rejected',
  CANCELLED_BY_DRIVER:  'cancelled_by_driver',
  CANCELLED_BY_RIDER:   'cancelled_by_rider',
  CANCELLED_BY_SYSTEM:  'cancelled_by_system'
};

export const OPEN_STATUSES = [ST.PENDING, ST.BIDDING, ST.ACCEPTED, ST.INPROGRESS];
export const CLOSED_STATUSES = [ST.DONE, ST.REJECTED, ST.CANCELLED_BY_DRIVER, ST.CANCELLED_BY_RIDER, ST.CANCELLED_BY_SYSTEM];
export const CLAIMABLE_STATUSES = [ST.PENDING, ST.BIDDING];

export function isOpen(status)   { return OPEN_STATUSES.includes(status); }
export function isClosed(status) { return CLOSED_STATUSES.includes(status); }

// ══════════════════════════════════════════
// Debounce
// ══════════════════════════════════════════
export function debounce(fn, ms) {
  let t = null;
  return function (...args) {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), ms);
  };
}
