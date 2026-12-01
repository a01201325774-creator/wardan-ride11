/* ══════════════════════════════════════════════
   admin.js — وردان رايد
   لوحة تحكم المشرف
   ══════════════════════════════════════════════
   ★ v30: كل البيانات اللي بتتعرض هنا بتعدي على esc()،
   وكل عملية حساسة (موافقة، تسوية، حذف، أرشفة) ليها
   قاعدة في database.rules.json بتمنع غير الأدمن.
   ══════════════════════════════════════════════ */

import { db, ref, update, remove, ADMIN_EMAIL } from './firebase-config.js';
import { S, PATHS, showToast } from './state.js';
import { esc, num, money, fmtDateTime, ST } from './utils.js';
import { calcCommission } from './finance.js';
import { fetchRecentDone } from './firebase-listeners.js';

function _isAdmin() {
  return !!(S.currentUser && !S.currentUser.isAnonymous && S.currentUser.email === ADMIN_EMAIL);
}

export function openAdmin() {
  if (!_isAdmin()) return;
  const dash = document.getElementById('adminDash');
  if (dash) dash.classList.add('show');
  adminSwitchTab('drivers');
}
window.openAdmin = openAdmin;

export function closeAdmin() {
  const dash = document.getElementById('adminDash');
  if (dash) dash.classList.remove('show');
}
window.closeAdmin = closeAdmin;

export function refreshAdminIfOpen() {
  const dash = document.getElementById('adminDash');
  if (!dash || !dash.classList.contains('show')) return;
  const active = document.querySelector('.admin-tab-active');
  if (active && active.id) adminSwitchTab(active.id.replace('adminTab_', ''));
}
window.refreshAdminIfOpen = refreshAdminIfOpen;

export function adminSwitchTab(tab) {
  ['drivers', 'trips', 'emails', 'settlements'].forEach(t => {
    const btn  = document.getElementById('adminTab_' + t);
    const pane = document.getElementById('adminPane_' + t);
    if (btn)  btn.classList.toggle('admin-tab-active', t === tab);
    if (pane) pane.style.display = t === tab ? 'block' : 'none';
  });
  _updateMonitor();
  if (tab === 'drivers')     _renderDrivers();
  if (tab === 'trips')       _renderTrips();
  if (tab === 'emails')      _renderEmails();
  if (tab === 'settlements' && typeof window.renderAdminSettlementsTab === 'function') {
    window.renderAdminSettlementsTab();
  }
}
window.adminSwitchTab = adminSwitchTab;

function _updateMonitor() {
  const drivers = Object.values(S.drivers || {});
  const el1 = document.getElementById('adminOnlineCount');
  const el2 = document.getElementById('adminActiveTrips');
  const el3 = document.getElementById('adminTotalDrivers');
  const el4 = document.getElementById('adminApprovedDrivers');
  if (el1) el1.textContent = drivers.filter(d => d.isOnline).length;
  if (el2) el2.textContent = S.requests.filter(r => [ST.ACCEPTED, ST.INPROGRESS].includes(r.status)).length;
  if (el3) el3.textContent = drivers.length;
  if (el4) el4.textContent = drivers.filter(d => d.isApproved).length;
}

