/* ══════════════════════════════════════════════
   trips.js — وردان رايد
   كل عمليات الكتابة على الطلبات في مكان واحد
   ══════════════════════════════════════════════
   ★ v30: كل انتقال حالة بيتم بـ runTransaction عشان
   يحصل مرة واحدة بس، حتى لو اتنين ضغطوا في نفس اللحظة:

     pending/bidding ──قبول──► accepted ──بدء──► inprogress ──تم──► done

   وكمان المزاد بقى متعدد: العروض في node لوحدها
   requests/{key}/offers/{driverUid} بدل ما كل سائق
   يكتب فوق عرض التاني على الطلب نفسه.
   ══════════════════════════════════════════════ */

import { db, ref, push, update, get, set, remove, onValue, runTransaction, query, orderByChild, equalTo, limitToLast } from './firebase-config.js';
import { S, PATHS } from './state.js';
import { ST, num } from './utils.js';

const reqPath = key => `${PATHS.requests}/${key}`;

// ══════════════════════════════════════════
// إنشاء طلب (الراكب)
// ══════════════════════════════════════════
export async function createRequest(data) {
  const riderUid = S.riderUid || (S.currentUser && S.currentUser.uid) || null;
  if (!riderUid) throw new Error('NO_RIDER_IDENTITY');

  const payload = {
    id:         Date.now(),
    riderUid,
    name:       String(data.name  || '').slice(0, 60),
    phone:      String(data.phone || '').slice(0, 20),
    from:       String(data.from  || '').slice(0, 120),
    to:         String(data.to    || '').slice(0, 120),
    dist:       data.dist ?? '—',
    fromLat:    data.fromLat ?? null,
    fromLng:    data.fromLng ?? null,
    toLat:      data.toLat   ?? null,
    toLng:      data.toLng   ?? null,
    vehicle:    data.vehicle || 'motorbike',
    price:      num(data.price),
    inputMode:  data.inputMode || 'manual',
    status:     ST.PENDING,
    rated:      false,
    osrmDist:   data.osrmDist     ?? null,
    osrmDuration: data.osrmDuration ?? null,
    createdAt:  Date.now(),
    time:       new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
  };

  const r = await push(ref(db, PATHS.requests), payload);
  return { ...payload, _fbKey: r.key };
}

// ══════════════════════════════════════════
// قبول مباشر (السائق) — transaction
// ينجح بس لو الطلب لسه pending/bidding ومحدش قبله
// ══════════════════════════════════════════
export async function acceptRequest(key, driver) {
  if (!key || !driver || !driver.uid) return { ok: false, reason: 'NO_DRIVER' };
  const res = await runTransaction(ref(db, reqPath(key)), current => {
    if (!current) return current;                                   // الطلب اتشال
    if (![ST.PENDING, ST.BIDDING].includes(current.status)) return; // حد سبقه
    if (current.driverUid && current.driverUid !== driver.uid) return;
    current.status      = ST.ACCEPTED;
    current.driverUid   = driver.uid;
    current.driverName  = driver.name  || 'السائق';
    current.driverPhone = driver.phone || '';
    current.driverPhoto = driver.photoURL || '';
    current.acceptedByUid = driver.uid;
    current.acceptedPrice = num(current.price, 0);   // ★ v35: سعر الطلب فقط، لا يقبله السائق بسعر مختلف
    current.acceptedAt  = Date.now();
    return current;
  });
  return { ok: !!res.committed && !!(res.snapshot && res.snapshot.val()), value: res.snapshot && res.snapshot.val() };
}

// ══════════════════════════════════════════
// مزاد متعدد — عروض السائقين
// ══════════════════════════════════════════
export async function placeOffer(key, driver, price) {
  if (!key || !driver || !driver.uid) return false;
  const p = num(price);
  if (!(p >= 1)) return false;

  const snap = await get(ref(db, reqPath(key) + '/status'));
  const status = snap.val();
  if (![ST.PENDING, ST.BIDDING].includes(status)) return false;

  await set(ref(db, `${reqPath(key)}/offers/${driver.uid}`), {
    uid:      driver.uid,
    price:    p,
    name:     driver.name  || 'السائق',
    phone:    driver.phone || '',
    photo:    driver.photoURL || '',
    ts:       Date.now()
  });
  await update(ref(db, reqPath(key)), { status: ST.BIDDING });
  return true;
}

export async function withdrawOffer(key, uid) {
  if (!key || !uid) return;
  await remove(ref(db, `${reqPath(key)}/offers/${uid}`));
}

