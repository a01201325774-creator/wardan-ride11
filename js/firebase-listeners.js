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
// ★ v34: حد أقصى 30 طلب مفتوح لكل مستمع (سقف الخطة المجانية)
const OPEN_LIMIT = 30;
const POLL_MS = 20000;

export function startOpenRequestsListener() {
  stopOpenRequests();
  _gen += 1;                       // ★ v35: جيل جديد للمستمع

  const onErr = status => err => {
    console.warn('requests listener', status, err && err.code);
    startOpenRequestsPolling();          // ★ v34: بديل بالاستطلاع بدل قائمة ميتة
  };

  const watch = status => onValue(
    query(ref(db, PATHS.requests), orderByChild('status'), equalTo(status), limitToLast(OPEN_LIMIT)),
    snap => {
      _reqMap.forEach((v, k) => { if (v.status === status) _reqMap.delete(k); });
      if (snap.val()) {
        Object.entries(snap.val()).forEach(([k, v]) => _reqMap.set(k, { ...v, _fbKey: k }));
      }
      _onRequestsChange();
    },
    onErr(status)
  );

  _unsubs.push(watch(ST.PENDING));
  _unsubs.push(watch(ST.BIDDING));
}

export function stopOpenRequests() {
  _gen += 1;                       // ★ v35: أي إيقاف يبطل أي استطلاع قيد التنفيذ
  stopOpenRequestsPolling();
  _unsubs.forEach(fn => { try { fn(); } catch (e) {} });
  _unsubs = [];
  _reqMap.clear();
  S.requests = [];                 // ★ v36: تصفير بدون إطلاق callback (ما يعيدش عدّاد إشعار طلبات شافها)
}

// ══════════════════════════════════════════
// ★ v34: استطلاع احتياطي كل 20 ثانية لو المستمع فشل
// (رفض صلاحية أو حد اتصالات) — ويرجع للمستمع اللحظي لما ينجح
// ══════════════════════════════════════════
let _pollTimer = null;
let _gen = 0;            // ★ v35: عدّاد جيل — استطلاع قديم ما يعيدش تشغيل مستمع بعد إغلاق البوابة

function _fetchOpenOnce() {
  const myGen = _gen;
  const q = status => get(query(
    ref(db, PATHS.requests), orderByChild('status'), equalTo(status), limitToLast(OPEN_LIMIT)
  ));
  return Promise.all([q(ST.PENDING), q(ST.BIDDING)])
    .then(snaps => {
      if (myGen !== _gen) return false;   // ★ v36: استطلاع انتهى بعد الإيقاف — ما يملاش قائمة قديمة
      _reqMap.clear();
      snaps.forEach(snap => {
        if (snap.val()) Object.entries(snap.val()).forEach(([k, v]) => _reqMap.set(k, { ...v, _fbKey: k }));
      });
      _onRequestsChange();
      return true;
    })
    .catch(e => { console.warn('poll open requests', e && e.code); return false; });
}

export function startOpenRequestsPolling() {
  if (_pollTimer) return;
  const myGen = _gen;
  _fetchOpenOnce();
  _pollTimer = setInterval(async () => {
    const ok = await _fetchOpenOnce();
    if (!ok) return;
    if (myGen !== _gen) return;      // ★ v35: البوابة اتقفلت أثناء الاستطلاع — ما نعملش revive
    stopOpenRequestsPolling();
    startOpenRequestsListener();     // رجع المستمع اللحظي
  }, POLL_MS);
}

export function stopOpenRequestsPolling() {
  if (_pollTimer) { clearInterval(_pollTimer); _pollTimer = null; }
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
