/* ══════════════════════════════════════════════
   trip.js — وردان رايد
   شاشة الرحلة النشطة، التتبع الحي، تنبيهات الإلغاء
   ══════════════════════════════════════════════
   ★ v30: كل بيانات الرحلة بتتعرض بعد esc()، والستايل
   بقى في style.css بدل ما يتحقن من الجافاسكريبت.
   ══════════════════════════════════════════════ */

import { S, vNames, showToast, clearRiderSession, clearDriverSession } from './state.js';
import { esc, num, money, ST } from './utils.js';
import { haversine, initActiveTripMap, initManualModeMap, smoothMoveMarker, driverIcon } from './map-service.js';
import { watchRequest, completeTrip, startTrip } from './trips.js';
import { R } from './runtime.js';

// صور آمنة فقط
function safeImg(url) {
  const u = String(url || '').trim();
  if (/^https:\/\//i.test(u) || /^data:image\//i.test(u)) return esc(u);
  return '';
}

// ══════════════════════════════════════════
// الشاشة النشطة
// ══════════════════════════════════════════
export function openActiveTripOverlay(req, role) {
  if (!req) return;
  S.currentAtpRole = role;
  const overlay = document.getElementById('activeTripOverlay');
  if (!overlay) return;

  overlay.classList.remove('atp-driver', 'atp-rider');
  overlay.classList.add(role === 'driver' ? 'atp-driver' : 'atp-rider');
  overlay.classList.add('show');
  if (req._fbKey) { S.activeReqFbKey = req._fbKey; S.activeFbKey = req._fbKey; }

  const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };

  set('atpHeaderTitle', role === 'driver' ? '🛺 أنت السائق — رحلة نشطة' : '📍 تتبع سائقك — رحلة نشطة');
  set('atpHeaderSub', `${req.from || ''} ← ${req.to || ''}`);
  set('atpDist', req.osrmDist || req.dist || '—');
  set('atpETA',  req.osrmDuration || '—');
  set('atpPrice', money(num(req.acceptedPrice, num(req.price))));

  const roleBadge = document.getElementById('atpRoleBadge');
  if (roleBadge) roleBadge.textContent = role === 'driver' ? '🟢 وضع السائق' : '🔵 وضع الراكب';

  const card = document.getElementById('atpPersonCard');
  if (card) card.setAttribute('data-role', role);

  const startBtn = document.getElementById('atpStartBtn');
  const doneBtn  = document.getElementById('atpDoneBtn');
  const cancelBtn = document.getElementById('atpCancelBtn');
  const callBtn   = document.getElementById('atpCallBtn');
  const avatarEl  = document.getElementById('atpPersonAvatar');
  const vehicleEl = document.getElementById('atpPersonVehicle');

  if (role === 'driver') {
    set('atpPersonCardLabel', '👤 بيانات الراكب');
    set('atpPersonName', req.name || 'الراكب');
    set('atpPersonSub',  req.phone || '');
    if (vehicleEl) { vehicleEl.textContent = vNames[req.vehicle] || ''; vehicleEl.style.display = 'inline-block'; }
    if (avatarEl) avatarEl.innerHTML = '👤';
    if (callBtn) {
      callBtn.href = req.phone ? `tel:${esc(req.phone)}` : '#';
      callBtn.style.opacity = req.phone ? '1' : '0.4';
    }
    if (startBtn) {
      startBtn.style.display = req.status === ST.ACCEPTED ? 'flex' : 'none';
      startBtn.onclick = () => window.atpStartAction();
    }
    if (doneBtn) {
      doneBtn.style.display = req.status === ST.INPROGRESS ? 'flex' : 'none';
      doneBtn.onclick = () => window.doneReq(req.id);
    }
    if (cancelBtn) { cancelBtn.textContent = '❌ إلغاء الرحلة'; cancelBtn.onclick = () => window.atpCancelAction(); }
    set('atpStatusTxt', req.status === ST.INPROGRESS ? '🚀 الرحلة جارية' : '⏳ في انتظار بدء الرحلة');
  } else {
    set('atpPersonCardLabel', '🛺 بيانات السائق');
    set('atpPersonName', req.driverName || 'السائق');
    set('atpPersonSub',  req.driverPhone || 'جاري الاتصال...');
    if (vehicleEl) vehicleEl.style.display = 'none';
    if (avatarEl) {
      const img = safeImg(req.driverPhoto);
      avatarEl.innerHTML = img ? `<img src="${img}" style="width:100%;height:100%;object-fit:cover;border-radius:50%" alt=""/>` : '🛺';
    }
    if (callBtn) {
      callBtn.href = req.driverPhone ? `tel:${esc(req.driverPhone)}` : '#';
      callBtn.style.opacity = req.driverPhone ? '1' : '0.4';
    }
    if (startBtn) startBtn.style.display = 'none';
    if (doneBtn) {
      doneBtn.style.display = req.status === ST.INPROGRESS ? 'flex' : 'none';
      doneBtn.onclick = () => window.atpRiderDoneAction();
    }
    if (cancelBtn) { cancelBtn.textContent = '❌ إلغاء الطلب'; cancelBtn.onclick = () => window.atpCancelAction(); }
    set('atpStatusTxt', req.status === ST.INPROGRESS ? '🚀 الرحلة في الطريق!' : '⏳ السائق في الطريق إليك');
  }

  // خريطة نظيفة في كل مرة
  if (R.activeTripMap) {
    [R.atpDriverMarker, R.atpRiderMarker, R.atpFromMarker, R.atpToMarker, R.atpRouteLine].forEach(l => {
      if (l) { try { R.activeTripMap.removeLayer(l); } catch (e) {} }
    });
    try { R.activeTripMap.remove(); } catch (e) {}
    R.activeTripMap = R.atpDriverMarker = R.atpRiderMarker = R.atpFromMarker = R.atpToMarker = R.atpRouteLine = null;
    if (R.riderWatchId !== null) { navigator.geolocation.clearWatch(R.riderWatchId); R.riderWatchId = null; }
  }
  const mapEl = document.getElementById('activeTripMap');
  if (mapEl) { mapEl.innerHTML = ''; mapEl.className = ''; }

  setTimeout(() => {
    const isManual = !req.fromLat || !req.fromLng || !req.toLat || !req.toLng;
    if (isManual) {
      initManualModeMap(req, role, r => {
        if (r === 'rider' && typeof window.startRiderGpsWatch === 'function') window.startRiderGpsWatch(true);
        if (r === 'driver' && typeof window.startDriverGpsWatch === 'function') window.startDriverGpsWatch();
      });
    } else {
      initActiveTripMap(req, role);
      if (role === 'rider' && typeof window.startRiderGpsWatch === 'function') window.startRiderGpsWatch();
      if (R.activeTripMap) R.activeTripMap.invalidateSize();
    }
  }, 250);

  // ★ v37.3: اشتراك رسائل الشات فور فتح شاشة الرحلة (راكب أو سائق)
  S.chatRole = role === 'driver' ? 'driver' : 'rider';
  const _chatKey = req._fbKey || S.activeReqFbKey;
  if (_chatKey && typeof window.subscribeChat === 'function') window.subscribeChat(_chatKey);

  if (typeof window.showChatFab === 'function') window.showChatFab();
  if (req._fbKey) _subscribeToLiveLocations(req._fbKey, role);
}
window.openActiveTripOverlay = openActiveTripOverlay;

