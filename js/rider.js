/* ══════════════════════════════════════════════
   rider.js — وردان رايد
   واجهة الراكب: إرسال الطلب، انتظار العروض، طلباتي
   ══════════════════════════════════════════════ */

import {
  S,
  vNames,
  vBadge,
  showToast,
  statusBadge,
  saveRiderSession,
  clearRiderSession,
  loadRiderSession,
  PATHS,
  HAVERSINE_ROAD_FACTOR
} from './state.js';
import {
  esc,
  num,
  money,
  fmtTime,
  ST,
  isOpen
} from './utils.js';
import { haversine } from './map-service.js';
import { db, ref, get, trackEvent } from './firebase-config.js';
import {
  createRequest,
  subscribeOffers,
  acceptOffer,
  rejectOffers,
  cancelTrip,
  expireMyRequest,
  fetchMyTrips
} from './trips.js';

const EXPIRE_MS = 20 * 60 * 1000;
let _expireTimer = null;
let _offersUnsub = null;

// ══════════════════════════════════════════
// إرسال الطلب
// ══════════════════════════════════════════
export async function submitRequest() {
  const nameEl  = document.getElementById('rName');
  const phoneEl = document.getElementById('rPhone');
  const name  = (nameEl  && nameEl.value  || '').trim();
  const phone = (phoneEl && phoneEl.value || '').trim();

  if (!name || !phone) { showToast('⚠️ ادخل اسمك ورقم موبايلك'); return; }
  if (!/^01\d{9}$/.test(phone)) { showToast('⚠️ رقم الموبايل لازم 11 رقم ويبدأ بـ 01'); return; }

  let from, to, priceRaw, dist, fromLat, fromLng, toLat, toLng;

  if (S.inputMode === 'manual') {
    from     = (document.getElementById('rFromManual').value || '').trim();
    to       = (document.getElementById('rToManual').value   || '').trim();
    priceRaw = num(document.getElementById('manualPriceInput').value);
    if (!from) { showToast('⚠️ اكتب نقطة الانطلاق'); return; }
    if (!to)   { showToast('⚠️ اكتب الوجهة'); return; }
    if (!(priceRaw >= 1)) { showToast('⚠️ اكتب السعر اللي تقدر تدفعه'); return; }
    dist = null; fromLat = null; fromLng = null; toLat = null; toLng = null;
  } else {
    from     = (document.getElementById('rFrom').value || '').trim() || 'نقطة البداية';
    to       = (document.getElementById('rTo').value   || '').trim() || 'نقطة الوصول';
    priceRaw = num(document.getElementById('priceInput').value);
    if (!S.fromLL || !S.toLL) { showToast('⚠️ حدد نقطة البداية والوصول على الخريطة'); return; }
    if (!(priceRaw >= 1)) { showToast('⚠️ ادخل سعر عرضك للسواق'); return; }
    if (S.osrmDist !== null) {
      dist = S.osrmDist;
    } else {
      const raw = haversine(S.fromLL.lat, S.fromLL.lng, S.toLL.lat, S.toLL.lng);
      dist = Math.round(raw * HAVERSINE_ROAD_FACTOR * 10) / 10;
    }
    fromLat = S.fromLL.lat; fromLng = S.fromLL.lng;
    toLat   = S.toLL.lat;   toLng   = S.toLL.lng;
  }

  if (!S.fbReady) { showToast('⚠️ غير متصل بالسيرفر'); return; }

  try {
    const req = await createRequest({
      name, phone, from, to, dist, fromLat, fromLng, toLat, toLng,
      vehicle: S.selVehicle, price: priceRaw, inputMode: S.inputMode,
      osrmDist: S.osrmDist, osrmDuration: S.osrmDuration
    });
    S.activeFbKey = req._fbKey;
    S.activeReqId = req.id;
    startWaiting(req);
    trackEvent('request_ride', { vehicle: S.selVehicle, mode: S.inputMode });
  } catch (e) {
    if (e && e.message === 'NO_RIDER_IDENTITY') {
      showToast('⚠️ تعذر تجهيز هويتك — أعد تحميل الصفحة');
    } else {
      showToast('❌ في مشكلة في الإرسال — تحقق من الاتصال');
    }
  }
}
window.submitRequest = submitRequest;

