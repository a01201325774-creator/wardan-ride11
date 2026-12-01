/* ══════════════════════════════════════════════
   ui-core.js — وردان رايد
   حالة الاتصال، Remote Config، تبديل الوضع، البوابة،
   حالة تسجيل الدخول، PWA و Service Worker
   ══════════════════════════════════════════════ */

import {
  db, auth, ref, onValue, remoteConfig, fetchAndActivate, getValue,
  onAuthStateChanged, ADMIN_EMAIL, trackEvent
} from './firebase-config.js';
import { S, PATHS, showToast } from './state.js';

import { loadCommissionConfig } from './finance.js';
import { setMaxDebtLimit } from './wallet.js';
import { checkFCMBanner } from './notifications.js';
import { initDriversListener, startOpenRequestsListener, stopOpenRequests } from './firebase-listeners.js';
import { R } from './runtime.js';

// ══════════════════════════════════════════
// FIREBASE STATUS BANNER
// ══════════════════════════════════════════
function setFbStatus(ok) {
  S.fbReady = ok;
  const banners = [
    document.getElementById('fbBannerRider'),
    document.getElementById('fbBannerDriver')
  ].filter(Boolean);

  banners.forEach(banner => {
    banner.classList.toggle('fb-on', ok);
    banner.classList.toggle('fb-off', !ok);
    const span = banner.querySelector('span');
    if (span) span.textContent = ok ? '✅ متصل بالسيرفر' : '⚠️ غير متصل بالسيرفر';
  });
}

export function initNetworkStatus() {
  const offlineBanner = document.getElementById('offlineBanner');
  function updateNetworkStatus() {
    const online = navigator.onLine;
    if (offlineBanner) {
      const span = offlineBanner.querySelector('span');
      offlineBanner.style.display = 'flex';
      if (online) {
        offlineBanner.classList.remove('fb-off', 'fb-err');
        offlineBanner.classList.add('fb-on');
        if (span) span.textContent = '📡 متصل بالإنترنت';
      } else {
        offlineBanner.classList.remove('fb-on', 'fb-off');
        offlineBanner.classList.add('fb-err');
        if (span) span.textContent = '📡 غير متصل بالإنترنت';
      }
    }
    if (!online) setFbStatus(false);
  }
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
  updateNetworkStatus();
}

export function initFbStatus() {
  onValue(ref(db, '.info/connected'), snap => { setFbStatus(!!snap.val()); }, () => {});
}