// ══════════════════════════════════════════
// السائقون
// ══════════════════════════════════════════
async function _renderDrivers() {
  const list = document.getElementById('adminDriversList');
  if (!list) return;

  const driverArr = Object.values(S.drivers || {});
  _updateMonitor();

  if (!driverArr.length) {
    list.innerHTML = '<div class="empty"><i class="ti ti-user-off"></i>لا يوجد سائقون مسجلون بعد</div>';
    return;
  }

  let doneTrips = [];
  try { doneTrips = await fetchRecentDone(300); } catch (e) { console.warn('admin trips', e && e.code); }

  list.innerHTML = driverArr.map(d => {
    const count = num(d.ratingCount);
    const avg   = count > 0 ? (num(d.totalStars) / count).toFixed(1) : '—';
    const photo = String(d.photoURL || '');
    const okPhoto = /^https:\/\//i.test(photo) || /^data:image\//i.test(photo);

    const mine    = doneTrips.filter(r => r.driverUid === d.uid);
    const owed    = mine.reduce((s, r) => s + calcCommission(num(r.acceptedPrice, num(r.price))), 0);
    const openCnt = S.requests.filter(r => r.driverUid === d.uid).length;

    return `
    <div class="driver-admin-card">
      <div class="dac-top">
        ${okPhoto ? `<img src="${esc(photo)}" class="dac-avatar" alt=""/>` : `<div class="dac-avatar-ph"><i class="ti ti-user"></i></div>`}
        <div class="dac-info">
          <div class="dac-name">${esc(d.name || 'بدون اسم')}</div>
          <div class="dac-phone"><i class="ti ti-phone" style="font-size:11px"></i> ${esc(d.phone || '—')}</div>
          <div class="dac-email"><i class="ti ti-mail" style="font-size:11px"></i> ${esc(d.email || '—')}</div>
          <div class="dac-rating">⭐ ${esc(avg)} (${count} تقييم)</div>
          <div class="dac-meta">🚗 نشطة: ${openCnt} · ✅ مكتملة: ${mine.length} · 💰 مستحقة: ${money(owed)} جنيه</div>
        </div>
        <div class="dac-badges">
          <span class="dac-badge ${d.isOnline ? 'dac-online' : 'dac-offline'}">${d.isOnline ? '🟢 متصل' : '⚫ غير متصل'}</span>
          <span class="dac-badge ${d.isApproved ? 'dac-approved' : 'dac-pending'}">${d.isApproved ? 'نشط' : 'موقوف'}</span>
        </div>
      </div>
      <div class="dac-actions">
        <button class="dac-btn ${d.isApproved ? 'dac-suspend' : 'dac-approve'}" data-uid="${esc(d.uid)}" data-approve="${d.isApproved ? '1' : '0'}" data-act="approve">
          <i class="ti ti-${d.isApproved ? 'ban' : 'check'}"></i> ${d.isApproved ? 'إيقاف' : 'تشغيل'}</button>
        <button class="dac-btn dac-reset" data-uid="${esc(d.uid)}" data-act="reset"><i class="ti ti-refresh"></i> إعادة التقييم</button>
        <button class="dac-btn dac-delete" data-uid="${esc(d.uid)}" data-name="${esc(d.name || 'هذا السائق')}" data-act="delete"><i class="ti ti-trash"></i> حذف</button>
      </div>
    </div>`;
  }).join('');

  list.querySelectorAll('[data-act]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const uid = btn.getAttribute('data-uid');
      const act = btn.getAttribute('data-act');
      if (act === 'approve') await adminToggleApproval(uid, btn.getAttribute('data-approve') === '1');
      if (act === 'reset')   await adminResetRating(uid);
      if (act === 'delete')  await adminDeleteDriver(uid, btn.getAttribute('data-name'));
    });
  });
}

export async function adminToggleApproval(uid, current) {
  if (!_isAdmin() || !uid) return;
  await update(ref(db, PATHS.drivers + '/' + uid), { isApproved: !current });
  showToast(current ? '🔴 تم إيقاف السائق' : '✅ تم تفعيل السائق');
}
window.adminToggleApproval = adminToggleApproval;

export async function adminResetRating(uid) {
  if (!_isAdmin() || !uid) return;
  await update(ref(db, PATHS.drivers + '/' + uid), { totalStars: 0, ratingCount: 0 });
  showToast('🔄 تم إعادة ضبط التقييم');
}
window.adminResetRating = adminResetRating;

export async function adminDeleteDriver(uid, name) {
  if (!_isAdmin() || !uid) return;
  if (!confirm(`هل أنت متأكد من حذف حساب "${name || 'هذا السائق'}"؟ هذا الإجراء لا يمكن التراجع عنه.`)) return;
  try {
    await remove(ref(db, PATHS.drivers + '/' + uid));
    showToast('🗑️ تم حذف السائق من قاعدة البيانات');
  } catch (e) {
    showToast('⚠️ فشل الحذف');
  }
}
window.adminDeleteDriver = adminDeleteDriver;

