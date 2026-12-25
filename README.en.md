<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/banner-oscuro.png">
  <img src="docs/media/banner.png" alt="QuoteMaker: real costs, healthy prices and quotes. An app by Shitakoi" width="100%">
</picture>

<br>

[![Latest release](https://img.shields.io/github/v/release/kkshiiit/QuoteMaker?style=flat-square&color=d7263d)](https://github.com/kkshiiit/QuoteMaker/releases/latest)
[![Tests](https://img.shields.io/github/actions/workflow/status/kkshiiit/QuoteMaker/ci.yml?branch=releases&label=tests&style=flat-square)](https://github.com/kkshiiit/QuoteMaker/actions/workflows/ci.yml)
[![Web and Android](https://img.shields.io/badge/web%20%C2%B7%20Android-PWA%20%C2%B7%20APK-3ddc84?style=flat-square&logo=android&logoColor=white)](#install)
[![MIT license](https://img.shields.io/badge/license-MIT-5c564d?style=flat-square)](LICENSE)

<a href="README.md">Español</a> · <b>English</b>

**Work out the real cost of every product, price it with a healthy margin and send quotes that never show your costs.**<br>
Purchases, expenses, sales and quotes as PDF or WhatsApp, on your computer or phone, even offline. The app UI is in Spanish.

<a href="https://github.com/kkshiiit/QuoteMaker/releases/latest"><img src="https://img.shields.io/badge/Download_APK-Android-d7263d?style=for-the-badge&logo=android&logoColor=white" alt="Download the QuoteMaker APK" height="44"></a>
&nbsp;
<a href="https://kkshiiit.github.io/QuoteMaker/"><img src="https://img.shields.io/badge/Open_in_browser-Web-1b1b1b?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Open QuoteMaker in the browser" height="44"></a>
&nbsp;
<a href="https://cafecito.app/kkshiiit"><img src="https://img.shields.io/badge/Buy_me_a_cafecito-%E2%98%95-ffc93c?style=for-the-badge" alt="Buy me a cafecito" height="44"></a>

</div>

---

### Use

<p align="center"><img src="docs/media/gifs/recorrido-android.gif" alt="App tour on Android: home, products, costs, quotes, document and statistics" width="300"></p>

1. Record your **purchases and expenses** (travel, fuel, shipping, packaging).
2. The app works out each product's **real cost** and suggests a **price for your target margin**.
3. Build a **quote** from your products and send it as **PDF or WhatsApp**.
4. The customer only sees prices and terms: **your costs never leave the app**.

**QuoteMaker** is a **private** tool for your business. Customers have no accounts or access, and nothing is sent or changes status unless you do it.

## What it does

- Decimal-safe money math (big.js), margin vs markup, break-even, percentage and fixed charges, commercial rounding, scenarios.
- Expense allocation by units, value, weight, volume, percentage or amount, with preview and exact rounding residuals; no double counting.
- Lot-based real unit cost with immutable history; overheads with optional per-unit allocation.
- Private customers; quotes with manual statuses, frozen snapshot when sent, duplicate, event history.
- **Privacy by construction**: PDF and WhatsApp generators only accept an allowlisted `PublicQuoteDocument`; automated tests extract PDF text, metadata and decompressed streams and fail on any internal value.
- Offline-first (IndexedDB), installable PWA, Android app (Capacitor) with native share sheet.
- Optional sync with **Supabase Free**: Row Level Security, idempotent pushes, optimistic versioning, explicit conflict resolution.
- WCAG 2.2 AA automated checks (axe) on every screen, desktop and mobile; light/dark/custom themes with enforced contrast.

![Create a quote (real GIF of the app)](docs/media/gifs/05-crear-presupuesto.gif)

## Install

- **Web:** open [kkshiiit.github.io/QuoteMaker](https://kkshiiit.github.io/QuoteMaker/). You can install it as an app from the browser, and it works offline.
- **Android:** download the APK from the [latest release](https://github.com/kkshiiit/QuoteMaker/releases/latest) and open it. **Google Play Protect may warn** that the app is unknown, because it is not on the Play Store yet: tap "More details" and "Install anyway".

## Privacy

- Everything stays on your device (IndexedDB). Sync with Supabase is **optional** and only runs if you set it up.
- No ads and no usage analytics.

## For developers

### Quick start

```bash
npm ci
npm run build && npm run preview   # http://localhost:4173: use "Probar con datos de ejemplo" for fictitious demo data
npm test && npm run test:integration && npm run test:e2e
```

Android APK: download the `quotemaker-apk` artifact from the [CI workflow](https://github.com/kkshiiit/QuoteMaker/actions/workflows/ci.yml), or build with `npx cap sync android && cd android && ./gradlew assembleDebug` (JDK 21 + Android SDK).

### Known limitations

- Cloud sync was verified against a **real PostgreSQL 16** (migration, RLS with two users, sync engine with two devices), **not against a live Supabase project** (no credentials available).
- Android is built with Capacitor (system WebView), not Kotlin/Compose: see `docs/ARCHITECTURE.md`.
- E2E tests run in CI on Chromium, Firefox, WebKit (Safari engine) and an emulated iPhone; real Safari on Apple devices was not tested.

Docs (Spanish): [User guide](docs/USER_GUIDE.md) · [Installation](docs/INSTALLATION.md) · [Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [Security](docs/SECURITY.md) · [Privacy](docs/PRIVACIDAD.md) · [Performance](docs/PERFORMANCE.md) · [Accessibility](docs/ACCESSIBILITY.md) · [Zero cost](docs/ZERO-COST.md) · [Roadmap](docs/ROADMAP.md).

License: MIT.

Docs (Spanish): [User guide](docs/USER_GUIDE.md) · [Installation](docs/INSTALLATION.md) · [Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [Security](docs/SECURITY.md) · [Privacy](docs/PRIVACIDAD.md) · [Performance](docs/PERFORMANCE.md) · [Accessibility](docs/ACCESSIBILITY.md) · [Zero cost](docs/ZERO-COST.md) · [Roadmap](docs/ROADMAP.md).

## Support

QuoteMaker is **free and open source**. If it helps you, you can buy me a cafecito:

<a href="https://cafecito.app/kkshiiit"><img src="https://img.shields.io/badge/Buy_me_a_cafecito-%E2%98%95-ffc93c?style=for-the-badge" alt="Buy me a cafecito" height="40"></a>

## Author

Made by **[kkshiiit](https://github.com/kkshiiit)**.

[![TikTok](https://img.shields.io/badge/TikTok-@kkshiiitt-000000?style=for-the-badge&logo=tiktok&logoColor=white)](https://www.tiktok.com/@kkshiiitt)
[![Instagram](https://img.shields.io/badge/Instagram-@kkshiii.t-E4405F?style=for-the-badge&logo=instagram&logoColor=white)](https://www.instagram.com/kkshiii.t)
[![YouTube](https://img.shields.io/badge/YouTube-@kkshiii.t-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://www.youtube.com/@kkshiii.t)

Made by **Shitakoi 下恋**, small apps made with care.

[![Shitakoi on TikTok](https://img.shields.io/badge/TikTok-@shitakoiapps-d7263d?style=for-the-badge&logo=tiktok&logoColor=white)](https://www.tiktok.com/@shitakoiapps)
[![Shitakoi on Instagram](https://img.shields.io/badge/Instagram-@shitakoiapps-d7263d?style=for-the-badge&logo=instagram&logoColor=white)](https://www.instagram.com/shitakoiapps)
[![Shitakoi on X](https://img.shields.io/badge/X-@shitakoiapps-d7263d?style=for-the-badge&logo=x&logoColor=white)](https://x.com/shitakoiapps)

## License

[MIT](LICENSE).

---

<p align="center">
  <b>By Shitakoi 下恋</b><br>
  <sub>侘び寂び (wabi-sabi): simple and imperfect can be beautiful too.</sub>
</p>
