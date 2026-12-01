/* ══════════════════════════════════════════════
   chat.js — وردان رايد
   الدردشة بين الراكب والسائق (شاشة كاملة + داخل الرحلة)
   ══════════════════════════════════════════════ */

import { db, ref, push, onValue } from './firebase-config.js';
import { S, PATHS, showToast, playNotifSound, loadRiderSession } from './state.js';
import { esc, num, fmtTime } from './utils.js';
import { R } from './runtime.js';

// ══════════════════════════════════════════
// فتح الدردشة لرحلة معينة (بدل ما الكود القديم كان بيعتمد
// على متغيرات عامة بتتغير من كل حتة)
// ══════════════════════════════════════════
export function openChatFor(reqKey, role) {
  if (!reqKey) return;
  S.chatReqKey = reqKey;
  S.chatRole   = role || (S.currentUser && !S.currentUser.isAnonymous ? 'driver' : 'rider');
  subscribeChat(reqKey);
  if (typeof window.showChatFab === 'function') window.showChatFab();
  openChat();
}
window.openChatFor = openChatFor;

export function subscribeChat(reqKey) {
  if (!reqKey) return;
  if (R.chatUnsubscribe) { R.chatUnsubscribe(); R.chatUnsubscribe = null; }
  S.chatReqKey = reqKey;
  S.lastChatMsgCount = -1;

  R.chatUnsubscribe = onValue(ref(db, `${PATHS.requests}/${reqKey}/messages`), snap => {
    const data = snap.val();
    const msgs = data ? Object.values(data) : [];
    msgs.sort((a, b) => num(a.ts) - num(b.ts));
    _renderChatMessages(msgs);
    _renderInlineChat(msgs);

    if (S.lastChatMsgCount === -1) { S.lastChatMsgCount = msgs.length; return; }
    if (msgs.length > S.lastChatMsgCount) {
      const newCount   = msgs.length - S.lastChatMsgCount;
      const chatOpen   = document.getElementById('chatOverlay')?.classList.contains('show');
      const inlineOpen = S.inlineChatOpen;
      if (!chatOpen && !inlineOpen) {
        S.chatUnreadCount += newCount;
        _paintUnread(S.chatUnreadCount);
        playNotifSound();
        const last = msgs[msgs.length - 1];
        if (last && last.senderRole !== S.chatRole) {
          _showChatNotifPopup(last.senderName || 'رسالة جديدة', last.text);
        }
      }
    }
    S.lastChatMsgCount = msgs.length;
  }, err => console.warn('chat listener', err && err.code));
}
window.subscribeChat = subscribeChat;

function _paintUnread(n) {
  const fabBadge = document.getElementById('chatFabBadge');
  if (fabBadge) { fabBadge.textContent = n; fabBadge.classList.add('show'); }
  const dot = document.getElementById('atpChatUnreadDot');
  if (dot) { dot.textContent = n; dot.classList.add('show'); }
  const toggleBtn = document.getElementById('atpChatToggleBtn');
  if (toggleBtn) toggleBtn.classList.add('has-unread');
}

function _bubbles(msgs) {
  const myId   = S.currentUser ? S.currentUser.uid : null;
  const myRole = S.chatRole || (S.currentUser && !S.currentUser.isAnonymous ? 'driver' : 'rider');
  return msgs.map(msg => {
    const isMine = (myId && msg.senderId === myId)
      || (!myId && msg.senderRole === myRole)
      || (myId && !msg.senderId && msg.senderRole === myRole);
    return `<div class="chat-bubble-wrap ${isMine ? 'mine' : 'theirs'}">
      ${!isMine ? `<div class="chat-sender">${esc(msg.senderName || 'المرسل')}</div>` : ''}
      <div class="chat-bubble">${esc(msg.text)}</div>
      <div class="chat-time">${fmtTime(msg.ts)}</div>
    </div>`;
  }).join('');
}

function _renderChatMessages(msgs) {
  const container = document.getElementById('chatMessages');
  if (!container) return;
  if (!msgs.length) {
    container.innerHTML = `<div class="chat-empty"><i class="ti ti-message-off"></i>لا توجد رسائل بعد — ابدأ المحادثة!</div>`;
    return;
  }
  container.innerHTML = _bubbles(msgs);
  container.scrollTop = container.scrollHeight;
}

function _renderInlineChat(msgs) {
  const container = document.getElementById('atpInlineMessages');
  if (!container) return;
  if (!msgs.length) {
    container.innerHTML = `<div class="chat-inline-empty">
      <i class="ti ti-message-off"></i>لا توجد رسائل بعد</div>`;
    return;
  }
  container.innerHTML = _bubbles(msgs);
  container.scrollTop = container.scrollHeight;
}

// ══════════════════════════════════════════
// فتح/إغلاق
// ══════════════════════════════════════════
export function openChat() {
  const overlay = document.getElementById('chatOverlay');
  if (overlay) overlay.classList.add('show');
  S.chatUnreadCount = 0;
  S.lastChatMsgCount = 0;

  const fabBadge = document.getElementById('chatFabBadge');
  if (fabBadge) { fabBadge.classList.remove('show'); fabBadge.textContent = '0'; }
  const dot = document.getElementById('atpChatUnreadDot');
  if (dot) { dot.classList.remove('show'); dot.textContent = '0'; }
  const toggleBtn = document.getElementById('atpChatToggleBtn');
  if (toggleBtn) toggleBtn.classList.remove('has-unread');

  setTimeout(() => {
    const c = document.getElementById('chatMessages');
    if (c) c.scrollTop = c.scrollHeight;
  }, 100);
}
window.openChat = openChat;

