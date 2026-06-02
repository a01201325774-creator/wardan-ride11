/* ══════════════════════════════════════════════
   ui-handlers.js — وردان رايد
   كل منطق الواجهة: عرض، مصادقة، دردشة، تقييم، سائق، راكب
   ══════════════════════════════════════════════ */

import {
  db, auth, ref, push, update, get, set, remove,
  onValue, query, orderByChild, equalTo,
  onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, signOut,
  fetchAndActivate, getValue, remoteConfig,
  analytics, messaging, onMessage,
  ADMIN_EMAIL, FCM_VAPID_KEY, trackEvent
} from './firebase-config.js';

import {
  S, WARDAN, vNames, vBadge, HAVERSINE_ROAD_FACTOR,
  showToast, statusBadge, escapeHtml,
  _timeAgo, _reqAgeColor, playNotifSound,
  saveRiderSession, clearRiderSession, loadRiderSession,
  saveDriverSession, clearDriverSession, loadDriverSession
} from './state.js';

import {
  haversine, calcDistPrice, getRate, loadSettings, resetRiderForm,
  initLiveTrackMap, updateLiveTrackDriverPos,
  initActiveTripMap, initManualModeMap,
  _updateRiderMarker, updateActiveTripDriverPos,
  smoothMoveMarker, smoothMoveDriverMarker, driverIcon
} from './map-service.js';

import {
  loadCommissionConfig, buildProfitBreakdown, calcCommission, calcNetProfit
} from './finance.js';

import {
  addOwedBalance, isDriverBlocked, subscribeWallet,
  renderAdminSettlementsTab, setMaxDebtLimit
} from './wallet.js';

import {
  _startDriverGpsWatch, _startRiderGpsWatch,
  startDriverProximityWatch, handleDriverLocUpdate
} from './gps-tracker.js';

import { fetchDoneRequests } from './firebase-listeners.js';

// ══════════════════════════════════════════
// ★ v29: CSS لتمييز واجهة السائق والراكب — يُحقن مرة واحدة
// ══════════════════════════════════════════
(function _injectAtpStyles() {
  if (document.getElementById('atp-role-styles')) return;
  const style = document.createElement('style');
  style.id = 'atp-role-styles';
  style.textContent = `
    /* ── السائق: ثيم أخضر ── */
    #activeTripOverlay.atp-driver {
      --atp-primary: #0d6e4a;
      --atp-accent:  #1D9E75;
      --atp-light:   #E8FBF3;
      --atp-border:  #1D9E75;
    }
    /* ── الراكب: ثيم أزرق ── */
    #activeTripOverlay.atp-rider {
      --atp-primary: #1a3c6e;
      --atp-accent:  #2563EB;
      --atp-light:   #EFF6FF;
      --atp-border:  #2563EB;
    }
    /* ── شارة الدور في أعلى الـ overlay ── */
    #atpRoleBadge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: 20px;
      margin-bottom: 4px;
      font-family: Cairo, sans-serif;
      background: rgba(255,255,255,0.22);
      color: #fff;
      letter-spacing: 0.3px;
    }
    /* ── الهيدر: يستخدم CSS variable ── */
    #activeTripOverlay.atp-driver .atp-header,
    #activeTripOverlay.atp-driver #atpHeader {
      background: linear-gradient(135deg, #0d6e4a 0%, #1D9E75 100%) !important;
    }
    #activeTripOverlay.atp-rider .atp-header,
    #activeTripOverlay.atp-rider #atpHeader {
      background: linear-gradient(135deg, #1a3c6e 0%, #2563EB 100%) !important;
    }
    /* ── لون الهيدر النص ── */
    #activeTripOverlay.atp-driver .atp-header *,
    #activeTripOverlay.atp-driver #atpHeader *,
    #activeTripOverlay.atp-rider  .atp-header *,
    #activeTripOverlay.atp-rider  #atpHeader * {
      color: #fff !important;
    }
    /* ── بطاقة الشخص ── */
    #activeTripOverlay.atp-driver #atpPersonCard {
      background: linear-gradient(135deg, #E8FBF3 0%, #C8F0DF 100%) !important;
      border: 2px solid #1D9E75 !important;
      border-radius: 20px !important;
    }
    #activeTripOverlay.atp-rider #atpPersonCard {
      background: linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%) !important;
      border: 2px solid #2563EB !important;
      border-radius: 20px !important;
    }
    /* ── إحصائيات الرحلة (مسافة/وقت/سعر) ── */
    #activeTripOverlay.atp-driver .atp-stats-val,
    #activeTripOverlay.atp-driver .atp-price {
      color: #0d6e4a !important;
    }
    #activeTripOverlay.atp-rider .atp-stats-val,
    #activeTripOverlay.atp-rider .atp-price {
      color: #2563EB !important;
    }
    /* ── زر الاتصال ── */
    #activeTripOverlay.atp-driver #atpCallBtn {
      background: #1D9E75 !important;
      color: #fff !important;
    }
    #activeTripOverlay.atp-rider #atpCallBtn {
      background: #2563EB !important;
      color: #fff !important;
    }
    /* ── شريط الحالة ── */
    #activeTripOverlay.atp-driver #atpStatusTxt,
    #activeTripOverlay.atp-driver #atpStatusBar {
      color: #0d6e4a !important;
      background: #E8FBF3 !important;
      border-radius: 10px;
      padding: 6px 12px;
      font-weight: 700;
    }
    #activeTripOverlay.atp-rider #atpStatusTxt,
    #activeTripOverlay.atp-rider #atpStatusBar {
      color: #1a3c6e !important;
      background: #EFF6FF !important;
      border-radius: 10px;
      padding: 6px 12px;
      font-weight: 700;
    }
    /* ── تسمية بطاقة الشخص ── */
    #atpPersonCardLabel {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.5px;
      margin-bottom: 6px;
      font-family: Cairo, sans-serif;
      text-transform: uppercase;
    }
    /* ── أزرار الإجراءات ── */
    #activeTripOverlay.atp-driver #atpStartBtn {
      background: #1D9E75 !important;
      color: #fff !important;
    }
    #activeTripOverlay.atp-driver #atpDoneBtn {
      background: #0d6e4a !important;
      color: #fff !important;
    }
    #activeTripOverlay.atp-rider #atpDoneBtn {
      background: #2563EB !important;
      color: #fff !important;
    }
    #activeTripOverlay.atp-driver #atpCancelBtn {
      background: #c0392b !important;
      color: #fff !important;
    }
    #activeTripOverlay.atp-rider #atpCancelBtn {
      background: #7f1d1d !important;
      color: #fff !important;
    }
  `;
  document.head.appendChild(style);
})();

// ══════════════════════════════════════════
// FIREBASE STATUS BANNER
// ══════════════════════════════════════════
function setFbStatus(ok) {
  S.fbReady = ok;
  const banners = [
    document.getElementById('fbBannerRider'),
    document.getElementById('fbBannerDriver'),
    document.getElementById('offlineBanner')
  ].filter(Boolean);

  banners.forEach(banner => {
    banner.classList.toggle('fb-on', ok);
    banner.classList.toggle('fb-off', !ok);
    banner.classList.toggle('fb-err', false);
    banner.style.display = 'flex';
    if (banner.id === 'fbBannerRider' || banner.id === 'fbBannerDriver') {
      banner.querySelector('span').textContent = ok
        ? '✅ متصل بالسيرفر'
        : '⚠️ غير متصل بالسيرفر';
    }
  });
}

export function initNetworkStatus() {
  const offlineBanner = document.getElementById('offlineBanner');
  function updateNetworkStatus() {
    const online = navigator.onLine;
    if (offlineBanner) {
      offlineBanner.style.display = 'flex';
      if (online) {
        offlineBanner.classList.remove('fb-off', 'fb-err');
        offlineBanner.classList.add('fb-on');
        offlineBanner.querySelector('span').textContent = '📡 متصل بالإنترنت';
      } else {
        offlineBanner.classList.remove('fb-on', 'fb-off');
        offlineBanner.classList.add('fb-err');
        offlineBanner.querySelector('span').textContent = '📡 غير متصل بالإنترنت';
      }
    }
    if (!online) setFbStatus(false);
  }
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
  updateNetworkStatus();
}

// ══════════════════════════════════════════
// ★ MAIN CALLBACK — يُستدعى من firebase-listeners عند تغيير الطلبات
// يُسجَّل في app-main.js
// ══════════════════════════════════════════
export function onRequestsChanged() {
  // expire old pending requests (>20 minutes) so drivers don't see stale requests
  try { expireOldRequests(); } catch(e) { console.warn('expireOldRequests failed', e); }
  if (typeof window.renderDriver   === 'function') window.renderDriver();
  if (typeof window.updateStats    === 'function') window.updateStats();
  _handleRiderState();
  _handleDriverAutoResume();
  _handleActiveReqUpdates();
}

// Expire pending/bidding requests older than threshold (20 minutes)
function expireOldRequests() {
  const THRESH = 20 * 60 * 1000; // 20 minutes
  const now = Date.now();
  S.requests.forEach(r => {
    if (!r || !r.id) return;
    if (!['pending','bidding'].includes(r.status)) return;
    const age = now - r.id;
    if (age >= THRESH) {
      // mark cancelled by system to hide from drivers and notify rider
      if (r._fbKey && S.fbReady) {
        try {
          update(ref(db, 'requests/' + r._fbKey), { status: 'cancelled_by_system', cancelledAt: Date.now() });
        } catch(e) { console.warn('expireOldRequests update failed', e); }
      } else {
        // update local copy
        r.status = 'cancelled_by_system'; r.cancelledAt = Date.now();
      }
    }
  });
}

// ══════════════════════════════════════════
// ★ v20: RIDER SESSION RESTORE
// ══════════════════════════════════════════
function _handleRiderState() {
  if (!S.activeReqId) {
    const session = loadRiderSession();
    if (session) {
      const savedReq = S.requests.find(r => r.id === session.activeReqId);
      if (savedReq && ['pending','bidding','accepted','inprogress'].includes(savedReq.status)) {
        S.activeReqId = session.activeReqId;
        S.activeFbKey = session.activeFbKey || savedReq._fbKey;
        const rNameEl  = document.getElementById('rName');
        const rPhoneEl = document.getElementById('rPhone');
        if (rNameEl  && !rNameEl.value)  rNameEl.value  = session.riderName  || '';
        if (rPhoneEl && !rPhoneEl.value) rPhoneEl.value = session.riderPhone || '';
        // ★ v28: إعادة تفعيل listener المباشر بعد الـ Refresh
        if (S.activeFbKey && !S._activeReqUnsub) _subscribeActiveReq(S.activeFbKey);
      } else {
        clearRiderSession();
      }
    }
  }
}

// ★ v20: DRIVER SESSION RESTORE
function _handleDriverAutoResume() {
  if (!S.currentUser || S.activeReqFbKey) return;
  const session = loadDriverSession();
  if (session && session.activeReqFbKey) {
    const req = S.requests.find(r => r._fbKey === session.activeReqFbKey);
    if (req && (req.status === 'accepted' || req.status === 'inprogress')) {
      // ★ BUG-FIX v29: إذا كان المستخدم هو الراكب في هذه الرحلة، لا نستأنف جلسة السائق
      const isUserTheRider = (S.activeReqId && S.activeReqId === req.id) ||
                             (S.activeFbKey && S.activeFbKey === req._fbKey && S.activeReqId);
      if (isUserTheRider) { clearDriverSession(); return; }
      S.activeReqFbKey = session.activeReqFbKey;
      S.activeFbKey    = session.activeReqFbKey;
      if (!document.getElementById('activeTripOverlay').classList.contains('show')) {
        openActiveTripOverlay(req, 'driver');
      }
    } else {
      clearDriverSession();
    }
  }
}

// ══════════════════════════════════════════
// ★ v26: DRIVER ACTIVE TRIP DETECTION
// ══════════════════════════════════════════
function _handleDriverActiveTrip() {
  if (!S.currentUser) return;
  const myUid = S.currentUser.uid;
  if (!S.activeReqFbKey) {
    S.requests.forEach(r => {
      if (
        r.status === 'accepted' &&
        (r.driverUid === myUid || r.acceptedByUid === myUid) &&
        !S.activeReqFbKey
      ) {
        // ★ BUG-FIX v29: إذا كان هذا الطلب هو طلب الراكب النشط (نفس الـ id أو نفس الـ fbKey)
        // فهذا يعني أن المستخدم هو الراكب في هذه الرحلة، وليس السائق — لا نفتح واجهة السائق
        const isUserTheRider = (S.activeReqId && S.activeReqId === r.id) ||
                               (S.activeFbKey && S.activeFbKey === r._fbKey && S.activeReqId);
        if (isUserTheRider) return;

        if (!document.getElementById('activeTripOverlay').classList.contains('show')) {
          S.activeReqFbKey = r._fbKey;
          S.activeFbKey    = r._fbKey;
          showToast('🎉 قبل الراكب عرضك! الرحلة بدأت');
          openActiveTripOverlay(r, 'driver');
          if (!S.chatReqKey) {
            S.chatReqKey = r._fbKey;
            S.chatRole   = 'driver';
            subscribeChat(r._fbKey);
            showChatFab();
          }
          _startDriverGpsWatch();
        }
      }
    });
  } else {
    const activeReq = S.requests.find(r => r._fbKey === S.activeReqFbKey);
    if (activeReq && activeReq.status === 'cancelled_by_rider') {
      S.activeReqFbKey = null;
      if (S.driverWatchId !== null) {
        navigator.geolocation.clearWatch(S.driverWatchId);
        S.driverWatchId = null;
      }
      closeActiveTripOverlay();
      closeChat(); hideChatFab();
      clearDriverSession();
      _showCancelledByRiderAlert(activeReq);
    }
  }
}

// ══════════════════════════════════════════
// ★ ACTIVE REQUEST UPDATES — تحديثات الطلب النشط للراكب
// ══════════════════════════════════════════
function _handleActiveReqUpdates() {
  _handleDriverActiveTrip();
  if (!S.activeReqId) return;
  const req = S.requests.find(r => r.id === S.activeReqId);
  if (!req) return;
  if (req._fbKey) S.activeFbKey = req._fbKey;
  if (req.status === 'bidding' && req.driverOffer) showOfferInOverlay(req);
  if (req.status === 'accepted' || req.status === 'inprogress') {
    closeWaiting();
    if (!document.getElementById('activeTripOverlay').classList.contains('show')) {
      openActiveTripOverlay(req, 'rider');
    }
    if (req.status === 'accepted') {
      showToast('✅ السواق قبل طلبك! هيجيلك دلوقتي');
    } else if (req.status === 'inprogress') {
      showToast('🚀 الرحلة بدأت!');
    }
    if (!S.chatReqKey && req._fbKey) {
      S.chatReqKey = req._fbKey;
      S.chatRole   = 'rider';
      subscribeChat(req._fbKey);
      showChatFab();
    }
  }
  if (req.status === 'cancelled_by_driver') {
    _unsubscribeActiveReq();
    S.activeReqId = null; S.activeFbKey = null;
    clearRiderSession();
    closeWaiting();
    closeActiveTripOverlay();
    closeChat(); hideChatFab();
    _showCancelledByDriverAlert(req);
  }
  if (req.driverLoc) handleDriverLocUpdate(req);
}

