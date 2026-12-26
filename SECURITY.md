# Security Policy

OpenAuth protects your own software with license keys.

- Keys are generated with `crypto.randomBytes` and stored only as SHA-256 hashes.
- Admin endpoints require the `ADMIN_TOKEN` environment variable. Use a long
  random token, keep it secret, and never commit it to git.
- Always serve over HTTPS in production (Render/Railway/your host provides it),
  otherwise keys and the admin token travel in plain text.
- The JSON data file suits small/personal use. For many customers, move to a
  real database and add backups.
- A determined attacker with full control of a client device can patch out any
  client-side license check. Server-side validation raises the bar; it is not
  absolute DRM.

Found a security issue? Open a GitHub issue without including real keys/tokens.
