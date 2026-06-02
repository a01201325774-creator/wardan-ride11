/* ══════════════════════════════════════════════
   firebase-config.js — وردان رايد
   إعدادات Firebase والتهيئة الكاملة
   ══════════════════════════════════════════════ */

import { initializeApp }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getDatabase, ref, push, onValue, update, remove, get, set,
         serverTimestamp, query, orderByChild, equalTo }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
         onAuthStateChanged, signOut, browserLocalPersistence, setPersistence }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getStorage, ref as sRef, uploadBytes, getDownloadURL }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js";
import { getMessaging, getToken, onMessage }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging.js";
import { getRemoteConfig, fetchAndActivate, getValue }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-remote-config.js";
import { getAnalytics, logEvent }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-analytics.js";

// ══════════════════════════════════════════
// CONFIG & CONSTANTS
// ══════════════════════════════════════════
export const firebaseConfig = {
  // ★ تأكد من إضافة هذا الـ index في Firebase Rules:
  // "requests": { ".indexOn": ["status"] }
  apiKey:            "AIzaSyBCJhxdDC34RNK1KN_ERqnIAda9CLwErwg",
  authDomain:        "wardan-ride.firebaseapp.com",
  databaseURL:       "https://wardan-ride-default-rtdb.firebaseio.com",
  projectId:         "wardan-ride",
  storageBucket:     "wardan-ride.firebasestorage.app",
  messagingSenderId: "132999154268",
  appId:             "1:132999154268:web:8502207332bf5075607499",
  measurementId:     "G-WJNQV030G6"
};

export const FCM_VAPID_KEY = "BBgUDD6Ups1WQ18WD2lw3Dju-ECuMyWA4bu1eI5g-1QW2sY9pRJ4YS4OZW3-T4WTiEtawDmgBCgV3wh4uErG9SU";
export const ADMIN_EMAIL   = "saied@gmail.com";

// ══════════════════════════════════════════
// FIREBASE INIT
// ══════════════════════════════════════════
export const app          = initializeApp(firebaseConfig);
export const db           = getDatabase(app);
export const auth         = getAuth(app);
export const storage      = getStorage(app);
export const remoteConfig = getRemoteConfig(app);

remoteConfig.settings.minimumFetchIntervalMillis = 3600000;
remoteConfig.defaultConfig = {
  km_price:           "10",
  base_fee:           "5",
  app_enabled:        "true",
  welcome_msg:        "مرحباً بك في وردان رايد! 🛺",
  // ★ نظام العمولات — صفر الآن، يُفعَّل لاحقاً من Firebase Console
  commission_enabled: "true",    // true/false — تشغيل أو إيقاف الرسوم
  commission_rate:    "0",       // النسبة المئوية على كل رحلة (مثلاً 10)
  commission_min:     "0",       // الحد الأدنى للرسوم بالجنيه
  commission_max:     "999",     // الحد الأقصى للرسوم بالجنيه
};

export let analytics = null;
try { analytics = getAnalytics(app); } catch(e) { console.warn("Analytics:", e); }

export let messaging = null;
try { messaging = getMessaging(app); } catch(e) { console.warn("FCM:", e); }

// ══════════════════════════════════════════
// RE-EXPORT Firebase Functions
// ══════════════════════════════════════════
export {
  ref, push, onValue, update, remove, get, set, serverTimestamp,
  query, orderByChild, equalTo,
  setPersistence, browserLocalPersistence, onAuthStateChanged,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut,
  sRef, uploadBytes, getDownloadURL,
  onMessage,
  fetchAndActivate, getValue,
  logEvent
};

// ══════════════════════════════════════════
// ANALYTICS HELPER
// ══════════════════════════════════════════
export function trackEvent(name, params = {}) {
  if (!analytics) return;
  try { logEvent(analytics, name, params); } catch(e) {}
}