// ══════════════════════════════════════════
// ★ v28: DIRECT LISTENER — طلب الراكب النشط مباشرة
// يكتشف rejected / done اللذان ليس لهما onValue عام
// ══════════════════════════════════════════
function _subscribeActiveReq(fbKey) {
  _unsubscribeActiveReq();
  S._activeReqUnsub = onValue(ref(db, 'requests/' + fbKey), snap => {
    if (!snap.exists()) return;
    const r = { ...snap.val(), _fbKey: fbKey };
      if (r.status === 'rejected') {
      closeWaiting();
      document.getElementById('offerPanel').classList.remove('show');
      clearRiderSession();
      S.activeReqId = null; S.activeFbKey = null;
      _unsubscribeActiveReq();
      showToast('❌ السواق رفض الطلب — حاول تاني');
      return;
    }
      if (r.status === 'cancelled_by_system') {
        closeWaiting();
        document.getElementById('offerPanel').classList.remove('show');
        clearRiderSession();
        S.activeReqId = null; S.activeFbKey = null;
        _unsubscribeActiveReq();
        showToast('⏰ انتهى وقت انتظار السائق — تم إلغاء الطلب');
        return;
      }
    if (r.status === 'done') {
      closeActiveTripOverlay();
      closeLiveTrack();
      closeChat();
      hideChatFab();
      clearRiderSession();
      S.activeReqId = null; S.activeFbKey = null;
      _unsubscribeActiveReq();
      showToast('✅ السائق أكمل الرحلة!');
      if (!r.rated) { openRatingModal(r); } else { showToast('✅ انتهت الرحلة بنجاح!'); }
      window.renderMyTrips();
      return;
    }
    if (r.status === 'cancelled_by_driver') _unsubscribeActiveReq();
  });
}
function _unsubscribeActiveReq() {
  if (S._activeReqUnsub) { S._activeReqUnsub(); S._activeReqUnsub = null; }
}

// ══════════════════════════════════════════
// CANCEL ALERTS — تنبيهات الإلغاء
// ══════════════════════════════════════════
function _showCancelledByDriverAlert(req) {
  const old = document.getElementById('cancelAlertOverlay');
  if (old) old.remove();
  const el = document.createElement('div');
  el.id = 'cancelAlertOverlay';
  el.style.cssText='position:fixed;inset:0;z-index:9998;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:1.5rem';
  el.innerHTML = `
    <div style="background:#fff;border-radius:24px;padding:2rem;max-width:320px;width:100%;text-align:center">
      <div style="font-size:48px;margin-bottom:12px">🚫</div>
      <h3 style="font-size:18px;font-weight:900;color:#1a2e25;margin-bottom:8px">ألغى السائق الرحلة</h3>
      <p style="font-size:14px;color:#6b8278;margin-bottom:20px">
        للأسف ألغى السائق "${req.driverName||'السائق'}" الرحلة.<br>يمكنك طلب رحلة جديدة.
      </p>
      <button onclick="document.getElementById('cancelAlertOverlay').remove();resetRiderForm()"
        style="width:100%;padding:14px;background:#1D9E75;color:#fff;border:none;border-radius:16px;font-size:15px;font-weight:800;cursor:pointer;font-family:Cairo,sans-serif">
        حسناً — طلب رحلة جديدة
      </button>
    </div>`;
  document.body.appendChild(el);
}

function _showCancelledByRiderAlert(req) {
  showToast(`🚫 الراكب ${req.name || ''} ألغى الرحلة`);
  sendBrowserNotification('🚫 الراكب ألغى الرحلة',
    (req.name || 'الراكب') + ' ألغى الرحلة من ' + (req.from || ''), 'rider-cancel');
}

// ══════════════════════════════════════════
// WAITING SCREEN
// ══════════════════════════════════════════
export function startWaiting(req) {
  S.activeReqId = req.id;
  saveRiderSession(req);
  document.getElementById('offerPanel').classList.remove('show');
  document.getElementById('waitingTripInfo').innerHTML =
    `من: <b>${req.from}</b> → لـ: <b>${req.to}</b><br/>${req.dist} كم &nbsp;|&nbsp; عرضك: <b>${req.price} جنيه</b> &nbsp;|&nbsp; ${vNames[req.vehicle]}`;
  document.getElementById('waitingOverlay').classList.add('show');
  if (req._fbKey) _subscribeActiveReq(req._fbKey);
}
function showOfferInOverlay(req) {
  document.getElementById('offerPriceBig').textContent      = req.driverOffer;
  document.getElementById('offerDriverNameTxt').textContent = req.driverName || 'السواق';
  document.getElementById('offerPanel').classList.add('show');
}
export function closeWaiting() { document.getElementById('waitingOverlay').classList.remove('show'); }
window.closeWaiting = closeWaiting;

window.acceptOffer = function() {
  const req = S.requests.find(r => r.id === S.activeReqId);
  if (!req || !req._fbKey) return;
  update(ref(db, 'requests/' + req._fbKey), { price: req.driverOffer, status: 'accepted' })
    .then(() => {
      closeWaiting();
      showToast('✅ قبلت عرض السواق — في الطريق إليك!');
      trackEvent('accept_offer');
      saveRiderSession({ ...req, price: req.driverOffer });
      if (req._fbKey) _subscribeActiveReq(req._fbKey);
      openActiveTripOverlay({ ...req, price: req.driverOffer }, 'rider');
      S.chatReqKey = req._fbKey; S.chatRole = 'rider';
      showChatFab(); subscribeChat(req._fbKey);
      window.switchRiderTab('mytrips');
      document.getElementById('searchPhone').value = req.phone;
    });
};
window.rejectOffer = function() {
  const req = S.requests.find(r => r.id === S.activeReqId);
  if (!req || !req._fbKey) return;
  update(ref(db, 'requests/' + req._fbKey), { driverOffer: null, status: 'pending' })
    .then(() => {
      document.getElementById('offerPanel').classList.remove('show');
      showToast('رفضت عرض السواق — ننتظر عرض تاني');
      trackEvent('reject_offer');
    });
};
window.cancelRequest = function() {
  _unsubscribeActiveReq();
  if (S.activeReqId) {
    const req = S.requests.find(r => r.id === S.activeReqId);
    if (req && req._fbKey) {
      const isActive = req.status === 'accepted' || req.status === 'inprogress';
      update(ref(db, 'requests/' + req._fbKey), {
        status: isActive ? 'cancelled_by_rider' : 'rejected',
        cancelledAt: Date.now()
      });
    }
  }
  S.activeReqId = null; S.activeFbKey = null;
  clearRiderSession();
  closeWaiting(); closeActiveTripOverlay();
  closeLiveTrack(); closeChat(); hideChatFab();
  resetRiderForm();
  showToast('تم إلغاء الطلب');
};

