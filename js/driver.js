/* ══════════════════════════════════════════════
   driver.js — وردان رايد
   واجهة السائق: الطلبات الواردة، العروض، القبول،
   سجل الرحلات، المحفظة، بيانات السائق
   ══════════════════════════════════════════════ */

import {
  S,
  vNames,
  vBadge,
  showToast,
  statusBadge,
  saveDriverSession,
  clearDriverSession,
  loadDriverSession
} from './state.js';
import {
  esc,
  num,
  money,
  timeAgo,
  ageColor,
  fmtTime,
  ST,
  CLAIMABLE_STATUSES
} from './utils.js';
import { haversine } from './map-service.js';
import {
  acceptRequest,
  placeOffer,
  completeTrip,
  cancelTrip,
  fetchDriverTrips
} from './trips.js';
import { calcCommission, buildProfitBreakdown } from './finance.js';
import { trackEvent, ADMIN_EMAIL } from './firebase-config.js';
import { R } from './runtime.js';
import {
  loadDriverWallet,
  isDriverBlocked,
  getMaxDebtLimit,
  renderWalletCard,
  subscribeWallet
} from './wallet.js';

// الطلبات اللي رفضها السائق محلياً (مش بنكتبها للسيرفر —
// رفض سائق واحد مايصحّش يخفي الطلب عن كل السواقين)
const _dismissed = new Set(JSON.parse(localStorage.getItem('wrdnDismissed') || '[]'));
function _dismiss(id) {
  _dismissed.add(String(id));
  try { localStorage.setItem('wrdnDismissed', JSON.stringify([..._dismissed].slice(-200))); } catch (e) {}
  renderDriver();
}

// ══════════════════════════════════════════
// قائمة الطلبات
// ══════════════════════════════════════════
export function renderDriver() {
  const list = document.getElementById('driverList');
  if (!list) return;

  const myUid = S.currentUser ? S.currentUser.uid : null;

  const visible = S.requests.filter(r => {
    if (!CLAIMABLE_STATUSES.includes(r.status)) return false;
    if (_dismissed.has(String(r.id))) return false;
    return true;
  });

  const banner = _activeTripBanner(myUid);

  if (!visible.length) {
    // ★ v36: لو السواق غير متاح نوضح السبب (السواق الجديد بيبدأ غير متاح)
    const offline = !(S.currentDriverData && S.currentDriverData.isOnline);
    const msg = offline
      ? '<i class="ti ti-cloud-off"></i>أنت غير متاح للطلبات — اضغط «متاح الآن» في ملفك عشان توصلك الطلبات'
      : '<i class="ti ti-clock"></i>مفيش طلبات متاحة دلوقتي';
    list.innerHTML = banner + '<div class="empty">' + msg + '</div>';
    _bindDriverList(list);
    return;
  }

  const pending = visible.slice().sort((a, b) => num(b.id) - num(a.id));
  list.innerHTML = banner + pending.map((r, idx) => _requestCard(r, idx, myUid)).join('');
  _bindDriverList(list);
}
window.renderDriver = renderDriver;

function _activeTripBanner(myUid) {
  if (!myUid) return '';
  const mine = S.requests.find(r =>
    [ST.ACCEPTED, ST.INPROGRESS].includes(r.status) && r.driverUid === myUid);
  if (!mine) return '';
  return `
    <div class="driver-active-banner" data-open-active="1">
      <div class="dab-icon">🛺</div>
      <div class="dab-info">
        <div class="dab-title">رحلة نشطة — اضغط للعودة</div>
        <div class="dab-sub">من: ${esc(mine.from)} ← ${esc(mine.to)}</div>
      </div>
      <i class="ti ti-chevron-left dab-arrow"></i>
    </div>`;
}

