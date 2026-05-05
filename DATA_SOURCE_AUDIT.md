# QR Studio Ultra PC — Data Source Audit

**Audit date:** 2026-05-05  
**Auditor:** Claude Sonnet 4.6  
**Working directory:** `C:\Users\pbess\Desktop\qr-studio-ultra-pc`  
**Scope:** All QR content types, barcode formats, design presets, gradients, ring/glow styles, scanner providers, export formats, print presets, AI providers, security payload types, and all remaining hardcoded dropdown values in `+page.svelte`.

---

## Executive Summary

All 12 core data modules required in the specification **already exist** in `src/lib/data/`. They are well-typed, complete, and follow consistent conventions. No immediate refactor of UI code is needed.

**7 additional data modules were missing** and have been created:
- `src/lib/data/cryptoNetworks.ts`
- `src/lib/data/socialPlatforms.ts`
- `src/lib/data/wifiSecurityTypes.ts`
- `src/lib/data/moduleShapes.ts`
- `src/lib/data/aiMagicCategories.ts`
- `src/lib/data/aiMagicExamples.ts`
- `src/lib/data/encryptionAlgorithms.ts`

**5 legacy QR content types** present in `+page.svelte` were not in `qrContentTypes.ts` and have been added.

**19 groups of hardcoded values** remain in `+page.svelte` and are candidates for a safe, phased migration (see Section 5).

---

## 1. Existing Data Modules — Status

### 1.1 `src/lib/data/qrContentTypes.ts`

| Item | Detail |
|------|--------|
| Variable | `qrContentTypes: QrContentType[]` |
| Controls | QR content type selector dropdown |
| Current count | 22 types (was missing 5 legacy types — now 27 after patch) |
| Should stay / move | **Stays** — already in `src/lib/data/` |
| Risk | **LOW** |

**Missing types added (patch applied):**

| ID | Label | Category | Note |
|----|-------|----------|------|
| `DogTag` | Dog Tag (Irish Law) | Business | Pet microchip/owner tag, Ireland-specific |
| `LinkedIn` | LinkedIn Profile | Business | Legacy standalone type |
| `YouTube` | YouTube Channel | Business | Legacy standalone type |
| `TikTok` | TikTok Handle | Business | Legacy standalone type |
| `Zoom` | Zoom Meeting | Business | Meeting ID + passcode |

**Recommendation:** These 5 types are implemented in `+page.svelte` with full field handling; they were simply missing from the canonical data list. Added as `implemented: true`.

---

### 1.2 `src/lib/data/barcodeFormats.ts`

| Item | Detail |
|------|--------|
| Variable | `barcodeFormats: BarcodeFormatDefinition[]` |
| Controls | Scanner decoder format list; barcode family display |
| Current count | 17 formats (10 x 1D + 7 x 2D) |
| Should stay / move | **Stays** |
| Risk | **LOW** |

**Required formats vs. present:**

| Required | Present | Notes |
|----------|---------|-------|
| QR Code | `qr_code` | canGenerate: true |
| Code 128 | `code_128` | |
| Code 39 | `code_39` | |
| Code 93 | `code_93` | |
| EAN-13 | `ean_13` | |
| EAN-8 | `ean_8` | |
| UPC-A | `upc_a` | |
| UPC-E | `upc_e` | |
| ITF | `itf` | |
| Codabar | `codabar` | |
| Data Matrix | `data_matrix` | |
| PDF417 | `pdf_417` | |
| Aztec | `aztec` | |
| MaxiCode | `maxicode` | canScan: true, generation not supported |

**Extra (not required, present):** `rss_14`, `rss_expanded`, `micro_qr` (experimental, canScan: false).

---

### 1.3 `src/lib/data/designPresets.ts`

| Item | Detail |
|------|--------|
| Variable | `designPresets: DesignPreset[]` |
| Controls | One-click style presets |
| Current count | 18 presets |
| Should stay / move | **Stays** |
| Risk | **LOW** |