// ══════════════════════════════════════════
// SUBMIT REQUEST — إرسال الطلب
// ══════════════════════════════════════════
window.submitRequest = function() {
  const name  = document.getElementById('rName').value.trim();
  const phone = document.getElementById('rPhone').value.trim();
  if (!name || !phone) { showToast('⚠️ ادخل اسمك ورقم موبايلك'); return; }
  let from, to, priceRaw, dist, fromLat, fromLng, toLat, toLng;
  if (S.inputMode === 'manual') {
    from     = document.getElementById('rFromManual').value.trim();
    to       = document.getElementById('rToManual').value.trim();
    priceRaw = parseFloat(document.getElementById('manualPriceInput').value);
    if (!from)   { showToast('⚠️ اكتب نقطة الانطلاق'); return; }
    if (!to)     { showToast('⚠️ اكتب الوجهة'); return; }
    if (!priceRaw || priceRaw < 1) { showToast('⚠️ اكتب السعر اللي تقدر تدفعه'); return; }
    dist = null; fromLat = null; fromLng = null; toLat = null; toLng = null;
  } else {
    from     = document.getElementById('rFrom').value.trim() || 'نقطة البداية';
    to       = document.getElementById('rTo').value.trim()   || 'نقطة الوصول';
    priceRaw = parseFloat(document.getElementById('priceInput').value);
    if (!S.fromLL || !S.toLL) { showToast('⚠️ حدد نقطة البداية والوصول على الخريطة'); return; }
    if (!priceRaw || priceRaw < 1) { showToast('⚠️ ادخل سعر عرضك للسواق'); return; }
    if (S.osrmDist !== null) {
      dist = S.osrmDist;
    } else {
      const raw = haversine(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
      dist = Math.round(raw * HAVERSINE_ROAD_FACTOR * 10) / 10;
    }
    fromLat = S.fromLL.lat; fromLng = S.fromLL.lng;
    toLat   = S.toLL.lat;   toLng   = S.toLL.lng;
  }
  const req = {
    id: Date.now(), name, phone, from, to,
    dist:         dist || '—',
    fromLat, fromLng, toLat, toLng,
    vehicle:      S.selVehicle,
    price:        priceRaw,
    inputMode:    S.inputMode,
    driverOffer:  null,
    status:       'pending',
    rated:        false,
    osrmDist:     S.osrmDist     || null,
    osrmDuration: S.osrmDuration || null,
    time: new Date().toLocaleTimeString('ar-EG', { hour:'2-digit', minute:'2-digit' })
  };
  if (S.fbReady) {
    push(ref(db, 'requests'), req)
      .then(r => {
        req._fbKey  = r.key;
        S.activeFbKey = r.key;
        startWaiting(req);
        trackEvent('request_ride', { vehicle: S.selVehicle, mode: S.inputMode });
      })
      .catch(() => {
        setFbStatus(false);
        showToast('❌ في مشكلة في الإرسال — تحقق من الاتصال');
      });
  } else {
    showToast('⚠️ غير متصل بالسيرفر');
  }
};

// ══════════════════════════════════════════
// ★ v29: VISUAL IDENTITY — تمييز بصري كامل بين واجهة السائق والراكب
// ══════════════════════════════════════════
function _applyAtpVisualIdentity(overlay, role, req) {
  // ── الهيدر: لون وأيقونة وعنوان مختلف لكل دور ──
  const header = overlay.querySelector('.atp-header') || document.getElementById('atpHeader');
  const headerTitle = document.getElementById('atpHeaderTitle');
  const roleBadge = document.getElementById('atpRoleBadge') || _createAtpRoleBadge(header);

  if (role === 'driver') {
    // السائق: أخضر داكن — تصميم احترافي للعمل
    if (header) {
      header.style.background = 'linear-gradient(135deg, #0d6e4a 0%, #1D9E75 100%)';
      header.style.color = '#fff';
    }
    if (headerTitle) {
      headerTitle.textContent = '🛺 أنت السائق — رحلة نشطة';
      headerTitle.style.color = '#fff';
    }
    if (roleBadge) {
      roleBadge.textContent = '🟢 وضع السائق';
      roleBadge.style.cssText = 'display:inline-flex;align-items:center;gap:4px;background:rgba(255,255,255,0.2);color:#fff;font-size:11px;font-weight:700;padding:3px 10px;border-radius:20px;margin-bottom:6px;font-family:Cairo,sans-serif';
    }
    // بطاقة الراكب: خلفية خضراء فاتحة
    const personCard = document.getElementById('atpPersonCard');
    if (personCard) {
      personCard.style.background = 'linear-gradient(135deg, #E8FBF3 0%, #C8F0DF 100%)';
      personCard.style.border = '2px solid #1D9E75';
      personCard.style.borderRadius = '20px';
    }
    // تسمية فوق البطاقة
    _setAtpCardLabel('👤 بيانات الراكب', '#0d6e4a');
    // أزرار العمل: لون أخضر
    _styleAtpBtn('atpStartBtn', '#1D9E75', '#fff', '🚀 ابدأ الرحلة');
    _styleAtpBtn('atpDoneBtn', '#0d6e4a', '#fff', '✅ إنهاء الرحلة');
    _styleAtpCancelBtn('#c0392b', '🚫 إلغاء الرحلة');
    // شريط الحالة: أخضر
    _setAtpStatusBar('#E8FBF3', '#0d6e4a', '🛣️ الرحلة جارية');
  } else {
    // الراكب: أزرق/نيلي — تصميم تتبع مريح
    if (header) {
      header.style.background = 'linear-gradient(135deg, #1a3c6e 0%, #2563EB 100%)';
      header.style.color = '#fff';
    }
    if (headerTitle) {
      headerTitle.textContent = '📍 تتبع سائقك — رحلة نشطة';
      headerTitle.style.color = '#fff';
    }
    if (roleBadge) {
      roleBadge.textContent = '🔵 وضع الراكب';
      roleBadge.style.cssText = 'display:inline-flex;align-items:center;gap:4px;background:rgba(255,255,255,0.2);color:#fff;font-size:11px;font-weight:700;padding:3px 10px;border-radius:20px;margin-bottom:6px;font-family:Cairo,sans-serif';
    }
    // بطاقة السائق: خلفية زرقاء فاتحة
    const personCard = document.getElementById('atpPersonCard');
    if (personCard) {
      personCard.style.background = 'linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)';
      personCard.style.border = '2px solid #2563EB';
      personCard.style.borderRadius = '20px';
    }
    // تسمية فوق البطاقة
    _setAtpCardLabel('🛺 بيانات السائق', '#1a3c6e');
    // أزرار الراكب
    _styleAtpBtn('atpDoneBtn', '#2563EB', '#fff', '✅ تأكيد انتهاء الرحلة');
    _styleAtpCancelBtn('#7f1d1d', '🚫 إلغاء الطلب');
    // شريط الحالة: أزرق
    const statusTxt = req.status === 'inprogress' ? '🚀 الرحلة في الطريق!' : '⏳ السائق في الطريق إليك';
    _setAtpStatusBar('#EFF6FF', '#1a3c6e', statusTxt);
    // مقياس المسافة للسائق
    const distEl = document.getElementById('atpStatusTxt');
    if (distEl && req.status !== 'inprogress') {
      distEl.textContent = '⏳ جارٍ تحديد موقع السائق...';
      distEl.style.color = '#2563EB';
    }
  }
}

// مساعد: إنشاء شارة الدور إذا لم تكن موجودة
function _createAtpRoleBadge(parentEl) {
  if (!parentEl) return null;
  const existing = document.getElementById('atpRoleBadge');
  if (existing) return existing;
  const badge = document.createElement('div');
  badge.id = 'atpRoleBadge';
  parentEl.insertBefore(badge, parentEl.firstChild);
  return badge;
}

// مساعد: تسمية بطاقة الشخص
function _setAtpCardLabel(text, color) {
  let label = document.getElementById('atpPersonCardLabel');
  if (!label) {
    const card = document.getElementById('atpPersonCard');
    if (!card) return;
    label = document.createElement('div');
    label.id = 'atpPersonCardLabel';
    label.style.cssText = 'font-size:11px;font-weight:800;letter-spacing:0.5px;margin-bottom:6px;font-family:Cairo,sans-serif';
    card.parentElement && card.parentElement.insertBefore(label, card);
  }
  label.textContent = text;
  label.style.color = color;
}

// مساعد: تنسيق زر
function _styleAtpBtn(id, bg, fg, label) {
  const btn = document.getElementById(id);
  if (!btn) return;
  btn.style.background = bg;
  btn.style.color = fg;
  btn.style.border = 'none';
  btn.style.borderRadius = '14px';
  btn.style.fontFamily = 'Cairo,sans-serif';
  btn.style.fontWeight = '800';
  if (label) btn.textContent = label;
}

// مساعد: تنسيق زر الإلغاء
function _styleAtpCancelBtn(bg, label) {
  const btn = document.getElementById('atpCancelBtn');
  if (!btn) return;
  btn.style.background = bg;
  btn.style.color = '#fff';
  btn.style.borderRadius = '14px';
  btn.style.fontFamily = 'Cairo,sans-serif';
  btn.style.fontWeight = '800';
  btn.textContent = label;
}

// مساعد: شريط الحالة
function _setAtpStatusBar(bg, color, text) {
  const bar = document.getElementById('atpStatusBar') || document.getElementById('atpStatusTxt');
  if (!bar) return;
  bar.style.background = bg;
  bar.style.color = color;
  bar.style.fontWeight = '700';
  bar.style.fontFamily = 'Cairo,sans-serif';
  if (text) bar.textContent = text;
}

// ══════════════════════════════════════════
// ★ v17.1: ACTIVE TRIP OVERLAY
// ══════════════════════════════════════════
export function openActiveTripOverlay(req, role) {
  S.currentAtpRole = role;
  const overlay = document.getElementById('activeTripOverlay');
  overlay.classList.remove('atp-driver', 'atp-rider');
  overlay.classList.add(role === 'driver' ? 'atp-driver' : 'atp-rider');
  overlay.classList.add('show');
  if (req._fbKey) { S.activeReqFbKey = req._fbKey; S.activeFbKey = req._fbKey; }

  // ══════════════════════════════════════════
  // ★ v29: VISUAL IDENTITY — تمييز بصري كامل بين السائق والراكب
  // ══════════════════════════════════════════
  _applyAtpVisualIdentity(overlay, role, req);

  document.getElementById('atpHeaderSub').textContent = `${req.from} ← ${req.to}`;
  document.getElementById('atpDist').textContent  = req.osrmDist || req.dist || '—';
  document.getElementById('atpETA').textContent   = req.osrmDuration || '—';
  document.getElementById('atpPrice').textContent = req.price || '—';

  if (role === 'driver') {
    // ★ واجهة السائق: تركيز على الراكب
    document.getElementById('atpPersonName').textContent = req.name || 'الراكب';
    document.getElementById('atpPersonSub').textContent  = req.phone || '';
    const vEl = document.getElementById('atpPersonVehicle');
    vEl.textContent = vNames[req.vehicle] || ''; vEl.style.display = 'inline-block';
    document.getElementById('atpPersonAvatar').innerHTML = '👤';
    document.getElementById('atpCallBtn').href = req.phone ? `tel:${req.phone}` : '#';
    document.getElementById('atpDoneBtn').style.display   = 'flex';
    document.getElementById('atpStartBtn').style.display  = 'flex';
    document.getElementById('atpCancelBtn').textContent   = '❌ إلغاء الرحلة';
    document.getElementById('atpPersonCard').setAttribute('data-role', 'driver');
  } else {
    // ★ واجهة الراكب: تركيز على السائق
    document.getElementById('atpPersonName').textContent = req.driverName || 'السائق';
    document.getElementById('atpPersonSub').textContent  = req.driverPhone || 'جاري الاتصال...';
    document.getElementById('atpPersonVehicle').style.display = 'none';
    const avatarEl = document.getElementById('atpPersonAvatar');
    avatarEl.innerHTML = req.driverPhoto
      ? `<img src="${req.driverPhoto}" style="width:100%;height:100%;object-fit:cover;border-radius:50%"/>`
      : '🛺';
    const callBtn = document.getElementById('atpCallBtn');
    callBtn.href  = req.driverPhone ? `tel:${req.driverPhone}` : '#';
    callBtn.style.opacity = req.driverPhone ? '1' : '0.4';
    // للراكب: إظهار زر "تم التنفيذ" فقط بعد بدء الرحلة (inprogress)
    const atpDoneBtn = document.getElementById('atpDoneBtn');
    const atpStartBtn = document.getElementById('atpStartBtn');
    if (req.status === 'inprogress') {
      atpDoneBtn.style.display = 'flex';
      atpDoneBtn.setAttribute('onclick', 'atpRiderDoneAction()');
      atpStartBtn.style.display = 'none';
    } else {
      atpDoneBtn.style.display = 'none';
      atpStartBtn.style.display = 'none';
    }
    document.getElementById('atpCancelBtn').textContent  = '❌ إلغاء الطلب';
    document.getElementById('atpPersonCard').setAttribute('data-role', 'rider');
  }
  showChatFab();
  const chatTitleEl = document.getElementById('chatHeaderTitle');
  const chatSubEl   = document.getElementById('chatHeaderSub');
  if (role === 'driver') {
    if (chatTitleEl) chatTitleEl.textContent = 'الدردشة مع الراكب';
    if (chatSubEl)   chatSubEl.textContent   = `رحلة مع ${req.name || 'الراكب'}`;
    if (!S.chatReqKey && req._fbKey) {
      S.chatReqKey = req._fbKey; S.chatRole = 'driver';
      subscribeChat(req._fbKey);
    }
  } else {
    if (chatTitleEl) chatTitleEl.textContent = 'الدردشة مع السائق';
    if (chatSubEl)   chatSubEl.textContent   = `رحلة مع ${req.driverName || 'السائق'}`;
  }

  // ★ v20: تنظيف شامل قبل إعادة البناء
  if (S.activeTripMap) {
    [S.atpDriverMarker, S.atpRiderMarker, S.atpFromMarker, S.atpToMarker, S.atpRouteLine].forEach(l => {
      if (l) try { S.activeTripMap.removeLayer(l); } catch(e) {}
    });
    try { S.activeTripMap.remove(); } catch(e) {}
    S.activeTripMap = S.atpDriverMarker = S.atpRiderMarker = S.atpFromMarker = S.atpToMarker = S.atpRouteLine = null;
    if (S.riderWatchId !== null) { navigator.geolocation.clearWatch(S.riderWatchId); S.riderWatchId = null; }
  }
  const atpMapEl = document.getElementById('activeTripMap');
  if (atpMapEl) { atpMapEl.innerHTML = ''; atpMapEl.removeAttribute('data-leaflet'); atpMapEl.className = ''; }

  setTimeout(() => {
    const isManual = !req.fromLat || !req.fromLng || !req.toLat || !req.toLng;
    if (isManual) {
      initManualModeMap(req, role, (r) => {
        if (r === 'rider') _startRiderGpsWatch(true);
        else _startDriverGpsWatch();
      });
    } else {
      initActiveTripMap(req, role);
      if (role === 'rider') _startRiderGpsWatch();
      if (S.activeTripMap) S.activeTripMap.invalidateSize();
    }
  }, 250);

  if (req._fbKey) _subscribeToLiveLocations(req._fbKey, role);
}
window.openActiveTripOverlay = openActiveTripOverlay;

window.closeActiveTripOverlay = function() {
  document.getElementById('activeTripOverlay').classList.remove('show');
  S.inlineChatOpen = false;
  const panel = document.getElementById('atpChatPanel');
  if (panel) panel.classList.remove('open');
  if (S._liveLocUnsub) { S._liveLocUnsub(); S._liveLocUnsub = null; }
  if (S.riderWatchId !== null) { navigator.geolocation.clearWatch(S.riderWatchId); S.riderWatchId = null; }
  if (S.activeTripMap) {
    [S.atpDriverMarker, S.atpRiderMarker, S.atpFromMarker, S.atpToMarker, S.atpRouteLine].forEach(l => {
      if (l) try { S.activeTripMap.removeLayer(l); } catch(e) {}
    });
    try { S.activeTripMap.remove(); } catch(e) {}
    S.activeTripMap = S.atpDriverMarker = S.atpRiderMarker = S.atpFromMarker = S.atpToMarker = S.atpRouteLine = null;
  }
  S.currentAtpRole = null;
  // ★ إعادة التركيز على تبويب الطلبات الواردة بعد إغلاق الرحلة النشطة
  if (S.activeTab === 'driver') window.switchDriverTab('requests');
};

// ★ v27: listener مباشر لتحديثات المواقع
function _subscribeToLiveLocations(fbKey, role) {
  if (S._liveLocUnsub) { S._liveLocUnsub(); S._liveLocUnsub = null; }
  const reqRef = ref(db, 'requests/' + fbKey);
  S._liveLocUnsub = onValue(reqRef, snap => {
    const data = snap.val();
    if (!data) return;
    if (role === 'driver' && data.riderLoc) _updateRiderMarker(data.riderLoc.lat, data.riderLoc.lng);
    if (role === 'rider'  && data.driverLoc) {
      if (S.activeTripMap) {
        if (!S.atpDriverMarker) {
          S.atpDriverMarker = L.marker([data.driverLoc.lat, data.driverLoc.lng], { icon: driverIcon })
            .addTo(S.activeTripMap)
            .bindTooltip('السائق', { direction:'top', permanent:false });
        } else {
          smoothMoveMarker(S.atpDriverMarker, data.driverLoc.lat, data.driverLoc.lng);
        }
        const cachedReq = S.requests.find(r => r._fbKey === fbKey);
        if (cachedReq && cachedReq.fromLat) {
          const d = Math.round(haversine(data.driverLoc.lat, data.driverLoc.lng, cachedReq.fromLat, cachedReq.fromLng) * 10) / 10;
          const el = document.getElementById('atpStatusTxt');
          if (el) el.textContent = d < 0.05 ? '✅ السائق وصل!' : `🛺 السائق على بُعد ${d} كم`;
        }
        if (S.atpRiderMarker) {
          try {
            S.activeTripMap.fitBounds([
              S.atpDriverMarker.getLatLng(), S.atpRiderMarker.getLatLng()
            ], { padding:[50,50], maxZoom:17, animate:true });
          } catch(e) {}
        }
      }
    }
    if (data.status === 'inprogress') {
      const startBtn = document.getElementById('atpStartBtn');
      if (startBtn) startBtn.style.display = 'none';
      const doneBtn = document.getElementById('atpDoneBtn');
      if (doneBtn) {
        doneBtn.style.display = 'flex';
        if (role === 'driver') {
          doneBtn.setAttribute('onclick', 'atpDoneAction()');
        } else {
          doneBtn.setAttribute('onclick', 'atpRiderDoneAction()');
        }
      }
    }
    if (data.status === 'cancelled_by_driver' && role === 'rider') {
      if (S._liveLocUnsub) { S._liveLocUnsub(); S._liveLocUnsub = null; }
      window.closeActiveTripOverlay(); closeChat(); hideChatFab();
      clearRiderSession(); S.activeReqId = null; S.activeFbKey = null;
      _showCancelledByDriverAlert(data);
    }
    if (data.status === 'cancelled_by_rider' && role === 'driver') {
      if (S._liveLocUnsub) { S._liveLocUnsub(); S._liveLocUnsub = null; }
      S.activeReqFbKey = null; S.activeFbKey = null;
      window.closeActiveTripOverlay(); closeChat(); hideChatFab(); clearDriverSession();
      if (S.driverWatchId !== null) { navigator.geolocation.clearWatch(S.driverWatchId); S.driverWatchId = null; }
      _showCancelledByRiderAlert(data);
      sendBrowserNotification('🚫 الراكب ألغى الرحلة',
        (data.name||'الراكب') + ' ألغى الرحلة من ' + (data.from||''), 'rider-cancel');
    }
  });
}

// ══════════════════════════════════════════
// LIVE TRACK OVERLAY
// ══════════════════════════════════════════
export function openLiveTrack(req) {
  document.getElementById('liveTrackOverlay').classList.add('show');
  document.getElementById('ltoDriverName').textContent = req.driverName || 'السائق';
  const phone = req.driverPhone || '';
  document.getElementById('ltoDriverPhone').textContent = phone || 'رقم الهاتف غير متاح';
  const callBtn = document.getElementById('ltoCallBtn');
  callBtn.href = phone ? `tel:${phone}` : '#';
  callBtn.style.pointerEvents = phone ? 'auto' : 'none';
  callBtn.style.opacity = phone ? '1' : '0.5';
  if (S.osrmDist !== null) {
    document.getElementById('ltoDistVal').textContent = S.osrmDist;
    document.getElementById('ltoTimeVal').textContent = S.osrmDuration || '—';
  } else {
    const d = req.fromLat ? Math.round(haversine(req.fromLat,req.fromLng,req.toLat,req.toLng)*10)/10 : '—';
    document.getElementById('ltoDistVal').textContent = d;
    document.getElementById('ltoTimeVal').textContent = '—';
  }
  setTimeout(() => initLiveTrackMap(req), 200);
  showChatFab();
  if (req._fbKey) {
    S.chatReqKey = req._fbKey; S.chatRole = 'rider';
    subscribeChat(req._fbKey);
  }
}
window.closeLiveTrack = function() {
  document.getElementById('liveTrackOverlay').classList.remove('show');
};
export function closeLiveTrack() { window.closeLiveTrack(); }

// ══════════════════════════════════════════
// DRIVER ACTIONS
// ══════════════════════════════════════════
window.acceptReq = async function(id) {
  const req = S.requests.find(r => r.id == id);
  if (!req || !req._fbKey) return;
  if (S.activeReqFbKey) { showToast('⚠️ لديك رحلة نشطة بالفعل'); return; }
  // ★ فحص الحد الأقصى للمديونية
  if (isDriverBlocked()) {
    showToast('🚫 لديك رصيد مستحق يجب تسويته أولاً — تواصل مع المشرف');
    return;
  }
  document.getElementById('acceptLoader').classList.add('show');
  if (S.driverWatchId !== null) { navigator.geolocation.clearWatch(S.driverWatchId); S.driverWatchId = null; }
  const driverName  = S.currentDriverData ? S.currentDriverData.name  : 'السائق';
  const driverPhone = S.currentDriverData ? S.currentDriverData.phone : '';
  const driverPhoto = S.currentDriverData ? (S.currentDriverData.photoURL || '') : '';
  const driverUid   = S.currentUser ? S.currentUser.uid : null;
  let success = false;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await update(ref(db, 'requests/' + req._fbKey), {
        status: 'accepted', driverName, driverPhone, driverPhoto,
        driverUid, acceptedByUid: driverUid, acceptedAt: Date.now()
      });
      success = true; break;
    } catch(e) {
      console.warn(`acceptReq attempt ${attempt} failed:`, e);
      if (attempt < 3) await new Promise(r => setTimeout(r, 800 * attempt));
    }
  }
  document.getElementById('acceptLoader').classList.remove('show');
  if (!success) { showToast('❌ فشل قبول الطلب بعد 3 محاولات — تأكد من الاتصال وحاول مرة أخرى'); return; }
  S.activeReqFbKey = req._fbKey; S.activeFbKey = req._fbKey;
  saveDriverSession(req._fbKey);
  openActiveTripOverlay(req, 'driver');
  S.chatReqKey = req._fbKey; S.chatRole = 'driver';
  subscribeChat(req._fbKey);
  _startDriverGpsWatch();
  trackEvent('accept_ride', { vehicle: req.vehicle });
};

window.rejectReq = function(id) { _updateFbStatus(id, 'rejected', '❌ تم رفض الطلب'); };

