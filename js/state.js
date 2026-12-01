/* ══════════════════════════════════════════════
   state.js — وردان رايد
   إدارة الحالة — المصدر الوحيد للبيانات (Single Source of Truth)
   لا يستورد من أي ملف آخر في المشروع
   ══════════════════════════════════════════════ */

import { esc } from './utils.js';

// ══════════════════════════════════════════
// CONSTANTS
// ══════════════════════════════════════════
export const WARDAN               = { lat: 30.3192, lng: 30.8367 };
export const vNames               = { motorbike:'موتوسيكل', tuk:'توك توك', tri:'تروسيكل' };
export const vBadge               = { motorbike:'bm', tuk:'bt', tri:'br' };
export const HAVERSINE_ROAD_FACTOR = 1.5;

// ★ v30: مسارات قاعدة البيانات في مكان واحد
export const PATHS = {
  requests:    'requests',
  offers:      'offers',       // requests/{key}/offers/{driverUid}
  messages:    'messages',     // requests/{key}/messages
  drivers:     'drivers',
  settlements: 'settlements',
  archive:     'archive'
};

// ★ v19: قائمة أماكن وردان ومنشأة القناطر المعروفة
export const WARDAN_PLACES = [
  // ——— وردان ———
  { name:'ميدان وردان',            icon:'🏛️', lat:30.3192, lng:30.8367 },
  { name:'مدرسة وردان الإعدادية',  icon:'🏫', lat:30.3200, lng:30.8360 },
  { name:'مدرسة وردان الابتدائية', icon:'🏫', lat:30.3185, lng:30.8372 },
  { name:'مسجد وردان الكبير',      icon:'🕌', lat:30.3196, lng:30.8374 },
  { name:'عيادة الوحدة الصحية',    icon:'🏥', lat:30.3188, lng:30.8355 },
  { name:'سوق وردان اليومي',       icon:'🛒', lat:30.3183, lng:30.8381 },
  { name:'محطة وقود وردان',        icon:'⛽', lat:30.3175, lng:30.8390 },
  { name:'بنك الأهلي - وردان',     icon:'🏦', lat:30.3202, lng:30.8350 },
  { name:'مركز الشباب - وردان',    icon:'⚽', lat:30.3210, lng:30.8345 },
  { name:'الحي الجنوبي - وردان',   icon:'🏘️', lat:30.3170, lng:30.8375 },
  { name:'الحي الشمالي - وردان',   icon:'🏘️', lat:30.3215, lng:30.8358 },
  { name:'الحي الغربي - وردان',    icon:'🏘️', lat:30.3190, lng:30.8340 },
  { name:'ترعة وردان',             icon:'💧', lat:30.3205, lng:30.8395 },
  // ——— منشأة القناطر ———
  { name:'ميدان منشأة القناطر',    icon:'🏛️', lat:30.3150, lng:30.8450 },
  { name:'سوق منشأة القناطر',      icon:'🛒', lat:30.3145, lng:30.8460 },
  { name:'مستشفى منشأة القناطر',   icon:'🏥', lat:30.3160, lng:30.8440 },
  { name:'مركز منشأة القناطر',     icon:'🏢', lat:30.3155, lng:30.8455 },
  { name:'محطة منشأة القناطر',     icon:'🚌', lat:30.3140, lng:30.8470 },
  // ——— طرق وصلات ———
  { name:'الطريق الزراعي الرئيسي', icon:'🛣️', lat:30.3220, lng:30.8420 },
  { name:'كوبري وردان',            icon:'🌉', lat:30.3230, lng:30.8400 },
  { name:'كوبري منشأة القناطر',    icon:'🌉', lat:30.3130, lng:30.8480 },
];