// ══════════════════════════════════════════
// شاشة الانتظار + العروض
// ══════════════════════════════════════════
export function startWaiting(req) {
  S.activeReqId = req.id;
  S.activeFbKey = req._fbKey;
  saveRiderSession(req);

  const panel = document.getElementById('offerPanel');
  if (panel) panel.classList.remove('show');

  const info = document.getElementById('waitingTripInfo');
  if (info) {
    info.innerHTML =
      `من: <b>${esc(req.from)}</b> → لـ: <b>${esc(req.to)}</b><br/>` +
      `${req.dist === null || req.dist === undefined ? '—' : esc(req.dist)} كم &nbsp;|&nbsp; ` +
      `عرضك: <b>${money(req.price)} جنيه</b> &nbsp;|&nbsp; ${esc(vNames[req.vehicle] || '')}`;
  }

  const overlay = document.getElementById('waitingOverlay');
  if (overlay) overlay.classList.add('show');

  _watchOffers(req._fbKey);
  _scheduleExpiry(req._fbKey);
}
window.startWaiting = startWaiting;

export function closeWaiting() {
  const overlay = document.getElementById('waitingOverlay');
  if (overlay) overlay.classList.remove('show');
}
window.closeWaiting = closeWaiting;

function _watchOffers(key) {
  if (_offersUnsub) { _offersUnsub(); _offersUnsub = null; }
  if (!key) return;
  _offersUnsub = subscribeOffers(key, offers => {
    S.offersByReq[key] = offers;
    renderOffers(offers);
  });
}

// ★ v30: مزاد متعدد — كل العروض بتظهر، مش آخر عرض بس
export function renderOffers(offers) {
  const panel = document.getElementById('offerPanel');
  const list  = document.getElementById('offerList');
  if (!panel || !list) return;

  if (!offers || !offers.length) { panel.classList.remove('show'); return; }

  list.innerHTML = offers.map(o => `
    <div class="offer-row">
      <div class="offer-driver">
        <div class="offer-avatar">${o.photo ? `<img src="${esc(o.photo)}" alt=""/>` : '🛺'}</div>
        <div class="offer-name">${esc(o.name || 'السائق')}</div>
      </div>
      <div class="offer-price">${money(o.price)} <span>جنيه</span></div>
      <button class="btn-sm btn-accept" data-offer-uid="${esc(o.uid)}">اقبل العرض</button>
    </div>`).join('');

  list.querySelectorAll('[data-offer-uid]').forEach(btn => {
    btn.addEventListener('click', () => acceptOfferUI(btn.getAttribute('data-offer-uid')));
  });

  panel.classList.add('show');
}
window.renderOffers = renderOffers;

export async function acceptOfferUI(driverUid) {
  const key = S.activeFbKey;
  const offers = (S.offersByReq[key] || []);
  const offer = offers.find(o => o.uid === driverUid);
  if (!key || !offer) return;

  const ok = await acceptOffer(key, offer);
  if (!ok) { showToast('⚠️ العرض ده مابقاش متاح — اختار عرض تاني'); return; }

  const panel = document.getElementById('offerPanel');
  if (panel) panel.classList.remove('show');
  closeWaiting();
  showToast('✅ قبلت عرض السواق — في الطريق إليك!');
  trackEvent('accept_offer');

  const req = { ...offer, _fbKey: key, id: S.activeReqId, price: offer.price, status: ST.ACCEPTED };
  if (typeof window.openActiveTripOverlay === 'function') {
    window.openActiveTripOverlay({ ...S.lastReq, ...req, _fbKey: key }, 'rider');
  }
  window.switchRiderTab('mytrips');
}
window.acceptOfferUI = acceptOfferUI;

export async function rejectAllOffers() {
  const key = S.activeFbKey;
  if (!key) return;
  await rejectOffers(key);
  const panel = document.getElementById('offerPanel');
  if (panel) panel.classList.remove('show');
  showToast('رفضت العروض — ننتظر عرض تاني');
  trackEvent('reject_offer');
}
window.rejectAllOffers = rejectAllOffers;

