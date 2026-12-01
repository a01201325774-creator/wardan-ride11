/* ══════════════════════════════════════════════
   wallet.js — وردان رايد
   محفظة السائق وتسوية العمولات
   ══════════════════════════════════════════════
   ★ v30: الرصيد بقى محسوب مش مكتوب.

   قبل: drivers/{uid}/owedBalance كان بيتكتب من المتصفح
   (قراءة ثم كتابة، مش transaction، وقابل للتلاعب).

   بعد: المديونية = رصيد افتتاحي (اختياري، يكتبه الأدمن)
        + مجموع عمولات الرحلات المنتهية بعد آخر تسوية معتمدة.

   يعني مفيش أي كتابة على رصيد من جهاز السائق، والتسوية
   بتسجّل "دفعت لحد اللحظة دي" وبس.
   ══════════════════════════════════════════════ */

import { db, ref, push, update, get, onValue, query, orderByChild, equalTo }
  from './firebase-config.js';
import { S, PATHS, showToast } from './state.js';
import { esc, escAttr, money, num, fmtDateTime, ST } from './utils.js';
import { computeOwed, lastApprovedUpTo, isDriverBlocked as _blocked } from './money.js';

let _maxDebtLimit = 50;   // جنيه — من Remote Config

export function setMaxDebtLimit(val) {
  const n = num(val, NaN);
  if (Number.isFinite(n) && n >= 0) _maxDebtLimit = n;
}
export function getMaxDebtLimit() { return _maxDebtLimit; }

// ══════════════════════════════════════════
// حساب المديونية — الدالة النقية في money.js
// ══════════════════════════════════════════
export { computeOwed, lastApprovedUpTo };

export function isDriverBlocked(owed) {
  return _blocked(owed, _maxDebtLimit);
}

// ══════════════════════════════════════════
// قراءة بيانات المحفظة للسائق
// ══════════════════════════════════════════
export async function loadDriverWallet(uid) {
  if (!uid) return { doneTrips: [], settlements: [], openingBalance: 0, owed: 0 };
  const [tripsSnap, setSnap, driverSnap] = await Promise.all([
    get(query(ref(db, PATHS.requests), orderByChild('driverUid'), equalTo(uid))),
    get(query(ref(db, PATHS.settlements), orderByChild('driverUid'), equalTo(uid))),
    get(ref(db, PATHS.drivers + '/' + uid))
  ]);

  const doneTrips = toArray(tripsSnap).filter(r => r.status === ST.DONE);
  const settlements = toArray(setSnap).sort((a, b) => num(b.createdAt) - num(a.createdAt));
  const driver = driverSnap.val() || {};
  const openingBalance = num(driver.openingBalance, 0);
  const owed = computeOwed({ doneTrips, settlements, openingBalance });

  S.myDoneTrips = doneTrips;
  S.driverSettlements = settlements;

  return { doneTrips, settlements, openingBalance, owed };
}

function toArray(snap) {
  if (!snap || !snap.exists()) return [];
  return Object.entries(snap.val()).map(([k, v]) => ({ ...v, _fbKey: k }));
}

// ══════════════════════════════════════════
// طلب تسوية من السائق
// ══════════════════════════════════════════
export async function submitSettlementRequest(owed) {
  if (!S.currentUser || !S.currentDriverData) {
    showToast('⚠️ يجب تسجيل الدخول أولاً');
    return false;
  }
  const amount = num(owed);
  if (amount <= 0) { showToast('✅ رصيدك صفر — لا توجد مديونية'); return false; }

  const pending = S.driverSettlements.find(s => s.status === 'pending');
  if (pending) { showToast('⏳ طلبك قيد المراجعة بالفعل'); return false; }

  const upTo = Date.now();
  await push(ref(db, PATHS.settlements), {
    driverUid:   S.currentUser.uid,
    driverName:  S.currentDriverData.name  || 'السائق',
    driverPhone: S.currentDriverData.phone || '',
    amount,
    upTo,
    status:      'pending',
    createdAt:   upTo,
    resolvedAt:  null
  });

  showToast('✅ تم إرسال طلب التسوية — في انتظار موافقة المشرف');
  return true;
}

