/* ══════════════════════════════════════════════
   runtime.js — وردان رايد
   ★ v30: مفصول عن state.js بقصد.
   state.js فيه بيانات التطبيق (طلبات، مستخدم، إعدادات).
   runtime.js فيه مقابض التشغيل: خرائط Leaflet، ماركرات،
   مؤقتات، مستمعو Firebase، وأي حاجة بتتمسك في الـ DOM.
   الفصل ده بيخلي الحالة قابلة للاختبار والقراءة.
   ══════════════════════════════════════════════ */

export const R = {
  // الخريطة الرئيسية
  map:                 null,
  fromMarker:          null,
  toMarker:            null,
  routeLine:           null,
  driverLeafletMarker: null,
  interpolTimer:       null,
  driverTargetLL:      null,

  // التتبع الحي
  liveTrackMap:        null,
  liveTrackDriverM:    null,
  liveTrackFromM:      null,
  liveTrackToM:        null,
  liveTrackRoute:      null,

  // شاشة الرحلة النشطة
  activeTripMap:       null,
  atpDriverMarker:     null,
  atpRiderMarker:      null,
  atpFromMarker:       null,
  atpToMarker:         null,
  atpRouteLine:        null,

  // مستمعو Firebase
  liveLocUnsub:        null,
  offersUnsub:         null,
  activeReqUnsub:      null,
  chatUnsubscribe:     null,
  driversUnsub:        null,

  // GPS
  riderWatchId:        null,
  driverWatchId:       null,

  // مؤقتات
  chatNotifTimer:      null,
  geoDebounceFrom:     null,
  geoDebounceTo:       null,

  // PWA
  pwaInstallEvent:     null
};
