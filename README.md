# 🐾 PawHealth

**Local-first, pixel-art pet wellness, biomechanics & clinical records tracker.**  
Zero UI frameworks · AES-GCM-256 encrypted vet sharing · Offline-capable Vite + ES Modules.

![PawHealth Dashboard](docs/screenshots/dashboard.png)

---

## ✨ What’s Inside

- **Vet-Visit & Vaccine Reminder Calendar:** Interactive monthly calendar with due/overdue alerts, open-tab browser notifications (checks on load and every 15 minutes while open), and RFC 5545 `.ics` calendar export for phone/OS reminders.
- **Weight & Growth Charts per Breed:** Interactive SVG weight trends and approximate 0–24 month breed growth curves with reference corridors across dog and cat breeds.
- **Symptom History Timeline:** Chronological symptom log with severity filtering (`Mild` / `Moderate` / `Severe`), trend summary, and AI-assisted triage guidance.
- **Export to PDF & Encrypted Vet Sharing:** Client-side clinical PDF report generator (`pdf.js`) plus zero-knowledge **AES-GCM-256** expiring, revocable vet consultation links.
- **Vision & Posture Check (Gemini Primary):** Uses **Gemini 3.7 Flash** (via your session-only API key or backend proxy) as the primary vision engine for pet verification, breed estimation, and posture/discomfort observations. An experimental offline 2D pixel heuristic is available only via explicit opt-in for offline demos.

---

## 📸 Screenshots & Core Loop Walkthrough

| Vet & Vaccine Reminder Calendar | Weight & Growth Charts per Breed |
| :---: | :---: |
| ![Vet and Vaccine Calendar](docs/screenshots/calendar.png) | ![Breed Weight and Growth Chart](docs/screenshots/growth.png) |

| Symptom History Timeline | Pre-Visit Vet Prep Checklist |
| :---: | :---: |
| ![Symptom History Timeline](docs/screenshots/symptoms.png) | ![Vet Prep Checklist](docs/walkthrough-3-vet-prep.png) |

| Advisory Dose Calculator & Reminders | Resettable Demo Dashboard |
| :---: | :---: |
| ![Reminders & Dose Calculator](docs/walkthrough-4-reminders.png) | ![Walkthrough Dashboard](docs/walkthrough-1-dashboard.png) |

---

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Run local dev server
npm run dev

# Run unit, contract & real-photo tests
npm test

# Run headless Chrome E2E happy-path test (requires local Chrome + Vite build)
npm run build && node tests/e2e-happy-path.mjs

# Build production bundle
npm run build
```

Use **↺ Reset Demo** in the dashboard toolbar at any time to restore the factory demo pets (`Milo` and `Luna`), weight history, symptoms, and reminders.

---

## 🤖 Continuous Integration & Security Hygiene

Every push and pull request runs [.github/workflows/ci.yml](.github/workflows/ci.yml) on Ubuntu (Node 22):
1. `npm ci`
2. `npm audit --audit-level=high` (fails CI on high/critical dependency vulnerabilities)
3. `npm test` (unit + integration contract tests in `tests/pawhealth.test.mjs`, 17 recovery/crypto/XSS tests in `tests/conflict-recovery.test.js`, and 10 real-photo checks in `tests/verify-real-photos.js`)
4. `npm run build` (Vite production bundle verification)

Weekly automated dependency & GitHub Actions updates are configured via [.github/dependabot.yml](.github/dependabot.yml).

---

## 🚧 Limitations & Known Issues

- **Rough 2D Local Vision Heuristic (~50% unseen holdout accuracy):** Without a Gemini API key, `vision.js` runs a pure pixel-contour heuristic. It passes 10/10 on its development set (`tests/verify-real-photos.js`) but scored **2/4** on an unseen holdout set (`tests/verify-holdout-photos.js`). It is presented explicitly in the UI as a rough heuristic and should not be relied upon for species/posture classification without Gemini Vision AI.
- **Open-Tab-Only Browser Notifications:** `Notification` alerts (`reminders-manager.js` + `public/sw.js`) only fire while the app tab is open (checked on load and every 15 minutes). True background mobile/offline push requires a dedicated push server + VAPID subscription. Export `.ics` files to your phone calendar for guaranteed OS-level reminders.
- **PDF Non-Latin Script Limitation:** The zero-dependency binary PDF generator (`pdf.js`) uses PDF Type1 Helvetica (`WinAnsiEncoding`) and normalizes accented Latin characters via NFKD, flagging non-Latin scripts (e.g., Hindi/CJK) with a prompt to use browser **Print to PDF** (`window.print()`) for full Unicode rendering.
- **Single-Device `localStorage` Scope:** Unless configured with a custom Cloud Sync webhook endpoint (`cloud-sync.js`), all records live in browser `localStorage` (~5 MB quota, cleared if browser site data is wiped; `photo-timeline.js` caps stored snapshots at 12 per pet to avoid quota exhaustion).

---

## 🏛️ Architecture Decision Records (ADRs)

### ADR-1: Local-First Storage + Modular Domain Services (`storage.js`, `health-records.js`, `calendar-utils.js`)
- **Context:** Keeping a pet health vault usable offline with zero backend hosting costs, while avoiding a monolithic `storage.js`.
- **Decision:** Persist all clinical collections in `localStorage` with automatic pre-import recovery snapshots (`createRecoverySnapshot`) and timestamped 3-way Smart Merge (`mergeDataWithConflictResolution`). Domain logic is separated into focused ES modules (`calendar-utils.js`, `health-records.js`, `vet-sharing.js`, `vet-prep.js`, `photo-timeline.js`) while `storage.js` remains a backward-compatible barrel/persistence layer.
- **Tradeoff:** Zero server infrastructure and instant offline reads, at the cost of browser `localStorage` size limits and manual backup/sync across devices.

### ADR-2: Zero-Knowledge AES-GCM-256 Hash-Fragment Vet Sharing (`vet-sharing.js`)
- **Context:** Pet owners need to share clinical summaries with veterinarians via URL without uploading unencrypted medical records to a central server.
- **Decision:** Generate a 256-bit random AES-GCM key + 12-byte IV via Web Crypto API, encrypt the clinical payload client-side, and place both ciphertext and key in the URL hash fragment (`#vet=<token>.<iv>.<cipher>&key=<b64url>`) with a `expiresAt` claim and local revocation registry.
- **Tradeoff:** Hash fragments are never sent to HTTP servers in standard requests; however, anyone possessing the full URL before expiry can decrypt it unless the link is rotated/revoked on-device.

### ADR-3: Rough 2D Heuristic + Mandatory Verification Gate + Session-Only Gemini Key (`vision.js`, `gemini-vision.js`, `scan-controller.js`)
- **Context:** Users may test posture/biomechanics scanning before configuring an AI key, and non-pet uploads (people, mugs, landscapes) must not fabricate pet pain scores.
- **Decision:** Run a mandatory `isAnimalDetected` verification gate before writing posture metrics; label local heuristic results clearly with a prominent confidence banner (`ROUGH HEURISTIC` vs `GEMINI AI`); and keep any user-supplied Gemini API key strictly in in-memory session state (`scrubApiKeyFromLocalStorage()` actively purges legacy storage keys on boot).
- **Tradeoff:** Protects API keys from XSS/storage leaks and prevents bogus metric updates on non-pet photos, while requiring users to re-enter their key per session unless using a backend proxy.

---

## ⚠️ Veterinary Advice Disclaimer

PawHealth is an observational wellness and record-keeping tool. It does **not** replace professional veterinary diagnosis, examination, or emergency care.