export function closeActiveTripOverlay() {
  const overlay = document.getElementById('activeTripOverlay');
  if (overlay) overlay.classList.remove('show');
  S.inlineChatOpen = false;
  const panel = document.getElementById('atpChatPanel');
  if (panel) panel.classList.remove('open');
  if (R.liveLocUnsub) { R.liveLocUnsub(); R.liveLocUnsub = null; }
  if (R.riderWatchId !== null) { navigator.geolocation.clearWatch(R.riderWatchId); R.riderWatchId = null; }
  if (R.activeTripMap) {
    [R.atpDriverMarker, R.atpRiderMarker, R.atpFromMarker, R.atpToMarker, R.atpRouteLine].forEach(l => {
      if (l) { try { R.activeTripMap.removeLayer(l); } catch (e) {} }
    });
    try { R.activeTripMap.remove(); } catch (e) {}
    R.activeTripMap = R.atpDriverMarker = R.atpRiderMarker = R.atpFromMarker = R.atpToMarker = R.atpRouteLine = null;
  }
  S.currentAtpRole = null;
  if (S.activeTab === 'driver' && typeof window.switchDriverTab === 'function') window.switchDriverTab('requests');
}
window.closeActiveTripOverlay = closeActiveTripOverlay;

export function reopenActiveTripOverlay() {
  const uid = S.currentUser ? S.currentUser.uid : null;
  const mine = S.requests.find(r =>
    [ST.ACCEPTED, ST.INPROGRESS].includes(r.status) && (r.driverUid === uid || r.acceptedByUid === uid));
  if (mine) openActiveTripOverlay(mine, 'driver');
  else showToast('ℹ️ لا توجد رحلة نشطة');
}
window.reopenActiveTripOverlay = reopenActiveTripOverlay;

