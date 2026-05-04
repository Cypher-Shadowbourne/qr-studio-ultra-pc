# Changelog

All notable changes to QR Studio Ultra are documented here.

## [1.0.0] - 2026-05-04

### Added

- First public Windows desktop release of QR Studio Ultra.
- Premium Svelte 5 and Tauri 2 desktop experience with dark glassmorphic cyber styling.
- Native Rust QR rendering with solid fills, multi-stop gradients, custom module styling, finder eye styling, frames, rings, and logo compositing.
- AI Magic presets across artistic, business, religious, sport, barista, and LGBTQI+ themes.
- Bright Pride gradient presets with richer multi-stop color support.
- Center logo upload, crop, sizing, opacity, and placement workflows.
- QR and barcode scanning from camera, image files, and supported scanner devices.
- Local encrypted QR payload creation and decryption with Argon2id, ChaCha20-Poly1305, and AES-256-GCM support.
- Wallet/payment QR generation with saved wallet profiles.
- Payload helpers for URLs, Wi-Fi, vCard, email, SMS, phone, geo, events, social links, crypto, and more.
- Windows release packaging through Tauri.

### Notes

- QR Studio Ultra is local-first. Rendering, encryption, decryption, and export workflows run on the user's machine.
- Scanner device support depends on local Windows scanner drivers and the bundled scanner helper sidecar.