// ══════════════════════════════════════════
// REMOTE CONFIG
// ★ v30: أسماء المفاتيح مطابقة لـ finance.js وwallet.js
// ══════════════════════════════════════════
export async function loadRemoteConfig() {
  try {
    await fetchAndActivate(remoteConfig);

    const kmPrice    = getValue(remoteConfig, 'km_price').asNumber();
    const baseFee    = getValue(remoteConfig, 'base_fee').asNumber();
    const appEnabled = getValue(remoteConfig, 'app_enabled').asBoolean();
    const welcomeMsg = getValue(remoteConfig, 'welcome_msg').asString();

    const rateEl = document.getElementById('dRate');
    const baseEl = document.getElementById('dBase');
    if (rateEl) rateEl.value = kmPrice || 10;
    if (baseEl) baseEl.value = baseFee || 5;

    loadCommissionConfig({
      commission_enabled: getValue(remoteConfig, 'commission_enabled').asString(),
      commission_rate:    getValue(remoteConfig, 'commission_rate').asString(),
      commission_min:     getValue(remoteConfig, 'commission_min').asString(),
      commission_max:     getValue(remoteConfig, 'commission_max').asString()
    });

    const maxDebt = getValue(remoteConfig, 'max_debt_limit').asNumber();
    if (maxDebt >= 0) setMaxDebtLimit(maxDebt);

    const rcBanner = document.getElementById('rcBanner');
    const rcText   = document.getElementById('rcBannerText');
    if (rcBanner && rcText) {
      rcBanner.style.display = 'flex';
      rcText.textContent = `✅ سعر الكيلومتر: ${kmPrice} جنيه | رسوم الانطلاق: ${baseFee} جنيه`;
    }

    if (!appEnabled) {
      document.body.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;text-align:center;padding:2rem;font-family:Cairo,sans-serif;direction:rtl">
          <div style="font-size:60px;margin-bottom:20px">🚧</div>
          <h2 style="font-size:22px;font-weight:900;color:#1a2e25;margin-bottom:10px">التطبيق متوقف مؤقتاً</h2>
          <p style="font-size:15px;color:#6b8278;line-height:1.6">${String(welcomeMsg || '').replace(/[<>&]/g, '')}</p>
        </div>`;
      return false;
    }
    return true;
  } catch (e) {
    console.warn('Remote Config fetch failed:', e);
    return true;   // نفشل بهدوء ونكمل بالافتراضيات
  }
}

// ══════════════════════════════════════════
// APP MODE SWITCHING
// ══════════════════════════════════════════
export function switchMain(tab) {
  try { localStorage.setItem('wrdnAppMode', tab); } catch (e) {}
  applyAppMode(tab);
}
window.switchMain = switchMain;

// ══════════════════════════════════════════
// ★ v33: مستمع الطلبات المتاحة للسواق المعتمد بس، وبيتعاد تشغيله لما
// الجلسة/الموافقة تتحدد — مش مرة واحدة وقت التبديل للوضع
// ══════════════════════════════════════════
let _drvGateSig = null;
export function refreshDriverRequests() {
  const user = S.currentUser;
  const d = S.currentDriverData;
  const approved = !!user && !user.isAnonymous && !!d && d.isApproved === true;
  const online   = !!d && d.isOnline === true;                                  // ★ v34
  const visible  = (typeof document === 'undefined') || document.visibilityState !== 'hidden'; // ★ v34
  const open = S.activeTab === 'driver' && approved && online && visible;
  const sig = open ? ('open:' + (user && user.uid)) : 'closed';   // ★ v36: تغيير السائق/الخروج يصفّر البوابة
  if (sig === _drvGateSig) return;      // ★ v35: مش بنعيد التنزيل عند كل تغيير في عقدة السواق
  _drvGateSig = sig;
  if (!open) { stopOpenRequests(); return; }
  startOpenRequestsListener();
}
window.refreshDriverRequests = refreshDriverRequests;

// ★ v34: إعادة التقييم عند رجوع التبويب للظهور
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (typeof window.refreshDriverRequests === 'function') window.refreshDriverRequests();
  });
}

export function applyAppMode(tab) {
  S.activeTab = tab;
  document.getElementById('rider').classList.toggle('active',  tab === 'rider');
  document.getElementById('driver').classList.toggle('active', tab === 'driver');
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
    if (S.currentUser && !S.currentUser.isAnonymous) {
      if (typeof window.renderDriver === 'function') window.renderDriver();
      if (typeof window.updateDriverStats === 'function') window.updateDriverStats();
    }
    if (typeof window.startDriverProximityWatch === 'function') window.startDriverProximityWatch();
    // ★ v32: مستمع الطلبات المتاحة للسواق بس — الراكب مالوش حق قراءتها
    // ★ v33: بيتشغّل لما الجلسة تكون مسجّلة والسواق متوافق عليه، وبيتعاد عند تغيّر الحالة
    refreshDriverRequests();
    _togglePriceSettingsForDriver(true);
    updateDriverGateState();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    if (icon)  icon.textContent  = '🧑';
    if (label) label.textContent = 'وضع الراكب';
    if (sub)   sub.textContent   = 'اضغط للتبديل لوضع السائق';
    if (bar)   bar.style.background = '#fff';
    _togglePriceSettingsForDriver(false);
    stopOpenRequests();
    setTimeout(() => { if (R.map) R.map.invalidateSize(); }, 120);
  }
}
window._applyAppMode = applyAppMode;

export function toggleAppMode() {
  const current = S.activeTab || localStorage.getItem('wrdnAppMode') || 'rider';
  if (S.activeReqId || S.activeReqFbKey) { showToast('⚠️ لا يمكن التبديل أثناء رحلة نشطة'); return; }
  switchMain(current === 'rider' ? 'driver' : 'rider');
}
window.toggleAppMode = toggleAppMode;

export function switchRiderTab(t) {
  document.querySelectorAll('.rtab').forEach((b, i) =>
    b.classList.toggle('active', (t === 'new' && i === 0) || (t === 'mytrips' && i === 1)));
  const riderNew = document.getElementById('riderNew');
  const riderTrips = document.getElementById('riderMyTrips');
  if (riderNew)    riderNew.style.display    = t === 'new'     ? 'block' : 'none';
  if (riderTrips)  riderTrips.style.display  = t === 'mytrips' ? 'block' : 'none';
  if (t === 'mytrips' && typeof window.renderMyTrips === 'function') window.renderMyTrips();
  if (t === 'new') setTimeout(() => { if (R.map) R.map.invalidateSize(); }, 120);
}
window.switchRiderTab = switchRiderTab;

export function selV(el, type) {
  document.querySelectorAll('.vbtn').forEach(b => b.classList.remove('sel'));
  if (el) el.classList.add('sel');
  S.selVehicle = type;
  if (typeof window.calcDistPrice === 'function') window.calcDistPrice();
}
window.selV = selV;

function _togglePriceSettingsForDriver(hideForDriver) {
  ['rcDriverInfo', 'rcBanner'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = hideForDriver ? 'none' : '';
  });
  ['dRate', 'dBase'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const wrap = el.closest('.settings-row') || el.closest('.setting-group') ||
                 el.closest('.price-field') || el.closest('.form-group') || el.parentElement;
    if (wrap && wrap !== document.body) wrap.style.display = hideForDriver ? 'none' : '';
  });
}

// ══════════════════════════════════════════
// DRIVER GATE
// ══════════════════════════════════════════
export function updateDriverGateState() {
  const driverGate    = document.getElementById('driverGate');
  const driverContent = document.getElementById('driverContent');
  if (!driverGate || !driverContent) return;

  const isAdmin = !!(S.currentUser && S.currentUser.email === ADMIN_EMAIL);

  // ★ v30: الراكب (مستخدم مجهول) مش سائق — مفيش بوابة سائق ليه
  if (!S.currentUser || S.currentUser.isAnonymous) {
    driverContent.style.display = 'none';
    driverGate.style.display = 'flex';
    driverGate.innerHTML = `
      <div class="card gate-card">
        <i class="ti ti-steering-wheel gate-icon"></i>
        <h2>بوابة السائقين</h2>
        <p>سجّل الدخول بحسابك للوصول إلى لوحة تحكم السائق</p>
        <button class="btn btn-green" data-action="openAuthModal" data-args='["driver"]'>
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

  if (!isAdmin && S.currentDriverData && S.currentDriverData.isApproved !== true) {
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

  if (typeof window.showDriverContent === 'function') window.showDriverContent();
}

// ══════════════════════════════════════════
// AUTH STATE
// ══════════════════════════════════════════
export function initAuthState() {
  onAuthStateChanged(auth, async user => {
    S.currentUser = user;

    const userChip    = document.getElementById('userChip');
    const authHeader  = document.getElementById('authHeaderBtn');
    const adminBtn    = document.getElementById('adminBtn');
    const driverGate  = document.getElementById('driverGate');
    const driverContent = document.getElementById('driverContent');

    if (!user) {
      S.currentDriverData = null;
      if (userChip)   userChip.style.display = 'none';
      if (authHeader) authHeader.style.display = 'flex';
      if (adminBtn)   adminBtn.style.display = 'none';
      if (driverContent) driverContent.style.display = 'none';
      if (driverGate)    driverGate.style.display    = 'flex';
      updateDriverGateState();
      if (typeof window.refreshDriverRequests === 'function') window.refreshDriverRequests();   // ★ v33
      return;
    }

    // راكب مجهول: مفيش بيانات سائق ولا بوابة
    if (user.isAnonymous) {
      S.riderUid = user.uid;
      S.currentDriverData = null;
      if (userChip)   userChip.style.display = 'none';
      if (authHeader) authHeader.style.display = 'flex';   // يقدر يسجّل كسائق في أي وقت
      if (adminBtn)   adminBtn.style.display = 'none';
      updateDriverGateState();
      if (typeof window.refreshDriverRequests === 'function') window.refreshDriverRequests();   // ★ v33
      return;
    }

    // مستخدم مسجّل (سائق أو أدمن)
    S.riderUid = S.riderUid || user.uid;
    if (userChip)   userChip.style.display = 'flex';
    if (authHeader) authHeader.style.display = 'none';
    if (adminBtn)   adminBtn.style.display = user.email === ADMIN_EMAIL ? 'flex' : 'none';

    onValue(ref(db, PATHS.drivers + '/' + user.uid), snap => {
      S.currentDriverData = snap.val() || {};
      if (typeof window.updateUserChip === 'function') window.updateUserChip(S.currentDriverData);
      if (typeof window.renderProfileCard === 'function') window.renderProfileCard();
      const driverTab = document.getElementById('driver');
      if (driverTab && driverTab.classList.contains('active')) updateDriverGateState();
      if (typeof window.refreshDriverRequests === 'function') window.refreshDriverRequests();   // ★ v33
      checkFCMBanner();
    }, err => console.warn('driver data listener', err && err.code));

    if (user.email === ADMIN_EMAIL) {
      initDriversListener(() => {
        if (typeof window.refreshAdminIfOpen === 'function') window.refreshAdminIfOpen();
      });
    }
  });
}

// ══════════════════════════════════════════
// PWA
// ══════════════════════════════════════════
export function initPWA() {
  const banner = document.getElementById('pwaBanner');
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    R.pwaInstallEvent = e;
    if (banner) banner.style.display = 'flex';
  });
  if (banner) {
    banner.addEventListener('click', async function (e) {
      if (e.target.closest('.pwa-banner-close')) return;
      if (!R.pwaInstallEvent) return;
      R.pwaInstallEvent.prompt();
      const { outcome } = await R.pwaInstallEvent.userChoice;
      if (outcome === 'accepted') {
        banner.style.display = 'none';
        showToast('🎉 تم تثبيت التطبيق بنجاح!');
        trackEvent('pwa_install');
      }
      R.pwaInstallEvent = null;
    });
  }
  window.dismissPWA = function (e) {
    if (e) e.stopPropagation();
    if (banner) banner.style.display = 'none';
  };
}

// تسجيل Service Worker — الملف في جذر الموقع
export function initServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then(reg => {
        reg.addEventListener('updatefound', () => {
          const newSW = reg.installing;
          if (!newSW) return;
          newSW.addEventListener('statechange', () => {
            if (newSW.state === 'installed' && navigator.serviceWorker.controller) {
              showToast('🔄 يوجد تحديث للتطبيق — أعد التحميل للتفعيل');
            }
          });
        });
      })
      .catch(err => console.log('SW failed:', err && err.message));
  });
                       }
