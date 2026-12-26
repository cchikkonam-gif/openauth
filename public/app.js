'use strict';
const $ = (id) => document.getElementById(id);
let token = sessionStorage.getItem('openauth_admin_token') || '';
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- theme accent switcher ---------- */
function setAccent(name) {
  document.documentElement.dataset.accent = name;
  try { localStorage.setItem('openauth_accent', name); } catch (e) { /* private mode */ }
  document.querySelectorAll('.theme-switch button').forEach((b) =>
    b.classList.toggle('active', b.dataset.theme === name));
}
document.querySelectorAll('.theme-switch button').forEach((b) => {
  b.onclick = () => { setAccent(b.dataset.theme); toast('🎨 Theme maathiyachu!'); };
});
setAccent(document.documentElement.dataset.accent || 'orange');

/* ---------- 3D tilt stat cards ---------- */
if (!reducedMotion && window.matchMedia('(hover:hover)').matches) {
  document.querySelectorAll('.tilt').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 14}deg) translateY(-3px)`;
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  });
}

/* ---------- bottom nav active pill ---------- */
const navLinks = [...document.querySelectorAll('.bottomnav a')];
const navTargets = navLinks.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${en.target.id}`));
    });
  }, { rootMargin: '-35% 0px -55% 0px' });
  navTargets.forEach((t) => io.observe(t));
}
navLinks.forEach((a) => a.addEventListener('click', () => {
  navLinks.forEach((x) => x.classList.toggle('active', x === a));
}));

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/* ---------- toast stack ---------- */
function toast(msg) {
  const stack = $('toastStack');
  if (!stack) return;
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  stack.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 420);
  }, 2600);
  while (stack.children.length > 3) stack.firstChild.remove();
}