export function subscribeOffers(key, cb) {
  if (!key) return () => {};
  return onValue(ref(db, `${reqPath(key)}/offers`), snap => {
    const val = snap.val() || {};
    const list = Object.values(val).sort((a, b) => num(a.price) - num(b.price));
    cb(list);
  });
}

// ══════════════════════════════════════════
// اختيار عرض (الراكب) — transaction
// ══════════════════════════════════════════
export async function acceptOffer(key, offer) {
  if (!key || !offer || !offer.uid) return false;
  const res = await runTransaction(ref(db, reqPath(key)), current => {
    if (!current) return current;
    if (![ST.PENDING, ST.BIDDING].includes(current.status)) return;
    if (current.driverUid && current.driverUid !== offer.uid) return;
    current.status        = ST.ACCEPTED;
    current.driverUid     = offer.uid;
    current.driverName    = offer.name  || 'السائق';
    current.driverPhone   = offer.phone || '';
    current.driverPhoto   = offer.photo || '';
    current.acceptedByUid = offer.uid;
    current.acceptedPrice = num(offer.price);
    current.acceptedAt    = Date.now();
    return current;
  });
  return !!res.committed;
}

export async function rejectOffers(key) {
  if (!key) return;
  await remove(ref(db, `${reqPath(key)}/offers`));
  await update(ref(db, reqPath(key)), { status: ST.PENDING });
}

// ══════════════════════════════════════════
// بدء الرحلة (السائق) — transaction
// ══════════════════════════════════════════
export async function startTrip(key, uid) {
  if (!key) return false;
  const res = await runTransaction(ref(db, reqPath(key)), current => {
    if (!current || current.status !== ST.ACCEPTED) return;
    if (uid && current.driverUid !== uid) return;
    current.status    = ST.INPROGRESS;
    current.startedAt = Date.now();
    return current;
  });
  return !!res.committed;
}

// ══════════════════════════════════════════
// انتهاء الرحلة — transaction، مرة واحدة بس
// ★ ده اللي بيمنع خصم العمولة مرتين
// ══════════════════════════════════════════
export async function completeTrip(key, byRole) {
  if (!key) return { ok: false, reason: 'NO_KEY' };
  let finalVal = null;
  const res = await runTransaction(ref(db, reqPath(key)), current => {
    if (!current) return current;
    if (current.status === ST.DONE) return;                 // متسجلة خلاص
    if (![ST.ACCEPTED, ST.INPROGRESS].includes(current.status)) return;
    current.status  = ST.DONE;
    current.doneAt  = Date.now();
    current.doneBy  = byRole === 'rider' ? 'rider' : 'driver';
    current.acceptedPrice = num(current.acceptedPrice, num(current.driverOffer, num(current.price, 0)));
    return current;
  });
  if (res.committed && res.snapshot) finalVal = res.snapshot.val();
  // ★ v33: أوقف بث GPS بعد انتهاء الرحلة (كان بيفضل يكتب driverLoc على رحلة منتهية)
  if (res.committed) {
    if (typeof window.stopDriverGpsWatch === 'function') window.stopDriverGpsWatch();
    if (typeof window.stopRiderGpsWatch  === 'function') window.stopRiderGpsWatch();
  }
  return { ok: !!res.committed, value: finalVal };
}

// ══════════════════════════════════════════
// إلغاء
// ══════════════════════════════════════════
export async function cancelTrip(key, role) {
  if (!key) return false;
  const res = await runTransaction(ref(db, reqPath(key)), current => {
    if (!current) return current;
    if (current.status === ST.DONE) return;
    if (![ST.PENDING, ST.BIDDING, ST.ACCEPTED, ST.INPROGRESS].includes(current.status)) return;
    current.status = role === 'driver' ? ST.CANCELLED_BY_DRIVER : ST.CANCELLED_BY_RIDER;
    current.cancelledAt = Date.now();
    return current;
  });
  if (res.committed) {
    if (typeof window.stopDriverGpsWatch === 'function') window.stopDriverGpsWatch();
    if (typeof window.stopRiderGpsWatch  === 'function') window.stopRiderGpsWatch();
  }
  return !!res.committed;
}

// ══════════════════════════════════════════
// انتهاء وقت الانتظار — بيتم من جهاز الراكب نفسه
// ★ v30: مفيش عميل بيكتب على طلبات غيره
// ══════════════════════════════════════════
export async function expireMyRequest(key) {
  if (!key) return false;
  const res = await runTransaction(ref(db, reqPath(key)), current => {
    if (!current) return current;
    if (![ST.PENDING, ST.BIDDING].includes(current.status)) return;
    current.status = ST.CANCELLED_BY_SYSTEM;
    current.cancelledAt = Date.now();
    return current;
  });
  return !!res.committed;
}