function _requestCard(r, idx, myUid) {
  const key = esc(r._fbKey);
  const rid = esc(r.id);
  const ageMins = r.id ? Math.floor((Date.now() - r.id) / 60000) : 0;
  const stale = ageMins >= 15
    ? `<span class="stale-warn">⚠️ قديم</span>` : '';

  let prox = '';
  if (S.driverGpsPos && r.fromLat) {
    const km = Math.round(haversine(S.driverGpsPos.lat, S.driverGpsPos.lng, r.fromLat, r.fromLng) * 10) / 10;
    prox = `<span class="proximity-badge ${km <= 1 ? 'near' : ''}"><i class="ti ti-navigation" style="font-size:10px"></i> ${km} كم</span>`;
  }

  const myOffer = r.offers && myUid ? r.offers[myUid] : null;
  const offerCount = r.offers ? Object.keys(r.offers).length : 0;
  const fare = num(r.acceptedPrice, num(r.price, 0));

  if (S.driverCompact) {
    return `
    <div class="rcard-wrap" data-rid="${rid}">
      <div class="rcard compact">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
          <div style="flex:1">
            <div class="compact-route">${esc(r.from)} → ${esc(r.to)}</div>
            <div class="compact-price">${money(fare)} جنيه • ${esc(vNames[r.vehicle] || '')}</div>
            <div class="compact-time">${esc(r.time || '')}${offerCount ? ` • ${offerCount} عرض` : ''}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">
            <button class="btn-sm btn-accept" data-act="accept" data-key="${key}" data-id="${rid}">قبول</button>
            <button class="btn-sm btn-reject" data-act="dismiss" data-key="${key}" data-id="${rid}">رفض</button>
          </div>
        </div>
      </div>
    </div>`;
  }

  return `
  <div class="rcard-wrap" data-rid="${rid}">
    ${idx === 0 ? '<span class="closest-tag">🆕 أحدث طلب</span>' : ''}
    <div class="rcard">
      <div class="sr-status-row">
        <span class="rname"><i class="ti ti-user" style="font-size:14px"></i> ${esc(r.name)}
          <span style="font-size:12px;color:#888;font-weight:600"> | ${esc(r.phone)}</span>
        </span>${statusBadge(r.status)}
      </div>
      <div class="rroute"><i class="ti ti-map-2" style="font-size:13px"></i> من: <b>${esc(r.from)}</b> ← لـ: <b>${esc(r.to)}</b></div>
      <div class="rdist"><i class="ti ti-road" style="font-size:13px"></i>
        ${prox}${esc(r.dist ?? '—')} كم &nbsp;|&nbsp;
        <span class="badge ${vBadge[r.vehicle] || 'bm'}">${esc(vNames[r.vehicle] || '')}</span>
        ${r.osrmDist ? '<span style="font-size:11px;color:var(--blue);font-weight:700;margin-right:4px">(OSRM ✓)</span>' : ''}
      </div>
      <div class="rprice"><i class="ti ti-coin" style="font-size:15px"></i> عرض الراكب: ${money(r.price)} جنيه</div>
      ${buildProfitBreakdown(fare)}
      <div class="card-age-row">
        ${stale}
        <span style="font-size:12px;font-weight:700;color:${ageColor(r.id)}"><i class="ti ti-clock" style="font-size:11px"></i> ${timeAgo(r.id)}</span>
        <span style="font-size:11px;color:#aaa">(${esc(r.time || '')})</span>
        ${offerCount ? `<span class="offer-count-tag">💬 ${offerCount} عرض مقدّم</span>` : ''}
      </div>
      <div class="bid-row">
        <label>عرض سعرك:</label>
        <input id="bidInput_${rid}" type="number" placeholder="${money(r.price)}" value="${myOffer ? money(myOffer.price) : money(r.price)}" min="1" max="9999"/>
        <button class="bid-send" data-act="bid" data-key="${key}" data-id="${rid}">
          <i class="ti ti-send" style="font-size:13px"></i> ${myOffer ? 'تعديل العرض' : 'إرسال'}
        </button>
      </div>
      ${myOffer ? `<div class="my-offer-note">✅ عرضك الحالي: ${money(myOffer.price)} جنيه — في انتظار رد الراكب</div>` : ''}
      <div class="rmeta">
        <button class="btn-sm btn-accept" data-act="accept" data-key="${key}"><i class="ti ti-check"></i> قبول مباشر</button>
        <button class="btn-sm btn-reject" data-act="dismiss" data-key="${key}" data-id="${rid}"><i class="ti ti-x"></i> رفض</button>
        <a href="tel:${esc(r.phone)}" class="btn-sm btn-call"><i class="ti ti-phone"></i> اتصل</a>
      </div>
    </div>
  </div>`;
}