All 18 presets correctly reference ring style IDs from `ringStyles.ts` and glow mode IDs. No duplication of ring + glow naming (the "Solid Ring Glow" antipattern does not appear).

---

### 1.4 `src/lib/data/gradientPresets.ts`

| Item | Detail |
|------|--------|
| Variable | `gradientPresets: GradientPreset[]` |
| Controls | Gradient preset selector |
| Current count | 49 presets |
| Should stay / move | **Stays** |
| Risk | **LOW** |

49 presets including 10 pride flag gradients, 6 legacy gradient aliases, and full stop definitions.

---

### 1.5 `src/lib/data/centerLogoPrompts.ts`

| Item | Detail |
|------|--------|
| Variable | `centerLogoPrompts: CenterLogoPrompt[]` |
| Controls | AI center image prompt library per design preset |
| Current count | 24 prompts (auto-derived from design presets) |
| Should stay / move | **Stays** |
| Risk | **LOW** |

---

### 1.6 `src/lib/data/ringStyles.ts`

| Item | Detail |
|------|--------|
| Variables | `RING_STYLES`, `RING_GLOW_MODES`, `RING_GLOW_COLOR_SOURCES` |
| Controls | Ring overlay style selector; glow mode selector; glow color source |
| Ring styles | 48 (across 5 families: geometric, decorative, mystic, tech, expressive) |
| Glow modes | 7 (`off`, `soft`, `neon`, `outer_aura`, `inner_glow`, `dual`, `pulse`) |
| Should stay / move | **Stays** |
| Risk | **LOW** |

**Architecture is correct:** Ring shape (style) and glow modifier (mode) are separate exports. No "Solid Ring Glow" style duplication.

**Gap:** The `centerOverlayStyle` dropdown in `+page.svelte` (lines 5233-5241) has its own hardcoded 8-option list instead of referencing `RING_STYLES`. This is a migration candidate (see Section 5).

---

### 1.7 `src/lib/data/scannerProviders.ts`

| Item | Detail |
|------|--------|
| Variables | `scannerProviders`, `scannerSources`, `scannerResolutions`, `scannerColorModes` |
| Controls | Scanner hub provider list; scan source, resolution, color mode |
| Current count | 9 providers |
| Should stay / move | **Stays** |
| Risk | **LOW** |

**Required providers vs. present:**

| Required | Present |
|----------|---------|
| Camera | `camera` (implemented) |
| Image File | `file` (implemented) |
| Clipboard Image | `clipboard` (planned) |
| Folder Batch Scan | `folder_batch` (planned) |
| Windows WIA Scanner | `wia` (implemented) |
| TWAIN Scanner | `twain` (partial) |
| eSCL Network Scanner | `escl` (planned) |
| SANE for Linux (future) | `sane` (planned) |
| ImageCaptureCore for macOS (future) | `image_capture_core` (planned) |

---

### 1.8 `src/lib/data/exportFormats.ts`

| Item | Detail |
|------|--------|
| Variable | `exportFormats: ExportFormat[]`, `implementedExportFormats` |
| Controls | Save format selector |
| Current count | 10 formats (3 implemented) |
| Should stay / move | **Stays** |
| Risk | **LOW** |

**Required formats vs. present:**

| Required | Present | Implemented |
|----------|---------|-------------|
| PNG | `png` | Yes |
| Transparent PNG | `transparent_png` | No — planned |
| SVG | `svg` | Yes |
| PDF | `pdf` | No — planned |
| Print-ready PDF | `print_pdf` | No — planned |
| WebP | `webp` | No — planned |
| JPEG | `jpg` | Yes |
| ZIP batch export | `zip_batch` | No — planned |
| CSV scan results | `csv_scan_results` | No — planned |
| JSON scan results | `json_scan_results` | No — planned |

