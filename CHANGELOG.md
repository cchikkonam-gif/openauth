# Changelog

## v1.2.0 — 2026-12-26
- Cinematic premium UI redesign: animated aurora/mesh gradient + grid + glow orbs (CSS only, reduced-motion safe), huge outline display typography hero
- 3D-tilt stat cards, animated SVG donut chart (active/expired/revoked), live activity feed, skeleton shimmer loading
- Theme accent switcher (orange/violet/cyan, persisted), bottom nav with active pill, floating create-key FAB on mobile, toast stack, illustrated empty state
- Key cards with gradient edge, icon copy button and days-remaining progress; demo preview upgraded with the same design, still sample-data only

## v1.1.0 — 2026-12-26
- Mass UI/UX upgrade: dark black + orange glassmorphism dashboard with orange glow, animated gradient hero, subtle animated background (reduced-motion respected)
- Stats cards with icons and count-up animation, glowing status pills, days-remaining progress bars on key cards
- Toast notifications, bottom navigation on mobile, sticky glass topbar, big touch targets, safe-area insets for Android/iOS
- Single-file demo preview (`preview.html`) upgraded with the same design, still demo-only with sample keys

## v1.0.0 — 2026-12-26
- First public release
- License key generation (crypto-random, hash-only storage)
- Validate API with expiry, device binding/limit and revoke checks
- Admin API + mobile-first web dashboard (Android + iOS browsers)
- Rate limiting on validation, constant-time token/hash comparison
- Client examples: JavaScript, Python, Android (Kotlin), iOS (Swift)
- Zero dependencies — runs free on Render/Railway/a small VPS
