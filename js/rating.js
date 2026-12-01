/* ══════════════════════════════════════════════
   rating.js — وردان رايد
   تقييم الرحلة — مرة واحدة لكل رحلة (transaction)
   ══════════════════════════════════════════════ */

import { S, showToast } from './state.js';

import { rateTrip } from './trips.js';
import { trackEvent } from './firebase-config.js';

export function openRatingModal(req) {
  if (!req) return;
  S.ratingReqId     = req._fbKey || null;
  S.ratingDriverUid = req.driverUid || req.acceptedByUid || null;
  S.selectedRating  = 0;

  document.querySelectorAll('.star-btn').forEach(b => b.classList.remove('active'));

  const nameEl = document.getElementById('ratingDriverName');
  if (nameEl) {
    nameEl.textContent = req.driverName
      ? `كيف كانت تجربتك مع السائق ${req.driverName}؟`
      : 'كيف كانت تجربتك مع السائق؟';
  }
  const modal = document.getElementById('ratingModal');
  if (modal) modal.classList.add('show');
}
window.openRatingModal = openRatingModal;

export function closeRatingModal() {
  const modal = document.getElementById('ratingModal');
  if (modal) modal.classList.remove('show');
}
window.closeRatingModal = closeRatingModal;

export function setStar(n) {
  S.selectedRating = n;
  document.querySelectorAll('.star-btn').forEach((b, i) => b.classList.toggle('active', i < n));
}
window.setStar = setStar;

export async function submitRating() {
  if (!S.selectedRating) { showToast('⭐ اختر عدد النجوم أولاً'); return; }
  if (!S.ratingReqId || !S.ratingDriverUid) { closeRatingModal(); return; }

  try {
    const ok = await rateTrip(S.ratingReqId, S.ratingDriverUid, S.selectedRating);
    if (!ok) { showToast('ℹ️ الرحلة دي اتقيّمت قبل كده'); }
    else     { showToast('⭐ شكراً على تقييمك!'); }
    trackEvent('rate_driver', { stars: S.selectedRating });
  } catch (e) {
    showToast('⚠️ تعذر إرسال التقييم — حاول تاني');
  }
  closeRatingModal();
  if (typeof window.renderMyTrips === 'function') window.renderMyTrips();
}
window.submitRating = submitRating;