**Gap in Rust backend (`src-tauri/src/lib.rs`):** The `save_to_device` command only handles `jpg`/`jpeg`/`svg`/`png`. The remaining formats will need Rust-side handlers when implemented.

**FIXED (2026-05-05):** User-facing export dropdowns in `+page.svelte` now show all formats but disable those marked `implemented: false` with a "Coming soon" label. This ensures UI consistency and prevents accidental calls to unimplemented backend handlers. Quick export row also reflects this state.

### 1.14 `src/lib/quality/qrQualityReport.ts` (NEW)

| Item | Detail |
|------|--------|
| Variable | `QrQualityReport`, `generateQrQualityReport` |
| Controls | Real-time QR quality and print-readiness feedback |
| Location | `src/lib/quality/qrQualityReport.ts` |
| UI Component | `src/lib/components/QrQualityReport.svelte` |
| Risk | **LOW** — Advisory only, does not block generation or export. |

**Status (2026-05-05):** Implemented professional quality scoring covering contrast, quiet zone, logo risk, data density, print readiness, and error correction recommendations. Integrated into the Center Preview column of the main studio.

---

### 1.15 `src/lib/components/PrintProductionModal.svelte` (NEW)

| Item | Detail |
|------|--------|
| Variable | `PrintProductionModal` |
| Controls | Professional print workflow, physical size, layout, and quality guidance |
| Location | `src/lib/components/PrintProductionModal.svelte` |
| Risk | **LOW** — Advisory UI overlay, replaces legacy inline print logic. |

**Status (2026-05-05):** Implemented polished modal-based print production. Replaced crude `print_sheet` logic. Includes mm/inch physical size controls, layout mode presets (Single, Sticker, Card, Label), and integration with `QrQualityReport` for real-time print-readiness warnings.

---

### 1.16 `src/lib/data/printPresets.ts` (Previously 1.9)

| Item | Detail |
|------|--------|
| Variable | `printPresets` |
| Controls | Print layout selector |
| Current count | 9 presets |
| Should stay / move | **Stays** |
| Risk | **LOW** |

---

### 1.10 `src/lib/data/aiProviders.ts`

| Item | Detail |
|------|--------|
| Variable | `AI_PROVIDERS: AiProviderCapability[]`, `implementedAiProviders` |
| Controls | AI provider selector in Settings |
| Current count | 8 providers (5 implemented) |
| Should stay / move | **Stays** |
| Risk | **MEDIUM** |

**Required providers vs. present:**

| Required | Present | Implemented |
|----------|---------|-------------|
| OpenAI | `openai` | Yes |
| Anthropic Claude | `anthropic` | No — planned |
| Gemini | `gemini` | Yes |
| OpenRouter | `openrouter` | Yes |
| Mistral | `mistral` | No — planned |
| DeepSeek | `deepseek` | Yes |
| Groq | `groq` | Yes |
| Ollama Local | `ollama` | No — planned |

**Gap:** `settingsStore.svelte.ts` defines `type AiProvider = 'groq' | 'gemini' | 'deepseek' | 'openrouter' | 'openai'` — it intentionally excludes the 3 unimplemented providers. When Anthropic, Mistral, or Ollama are enabled, the type and `providerKeys` map must be extended simultaneously.

**Gap in Rust backend:** The AI provider match statement handles only the 5 implemented providers (Groq as the implicit `_` arm). Adding Anthropic requires a separate API call path since it uses `x-api-key` header instead of `Authorization: Bearer`.

---

### 1.11 `src/lib/data/securityPayloadTypes.ts`

| Item | Detail |
|------|--------|
| Variable | `securityPayloadTypes` |
| Controls | Security payload type detection and routing |
| Current count | 7 types |
| Should stay / move | **Stays** |
| Risk | **LOW** |

**Required types vs. present:**