function countUp(el, target) {
  if (!el) return;
  if (reducedMotion || target === 0) { el.textContent = target; return; }
  const start = performance.now();
  const dur = 800;
  const tick = (now) => {
    const p = Math.min(1, (now - start) / dur);
    el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ---------- donut chart ---------- */
function renderDonut(keys) {
  const total = keys.length;
  const active = keys.filter((k) => k.status === 'active').length;
  const expired = keys.filter((k) => k.status === 'expired').length;
  const revoked = keys.filter((k) => k.status === 'revoked').length;
  countUp($('donutTotal'), total);
  $('legendActive').textContent = `Active · ${active}`;
  $('legendExpired').textContent = `Expired · ${expired}`;
  $('legendRevoked').textContent = `Revoked · ${revoked}`;
  const C = 2 * Math.PI * 62;
  const gap = total > 1 ? 5 : 0;
  let offset = 0;
  const seg = (id, n) => {
    const el = $(id);
    if (!el) return;
    const len = total ? Math.max(0, (n / total) * C - (n ? gap : 0)) : 0;
    el.style.strokeDasharray = `${len} ${C - len}`;
    el.style.strokeDashoffset = String(-offset);
    offset += total ? (n / total) * C : 0;
  };
  requestAnimationFrame(() => { seg('segActive', active); seg('segExpired', expired); seg('segRevoked', revoked); });
}

/* ---------- activity feed (derived from keys) ---------- */
function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'ippo dhaan';
  if (s < 3600) return `${Math.floor(s / 60)} min munnadi`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr munnadi`;
  return `${Math.floor(s / 86400)} days munnadi`;
}
function renderFeed(keys) {
  const feed = $('activityFeed');
  if (!feed) return;
  const events = [];
  for (const k of keys) {
    events.push({ at: k.createdAt, icon: '🔑', title: `Key create aayiduchu · ${k.appId}`, sub: k.note || k.keyHint });
    if (k.status === 'revoked') events.push({ at: k.revokedAt || k.createdAt, icon: '🚫', title: `Key revoke · ${k.appId}`, sub: k.keyHint });
    if (k.status === 'expired') events.push({ at: k.expiresAt, icon: '⏳', title: `Key expire aayiduchu · ${k.appId}`, sub: k.keyHint });
    if (k.validations > 0) events.push({ at: k.lastValidatedAt || k.createdAt, icon: '✅', title: `${k.validations} validations · ${k.appId}`, sub: `${k.devices.length} device(s) connected` });
  }
  events.sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
  const top = events.slice(0, 6);
  feed.innerHTML = top.length
    ? top.map((e, i) => `<li style="animation-delay:${i * 0.07}s"><span class="dot">${e.icon}</span>
        <div><b>${esc(e.title)}</b><small>${esc(e.sub || '')} · ${esc(timeAgo(e.at))}</small></div></li>`).join('')
    : '<li><span class="dot">🗝️</span><div><b>Innum activity illa</b><small>First key create pannu, inga theriyum</small></div></li>';
}

function renderStats(keys) {
  countUp($('statTotal'), keys.length);
  countUp($('statActive'), keys.filter((k) => k.status === 'active').length);
  countUp($('statDevices'), keys.reduce((n, k) => n + (k.devices ? k.devices.length : 0), 0));
  countUp($('statExpired'), keys.filter((k) => k.status === 'expired').length);
  renderDonut(keys);
  renderFeed(keys);
}

function progressHtml(k) {
  if (!k.expiresAt || !k.createdAt) return '';
  const created = new Date(k.createdAt).getTime();
  const expires = new Date(k.expiresAt).getTime();
  const total = expires - created;
  if (!(total > 0)) return '';
  const leftMs = expires - Date.now();
  const pct = Math.max(0, Math.min(100, (leftMs / total) * 100));
  const daysLeft = Math.ceil(leftMs / 86400000);
  const label = k.status === 'revoked' ? 'Revoked' : daysLeft > 0 ? `${daysLeft} days left` : 'Expired';
  return `
    <div class="progress${pct < 20 ? ' low' : ''}" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100">
      <i data-progress="${pct.toFixed(1)}"></i>
    </div>
    <div class="progress-label"><span>⏳ ${label}</span><span>${Math.round(pct)}%</span></div>`;
}

const emptySvg = `<svg viewBox="0 0 128 96" fill="none" aria-hidden="true">
  <circle cx="64" cy="42" r="30" stroke="var(--accent)" stroke-width="3" opacity=".55"/>
  <circle cx="64" cy="42" r="11" stroke="var(--accent2)" stroke-width="5"/>
  <path d="M72 50 L98 76 M88 66 l10-10 M96 74 l8-8" stroke="var(--accent)" stroke-width="6" stroke-linecap="round"/>
  <circle cx="26" cy="22" r="3" fill="var(--accent2)"/><circle cx="104" cy="18" r="2.5" fill="var(--accent3)"/>
  <circle cx="112" cy="44" r="2" fill="var(--accent2)"/></svg>`;

function showDashboard() {
  $('loginCard').classList.add('hidden');
  $('dashboard').classList.remove('hidden');
  $('logoutBtn').classList.remove('hidden');
  $('fabBtn').classList.remove('hidden');
}

async function copyText(text, btn, label) {
  try {
    await navigator.clipboard.writeText(text);
    toast('📋 Copy aayiduchu!');
    if (btn && label) {
      const old = btn.innerHTML;
      btn.innerHTML = '✓';
      setTimeout(() => { btn.innerHTML = old; }, 1500);
    }
  } catch (e) {
    toast('Copy mudiyala — long press panni copy pannu');
  }
}

function showSkeleton() {
  $('keyList').innerHTML = '<div class="skeleton"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
}

async function loadKeys() {
  const { keys } = await api('/api/admin/keys');
  renderStats(keys);
  const list = $('keyList');
  if (!keys.length) {
    list.innerHTML = `<div class="empty">${emptySvg}<b>Innum keys illa da</b>
      First key create pannu — customer app unlock aagum 🔑</div>`;
    return;
  }
  list.innerHTML = '';
  keys.slice().reverse().forEach((k, i) => {
    const div = document.createElement('div');
    div.className = 'key';
    div.style.animationDelay = `${Math.min(i, 8) * 0.06}s`;
    const expiry = k.expiresAt ? new Date(k.expiresAt).toLocaleString() : 'never';
    div.innerHTML = `
      <div class="head"><code></code><span class="badge ${esc(k.status)}">${esc(k.status)}</span></div>
      <small>📱 App: <b>${esc(k.appId)}</b> · 👤 ${esc(k.note || '—')}</small>
      <small>📅 Expires: ${esc(expiry)} · 📲 Devices: ${k.devices.length}/${k.maxDevices} · ✅ Validations: ${k.validations}</small>
      ${progressHtml(k)}
      <div class="actions"></div>`;
    div.querySelector('code').textContent = k.keyHint;
    const actions = div.querySelector('.actions');
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'icon-btn';
    copyBtn.title = 'Copy hint';
    copyBtn.setAttribute('aria-label', 'Copy key hint');
    copyBtn.textContent = '📋';
    copyBtn.onclick = () => copyText(k.keyHint, copyBtn, '📋');
    actions.appendChild(copyBtn);
    if (k.status === 'active') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'danger';
      btn.textContent = '🚫 Revoke pannu';
      btn.onclick = async () => {
        if (!confirm('Revoke this key? The customer app will stop validating.')) return;
        try {
          await api('/api/admin/revoke', { method: 'POST', body: JSON.stringify({ id: k.id }) });
          toast('🚫 Key revoke aayiduchu');
          loadKeys();
        } catch (e) {
          toast(`Revoke mudiyala: ${e.message}`);
        }
      };
      actions.appendChild(btn);
    }
    list.appendChild(div);
  });
  requestAnimationFrame(() => {
    list.querySelectorAll('[data-progress]').forEach((bar) => {
      bar.style.width = `${bar.dataset.progress}%`;
    });
  });
}

$('fabBtn').onclick = () => {
  $('createCard').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  setTimeout(() => $('appId').focus({ preventScroll: true }), reducedMotion ? 0 : 550);
};

$('loginBtn').onclick = async () => {
  token = $('tokenInput').value.trim();
  $('loginError').textContent = '';
  try {
    await api('/api/admin/keys');
    sessionStorage.setItem('openauth_admin_token', token);
    showDashboard();
    showSkeleton();
    toast('🔥 Welcome back, boss!');
    loadKeys();
  } catch (e) {
    $('loginError').textContent = e.message === 'unauthorized' ? 'Wrong admin token.' : `Error: ${e.message}`;
  }
};
$('tokenInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('loginBtn').click();
});

$('logoutBtn').onclick = () => {
  sessionStorage.removeItem('openauth_admin_token');
  location.reload();
};

$('createBtn').onclick = async () => {
  const btn = $('createBtn');
  btn.disabled = true;
  try {
    const data = await api('/api/admin/keys', {
      method: 'POST',
      body: JSON.stringify({
        appId: $('appId').value.trim(),
        days: Number($('days').value),
        maxDevices: Number($('maxDevices').value),
        note: $('note').value.trim(),
      }),
    });
    $('newKey').textContent = data.key;
    $('newKeyBox').classList.remove('hidden');
    $('newKeyBox').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
    toast('🔥 Pudhu key ready!');
    loadKeys();
  } catch (e) {
    toast(`Could not create key: ${e.message}`);
  } finally {
    btn.disabled = false;
  }
};

$('copyBtn').onclick = () => copyText($('newKey').textContent, $('copyBtn'), '📋 Copy key');

$('refreshBtn').onclick = async () => {
  showSkeleton();
  try {
    await loadKeys();
    toast('↻ Refresh aayiduchu');
  } catch (e) {
    toast(`Refresh mudiyala: ${e.message}`);
  }
};

if (token) {
  api('/api/admin/keys')
    .then(() => { showDashboard(); showSkeleton(); loadKeys(); })
    .catch(() => sessionStorage.removeItem('openauth_admin_token'));
}