window.doneReq = async function(id) {
  if (S.driverWatchId !== null) { navigator.geolocation.clearWatch(S.driverWatchId); S.driverWatchId = null; }
  S.activeReqFbKey = null;
  clearDriverSession();
  // ★ نظام المحفظة: حساب وإضافة العمولة عند انتهاء الرحلة
  const req = S.requests.find(r => r.id == id);
  if (req && S.currentUser) {
    const fare = parseFloat(req.driverOffer || req.price || 0);
    await addOwedBalance(S.currentUser.uid, fare);
  }
  _updateFbStatus(id, 'done', '🏁 تم تنفيذ الرحلة بنجاح');
  trackEvent('trip_completed');
  window.closeActiveTripOverlay();
  hideChatFab();
  if (S.chatUnsubscribe) { S.chatUnsubscribe(); S.chatUnsubscribe = null; }
  S.chatReqKey = null; S.chatRole = null;
  showToast('✅ انتقلت الرحلة لسجل رحلاتك!');
};
window.atpDoneAction = function() {
  const req = S.requests.find(r => r._fbKey === S.activeReqFbKey);
  if (req) window.doneReq(req.id);
};
window.atpCancelAction = function() {
  if (!confirm('هل تريد إلغاء الرحلة؟')) return;
  const role  = S.currentAtpRole || (S.activeReqFbKey && !S.activeReqId ? 'driver' : 'rider');
  const fbKey = S.activeReqFbKey || S.activeFbKey;
  _unsubscribeActiveReq();
  if (fbKey) {
    update(ref(db, 'requests/' + fbKey), {
      status: role === 'driver' ? 'cancelled_by_driver' : 'cancelled_by_rider',
      cancelledAt: Date.now()
    });
  }
  if (S.driverWatchId !== null) { navigator.geolocation.clearWatch(S.driverWatchId); S.driverWatchId = null; }
  if (S.riderWatchId  !== null) { navigator.geolocation.clearWatch(S.riderWatchId);  S.riderWatchId  = null; }
  S.activeReqFbKey = S.activeReqId = S.activeFbKey = S.currentAtpRole = null;
  clearRiderSession(); clearDriverSession();
  S.chatReqKey = null; S.chatRole = null;
  window.closeActiveTripOverlay(); closeChat(); hideChatFab();
  if (role === 'rider') resetRiderForm();
  showToast(role === 'driver' ? '🚫 تم إلغاء الرحلة' : '🚫 تم إلغاء الطلب');
};
window.atpStartAction = function() {
  if (!S.activeReqFbKey) return;
  update(ref(db, 'requests/' + S.activeReqFbKey), { status: 'inprogress', startedAt: Date.now() })
    .then(() => {
      document.getElementById('atpStartBtn').style.display = 'none';
      document.getElementById('atpDoneBtn').style.display  = 'flex';
      document.getElementById('atpStatusTxt').textContent  = '🚀 الرحلة بدأت!';
      showToast('🚀 تم بدء الرحلة!');
      trackEvent('trip_started');
    });
};

// ★ دالة خاصة بالراكب لتأكيد انتهاء الرحلة (يضيف المستحقات للسائق ويُحدّث الحالة)
window.atpRiderDoneAction = async function() {
  const fbKey = S.activeReqFbKey || S.activeFbKey;
  if (!fbKey) { showToast('⚠️ لا توجد رحلة نشطة'); return; }
  const req = S.requests.find(r => r._fbKey === fbKey);
  if (!req) { showToast('⚠️ بيانات الرحلة غير متاحة'); return; }
  if (req.status !== 'inprogress') { showToast('⚠️ لا يمكنك تأكيد الانتهاء قبل بدء الرحلة'); return; }
  if (!confirm('هل تريد تأكيد انتهاء الرحلة؟')) return;
  const driverUid = req.driverUid || req.acceptedByUid || null;
  const fare = parseFloat(req.driverOffer || req.price || 0) || 0;
  try {
    await update(ref(db, 'requests/' + fbKey), { status: 'done', doneBy: 'rider', doneAt: Date.now() });
    if (driverUid) await addOwedBalance(driverUid, fare);
    showToast('✅ تم تأكيد انتهاء الرحلة');
    if (S.chatUnsubscribe) { S.chatUnsubscribe(); S.chatUnsubscribe = null; }
    S.chatReqKey = null; S.chatRole = null;
    clearRiderSession(); hideChatFab();
    closeActiveTripOverlay();
  } catch (e) {
    console.error('atpRiderDoneAction error', e);
    showToast('❌ فشل تأكيد الانتهاء — حاول مرة أخرى');
  }
};
window.sendBid = function(id) {
  const input = document.getElementById('bidInput_' + id);
  if (!input) return;
  const offer = parseFloat(input.value);
  if (!offer || offer < 1) { showToast('⚠️ ادخل عرض سعر صحيح'); return; }
  const req        = S.requests.find(r => r.id == id);
  const driverName = S.currentDriverData ? S.currentDriverData.name : 'السائق';
  const driverPhone= S.currentDriverData ? S.currentDriverData.phone : '';
  const driverUid  = S.currentUser ? S.currentUser.uid : null;
  if (req && req._fbKey) {
    update(ref(db, 'requests/' + req._fbKey), {
      driverOffer: offer, status: 'bidding', driverName, driverPhone,
      driverUid, acceptedByUid: driverUid
    }).then(() => showToast('✅ تم إرسال عرض ' + offer + ' جنيه للراكب'));
  }
};
function _updateFbStatus(id, status, msg) {
  const req = S.requests.find(r => r.id == id);
  if (req && req._fbKey) update(ref(db, 'requests/' + req._fbKey), { status }).then(() => showToast(msg));
}
window.reopenActiveTripOverlay = function() {
  const myUid = S.currentUser ? S.currentUser.uid : null;
  const myActive = S.requests.find(r =>
    r.status === 'accepted' && (r.driverUid === myUid || r.acceptedByUid === myUid)
  );
  if (myActive) {
    // ★ تحديد الدور الصحيح: 
    // - إذا كان myUid === uid فأنت الراكب
    // - إذا كان myUid === driverUid/acceptedByUid فأنت السائق
    // - وإلا فأنت الراكب
    const myRole = (myActive.driverUid === myUid || myActive.acceptedByUid === myUid) ? 'driver' : 'rider';
    openActiveTripOverlay(myActive, myRole);
  }
};

// ══════════════════════════════════════════
// CHAT FUNCTIONS
// ══════════════════════════════════════════
export function subscribeChat(reqKey) {
  if (!reqKey) { console.warn('subscribeChat: reqKey فارغ'); return; }
  if (S.chatUnsubscribe) { S.chatUnsubscribe(); S.chatUnsubscribe = null; }
  S.chatReqKey = reqKey;
  S.lastChatMsgCount = -1;
  const msgsRef = ref(db, `requests/${reqKey}/messages`);
  S.chatUnsubscribe = onValue(msgsRef, snap => {
    const data = snap.val();
    const msgs = data ? Object.values(data) : [];
    msgs.sort((a, b) => a.ts - b.ts);
    _renderChatMessages(msgs);
    renderInlineChat(msgs);
    if (S.lastChatMsgCount === -1) { S.lastChatMsgCount = msgs.length; return; }
    if (msgs.length > S.lastChatMsgCount) {
      const newCount   = msgs.length - S.lastChatMsgCount;
      const chatOpen   = document.getElementById('chatOverlay').classList.contains('show');
      const inlineOpen = S.inlineChatOpen;
      if (!chatOpen && !inlineOpen) {
        S.chatUnreadCount += newCount;
        const fabBadge = document.getElementById('chatFabBadge');
        if (fabBadge) { fabBadge.textContent = S.chatUnreadCount; fabBadge.classList.add('show'); }
        const dot = document.getElementById('atpChatUnreadDot');
        if (dot) { dot.textContent = S.chatUnreadCount; dot.classList.add('show'); }
        const toggleBtn = document.getElementById('atpChatToggleBtn');
        if (toggleBtn) toggleBtn.classList.add('has-unread');
        const atpBadge = document.getElementById('atpChatBadge');
        if (atpBadge) { atpBadge.textContent = S.chatUnreadCount; atpBadge.style.display = 'flex'; }
        playNotifSound();
        const lastMsg = msgs[msgs.length - 1];
        if (lastMsg && lastMsg.senderRole !== S.chatRole) {
          _showChatNotifPopup(lastMsg.senderName || 'رسالة جديدة', lastMsg.text);
        }
      }
    }
    S.lastChatMsgCount = msgs.length;
  });
}
window.subscribeChat = subscribeChat;

function _renderChatMessages(msgs) {
  const container = document.getElementById('chatMessages');
  if (!container) return;
  if (!msgs.length) {
    container.innerHTML = `<div class="chat-empty"><i class="ti ti-message-off"></i>لا توجد رسائل بعد — ابدأ المحادثة!</div>`;
    return;
  }
  const myId   = S.currentUser ? S.currentUser.uid : null;
  const myRole = S.chatRole || (S.currentUser ? 'driver' : 'rider');
  container.innerHTML = msgs.map(msg => {
    const isMine = (myId && msg.senderId === myId)
      || (!myId && msg.senderRole === myRole)
      || (myId && !msg.senderId && msg.senderRole === myRole);
    const timeStr = msg.ts ? new Date(msg.ts).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'}) : '';
    return `<div class="chat-bubble-wrap ${isMine?'mine':'theirs'}">
      ${!isMine ? `<div class="chat-sender">${escapeHtml(msg.senderName||'المرسل')}</div>` : ''}
      <div class="chat-bubble">${escapeHtml(msg.text)}</div>
      <div class="chat-time">${timeStr}</div>
    </div>`;
  }).join('');
  const c = document.getElementById('chatMessages');
  if (c) c.scrollTop = c.scrollHeight;
}

function renderInlineChat(msgs) {
  const container = document.getElementById('atpInlineMessages');
  if (!container) return;
  if (!msgs.length) {
    container.innerHTML = `<div style="text-align:center;color:#aaa;font-size:12px;padding:20px 0">
      <i class="ti ti-message-off" style="font-size:22px;display:block;margin-bottom:6px"></i>لا توجد رسائل بعد</div>`;
    return;
  }
  const myId   = S.currentUser ? S.currentUser.uid : null;
  const myRole = S.chatRole || (S.currentUser ? 'driver' : 'rider');
  container.innerHTML = msgs.map(msg => {
    const isMine = (myId && msg.senderId === myId)
      || (!myId && msg.senderRole === myRole)
      || (myId && !msg.senderId && msg.senderRole === myRole);
    const timeStr = msg.ts ? new Date(msg.ts).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'}) : '';
    return `<div class="chat-bubble-wrap ${isMine?'mine':'theirs'}">
      ${!isMine ? `<div class="chat-sender">${escapeHtml(msg.senderName||'المرسل')}</div>` : ''}
      <div class="chat-bubble">${escapeHtml(msg.text)}</div>
      <div class="chat-time">${timeStr}</div>
    </div>`;
  }).join('');
  container.scrollTop = container.scrollHeight;
}

window.openChat = function() {
  document.getElementById('chatOverlay').classList.add('show');
  S.chatUnreadCount = 0; S.lastChatMsgCount = 0;
  const fabBadge = document.getElementById('chatFabBadge');
  if (fabBadge) { fabBadge.classList.remove('show'); fabBadge.textContent = '0'; }
  const atpBadge = document.getElementById('atpChatBadge');
  if (atpBadge) { atpBadge.style.display = 'none'; atpBadge.textContent = '0'; }
  const dot = document.getElementById('atpChatUnreadDot');
  if (dot) { dot.classList.remove('show'); dot.textContent = '0'; }
  const toggleBtn = document.getElementById('atpChatToggleBtn');
  if (toggleBtn) toggleBtn.classList.remove('has-unread');
  setTimeout(() => { const c = document.getElementById('chatMessages'); if (c) c.scrollTop = c.scrollHeight; }, 100);
};
window.closeChat = function() { document.getElementById('chatOverlay').classList.remove('show'); };
export function closeChat() { window.closeChat(); }
export function showChatFab() { document.getElementById('chatFab').classList.add('visible'); }
export function hideChatFab() { document.getElementById('chatFab').classList.remove('visible'); }
window.showChatFab = showChatFab; window.hideChatFab = hideChatFab;

window.sendChatMsg = async function() {
  const input = document.getElementById('chatInput');
  const text  = (input.value || '').trim();
  if (!text) return;
  if (!S.chatReqKey) { showToast('⚠️ لا توجد رحلة نشطة'); return; }
  input.value = ''; input.style.height = 'auto';
  let senderId, senderName;
  if (S.currentUser) {
    senderId   = S.currentUser.uid;
    senderName = (S.currentDriverData && S.currentDriverData.name) || S.currentUser.displayName || 'السائق';
  } else {
    const session = loadRiderSession();
    const phone = (document.getElementById('rPhone')||{}).value || (session&&session.riderPhone) || '';
    senderName  = (document.getElementById('rName') ||{}).value || (session&&session.riderName)  || 'الراكب';
    senderId    = 'rider_' + (phone || (session&&session.riderId) || Date.now());
  }
  const role = S.chatRole || (S.currentUser ? 'driver' : 'rider');
  try {
    await push(ref(db, `requests/${S.chatReqKey}/messages`), {
      text, senderId, senderName, senderRole: role, role, ts: Date.now()
    });
  } catch(e) {
    showToast('⚠️ فشل إرسال الرسالة — تحقق من الاتصال');
    input.value = text;
  }
};
window.autoResizeChat = function(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 100) + 'px';
};
window.toggleInlineChat = function() {
  S.inlineChatOpen = !S.inlineChatOpen;
  const panel = document.getElementById('atpChatPanel');
  if (!panel) return;
  panel.classList.toggle('open', S.inlineChatOpen);
  if (S.inlineChatOpen) {
    S.chatUnreadCount = 0;
    const dot = document.getElementById('atpChatUnreadDot');
    if (dot) { dot.classList.remove('show'); dot.textContent = '0'; }
    const toggleBtn = document.getElementById('atpChatToggleBtn');
    if (toggleBtn) toggleBtn.classList.remove('has-unread');
    const fabBadge = document.getElementById('chatFabBadge');
    if (fabBadge) { fabBadge.classList.remove('show'); fabBadge.textContent = '0'; }
    setTimeout(() => {
      const msgs = document.getElementById('atpInlineMessages');
      if (msgs) msgs.scrollTop = msgs.scrollHeight;
      const inp = document.getElementById('atpInlineInput');
      if (inp) inp.focus();
    }, 350);
  }
};
window.sendInlineChatMsg = async function() {
  const input = document.getElementById('atpInlineInput');
  const text  = (input.value || '').trim();
  if (!text || !S.chatReqKey) return;
  input.value = ''; input.style.height = 'auto';
  let senderId, senderName, senderRole;
  if (S.currentUser) {
    senderId   = S.currentUser.uid;
    senderName = (S.currentDriverData && S.currentDriverData.name) || S.currentUser.email || 'السائق';
    senderRole = 'driver';
  } else {
    const session = loadRiderSession();
    const phone   = (document.getElementById('rPhone')||{}).value || (session&&session.riderPhone) || '';
    senderName    = (document.getElementById('rName') ||{}).value || (session&&session.riderName)  || 'الراكب';
    senderId      = 'rider_' + (phone || Date.now());
    senderRole    = 'rider';
  }
  await push(ref(db, `requests/${S.chatReqKey}/messages`), {
    text, senderId, senderName, senderRole, ts: Date.now()
  });
};

function _showChatNotifPopup(senderName, msgText) {
  const popup    = document.getElementById('chatNotifPopup');
  const progress = document.getElementById('chatNotifProgress');
  if (!popup) return;
  document.getElementById('chatNotifSender').textContent = senderName;
  document.getElementById('chatNotifMsg').textContent    = msgText;
  if (progress) { progress.style.animation = 'none'; void progress.offsetWidth; progress.style.animation = 'notifProgress 6s linear forwards'; }
  popup.style.display = 'block';
  clearTimeout(S.chatNotifTimer);
  S.chatNotifTimer = setTimeout(() => window.closeChatNotif(), 6000);
  const atpOpen = document.getElementById('activeTripOverlay').classList.contains('show');
  if (atpOpen && !S.inlineChatOpen) {
    setTimeout(() => { if (!S.inlineChatOpen) window.toggleInlineChat(); }, 800);
  }
}
window.closeChatNotif = function() {
  const popup = document.getElementById('chatNotifPopup');
  if (popup) popup.style.display = 'none';
};

