/* ══════════════════════════════════════════════
   app-main.js — وردان رايد
   نقطة الدخول الوحيدة — تربط الوحدات وتبدأ التطبيق
   ══════════════════════════════════════════════ */

import { auth, setPersistence, browserLocalPersistence, ensureRiderAuth, trackEvent, APP_VERSION } from './firebase-config.js';
import { S } from './state.js';
import { initMap, loadSettings, calcDistPrice } from './map-service.js';
import { registerOnChangeCallback } from './firebase-listeners.js';
import {
  initNetworkStatus, initFbStatus, initAuthState, initPWA, initServiceWorker,
  loadRemoteConfig, applyAppMode, updateDriverGateState
} from './ui-core.js';
import { initBindings } from './bindings.js';
import { notifyDriverNewRequest, checkFCMBanner } from './notifications.js';
import { resumeRiderSession } from './rider.js';
import { renderDriver, updateDriverStats, resumeDriverSession } from './driver.js';
import { ST } from './utils.js';

// ★ v31: الوحدات اللي بتسجّل معالجات الواجهة (window.*) — لازم تتحمّل
import './auth.js';
import './profile.js';
import './rating.js';
import './chat.js';
import './trip.js';
import './wallet.js';
import './admin.js';
import './gps-tracker.js';

// ══════════════════════════════════════════
// تغيّر الطلبات — نقطة واحدة لتحديث الواجهة
// ══════════════════════════════════════════
function onRequestsChanged() {
  try { renderDriver(); } catch (e) { console.warn('renderDriver', e); }
  try { updateDriverStats(); } catch (e) {}
  try { resumeRiderSession(); } catch (e) {}
  try {
    notifyDriverNewRequest(S.requests.filter(r => [ST.PENDING, ST.BIDDING].includes(r.status)));
  } catch (e) {}
}

// ══════════════════════════════════════════
// BOOT
// ══════════════════════════════════════════
document.addEventListener('DOMContentLoaded', async () => {

  // 1. الخدمات الأساسية
  initServiceWorker();
  initPWA();
  initNetworkStatus();
  initBindings();

  // 2. هوية الراكب (تسجيل مجهول) — لازم قبل أي قراءة محمية
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (e) { console.warn('auth persistence', e && e.code); }

  const anon = await ensureRiderAuth();
  if (anon) S.riderUid = anon.uid;

  // 3. ربط تغيّر الطلبات بالواجهة
  registerOnChangeCallback(onRequestsChanged);

  // 4. حالة الاتصال وتسجيل الدخول
  initFbStatus();
  initAuthState();
  checkFCMBanner();

  // 5. الإعدادات والأسعار
  const ok = await loadRemoteConfig();
  if (!ok) return;   // التطبيق متوقف من Remote Config

  loadSettings();
  initMap();
  calcDistPrice();

  // 6. مستمع الطلبات المتاحة — بيبدأ من applyAppMode في وضع السواق بس
  // 7. الوضع المحفوظ
  const savedMode = localStorage.getItem('wrdnAppMode') || 'rider';
  applyAppMode(savedMode);

  // 8. استعادة أي رحلة نشطة
  resumeRiderSession();
  await resumeDriverSession();

  // 9. تحديث البوابة
  updateDriverGateState();

  trackEvent('app_open', { mode: savedMode });
  const _vb = document.getElementById('appVersionBadge');
  if (_vb) _vb.textContent = 'إصدار ' + APP_VERSION;
  console.log('✅ وردان رايد ' + APP_VERSION + ' — جاهز');
});
