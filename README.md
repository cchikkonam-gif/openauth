<div align="center">

# 🔑 OpenAuth

### License-key authentication for your own apps — free & open source

**Developed by THULASI DOSS**

[![License: MIT](https://img.shields.io/badge/License-MIT-orange.svg)](LICENSE)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![Android + iOS](https://img.shields.io/badge/Android%20%2B%20iOS-supported-blue)

*Un app-ku nee dhaan owner. Key kuduthu, device lock panni, expiry vachu protect pannu.* 🔥

</div>

OpenAuth is a small, zero-dependency Node.js server that lets you sell or
distribute your own software with license keys: generate a key, give it to a
customer, and your app (Android, iOS, web, desktop) validates it against your
server. Keys expire, bind to a limited number of devices, and can be revoked
any time from a mobile-friendly admin dashboard.

> **Not affiliated with KeyAuth.** OpenAuth is an original, MIT-licensed
> project written from scratch. It is not KeyAuth, does not use KeyAuth code
> or branding, and is not endorsed by the KeyAuth project. License keys,
> device binding and expiry are general concepts implemented independently here.

## Features

- **Generate keys** like `OPENAUTH-XXXXX-XXXXX-XXXXX-XXXXX` (crypto-random, 160-bit)
- **Hash-only storage** — plaintext keys are shown once and never stored
- **Device binding** — each key works on a limited number of devices
- **Expiry** — 1 day, 30 days, 365 days, your choice
- **Revoke** instantly from the dashboard
- **Admin dashboard** — cinematic premium UI (v1.2): animated aurora gradient + glow orbs, huge display typography, 3D-tilt stat cards, animated donut chart, live activity feed, theme accent switcher (orange/violet/cyan), skeleton loading, FAB + bottom navigation; works on Android & iOS browsers. Try the single-file demo in `preview.html`
- **Rate limiting** on validation, constant-time comparisons
- **Zero dependencies** — just Node.js 18+, runs free almost anywhere
- **Client examples** — JavaScript, Python, Android (Kotlin), iOS (Swift)

## Quick start

```bash
git clone https://github.com/cchikkonam-gif/openauth.git
cd openauth

# Set a long random admin token (keep it secret!)
export ADMIN_TOKEN="change-me-to-a-long-random-secret"
npm start
# OpenAuth listening on http://localhost:3000
```

Open `http://localhost:3000`, log in with your admin token, generate a key.

## API

### Validate a key (called by your app)

```http
POST /api/validate
Content-Type: application/json

{ "key": "OPENAUTH-XXXXX-XXXXX-XXXXX-XXXXX", "deviceId": "unique-device-id", "appId": "my-app" }
```

Success: `{ "ok": true, "expiresAt": "...", "devicesUsed": 1, "maxDevices": 1 }`

Errors: `invalid_key` · `expired` · `revoked` · `device_limit` · `rate_limited` · `device_required`

### Admin (Bearer token required)

```bash
# Create a key (30 days, 1 device)
curl -X POST http://localhost:3000/api/admin/keys \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"appId":"my-app","days":30,"maxDevices":1,"note":"Customer name"}'

# List keys (masked)
curl http://localhost:3000/api/admin/keys -H "Authorization: Bearer $ADMIN_TOKEN"

# Revoke a key
curl -X POST http://localhost:3000/api/admin/revoke \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"id":"<key-id>"}'
```

`GET /healthz` returns `{ "ok": true }` for uptime checks.

## Android & iOS usage

Copy the ready-made clients from [`examples/`](examples/):

- [`android-kotlin.kt`](examples/android-kotlin.kt) — `HttpURLConnection`, no libraries
- [`ios-swift.swift`](examples/ios-swift.swift) — `URLSession` async/await
- [`javascript-client.js`](examples/javascript-client.js) — web / React Native / Node
- [`python-client.py`](examples/python-client.py) — desktop tools

Each client generates and persists a stable device ID, then calls `/api/validate`
on app start. Show the error code to the user in friendly words
(e.g. `expired` → "Your license expired, please renew").

## Host it free

**Render (free tier):** New Web Service → connect this repo →
Build command: *(leave empty)* → Start command: `npm start` →
Environment: `ADMIN_TOKEN=<long random secret>`.

> ⚠️ **Honest caveats:** Render's free disk is **ephemeral** — `data/keys.json`
> can be wiped on restart/redeploy, losing your keys. For real customers use a
> host with a persistent disk, set `DATA_FILE` to that path, and back it up —
> or upgrade storage to a real database (see Roadmap). Free services also sleep
> when idle, so the first validation after a while can be slow.

## Security notes

- Keys stored only as SHA-256 hashes; admin token compared in constant time.
- `data/` and `.env` are gitignored — never commit keys or tokens.
- Use **HTTPS** in production, always.
- JSON file storage suits small/personal use. For scale, use a real database.
- Client-side checks can be patched by a determined attacker; server validation
  raises the bar but is not absolute DRM. See [SECURITY.md](SECURITY.md).

## Tests

```bash
npm test   # spins up the server on a temp port/data file, 15 checks
```

## Roadmap

- [ ] Optional SQLite/Postgres storage
- [ ] Key reset-devices action in dashboard
- [ ] Webhooks on validation/revoke
- [ ] Trial keys and per-app stats
- [ ] Signed offline license tokens

## Maintainer

**Developed by THULASI DOSS** — full stack developer building free tools
for Tamil creators, students and teachers.
Issues and pull requests welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © THULASI DOSS. Use it to protect your own software.
