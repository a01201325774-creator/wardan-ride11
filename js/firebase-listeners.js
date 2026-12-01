/* ══════════════════════════════════════════════
   firebase-listeners.js — وردان رايد
   المستمعون اللحظيون للطلبات المفتوحة
   ══════════════════════════════════════════════
   ★ v30: بدل ما كل تطبيق ينزّل كل الطلبات،
   بنستعلم بالسؤال اللي محتاجينه بس:
     - الطلبات المتاحة (pending / bidding) للسائق
     - طلبات الراكب نفسه (riderUid)
     - رحلات السائق نفسه (driverUid)
   وده كمان اللي قواعد الأمان بتسمح بيه.
   ══════════════════════════════════════════════ */

import { db, ref, onValue, query, orderByChild, equalTo, get, limitToLast }
  from './firebase-config.js';
import { S, PATHS } from './state.js';
import { ST, num } from './utils.js';

// ══════════════════════════════════════════
// CALLBACK REGISTRATION — يمنع الاعتمادية الدائرية
// ══════════════════════════════════════════
const _onChangeCallbacks = [];

export function registerOnChangeCallback(fn) {
  _onChangeCallbacks.push(fn);
}

const _reqMap = new Map();
let _unsubs = [];

function _onRequestsChange() {
  S.requests = [..._reqMap.values()].sort((a, b) => num(b.id) - num(a.id));
  _onChangeCallbacks.forEach(fn => { try { fn(); } catch (e) { console.warn('callback failed', e); } });
}

// ══════════════════════════════════════════
// المستمعون: الطلبات المتاحة فقط
// ══════════════════════════════════════════
export function startOpenRequestsListener() {
  stopOpenRequests();

  const watch = status => onValue(
    query(ref(db, PATHS.requests), orderByChild('status'), equalTo(status)),
    snap => {
      _reqMap.forEach((v, k) => { if (v.status === status) _reqMap.delete(k); });
      if (snap.val()) {
        Object.entries(snap.val()).forEach(([k, v]) => _reqMap.set(k, { ...v, _fbKey: k }));
      }
      _onRequestsChange();
    },
    err => console.warn('requests listener', status, err && err.code)
  );

  _unsubs.push(watch(ST.PENDING));
  _unsubs.push(watch(ST.BIDDING));
}

export function stopOpenRequests() {
  _unsubs.forEach(fn => { try { fn(); } catch (e) {} });
  _unsubs = [];
  _reqMap.clear();
}

// ══════════════════════════════════════════
// DRIVERS LISTENER — للأدمن فقط (قواعد الأمان بتمنعه لغيره)
// ══════════════════════════════════════════
export function initDriversListener(onDriversChange) {
  return onValue(
    ref(db, PATHS.drivers),
    snap => {
      S.drivers = snap.val() || {};
      if (typeof onDriversChange === 'function') onDriversChange(S.drivers);
    },
    err => console.warn('drivers listener', err && err.code)
  );
}

// ══════════════════════════════════════════
// للأدمن: آخر الرحلات المنتهية (بحد أقصى، مش الكل)
// ══════════════════════════════════════════
export async function fetchRecentDone(limit = 200) {
  const snap = await get(query(
    ref(db, PATHS.requests),
    orderByChild('status'),
    equalTo(ST.DONE),
    limitToLast(limit)
  ));
  if (!snap.exists()) return [];
  return Object.entries(snap.val())
    .map(([k, v]) => ({ ...v, _fbKey: k }))
    .sort((a, b) => num(b.doneAt, num(b.id)) - num(a.doneAt, num(a.id)));
}

// توافق مع الكود القديم: أي استدعاء لـ fetchDoneRequests يقصد الرحلات المنتهية
export const fetchDoneRequests = fetchRecentDone;
window.fetchDoneRequests = fetchDoneRequests;
