/* ══════════════════════════════════════════════
   app-main.js — وردان رايد
   نقطة الدخول الرئيسية — يربط جميع الوحدات ببعضها
   ══════════════════════════════════════════════ */

import { db, auth, ref, onValue, setPersistence, browserLocalPersistence } from './firebase-config.js';
import { S } from './state.js';
import { initMap, loadSettings, calcDistPrice } from './map-service.js';
import { startDriverProximityWatch } from './gps-tracker.js';
import { registerOnChangeCallback, initDriversListener } from './firebase-listeners.js';
import {
  onRequestsChanged,
  loadRemoteConfig,
  initAuthState,
  initFbStatus,
  initNetworkStatus,
  initPWA,
  initServiceWorker,
  showDriverContent,
  checkFCMBanner,
  _notifyDriverNewRequest
} from './ui-handlers.js';

// ══════════════════════════════════════════
// BOOT — نقطة الانطلاق عند تحميل الصفحة
// ══════════════════════════════════════════
document.addEventListener('DOMContentLoaded', async () => {

  // 1. تسجيل Service Worker + PWA
  initServiceWorker();
  initPWA();
  initNetworkStatus();

  // 2. ربط الـ callback المركزي من firebase-listeners → ui-handlers
  //    يمنع الاعتمادية الدائرية ويضمن تحديث الواجهة عند أي تغيير
  registerOnChangeCallback(onRequestsChanged);

  // 3. إشعار السائق بالطلبات الجديدة (يُضاف كـ callback ثانٍ)
  registerOnChangeCallback(() => {
    const pending = S.requests.filter(r => r.status === 'pending' || r.status === 'bidding');
    _notifyDriverNewRequest(pending);
  });

  // 4. مراقبة حالة الاتصال بـ Firebase
  initFbStatus();

  // 5. تهيئة Auth مع persistence (يحافظ على تسجيل الدخول بعد الريفرش)
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch(e) {
    console.warn('Auth persistence failed:', e);
  }
  initAuthState();

  // 6. مراقبة بيانات السائقين
  initDriversListener(drivers => {
    // تحديث لوحة الأدمن إذا كانت مفتوحة
    const adminDash = document.getElementById('adminDash');
    if (adminDash && adminDash.classList.contains('show') && typeof window.openAdmin === 'function') {
      window.openAdmin();
    }
  });

  // 7. تحميل Remote Config (أسعار الكيلومتر)
  const rcOk = await loadRemoteConfig();
  if (!rcOk) return; // التطبيق متوقف

  // 8. تحميل الإعدادات المحلية
  loadSettings();

  // 9. تهيئة خريطة Leaflet الرئيسية
  initMap();

  // 10. حساب السعر الابتدائي
  calcDistPrice();

  // 11. تطبيق الوضع المحفوظ (سائق / راكب)
  const savedMode = localStorage.getItem('wrdnAppMode') || 'rider';
  window._applyAppMode(savedMode);

  // 12. البحث عن موقع السائق إذا كان في وضع السائق
  if (savedMode === 'driver') {
    startDriverProximityWatch();
  }

  // 13. إغلاق قوائم الإيحاء عند الضغط خارجها
  document.addEventListener('click', e => {
    if (!e.target.closest('.geo-suggest-wrap') && !e.target.closest('input')) {
      document.querySelectorAll('.geo-suggest').forEach(b => {
        b.classList.remove('show'); b.innerHTML = '';
      });
    }
    if (!e.target.closest('#accountMenu') && !e.target.closest('#userChip')) {
      const menu = document.getElementById('accountMenu');
      if (menu) menu.style.display = 'none';
    }
  });

  // 14. Android Back Button (PWA / WebView)
  window.addEventListener('popstate', () => {
    const overlays = [
      { id: 'activeTripOverlay', closeFn: window.closeActiveTripOverlay },
      { id: 'liveTrackOverlay',  closeFn: window.closeLiveTrack         },
      { id: 'chatOverlay',       closeFn: window.closeChat              },
      { id: 'ratingModal',       closeFn: window.closeRatingModal       },
      { id: 'profileModal',      closeFn: window.closeProfileModal      },
      { id: 'authModal',         closeFn: window.closeAuthModal         },
      { id: 'adminDash',         closeFn: window.closeAdmin             },
    ];
    for (const { id, closeFn } of overlays) {
      const el = document.getElementById(id);
      if (el && (el.classList.contains('show') || el.style.display === 'block')) {
        if (typeof closeFn === 'function') closeFn();
        history.pushState(null, '', location.href);
        return;
      }
    }
  });
  history.pushState(null, '', location.href);

  // 15. إعداد حقول السعر اليدوي لمزامنة السعر
  const manualPriceInput = document.getElementById('manualPriceInput');
  if (manualPriceInput) {
    manualPriceInput.addEventListener('input', () => {
      window.syncManualPrice(manualPriceInput.value);
    });
  }

  // 16. Enter key لإرسال رسائل الدردشة
  const chatInput       = document.getElementById('chatInput');
  const atpInlineInput  = document.getElementById('atpInlineInput');
  if (chatInput) {
    chatInput.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); window.sendChatMsg(); }
    });
  }
  if (atpInlineInput) {
    atpInlineInput.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); window.sendInlineChatMsg(); }
    });
    atpInlineInput.addEventListener('input', () => {
      window.autoResizeChat(atpInlineInput);
    });
  }

  console.log('✅ وردان رايد v28 — جاهز!');
});