// ══════════════════════════════════════════
// AUTH MODAL
// ══════════════════════════════════════════
window.openAuthModal = function(purpose) {
  S.authPurpose = purpose || null;
  document.getElementById('authModal').classList.add('show');
  document.getElementById('authErr').classList.remove('show');
};
window.closeAuthModal = function() { document.getElementById('authModal').classList.remove('show'); };
window.switchAuthTab  = function(tab) {
  document.querySelectorAll('.auth-tab').forEach((t,i) =>
    t.classList.toggle('active', (tab==='login'&&i===0)||(tab==='register'&&i===1)));
  document.getElementById('loginForm').classList.toggle('active', tab==='login');
  document.getElementById('registerForm').classList.toggle('active', tab==='register');
  document.getElementById('authErr').classList.remove('show');
};
function _showAuthErr(msg) {
  const el = document.getElementById('authErr');
  el.textContent = msg; el.classList.add('show');
}
function _getAuthError(code) {
  const map = {
    'auth/user-not-found':      'البريد الإلكتروني غير مسجل',
    'auth/wrong-password':      'كلمة المرور غير صحيحة',
    'auth/email-already-in-use':'البريد الإلكتروني مستخدم بالفعل',
    'auth/invalid-email':       'بريد إلكتروني غير صالح',
    'auth/weak-password':       'كلمة المرور ضعيفة جداً',
    'auth/too-many-requests':   'محاولات كثيرة — انتظر قليلاً',
    'auth/invalid-credential':  'البريد أو كلمة المرور غير صحيحة'
  };
  return map[code] || 'حدث خطأ — حاول مرة أخرى';
}
window.doLogin = async function() {
  const email = document.getElementById('loginEmail').value.trim();
  const pass  = document.getElementById('loginPass').value;
  if (!email || !pass) { _showAuthErr('يرجى إدخال البريد وكلمة المرور'); return; }
  try {
    await signInWithEmailAndPassword(auth, email, pass);
    window.closeAuthModal();
    showToast('✅ أهلاً بك في وردان رايد!');
    trackEvent('login', { method: 'email' });
    const _savedMode = localStorage.getItem('wrdnAppMode');
    if (S.authPurpose === 'driver') window.switchMain('driver');
    else if (_savedMode) _applyAppMode(_savedMode);
  } catch(e) { _showAuthErr(_getAuthError(e.code)); }
};
window.doRegister = async function() {
  const name  = document.getElementById('regName').value.trim();
  const phone = document.getElementById('regPhone').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const pass  = document.getElementById('regPass').value;
  if (!name||!phone||!email||!pass) { _showAuthErr('يرجى ملء جميع الحقول'); return; }
  if (pass.length < 6) { _showAuthErr('كلمة المرور يجب أن تكون 6 أحرف على الأقل'); return; }
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    const uid  = cred.user.uid;
    await set(ref(db, 'drivers/' + uid), {
      uid, name, phone, email, photoURL:'', totalStars:0, ratingCount:0,
      isOnline:false, isApproved:true, fcmToken:'', createdAt: Date.now()
    });
    window.closeAuthModal();
    showToast('🎉 تم إنشاء حسابك! يمكنك الآن استخدام حساب السائق');
    trackEvent('sign_up', { method: 'email' });
    if (S.authPurpose === 'driver') window.switchMain('driver');
  } catch(e) { _showAuthErr(_getAuthError(e.code)); }
};
window.doLogout = async function() {
  if (S.currentUser) await update(ref(db,'drivers/'+S.currentUser.uid), { isOnline:false });
  await signOut(auth);
  window.closeProfileModal(); closeChat(); hideChatFab();
  showToast('تم تسجيل الخروج');
  window.switchMain('rider');
};

// ══════════════════════════════════════════
// DRIVER PROFILE CARD
// ══════════════════════════════════════════
export function renderProfileCard() {
  const card = document.getElementById('driverProfileCard');
  if (!S.currentUser) { card.style.display='none'; return; }
  card.style.display = 'flex';
  const d   = S.currentDriverData || {};
  document.getElementById('driverProfileName').textContent  = d.name || S.currentUser.email || 'السائق';
  document.getElementById('driverProfilePhone').textContent = d.phone || '';
  const avg   = d.ratingCount > 0 ? (d.totalStars / d.ratingCount).toFixed(1) : null;
  const stars = avg ? '★'.repeat(Math.round(avg))+'☆'.repeat(5-Math.round(avg)) : '☆☆☆☆☆';
  document.getElementById('driverProfileRating').innerHTML =
    `<span class="stars">${stars}</span>
     <span class="rating-val">${avg ? avg+' / 5 ('+d.ratingCount+' تقييم)' : 'لا يوجد تقييم بعد'}</span>`;
  const wrap = document.getElementById('driverAvatarWrap');
  if (d.photoURL) {
    wrap.innerHTML = `<img src="${d.photoURL}" class="profile-avatar" alt="صورة السائق"/>`;
  } else {
    wrap.innerHTML = `<div class="profile-avatar-placeholder"><i class="ti ti-user"></i></div>`;
  }
  const isOnline = d.isOnline || false;
  const btn = document.getElementById('driverStatusBtn');
  btn.className = 'profile-status ' + (isOnline ? 'status-online' : 'status-offline');
  btn.innerHTML = `<i class="ti ti-circle${isOnline?'-filled':''}"></i> <span>${isOnline?'متاح الآن 🟢':'غير متاح'}</span>`;
}
window.toggleDriverStatus = async function() {
  if (!S.currentUser) return;
  const isOnline = !(S.currentDriverData && S.currentDriverData.isOnline);
  await update(ref(db,'drivers/'+S.currentUser.uid), { isOnline });
  showToast(isOnline ? '🟢 أنت الآن متاح للطلبات' : '🔴 تم تعيينك كغير متاح');
};

// ══════════════════════════════════════════
// PROFILE EDIT MODAL
// ══════════════════════════════════════════
window.openProfileModal = function() {
  const d = S.currentDriverData || {};
  document.getElementById('editName').value  = d.name  || '';
  document.getElementById('editPhone').value = d.phone || '';
  const prev = document.getElementById('editAvatarPreview');
  if (d.photoURL) prev.outerHTML = `<img id="editAvatarPreview" src="${d.photoURL}" class="avatar-preview"/>`;
  S.avatarFileData = null;
  document.getElementById('profileModal').classList.add('show');
};
window.closeProfileModal = function() { document.getElementById('profileModal').classList.remove('show'); };
window.previewAvatar = function(e) {
  const file = e.target.files[0]; if (!file) return;
  S.avatarFileData = file;
  const reader = new FileReader();
  reader.onload = ev => {
    const prev = document.getElementById('editAvatarPreview');
    prev.outerHTML = `<img id="editAvatarPreview" src="${ev.target.result}" class="avatar-preview"/>`;
  };
  reader.readAsDataURL(file);
};
window.saveProfile = async function() {
  if (!S.currentUser) { showToast('⚠️ يجب تسجيل الدخول أولاً'); return; }
  const name  = document.getElementById('editName').value.trim();
  const phone = document.getElementById('editPhone').value.trim();
  if (!name || !phone) { showToast('⚠️ أدخل الاسم والهاتف'); return; }
  const saveBtn = document.querySelector('#profileModal .btn-green');
  if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '⏳ جاري الحفظ...'; }
  let photoURL = (S.currentDriverData && S.currentDriverData.photoURL) || '';
  if (S.avatarFileData) {
    try {
      photoURL = await _compressImageToBase64(S.avatarFileData, 200, 0.7);
      S.avatarFileData = null;
    } catch(e) { showToast('⚠️ لم تُحفظ الصورة — سيُحفظ الاسم والهاتف فقط'); }
  }
  try {
    await update(ref(db,'drivers/'+S.currentUser.uid), { name, phone, photoURL });
    if (!S.currentDriverData) S.currentDriverData = {};
    S.currentDriverData.name = name; S.currentDriverData.phone = phone; S.currentDriverData.photoURL = photoURL;
    _updateUserChip(S.currentDriverData);
    showToast('✅ تم حفظ الملف الشخصي بنجاح');
    window.closeProfileModal();
  } catch(e) {
    showToast('❌ فشل الحفظ — تحقق من الاتصال وأعد المحاولة');
  } finally {
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '💾 حفظ التغييرات'; }
  }
};
function _compressImageToBase64(file, maxSize, quality) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width, h = img.height;
        if (w > maxSize || h > maxSize) {
          if (w > h) { h = Math.round(h*maxSize/w); w = maxSize; }
          else       { w = Math.round(w*maxSize/h); h = maxSize; }
        }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject; img.src = ev.target.result;
    };
    reader.onerror = reject; reader.readAsDataURL(file);
  });
}

// ══════════════════════════════════════════
// USER CHIP & ACCOUNT MENU
// ══════════════════════════════════════════
function _updateUserChip(driverData) {
  const chipName   = document.getElementById('userChipName');
  const chipAvatar = document.getElementById('userChipAvatar');
  const acctName   = document.getElementById('acctMenuName');
  const acctEmail  = document.getElementById('acctMenuEmail');
  const acctAvatar = document.getElementById('acctMenuAvatar');
  const name  = (driverData&&driverData.name)||(S.currentUser&&S.currentUser.email)||'أهلاً';
  const email = (S.currentUser&&S.currentUser.email)||'';
  const photo = driverData&&driverData.photoURL;
  if (chipName)  chipName.textContent  = name.split(' ')[0];
  if (acctName)  acctName.textContent  = name;
  if (acctEmail) acctEmail.textContent = email;
  if (photo) {
    if (chipAvatar)  chipAvatar.innerHTML  = `<img src="${photo}" style="width:100%;height:100%;object-fit:cover;border-radius:50%"/>`;
    if (acctAvatar)  acctAvatar.innerHTML  = `<img src="${photo}" style="width:100%;height:100%;object-fit:cover;border-radius:50%"/>`;
  } else {
    if (chipAvatar)  chipAvatar.textContent  = name.charAt(0) || '👤';
    if (acctAvatar)  acctAvatar.textContent  = '👤';
  }
}
window.openAccountMenu  = function() { document.getElementById('accountMenu').style.display = 'block'; };
window.closeAccountMenu = function() { document.getElementById('accountMenu').style.display = 'none';  };