function _bindDriverList(list) {
  list.querySelectorAll('[data-act]').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.preventDefault();
      const act = btn.getAttribute('data-act');
      const key = btn.getAttribute('data-key');
      const id  = btn.getAttribute('data-id');
      if (act === 'accept')  await acceptReq(id || key);
      if (act === 'dismiss') _dismiss(id);
      if (act === 'bid')     await sendBid(id);
    });
  });
  const banner = list.querySelector('[data-open-active]');
  if (banner) banner.addEventListener('click', () => window.reopenActiveTripOverlay());
}

// ══════════════════════════════════════════
// قبول الطلب — transaction + فحص المديونية
// ══════════════════════════════════════════
export async function acceptReq(id) {
  if (S.activeReqFbKey) { showToast('⚠️ لديك رحلة نشطة بالفعل'); return; }
  if (!S.currentUser || S.currentUser.isAnonymous) {
    showToast('⚠️ سجّل دخول كسائق أولاً');
    window.openAuthModal('driver');
    return;
  }
  const _isAdmin = !!(S.currentUser && S.currentUser.email === ADMIN_EMAIL);   // ★ v37.1: المشرف يقبل بدون موافقة
  if (!_isAdmin && S.currentDriverData && S.currentDriverData.isApproved !== true) {
    showToast('⏳ حسابك لسه في انتظار موافقة المشرف');
    return;
  }

  // ★ v32: نقبل المعرّف أو مفتاح Firebase — الزرار كان بيبعت مفتاح بس
  let req = S.requests.find(r => String(r.id) === String(id));
  if (!req && typeof id === 'string' && id.startsWith('-')) {
    req = S.requests.find(r => r._fbKey === id) || { _fbKey: id, id };
  }
  if (!req || !req._fbKey) { showToast('⚠️ الطلب مش موجود — حدّث القائمة'); return; }

  // ★ فحص المديونية من بيانات محسوبة مش من رقم مكتوب
  try {
    const w = await loadDriverWallet(S.currentUser.uid);
    if (isDriverBlocked(w.owed)) {
      showToast(`🚫 مستحقاتك ${money(w.owed)} جنيه (الحد ${money(getMaxDebtLimit())}) — لازم التسوية الأول`);
      return;
    }
  } catch (e) { console.warn('wallet check failed', e); }

  const loader = document.getElementById('acceptLoader');
  if (loader) loader.classList.add('show');

  const driver = {
    uid:      S.currentUser.uid,
    name:     (S.currentDriverData && S.currentDriverData.name)  || 'السائق',
    phone:    (S.currentDriverData && S.currentDriverData.phone) || '',
    photoURL: (S.currentDriverData && S.currentDriverData.photoURL) || ''
  };

  let res;
  try {
    res = await acceptRequest(req._fbKey, driver);
  } catch (e) {
    res = { ok: false };
  }
  if (loader) loader.classList.remove('show');

  if (!res.ok) {
    showToast('⚠️ الطلب اتقبل من سائق تاني — جرّب طلب غيره');
    return;
  }

  const accepted = { ...req, ...(res.value || {}), _fbKey: req._fbKey };
  S.activeReqFbKey = req._fbKey;
  S.activeFbKey    = req._fbKey;
  saveDriverSession(req._fbKey);
  if (typeof window.openActiveTripOverlay === 'function') window.openActiveTripOverlay(accepted, 'driver');
  if (typeof window.startDriverGpsWatch === 'function') window.startDriverGpsWatch();
  if (typeof window.openChatFor === 'function') window.openChatFor(req._fbKey, 'driver');
  trackEvent('accept_ride', { vehicle: req.vehicle });
  showToast('✅ قبلت الطلب — الراكب مستنيك');
}
window.acceptReq = acceptReq;

// ══════════════════════════════════════════
// إرسال عرض سعر
// ══════════════════════════════════════════
export async function sendBid(id) {
  const input = document.getElementById('bidInput_' + id);
  if (!input) return;
  const offer = num(input.value);
  if (!(offer >= 1)) { showToast('⚠️ ادخل عرض سعر صحيح'); return; }

  const req = S.requests.find(r => String(r.id) === String(id));
  if (!req || !req._fbKey) return;
  if (!S.currentUser || S.currentUser.isAnonymous) {
    showToast('⚠️ سجّل دخول كسائق أولاً');
    window.openAuthModal('driver');
    return;
  }

  const driver = {
    uid:      S.currentUser.uid,
    name:     (S.currentDriverData && S.currentDriverData.name)  || 'السائق',
    phone:    (S.currentDriverData && S.currentDriverData.phone) || '',
    photoURL: (S.currentDriverData && S.currentDriverData.photoURL) || ''
  };

  const ok = await placeOffer(req._fbKey, driver, offer);
  if (ok) showToast(`✅ تم إرسال عرض ${money(offer)} جنيه للراكب`);
  else    showToast('⚠️ الطلب مابقاش متاح');
}
window.sendBid = sendBid;

