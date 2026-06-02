/* ══════════════════════════════════════════════
   wallet.js — وردان رايد
   نظام محفظة السائق وتسوية العمولات
   ══════════════════════════════════════════════
   ★ الهيكل:
     drivers/{uid}/owedBalance      ← مديونية السائق التراكمية
     settlements/{settlementId}     ← سجل طلبات التسوية
       ├── driverUid
       ├── driverName
       ├── amount
       ├── status   (pending | approved | rejected)
       ├── createdAt
       └── resolvedAt
   ══════════════════════════════════════════════ */

import {
  db, ref, push, update, get, onValue
} from './firebase-config.js';

import { S } from './state.js';
import { showToast }         from './state.js';
import { calcCommission }    from './finance.js';

// ══════════════════════════════════════════
// CONFIG — يُحدَّث من Remote Config
// ══════════════════════════════════════════
let _maxDebtLimit = 50; // حد أقصى للمديونية قبل الإيقاف (جنيه)

export function setMaxDebtLimit(val) {
  const n = parseFloat(val);
  if (!isNaN(n) && n >= 0) _maxDebtLimit = n;
}
export function getMaxDebtLimit() { return _maxDebtLimit; }

// ══════════════════════════════════════════
// addOwedBalance — إضافة عمولة رحلة لمديونية السائق
// يُستدعى من doneReq في ui-handlers.js
// ══════════════════════════════════════════
export async function addOwedBalance(driverUid, fareAmount) {
  if (!driverUid) return;
  const commission = calcCommission(fareAmount);
  if (commission <= 0) return; // لا رسوم — لا تحديث

  const driverRef = ref(db, 'drivers/' + driverUid);
  const snap = await get(driverRef);
  if (!snap.exists()) return;
  const current = parseFloat(snap.val().owedBalance || 0);
  const updated = Math.round((current + commission) * 100) / 100;
  await update(driverRef, { owedBalance: updated });
}

// ══════════════════════════════════════════
// isDriverBlocked — هل السائق ممنوع من الرحلات؟
// يُستدعى قبل acceptReq
// ══════════════════════════════════════════
export function isDriverBlocked() {
  if (!S.currentDriverData) return false;
  const owed = parseFloat(S.currentDriverData.owedBalance || 0);
  return owed >= _maxDebtLimit && _maxDebtLimit > 0;
}

// ══════════════════════════════════════════
// submitSettlementRequest — طلب تسوية من السائق
// ══════════════════════════════════════════
export async function submitSettlementRequest() {
  if (!S.currentUser || !S.currentDriverData) {
    showToast('⚠️ يجب تسجيل الدخول أولاً');
    return;
  }
  const owed = parseFloat(S.currentDriverData.owedBalance || 0);
  if (owed <= 0) {
    showToast('✅ رصيدك صفر — لا توجد مديونية');
    return;
  }

  // تحقق من عدم وجود طلب pending مسبق
  const existing = await _getPendingSettlement(S.currentUser.uid);
  if (existing) {
    showToast('⏳ طلبك قيد المراجعة بالفعل');
    _renderWalletCard();
    return;
  }

  const settlementRef = ref(db, 'settlements');
  await push(settlementRef, {
    driverUid:   S.currentUser.uid,
    driverName:  S.currentDriverData.name  || 'السائق',
    driverPhone: S.currentDriverData.phone || '',
    amount:      owed,
    status:      'pending',
    createdAt:   Date.now(),
    resolvedAt:  null
  });

  showToast('✅ تم إرسال طلب التسوية — في انتظار موافقة المشرف');
  _renderWalletCard();
}
window.submitSettlementRequest = submitSettlementRequest;

// ══════════════════════════════════════════
// approveSettlement — موافقة المشرف على التسوية
// ══════════════════════════════════════════
export async function approveSettlement(settlementId, driverUid, amount) {
  if (!settlementId || !driverUid) return;

  // تحديث حالة التسوية
  await update(ref(db, 'settlements/' + settlementId), {
    status:     'approved',
    resolvedAt: Date.now()
  });

  // خصم المبلغ من owedBalance السائق
  const driverRef = ref(db, 'drivers/' + driverUid);
  const snap = await get(driverRef);
  if (snap.exists()) {
    const current = parseFloat(snap.val().owedBalance || 0);
    const updated = Math.max(0, Math.round((current - amount) * 100) / 100);
    await update(driverRef, { owedBalance: updated });

    // إرسال إشعار للسائق
    const fcmToken = snap.val().fcmToken;
    _notifyDriver(fcmToken, snap.val().name || 'السائق');
  }

  showToast('✅ تمت الموافقة على التسوية وتصفير الرصيد');
  _renderAdminSettlements();
}
window.approveSettlement = approveSettlement;