// ══════════════════════════════════════════
// موافقة/رفض المشرف
// ══════════════════════════════════════════
export async function approveSettlement(settlementId) {
  if (!settlementId) return;
  await update(ref(db, PATHS.settlements + '/' + settlementId), {
    status: 'approved',
    resolvedAt: Date.now()
  });
  showToast('✅ تمت الموافقة على التسوية');
  if (typeof window.renderAdminSettlementsTab === 'function') window.renderAdminSettlementsTab();
  if (typeof window.renderWalletCard === 'function') window.renderWalletCard();
}

export async function rejectSettlement(settlementId) {
  if (!settlementId) return;
  await update(ref(db, PATHS.settlements + '/' + settlementId), {
    status: 'rejected',
    resolvedAt: Date.now()
  });
  showToast('🚫 تم رفض طلب التسوية');
  if (typeof window.renderAdminSettlementsTab === 'function') window.renderAdminSettlementsTab();
}

// ══════════════════════════════════════════
// كارت المحفظة في واجهة السائق
// ══════════════════════════════════════════
export async function renderWalletCard() {
  const card = document.getElementById('driverWalletCard');
  if (!card) return;
  if (!S.currentUser) { card.innerHTML = ''; return; }

  let owed = 0, hasPending = false;
  try {
    const w = await loadDriverWallet(S.currentUser.uid);
    owed = w.owed;
    hasPending = w.settlements.some(s => s.status === 'pending');
  } catch (e) {
    console.warn('wallet load failed', e);
    card.innerHTML = '<div class="wallet-card"><div class="wallet-header"><i class="ti ti-wallet"></i> <span class="wallet-title">محفظتي</span></div><div class="wallet-block-notice">⚠️ تعذر تحميل المحفظة</div></div>';
    return;
  }

  const blocked = isDriverBlocked(owed);
  const isZero  = owed <= 0;

  card.innerHTML = `
  <div class="wallet-card${blocked ? ' wallet-blocked' : ''}">
    <div class="wallet-header">
      <i class="ti ti-wallet" style="font-size:20px;color:var(--green)"></i>
      <span class="wallet-title">محفظتي</span>
      ${blocked ? `<span class="wallet-badge-blocked"><i class="ti ti-lock"></i> موقوف مؤقتاً</span>` : ''}
    </div>
    <div class="wallet-balance-row">
      <div class="wallet-balance-label">رسوم التطبيق المستحقة</div>
      <div class="wallet-balance-val ${isZero ? 'wallet-zero' : 'wallet-owed'}">
        ${isZero ? '✅ صفر جنيه' : `${money(owed)} جنيه`}
      </div>
    </div>
    ${blocked ? `
    <div class="wallet-block-notice">
      <i class="ti ti-alert-triangle"></i>
      تجاوزت الحد المسموح (${money(_maxDebtLimit)} جنيه) — لازم التسوية لاستئناف قبول الرحلات
    </div>` : ''}
    ${!isZero && hasPending ? `
    <div class="wallet-pending-notice">
      <i class="ti ti-clock"></i> طلب التسوية قيد المراجعة من الإدارة
    </div>` : ''}
    ${!isZero && !hasPending ? `
    <button class="btn btn-green wallet-settle-btn" data-action="submitSettlementRequest">
      <i class="ti ti-cash"></i> تسديد العمولة (كاش)
    </button>` : ''}
  </div>`;
}
window.renderWalletCard = renderWalletCard;
window.submitSettlementRequest = function () {
  // المبلغ بيتحسب لحظة الضغط من نفس البيانات المعروضة
  loadDriverWallet(S.currentUser && S.currentUser.uid)
    .then(w => submitSettlementRequest(w.owed))
    .catch(() => showToast('❌ تعذر إرسال الطلب — حاول تاني'));
};