| Required | Present |
|----------|---------|
| Plain Payload | `plain` |
| Encrypted Payload | `encrypted` |
| Signed Payload | `signed` |
| Encrypted + Signed Payload | `encrypted_signed` |
| Secure Note | `secure_note` |
| Recovery Phrase Warning Payload | `recovery_phrase_warning` |
| License / Certificate Payload | `license_certificate` |

**FIXED (2026-05-05):** The encryption prefix used by the Rust backend is `QRU1:` (constant `ENCRYPTED_QR_PREFIX`). The `detectionPrefix` in `securityPayloadTypes.ts` previously used `QRUENC:` for `encrypted` — corrected to `QRU1:` to match the Rust backend. All 13 Rust tests pass.

---

### 1.12 `src/lib/data/templateCategories.ts`

| Item | Detail |
|------|--------|
| Variable | `templateCategories: string[]` |
| Controls | Design preset category filter |
| Current count | 18 categories |
| Should stay / move | **Stays** |
| Risk | **LOW** |

---

## 2. New Data Modules Created

The following files were created to cover gaps found in `+page.svelte`:

### 2.1 `src/lib/data/cryptoNetworks.ts`
- Extracted from: `+page.svelte:4800-4804` (5 hardcoded option elements)
- Added 7 additional networks for a total of 12
- Current page uses: `bitcoin`, `ethereum`, `litecoin`, `dogecoin`, `solana`
- Not yet wired in — migration needed (see Section 5)

### 2.2 `src/lib/data/socialPlatforms.ts`
- Extracted from: `+page.svelte:4843-4846` (3 hardcoded option elements)
- Only `Facebook`, `Instagram`, `Twitter` were present in the page
- Added 14 more platforms for a total of 17
- Not yet wired in — migration needed

### 2.3 `src/lib/data/wifiSecurityTypes.ts`
- Gap: WiFi security is hardcoded as `WPA` only in `+page.svelte:4133`
- No selector was exposed to the user at all
- Created definitions for `WPA`, `WPA3`, `WEP`, `nopass`
- Not yet wired in — requires adding a `wifiSecurity` state variable and a select dropdown

### 2.4 `src/lib/data/moduleShapes.ts`
- Extracted from hardcoded option groups in `+page.svelte:5292-5415`
- Covers: `MODULE_SHAPES`, `EYE_SHAPES`, `BACKGROUND_SHAPES`, `FILL_TYPES`
- Not yet wired in — migration needed

### 2.5 `src/lib/data/aiMagicCategories.ts`
- Extracted from: `+page.svelte:126-134` (`aiCategories` array + `aiCategoryIcons` object)
- Not yet wired in — migration needed

### 2.6 `src/lib/data/aiMagicExamples.ts`
- Extracted from: `+page.svelte:140-228` (~60 AI prompt examples across 6 categories)
- This is the largest single hardcoded data block in the entire file (88 lines)
- Not yet wired in — migration needed

### 2.7 `src/lib/data/encryptionAlgorithms.ts`
- Extracted from: `+page.svelte` `encryptionAlgorithm = "chacha20-poly1305"` state and the inline algorithm toggle
- Defines `chacha20-poly1305` and `aes-256-gcm`
- Exports `encryptionAlgorithms`, `implementedEncryptionAlgorithms`, `defaultEncryptionAlgorithm`, and `normalizeEncryptionAlgorithm`
- Wired into the Encrypt panel as the Encryption Algorithm selector
- Default remains `chacha20-poly1305`

### 2.8 `src/lib/data/defaultBrandKits.ts`
- Created to support the new Brand Kits feature.
- Defines `BrandKit` type.
- Contains 6 professional default brand identities: QR Studio Ultra, Corporate Blue, Luxury Black Gold, Eco Green, Neon Cyber, Minimal Mono.
- Wired into the Design column as the Brand Kit selector.
- Supports custom kit persistence via `settingsStore`.

---

## 3. Remaining Hardcoded Values in +page.svelte