// ══════════════════════════════════════════
// انتهاء وقت الانتظار — من جهاز الراكب نفسه
// ══════════════════════════════════════════
function _scheduleExpiry(key) {
  if (_expireTimer) clearTimeout(_expireTimer);
  if (!key) return;
  _expireTimer = setTimeout(async () => {
    const stillOpen = S.requests.some(r => r._fbKey === key && [ST.PENDING, ST.BIDDING].includes(r.status));
    if (!stillOpen) return;
    const expired = await expireMyRequest(key);
    if (expired) showToast('⏰ انتهى وقت انتظار السائق — تم إلغاء الطلب');
  }, EXPIRE_MS);
}

// ══════════════════════════════════════════
// إلغاء الطلب
// ══════════════════════════════════════════
export async function cancelRequest() {
  const key = S.activeFbKey;
  const req = S.requests.find(r => r._fbKey === key) || S.lastReq;
  const isActive = req && [ST.ACCEPTED, ST.INPROGRESS].includes(req.status);
  if (key) {
    try { await cancelTrip(key, isActive ? 'rider' : 'rider'); } catch (e) {}
  }
  _teardownRider();
  showToast('تم إلغاء الطلب');
}
window.cancelRequest = cancelRequest;

function _teardownRider() {
  if (_offersUnsub) { _offersUnsub(); _offersUnsub = null; }
  if (_expireTimer) { clearTimeout(_expireTimer); _expireTimer = null; }
  S.activeReqId = null; S.activeFbKey = null;
  clearRiderSession();
  closeWaiting();
  const panel = document.getElementById('offerPanel');
  if (panel) panel.classList.remove('show');
  if (typeof window.closeActiveTripOverlay === 'function') window.closeActiveTripOverlay();
  if (typeof window.closeLiveTrack === 'function') window.closeLiveTrack();
  if (typeof window.closeChat === 'function') window.closeChat();
  if (typeof window.hideChatFab === 'function') window.hideChatFab();
  if (typeof window.resetRiderForm === 'function') window.resetRiderForm();
}

// ══════════════════════════════════════════
// استعادة جلسة الراكب بعد الريفرش
// ══════════════════════════════════════════
export async function resumeRiderSession() {
  if (S.activeReqId) return;
  const session = loadRiderSession();
  if (!session || !session.activeFbKey) return;

  // ★ v31: بعد الريفريش قائمة S.requests بتكون لسه فاضية،
  // فبنجيب الطلب من السيرفر بدل ما نمسح الجلسة على طول.
  let req = S.requests.find(r => r._fbKey === session.activeFbKey) || null;
  if (!req) {
    try {
      const snap = await get(ref(db, `${PATHS.requests}/${session.activeFbKey}`));
      if (snap.exists()) req = { ...snap.val(), _fbKey: session.activeFbKey };
    } catch (e) {
      return;                       // مش قادرين نتأكد — نحتفظ بالجلسة
    }
  }
  if (req && isOpen(req.status)) {
    S.activeReqId = req.id;
    S.activeFbKey = req._fbKey;
    const rName  = document.getElementById('rName');
    const rPhone = document.getElementById('rPhone');
    if (rName  && !rName.value)  rName.value  = session.riderName  || '';
    if (rPhone && !rPhone.value) rPhone.value = session.riderPhone || '';
    if ([ST.PENDING, ST.BIDDING].includes(req.status)) startWaiting(req);
    else if (typeof window.openActiveTripOverlay === 'function') window.openActiveTripOverlay(req, 'rider');
    return;
  }
  clearRiderSession();
}