// ══════════════════════════════════════════
// RATING SYSTEM
// ══════════════════════════════════════════
export function openRatingModal(req) {
  S.ratingReqId     = req._fbKey;
  S.ratingDriverUid = req.acceptedByUid || null;
  S.selectedRating  = 0;
  document.querySelectorAll('.star-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('ratingDriverName').textContent =
    req.driverName ? `كيف كانت تجربتك مع السائق ${req.driverName}؟` : 'كيف كانت تجربتك مع السائق؟';
  document.getElementById('ratingModal').classList.add('show');
}
window.openRatingModal   = openRatingModal;
window.closeRatingModal  = function() { document.getElementById('ratingModal').classList.remove('show'); };
window.setStar           = function(n) {
  S.selectedRating = n;
  document.querySelectorAll('.star-btn').forEach((b,i) => b.classList.toggle('active', i<n));
};
window.submitRating = async function() {
  if (!S.selectedRating) { showToast('⭐ اختر عدد النجوم أولاً'); return; }
  if (S.ratingReqId) await update(ref(db,'requests/'+S.ratingReqId), { rated:true });
  if (S.ratingDriverUid) {
    const driverRef = ref(db,'drivers/'+S.ratingDriverUid);
    const snap = await get(driverRef);
    if (snap.exists()) {
      const d = snap.val();
      await update(driverRef, {
        totalStars:  (d.totalStars||0) + S.selectedRating,
        ratingCount: (d.ratingCount||0) + 1
      });
    }
  }
  trackEvent('rate_driver', { stars: S.selectedRating });
  window.closeRatingModal();
  showToast('⭐ شكراً على تقييمك!');
};
window.openRatingFromBtn     = function(r) { openRatingModal(r); };
window.openLiveTrackFromCard = function(r) {
  S.activeReqId = r.id; S.activeFbKey = r._fbKey;
  S.chatReqKey  = r._fbKey; S.chatRole = 'rider';
  openLiveTrack(r);
};
window.openActiveTripFromRider = function(r) {
  S.activeReqId = r.id; S.activeFbKey = r._fbKey;
  openActiveTripOverlay(r, 'rider');
  S.chatReqKey = r._fbKey; S.chatRole = 'rider';
  showChatFab(); subscribeChat(r._fbKey);
};
window.chatFromRider = function(fbKey) {
  S.chatReqKey = fbKey; S.chatRole = 'rider';
  showChatFab(); subscribeChat(fbKey); window.openChat();
};

// ══════════════════════════════════════════
// RENDER — DRIVER LIST (Smart Diff)
// ══════════════════════════════════════════
function buildRcardHtml(r, idx, myUid, isFirst) {
  // If driver compact mode is enabled, render a simplified card
  const isNewReq = (Date.now() - (r.timestamp || r.id || 0)) < 60000;
    if (S.driverCompact) {
    const isPending  = r.status === 'pending' || r.status === 'bidding';
    const isMyActive = (r.status === 'accepted' || r.status === 'inprogress') &&
                       (r.driverUid === myUid || r.acceptedByUid === myUid);
    return `
    <div class="rcard-wrap" data-rid="${r.id}" style="position:relative;margin-bottom:8px">
      <div class="rcard compact${isMyActive ? ' rcard-mine-active' : ''}${isNewReq ? ' new-request-alert' : ''}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
          <div style="flex:1">
            <div style="font-weight:800;font-size:14px;color:var(--text);margin-bottom:4px">${r.from} → ${r.to}</div>
            <div style="font-size:13px;color:var(--muted)">${r.price} جنيه • ${vNames[r.vehicle]}</div>
            <div style="font-size:12px;color:var(--muted);margin-top:6px">وقت الطلب: ${r.time || ''}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">
            ${isPending ? `<button class="btn-sm btn-accept" onclick="acceptReq(${r.id})">قبول</button>
                         <button class="btn-sm btn-reject" onclick="rejectReq(${r.id})">رفض</button>` : ''}
            ${isMyActive ? `<button class="btn-sm btn-done" onclick="doneReq(${r.id})">تم</button>` : ''}
            ${!isPending && !isMyActive && r.phone ? `<a href="tel:${r.phone}" class="btn-sm" style="background:#185FA5;color:#fff;text-decoration:none">اتصل</a>` : ''}
          </div>
        </div>
      </div>
    </div>`;
  }
  const isPending  = r.status === 'pending' || r.status === 'bidding';
  const isMyActive = (r.status === 'accepted' || r.status === 'inprogress') &&
                     (r.driverUid === myUid || r.acceptedByUid === myUid);
  const ageText    = _timeAgo(r.id);
  const ageColor   = _reqAgeColor(r.id);
  const ageMins    = r.id ? Math.floor((Date.now() - r.id) / 60000) : 0;
  const staleWarn  = ageMins >= 15
    ? `<span style="font-size:11px;color:#c0392b;font-weight:700;background:#fdf0f0;padding:2px 6px;border-radius:6px;margin-right:4px">⚠️ قديم</span>` : '';
  let proxHtml = '';
  if (S.driverGpsPos && isPending && r.fromLat) {
    const km  = Math.round(haversine(S.driverGpsPos.lat, S.driverGpsPos.lng, r.fromLat, r.fromLng)*10)/10;
    const cls = km <= 1 ? 'near' : '';
    proxHtml  = `<span class="proximity-badge ${cls}"><i class="ti ti-navigation" style="font-size:10px"></i> ${km} كم</span>`;
  }
  const closestTag = isPending && isFirst ? '<span class="closest-tag">🆕 أحدث طلب</span>' : '';
  return `
  <div class="rcard-wrap" data-rid="${r.id}" style="position:relative;margin-bottom:10px">
    ${closestTag}
    <div class="rcard${isMyActive ? ' rcard-mine-active' : ''}${isNewReq ? ' new-request-alert' : ''}">
      <div class="sr-status-row">
        <span class="rname"><i class="ti ti-user" style="font-size:14px"></i> ${r.name}
          <span style="font-size:12px;color:#888;font-weight:600"> | ${r.phone}</span>
        </span>${statusBadge(r.status)}
      </div>
      <div class="rroute"><i class="ti ti-map-2" style="font-size:13px"></i> من: <b>${r.from}</b> ← لـ: <b>${r.to}</b></div>
      <div class="rdist"><i class="ti ti-road" style="font-size:13px"></i>
        ${proxHtml}${r.dist} كم &nbsp;|&nbsp;
        <span class="badge ${vBadge[r.vehicle]}">${vNames[r.vehicle]}</span>
        ${r.osrmDist ? '<span style="font-size:11px;color:var(--blue);font-weight:700;margin-right:4px">(OSRM ✓)</span>' : ''}
      </div>
      <div class="rprice"><i class="ti ti-coin" style="font-size:15px"></i>
        عرض الراكب: ${r.price} جنيه
        ${r.driverOffer ? `<span style="font-size:13px;color:var(--blue);font-weight:700;margin-right:8px"> | عرضك: ${r.driverOffer} جنيه</span>` : ''}
      </div>
      ${buildProfitBreakdown(r.driverOffer || r.price)}
      <div style="display:flex;align-items:center;gap:6px;margin-top:4px;margin-bottom:2px">
        ${staleWarn}
        <span style="font-size:12px;font-weight:700;color:${ageColor}"><i class="ti ti-clock" style="font-size:11px"></i> ${ageText}</span>
        <span style="font-size:11px;color:#aaa">(${r.time})</span>
      </div>
      ${isPending ? `<div class="bid-row"><label>عرض سعرك:</label>
        <input id="bidInput_${r.id}" type="number" placeholder="${r.price}" value="${r.driverOffer||r.price}" min="1" max="9999"/>
        <button class="bid-send" onclick="sendBid(${r.id})"><i class="ti ti-send" style="font-size:13px"></i> إرسال</button>
      </div>` : ''}
      <div class="rmeta">
        ${isPending ? `
          <button class="btn-sm btn-accept" onclick="acceptReq(${r.id})"><i class="ti ti-check"></i> قبول مباشر</button>
          <button class="btn-sm btn-reject" onclick="rejectReq(${r.id})"><i class="ti ti-x"></i> رفض</button>` : ''}
        ${isMyActive ? `
          <button class="btn-sm btn-done" onclick="doneReq(${r.id})"><i class="ti ti-flag-check"></i> تم التنفيذ</button>
          <button class="btn-sm" style="background:var(--green);color:#fff" onclick="reopenActiveTripOverlay()"><i class="ti ti-navigation"></i> الخريطة</button>` : ''}
        ${r.phone ? `<a href="tel:${r.phone}" class="btn-sm" style="background:#185FA5;color:#fff;text-decoration:none"><i class="ti ti-phone"></i> اتصل</a>` : ''}
      </div>
    </div>
  </div>`;
}

window.renderDriver = function() {
  const list = document.getElementById('driverList');
  if (!list) return;
  const myUid   = S.currentUser ? S.currentUser.uid : null;
  const isAdmin = S.currentUser && S.currentUser.email === ADMIN_EMAIL;
  const visible = S.requests.filter(r => {
    if (['rejected','done','completed','cancelled_by_driver','cancelled_by_rider','cancelled_by_system'].includes(r.status)) return false;
    if (r.status === 'inprogress' || r.status === 'accepted')
      return isAdmin || r.driverUid === myUid || r.acceptedByUid === myUid;
    return true;
  });
  if (!visible.length) { list.innerHTML = '<div class="empty"><i class="ti ti-clock"></i>مفيش طلبات متاحة دلوقتي</div>'; return; }
  const pending  = visible.filter(r => r.status === 'pending' || r.status === 'bidding');
  const accepted = visible.filter(r => r.status === 'accepted' || r.status === 'inprogress');
  // ترتيب تنازلي حسب وقت الإنشاء — الطلب الأحدث دائماً في الأعلى
  pending.sort((a, b) => {
    const tsA = a.timestamp || a.id || 0;
    const tsB = b.timestamp || b.id || 0;
    return tsB - tsA;
  });
  const sorted = [...pending, ...accepted];
  const myActive = accepted.find(r => r.driverUid === myUid || r.acceptedByUid === myUid);
  const bannerHtml = myActive ? `
    <div class="driver-active-banner" onclick="reopenActiveTripOverlay()">
      <div class="dab-icon">🛺</div>
      <div class="dab-info">
        <div class="dab-title">رحلة نشطة — اضغط للعودة</div>
        <div class="dab-sub">من: ${myActive.from} ← ${myActive.to}</div>
      </div>
      <i class="ti ti-chevron-left dab-arrow"></i>
    </div>` : '';
  const focusedBidId = document.activeElement?.id?.startsWith('bidInput_') ? document.activeElement.id : null;
  const focusedRid   = focusedBidId ? focusedBidId.replace('bidInput_','') : null;
  const savedBidVal  = focusedBidId ? document.activeElement.value : null;
  const newCardsHtml = sorted.map((r, idx) => buildRcardHtml(r, idx, myUid, idx===0)).join('');
  const newHtml = bannerHtml + newCardsHtml;
  if (!focusedRid) { list.innerHTML = newHtml; return; }
  const existingBanner = list.querySelector('.driver-active-banner');
  if (myActive && !existingBanner) list.insertAdjacentHTML('afterbegin', bannerHtml);
  else if (!myActive && existingBanner) existingBanner.remove();
  const existingIds = new Set([...list.querySelectorAll('[data-rid]')].map(el => el.dataset.rid));
  const newIds      = new Set(sorted.map(r => String(r.id)));
  existingIds.forEach(rid => { if (!newIds.has(rid)) { const el = list.querySelector(`[data-rid="${rid}"]`); if (el) el.remove(); } });
  sorted.forEach((r, idx) => {
    const rid = String(r.id), existing = list.querySelector(`[data-rid="${rid}"]`), isActive = rid === focusedRid;
    if (existing) {
      if (isActive) {
        const badgeEl = existing.querySelector('.sr-status-row .badge,[class^="badge"]');
        if (badgeEl) badgeEl.outerHTML = statusBadge(r.status);
      } else { existing.outerHTML = buildRcardHtml(r, idx, myUid, idx===0); }
    } else { list.insertAdjacentHTML('beforeend', buildRcardHtml(r, idx, myUid, idx===0)); }
  });
  if (savedBidVal !== null) {
    const inp = document.getElementById(focusedBidId);
    if (inp && document.activeElement !== inp) { inp.value = savedBidVal; inp.focus(); }
  }
};

// ══════════════════════════════════════════
// RENDER — MY TRIPS (rider) — v28: async + Firebase
// ══════════════════════════════════════════
window.renderMyTrips = async function() {
  const phone = document.getElementById('searchPhone').value.trim();
  const list  = document.getElementById('myTripsList');
  if (!phone) { list.innerHTML = '<div class="empty"><i class="ti ti-search"></i>ادخل رقمك للبحث</div>'; return; }
  const activeMine = S.requests.filter(r =>
    r.phone === phone && ['pending','bidding','accepted','inprogress'].includes(r.status)
  );
  list.innerHTML = activeMine.length
    ? _buildMyTripsHtml(activeMine, [])
    : '<div class="empty" style="padding:12px"><i class="ti ti-loader" style="animation:spin 1s linear infinite"></i> جاري تحميل سجل الرحلات...</div>';
  let doneMine = [];
  try { const allDone = await fetchDoneRequests(); doneMine = allDone.filter(r => r.phone === phone); }
  catch(e) { console.warn('fetchDoneRequests:', e); }
  const mine = [...activeMine, ...doneMine];
  if (!mine.length) { list.innerHTML = '<div class="empty"><i class="ti ti-ticket"></i>مفيش طلبات بهذا الرقم</div>'; return; }
  list.innerHTML = _buildMyTripsHtml(activeMine, doneMine);
};
function _buildMyTripsHtml(activeMine, doneMine) {
  const mine = [...activeMine, ...doneMine];
  let html = '';
  if (activeMine.length > 0) html += '<div class="stitle" style="margin-bottom:8px;margin-top:4px"><i class="ti ti-navigation"></i> رحلاتي النشطة</div>';
  html += mine.map((r, idx) => {
    let sectionHeader = '';
    if (idx === activeMine.length && doneMine.length > 0)
      sectionHeader = '<div class="stitle" style="margin-bottom:8px;margin-top:12px"><i class="ti ti-history"></i> سجل رحلاتي السابقة</div>';
    const driverDist = (r.status==='accepted'||r.status==='inprogress') && r.driverLoc
      ? Math.round(haversine(r.fromLat,r.fromLng,r.driverLoc.lat,r.driverLoc.lng)*10)/10 : null;
    return sectionHeader + `
    <div class="rcard${r.status==='done'||r.status==='rejected'?' done':''}">
      <div class="sr-status-row"><span style="font-size:13px;color:#888">${r.time}</span>${statusBadge(r.status)}</div>
      ${r.status==='bidding'&&r.driverOffer?`<div class="offer-notify"><i class="ti ti-bell-ringing"></i>
        <div class="offer-notify-text"><b>السواق بعت عرض: ${r.driverOffer} جنيه</b><span>عرضك الأصلي: ${r.price} جنيه</span></div></div>`:''}
      <div class="rroute">من: <b>${r.from}</b> ← لـ: <b>${r.to}</b></div>
      <div class="rdist">${r.dist} كم &nbsp;<span class="badge ${vBadge[r.vehicle]}">${vNames[r.vehicle]}</span></div>
      <div class="rprice">${r.driverOffer&&r.status==='bidding'?`عرض السواق: <b>${r.driverOffer} جنيه</b>`:`عرضك: ${r.price} جنيه`}</div>
      ${r.status==='accepted'&&r.driverName?`
        <div style="display:flex;align-items:center;gap:10px;background:var(--glight);border-radius:12px;padding:10px 12px;margin-bottom:8px">
          <div style="width:36px;height:36px;border-radius:50%;background:var(--gmed);display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0;overflow:hidden">
            ${r.driverPhoto?`<img src="${r.driverPhoto}" style="width:100%;height:100%;object-fit:cover;border-radius:50%"/>`:'🛺'}
          </div>
          <div style="flex:1">
            <div style="font-size:13px;font-weight:800;color:var(--gdark)"><i class="ti ti-user-check"></i> ${r.driverName}</div>
            ${r.driverPhone?`<div style="font-size:12px;color:var(--gdark);opacity:.8">${r.driverPhone}</div>`:''}
          </div>
          ${r.driverPhone?`<a href="tel:${r.driverPhone}" class="atp-call-pill" style="font-size:12px;padding:6px 12px"><i class="ti ti-phone"></i></a>`:''}
        </div>`:''}
      ${driverDist!==null?`<div class="driver-distance-box"><i class="ti ti-navigation"></i>
        <div class="driver-distance-text"><b>السائق على بُعد ${driverDist} كم منك</b><span>يتم تحديث الموقع تلقائياً</span></div></div>`:''}
      ${r.status==='accepted'?`
        <button class="btn btn-green" style="margin-top:8px" onclick="openActiveTripFromRider(${JSON.stringify(r).replace(/"/g,'&quot;')})">
          <i class="ti ti-navigation"></i> تتبع الرحلة الآن</button>
        <button class="btn btn-outline" style="margin-top:6px" onclick="chatFromRider('${r._fbKey}')">
          <i class="ti ti-message-circle"></i> الدردشة مع السائق</button>`:''}
      ${r.status==='done'&&!r.rated?`<button class="btn btn-outline" style="margin-top:8px;width:auto;padding:8px 18px" onclick='openRatingFromBtn(${JSON.stringify(r)})'>
        <i class="ti ti-star"></i> قيّم الرحلة</button>`:''}
      ${r.status==='done'&&r.rated?'<div style="font-size:12px;color:var(--muted);margin-top:6px">⭐ شكراً على تقييمك</div>':''}
    </div>`;
  }).join('');
  return html;
}

// ══════════════════════════════════════════
// STATS
// ══════════════════════════════════════════
window.updateStats = async function() {
  document.getElementById('stTotal').textContent   = S.requests.length;
  document.getElementById('stDone').textContent    = S.requests.filter(r=>r.status==='done'||r.status==='completed').length;
  document.getElementById('stPending').textContent = S.requests.filter(r=>r.status==='pending'||r.status==='bidding').length;

  const tripsEl = document.getElementById('stCompletedTrips');
  const owedEl  = document.getElementById('stOwedFees');
  if (!tripsEl && !owedEl) return;

  const myUid = S.currentUser ? S.currentUser.uid : null;
  if (!myUid || !S.currentDriverData) {
    if (tripsEl) tripsEl.textContent = '0';
    if (owedEl) owedEl.textContent  = '0 جنيه';
    return;
  }

  let doneTrips = [];
  try {
    doneTrips = (await fetchDoneRequests()).filter(r => r.driverUid===myUid || r.acceptedByUid===myUid);
  } catch(e) {
    console.warn('updateStats: failed to fetch done trips', e);
  }

  const completed = doneTrips.length;
  const owed = doneTrips.reduce((sum, r) => sum + calcCommission(r.driverOffer || r.price || 0), 0);
  if (tripsEl) tripsEl.textContent = completed;
  if (owedEl) owedEl.textContent  = `${Math.round(owed * 100) / 100} جنيه`;
};

// ══════════════════════════════════════════
// ADMIN DASHBOARD
// ══════════════════════════════════════════
window.openAdmin = function() {
  if (!S.currentUser || S.currentUser.email !== ADMIN_EMAIL) return;
  document.getElementById('adminDash').classList.add('show');
  _adminSwitchTab('drivers');
};
window.closeAdmin = function() { document.getElementById('adminDash').classList.remove('show'); };

window.adminSwitchTab = function(tab) { _adminSwitchTab(tab); };
function _adminSwitchTab(tab) {
  ['drivers','trips','emails','settlements'].forEach(t => {
    const btn  = document.getElementById('adminTab_'+t);
    const pane = document.getElementById('adminPane_'+t);
    if (btn)  btn.classList.toggle('admin-tab-active', t===tab);
    if (pane) pane.style.display = t===tab ? 'block' : 'none';
  });
  _updateAdminMonitor();
  if (tab==='drivers')     _renderAdminDrivers();
  if (tab==='trips')       _renderAdminTrips();
  if (tab==='emails')      _renderAdminEmails();
  if (tab==='settlements') renderAdminSettlementsTab();
}

