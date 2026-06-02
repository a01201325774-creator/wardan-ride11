/* ══════════════════════════════════════════════
   firebase-listeners.js — وردان رايد
   المستمعون اللحظيون (onValue) لحالات الطلبات
   يستخدم نمط Callback لتجنب الاعتمادية الدائرية
   ══════════════════════════════════════════════ */

import { db, ref, onValue, query, orderByChild, equalTo, get }
  from './firebase-config.js';
import { S } from './state.js';

// ══════════════════════════════════════════
// CALLBACK REGISTRATION — يمنع الاعتمادية الدائرية مع ui-handlers
// يُسجَّل من app-main.js بعد تهيئة كل الوحدات
// ══════════════════════════════════════════
const _onChangeCallbacks = [];

export function registerOnChangeCallback(fn) {
  _onChangeCallbacks.push(fn);
}

// ══════════════════════════════════════════
// INTERNAL MAP — خريطة داخلية: fbKey → بيانات الطلب
// تجمع نتائج كل الاستعلامات في هيكل واحد
// ══════════════════════════════════════════
const _reqMap = new Map();

// دالة مركزية تُشغَّل بعد أي تغيير في أي استعلام
function _onRequestsChange() {
  S.requests = [..._reqMap.values()].sort((a, b) => (b.id || 0) - (a.id || 0));
  _onChangeCallbacks.forEach(fn => fn());
}

// ══════════════════════════════════════════
// ★ v21: OPTIMIZED LISTENERS
// نجلب فقط الطلبات النشطة — الطلبات المنتهية تُجلب عند الحاجة
// ══════════════════════════════════════════

// ★ استعلام 1: pending
onValue(query(ref(db, 'requests'), orderByChild('status'), equalTo('pending')), snap => {
  _reqMap.forEach((v, k) => { if (v.status === 'pending') _reqMap.delete(k); });
  if (snap.val()) Object.entries(snap.val()).forEach(([k, v]) => _reqMap.set(k, { ...v, _fbKey: k }));
  _onRequestsChange();
});

// ★ استعلام 2: bidding
onValue(query(ref(db, 'requests'), orderByChild('status'), equalTo('bidding')), snap => {
  _reqMap.forEach((v, k) => { if (v.status === 'bidding') _reqMap.delete(k); });
  if (snap.val()) Object.entries(snap.val()).forEach(([k, v]) => _reqMap.set(k, { ...v, _fbKey: k }));
  _onRequestsChange();
});

// ★ استعلام 3: accepted
onValue(query(ref(db, 'requests'), orderByChild('status'), equalTo('accepted')), snap => {
  _reqMap.forEach((v, k) => { if (v.status === 'accepted') _reqMap.delete(k); });
  if (snap.val()) Object.entries(snap.val()).forEach(([k, v]) => _reqMap.set(k, { ...v, _fbKey: k }));
  _onRequestsChange();
});

// ★ استعلام 4: inprogress
onValue(query(ref(db, 'requests'), orderByChild('status'), equalTo('inprogress')), snap => {
  _reqMap.forEach((v, k) => { if (v.status === 'inprogress') _reqMap.delete(k); });
  if (snap.val()) Object.entries(snap.val()).forEach(([k, v]) => _reqMap.set(k, { ...v, _fbKey: k }));
  _onRequestsChange();
});

// ★ v23: استعلام 5: cancelled_by_driver
onValue(query(ref(db, 'requests'), orderByChild('status'), equalTo('cancelled_by_driver')), snap => {
  _reqMap.forEach((v, k) => { if (v.status === 'cancelled_by_driver') _reqMap.delete(k); });
  if (snap.val()) Object.entries(snap.val()).forEach(([k, v]) => _reqMap.set(k, { ...v, _fbKey: k }));
  _onRequestsChange();
});

// ★ v25: استعلام 6: cancelled_by_rider
onValue(query(ref(db, 'requests'), orderByChild('status'), equalTo('cancelled_by_rider')), snap => {
  _reqMap.forEach((v, k) => { if (v.status === 'cancelled_by_rider') _reqMap.delete(k); });
  if (snap.val()) Object.entries(snap.val()).forEach(([k, v]) => _reqMap.set(k, { ...v, _fbKey: k }));
  _onRequestsChange();
});

// ══════════════════════════════════════════
// DRIVERS LISTENER — مراقبة بيانات السائقين
// ══════════════════════════════════════════
export function initDriversListener(onDriversChange) {
  onValue(ref(db, 'drivers'), snap => {
    S.drivers = snap.val() || {};
    if (typeof onDriversChange === 'function') onDriversChange(S.drivers);
  });
}

// ══════════════════════════════════════════
// FETCH DONE — جلب الطلبات المنتهية عند الحاجة فقط
// ══════════════════════════════════════════
export async function fetchDoneRequests() {
  const snap = await get(query(ref(db, 'requests'), orderByChild('status'), equalTo('done')));
  const done = [];
  if (snap.val()) {
    Object.entries(snap.val()).forEach(([k, v]) => done.push({ ...v, _fbKey: k }));
  }
  return done.sort((a, b) => (b.id || 0) - (a.id || 0));
}

// ربط بـ window للاستخدام من داخل HTML وui-handlers
window.fetchDoneRequests = fetchDoneRequests;
