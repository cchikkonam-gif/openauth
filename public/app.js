'use strict';
const $ = (id) => document.getElementById(id);
let token = sessionStorage.getItem('openauth_admin_token') || '';

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function showDashboard() {
  $('loginCard').classList.add('hidden');
  $('dashboard').classList.remove('hidden');
  $('logoutBtn').classList.remove('hidden');
}

async function loadKeys() {
  const { keys } = await api('/api/admin/keys');
  const list = $('keyList');
  if (!keys.length) {
    list.innerHTML = '<p class="muted">No keys yet. Generate your first key above.</p>';
    return;
  }
  list.innerHTML = '';
  for (const k of keys.slice().reverse()) {
    const div = document.createElement('div');
    div.className = 'key';
    const expiry = k.expiresAt ? new Date(k.expiresAt).toLocaleString() : 'never';
    div.innerHTML = `
      <div class="head"><code></code><span class="badge ${k.status}">${k.status}</span></div>
      <small>App: ${k.appId} · Note: ${k.note || '—'}</small>
      <small>Expires: ${expiry} · Devices: ${k.devices.length}/${k.maxDevices} · Validations: ${k.validations}</small>`;
    div.querySelector('code').textContent = k.keyHint;
    if (k.status === 'active') {
      const btn = document.createElement('button');
      btn.textContent = 'Revoke';
      btn.onclick = async () => {
        if (!confirm('Revoke this key? The customer app will stop validating.')) return;
        await api('/api/admin/revoke', { method: 'POST', body: JSON.stringify({ id: k.id }) });
        loadKeys();
      };
      div.appendChild(btn);
    }
    list.appendChild(div);
  }
}

$('loginBtn').onclick = async () => {
  token = $('tokenInput').value.trim();
  $('loginError').textContent = '';
  try {
    await api('/api/admin/keys');
    sessionStorage.setItem('openauth_admin_token', token);
    showDashboard();
    loadKeys();
  } catch (e) {
    $('loginError').textContent = e.message === 'unauthorized' ? 'Wrong admin token.' : `Error: ${e.message}`;
  }
};

$('logoutBtn').onclick = () => {
  sessionStorage.removeItem('openauth_admin_token');
  location.reload();
};

$('createBtn').onclick = async () => {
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
    loadKeys();
  } catch (e) {
    alert(`Could not create key: ${e.message}`);
  }
};

$('copyBtn').onclick = async () => {
  await navigator.clipboard.writeText($('newKey').textContent);
  $('copyBtn').textContent = 'Copied ✓';
  setTimeout(() => ($('copyBtn').textContent = 'Copy key'), 1500);
};

$('refreshBtn').onclick = loadKeys;

if (token) {
  api('/api/admin/keys')
    .then(() => { showDashboard(); loadKeys(); })
    .catch(() => sessionStorage.removeItem('openauth_admin_token'));
}
