/* ══════════════════════════════════════════════
   state.js — وردان رايد
   إدارة الحالة — المصدر الوحيد للبيانات (Single Source of Truth)
   لا يستورد من أي ملف آخر في المشروع
   ══════════════════════════════════════════════ */

// ══════════════════════════════════════════
// CONSTANTS
// ══════════════════════════════════════════
export const WARDAN               = { lat: 30.3192, lng: 30.8367 };
export const vNames               = { motorbike:'موتوسيكل', tuk:'توك توك', tri:'تروسيكل' };
export const vBadge               = { motorbike:'bm', tuk:'bt', tri:'br' };
export const HAVERSINE_ROAD_FACTOR = 1.5;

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
// GLOBAL STATE OBJECT — كل المتغيرات العامة
// يُستخدم كمرجع مشترك بين جميع الوحدات
// ══════════════════════════════════════════
export const S = {
  // Firebase
  fbReady:            false,

  // Core data
  requests:           [],
  drivers:            {},

  // Rider state
  activeReqId:        null,
  activeFbKey:        null,        // ★ v17: مفتاح Firebase للطلب النشط
  _activeReqUnsub:    null,        // ★ v28: listener مباشر للطلب النشط

  // Driver state
  activeReqFbKey:     null,        // مفتاح الرحلة النشطة للسائق
  driverCurrentPos:   null,        // موقع السائق الحالي (GPS)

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

  // Live Track (old overlay)
  liveTrackMap:       null,
  liveTrackDriverM:   null,
  liveTrackFromM:     null,
  liveTrackToM:       null,
  liveTrackRoute:     null,

  // Active Trip Overlay (v17.1+)
  activeTripMap:      null,
  currentAtpRole:     null,        // ★ v27: 'driver' | 'rider'
  atpDriverMarker:    null,
  atpRiderMarker:     null,        // ★ v26: ماركر الراكب اللحظي
  atpFromMarker:      null,
  atpToMarker:        null,
  atpRouteLine:       null,
  _liveLocUnsub:      null,        // ★ v27: listener مباشر للمواقع
  riderWatchId:       null,        // ★ v26: GPS watch للراكب
  driverWatchId:      null,        // GPS watch للسائق

  // GPS / Proximity
  driverGpsPos:       null,
  // UI prefs
  driverCompact:     false,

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
};

// ══════════════════════════════════════════
// ★ v20: SESSION HELPERS — الراكب
// ══════════════════════════════════════════
export function saveRiderSession(req) {
  if (!req) return;
  localStorage.setItem('wrdnRiderSession', JSON.stringify({
    activeReqId:  req.id,
    activeFbKey:  req._fbKey || null,
    riderId:      'rider_' + req.phone,
    riderName:    req.name,
    riderPhone:   req.phone,
    savedAt:      Date.now()
  }));
}
export function clearRiderSession() {
  localStorage.removeItem('wrdnRiderSession');
}
export function loadRiderSession() {
  try {
    const raw = localStorage.getItem('wrdnRiderSession');
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (Date.now() - s.savedAt > 4 * 60 * 60 * 1000) { clearRiderSession(); return null; }
    return s;
  } catch(e) { return null; }
}

// ★ v20: SESSION HELPERS — السائق
export function saveDriverSession(fbKey) {
  if (!fbKey) return;
  localStorage.setItem('wrdnDriverSession', JSON.stringify({
    activeReqFbKey: fbKey,
    savedAt:        Date.now()
  }));
}
export function clearDriverSession() {
  localStorage.removeItem('wrdnDriverSession');
}
export function loadDriverSession() {
  try {
    const raw = localStorage.getItem('wrdnDriverSession');
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (Date.now() - s.savedAt > 4 * 60 * 60 * 1000) { clearDriverSession(); return null; }
    return s;
  } catch(e) { return null; }
}

// ══════════════════════════════════════════
// UTILITY FUNCTIONS — دوال مستقلة بلا استيراد
// ══════════════════════════════════════════

// Toast
export function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(t._t);
  t._t = setTimeout(() => t.style.display = 'none', 3200);
}
window.showToast = showToast;

// Status Badge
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

// ★ v28: حساب عمر الطلب
export function _timeAgo(ts) {
  if (!ts) return '';
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'الآن';
  if (mins < 60) return `منذ ${mins} دقيقة`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `منذ ${hrs} ساعة`;
  return `منذ ${Math.floor(hrs / 24)} يوم`;
}
export function _reqAgeColor(ts) {
  if (!ts) return '#888';
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins >= 20) return '#c0392b';
  if (mins >= 10) return '#e67e22';
  return '#1D9E75';
}

// Escape HTML
export function escapeHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}

// Notification Sound
export function playNotifSound() {
  try {
    const ctx  = new AudioContext();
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
  } catch(e) {}
}
