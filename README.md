# QR Studio Ultra

![QR Studio Ultra hero](docs/screenshots/desktop-preview-v1.0.0.png)

[![Version](https://img.shields.io/badge/version-1.0.0-00E0FF)](CHANGELOG.md)
[![Desktop](https://img.shields.io/badge/platform-Windows%20desktop-6B00FF)](#download)
[![Tauri](https://img.shields.io/badge/Tauri-2.x-FF00AA)](https://tauri.app/)
[![Svelte](https://img.shields.io/badge/Svelte-5-ff3e00)](https://svelte.dev/)
[![License](https://img.shields.io/badge/license-MIT-white)](LICENSE)

QR Studio Ultra is a premium, privacy-first QR and barcode studio for creators who want codes that look intentional, scan reliably, and stay local.

Built with Svelte 5, Tauri 2, and Rust, it combines a glassmorphic cyber interface with native QR rendering, encrypted payloads, wallet/payment QR tools, scanner workflows, and polished export controls.

## Download

The first Windows release will be published from GitHub Releases:

- Latest release: https://github.com/CypherShadowbourne/qr-studio-ultra/releases/latest
- Windows installer: `QR Studio Ultra_1.0.0_x64_en-US.msi`
- Windows portable app: `QR Studio Ultra.exe` or the NSIS setup executable, depending on the bundled target

If you are building locally, release artifacts are generated under:

```text
src-tauri/target/x86_64-pc-windows-msvc/release/bundle/
```

## Screenshot

![QR Studio Ultra desktop interface](docs/screenshots/desktop-preview-v1.0.0.png)

## Features

- Premium QR generation with solid colors, multi-stop gradients, styled eyes, shaped modules, frames, rings, and logo compositing.
- Pride, artistic, business, religious, sport, barista, and AI Magic styling presets.
- Rust-backed rendering for crisp exports and controlled image composition.
- Logo upload, crop, size, opacity, and center placement controls.
- QR and barcode scanning from camera, image file, and supported scanner devices.
- Encrypted QR payloads using local-only Rust commands with Argon2id, ChaCha20-Poly1305, and AES-256-GCM support.
- Wallet and payment QR creation with reusable wallet profiles.
- Common payload helpers for URL, Wi-Fi, vCard, email, SMS, phone, geo, calendar events, social links, crypto, and more.
- Dark glassmorphic desktop UI with the QR Studio Ultra cyber purple, cyan, and magenta theme.
- Windows desktop packaging through Tauri 2.

## Privacy

QR Studio Ultra is designed around local workflows. QR rendering, encryption, decryption, scanning, and export logic run on your machine. The app does not need a remote service to create or protect your QR payloads.

## Tech Stack

- Frontend: Svelte 5, TypeScript, Vite
- Desktop shell: Tauri 2
- Native backend: Rust
- QR rendering: `fast_qr`, `image`
- Scanning: ZXing browser libraries plus Tauri barcode/scanner integration
- Testing and checks: Svelte Check, Vitest, Cargo

## Development

Install dependencies:

```bash
npm install
```

Run the desktop app in development:

```bash
npm run tauri dev
```

Run checks:

```bash
npm run check
npm run test
npm run test:rust
```

Build the web frontend:

```bash
npm run build
```

Build the Windows desktop release:

```bash
npm run tauri -- build --target x86_64-pc-windows-msvc
```

## Project Structure

```text
src/                  Svelte 5 app UI and client-side workflows
src/routes/+page.svelte
                      Main QR Studio Ultra interface
src/lib/scanner/      Scanner modal and scan helpers
src-tauri/            Tauri app, Rust commands, native QR renderer
src-tauri/src/lib.rs  Rendering, encryption, scanner, and file commands
src-tauri/binaries/   Scanner helper sidecar for Windows builds
docs/screenshots/     Release screenshot used by this README
static/               Static frontend assets
```

## Release Notes

See [CHANGELOG.md](CHANGELOG.md) for the v1.0.0 release entry.

## Made With Passion

Made with passion by **Cypher Shadowbourne**.

QR Studio Ultra exists because practical tools can still feel powerful, mysterious, and beautifully made.

## License

QR Studio Ultra is released under the [MIT License](LICENSE).
