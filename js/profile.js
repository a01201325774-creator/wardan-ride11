/* ══════════════════════════════════════════════
   profile.js — وردان رايد
   الملف الشخصي للسائق، الحالة، شريحة المستخدم
   ══════════════════════════════════════════════ */

import { db, ref, update, PATHS as _unused } from './firebase-config.js';
import { S, PATHS, showToast } from './state.js';
import { esc, num } from './utils.js';

// ══════════════════════════════════════════
// كارت الملف الشخصي
// ══════════════════════════════════════════
export function renderProfileCard() {
  const card = document.getElementById('driverProfileCard');
  if (!card) return;
  if (!S.currentUser || S.currentUser.isAnonymous) { card.style.display = 'none'; return; }

  card.style.display = 'flex';
  const d = S.currentDriverData || {};

  const nameEl  = document.getElementById('driverProfileName');
  const phoneEl = document.getElementById('driverProfilePhone');
  if (nameEl)  nameEl.textContent  = d.name || S.currentUser.email || 'السائق';
  if (phoneEl) phoneEl.textContent = d.phone || '';

  const count = num(d.ratingCount);
  const avg   = count > 0 ? (num(d.totalStars) / count).toFixed(1) : null;
  const stars = avg ? '★'.repeat(Math.round(avg)) + '☆'.repeat(5 - Math.round(avg)) : '☆☆☆☆☆';
  const ratingEl = document.getElementById('driverProfileRating');
  if (ratingEl) {
    ratingEl.innerHTML = `<span class="stars">${stars}</span>
      <span class="rating-val">${avg ? `${avg} / 5 (${count} تقييم)` : 'لا يوجد تقييم بعد'}</span>`;
  }

  const wrap = document.getElementById('driverAvatarWrap');
  if (wrap) {
    const photo = String(d.photoURL || '');
    const okPhoto = /^https:\/\//i.test(photo) || /^data:image\//i.test(photo);
    wrap.innerHTML = okPhoto
      ? `<img src="${esc(photo)}" class="profile-avatar" alt="صورة السائق"/>`
      : `<div class="profile-avatar-placeholder"><i class="ti ti-user"></i></div>`;
  }

  const isOnline = d.isOnline || false;
  const btn = document.getElementById('driverStatusBtn');
  if (btn) {
    btn.className = 'profile-status ' + (isOnline ? 'status-online' : 'status-offline');
    btn.innerHTML = `<i class="ti ti-circle${isOnline ? '-filled' : ''}"></i> <span>${isOnline ? 'متاح الآن 🟢' : 'غير متاح'}</span>`;
  }
}
window.renderProfileCard = renderProfileCard;

export async function toggleDriverStatus() {
  if (!S.currentUser || S.currentUser.isAnonymous) { showToast('⚠️ سجّل دخول كسائق أولاً'); return; }
  const isOnline = !(S.currentDriverData && S.currentDriverData.isOnline);
  await update(ref(db, PATHS.drivers + '/' + S.currentUser.uid), { isOnline });
  showToast(isOnline ? '🟢 أنت الآن متاح للطلبات' : '🔴 تم تعيينك كغير متاح');
}
window.toggleDriverStatus = toggleDriverStatus;

// ══════════════════════════════════════════
// تعديل الملف
// ══════════════════════════════════════════
export function openProfileModal() {
  if (!S.currentUser || S.currentUser.isAnonymous) { window.openAuthModal('driver'); return; }
  const d = S.currentDriverData || {};
  const nameEl  = document.getElementById('editName');
  const phoneEl = document.getElementById('editPhone');
  if (nameEl)  nameEl.value  = d.name  || '';
  if (phoneEl) phoneEl.value = d.phone || '';

  const prev = document.getElementById('editAvatarPreview');
  if (prev) {
    const photo = String(d.photoURL || '');
    const okPhoto = /^https:\/\//i.test(photo) || /^data:image\//i.test(photo);
    if (okPhoto) prev.outerHTML = `<img id="editAvatarPreview" src="${esc(photo)}" class="avatar-preview" alt=""/>`;
  }
  S.avatarFileData = null;
  const modal = document.getElementById('profileModal');
  if (modal) modal.classList.add('show');
}
window.openProfileModal = openProfileModal;

export function closeProfileModal() {
  const modal = document.getElementById('profileModal');
  if (modal) modal.classList.remove('show');
}
window.closeProfileModal = closeProfileModal;

