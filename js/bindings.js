/* ══════════════════════════════════════════════
   bindings.js — وردان رايد
   ★ v30: مفيش onclick في HTML خلاص.
   كل زرار بيقول هو بيعمل إيه في data-action،
   والمستمع المركزي هنا هو اللي بينفّذ.
   ══════════════════════════════════════════════ */

function _args(el, evt) {
  const raw = el.getAttribute('data-args');
  if (!raw) return [];
  let parsed;
  try { parsed = JSON.parse(raw); } catch (e) { parsed = []; }
  if (!Array.isArray(parsed)) parsed = [parsed];
  return parsed.map(a => {
    if (a === '$el')   return el;
    if (a === '$val')  return el.value;
    if (a === '$num')  return Number(el.value);
    if (a === '$evt')  return evt;
    if (a === '$checked') return el.checked;
    return a;
  });
}

function _run(el, evt, attr) {
  const name = el.getAttribute(attr);
  if (!name) return;
  const fn = window[name];
  if (typeof fn !== 'function') {
    console.warn('binding: no handler for', name);
    return;
  }
  try {
    fn.apply(el, _args(el, evt));
  } catch (e) {
    console.error('binding failed:', name, e);
  }
}

export function initBindings() {
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    if (el.closest('[data-stop]') && el !== el.closest('[data-stop]') && !el.hasAttribute('data-action-allow')) {
      // الضغط جوّه صندوق موقوف ما يقفلش اللي برّاه
    }
    e.stopPropagation();
    if (el.tagName === 'A' && el.getAttribute('href') && el.getAttribute('href') !== '#') {
      // اللينكات (tel:) تفضل تشتغل عادي، بس بننفّذ الأكشن كمان لو موجود
    }
    _run(el, e, 'data-action');
  });

  document.addEventListener('input', e => {
    const el = e.target.closest('[data-on-input]');
    if (el) _run(el, e, 'data-on-input');
  });

  document.addEventListener('change', e => {
    const el = e.target.closest('[data-on-change]');
    if (el) _run(el, e, 'data-on-change');
  });

  document.addEventListener('focusin', e => {
    const el = e.target.closest('[data-on-focus]');
    if (el) _run(el, e, 'data-on-focus');
  });

  // Enter يبعت في الدردشة
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    const t = e.target;
    if (t && t.id === 'chatInput')       { e.preventDefault(); window.sendChatMsg(); }
    if (t && t.id === 'atpInlineInput')  { e.preventDefault(); window.sendInlineChatMsg(); }
  });

  // إغلاق قوائم الإيحاء وقائمة الحساب عند الضغط برّه
  document.addEventListener('click', e => {
    if (!e.target.closest('.geo-suggest-wrap') && !e.target.closest('input')) {
      document.querySelectorAll('.geo-suggest').forEach(b => {
        b.classList.remove('show');
        b.innerHTML = '';
      });
    }
    if (!e.target.closest('#accountMenu') && !e.target.closest('#userChip')) {
      window.closeAccountMenu && window.closeAccountMenu();
    }
  });

  // زر الرجوع في أندرويد
  window.addEventListener('popstate', () => {
    const overlays = [
      { id: 'activeTripOverlay', closeFn: window.closeActiveTripOverlay },
      { id: 'liveTrackOverlay',  closeFn: window.closeLiveTrack },
      { id: 'chatOverlay',       closeFn: window.closeChat },
      { id: 'ratingModal',       closeFn: window.closeRatingModal },
      { id: 'profileModal',      closeFn: window.closeProfileModal },
      { id: 'authModal',         closeFn: window.closeAuthModal },
      { id: 'adminDash',         closeFn: window.closeAdmin }
    ];
    for (const { id, closeFn } of overlays) {
      const el = document.getElementById(id);
      if (el && (el.classList.contains('show') || el.style.display === 'block')) {
        if (typeof closeFn === 'function') closeFn();
        history.pushState(null, '', location.href);
        return;
      }
    }
  });
  history.pushState(null, '', location.href);
}

// ══════════════════════════════════════════
// أكشنات مركبة — بدل ما كان HTML بيستدعي أكتر من دالة في onclick
// ══════════════════════════════════════════
window.openProfileFromMenu = function () {
  window.closeAccountMenu();
  window.openProfileModal();
};
window.goMyTrips = function () {
  window.closeAccountMenu();
  window.switchMain('rider');
  window.switchRiderTab('mytrips');
  window.renderMyTrips();
};
window.logoutFromMenu = function () {
  window.closeAccountMenu();
  window.doLogout();
};
window.openChatFromNotif = function () {
  window.closeChatNotif();
  window.openChat();
};
window.zoomIn  = function () { if (window.map) window.map.zoomIn(); };
window.zoomOut = function () { if (window.map) window.map.zoomOut(); };