async function _renderAdminDrivers() {
  const list      = document.getElementById('adminDriversList');
  if (!list) return;
  const driverArr = Object.values(S.drivers);
  const el = document.getElementById('adminTotalDrivers');
  const el2 = document.getElementById('adminApprovedDrivers');
  if (el)  el.textContent  = driverArr.length;
  if (el2) el2.textContent = driverArr.filter(d=>d.isApproved).length;
  if (!driverArr.length) { list.innerHTML = '<div class="empty"><i class="ti ti-user-off"></i>لا يوجد سائقون مسجلون بعد</div>'; return; }

  let doneTrips = [];
  try { doneTrips = await fetchDoneRequests(); } catch(e) { console.warn('admin drivers: failed to fetch done trips', e); }

  list.innerHTML = driverArr.map(d => {
    const avg        = d.ratingCount > 0 ? (d.totalStars/d.ratingCount).toFixed(1) : '—';
    const avatarHtml = d.photoURL
      ? `<img src="${d.photoURL}" class="dac-avatar"/>`
      : `<div class="dac-avatar-ph"><i class="ti ti-user"></i></div>`;
    const tripsActive = S.requests.filter(r => r.driverUid===d.uid || r.acceptedByUid===d.uid).length;
    const tripsDone   = doneTrips.filter(r => r.driverUid===d.uid || r.acceptedByUid===d.uid).length;
    const owedFees    = doneTrips.reduce((sum, r) => {
      if (r.driverUid !== d.uid && r.acceptedByUid !== d.uid) return sum;
      return sum + calcCommission(r.driverOffer || r.price || 0);
    }, 0);
    return `
    <div class="driver-admin-card">
      <div class="dac-top">${avatarHtml}
        <div class="dac-info">
          <div class="dac-name">${d.name||'بدون اسم'}</div>
          <div class="dac-phone"><i class="ti ti-phone" style="font-size:11px"></i> ${d.phone||'—'}</div>
          <div class="dac-email" style="font-size:11px;color:var(--muted);margin-top:2px"><i class="ti ti-mail" style="font-size:11px"></i> ${d.email||'—'}</div>
          <div class="dac-rating">⭐ ${avg} (${d.ratingCount||0} تقييم)</div>
          <div class="dac-meta">🚗 نشطة: ${tripsActive} · ✅ مكتملة: ${tripsDone} · 💰 مستحقة: ${Math.round(owedFees*100)/100} جنيه</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end">
          <span class="dac-badge ${d.isOnline?'dac-online':'dac-offline'}">${d.isOnline?'🟢 متصل':'⚫ غير متصل'}</span>
          <span class="dac-badge ${d.isApproved?'dac-approved':'dac-pending'}">${d.isApproved?'نشط':'موقوف'}</span>
        </div>
      </div>
      <div class="dac-actions">
        <button class="dac-btn ${d.isApproved?'dac-suspend':'dac-approve'}" onclick="adminToggleApproval('${d.uid}',${!!d.isApproved})">
          <i class="ti ti-${d.isApproved?'ban':'check'}"></i> ${d.isApproved?'إيقاف':'تشغيل'}</button>
        <button class="dac-btn dac-reset" onclick="adminResetRating('${d.uid}')"><i class="ti ti-refresh"></i> إعادة التقييم</button>
        <button class="dac-btn dac-delete" onclick="adminDeleteDriver('${d.uid}','${escapeHtml(d.name||'هذا السائق')}')"><i class="ti ti-trash"></i> حذف</button>
      </div>
    </div>`;
  }).join('');
}

async function _renderAdminTrips() {
  const pane = document.getElementById('adminPane_trips');
  if (!pane) return;
  pane.innerHTML = '<div class="empty"><i class="ti ti-loader"></i> جاري التحميل...</div>';
  let allTrips = [...S.requests];
  try {
    const done = await fetchDoneRequests();
    done.forEach(r => { if (!allTrips.find(x=>x._fbKey===r._fbKey)) allTrips.push(r); });
  } catch(e) { console.warn('admin trips: failed to fetch done trips', e); }
  allTrips.sort((a,b)=>(b.id||0)-(a.id||0));
  if (!allTrips.length) { pane.innerHTML = '<div class="empty"><i class="ti ti-route-off"></i>لا توجد رحلات</div>'; return; }
  pane.innerHTML = `
  <div style="margin-bottom:10px;font-size:13px;color:var(--muted);font-weight:700">
    إجمالي الرحلات: <b style="color:var(--text)">${allTrips.length}</b> &nbsp;|&nbsp;
    منتهية: <b style="color:var(--green)">${allTrips.filter(r=>r.status==='done'||r.status==='completed').length}</b> &nbsp;|&nbsp;
    نشطة: <b style="color:var(--blue)">${allTrips.filter(r=>r.status==='inprogress'||r.status==='accepted').length}</b>
  </div>
  ${allTrips.map(r=>{
    const fare = r.driverOffer || r.price || 0;
    const commission = calcCommission(fare);
    return `
    <div class="admin-trip-card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
        <div style="flex:1">
          <div style="font-size:13px;font-weight:800;color:var(--text);margin-bottom:3px">
            <i class="ti ti-user" style="font-size:12px"></i> ${escapeHtml(r.name||'—')}
            <span style="font-size:11px;color:var(--muted);font-weight:600"> | ${r.phone||''}</span>
          </div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:3px">
            <i class="ti ti-map-pin" style="font-size:11px"></i> ${escapeHtml(r.from||'—')} ← ${escapeHtml(r.to||'—')}
          </div>
          <div style="font-size:12px;color:var(--muted)">
            💰 السعر النهائي: ${fare} جنيه &nbsp;|&nbsp; رسوم التطبيق: ${commission} جنيه
          </div>
          <div style="font-size:12px;color:var(--muted)">
            ${r.driverName ? `السائق: ${escapeHtml(r.driverName)} ${r.driverPhone ? '| ' + escapeHtml(r.driverPhone) : ''}` : ''}
          </div>
        </div>
        <div>${statusBadge(r.status)}</div>
      </div>
    </div>`
  }).join('')}`;
}

function _renderAdminEmails() {
  const pane = document.getElementById('adminPane_emails');
  if (!pane) return;
  const driverArr = Object.values(S.drivers);
  if (!driverArr.length) {
    pane.innerHTML = '<div class="empty"><i class="ti ti-mail-off"></i>لا يوجد سائقون</div>';
    return;
  }
  const query = (S.adminEmailSearch || '').trim().toLowerCase();
  const filtered = driverArr.filter(d => {
    const q = query;
    if (!q) return true;
    return (d.email||'').toLowerCase().includes(q)
        || (d.name||'').toLowerCase().includes(q)
        || (d.phone||'').toLowerCase().includes(q);
  });
  pane.innerHTML = `
  <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:12px">
    <div style="font-size:13px;color:var(--muted);flex:1;min-width:220px">
      إجمالي السائقين: <b>${driverArr.length}</b> | نشط: <b>${driverArr.filter(d=>d.isApproved).length}</b> | موقوف: <b>${driverArr.filter(d=>!d.isApproved).length}</b>
    </div>
    <input id="adminEmailSearch" type="search" placeholder="ابحث بالإيميل أو الاسم أو الهاتف" value="${escapeHtml(S.adminEmailSearch||'')}" style="flex:1;min-width:220px;padding:10px 12px;border:1px solid var(--border);border-radius:12px;font-size:13px" oninput="adminFilterEmails(this.value)"/>
  </div>
  <div style="margin-bottom:10px;font-size:12px;color:var(--muted);background:#f4f8f6;border-radius:10px;padding:10px 12px">
    <i class="ti ti-info-circle"></i> اضغط على زر النسخ لنسخ الإيميل، واستخدم زر التغيير لتفعيل أو إيقاف الحساب.
  </div>
  ${filtered.length ? filtered.map(d=>`
  <div class="admin-email-row" style="cursor:default">
    <div style="display:flex;align-items:center;gap:12px;flex:1;min-width:0">
      ${d.photoURL?`<img src="${d.photoURL}" class="dac-avatar" style="width:42px;height:42px"/>`:
        `<div class="dac-avatar-ph" style="width:42px;height:42px;font-size:18px"><i class="ti ti-user"></i></div>`}
      <div style="min-width:0;flex:1">
        <div style="font-size:13px;font-weight:800;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(d.name||'بدون اسم')}</div>
        <div style="font-size:12px;color:var(--blue);font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(d.email||'—')}</div>
        <div style="font-size:11px;color:var(--muted);margin-top:3px">${escapeHtml(d.phone||'بدون هاتف')}</div>
      </div>
    </div>
    <div style="display:flex;align-items:center;gap:6px">
      <span class="dac-badge ${d.isApproved?'dac-approved':'dac-pending'}" style="font-size:11px">${d.isApproved?'نشط':'موقوف'}</span>
      <button class="dac-btn ${d.isApproved?'dac-suspend':'dac-approve'}" onclick="event.stopPropagation(); adminToggleApproval('${d.uid}',${!!d.isApproved})" style="font-size:11px;padding:7px 10px">
        <i class="ti ti-${d.isApproved?'ban':'check'}"></i> ${d.isApproved?'إيقاف':'تشغيل'}</button>
      <button class="dac-btn dac-reset" onclick="event.stopPropagation(); adminCopyEmail('${d.email||''}')" style="font-size:11px;padding:7px 10px">
        <i class="ti ti-copy"></i> نسخ</button>
    </div>
  </div>`).join('') : '<div class="empty"><i class="ti ti-search"></i>لا توجد نتائج للبحث</div>'}`;
}

function _updateAdminMonitor() {
  const driverArr = Object.values(S.drivers);
  const el1 = document.getElementById('adminOnlineCount');
  const el2 = document.getElementById('adminActiveTrips');
  if (el1) el1.textContent = driverArr.filter(d=>d.isOnline).length;
  if (el2) el2.textContent = S.requests.filter(r=>r.status==='accepted'||r.status==='inprogress').length;
}
window.adminToggleApproval = async function(uid, current) {
  await update(ref(db,'drivers/'+uid), {isApproved:!current});
  showToast(current ? '🔴 تم إيقاف السائق' : '✅ تم إعادة تفعيل السائق');
};
window.adminResetRating = async function(uid) {
  await update(ref(db,'drivers/'+uid), {totalStars:0, ratingCount:0});
  showToast('🔄 تم إعادة ضبط التقييم');
};
window.adminDeleteDriver = function(uid, name) {
  if (!confirm(`هل أنت متأكد من حذف حساب "${name}"؟ هذا الإجراء لا يمكن التراجع عنه.`)) return;
  remove(ref(db,'drivers/'+uid))
    .then(()=>showToast('🗑️ تم حذف السائق من قاعدة البيانات'))
    .catch(()=>showToast('⚠️ فشل الحذف من DB'));
};
window.adminCopyEmail = function(email) {
  if (!email) { showToast('⚠️ لا يوجد بريد إلكتروني للنسخ'); return; }
  navigator.clipboard.writeText(email).then(() => showToast('✅ تم نسخ الإيميل'));
};
window.adminFilterEmails = function(q) {
  S.adminEmailSearch = q;
  _renderAdminEmails();
};

// ══════════════════════════════════════════
// ★ v24: WEB PUSH / FCM
// ══════════════════════════════════════════
function _vapidKeyToUint8Array(base64String) {
  const padding = '='.repeat((4-base64String.length%4)%4);
  const base64  = (base64String+padding).replace(/-/g,'+').replace(/_/g,'/');
  const raw = window.atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i=0; i<raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}
export function checkFCMBanner() {
  const banner = document.getElementById('fcmBanner');
  if (banner) banner.style.display = Notification.permission !== 'granted' ? 'flex' : 'none';
}
window.requestFCMPermission = async function() {
  if (!S.currentUser) { showToast('سجّل دخول أولاً'); return; }
  let permission = Notification.permission;
  if (permission === 'default') permission = await Notification.requestPermission();
  if (permission === 'denied') { showToast('⚠️ الإشعارات محظورة — افتح إعدادات المتصفح وأذن بها'); _showNotifSettingsGuide(); return; }
  if (permission !== 'granted') { showToast('⚠️ لم يتم السماح بالإشعارات'); return; }
  await _registerWebPushV24();
};
async function _registerWebPushV24() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      showToast('ℹ️ المتصفح لا يدعم الإشعارات الخلفية');
      document.getElementById('fcmBanner').style.display = 'none'; return;
    }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:_vapidKeyToUint8Array(FCM_VAPID_KEY) });
    if (sub) {
      const subJSON = sub.toJSON();
      if (S.currentUser) await update(ref(db,'drivers/'+S.currentUser.uid), { pushSubscription:JSON.stringify(subJSON), pushEnabled:true, pushEndpoint:subJSON.endpoint });
      document.getElementById('fcmBanner').style.display = 'none';
      showToast('🔔 تم تفعيل الإشعارات! ستصلك حتى لو التطبيق مغلق');
      setTimeout(() => sendBrowserNotification('✅ وردان رايد','الإشعارات تعمل بنجاح!','test'), 800);
    }
  } catch(e) {
    document.getElementById('fcmBanner').style.display = 'none';
    if (e.message&&e.message.includes('not installed')) showToast('💡 ثبّت التطبيق (Add to Home Screen) لتفعيل الإشعارات الخلفية');
    else showToast('ℹ️ الإشعارات ستعمل عند فتح التطبيق');
  }
}
function _showNotifSettingsGuide() {
  const old = document.getElementById('notifGuideModal'); if (old) old.remove();
  const m = document.createElement('div');
  m.id = 'notifGuideModal';
  m.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:1.5rem';
  m.innerHTML = `<div style="background:#fff;border-radius:20px;padding:1.5rem;max-width:340px;width:100%;text-align:center">
    <div style="font-size:40px;margin-bottom:12px">🔔</div>
    <h3 style="font-size:17px;font-weight:900;margin-bottom:10px">كيف تفعّل الإشعارات</h3>
    <div style="text-align:right;font-size:13px;color:#444;line-height:2;margin-bottom:16px">
      <b>Android Chrome:</b><br>⚙️ إعدادات Chrome ← إعدادات الموقع ← الإشعارات ← ابحث عن الموقع ← سماح
    </div>
    <button onclick="document.getElementById('notifGuideModal').remove();location.reload()"
      style="width:100%;padding:12px;background:#1D9E75;color:#fff;border:none;border-radius:14px;font-size:15px;font-weight:800;cursor:pointer;font-family:Cairo,sans-serif">
      حسناً — أعد التحميل</button>
  </div>`;
  document.body.appendChild(m);
}
export async function sendBrowserNotification(title, body, tag) {
  if (Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, { body, tag:tag||'wardan-notif', icon:'/icon-192.png', badge:'/icon-96.png',
      vibrate:[300,100,300,100,300], requireInteraction:true, renotify:true, dir:'rtl', lang:'ar', data:{url:'/',tag} });
  } catch(e) { try { new Notification(title,{body,dir:'rtl'}); } catch(_) {} }
}
window.sendBrowserNotification = sendBrowserNotification;
export function _notifyDriverNewRequest(pendingRequests) {
  if (!S.currentUser || Notification.permission !== 'granted') return;
  const count = pendingRequests.length, now = Date.now();
  if (count > S._lastPendingCount && (now - S._lastNotifTime) > 5000) {
    S._lastNotifTime = now;
    const newest = pendingRequests[0];
    sendBrowserNotification('🛺 طلب رحلة جديد!',
      newest ? `من: ${newest.from}  ←  لـ: ${newest.to}\n${newest.price} جنيه` : 'يوجد طلب رحلة جديد',
      'new-request');
    playNotifSound();
  }
  S._lastPendingCount = count;
}

// ══════════════════════════════════════════
// DRIVER TABS & HISTORY
// ══════════════════════════════════════════
window.switchDriverTab = function(tab) {
  document.getElementById('drvTabRequests').classList.toggle('active', tab==='requests');
  document.getElementById('drvTabInfo').classList.toggle('active',      tab==='info');
  document.getElementById('drvTabHistory').classList.toggle('active',   tab==='history');
  document.getElementById('driverRequestsPanel').style.display = tab==='requests'?'block':'none';
  document.getElementById('driverInfoPanel').style.display     = tab==='info'    ?'block':'none';
  document.getElementById('driverHistoryPanel').style.display  = tab==='history' ?'block':'none';
  if (tab === 'history') _renderDriverHistory();
};
async function _renderDriverHistory() {
  const list  = document.getElementById('driverHistoryList');
  const myUid = S.currentUser ? S.currentUser.uid : null;
  list.innerHTML = '<div class="history-empty"><i class="ti ti-loader"></i> جاري التحميل...</div>';
  const done = (await fetchDoneRequests()).filter(r => r.driverUid===myUid || r.acceptedByUid===myUid);
  if (!done.length) { list.innerHTML = '<div class="history-empty"><i class="ti ti-history"></i>لا توجد رحلات منتهية بعد</div>'; return; }
  list.innerHTML = done.map(r => `
    <div class="history-card">
      <div class="sr-status-row"><span style="font-size:12px;color:#888">${r.time}</span><span class="badge bs-done">✔ منتهي</span></div>
      <div class="hc-route">من: <b>${r.from}</b> ← لـ: <b>${r.to}</b></div>
      <div class="hc-meta">${r.dist} كم | <span class="badge ${vBadge[r.vehicle]||'bm'}">${vNames[r.vehicle]||''}</span>
        ${r.rated?' | ⭐ تم التقييم':''}</div>
      <div class="hc-price"><i class="ti ti-coin" style="font-size:14px"></i> ${r.price} جنيه
        ${r.name?` | <span style="font-size:12px;color:var(--muted)">${r.name}</span>`:''}</div>
    </div>`).join('');
}