// ══════════════════════════════════════════
// التقييم — transaction على عدّاد السائق
// ══════════════════════════════════════════
export async function rateTrip(key, driverUid, stars) {
  const n = num(stars);
  const me = S.currentUser && S.currentUser.uid;
  if (!key || !driverUid || !me || n < 1 || n > 5) return false;

  // ★ v35: ادّعاء التقييم على الطلب أولاً (مرة واحدة) — وما بنعلّمش rated قبل ما العدّادات تنجح
  const claim = await runTransaction(ref(db, reqPath(key)), current => {
    if (!current) return current;
    if (current.status !== ST.DONE) return current;          // رحلة منتهية بس
    if (current.riderUid !== me) return current;             // صاحب الطلب بس
    if (current.driverUid !== driverUid) return current;
    if (current.rated || current.ratingClaim) return current; // اتقيّمت أو فيه تقييم جارٍ
    current.ratingClaim = { by: me, stars: n, at: Date.now() };
    return current;
  });
  if (!claim.committed) return false;

  const clearClaim = async () => {
    try {
      await runTransaction(ref(db, reqPath(key)), cur => {
        if (!cur || !cur.ratingClaim || cur.rated) return cur;
        delete cur.ratingClaim;
        return cur;
      });
    } catch (e) { /* تجاهل */ }
  };

  try {
    // pendingRating على عقدة السائق: القواعد بتتحقق إن الطلب منتهي وبتاع نفس الراكب والسائق
    await set(ref(db, `${PATHS.drivers}/${driverUid}/pendingRating`), { by: me, key, stars: n, ts: Date.now() });
    const [starsSnap, countSnap] = await Promise.all([
      get(ref(db, `${PATHS.drivers}/${driverUid}/totalStars`)),
      get(ref(db, `${PATHS.drivers}/${driverUid}/ratingCount`))
    ]);
    await update(ref(db, `${PATHS.drivers}/${driverUid}`), {
      totalStars:  num(starsSnap.val()) + n,
      ratingCount: num(countSnap.val()) + 1
    });
  } catch (e) {
    console.warn('rateTrip counters', e && e.code);
    try { await remove(ref(db, `${PATHS.drivers}/${driverUid}/pendingRating`)); } catch (e2) {}
    await clearClaim();
    return false;
  }

  // العدّادات نجحت — دلوقتي نعلّم الطلب مقبول التقييم
  const marked = await runTransaction(ref(db, reqPath(key)), current => {
    if (!current) return current;
    current.rated = true;
    current.ratingStars = n;
    delete current.ratingClaim;
    return current;
  });
  try { await remove(ref(db, `${PATHS.drivers}/${driverUid}/pendingRating`)); } catch (e) {}
  if (!marked.committed) { await clearClaim(); return false; }
  return true;
}

// ★ v35: هل الطلب لسه مفتوح؟ (بدل الاعتماد على S.requests اللي بتبقى فاضية في وضع الراكب)
export async function isRequestOpen(key) {
  if (!key) return false;
  try {
    const snap = await get(ref(db, reqPath(key) + '/status'));
    return [ST.PENDING, ST.BIDDING].includes(snap.val());
  } catch (e) { return false; }
}

// ══════════════════════════════════════════
// قراءة الرحلات — مفلترة من السيرفر، مش الكل ثم فلترة
// ══════════════════════════════════════════
export async function fetchMyTrips(riderUid, limit = 60) {
  if (!riderUid) return [];
  const snap = await get(query(
    ref(db, PATHS.requests),
    orderByChild('riderUid'),
    equalTo(riderUid),
    limitToLast(limit)
  ));
  return toArray(snap).sort((a, b) => num(b.id) - num(a.id));
}

export async function fetchDriverTrips(driverUid, limit = 100) {
  if (!driverUid) return [];
  const snap = await get(query(
    ref(db, PATHS.requests),
    orderByChild('driverUid'),
    equalTo(driverUid),
    limitToLast(limit)
  ));
  return toArray(snap).sort((a, b) => num(b.id) - num(a.id));
}

export function watchRequest(key, cb) {
  if (!key) return () => {};
  return onValue(ref(db, reqPath(key)), snap => cb(snap.exists() ? { ...snap.val(), _fbKey: key } : null));
}

function toArray(snap) {
  if (!snap || !snap.exists()) return [];
  return Object.entries(snap.val()).map(([k, v]) => ({ ...v, _fbKey: k }));
}