// ══════════════════════════════════════════
// GLOBAL STATE OBJECT
// ══════════════════════════════════════════
export const S = {
  // Firebase
  fbReady:            false,

  // Core data
  requests:           [],          // الطلبات المفتوحة فقط (من الاستعلامات المفلترة)
  myTrips:            [],          // رحلات الراكب (riderUid)
  myDoneTrips:        [],          // رحلات السائق المنتهية
  driverSettlements:  [],          // تسويات السائق
  drivers:            {},          // للأدمن فقط

  // Rider state
  activeReqId:        null,
  activeFbKey:        null,
  riderUid:           null,        // ★ v30: هوية الراكب = auth.uid (تسجيل مجهول)
  _activeReqUnsub:    null,

  // Offers (مزاد متعدد)
  offersByReq:        {},          // fbKey -> [{uid, price, name, ts}]
  _offersUnsub:       null,
  _offersReqKey:      null,

  // Driver state
  activeReqFbKey:     null,
  driverCurrentPos:   null,
  myOffers:           {},          // fbKey -> سعري أنا

  // Auth
  currentUser:        null,
  currentDriverData:  null,
  authPurpose:        null,
  avatarFileData:     null,

  // Vehicle
  selVehicle:         'motorbike',

  // Map (rider form)
  mapMode:            'from',
  fromLL:             null,
  toLL:               null,
  mapSectionOpen:     false,
  inputMode:          'manual',    // 'manual' | 'map'

  // Map markers
  map:                null,
  fromMarker:         null,
  toMarker:           null,
  routeLine:          null,
  driverLeafletMarker:null,
  interpolTimer:      null,
  driverTargetLL:     null,

  // OSRM
  osrmDist:           null,
  osrmDuration:       null,

  // Live Track
  liveTrackMap:       null,
  liveTrackDriverM:   null,
  liveTrackFromM:     null,
  liveTrackToM:       null,
  liveTrackRoute:     null,

  // Active Trip Overlay
  activeTripMap:      null,
  currentAtpRole:     null,
  atpDriverMarker:    null,
  atpRiderMarker:     null,
  atpFromMarker:      null,
  atpToMarker:        null,
  atpRouteLine:       null,
  _liveLocUnsub:      null,
  riderWatchId:       null,
  driverWatchId:      null,

  // GPS / Proximity
  driverGpsPos:       null,
  driverCompact:      false,

  // Chat
  chatUnsubscribe:    null,
  chatReqKey:         null,
  chatRole:           null,
  chatUnreadCount:    0,
  lastChatMsgCount:   0,
  inlineChatOpen:     false,
  chatNotifTimer:     null,

  // Rating
  selectedRating:     0,
  ratingReqId:        null,
  ratingDriverUid:    null,

  // Notifications
  _lastPendingCount:  0,
  _lastNotifTime:     0,

  // Geocoding debounce
  geoDebounceFrom:    null,
  geoDebounceeTo:     null,

  // PWA
  pwaInstallEvent:    null,

  // UI
  activeTab:          'rider',
  adminEmailSearch:   ''
};

// ══════════════════════════════════════════
// SESSION HELPERS — الراكب
// ★ v30: الهوية بقت auth.uid (تسجيل مجهول) مش رقم الموبايل
// ══════════════════════════════════════════
export function saveRiderSession(req) {
  if (!req) return;
  try {
    localStorage.setItem('wrdnRiderSession', JSON.stringify({
      activeReqId:  req.id,
      activeFbKey:  req._fbKey || null,
      riderName:    req.name  || '',
      riderPhone:   req.phone || '',
      savedAt:      Date.now()
    }));
  } catch (e) {}
}
export function clearRiderSession() {
  try { localStorage.removeItem('wrdnRiderSession'); } catch (e) {}
}
export function loadRiderSession() {
  try {
    const raw = localStorage.getItem('wrdnRiderSession');
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (Date.now() - s.savedAt > 4 * 60 * 60 * 1000) { clearRiderSession(); return null; }
    return s;
  } catch (e) { return null; }
}

// SESSION HELPERS — السائق
export function saveDriverSession(fbKey) {
  if (!fbKey) return;
  try {
    localStorage.setItem('wrdnDriverSession', JSON.stringify({ activeReqFbKey: fbKey, savedAt: Date.now() }));
  } catch (e) {}
}
export function clearDriverSession() {
  try { localStorage.removeItem('wrdnDriverSession'); } catch (e) {}
}
export function loadDriverSession() {
  try {
    const raw = localStorage.getItem('wrdnDriverSession');
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (Date.now() - s.savedAt > 4 * 60 * 60 * 1000) { clearDriverSession(); return null; }
    return s;
  } catch (e) { return null; }
}

// ══════════════════════════════════════════
// UTILITY FUNCTIONS
// ══════════════════════════════════════════

// Toast
export function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(t._t);
  t._t = setTimeout(() => { t.style.display = 'none'; }, 3200);
}
window.showToast = showToast;

// Status Badge — النص عربي ثابت، مفيش بيانات مستخدم هنا
export function statusBadge(s) {
  return {
    pending:             '<span class="badge bs-pending">⏳ ينتظر</span>',
    bidding:             '<span class="badge" style="background:#EEF0FF;color:#4346A8">💬 عرض سعر</span>',
    accepted:            '<span class="badge bs-accepted">✓ مقبول</span>',
    inprogress:          '<span class="badge" style="background:#E0F2FE;color:#0369a1">🚀 جارية</span>',
    rejected:            '<span class="badge bs-rejected">✕ مرفوض</span>',
    cancelled_by_driver: '<span class="badge bs-rejected">🚫 ألغاها السائق</span>',
    cancelled_by_system: '<span class="badge bs-rejected">⏰ انتهى وقت الانتظار</span>',
    cancelled_by_rider:  '<span class="badge bs-rejected">🚫 ألغاها الراكب</span>',
    done:                '<span class="badge bs-done">✔ منتهي</span>',
    completed:           '<span class="badge bs-done">✔ منتهي</span>'
  }[s] || '';
}

// Escape HTML — يبقى متاح للتوافق مع أي كود قديم
export function escapeHtml(str) { return esc(str); }

// Notification Sound
export function playNotifSound() {
  try {
    const ctx  = new (window.AudioContext || window.webkitAudioContext)();
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(880,  ctx.currentTime);
    osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.1);
    osc.frequency.setValueAtTime(880,  ctx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.4);
  } catch (e) {}
}