export function closeChat() {
  const overlay = document.getElementById('chatOverlay');
  if (overlay) overlay.classList.remove('show');
}
window.closeChat = closeChat;

export function showChatFab() {
  const fab = document.getElementById('chatFab');
  if (fab) fab.classList.add('visible');
}
window.showChatFab = showChatFab;

export function hideChatFab() {
  const fab = document.getElementById('chatFab');
  if (fab) fab.classList.remove('visible');
}
window.hideChatFab = hideChatFab;

export function toggleInlineChat() {
  S.inlineChatOpen = !S.inlineChatOpen;
  const panel = document.getElementById('atpChatPanel');
  if (!panel) return;
  panel.classList.toggle('open', S.inlineChatOpen);
  if (S.inlineChatOpen) {
    S.chatUnreadCount = 0;
    const dot = document.getElementById('atpChatUnreadDot');
    if (dot) { dot.classList.remove('show'); dot.textContent = '0'; }
    const toggleBtn = document.getElementById('atpChatToggleBtn');
    if (toggleBtn) toggleBtn.classList.remove('has-unread');
    setTimeout(() => {
      const msgs = document.getElementById('atpInlineMessages');
      if (msgs) msgs.scrollTop = msgs.scrollHeight;
      const inp = document.getElementById('atpInlineInput');
      if (inp) inp.focus();
    }, 350);
  }
}
window.toggleInlineChat = toggleInlineChat;

// ══════════════════════════════════════════
// إرسال
// ══════════════════════════════════════════
function _senderIdentity() {
  const driverMode = S.currentUser && !S.currentUser.isAnonymous;
  if (driverMode) {
    return {
      senderId:   S.currentUser.uid,
      senderName: (S.currentDriverData && S.currentDriverData.name) || S.currentUser.email || 'السائق',
      senderRole: 'driver'
    };
  }
  const session = loadRiderSession();
  const nameEl  = document.getElementById('rName');
  const phoneEl = document.getElementById('rPhone');
  const name  = (nameEl  && nameEl.value)  || (session && session.riderName)  || 'الراكب';
  const phone = (phoneEl && phoneEl.value) || (session && session.riderPhone) || '';
  return {
    senderId:   S.riderUid || ('rider_' + (phone || 'anon')),
    senderName: name,
    senderRole: 'rider'
  };
}

async function _send(text) {
  const body = String(text || '').trim().slice(0, 1000);
  if (!body) return false;
  if (!S.chatReqKey) { showToast('⚠️ لا توجد رحلة نشطة'); return false; }

  const id = _senderIdentity();
  try {
    await push(ref(db, `${PATHS.requests}/${S.chatReqKey}/messages`), {
      text: body,
      senderId:   id.senderId,
      senderName: String(id.senderName).slice(0, 60),
      senderRole: id.senderRole,
      ts: Date.now()
    });
    return true;
  } catch (e) {
    showToast('⚠️ فشل إرسال الرسالة — تحقق من الاتصال');
    return false;
  }
}

export async function sendChatMsg() {
  const input = document.getElementById('chatInput');
  if (!input) return;
  const text = input.value;
  input.value = '';
  input.style.height = 'auto';
  const ok = await _send(text);
  if (!ok) input.value = text;
}
window.sendChatMsg = sendChatMsg;

export async function sendInlineChatMsg() {
  const input = document.getElementById('atpInlineInput');
  if (!input) return;
  const text = input.value;
  input.value = '';
  input.style.height = 'auto';
  const ok = await _send(text);
  if (!ok) input.value = text;
}
window.sendInlineChatMsg = sendInlineChatMsg;

export function autoResizeChat(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 100) + 'px';
}
window.autoResizeChat = autoResizeChat;

// ══════════════════════════════════════════
// تنبيه رسالة جديدة
// ══════════════════════════════════════════
function _showChatNotifPopup(senderName, msgText) {
  const popup = document.getElementById('chatNotifPopup');
  const progress = document.getElementById('chatNotifProgress');
  if (!popup) return;
  const sEl = document.getElementById('chatNotifSender');
  const mEl = document.getElementById('chatNotifMsg');
  if (sEl) sEl.textContent = senderName;
  if (mEl) mEl.textContent = msgText;
  if (progress) {
    progress.style.animation = 'none';
    void progress.offsetWidth;
    progress.style.animation = 'notifProgress 6s linear forwards';
  }
  popup.style.display = 'block';
  clearTimeout(R.chatNotifTimer);
  R.chatNotifTimer = setTimeout(() => window.closeChatNotif(), 6000);
  const atpOpen = document.getElementById('activeTripOverlay')?.classList.contains('show');
  if (atpOpen && !S.inlineChatOpen) {
    setTimeout(() => { if (!S.inlineChatOpen) toggleInlineChat(); }, 800);
  }
}

export function closeChatNotif() {
  const popup = document.getElementById('chatNotifPopup');
  if (popup) popup.style.display = 'none';
}
window.closeChatNotif = closeChatNotif;