// ══════════════════════════════════════════
// تحديثات مباشرة على الطلب النشط
// ══════════════════════════════════════════
function _subscribeToLiveLocations(fbKey, role) {
  if (R.liveLocUnsub) { R.liveLocUnsub(); R.liveLocUnsub = null; }
  R.liveLocUnsub = watchRequest(fbKey, data => {
    if (!data) return;

    if (role === 'driver' && data.riderLoc) {
      if (typeof window.updateRiderMarker === 'function') window.updateRiderMarker(data.riderLoc.lat, data.riderLoc.lng);
    }
    if (role === 'rider' && data.driverLoc && R.activeTripMap) {
      if (!R.atpDriverMarker) {
        R.atpDriverMarker = L.marker([data.driverLoc.lat, data.driverLoc.lng], { icon: driverIcon })
          .addTo(R.activeTripMap)
          .bindTooltip('السائق', { direction: 'top', permanent: false });
      } else {
        smoothMoveMarker(R.atpDriverMarker, data.driverLoc.lat, data.driverLoc.lng);
      }
      if (data.fromLat) {
        const d = Math.round(haversine(data.driverLoc.lat, data.driverLoc.lng, data.fromLat, data.fromLng) * 10) / 10;
        const el = document.getElementById('atpStatusTxt');
        if (el) el.textContent = d < 0.05 ? '✅ السائق وصل!' : `🛺 السائق على بُعد ${d} كم`;
      }
      if (R.atpRiderMarker) {
        try {
          R.activeTripMap.fitBounds([R.atpDriverMarker.getLatLng(), R.atpRiderMarker.getLatLng()],
            { padding: [50, 50], maxZoom: 17, animate: true });
        } catch (e) {}
      }
    }

    if (data.status === ST.INPROGRESS) {
      const startBtn = document.getElementById('atpStartBtn');
      const doneBtn  = document.getElementById('atpDoneBtn');
      if (startBtn) startBtn.style.display = 'none';
      if (doneBtn) {
        doneBtn.style.display = 'flex';
        doneBtn.onclick = role === 'driver'
          ? () => window.doneReq(data.id)
          : () => window.atpRiderDoneAction();
      }
    }

    if (data.status === ST.CANCELLED_BY_DRIVER && role === 'rider') {
      if (R.liveLocUnsub) { R.liveLocUnsub(); R.liveLocUnsub = null; }
      closeActiveTripOverlay();
      if (typeof window.closeChat === 'function') window.closeChat();
      if (typeof window.hideChatFab === 'function') window.hideChatFab();
      clearRiderSession();
      S.activeReqId = null; S.activeFbKey = null;
      _showCancelledByDriverAlert(data);
    }

    if (data.status === ST.CANCELLED_BY_RIDER && role === 'driver') {
      if (R.liveLocUnsub) { R.liveLocUnsub(); R.liveLocUnsub = null; }
      S.activeReqFbKey = null; S.activeFbKey = null;
      closeActiveTripOverlay();
      if (typeof window.closeChat === 'function') window.closeChat();
      if (typeof window.hideChatFab === 'function') window.hideChatFab();
      clearDriverSession();
      if (R.driverWatchId !== null) { navigator.geolocation.clearWatch(R.driverWatchId); R.driverWatchId = null; }
      _showCancelledByRiderAlert(data);
    }
  });
}

// ══════════════════════════════════════════
// تأكيد انتهاء الرحلة من الراكب
// ══════════════════════════════════════════
export async function atpRiderDoneAction() {
  const key = S.activeReqFbKey || S.activeFbKey;
  if (!key) { showToast('⚠️ لا توجد رحلة نشطة'); return; }
  if (!confirm('هل تريد تأكيد انتهاء الرحلة؟')) return;

  const res = await completeTrip(key, 'rider');
  if (res.ok) showToast('✅ تم تأكيد انتهاء الرحلة');
  else        showToast('ℹ️ الرحلة مسجلة كمنتهية بالفعل');

  if (typeof window.closeChat === 'function') window.closeChat();
  if (typeof window.hideChatFab === 'function') window.hideChatFab();
  clearRiderSession();
  closeActiveTripOverlay();
  if (typeof window.renderMyTrips === 'function') window.renderMyTrips();
}
window.atpRiderDoneAction = atpRiderDoneAction;