**Phase 1 COMPLETED (2026-05-05)** — 8 groups migrated. Remaining hardcoded groups:

### 3a. Migrated (Phase 1)

| # | Was | Migrated To | Status |
|---|-----|-------------|--------|
| 1 | `aiCategories`, `aiCategoryIcons` (inline) | `AI_MAGIC_CATEGORIES` from `aiMagicCategories.ts` | **DONE** |
| 2 | `aiExamples` (~88 lines inline) | `AI_MAGIC_EXAMPLES` from `aiMagicExamples.ts` | **DONE** |
| 3 | `cryptoType` options (5 hardcoded) | `implementedCryptoNetworks` from `cryptoNetworks.ts` | **DONE** |
| 4 | `socialPlatform` options (3 hardcoded) | `implementedSocialPlatforms` from `socialPlatforms.ts` | **DONE** |
| 5 | `bgShape` options (3 hardcoded, missing diamond/octagon) | `BACKGROUND_SHAPES` from `moduleShapes.ts` — now 5 shapes | **DONE** |
| 6 | `mainShape` options (3 hardcoded) | `MODULE_SHAPES` from `moduleShapes.ts` | **DONE** |
| 7 | `fillType` options (2 hardcoded) | `FILL_TYPES` from `moduleShapes.ts` | **DONE** |
| 8 | `eyeShape` options (3 hardcoded) | `EYE_SHAPES` from `moduleShapes.ts` | **DONE** |

**Note on Social platforms:** `implementedSocialPlatforms` exposes 6 platforms (Facebook, Instagram, Twitter, LinkedIn, YouTube, TikTok). The Social payload builder (`buildFinalQrData`) was updated to use `urlTemplate` from the data file instead of hardcoded if/else chains, so all 6 platforms now generate correct URLs.

**Note on bgShape:** `BACKGROUND_SHAPES` includes `diamond` and `octagon` which were previously not exposed in the UI. The Rust backend fully supports both shapes (verified in `lib.rs`).

### 3b. Still hardcoded

| # | Location | Variable / Options | Target Data File | Risk |
|---|---|----|----|----|
| ~~1~~ | ~~removed~~ | ~~5 legacy option values after qrContentTypes loop~~ | ~~`qrContentTypes.ts` (patched)~~ | **DONE 2026-05-05** |
| ~~2~~ | ~~removed~~ | ~~WiFi security hardcoded as `WPA`~~ | ~~`wifiSecurityTypes.ts`~~ | **DONE 2026-05-05** |
| ~~3~~ | ~~removed~~ | ~~`centerOverlayStyle` options (8 hardcoded)~~ | ~~`ringStyles.ts` (RING_STYLES filtered)~~ | **DONE 2026-05-05** |
| 4 | ~line 5159 | `centerOverlayColorMode` options | inline — small enough | LOW |
| 5 | ~line 5163 | `centerOverlayGradientMode` options (3) | inline — too small to extract | LOW |
| 6 | ~line 5369 | `frameTextMode` options (flat / curved) | inline — too small to extract | LOW |
| 7 | ~line 5489 | `ringColorMode` options | inline — too small to extract | LOW |
| 8 | ~line 5495 | `ringGradientMode` options | inline — too small to extract | LOW |
| ~~9~~ | ~~removed~~ | ~~`encryptionAlgorithm = "chacha20-poly1305"` hardcoded selector data~~ | ~~`encryptionAlgorithms.ts`~~ | **DONE 2026-05-05** |
| 10 | ~line 602 | `solidColors` palette (15 hex values) | stay local or `colorPalettes.ts` | LOW |
| 11 | ~line 623 | `scannerFormats` (Tauri Format enums) | stays local — Tauri API specific | LOW |

---

## 4. Backend Gaps (src-tauri/src/lib.rs)

