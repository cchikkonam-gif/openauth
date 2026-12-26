// OpenAuth — JavaScript client (browser / Node 18+ / React Native)
const OPENAUTH_URL = 'https://your-openauth-server.example.com';
const APP_ID = 'my-app';

function getDeviceId() {
  // Persist a stable random device id (browser example).
  let id = localStorage.getItem('device_id');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('device_id', id);
  }
  return id;
}

async function validateKey(key) {
  const res = await fetch(`${OPENAUTH_URL}/api/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, deviceId: getDeviceId(), appId: APP_ID }),
  });
  const data = await res.json();
  if (data.ok) {
    console.log('Licensed until', data.expiresAt);
    return true;
  }
  console.warn('License check failed:', data.error); // invalid_key | expired | revoked | device_limit | rate_limited
  return false;
}

// validateKey('OPENAUTH-XXXXX-XXXXX-XXXXX-XXXXX');
