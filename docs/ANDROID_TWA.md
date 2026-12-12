# Android Trusted Web Activity

The Android package is a Trusted Web Activity (TWA) for the deployed website. It does not contain a copy of the site. The package name used for the prepared Android build is `xyz.soobantalhatech.masjidconnect`, and the launch URL is `https://masjidconnectmbd.vercel.app/home`.

## Files in this web project

- `public/.well-known/assetlinks.json` authorises the Android app to open the website in full-screen TWA mode.
- `src/app/manifest.ts` now includes a stable app ID and a maskable icon.
- `public/brand/mcm-icon-maskable-512.png` is the maskable PWA/launcher icon.
- `next.config.ts` serves `/.well-known/assetlinks.json` with an explicit `application/json` content type.

## Deployment requirement

Deploy these files before testing the Android app. Until then, the live URL returns 404 for the Digital Asset Links file and the Android app falls back to a Custom Tab with browser UI.

```bash
curl -i https://masjidconnectmbd.vercel.app/.well-known/assetlinks.json
```

The response must be HTTP 200 with `content-type: application/json`; it must not redirect to login or return HTML.

## Play App Signing fingerprint

The checked-in file currently contains the upload-certificate fingerprint:

```text
06:96:D1:4D:26:5F:A2:BF:98:02:20:28:C0:65:51:18:41:C2:8A:4C:99:C9:F3:B7:F1:32:44:0B:55:DF:11:C4
```

After uploading the AAB to Play Console, open **Setup → App integrity → App signing**, copy the Play app-signing SHA-256 fingerprint, and add it to the `sha256_cert_fingerprints` array. Redeploy. Keep both values if APKs signed directly with the upload key are also distributed.

## Website updates

Normal website deployments automatically appear in the Android app while online. A new AAB/APK is needed only for native-shell changes such as package identity, launch host, icon, splash, permissions, shortcuts, or TWA library updates.

Before submitting the app, confirm the final permanent domain and Android package name. If either changes, update the Android `twa-manifest.json`, generated Android resources, and this Digital Asset Links file together.