// ══════════════════════════════════════════
// بدء وانتهاء الرحلة
// ══════════════════════════════════════════
export async function startTripAction() {
  const key = S.activeReqFbKey;
  if (!key) return;
  const uid = S.currentUser ? S.currentUser.uid : null;
  const { startTrip } = await import('./trips.js');
  const ok = await startTrip(key, uid);
  if (!ok) { showToast('⚠️ تعذر بدء الرحلة'); return; }
  const startBtn = document.getElementById('atpStartBtn');
  const doneBtn  = document.getElementById('atpDoneBtn');
  const statusTxt = document.getElementById('atpStatusTxt');
  if (startBtn) startBtn.style.display = 'none';
  if (doneBtn)  doneBtn.style.display  = 'flex';
  if (statusTxt) statusTxt.textContent = '🚀 الرحلة بدأت!';
  showToast('🚀 تم بدء الرحلة!');
  trackEvent('trip_started');
}
window.atpStartAction = startTripAction;

export async function doneReq(id) {
  const key = (S.requests.find(r => String(r.id) === String(id)) || {})._fbKey || S.activeReqFbKey;
  if (typeof window.stopDriverGpsWatch === 'function') window.stopDriverGpsWatch();
  if (!key) { showToast('⚠️ لا توجد رحلة نشطة'); return; }

  const res = await completeTrip(key, 'driver');
  S.activeReqFbKey = null;
  clearDriverSession();

  if (!res.ok) { showToast('ℹ️ الرحلة مسجلة كمنتهية بالفعل'); }
  else         { showToast('✅ انتقلت الرحلة لسجل رحلاتك!'); }

  trackEvent('trip_completed');
  if (typeof window.closeActiveTripOverlay === 'function') window.closeActiveTripOverlay();
  if (typeof window.hideChatFab === 'function') window.hideChatFab();
  if (typeof window.closeChat === 'function') window.closeChat();
  updateDriverStats();
  renderWalletCard();
  renderDriver();
}
window.doneReq = doneReq;

export async function atpCancelAction() {
  if (!confirm('هل تريد إلغاء الرحلة؟')) return;
  const role = S.currentAtpRole === 'driver' ? 'driver' : 'rider';
  const key  = S.activeReqFbKey || S.activeFbKey;
  if (key) { try { await cancelTrip(key, role); } catch (e) {} }

  if (R.driverWatchId !== null) { navigator.geolocation.clearWatch(R.driverWatchId); R.driverWatchId = null; }
  if (R.riderWatchId  !== null) { navigator.geolocation.clearWatch(R.riderWatchId);  R.riderWatchId  = null; }
  S.activeReqFbKey = null; S.activeReqId = null; S.activeFbKey = null; S.currentAtpRole = null;
  clearDriverSession();
  if (typeof window.closeActiveTripOverlay === 'function') window.closeActiveTripOverlay();
  if (typeof window.closeChat === 'function') window.closeChat();
  if (typeof window.hideChatFab === 'function') window.hideChatFab();
  if (role === 'rider' && typeof window.resetRiderForm === 'function') window.resetRiderForm();
  showToast(role === 'driver' ? '🚫 تم إلغاء الرحلة' : '🚫 تم إلغاء الطلب');
  renderDriver();
}
window.atpCancelAction = atpCancelAction;

