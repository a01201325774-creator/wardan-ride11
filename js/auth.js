/* ══════════════════════════════════════════════
   auth.js — وردان رايد
   تسجيل الدخول/الإنشاء للسائق، والخروج
   ══════════════════════════════════════════════
   ★ v30: السائق الجديد بيتسجل isApproved:false
   (كان true، فبوابة الموافقة مكانت بتتفعلش أبداً).
   والراكب معاه هوية مجهولة من firebase-config.js.
   ══════════════════════════════════════════════ */

import {
  db, auth, ref, set, update, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, signOut, trackEvent
} from './firebase-config.js';
import { S, PATHS, showToast, clearRiderSession } from './state.js';


export function openAuthModal(purpose) {
  S.authPurpose = purpose || null;
  const modal = document.getElementById('authModal');
  if (modal) modal.classList.add('show');
  const err = document.getElementById('authErr');
  if (err) err.classList.remove('show');
}
window.openAuthModal = openAuthModal;

export function closeAuthModal() {
  const modal = document.getElementById('authModal');
  if (modal) modal.classList.remove('show');
}
window.closeAuthModal = closeAuthModal;

export function switchAuthTab(tab) {
  document.querySelectorAll('.auth-tab').forEach((t, i) =>
    t.classList.toggle('active', (tab === 'login' && i === 0) || (tab === 'register' && i === 1)));
  const loginForm = document.getElementById('loginForm');
  const regForm   = document.getElementById('registerForm');
  if (loginForm) loginForm.classList.toggle('active', tab === 'login');
  if (regForm)   regForm.classList.toggle('active', tab === 'register');
  const err = document.getElementById('authErr');
  if (err) err.classList.remove('show');
}
window.switchAuthTab = switchAuthTab;

function _showAuthErr(msg) {
  const el = document.getElementById('authErr');
  if (!el) { showToast(msg); return; }
  el.textContent = msg;
  el.classList.add('show');
}

function _getAuthError(code) {
  const map = {
    'auth/user-not-found':       'البريد الإلكتروني غير مسجل',
    'auth/wrong-password':       'كلمة المرور غير صحيحة',
    'auth/email-already-in-use': 'البريد الإلكتروني مستخدم بالفعل',
    'auth/invalid-email':        'بريد إلكتروني غير صالح',
    'auth/weak-password':        'كلمة المرور ضعيفة جداً',
    'auth/too-many-requests':    'محاولات كثيرة — انتظر قليلاً',
    'auth/invalid-credential':   'البريد أو كلمة المرور غير صحيحة',
    'auth/network-request-failed': 'مشكلة في الاتصال — حاول تاني'
  };
  return map[code] || 'حدث خطأ — حاول مرة أخرى';
}

export async function doLogin() {
  const emailEl = document.getElementById('loginEmail');
  const passEl  = document.getElementById('loginPass');
  const email = (emailEl && emailEl.value || '').trim();
  const pass  = (passEl && passEl.value) || '';
  if (!email || !pass) { _showAuthErr('يرجى إدخال البريد وكلمة المرور'); return; }
  try {
    await signInWithEmailAndPassword(auth, email, pass);
    closeAuthModal();
    showToast('✅ أهلاً بك في وردان رايد!');
    trackEvent('login', { method: 'email' });
    const savedMode = localStorage.getItem('wrdnAppMode');
    if (S.authPurpose === 'driver') window.switchMain('driver');
    else if (savedMode) window._applyAppMode(savedMode);
  } catch (e) { _showAuthErr(_getAuthError(e.code)); }
}
window.doLogin = doLogin;

export async function doRegister() {
  const name  = (document.getElementById('regName').value  || '').trim();
  const phone = (document.getElementById('regPhone').value || '').trim();
  const email = (document.getElementById('regEmail').value || '').trim();
  const pass  = (document.getElementById('regPass').value  || '');
  if (!name || !phone || !email || !pass) { _showAuthErr('يرجى ملء جميع الحقول'); return; }
  if (pass.length < 6) { _showAuthErr('كلمة المرور يجب أن تكون 6 أحرف على الأقل'); return; }
  if (!/^01\d{9}$/.test(phone)) { _showAuthErr('رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01'); return; }

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    const uid  = cred.user.uid;
    await set(ref(db, PATHS.drivers + '/' + uid), {
      uid,
      name:       name.slice(0, 60),
      phone:      phone.slice(0, 20),
      email:      email.slice(0, 120),
      photoURL:   '',
      totalStars: 0,
      ratingCount: 0,
      isOnline:   false,
      isApproved: false,          // ★ v30: لازم موافقة المشرف
      fcmToken:   '',
      createdAt:  Date.now()
    });
    closeAuthModal();
    showToast('🎉 تم إنشاء حسابك — في انتظار موافقة المشرف');
    trackEvent('sign_up', { method: 'email' });
    if (S.authPurpose === 'driver') window.switchMain('driver');
  } catch (e) { _showAuthErr(_getAuthError(e.code)); }
}
window.doRegister = doRegister;

export async function doLogout() {
  try {
    if (S.currentUser && !S.currentUser.isAnonymous) {
      await update(ref(db, PATHS.drivers + '/' + S.currentUser.uid), { isOnline: false });
    }
  } catch (e) {}
  await signOut(auth);
  closeProfileModalSafe();
  if (typeof window.closeChat === 'function') window.closeChat();
  if (typeof window.hideChatFab === 'function') window.hideChatFab();
  clearRiderSession();
  showToast('تم تسجيل الخروج');
  window.switchMain('rider');
  // نرجّع هوية الراكب المجهولة بعد الخروج
  const { ensureRiderAuth } = await import('./firebase-config.js');
  const u = await ensureRiderAuth();
  S.riderUid = u ? u.uid : null;
}
window.doLogout = doLogout;

function closeProfileModalSafe() {
  const m = document.getElementById('profileModal');
  if (m) m.classList.remove('show');
}