// ══════════════════════════════════════════
// تاب التسويات في لوحة الأدمن
// ══════════════════════════════════════════
export async function renderAdminSettlementsTab() {
  const pane = document.getElementById('adminPane_settlements');
  if (!pane) return;
  pane.innerHTML = '<div class="empty"><i class="ti ti-loader"></i> جاري التحميل...</div>';

  let entries = [];
  try {
    const snap = await get(ref(db, PATHS.settlements));
    if (snap.exists()) {
      entries = Object.entries(snap.val()).map(([id, v]) => ({ id, ...v }));
    }
  } catch (e) {
    pane.innerHTML = '<div class="empty"><i class="ti ti-alert-triangle"></i> تعذر تحميل التسويات</div>';
    return;
  }

  entries.sort((a, b) => num(b.createdAt) - num(a.createdAt));
  if (!entries.length) {
    pane.innerHTML = '<div class="empty"><i class="ti ti-cash-off"></i> لا توجد طلبات تسوية حتى الآن</div>';
    return;
  }

  const pending  = entries.filter(e => e.status === 'pending');
  const resolved = entries.filter(e => e.status !== 'pending');

  // ★ v33: احسب المستحق الفعلي لكل طلب معلّق قبل الموافقة
  await Promise.all(pending.map(async e => {
    try {
      const w = await loadDriverWallet(e.driverUid);
      e.recomputedOwed = num(w.owed);
    } catch (_) { e.recomputedOwed = null; }
  }));

  let html = '';
  if (pending.length) {
    html += `<div class="admin-section-title" style="margin-bottom:10px">
      <i class="ti ti-clock" style="color:#f59e0b"></i> طلبات بانتظار الموافقة (${pending.length})</div>`;
    html += pending.map(e => _settlementCard(e, true)).join('');
  }
  if (resolved.length) {
    html += `<div class="admin-section-title" style="margin-top:16px;margin-bottom:10px">
      <i class="ti ti-history"></i> سجل التسويات السابقة (${resolved.length})</div>`;
    html += resolved.map(e => _settlementCard(e, false)).join('');
  }
  pane.innerHTML = html;
}
window.renderAdminSettlementsTab = renderAdminSettlementsTab;

function _settlementCard(e, showActions) {
  const statusInfo = {
    pending:  { label: 'قيد المراجعة', cls: 'settle-pending',  icon: 'ti-clock' },
    approved: { label: 'تمت الموافقة', cls: 'settle-approved', icon: 'ti-check' },
    rejected: { label: 'مرفوض',        cls: 'settle-rejected', icon: 'ti-x' }
  }[e.status] || { label: e.status, cls: '', icon: 'ti-help' };

  return `
  <div class="settle-card">
    <div class="settle-card-top">
      <div class="settle-driver-info">
        <div class="settle-driver-name"><i class="ti ti-user" style="font-size:13px"></i> ${esc(e.driverName || '—')}</div>
        ${e.driverPhone ? `<div class="settle-driver-phone"><i class="ti ti-phone" style="font-size:12px"></i> ${esc(e.driverPhone)}</div>` : ''}
        <div class="settle-date"><i class="ti ti-calendar" style="font-size:11px"></i> ${fmtDateTime(e.createdAt)}</div>
      </div>
      <div style="text-align:left;display:flex;flex-direction:column;align-items:flex-end;gap:4px">
        <div class="settle-amount">${money(e.amount)} جنيه</div>
        <span class="settle-badge ${statusInfo.cls}">
          <i class="ti ${statusInfo.icon}" style="font-size:11px"></i> ${statusInfo.label}
        </span>
        ${e.resolvedAt ? `<div style="font-size:11px;color:var(--muted)">${fmtDateTime(e.resolvedAt)}</div>` : ''}
      </div>
    </div>
    ${showActions && e.recomputedOwed !== null && e.recomputedOwed !== undefined ? `
    <div class="settle-recheck" style="font-size:12px;margin-top:6px;color:${e.recomputedOwed < num(e.amount) ? '#b91c1c' : '#047857'}">
      <i class="ti ti-calculator" style="font-size:12px"></i>
      المستحق الفعلي الآن: ${money(e.recomputedOwed)} جنيه
      ${e.recomputedOwed < num(e.amount) ? ' — المبلغ المطلوب أكبر من المستحق، راجع قبل الموافقة' : ''}
    </div>` : ''}
    ${showActions ? `
    <div class="settle-actions">
      <button class="dac-btn dac-approve" data-action="approveSettlement" data-args='${escAttr(JSON.stringify([e.id]))}'>
        <i class="ti ti-check"></i> تأكيد استلام الكاش ✅
      </button>
      <button class="dac-btn dac-suspend" data-action="rejectSettlement" data-args='${escAttr(JSON.stringify([e.id]))}'>
        <i class="ti ti-x"></i> رفض
      </button>
    </div>` : ''}
  </div>`;
}

window.approveSettlement = approveSettlement;
window.rejectSettlement = rejectSettlement;

// ══════════════════════════════════════════
// متابعة تغييرات محفظة السائق (بدون كتابة)
// ══════════════════════════════════════════
export function subscribeWallet(uid) {
  if (!uid) return null;
  return onValue(ref(db, PATHS.drivers + '/' + uid), () => {
    renderWalletCard();
  });
}
window.subscribeWallet = subscribeWallet;