// ══════════════════════════════════════════
// إحصائيات السائق
// ══════════════════════════════════════════
export async function updateDriverStats() {
  const totalEl   = document.getElementById('stTotal');
  const doneEl    = document.getElementById('stDone');
  const pendingEl = document.getElementById('stPending');
  if (totalEl)   totalEl.textContent   = S.requests.length;
  if (doneEl)    doneEl.textContent    = S.myDoneTrips.length;
  if (pendingEl) pendingEl.textContent = S.requests.filter(r => CLAIMABLE_STATUSES.includes(r.status)).length;

  const tripsEl = document.getElementById('stCompletedTrips');
  const owedEl  = document.getElementById('stOwedFees');
  if (!tripsEl && !owedEl) return;
  if (!S.currentUser || S.currentUser.isAnonymous) {
    if (tripsEl) tripsEl.textContent = '0';
    if (owedEl)  owedEl.textContent  = '0 جنيه';
    return;
  }
  try {
    const w = await loadDriverWallet(S.currentUser.uid);
    if (tripsEl) tripsEl.textContent = w.doneTrips.length;
    if (owedEl)  owedEl.textContent  = `${money(w.owed)} جنيه`;
  } catch (e) { console.warn('stats wallet failed', e); }
}
window.updateDriverStats = updateDriverStats;
window.updateStats = updateDriverStats;

// ══════════════════════════════════════════
// سجل رحلات السائق
// ══════════════════════════════════════════
export async function renderDriverHistory() {
  const list = document.getElementById('driverHistoryList');
  if (!list) return;
  const uid = S.currentUser ? S.currentUser.uid : null;
  if (!uid || S.currentUser.isAnonymous) {
    list.innerHTML = '<div class="history-empty"><i class="ti ti-lock"></i>سجّل دخول كسائق لعرض سجلك</div>';
    return;
  }

  list.innerHTML = '<div class="history-empty"><i class="ti ti-loader"></i> جاري التحميل...</div>';
  let done = [];
  try {
    done = (await fetchDriverTrips(uid, 100)).filter(r => r.status === ST.DONE);
  } catch (e) {
    list.innerHTML = '<div class="history-empty"><i class="ti ti-alert-triangle"></i>تعذر تحميل السجل</div>';
    return;
  }
  if (!done.length) {
    list.innerHTML = '<div class="history-empty"><i class="ti ti-history"></i>لا توجد رحلات منتهية بعد</div>';
    return;
  }

  list.innerHTML = done.map(r => {
    const fare = num(r.acceptedPrice, num(r.driverOffer, num(r.price, 0)));
    return `
    <div class="history-card">
      <div class="sr-status-row">
        <span style="font-size:12px;color:#888">${esc(r.time || fmtTime(r.id))}</span>
        <span class="badge bs-done">✔ منتهي</span>
      </div>
      <div class="hc-route">من: <b>${esc(r.from)}</b> ← لـ: <b>${esc(r.to)}</b></div>
      <div class="hc-meta">${esc(r.dist ?? '—')} كم | <span class="badge ${vBadge[r.vehicle] || 'bm'}">${esc(vNames[r.vehicle] || '')}</span>
        ${r.rated ? ' | ⭐ تم التقييم' : ''}</div>
      <div class="hc-price"><i class="ti ti-coin" style="font-size:14px"></i> ${money(fare)} جنيه
        | <span style="font-size:12px;color:var(--muted)">عمولة ${money(calcCommission(fare))}</span></div>
    </div>`;
  }).join('');
}
window.renderDriverHistory = renderDriverHistory;

// ══════════════════════════════════════════
// تابات السائق
// ══════════════════════════════════════════
export function switchDriverTab(tab) {
  const map = {
    requests: ['drvTabRequests', 'driverRequestsPanel'],
    info:     ['drvTabInfo',     'driverInfoPanel'],
    history:  ['drvTabHistory',  'driverHistoryPanel']
  };
  Object.entries(map).forEach(([name, [tabId, panelId]]) => {
    const tabEl   = document.getElementById(tabId);
    const panelEl = document.getElementById(panelId);
    if (tabEl)   tabEl.classList.toggle('active', name === tab);
    if (panelEl) panelEl.style.display = name === tab ? 'block' : 'none';
  });
  if (tab === 'history') renderDriverHistory();
}
window.switchDriverTab = switchDriverTab;

