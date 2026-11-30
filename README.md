# Path Finding xApp

A Vue 3 xApp for finding payment paths on the XRP Ledger and Xahau, with signing and destination selection provided by Xaman.

## Setup

Use Node.js **26.13.1** (the latest stable LTS at this update) and npm 11.20 or newer. The runtime is pinned in `.nvmrc` and `.node-version`.

```sh
nvm install
nvm use
npm ci
cp .env.sample .env.local
```

Set `VITE_XAPP_KEY` to your public xApp API key. The existing `VUE_APP_XAPP_KEY` variable remains supported; `VITE_XAPP_KEY` takes precedence. `VITE_API_ENDPOINT` defaults to `https://xaman.app/api/v1/xapp-jwt` and can be set for an explicit endpoint override. The old `VUE_APP_API_ENDPOINT` variable is ignored, preserving the original production endpoint. These variables are embedded in the client build, so do not put secrets in them.

```sh
npm run dev
```

`npm run serve` is also supported. Open the app through Xaman with its `xAppToken` and `xAppStyle` query parameters. Authentication and signing require the native wallet; an ordinary browser without an xApp token will show the startup error state.

## Build

```sh
npm run build
npm run preview
```

Deploy the generated `dist/` directory to the existing xApp host. Vite replaces Vue CLI/Webpack; the app remains a static client application. Builds target ES2020 and Safari 14 or newer. No new hosting service is required.

## Regression checks

```sh
npm test
npx playwright install chromium webkit
npm run test:e2e
npm run test:e2e:all
```

The browser suite builds and serves the production output, mocking only the Xaman HTTP API, native wallet messages and ledger WebSocket. It exercises the real wallet bridge and `xrpl-client`, covering native XRP/XAH amounts, issued currencies and multiple issuers, recipient/account switching, signed payment fields, cancellation, errors, keyboard navigation, and all four themes at widths from 320 to 768 px. Screenshots are written to `test-results/`.

A real-device Xaman smoke test remains necessary before production release: the automated suite does not authorize or submit real payments. GitHub Actions runs the unit and Chromium/WebKit checks on pushes and pull requests.

`test:e2e` runs Chromium; `test:e2e:all` also runs WebKit. The current Playwright WebKit build for macOS 14 cannot create a page (`Unknown setting: PushAPIEnabled`), so use a supported newer macOS or the Linux CI job for WebKit checks.

## Currency labels

XRPL 160-bit currency codes are decoded as UTF-8, with NUL padding removed before display. XLS-15d codes skip the eight-byte header. Names are shown in full in the picker, amount field and offers; the original ledger code and issuer are retained in requests and signing payloads. Long labels wrap rather than being cut off.

Token names, issuer names, and icons use Xaman's issuer-filtered curated-asset metadata. AMM liquidity tokens are resolved with `amm_info`, and the returned LP currency and issuer must match before showing the asset pair and overlapping icons. These lookups follow [Xaman's AMM resolution](https://github.com/WietseWind/Xaman-App/blob/797ddd4ace454e7778a57c59e1514fbdea4c2c84/src/services/AccountService.ts) and [token metadata mapping](https://github.com/WietseWind/Xaman-App/blob/797ddd4ace454e7778a57c59e1514fbdea4c2c84/src/services/BackendService.ts). Metadata requests are cached per network and issuer, with at most four running at once. If metadata is unavailable, readable local names remain usable for selection and payment.

Offer identities follow Xaman's payment-option mapping: the first type-1 account step identifies the issuance, since `source_amount.issuer` can be the paying account. Display lookups do not modify the signed payment fields. Ordinary tokens use asset artwork or Xaman's generic token image; destination account avatars are displayed separately. The inline currency button opens the picker, and an outside tap while editing only blurs the amount field, with a 100 ms interaction guard to suppress click-through and immediate refocus.

The currency picker keeps the native asset first, follows the backend's shortlisted currency/issuer order for matching issuances, and sorts remaining choices alphabetically. Its case-insensitive partial filter searches token names, codes, issuers and AMM pairs, including the issuer-selection step. The search resets when the picker is reopened. The picker stays at the top of the visible viewport, fits above the mobile keyboard, and keeps a steady height while filtering, with results scrolling below the search field.