// ══════════════════════════════════════════
// بدء الرحلة وإنهاؤها من أوفرلاي الرحلة النشطة
// ★ v31: الزرارين دول كانوا في HTML من غير أي معالج
// ══════════════════════════════════════════
export async function atpStartAction() {
  const key = S.activeReqFbKey || S.activeFbKey;
  if (!key) { showToast('⚠️ لا توجد رحلة نشطة'); return; }
  const uid = (S.currentUser && !S.currentUser.isAnonymous) ? S.currentUser.uid : null;
  const ok = await startTrip(key, uid);
  if (ok) {
    showToast('🚀 بدأت الرحلة');
    if (typeof window.startDriverGpsWatch === 'function') window.startDriverGpsWatch();
  } else {
    showToast('ℹ️ مش ممكن بدء الرحلة دلوقتي');
  }
}
window.atpStartAction = atpStartAction;

export function atpDoneAction() {
  const mode = localStorage.getItem('wrdnAppMode') || 'rider';
  if (mode === 'driver' && typeof window.doneReq === 'function') return window.doneReq(S.activeReqId);
  if (typeof window.atpRiderDoneAction === 'function') return window.atpRiderDoneAction();
}
window.atpDoneAction = atpDoneAction;

// ══════════════════════════════════════════
// تنبيهات الإلغاء
// ══════════════════════════════════════════
function _showCancelledByDriverAlert(req) {
  const old = document.getElementById('cancelAlertOverlay');
  if (old) old.remove();
  const el = document.createElement('div');
  el.id = 'cancelAlertOverlay';
  el.className = 'cancel-alert-overlay';
  el.innerHTML = `
    <div class="cancel-alert-card">
      <div class="cancel-alert-icon">🚫</div>
      <h3>ألغى السائق الرحلة</h3>
      <p>للأسف ألغى السائق "${esc(req.driverName || 'السائق')}" الرحلة.<br>يمكنك طلب رحلة جديدة.</p>
      <button id="cancelAlertOk" class="btn btn-green">حسناً — طلب رحلة جديدة</button>
    </div>`;
  document.body.appendChild(el);
  const ok = document.getElementById('cancelAlertOk');
  if (ok) ok.addEventListener('click', () => {
    el.remove();
    if (typeof window.resetRiderForm === 'function') window.resetRiderForm();
  });
}

function _showCancelledByRiderAlert(req) {
  showToast(`🚫 الراكب ${req.name || ''} ألغى الرحلة`);
  if (typeof window.sendBrowserNotification === 'function') {
    window.sendBrowserNotification('🚫 الراكب ألغى الرحلة',
      (req.name || 'الراكب') + ' ألغى الرحلة من ' + (req.from || ''), 'rider-cancel');
  }
}

// ══════════════════════════════════════════
// التتبع الحي القديم (liveTrackOverlay)
// ══════════════════════════════════════════
export function openLiveTrack(req) {
  const overlay = document.getElementById('liveTrackOverlay');
  if (!overlay) return;
  overlay.classList.add('show');

  const nameEl = document.getElementById('ltoDriverName');
  const phoneEl = document.getElementById('ltoDriverPhone');
  const callBtn = document.getElementById('ltoCallBtn');
  const phone = req.driverPhone || '';
  if (nameEl) nameEl.textContent = req.driverName || 'السائق';
  if (phoneEl) phoneEl.textContent = phone || 'رقم الهاتف غير متاح';
  if (callBtn) {
    callBtn.href = phone ? `tel:${esc(phone)}` : '#';
    callBtn.style.pointerEvents = phone ? 'auto' : 'none';
    callBtn.style.opacity = phone ? '1' : '0.5';
  }
  if (typeof window.showChatFab === 'function') window.showChatFab();
}
window.openLiveTrack = openLiveTrack;

export function closeLiveTrack() {
  const overlay = document.getElementById('liveTrackOverlay');
  if (overlay) overlay.classList.remove('show');
}
window.closeLiveTrack = closeLiveTrack;