// ══════════════════════════════════════════
// rejectSettlement — رفض طلب التسوية
// ══════════════════════════════════════════
export async function rejectSettlement(settlementId) {
  if (!settlementId) return;
  await update(ref(db, 'settlements/' + settlementId), {
    status:     'rejected',
    resolvedAt: Date.now()
  });
  showToast('🚫 تم رفض طلب التسوية');
  _renderAdminSettlements();
}
window.rejectSettlement = rejectSettlement;

// ══════════════════════════════════════════
// _getPendingSettlement — البحث عن طلب pending للسائق
// ══════════════════════════════════════════
async function _getPendingSettlement(driverUid) {
  const snap = await get(ref(db, 'settlements'));
  if (!snap.exists()) return null;
  const all = snap.val();
  return Object.entries(all).find(([, v]) =>
    v.driverUid === driverUid && v.status === 'pending'
  ) || null;
}

// ══════════════════════════════════════════
// _notifyDriver — إشعار المتصفح للسائق
// يستخدم sendBrowserNotification الموجودة في النطاق العالمي
// ══════════════════════════════════════════
function _notifyDriver(fcmToken, driverName) {
  if (typeof window.sendBrowserNotification === 'function') {
    window.sendBrowserNotification(
      '💰 تمت تسوية حسابك',
      `${driverName}، تم قبول طلب التسوية وتصفير رصيدك بنجاح!`,
      'settlement-approved'
    );
  }
}

// ══════════════════════════════════════════
// subscribeWallet — الاستماع لتغييرات محفظة السائق
// يُستدعى من showDriverContent
// ══════════════════════════════════════════
export function subscribeWallet(uid) {
  if (!uid) return;
  onValue(ref(db, 'drivers/' + uid + '/owedBalance'), snap => {
    const val = snap.val();
    if (S.currentDriverData) {
      S.currentDriverData.owedBalance = parseFloat(val || 0);
    }
    _renderWalletCard();
  });
}
window.subscribeWallet = subscribeWallet;

// ══════════════════════════════════════════
// _renderWalletCard — تحديث كارت المحفظة في واجهة السائق
// ══════════════════════════════════════════
async function _renderWalletCard() {
  const card = document.getElementById('driverWalletCard');
  if (!card) return;

  const owed    = parseFloat(S.currentDriverData?.owedBalance || 0);
  const blocked = isDriverBlocked();

  // هل يوجد طلب تسوية pending؟
  let hasPending = false;
  let pendingId  = null;
  if (S.currentUser) {
    const existing = await _getPendingSettlement(S.currentUser.uid);
    if (existing) { hasPending = true; pendingId = existing[0]; }
  }

  card.innerHTML = _buildWalletCardHtml(owed, blocked, hasPending);
}

function _buildWalletCardHtml(owed, blocked, hasPending) {
  const isZero = owed <= 0;

  return `
  <div class="wallet-card${blocked ? ' wallet-blocked' : ''}">
    <div class="wallet-header">
      <i class="ti ti-wallet" style="font-size:20px;color:var(--green)"></i>
      <span class="wallet-title">محفظتي</span>
      ${blocked ? `<span class="wallet-badge-blocked"><i class="ti ti-lock"></i> موقوف مؤقتاً</span>` : ''}
    </div>

    <div class="wallet-balance-row">
      <div class="wallet-balance-label">رسوم التطبيق المستحقة</div>
      <div class="wallet-balance-val ${isZero ? 'wallet-zero' : 'wallet-owed'}">
        ${isZero ? '✅ صفر جنيه' : `${owed} جنيه`}
      </div>
    </div>

    ${blocked ? `
    <div class="wallet-block-notice">
      <i class="ti ti-alert-triangle"></i>
      تجاوزت الحد المسموح (${getMaxDebtLimit()} جنيه) — يجب التسوية لاستئناف قبول الرحلات
    </div>` : ''}

    ${!isZero && hasPending ? `
    <div class="wallet-pending-notice">
      <i class="ti ti-clock"></i> طلب التسوية قيد المراجعة من الإدارة
    </div>` : ''}

    ${!isZero && !hasPending ? `
    <button class="btn btn-green wallet-settle-btn" onclick="submitSettlementRequest()">
      <i class="ti ti-cash"></i> تسديد العمولة (كاش)
    </button>` : ''}
  </div>`;
}