// ══════════════════════════════════════════
// الرحلات + أرشفة القديم
// ══════════════════════════════════════════
async function _renderTrips() {
  const pane = document.getElementById('adminPane_trips');
  if (!pane) return;
  pane.innerHTML = '<div class="empty"><i class="ti ti-loader"></i> جاري التحميل...</div>';

  let trips = [];
  try { trips = await fetchRecentDone(200); } catch (e) { console.warn('admin trips', e && e.code); }

  const active = S.requests.filter(r => [ST.ACCEPTED, ST.INPROGRESS].includes(r.status));
  const all = [...active, ...trips].sort((a, b) => num(b.id) - num(a.id));

  if (!all.length) {
    pane.innerHTML = '<div class="empty"><i class="ti ti-route-off"></i>لا توجد رحلات</div>';
    return;
  }

  pane.innerHTML = `
  <div class="admin-trips-summary">
    نشطة: <b>${active.length}</b> &nbsp;|&nbsp;
    منتهية (آخر ٢٠٠): <b>${trips.length}</b>
    <button class="dac-btn dac-reset" id="archiveBtn" style="margin-right:auto;font-size:11px;padding:6px 10px">
      <i class="ti ti-archive"></i> أرشفة المنتهية الأقدم من ٣٠ يوم
    </button>
  </div>
  ${all.map(r => {
    const fare = num(r.acceptedPrice, num(r.price));
    return `
    <div class="admin-trip-card">
      <div class="atc-top">
        <div class="atc-main">
          <div class="atc-name"><i class="ti ti-user" style="font-size:12px"></i> ${esc(r.name || '—')}
            <span class="atc-phone"> | ${esc(r.phone || '')}</span></div>
          <div class="atc-route"><i class="ti ti-map-pin" style="font-size:11px"></i> ${esc(r.from || '—')} ← ${esc(r.to || '—')}</div>
          <div class="atc-money">💰 السعر: ${money(fare)} جنيه &nbsp;|&nbsp; رسوم التطبيق: ${money(calcCommission(fare))} جنيه</div>
          <div class="atc-driver">${r.driverName ? `السائق: ${esc(r.driverName)} ${r.driverPhone ? '| ' + esc(r.driverPhone) : ''}` : ''}</div>
          <div class="atc-date">${fmtDateTime(r.doneAt || r.id)}</div>
        </div>
        <div>${(function(){ const m = {pending:'⏳ ينتظر',bidding:'💬 عرض',accepted:'✓ مقبول',inprogress:'🚀 جارية',done:'✔ منتهي'}; return `<span class="badge">${m[r.status] || esc(r.status)}</span>`; })()}</div>
      </div>
    </div>`;
  }).join('')}`;

  const btn = document.getElementById('archiveBtn');
  if (btn) btn.addEventListener('click', () => archiveOldTrips(30));
}
window.renderAdminTrips = _renderTrips;

// ★ أرشفة: تنقل الرحلات المنتهية القديمة لـ archive/{yyyy-mm}/{key}
// البيانات مش بتتمسح، بتتنقل — وتقدر ترجّعها من الكونسول
export async function archiveOldTrips(days = 30) {
  if (!_isAdmin()) return;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  if (!confirm(`أرشفة كل الرحلات المنتهية قبل ${days} يوم؟ (بتتنقل لـ archive مش بتتمسح)`)) return;

  let trips = [];
  try { trips = await fetchRecentDone(500); } catch (e) { return; }
  const old = trips.filter(r => num(r.doneAt, num(r.id)) < cutoff);
  if (!old.length) { showToast('ℹ️ مفيش رحلات قديمة تستاهل الأرشفة'); return; }

  let moved = 0;
  for (const r of old) {
    try {
      const bucket = new Date(num(r.doneAt, num(r.id))).toISOString().slice(0, 7); // yyyy-mm
      await update(ref(db, PATHS.archive + '/' + bucket), { [r._fbKey]: { ...r, archivedAt: Date.now() } });
      await remove(ref(db, PATHS.requests + '/' + r._fbKey));
      moved++;
    } catch (e) { console.warn('archive failed', e && e.code); }
  }
  showToast(`🗄️ تمت أرشفة ${moved} رحلة`);
  _renderTrips();
}
window.archiveOldTrips = archiveOldTrips;

