/* ══════════════════════════════════════════════
   gps-tracker.js — وردان رايد
   تتبع GPS للسائق والراكب وإرسال المواقع لـ Firebase
   ══════════════════════════════════════════════ */

import { db, ref, update } from './firebase-config.js';
import { S } from './state.js';
import {
  driverIcon, smoothMoveMarker, smoothMoveDriverMarker,
  updateLiveTrackDriverPos, updateActiveTripDriverPos, _updateRiderMarker
} from './map-service.js';
import { R } from './runtime.js';

// ══════════════════════════════════════════
// ★ v26: بدء بث موقع السائق الحي (مُوحَّد)
// يُستدعى عند قبول الطلب وعند فتح خريطة الرحلة النشطة
// ══════════════════════════════════════════
export function _startDriverGpsWatch() {
  if (R.driverWatchId !== null) return;  // مسبقاً يعمل
  if (!navigator.geolocation) return;

  const reqKey = S.activeReqFbKey || S.activeFbKey;
  if (!reqKey) return;

  let firstFix = true;

  R.driverWatchId = navigator.geolocation.watchPosition(
    pos => {
      const { latitude: lat, longitude: lng } = pos.coords;

      // إرسال الموقع لـ Firebase
      update(ref(db, 'requests/' + reqKey), {
        driverLoc: { lat, lng, ts: Date.now() }
      }).catch(() => {});

      // تحديث الخريطة الرئيسية للراكب
      smoothMoveDriverMarker(lat, lng);

      // تحديث خريطة التتبع الحي (liveTrackOverlay)
      if (document.getElementById('liveTrackOverlay')?.classList.contains('show')) {
        const req = S.requests.find(r => r._fbKey === reqKey);
        if (req) updateLiveTrackDriverPos(lat, lng, req);
      }

      // تحديث خريطة الرحلة النشطة (activeTripOverlay)
      if (R.activeTripMap) {
        if (!R.atpDriverMarker) {
          R.atpDriverMarker = L.marker([lat, lng], { icon: driverIcon })
            .addTo(R.activeTripMap)
            .bindTooltip('أنت', { direction: 'top', permanent: true });
        } else {
          smoothMoveMarker(R.atpDriverMarker, lat, lng);
        }
        // ركّز الخريطة أول مرة
        if (firstFix) {
          firstFix = false;
          R.activeTripMap.setView([lat, lng], 16);
        }
      }
    },
    err => console.warn('GPS driver watch:', err),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 2000 }
  );
}
window._startDriverGpsWatch = _startDriverGpsWatch;
window.startDriverGpsWatch  = _startDriverGpsWatch;   // ★ v31: الاسم اللي الكود بينده بيه

// ══════════════════════════════════════════
// ★ v27: بدء GPS watch للراكب
// يُرسل موقعه لـ Firebase ويحدّث الخريطة
// ══════════════════════════════════════════
export function _startRiderGpsWatch(centerMap = false) {
  if (R.riderWatchId !== null) return;
  if (!navigator.geolocation) return;
  const reqKey = S.activeFbKey || (S.requests.find(r => r.id === S.activeReqId) || {})._fbKey;
  if (!reqKey) return;

  R.riderWatchId = navigator.geolocation.watchPosition(
    pos => {
      const { latitude: lat, longitude: lng } = pos.coords;

      // أرسل للـ Firebase
      update(ref(db, 'requests/' + reqKey), {
        riderLoc: { lat, lng }
      }).catch(() => {});

      // حدّث ماركر الراكب على خريطته هو
      if (R.activeTripMap) {
        if (!R.atpRiderMarker) {
          R.atpRiderMarker = L.marker([lat, lng], {
            icon: L.divIcon({
              html: '<div style="background:#185FA5;width:16px;height:16px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)"></div>',
              className: '', iconAnchor: [8, 8]
            })
          }).addTo(R.activeTripMap)
            .bindTooltip('أنت', { direction: 'top', permanent: true });
        } else {
          smoothMoveMarker(R.atpRiderMarker, lat, lng);
        }
        if (centerMap) {
          R.activeTripMap.setView([lat, lng], 16);
          centerMap = false;
        }
      }
    },
    err => console.warn('GPS rider watch:', err),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 2000 }
  );
}
window._startRiderGpsWatch = _startRiderGpsWatch;
window.startRiderGpsWatch  = _startRiderGpsWatch;   // ★ v33: الاسم اللي الكود بينده بيه

// ══════════════════════════════════════════
// ★ v33: إيقاف بث GPS (لازم يتوقف بعد انتهاء/إلغاء الرحلة)
// ══════════════════════════════════════════
export function stopDriverGpsWatch() {
  if (R.driverWatchId === null || R.driverWatchId === undefined) return;
  try { navigator.geolocation.clearWatch(R.driverWatchId); } catch (_) {}
  R.driverWatchId = null;
}
window.stopDriverGpsWatch = stopDriverGpsWatch;

export function stopRiderGpsWatch() {
  if (R.riderWatchId === null || R.riderWatchId === undefined) return;
  try { navigator.geolocation.clearWatch(R.riderWatchId); } catch (_) {}
  R.riderWatchId = null;
}
window.stopRiderGpsWatch = stopRiderGpsWatch;

// ══════════════════════════════════════════
// ★ v17.1: PROXIMITY SORTING — ترتيب حسب المسافة
// ══════════════════════════════════════════
export function startDriverProximityWatch() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    pos => {
      S.driverGpsPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      if (typeof window.renderDriver === 'function') window.renderDriver();
    },
    () => {},
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
  );
}
window.startDriverProximityWatch = startDriverProximityWatch;

// ══════════════════════════════════════════
// تحديث موقع السائق عبر Firebase Listener
// يُستدعى من داخل _handleActiveReqUpdates
// ══════════════════════════════════════════
export function handleDriverLocUpdate(req) {
  if (!req || !req.driverLoc) return;
  const { lat, lng } = req.driverLoc;

  // تحديث خريطة الرحلة النشطة
  if (document.getElementById('activeTripOverlay')?.classList.contains('show')) {
    updateActiveTripDriverPos(lat, lng, req);
    if (req.riderLoc) _updateRiderMarker(req.riderLoc.lat, req.riderLoc.lng);
  }

  // تحديث liveTrackOverlay
  if (document.getElementById('liveTrackOverlay')?.classList.contains('show')) {
    updateLiveTrackDriverPos(lat, lng, req);
  }

  // تحديث الخريطة الرئيسية
  smoothMoveDriverMarker(lat, lng);
}
window.handleDriverLocUpdate = handleDriverLocUpdate;