// ══════════════════════════════════════════
// محتوى السائق بعد الموافقة
// ══════════════════════════════════════════
export function showDriverContent() {
  const gate = document.getElementById('driverGate');
  const content = document.getElementById('driverContent');
  if (gate) gate.style.display = 'none';
  if (content) content.style.display = 'block';

  try { S.driverCompact = localStorage.getItem('wrdnDriverCompact') === '1'; } catch (e) {}
  const btn = document.getElementById('driverCompactToggle');
  if (btn) btn.textContent = S.driverCompact ? '🔽 وضع مضغوط: تشغيل' : '🔽 وضع مضغوط: إيقاف';

  renderDriver();
  updateDriverStats();
  if (typeof window.loadSettings === 'function') window.loadSettings();
  if (S.currentUser && !S.currentUser.isAnonymous) {
    subscribeWallet(S.currentUser.uid);
    renderWalletCard();
  }
}
window.showDriverContent = showDriverContent;

export function toggleDriverCompact() {
  S.driverCompact = !S.driverCompact;
  try { localStorage.setItem('wrdnDriverCompact', S.driverCompact ? '1' : '0'); } catch (e) {}
  const btn = document.getElementById('driverCompactToggle');
  if (btn) btn.textContent = S.driverCompact ? '🔽 وضع مضغوط: تشغيل' : '🔽 وضع مضغوط: إيقاف';
  renderDriver();
}
window.toggleDriverCompact = toggleDriverCompact;

// ══════════════════════════════════════════
// استعادة جلسة السائق + رحلة نشطة
// ══════════════════════════════════════════
export async function resumeDriverSession() {
  if (!S.currentUser || S.currentUser.isAnonymous) return;
  if (S.activeReqFbKey) return;

  const session = loadDriverSession();
  const uid = S.currentUser.uid;

  let trips = [];
  try { trips = await fetchDriverTrips(uid, 20); } catch (e) { return; }

  const open = trips.find(r => [ST.ACCEPTED, ST.INPROGRESS].includes(r.status));
  const target = open || (session ? trips.find(r => r._fbKey === session.activeReqFbKey) : null);

  if (target && [ST.ACCEPTED, ST.INPROGRESS].includes(target.status)) {
    S.activeReqFbKey = target._fbKey;
    S.activeFbKey    = target._fbKey;
    saveDriverSession(target._fbKey);
    if (typeof window.openActiveTripOverlay === 'function') window.openActiveTripOverlay(target, 'driver');
    if (typeof window.startDriverGpsWatch === 'function') window.startDriverGpsWatch();
    if (typeof window.openChatFor === 'function') window.openChatFor(target._fbKey, 'driver');
  } else if (session) {
    clearDriverSession();
  }
}
window.resumeDriverSession = resumeDriverSession;

// ══════════════════════════════════════════
// بيانات السائق (درج)
// ══════════════════════════════════════════
export function toggleDriverDrawer() {
  const drawer = document.getElementById('driverInfoDrawer');
  if (!drawer) return;
  const open = drawer.classList.toggle('open');
  drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
  if (open) renderDriverInfoDrawer();
}
window.toggleDriverDrawer = toggleDriverDrawer;

export function closeDriverDrawer() {
  const drawer = document.getElementById('driverInfoDrawer');
  if (!drawer || !drawer.classList.contains('open')) return;
  drawer.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
}
window.closeDriverDrawer = closeDriverDrawer;

function renderDriverInfoDrawer() {
  const data = S.currentDriverData || {};
  const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
  set('drawerDriverName',   data.name || 'السائق');
  set('drawerDriverPhone',  data.phone || 'لم يتم تسجيل رقم');
  set('drawerDriverStatus', data.isOnline ? 'متاح' : 'غير متاح');
  set('drawerDriverRating', data.ratingCount
      ? `${(num(data.totalStars) / num(data.ratingCount, 1)).toFixed(1)} ⭐ (${data.ratingCount})`
      : 'لا يوجد تقييم بعد');
  set('drawerDriverEmail',  data.email || (S.currentUser ? S.currentUser.email || '—' : '—'));
}

export function toggleAccordion(btn) {
  const item = btn.closest('.accordion-item');
  if (!item) return;
  const body = item.querySelector('.accordion-body');
  const expanded = item.classList.toggle('expanded');
  if (body) body.style.maxHeight = expanded ? body.scrollHeight + 'px' : '0';
  btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
}
window.toggleAccordion = toggleAccordion;

document.addEventListener('click', event => {
  const drawer = document.getElementById('driverInfoDrawer');
  if (!drawer || !drawer.classList.contains('open')) return;
  if (event.target === drawer) closeDriverDrawer();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeDriverDrawer();
});
