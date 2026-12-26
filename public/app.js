'use strict';
const $ = (id) => document.getElementById(id);
let token = sessionStorage.getItem('openauth_admin_token') || '';
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

let toastTimer;
function toast(msg) {
  const t = $('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

function countUp(el, target) {
  if (!el) return;
  if (reducedMotion || target === 0) { el.textContent = target; return; }
  const start = performance.now();
  const dur = 700;
  const tick = (now) => {
    const p = Math.min(1, (now - start) / dur);
    el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function renderStats(keys) {
  countUp($('statTotal'), keys.length);
  countUp($('statActive'), keys.filter((k) => k.status === 'active').length);
  countUp($('statDevices'), keys.reduce((n, k) => n + (k.devices ? k.devices.length : 0), 0));
  countUp($('statExpired'), keys.filter((k) => k.status === 'expired').length);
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
  const label = k.status === 'revoked'
    ? 'Revoked'
    : daysLeft > 0 ? `${daysLeft} days left` : 'Expired';
  return `
    <div class="progress${pct < 20 ? ' low' : ''}" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100">
      <i data-progress="${pct.toFixed(1)}"></i>
    </div>
    <div class="progress-label"><span>⏳ ${label}</span><span>${Math.round(pct)}%</span></div>`;
}

function showDashboard() {
  $('loginCard').classList.add('hidden');
  $('dashboard').classList.remove('hidden');
  $('logoutBtn').classList.remove('hidden');
}

async function copyText(text, btn, label) {
  try {
    await navigator.clipboard.writeText(text);
    toast('📋 Copy aayiduchu!');
    if (btn) {
      btn.textContent = 'Copied ✓';
      setTimeout(() => { btn.textContent = label; }, 1500);
    }
  } catch (e) {
    toast('Copy mudiyala — long press panni copy pannu');
  }
}

async function loadKeys() {
  const { keys } = await api('/api/admin/keys');
  renderStats(keys);
  const list = $('keyList');
  if (!keys.length) {
    list.innerHTML = '<p class="muted">No keys yet. Generate your first key above 🔑</p>';
    return;
  }
  list.innerHTML = '';
  for (const k of keys.slice().reverse()) {
    const div = document.createElement('div');
    div.className = 'key';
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
    copyBtn.textContent = '📋 Copy hint';
    copyBtn.onclick = () => copyText(k.keyHint, copyBtn, '📋 Copy hint');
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
  }
  requestAnimationFrame(() => {
    list.querySelectorAll('[data-progress]').forEach((bar) => {
      bar.style.width = `${bar.dataset.progress}%`;
    });
  });
}

$('loginBtn').onclick = async () => {
  token = $('tokenInput').value.trim();
  $('loginError').textContent = '';
  try {
    await api('/api/admin/keys');
    sessionStorage.setItem('openauth_admin_token', token);
    showDashboard();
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
  try {
    await loadKeys();
    toast('↻ Refresh aayiduchu');
  } catch (e) {
    toast(`Refresh mudiyala: ${e.message}`);
  }
};

if (token) {
  api('/api/admin/keys')
    .then(() => { showDashboard(); loadKeys(); })
    .catch(() => sessionStorage.removeItem('openauth_admin_token'));
}