// ══════════════════════════════════════════
// طلباتي — من السيرفر بفلتر riderUid
// ══════════════════════════════════════════
export async function renderMyTrips() {
  const list = document.getElementById('myTripsList');
  if (!list) return;

  const uid = S.riderUid || (S.currentUser && S.currentUser.uid) || null;
  if (!uid) {
    list.innerHTML = '<div class="empty"><i class="ti ti-user-off"></i>تعذر تحديد هويتك — أعد تحميل الصفحة</div>';
    return;
  }

  list.innerHTML = '<div class="empty" style="padding:12px"><i class="ti ti-loader" style="animation:spin 1s linear infinite"></i> جاري تحميل رحلاتك...</div>';

  let trips = [];
  try {
    trips = await fetchMyTrips(uid, 60);
  } catch (e) {
    console.warn('fetchMyTrips failed', e && e.code);
    list.innerHTML = '<div class="empty"><i class="ti ti-alert-triangle"></i>تعذر تحميل الرحلات — تحقق من الاتصال</div>';
    return;
  }

  S.myTrips = trips;
  if (!trips.length) {
    list.innerHTML = '<div class="empty"><i class="ti ti-ticket"></i>مفيش طلبات على الجهاز ده لسه</div>';
    return;
  }

  const active = trips.filter(r => isOpen(r.status));
  const done   = trips.filter(r => !isOpen(r.status));

  let html = '';
  if (active.length) {
    html += '<div class="stitle" style="margin-bottom:8px;margin-top:4px"><i class="ti ti-navigation"></i> رحلاتي النشطة</div>';
    html += active.map(r => _tripCard(r)).join('');
  }
  if (done.length) {
    html += '<div class="stitle" style="margin-bottom:8px;margin-top:12px"><i class="ti ti-history"></i> سجل رحلاتي السابقة</div>';
    html += done.map(r => _tripCard(r)).join('');
  }
  list.innerHTML = html;

  list.querySelectorAll('[data-trip-key]').forEach(card => {
    card.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const key = card.getAttribute('data-trip-key');
      const req = trips.find(t => t._fbKey === key);
      if (!req) return;
      const action = btn.getAttribute('data-action');
      if (action === 'track' && typeof window.openActiveTripOverlay === 'function') {
        S.activeReqId = req.id; S.activeFbKey = key;
        window.openActiveTripOverlay(req, 'rider');
      }
      if (action === 'chat' && typeof window.openChatFor === 'function') {
        window.openChatFor(key, 'rider');
      }
      if (action === 'rate' && typeof window.openRatingModal === 'function') {
        window.openRatingModal(req);
      }
    });
  });
}
window.renderMyTrips = renderMyTrips;

function _tripCard(r) {
  const key = esc(r._fbKey);
  const canTrack = r.status === ST.ACCEPTED || r.status === ST.INPROGRESS;
  const canRate  = r.status === ST.DONE && !r.rated;
  const fare     = num(r.acceptedPrice, num(r.driverOffer, num(r.price, 0)));

  return `
  <div class="rcard${r.status === ST.DONE || r.status === ST.REJECTED ? ' done' : ''}" data-trip-key="${key}">
    <div class="sr-status-row">
      <span style="font-size:13px;color:#888">${esc(r.time || fmtTime(r.id))}</span>${statusBadge(r.status)}
    </div>
    <div class="rroute">من: <b>${esc(r.from)}</b> ← لـ: <b>${esc(r.to)}</b></div>
    <div class="rdist">${esc(r.dist ?? '—')} كم &nbsp;<span class="badge ${vBadge[r.vehicle] || 'bm'}">${esc(vNames[r.vehicle] || '')}</span></div>
    <div class="rprice">${money(fare)} جنيه</div>
    ${(r.driverName && (canTrack || r.status === ST.DONE)) ? `
      <div class="trip-driver-row">
        <div class="trip-driver-avatar">${r.driverPhoto ? `<img src="${esc(r.driverPhoto)}" alt=""/>` : '🛺'}</div>
        <div class="trip-driver-info">
          <div class="trip-driver-name"><i class="ti ti-user-check"></i> ${esc(r.driverName)}</div>
          ${r.driverPhone ? `<div class="trip-driver-phone">${esc(r.driverPhone)}</div>` : ''}
        </div>
        ${r.driverPhone ? `<a href="tel:${esc(r.driverPhone)}" class="atp-call-pill" data-action="none"><i class="ti ti-phone"></i></a>` : ''}
      </div>` : ''}
    ${canTrack ? `
      <button class="btn btn-green" style="margin-top:8px" data-action="track"><i class="ti ti-navigation"></i> تتبع الرحلة الآن</button>
      <button class="btn btn-outline" style="margin-top:6px" data-action="chat"><i class="ti ti-message-circle"></i> الدردشة مع السائق</button>` : ''}
    ${canRate ? `
      <button class="btn btn-outline" style="margin-top:8px;width:auto;padding:8px 18px" data-action="rate"><i class="ti ti-star"></i> قيّم الرحلة</button>` : ''}
    ${(r.status === ST.DONE && r.rated) ? '<div style="font-size:12px;color:var(--muted);margin-top:6px">⭐ شكراً على تقييمك</div>' : ''}
  </div>`;
}