export function previewAvatar(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  S.avatarFileData = file;
  const reader = new FileReader();
  reader.onload = ev => {
    const prev = document.getElementById('editAvatarPreview');
    if (!prev) return;
    prev.outerHTML = `<img id="editAvatarPreview" src="${ev.target.result}" class="avatar-preview" alt=""/>`;
  };
  reader.readAsDataURL(file);
}
window.previewAvatar = previewAvatar;

export async function saveProfile() {
  if (!S.currentUser || S.currentUser.isAnonymous) { showToast('⚠️ يجب تسجيل الدخول أولاً'); return; }
  const name  = (document.getElementById('editName').value  || '').trim();
  const phone = (document.getElementById('editPhone').value || '').trim();
  if (!name || !phone) { showToast('⚠️ أدخل الاسم والهاتف'); return; }
  if (!/^01\d{9}$/.test(phone)) { showToast('⚠️ رقم الموبايل لازم 11 رقم ويبدأ بـ 01'); return; }

  const saveBtn = document.querySelector('#profileModal .btn-green');
  if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '⏳ جاري الحفظ...'; }

  let photoURL = (S.currentDriverData && S.currentDriverData.photoURL) || '';
  if (S.avatarFileData) {
    try {
      photoURL = await _compressImageToBase64(S.avatarFileData, 200, 0.7);
      S.avatarFileData = null;
    } catch (e) { showToast('⚠️ لم تُحفظ الصورة — سيُحفظ الاسم والهاتف فقط'); }
  }

  try {
    await update(ref(db, PATHS.drivers + '/' + S.currentUser.uid), {
      name: name.slice(0, 60), phone: phone.slice(0, 20), photoURL
    });
    if (!S.currentDriverData) S.currentDriverData = {};
    S.currentDriverData.name = name;
    S.currentDriverData.phone = phone;
    S.currentDriverData.photoURL = photoURL;
    updateUserChip(S.currentDriverData);
    showToast('✅ تم حفظ الملف الشخصي بنجاح');
    closeProfileModal();
  } catch (e) {
    showToast('❌ فشل الحفظ — تحقق من الاتصال وأعد المحاولة');
  } finally {
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '💾 حفظ التغييرات'; }
  }
}
window.saveProfile = saveProfile;

function _compressImageToBase64(file, maxSize, quality) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width, h = img.height;
        if (w > maxSize || h > maxSize) {
          if (w > h) { h = Math.round(h * maxSize / w); w = maxSize; }
          else       { w = Math.round(w * maxSize / h); h = maxSize; }
        }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ══════════════════════════════════════════
// شريحة المستخدم وقائمة الحساب
// ══════════════════════════════════════════
export function updateUserChip(driverData) {
  const chipName   = document.getElementById('userChipName');
  const chipAvatar = document.getElementById('userChipAvatar');
  const acctName   = document.getElementById('acctMenuName');
  const acctEmail  = document.getElementById('acctMenuEmail');
  const acctAvatar = document.getElementById('acctMenuAvatar');

  const name  = (driverData && driverData.name) || (S.currentUser && S.currentUser.email) || 'أهلاً';
  const email = (S.currentUser && S.currentUser.email) || '';
  const photo = String((driverData && driverData.photoURL) || '');
  const okPhoto = /^https:\/\//i.test(photo) || /^data:image\//i.test(photo);

  if (chipName)  chipName.textContent  = String(name).split(' ')[0];
  if (acctName)  acctName.textContent  = name;
  if (acctEmail) acctEmail.textContent = email;

  if (okPhoto) {
    if (chipAvatar) chipAvatar.innerHTML = `<img src="${esc(photo)}" style="width:100%;height:100%;object-fit:cover;border-radius:50%" alt=""/>`;
    if (acctAvatar) acctAvatar.innerHTML = `<img src="${esc(photo)}" style="width:100%;height:100%;object-fit:cover;border-radius:50%" alt=""/>`;
  } else {
    if (chipAvatar) chipAvatar.textContent = String(name).charAt(0) || '👤';
    if (acctAvatar) acctAvatar.textContent = '👤';
  }
}
window.updateUserChip = updateUserChip;

export function openAccountMenu() {
  const menu = document.getElementById('accountMenu');
  if (menu) menu.style.display = 'block';
}
window.openAccountMenu = openAccountMenu;

export function closeAccountMenu() {
  const menu = document.getElementById('accountMenu');
  if (menu) menu.style.display = 'none';
}
window.closeAccountMenu = closeAccountMenu;