| Gap | Location | Risk |
|-----|----------|------|
| Export handler only covers `jpg`, `svg`, `png` | `save_to_device` command | MEDIUM |
| ~~Encryption prefix `QRU1:` does not match `securityPayloadTypes.ts` value `QRUENC:`~~ | ~~Decrypt routing~~ | **FIXED** |
| AI provider `_` default arm is Groq (implicit, not labeled) | `generate_ai_design` | LOW |
| Dot shape only maps 3 values (`circle`, `rounded`, else=`square`) | `generate_qr` | LOW |
| No Anthropic/Mistral/Ollama API route (different auth header) | `generate_ai_design` | MEDIUM |

---

## 5. Recommended Migration Order

All migrations below are safe to do one at a time without breaking the existing UI.

### Phase 1 — No-risk data substitutions ✅ COMPLETED 2026-05-05

1. ~~**`aiExamples` -> `aiMagicExamples.ts`**~~ **DONE** — 88-line inline block removed; `AI_MAGIC_EXAMPLES` imported.

2. ~~**`aiCategories` + `aiCategoryIcons` -> `aiMagicCategories.ts`**~~ **DONE** — derived from `AI_MAGIC_CATEGORIES`.

3. ~~**`bgShape`, `mainShape`, `eyeShape`, `fillType` dropdowns -> `moduleShapes.ts`**~~ **DONE** — all 4 selects now use `{#each}` with data constants. `bgShape` now exposes all 5 shapes including `diamond` and `octagon` (Rust supports both).

4. ~~**`cryptoType` dropdown -> `cryptoNetworks.ts`**~~ **DONE** — uses `implementedCryptoNetworks`.

5. ~~**`socialPlatform` dropdown -> `socialPlatforms.ts`**~~ **DONE** — uses `implementedSocialPlatforms` (6 platforms). Social payload builder updated to use `urlTemplate` from data file.

**Files changed in Phase 1:**
- `src/routes/+page.svelte` — 12 edits: 5 imports added, 88 lines of `aiExamples` removed, 8 dropdown `{#each}` replacements, Social payload builder updated
- `DATA_SOURCE_AUDIT.md` — this file

### Phase 2 — Medium-risk migrations (require manual testing)

6. ~~**Legacy content type option block -> `qrContentTypes.ts`**~~ **DONE 2026-05-05** — 5 orphan `<option>` elements removed. All 5 types (DogTag, LinkedIn, YouTube, TikTok, Zoom) now appear exclusively through `implementedQrContentTypes`. Field rendering and payload builders unchanged. `npm run check` 0 errors, `npm run test` 1/1.

7. ~~**`centerOverlayStyle` dropdown -> filter `RING_STYLES` from `ringStyles.ts`**~~ **DONE 2026-05-05** — `centerOverlayRingStyles` constant added (9 styles: none, solid, double, dotted, dashed, rounded, diamond, gradient, neon_glow). Old hardcoded `"neon"` ID migrated: `normalizeRingStyle` extended to map `'neon'` → `'neon_glow'`; renderer updated to handle both `"neon"` and `"neon_glow"` in `drawRingDecorationRect`; `normalizeRingStyle` applied in settings load. `npm run check` 0 errors, `npm run test` 1/1.

8. ~~**WiFi security selector -> `wifiSecurityTypes.ts`**~~ **DONE 2026-05-05** — `wifiSecurity = "WPA"` state variable added; Security Type `<select>` added to Wi-Fi form using `{#each wifiSecurityTypes}`; password field conditionally hidden for `nopass`; payload builder updated: WPA/WPA3/WEP emit `WIFI:T:<tag>;S:<ssid>;P:<pass>;;`, nopass emits `WIFI:T:nopass;S:<ssid>;;`; `wifiSecurity` added to reactive trigger, scannabilityInput, settings snapshot, and settings load. `npm run check` 0 errors, `npm run test` 1/1.

### Phase 3 — Backend + type changes (highest care)