// ══════════════════════════════════════════
// renderAdminSettlementsTab — تاب التسويات في لوحة الأدمن
// يُستدعى من adminSwitchTab('settlements')
// ══════════════════════════════════════════
export async function renderAdminSettlementsTab() {
  _renderAdminSettlements();
}
window.renderAdminSettlementsTab = renderAdminSettlementsTab;

async function _renderAdminSettlements() {
  const pane = document.getElementById('adminPane_settlements');
  if (!pane) return;
  pane.innerHTML = '<div class="empty"><i class="ti ti-loader" style="animation:spin 1s linear infinite"></i> جاري التحميل...</div>';

  const snap = await get(ref(db, 'settlements'));
  if (!snap.exists()) {
    pane.innerHTML = '<div class="empty"><i class="ti ti-cash-off"></i> لا توجد طلبات تسوية حتى الآن</div>';
    return;
  }

  const entries = Object.entries(snap.val())
    .map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const pending  = entries.filter(e => e.status === 'pending');
  const resolved = entries.filter(e => e.status !== 'pending');

  let html = '';

  if (pending.length) {
    html += `<div class="admin-section-title" style="margin-bottom:10px">
      <i class="ti ti-clock" style="color:#f59e0b"></i>
      طلبات بانتظار الموافقة (${pending.length})
    </div>`;
    html += pending.map(e => _buildSettlementCard(e, true)).join('');
  }

  if (resolved.length) {
    html += `<div class="admin-section-title" style="margin-top:16px;margin-bottom:10px">
      <i class="ti ti-history"></i> سجل التسويات السابقة (${resolved.length})
    </div>`;
    html += resolved.map(e => _buildSettlementCard(e, false)).join('');
  }

  if (!entries.length) {
    pane.innerHTML = '<div class="empty"><i class="ti ti-cash-off"></i> لا توجد طلبات تسوية</div>';
  } else {
    pane.innerHTML = html;
  }
}

function _buildSettlementCard(e, showActions) {
  const date = e.createdAt
    ? new Date(e.createdAt).toLocaleDateString('ar-EG', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })
    : '—';
  const resolvedDate = e.resolvedAt
    ? new Date(e.resolvedAt).toLocaleDateString('ar-EG', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })
    : null;

  const statusInfo = {
    pending:  { label: 'قيد المراجعة', cls: 'settle-pending', icon: 'ti-clock' },
    approved: { label: 'تمت الموافقة', cls: 'settle-approved', icon: 'ti-check' },
    rejected: { label: 'مرفوض',        cls: 'settle-rejected', icon: 'ti-x' }
  }[e.status] || { label: e.status, cls: '', icon: 'ti-help' };

  return `
  <div class="settle-card">
    <div class="settle-card-top">
      <div class="settle-driver-info">
        <div class="settle-driver-name"><i class="ti ti-user" style="font-size:13px"></i> ${e.driverName || '—'}</div>
        ${e.driverPhone ? `<div class="settle-driver-phone"><i class="ti ti-phone" style="font-size:12px"></i> ${e.driverPhone}</div>` : ''}
        <div class="settle-date"><i class="ti ti-calendar" style="font-size:11px"></i> ${date}</div>
      </div>
      <div style="text-align:left;display:flex;flex-direction:column;align-items:flex-end;gap:4px">
        <div class="settle-amount">${e.amount} جنيه</div>
        <span class="settle-badge ${statusInfo.cls}">
          <i class="ti ${statusInfo.icon}" style="font-size:11px"></i> ${statusInfo.label}
        </span>
        ${resolvedDate ? `<div style="font-size:11px;color:var(--muted)">${resolvedDate}</div>` : ''}
      </div>
    </div>
    ${showActions ? `
    <div class="settle-actions">
      <button class="dac-btn dac-approve" onclick="approveSettlement('${e.id}','${e.driverUid}',${e.amount})">
        <i class="ti ti-check"></i> تأكيد استلام الكاش ✅
      </button>
      <button class="dac-btn dac-suspend" onclick="rejectSettlement('${e.id}')">
        <i class="ti ti-x"></i> رفض
      </button>
    </div>` : ''}
  </div>`;
}
