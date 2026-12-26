'use strict';
/**
 * OpenAuth — license-key authentication for your own apps/tools.
 * Zero dependencies: node:http + node:crypto only.
 */
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC_DIR = path.join(__dirname, 'public');
const BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford, no I/L/O/U

function sha256(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function timingSafeEqualHex(a, b) {
  const ba = Buffer.from(String(a), 'utf8');
  const bb = Buffer.from(String(b), 'utf8');
  if (ba.length !== bb.length) {
    // Still do a comparison to avoid an obvious length timing signal.
    crypto.timingSafeEqual(ba, ba);
    return false;
  }
  return crypto.timingSafeEqual(ba, bb);
}

function generateKey() {
  const bytes = crypto.randomBytes(20); // 160 bits of entropy
  let chars = '';
  for (const byte of bytes) chars += BASE32[byte % 32];
  // 20 chars -> OPENAUTH-XXXXX-XXXXX-XXXXX-XXXXX (modulo bias is negligible here:
  // 256 is divisible by 32, so every symbol is equally likely).
  const groups = chars.match(/.{5}/g);
  return `OPENAUTH-${groups.join('-')}`;
}

function normalizeKey(key) {
  return String(key || '').trim().toUpperCase();
}

class Store {
  constructor(dataFile) {
    this.dataFile = dataFile;
    this.keys = [];
    this.load();
  }
  load() {
    try {
      const raw = fs.readFileSync(this.dataFile, 'utf8');
      const parsed = JSON.parse(raw);
      this.keys = Array.isArray(parsed.keys) ? parsed.keys : [];
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      this.keys = [];
    }
  }
  save() {
    fs.mkdirSync(path.dirname(this.dataFile), { recursive: true });
    const tmp = `${this.dataFile}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify({ keys: this.keys }, null, 2));
    fs.renameSync(tmp, this.dataFile); // atomic-ish replace
  }
  findByHash(hash) {
    let found = null;
    for (const record of this.keys) {
      if (timingSafeEqualHex(record.hash, hash)) found = record;
    }
    return found;
  }
  findById(id) {
    return this.keys.find((k) => k.id === id) || null;
  }
}

function publicRecord(record) {
  const now = Date.now();
  const status = record.revoked
    ? 'revoked'
    : record.expiresAt && now > record.expiresAt
      ? 'expired'
      : 'active';
  return {
    id: record.id,
    keyHint: `OPENAUTH-•••••-•••••-•••••-${record.keyHint}`,
    appId: record.appId,
    note: record.note || '',
    status,
    createdAt: new Date(record.createdAt).toISOString(),
    expiresAt: record.expiresAt ? new Date(record.expiresAt).toISOString() : null,
    maxDevices: record.maxDevices,
    devices: record.devices.map((d) => ({
      deviceId: d.deviceId,
      firstSeenAt: new Date(d.firstSeenAt).toISOString(),
      lastSeenAt: new Date(d.lastSeenAt).toISOString(),
    })),
    validations: record.validations || 0,
    lastValidatedAt: record.lastValidatedAt
      ? new Date(record.lastValidatedAt).toISOString()
      : null,
  };
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(payload);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 64 * 1024) {
        reject(Object.assign(new Error('Body too large'), { status: 413, code: 'body_too_large' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON'), { status: 400, code: 'invalid_json' }));
      }
    });
    req.on('error', reject);
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, urlPath) {
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    return sendJson(res, 403, { ok: false, error: 'forbidden' });
  }
  fs.readFile(filePath, (err, data) => {
    if (err) return sendJson(res, 404, { ok: false, error: 'not_found' });
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    res.end(data);
  });
}

function createServer(options = {}) {
  const dataFile =
    options.dataFile ||
    process.env.DATA_FILE ||
    path.join(__dirname, 'data', 'keys.json');
  const adminToken =
    options.adminToken !== undefined ? options.adminToken : process.env.ADMIN_TOKEN || '';
  const rateLimitMax = options.rateLimitMax || 60; // validate calls per IP per minute
  const store = new Store(dataFile);
  const rateBuckets = new Map(); // ip -> {count, resetAt}

  function rateLimited(ip) {
    const now = Date.now();
    let bucket = rateBuckets.get(ip);
    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 0, resetAt: now + 60_000 };
      rateBuckets.set(ip, bucket);
    }
    bucket.count += 1;
    return bucket.count > rateLimitMax;
  }

  function isAdmin(req) {
    if (!adminToken) return false;
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return false;
    return timingSafeEqualHex(sha256(token), sha256(adminToken));
  }

  async function handleValidate(req, res) {
    const ip = req.socket.remoteAddress || 'unknown';
    if (rateLimited(ip)) {
      return sendJson(res, 429, { ok: false, error: 'rate_limited' });
    }
    const body = await readJsonBody(req);
    const key = normalizeKey(body.key);
    const deviceId = String(body.deviceId || '').trim();
    const appId = String(body.appId || '').trim();
    if (!key || !appId) {
      return sendJson(res, 400, { ok: false, error: 'missing_fields', message: 'key and appId are required' });
    }
    if (!deviceId) {
      return sendJson(res, 400, { ok: false, error: 'device_required', message: 'deviceId is required for device binding' });
    }
    const record = store.findByHash(sha256(key));
    // Same error for unknown key and wrong app: do not leak which part failed.
    if (!record || record.appId !== appId) {
      return sendJson(res, 401, { ok: false, error: 'invalid_key' });
    }
    if (record.revoked) {
      return sendJson(res, 403, { ok: false, error: 'revoked' });
    }
    const now = Date.now();
    if (record.expiresAt && now > record.expiresAt) {
      return sendJson(res, 403, { ok: false, error: 'expired', expiresAt: new Date(record.expiresAt).toISOString() });
    }
    let device = record.devices.find((d) => d.deviceId === deviceId);
    if (!device) {
      if (record.devices.length >= record.maxDevices) {
        return sendJson(res, 403, { ok: false, error: 'device_limit', maxDevices: record.maxDevices });
      }
      device = { deviceId, firstSeenAt: now, lastSeenAt: now };
      record.devices.push(device);
    }
    device.lastSeenAt = now;
    record.validations = (record.validations || 0) + 1;
    record.lastValidatedAt = now;
    store.save();
    return sendJson(res, 200, {
      ok: true,
      appId: record.appId,
      expiresAt: record.expiresAt ? new Date(record.expiresAt).toISOString() : null,
      devicesUsed: record.devices.length,
      maxDevices: record.maxDevices,
    });
  }

  async function handleCreateKey(req, res) {
    const body = await readJsonBody(req);
    const appId = String(body.appId || '').trim();
    if (!appId) {
      return sendJson(res, 400, { ok: false, error: 'missing_fields', message: 'appId is required' });
    }
    const days = body.days === undefined ? 30 : Number(body.days);
    const durationSeconds =
      body.expiresInSeconds === undefined ? null : Number(body.expiresInSeconds);
    if (durationSeconds === null && (!Number.isFinite(days) || days <= 0)) {
      return sendJson(res, 400, { ok: false, error: 'invalid_days' });
    }
    if (durationSeconds !== null && (!Number.isFinite(durationSeconds) || durationSeconds <= 0)) {
      return sendJson(res, 400, { ok: false, error: 'invalid_expiry' });
    }
    const maxDevices = body.maxDevices === undefined ? 1 : Number(body.maxDevices);
    if (!Number.isInteger(maxDevices) || maxDevices < 1 || maxDevices > 100) {
      return sendJson(res, 400, { ok: false, error: 'invalid_max_devices' });
    }
    const key = generateKey();
    const now = Date.now();
    const record = {
      id: crypto.randomUUID(),
      hash: sha256(key),
      keyHint: key.slice(-5),
      appId,
      note: String(body.note || '').slice(0, 200),
      createdAt: now,
      expiresAt: now + (durationSeconds !== null ? durationSeconds * 1000 : days * 86_400_000),
      maxDevices,
      devices: [],
      revoked: false,
      validations: 0,
      lastValidatedAt: null,
    };
    store.keys.push(record);
    store.save();
    // Plaintext key is returned exactly once, here. Only its hash is stored.
    return sendJson(res, 201, { ok: true, key, record: publicRecord(record) });
  }

  async function handleRevoke(req, res) {
    const body = await readJsonBody(req);
    let record = null;
    if (body.id) record = store.findById(String(body.id));
    else if (body.key) record = store.findByHash(sha256(normalizeKey(body.key)));
    if (!record) return sendJson(res, 404, { ok: false, error: 'not_found' });
    record.revoked = true;
    store.save();
    return sendJson(res, 200, { ok: true, record: publicRecord(record) });
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const route = url.pathname;

      // CORS for client apps calling /api/validate from web/Android/iOS webviews.
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
      }

      if (route === '/healthz' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, service: 'openauth', time: new Date().toISOString() });
      }
      if (route === '/api/validate' && req.method === 'POST') {
        return await handleValidate(req, res);
      }
      if (route.startsWith('/api/admin/')) {
        if (!adminToken) {
          return sendJson(res, 503, { ok: false, error: 'admin_disabled', message: 'Set ADMIN_TOKEN environment variable' });
        }
        if (!isAdmin(req)) {
          return sendJson(res, 401, { ok: false, error: 'unauthorized' });
        }
        if (route === '/api/admin/keys' && req.method === 'POST') return await handleCreateKey(req, res);
        if (route === '/api/admin/keys' && req.method === 'GET') {
          return sendJson(res, 200, { ok: true, keys: store.keys.map(publicRecord) });
        }
        if (route === '/api/admin/revoke' && req.method === 'POST') return await handleRevoke(req, res);
        return sendJson(res, 404, { ok: false, error: 'not_found' });
      }
      if (route.startsWith('/api/')) {
        return sendJson(res, 404, { ok: false, error: 'not_found' });
      }
      if (req.method === 'GET') return serveStatic(req, res, route);
      return sendJson(res, 405, { ok: false, error: 'method_not_allowed' });
    } catch (err) {
      return sendJson(res, err.status || 500, {
        ok: false,
        error: err.code || 'server_error',
        message: err.status ? err.message : 'Internal server error',
      });
    }
  });

  return { server, store };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const { server } = createServer();
  if (!process.env.ADMIN_TOKEN) {
    console.warn('WARNING: ADMIN_TOKEN is not set — admin endpoints are disabled.');
  }
  server.listen(port, () => {
    console.log(`OpenAuth listening on http://localhost:${port}`);
  });
}

module.exports = { createServer, generateKey, sha256, normalizeKey };