9. ~~**Encryption algorithm selector**~~ **DONE 2026-05-05** — `src/lib/data/encryptionAlgorithms.ts` created; Encrypt panel now exposes an "Encryption Algorithm" selector backed by `implementedEncryptionAlgorithms`; default remains `chacha20-poly1305`; decrypt remains payload-driven and reads the stored algorithm from the QRU1 payload.

10. ~~**Reconcile encryption prefix `QRU1:` vs `QRUENC:`**~~ **DONE (2026-05-05)** — `securityPayloadTypes.ts` `detectionPrefix` corrected to `"QRU1:"`. Rust constant unchanged.

11. **Anthropic / Mistral / Ollama provider activation**
    Extend `AiProvider` type in `settingsStore.svelte.ts`.
    Add provider keys to the `providerKeys` map.
    Add Rust match arm for Anthropic (requires `x-api-key` header, not `Authorization: Bearer`).

---

## 6. Files Not Edited (per project rules)

- `.svelte-kit/` — generated
- `build/`, `dist/`, `target/` — build artifacts
- `node_modules/` — dependencies
- Generated Android files
- `C:\Users\pbess\Desktop\qrstudioultra` — old root folder, not used

---

## 7. Deliverable Checklist

| # | Deliverable | Status |
|---|-------------|--------|
| 1 | `DATA_SOURCE_AUDIT.md` | Done — this file |
| 2 | `src/lib/data/qrContentTypes.ts` | Existed — 5 legacy types added |
| 3 | `src/lib/data/barcodeFormats.ts` | Existed — complete |
| 4 | `src/lib/data/designPresets.ts` | Existed — complete |
| 5 | `src/lib/data/gradientPresets.ts` | Existed — complete |
| 6 | `src/lib/data/centerLogoPrompts.ts` | Existed — complete |
| 7 | `src/lib/data/ringStyles.ts` | Existed — complete, no style/glow duplication |
| 8 | `src/lib/data/scannerProviders.ts` | Existed — complete |
| 9 | `src/lib/data/exportFormats.ts` | Existed — complete |
| 10 | `src/lib/data/printPresets.ts` | Existed — complete |
| 11 | `src/lib/data/aiProviders.ts` | Existed — complete |
| 12 | `src/lib/data/securityPayloadTypes.ts` | Existed — complete |
| 13 | `src/lib/data/cryptoNetworks.ts` | Created |
| 14 | `src/lib/data/socialPlatforms.ts` | Created |
| 15 | `src/lib/data/wifiSecurityTypes.ts` | Created |
| 16 | `src/lib/data/moduleShapes.ts` | Created |
| 17 | `src/lib/data/aiMagicCategories.ts` | Created |
| 18 | `src/lib/data/aiMagicExamples.ts` | Created |
| 19 | `src/lib/data/encryptionAlgorithms.ts` | Created and wired |
| 20 | Summary of missing data sources added | Section 2 |
| 21 | Summary of hardcoded values still remaining | Section 3 |
| 22 | Recommended next migration order | Section 5 |

---

## 8. Latest Validation — Encryption Algorithm Selector

**Patch date:** 2026-05-05

| Check | Result |
|-------|--------|
| `npm run check` | Passed, 0 errors. Existing `ScanHubModal.svelte` a11y/CSS warnings remain. |
| `npm run test` | Passed, 1 test file / 1 test. |
| `npm run test:rust` | Passed, 13 tests. Covers ChaCha20-Poly1305 roundtrip, AES-256-GCM roundtrip, and wrong-password failure. |
| `npm run tauri dev` | Attempted. Rust dev binary built and launched path reached; Vite failed because port `1420` is already in use. |

**Manual UI status:** The selector is located in `src/routes/+page.svelte` inside the `Encrypt / Decrypt` fieldset, in the Encrypt sub-panel below the passphrase strength meter. Full in-app manual encrypt/decrypt testing could not be completed in this run because `tauri dev` was blocked by the existing process on port `1420`.