// ══════════════════════════════════════════
// الإيميلات
// ══════════════════════════════════════════
function _renderEmails() {
  const pane = document.getElementById('adminPane_emails');
  if (!pane) return;
  const driverArr = Object.values(S.drivers || {});
  if (!driverArr.length) {
    pane.innerHTML = '<div class="empty"><i class="ti ti-mail-off"></i>لا يوجد سائقون</div>';
    return;
  }
  const q = String(S.adminEmailSearch || '').trim().toLowerCase();
  const filtered = driverArr.filter(d => {
    if (!q) return true;
    return String(d.email || '').toLowerCase().includes(q)
        || String(d.name || '').toLowerCase().includes(q)
        || String(d.phone || '').includes(q);
  });

  pane.innerHTML = `
  <div class="admin-emails-head">
    <div class="admin-emails-stats">
      الإجمالي: <b>${driverArr.length}</b> | نشط: <b>${driverArr.filter(d => d.isApproved).length}</b>
      | موقوف: <b>${driverArr.filter(d => !d.isApproved).length}</b>
    </div>
    <input id="adminEmailSearch" type="search" placeholder="ابحث بالإيميل أو الاسم أو الهاتف"
      value="${esc(S.adminEmailSearch || '')}" class="admin-emails-search"/>
  </div>
  ${filtered.length ? filtered.map(d => {
    const photo = String(d.photoURL || '');
    const okPhoto = /^https:\/\//i.test(photo) || /^data:image\//i.test(photo);
    return `
    <div class="admin-email-row">
      <div class="aer-left">
        ${okPhoto ? `<img src="${esc(photo)}" class="dac-avatar" alt=""/>` : `<div class="dac-avatar-ph"><i class="ti ti-user"></i></div>`}
        <div class="aer-text">
          <div class="aer-name">${esc(d.name || 'بدون اسم')}</div>
          <div class="aer-email">${esc(d.email || '—')}</div>
          <div class="aer-phone">${esc(d.phone || 'بدون هاتف')}</div>
        </div>
      </div>
      <div class="aer-actions">
        <span class="dac-badge ${d.isApproved ? 'dac-approved' : 'dac-pending'}">${d.isApproved ? 'نشط' : 'موقوف'}</span>
        <button class="dac-btn ${d.isApproved ? 'dac-suspend' : 'dac-approve'}" data-uid="${esc(d.uid)}" data-approve="${d.isApproved ? '1' : '0'}" data-act="approve">
          <i class="ti ti-${d.isApproved ? 'ban' : 'check'}"></i> ${d.isApproved ? 'إيقاف' : 'تشغيل'}</button>
        <button class="dac-btn dac-reset" data-email="${esc(d.email || '')}" data-act="copy"><i class="ti ti-copy"></i> نسخ</button>
      </div>
    </div>`;
  }).join('') : '<div class="empty"><i class="ti ti-search"></i>لا توجد نتائج للبحث</div>'}`;

  const search = document.getElementById('adminEmailSearch');
  if (search) search.addEventListener('input', e => {
    S.adminEmailSearch = e.target.value;
    _renderEmails();
    const again = document.getElementById('adminEmailSearch');
    if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
  });

  pane.querySelectorAll('[data-act]').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation();
      const act = btn.getAttribute('data-act');
      if (act === 'approve') await adminToggleApproval(btn.getAttribute('data-uid'), btn.getAttribute('data-approve') === '1');
      if (act === 'copy') {
        const email = btn.getAttribute('data-email');
        if (!email) { showToast('⚠️ لا يوجد بريد'); return; }
        try { await navigator.clipboard.writeText(email); showToast('✅ تم نسخ الإيميل'); }
        catch (err) { showToast('⚠️ تعذر النسخ'); }
      }
    });
  });
}