// ══════════════════════════════════════════
// DRIVER CONTENT INIT
// ══════════════════════════════════════════
export function showDriverContent() {
  document.getElementById('driverGate').style.display    = 'none';
  document.getElementById('driverContent').style.display = 'block';
  // Load compact preference and render
  try { S.driverCompact = localStorage.getItem('wrdnDriverCompact') === '1'; } catch(e) { S.driverCompact = false; }
  const btn = document.getElementById('driverCompactToggle');
  if (btn) btn.textContent = S.driverCompact ? '🔽 وضع مضغوط: تشغيل' : '🔽 وضع مضغوط: إيقاف';
  window.renderDriver();
  window.updateStats();
  loadSettings();
  // ★ الاشتراك في تغييرات محفظة السائق
  if (S.currentUser) subscribeWallet(S.currentUser.uid);
}
window.showDriverContent = showDriverContent;

window.toggleAccordion = function(btn) {
  const item = btn.closest('.accordion-item');
  if (!item) return;
  const body = item.querySelector('.accordion-body');
  const expanded = item.classList.toggle('expanded');
  if (body) body.style.maxHeight = expanded ? body.scrollHeight + 'px' : '0';
  btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
};

window.toggleDriverDrawer = function() {
  const drawer = document.getElementById('driverInfoDrawer');
  if (!drawer) return;
  const open = drawer.classList.toggle('open');
  drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
  if (open) renderDriverInfoDrawer();
};

window.closeDriverDrawer = function() {
  const drawer = document.getElementById('driverInfoDrawer');
  if (!drawer || !drawer.classList.contains('open')) return;
  drawer.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
};

document.addEventListener('click', event => {
  const drawer = document.getElementById('driverInfoDrawer');
  if (!drawer || !drawer.classList.contains('open')) return;
  if (event.target === drawer) closeDriverDrawer();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeDriverDrawer();
});

function renderDriverInfoDrawer() {
  const data = S.currentDriverData || {};
  const statusText = data.isOnline ? 'متاح' : 'غير متاح';
  const ratingText = data.ratingCount ? `${(data.totalStars / data.ratingCount).toFixed(1)} ⭐ (${data.ratingCount})` : 'لا يوجد تقييم بعد';
  const emailText = data.email || (S.currentUser ? S.currentUser.email : '—');
  document.getElementById('drawerDriverName').textContent = data.name || 'السائق';
  document.getElementById('drawerDriverPhone').textContent = data.phone || 'لم يتم تسجيل رقم';
  document.getElementById('drawerDriverStatus').textContent = statusText;
  document.getElementById('drawerDriverRating').textContent = ratingText;
  document.getElementById('drawerDriverEmail').textContent = emailText;
}

// Toggle compact driver list mode
window.toggleDriverCompact = function() {
  S.driverCompact = !S.driverCompact;
  try { localStorage.setItem('wrdnDriverCompact', S.driverCompact ? '1' : '0'); } catch(e) {}
  const btn = document.getElementById('driverCompactToggle');
  if (btn) btn.textContent = S.driverCompact ? '🔽 وضع مضغوط: تشغيل' : '🔽 وضع مضغوط: إيقاف';
  window.renderDriver();
};

// ══════════════════════════════════════════
// REMOTE CONFIG
// ══════════════════════════════════════════
export async function loadRemoteConfig() {
  try {
    await fetchAndActivate(remoteConfig);
    const kmPrice    = getValue(remoteConfig,'km_price').asNumber();
    const baseFee    = getValue(remoteConfig,'base_fee').asNumber();
    const appEnabled = getValue(remoteConfig,'app_enabled').asBoolean();
    const welcomeMsg = getValue(remoteConfig,'welcome_msg').asString();
    document.getElementById('dRate').value = kmPrice || 10;
    document.getElementById('dBase').value = baseFee || 5;
    // ★ تحميل إعدادات العمولة من Remote Config
    loadCommissionConfig({
      commission_enabled: getValue(remoteConfig,'commission_enabled').asString(),
      commission_rate:    getValue(remoteConfig,'commission_rate').asString(),
      commission_min:     getValue(remoteConfig,'commission_min').asString(),
      commission_max:     getValue(remoteConfig,'commission_max').asString(),
    });
    // ★ قراءة حد المديونية الأقصى من Remote Config
    const maxDebt = getValue(remoteConfig,'max_debt_limit').asNumber();
    if (maxDebt > 0) setMaxDebtLimit(maxDebt);
    // ★ v28: بنر الراكب فقط
    const rcBanner = document.getElementById('rcBanner');
    if (rcBanner) { rcBanner.style.display = 'flex'; document.getElementById('rcBannerText').textContent = `✅ سعر الكيلومتر: ${kmPrice} جنيه | رسوم الانطلاق: ${baseFee} جنيه`; }
    // بنر rcDriverInfo مخفي دائماً
    const rcDriverInfo = document.getElementById('rcDriverInfo');
    if (rcDriverInfo) rcDriverInfo.style.display = 'none';
    if (!appEnabled) {
      document.body.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;text-align:center;padding:2rem;font-family:Cairo,sans-serif;direction:rtl">
          <div style="font-size:60px;margin-bottom:20px">🚧</div>
          <h2 style="font-size:22px;font-weight:900;color:#1a2e25;margin-bottom:10px">التطبيق متوقف مؤقتاً</h2>
          <p style="font-size:15px;color:#6b8278;line-height:1.6">${welcomeMsg}</p>
        </div>`; return false;
    }
    calcDistPrice(); return true;
  } catch(e) { console.warn('Remote Config fetch failed:', e); return true; }
}

// ══════════════════════════════════════════
// APP MODE SWITCHING
// ══════════════════════════════════════════
window.switchMain = function(tab) {
  localStorage.setItem('wrdnAppMode', tab);
  _applyAppMode(tab);
};
function _applyAppMode(tab) {
  document.getElementById('rider').classList.toggle('active',  tab==='rider');
  document.getElementById('driver').classList.toggle('active', tab==='driver');
  document.body.setAttribute('data-mode', tab);
  const icon  = document.getElementById('modeIcon');
  const label = document.getElementById('modeLabel');
  const sub   = document.getElementById('modeSub');
  const bar   = document.getElementById('modeBar');
  if (tab === 'driver') {
    if (icon)  icon.textContent  = '🚗';
    if (label) label.textContent = 'وضع السائق';
    if (sub)   sub.textContent   = 'اضغط للتبديل لوضع الراكب';
    if (bar)   bar.style.background = '#E1F5EE';
    if (S.currentUser) { window.renderDriver(); window.updateStats(); }
    startDriverProximityWatch();
    _togglePriceSettingsForDriver(true);
    _updateDriverGateState();
    window.scrollTo({ top:0, behavior:'smooth' });
  } else {
    if (icon)  icon.textContent  = '🧑';
    if (label) label.textContent = 'وضع الراكب';
    if (sub)   sub.textContent   = 'اضغط للتبديل لوضع السائق';
    if (bar)   bar.style.background = '#fff';
    _togglePriceSettingsForDriver(false);
    setTimeout(() => { if (S.map) S.map.invalidateSize(); }, 120);
  }
}
window._applyAppMode = _applyAppMode;

// ★ v28: إخفاء/إظهار عناصر إعدادات السعر (للسائق)
function _togglePriceSettingsForDriver(hideForDriver) {
  ['rcDriverInfo','rcBanner'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = hideForDriver ? 'none' : '';
  });
  ['dRate','dBase'].forEach(id => {
    const el = document.getElementById(id); if (!el) return;
    const wrap = el.closest('.settings-row')||el.closest('.setting-group')||el.closest('.price-field')||el.closest('.form-group')||el.parentElement;
    if (wrap && wrap !== document.body) wrap.style.display = hideForDriver ? 'none' : '';
  });
  document.querySelectorAll('[onclick*="saveSettings"]').forEach(btn => {
    const wrap = btn.closest('.settings-row')||btn.closest('.setting-group')||btn.parentElement;
    if (wrap && wrap !== document.body) wrap.style.display = hideForDriver ? 'none' : '';
  });
}

function _updateDriverGateState() {
  const driverGate = document.getElementById('driverGate');
  const driverContent = document.getElementById('driverContent');
  if (!driverGate || !driverContent) return;
  const isAdmin = S.currentUser && S.currentUser.email === ADMIN_EMAIL;
  if (!S.currentUser) {
    driverContent.style.display = 'none';
    driverGate.style.display = 'flex';
    driverGate.innerHTML = `
      <div class="card gate-card">
        <i class="ti ti-steering-wheel gate-icon"></i>
        <h2>بوابة السائقين</h2>
        <p>سجّل الدخول بحسابك للوصول إلى لوحة تحكم السائق</p>
        <button class="btn btn-green" onclick="openAuthModal('driver')">
          <i class="ti ti-login"></i> تسجيل الدخول / إنشاء حساب
        </button>
      </div>`;
    return;
  }
  if (!S.currentDriverData && !isAdmin) {
    driverContent.style.display = 'none';
    driverGate.style.display = 'flex';
    driverGate.innerHTML = `
      <div style="text-align:center;padding:2rem;font-family:Cairo,sans-serif;direction:rtl">
        <div style="font-size:48px;margin-bottom:12px">⏳</div>
        <h3 style="font-size:18px;font-weight:900;color:#1a2e25">جارٍ تحميل بيانات حساب السائق</h3>
        <p style="font-size:13px;color:#6b8278;margin-top:8px">الرجاء الانتظار لحظة...</p>
      </div>`;
    return;
  }
  if (!S.currentDriverData.isApproved && !isAdmin) {
    driverContent.style.display = 'none';
    driverGate.style.display = 'flex';
    driverGate.innerHTML = `
      <div style="text-align:center;padding:2rem;font-family:Cairo,sans-serif;direction:rtl">
        <div style="font-size:48px;margin-bottom:12px">⏳</div>
        <h3 style="font-size:18px;font-weight:900;color:#1a2e25">في انتظار موافقة المشرف</h3>
        <p style="font-size:13px;color:#6b8278;margin-top:8px">حسابك تحت المراجعة — سيتم إعلامك عند التفعيل</p>
      </div>`;
    return;
  }
  showDriverContent();
}

window.toggleAppMode = function() {
  const current = localStorage.getItem('wrdnAppMode') || 'rider';
  if (S.activeReqId || S.activeReqFbKey) { showToast('⚠️ لا يمكن التبديل أثناء رحلة نشطة'); return; }
  window.switchMain(current === 'rider' ? 'driver' : 'rider');
};
window.switchRiderTab = function(t) {
  document.querySelectorAll('.rtab').forEach((b,i) =>
    b.classList.toggle('active',(t==='new'&&i===0)||(t==='mytrips'&&i===1)));
  document.getElementById('riderNew').style.display     = t==='new'    ?'block':'none';
  document.getElementById('riderMyTrips').style.display = t==='mytrips'?'block':'none';
  if (t==='mytrips') window.renderMyTrips();
  if (t==='new') setTimeout(() => { if(S.map) S.map.invalidateSize(); }, 120);
};
window.selV = function(el, type) {
  document.querySelectorAll('.vbtn').forEach(b => b.classList.remove('sel'));
  el.classList.add('sel'); S.selVehicle = type; calcDistPrice();
};

// ══════════════════════════════════════════
// AUTH STATE LISTENER
// ══════════════════════════════════════════
export function initAuthState() {
  onAuthStateChanged(auth, async user => {
    S.currentUser = user;
    const fcmBanner     = document.getElementById('fcmBanner');
    const driverGate    = document.getElementById('driverGate');
    const driverContent = document.getElementById('driverContent');
    const userChipEl    = document.getElementById('userChip');
    if (user) {
      // جلب بيانات السائق
      onValue(ref(db,'drivers/'+user.uid), snap => {
        S.currentDriverData = snap.val() || {};
        _updateUserChip(S.currentDriverData);
        renderProfileCard();
        if (document.getElementById('driver').classList.contains('active')) {
          _updateDriverGateState();
        }
        checkFCMBanner();
      }, { onlyOnce: false });
      if (userChipEl) {
        userChipEl.style.display = 'flex';
        document.getElementById('loginChip') && (document.getElementById('loginChip').style.display = 'none');
      }
      // ★ إظهار زر لوحة الأدمن لو الإيميل مطابق
      const adminBtn = document.getElementById('adminBtn');
      if (adminBtn) adminBtn.style.display = user.email === ADMIN_EMAIL ? 'flex' : 'none';
    } else {
      S.currentUser = null; S.currentDriverData = null;
      if (userChipEl) userChipEl.style.display = 'none';
      const loginChip = document.getElementById('loginChip');
      if (loginChip) loginChip.style.display = 'flex';
      if (driverContent) driverContent.style.display = 'none';
      if (driverGate)    driverGate.style.display    = 'flex';
      const adminBtn = document.getElementById('adminBtn');
      if (adminBtn) adminBtn.style.display = 'none';
    }
  });
}

// ══════════════════════════════════════════
// FIREBASE CONNECTION STATUS
// ══════════════════════════════════════════
export function initFbStatus() {
  onValue(ref(db, '.info/connected'), snap => { setFbStatus(!!snap.val()); });
}

// ══════════════════════════════════════════
// PWA
// ══════════════════════════════════════════
export function initPWA() {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); S.pwaInstallEvent = e;
    document.getElementById('pwaBanner').style.display = 'flex';
  });
  document.getElementById('pwaBanner').addEventListener('click', async function(e) {
    if (e.target.closest('.pwa-banner-close')) return;
    if (!S.pwaInstallEvent) return;
    S.pwaInstallEvent.prompt();
    const { outcome } = await S.pwaInstallEvent.userChoice;
    if (outcome === 'accepted') {
      document.getElementById('pwaBanner').style.display = 'none';
      showToast('🎉 تم تثبيت التطبيق بنجاح!');
      trackEvent('pwa_install');
    }
    S.pwaInstallEvent = null;
  });
  window.dismissPWA = function(e) { e.stopPropagation(); document.getElementById('pwaBanner').style.display = 'none'; };
}

// تسجيل Service Worker
export function initServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(reg => {
        console.log('SW registered:', reg.scope);
        reg.addEventListener('updatefound', () => {
          const newSW = reg.installing;
          newSW.addEventListener('statechange', () => {
            if (newSW.state === 'installed' && navigator.serviceWorker.controller)
              showToast('🔄 يوجد تحديث للتطبيق — أعد التحميل للتفعيل');
          });
        });
      })
      .catch(err => console.log('SW failed:', err));
    navigator.serviceWorker.addEventListener('message', event => {
      if (event.data?.type === 'NOTIF_CLICK') { window.switchMain('driver'); window.scrollTo(0,0); }
    });
  });
}

// FCM في التطبيق
if (messaging) {
  onMessage(messaging, payload => {
    const { title, body } = payload.notification || {};
    showToast(`🔔 ${title}: ${body}`);
    playNotifSound();
  });
}
