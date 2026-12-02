# Play Store via Trusted Web Activity (TWA)

Ship the **same** HTTPS web app (`public/` + API) in Google Play. Do not rewrite business logic in Android.

## Recommended path: Bubblewrap (TWA)

1. Deploy the web app at `https://yourdomain.com` (see [deploy-windows.md](./deploy-windows.md)).
2. Install JDK 17+ and Android SDK; then:

```bash
npm i -g @bubblewrap/cli
bubblewrap init --manifest https://yourdomain.com/manifest.webmanifest
bubblewrap build
```

3. Sign the generated AAB and upload to Play Console.
4. Complete store listing: privacy policy URL, content rating, screenshots, data safety form.

## Alternative: Capacitor shell

A thin Capacitor Android project that only loads `https://yourdomain.com` is also fine. Keep plugins minimal; all auth and data stay on the server.

## Digital Asset Links (required)

Android verifies domain ownership with `/.well-known/assetlinks.json`.

1. Copy the placeholder at [`public/.well-known/assetlinks.json`](../public/.well-known/assetlinks.json).
2. After you have a signing key, replace `REPLACE_WITH_SHA256_FINGERPRINT` with the release key SHA-256 (Play App Signing cert fingerprint from Play Console, colon-separated hex or Play’s format as documented).
3. Set `package_name` to your Android application id (e.g. `com.yourcompany.stledger`).
4. Confirm: `https://yourdomain.com/.well-known/assetlinks.json` returns `application/json` over HTTPS.

Generate fingerprint from a local keystore (if not using Play App Signing yet):

```bash
keytool -list -v -keystore your-release.keystore
```

## PWA assets

* Manifest: `/manifest.webmanifest` (name, icons, `start_url`, `display`).
* Icons: `/logo.svg` (and PNG icons if you add them for store/splash).
* Service worker is **not** required for TWA.

## What stays out of the Android shell

* No duplicate login/API clients.
* No payment gateway code in the wrapper.
* Updates to ledger logic ship by updating the web server; bump the store app only when you change package id, icons, or Digital Asset Links.
