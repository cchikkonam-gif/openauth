'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server');

const ADMIN = 'test-admin-token';
let base;
let passed = 0;

async function call(method, route, body, token) {
  const res = await fetch(base + route, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function ok(name, cond) {
  assert.ok(cond, name);
  passed += 1;
  console.log('  ok -', name);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openauth-test-'));
  const dataFile = path.join(tmpDir, 'keys.json');
  const { server } = createServer({ dataFile, adminToken: ADMIN });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;

  try {
    let r = await call('GET', '/healthz');
    ok('healthz responds ok', r.status === 200 && r.data.ok === true);

    r = await call('POST', '/api/admin/keys', { appId: 'my-app' });
    ok('admin create requires token', r.status === 401 && r.data.error === 'unauthorized');

    r = await call('GET', '/api/admin/keys', null, 'wrong-token');
    ok('admin list rejects wrong token', r.status === 401);

    r = await call('POST', '/api/admin/keys', { appId: 'my-app', days: 30, maxDevices: 1, note: 'test' }, ADMIN);
    ok('admin creates key', r.status === 201 && /^OPENAUTH-/.test(r.data.key));
    const key = r.data.key;
    const keyId = r.data.record.id;

    const stored = fs.readFileSync(dataFile, 'utf8');
    ok('plaintext key is not stored on disk', !stored.includes(key));

    r = await call('POST', '/api/validate', { key, deviceId: 'device-1', appId: 'my-app' });
    ok('validate ok on first device', r.status === 200 && r.data.ok === true && r.data.devicesUsed === 1);

    r = await call('POST', '/api/validate', { key, deviceId: 'device-1', appId: 'my-app' });
    ok('validate ok again on same device', r.status === 200 && r.data.devicesUsed === 1);

    r = await call('POST', '/api/validate', { key: 'OPENAUTH-00000-00000-00000-00000', deviceId: 'device-1', appId: 'my-app' });
    ok('wrong key fails with invalid_key', r.status === 401 && r.data.error === 'invalid_key');

    r = await call('POST', '/api/validate', { key, deviceId: 'device-1', appId: 'other-app' });
    ok('wrong appId fails with invalid_key', r.status === 401 && r.data.error === 'invalid_key');

    r = await call('POST', '/api/validate', { key, deviceId: 'device-2', appId: 'my-app' });
    ok('second device hits device_limit', r.status === 403 && r.data.error === 'device_limit');

    r = await call('GET', '/api/admin/keys', null, ADMIN);
    ok('admin list is masked', r.status === 200 && r.data.keys.length === 1 && !JSON.stringify(r.data).includes(key));

    // Expiry: 1-second key
    r = await call('POST', '/api/admin/keys', { appId: 'my-app', expiresInSeconds: 1, maxDevices: 5 }, ADMIN);
    const shortKey = r.data.key;
    r = await call('POST', '/api/validate', { key: shortKey, deviceId: 'device-9', appId: 'my-app' });
    ok('short-lived key validates before expiry', r.status === 200);
    await sleep(1200);
    r = await call('POST', '/api/validate', { key: shortKey, deviceId: 'device-9', appId: 'my-app' });
    ok('expired key fails with expired', r.status === 403 && r.data.error === 'expired');

    // Revoke
    r = await call('POST', '/api/admin/revoke', { id: keyId }, ADMIN);
    ok('admin revokes key', r.status === 200 && r.data.record.status === 'revoked');
    r = await call('POST', '/api/validate', { key, deviceId: 'device-1', appId: 'my-app' });
    ok('revoked key fails with revoked', r.status === 403 && r.data.error === 'revoked');

    console.log(`\nAll ${passed} tests passed ✅`);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
})().catch((err) => {
  console.error('TEST FAILED:', err.message);
  process.exit(1);
});
