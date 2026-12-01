/* ══════════════════════════════════════════════
   notifications.js — وردان رايد
   إشعارات المتصفح + إذن الإشعارات
   ══════════════════════════════════════════════
   ★ v30: النص بقى صادق. من غير سيرفر (Cloud Functions
   محتاجة خطة Blaze) مفيش إشعارات والتطبيق مقفول.
   اللي بيشتغل: إشعار والتطبيق مفتوح، وده اللي بنقوله.
   ══════════════════════════════════════════════ */

import { S, showToast, playNotifSound } from './state.js';

import { db, ref, update, FCM_VAPID_KEY } from './firebase-config.js';
import { PATHS } from './state.js';

export function checkFCMBanner() {
  const banner = document.getElementById('fcmBanner');
  if (!banner) return;
  const supported = 'Notification' in window;
  banner.style.display = (supported && Notification.permission !== 'granted') ? 'flex' : 'none';
}

export async function requestNotificationPermission() {
  if (!('Notification' in window)) { showToast('ℹ️ المتصفح لا يدعم الإشعارات'); return; }
  let permission = Notification.permission;
  if (permission === 'default') permission = await Notification.requestPermission();
  if (permission === 'denied') {
    showToast('⚠️ الإشعارات محظورة — افتح إعدادات المتصفح وأذن بها');
    _showNotifSettingsGuide();
    return;
  }
  if (permission !== 'granted') { showToast('⚠️ لم يتم السماح بالإشعارات'); return; }
  await _registerPush();
}

window.requestFCMPermission = requestNotificationPermission;

async function _registerPush() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      showToast('ℹ️ المتصفح لا يدعم الإشعارات الخلفية');
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: _vapidKeyToUint8Array(FCM_VAPID_KEY)
      });
    }
    if (sub && S.currentUser) {
      // نحفظ الاشتراك للمستقبل، لكن بنقول الحقيقة: مفيش سيرفر بيبعت دلوقتي
      await update(ref(db, PATHS.drivers + '/' + S.currentUser.uid), {
        pushSubscription: JSON.stringify(sub.toJSON()),
        pushEndpoint: sub.toJSON().endpoint
      });
    }
    const banner = document.getElementById('fcmBanner');
    if (banner) banner.style.display = 'none';
    showToast('🔔 تم تفعيل الإشعارات — هتوصلك والتطبيق مفتوح');
    setTimeout(() => sendBrowserNotification('✅ وردان رايد', 'الإشعارات تعمل بنجاح!', 'test'), 800);
  } catch (e) {
    const banner = document.getElementById('fcmBanner');
    if (banner) banner.style.display = 'none';
    showToast('ℹ️ الإشعارات ستعمل عند فتح التطبيق');
  }
}

function _vapidKeyToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64  = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

function _showNotifSettingsGuide() {
  const old = document.getElementById('notifGuideModal');
  if (old) old.remove();
  const m = document.createElement('div');
  m.id = 'notifGuideModal';
  m.className = 'modal-overlay';
  m.innerHTML = `<div class="modal-card">
    <div style="font-size:40px;margin-bottom:12px">🔔</div>
    <h3 style="font-size:17px;font-weight:900;margin-bottom:10px">كيف تفعّل الإشعارات</h3>
    <div style="text-align:right;font-size:13px;color:#444;line-height:2;margin-bottom:16px">
      <b>Android Chrome:</b><br>⚙️ إعدادات Chrome ← إعدادات الموقع ← الإشعارات ← ابحث عن الموقع ← سماح
    </div>
    <button id="notifGuideOk" class="modal-primary-btn">
      حسناً — أعد التحميل</button>
  </div>`;
  document.body.appendChild(m);
  const btn = document.getElementById('notifGuideOk');
  if (btn) btn.addEventListener('click', () => { m.remove(); location.reload(); });
}

export async function sendBrowserNotification(title, body, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, {
      body, tag: tag || 'wardan-notif', icon: '/icon-192.png', badge: '/icon-96.png',
      vibrate: [300, 100, 300, 100, 300], requireInteraction: true, renotify: true,
      dir: 'rtl', lang: 'ar', data: { url: '/', tag }
    });
  } catch (e) {
    try { new Notification(title, { body, dir: 'rtl' }); } catch (_) {}
  }
}

window.sendBrowserNotification = sendBrowserNotification;   // v33: كان مش مسجّل فتنبيه إلغاء الراكب كان بيتخطى

// تنبيه السائق بطلب جديد (والتطبيق مفتوح)
export function notifyDriverNewRequest(pendingRequests) {
  if (!S.currentUser || !('Notification' in window) || Notification.permission !== 'granted') return;
  const count = pendingRequests.length, now = Date.now();
  if (count > S._lastPendingCount && (now - S._lastNotifTime) > 5000) {
    S._lastNotifTime = now;
    const newest = pendingRequests[0];
    sendBrowserNotification(
      '🛺 طلب رحلة جديد!',
      newest ? `من: ${newest.from}  ←  لـ: ${newest.to}\n${newest.price} جنيه` : 'يوجد طلب رحلة جديد',
      'new-request'
    );
    playNotifSound();
  }
  S._lastPendingCount = count;
}
