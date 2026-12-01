/* ══════════════════════════════════════════════
   firebase-config.js — وردان رايد
   إعدادات Firebase والتهيئة الكاملة
   ══════════════════════════════════════════════ */

import { initializeApp }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getDatabase, ref, push, onValue, update, remove, get, set,
         serverTimestamp, query, orderByChild, equalTo, runTransaction, child, limitToLast }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
         onAuthStateChanged, signOut, browserLocalPersistence, setPersistence,
         signInAnonymously }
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
  apiKey:            "AIzaSyBCJhxdDC34RNK1KN_ERqnIAda9CLwErwg",
  authDomain:        "wardan-ride.firebaseapp.com",
  databaseURL:       "https://wardan-ride-default-rtdb.firebaseio.com",
  projectId:         "wardan-ride",
  storageBucket:     "wardan-ride.firebasestorage.app",
  messagingSenderId: "132999154268",
  appId:             "1:132999154268:web:8502207332bf5075607499",
  measurementId:     "G-WJNQV030G6"
};

// ★ ملاحظة أمنية: الـ apiKey ده مفتاح تعريفي عام للتطبيق مش سر.
// الحماية الحقيقية في database.rules.json وقيود الـ API key في Google Cloud Console
// (HTTP referrers + حصر الخدمات المسموحة).
export const FCM_VAPID_KEY = "BBgUDD6Ups1WQ18WD2lw3Dju-ECuMyWA4bu1eI5g-1QW2sY9pRJ4YS4OZW3-T4WTiEtawDmgBCgV3wh4uErG9SU";

// ★ v30: الأدمن بيتحدد بالإيميل في الكلاينت للعرض فقط.
// الحماية الحقيقية: قاعدة في database.rules.json على auth.token.email
export const ADMIN_EMAIL = "a01201325774@gmail.com";

// ★ v37.2: رقم النسخة الحقيقي — يظهر في الواجهة وفي سطر الإقلاع
export const APP_VERSION = "v37.2";

// ══════════════════════════════════════════
// FIREBASE INIT
// ══════════════════════════════════════════
export const app          = initializeApp(firebaseConfig);
export const db           = getDatabase(app);
export const auth         = getAuth(app);
export const storage      = getStorage(app);
export const remoteConfig = getRemoteConfig(app);

remoteConfig.settings.minimumFetchIntervalMillis = 3600000;

// ★ v30: أسماء المفاتيح هي المرجع — finance.js بيقرأ نفس الأسماء
remoteConfig.defaultConfig = {
  km_price:           "10",
  base_fee:           "5",
  app_enabled:        "true",
  welcome_msg:        "مرحباً بك في وردان رايد! 🛺",
  commission_enabled: "false",   // الرسوم مقفولة افتراضياً لحد ما تتفعّل من الكونسول
  commission_rate:    "0",       // نسبة مئوية من قيمة الرحلة
  commission_min:     "0",       // حد أدنى بالجنيه
  commission_max:     "999",     // حد أقصى بالجنيه
  max_debt_limit:     "50"       // حد المديونية قبل إيقاف قبول الرحلات
};

export let analytics = null;
try { analytics = getAnalytics(app); } catch (e) { console.warn("Analytics:", e); }

export let messaging = null;
try { messaging = getMessaging(app); } catch (e) { console.warn("FCM:", e); }

// ══════════════════════════════════════════
// ★ v30: RIDER IDENTITY — تسجيل مجهول للراكب
// الراكب مش بيعمل حساب، بس لازم يكون معاه هوية عشان
// يشوف طلباته هو بس (قواعد الأمان بتعتمد على auth.uid).
// ══════════════════════════════════════════
export async function ensureRiderAuth() {
  if (auth.currentUser) return auth.currentUser;
  try {
    const cred = await signInAnonymously(auth);
    return cred.user;
  } catch (e) {
    console.warn('Anonymous auth failed:', e && e.code);
    return null;
  }
}

// ══════════════════════════════════════════
// RE-EXPORT Firebase Functions
// ══════════════════════════════════════════
export {
  ref, push, onValue, update, remove, get, set, serverTimestamp, child,
  query, orderByChild, equalTo, runTransaction, limitToLast,
  setPersistence, browserLocalPersistence, onAuthStateChanged,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signInAnonymously, signOut,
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
  try { logEvent(analytics, name, params); } catch (e) {}
}
