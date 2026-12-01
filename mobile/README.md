# Faithful Portion: phone app (Expo)

The iOS and Android app, built with Expo (SDK 58) and React Native. Its web build can also run in a browser, laid out
for phones and for desktops from the same code.

The current web app (the repository root, live at https://faithfulportion.site/app/) stays as it is until this app
does everything it does.

## What is shared with the web app

The phone app uses the web app's own code from `../src` for:

- the data (types, the Supabase data layer, the live-data hooks)
- sign-in
- the money, plan and loan rules
- category icons

Packages that shared code imports come from this folder's `node_modules`; `metro.config.js` makes sure of it.

The few differences between platforms live in `../src/lib/env.ts` (web app), `env.native.ts` (phones) and
`env.web.ts` (this app's web build).

## Run it

```bash
cd mobile
cp .env.example .env.local   # then fill in the same Supabase address and anon key as the web app's .env
npm install
npx expo start               # scan the QR code with Expo Go (Android) or the Camera app (iOS)
npx expo start --web         # in a browser; add ?demo=global&cur=INR to the address to see sample data
```

## Checks

```bash
npx tsc --noEmit
npx expo lint
npx expo-doctor
npx expo export -p ios -p android -p web   # compiles every platform
```

## Store builds (EAS)

App ids:

- iOS bundle identifier: `site.faithfulportion.app`
- Android package: `site.faithfulportion.app`

Change them only before the first store upload.

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview      # an APK to install on test phones
npx eas-cli@latest build --platform all --profile production       # store builds
npx eas-cli@latest submit --platform android
npx eas-cli@latest submit --platform ios
```

You need:

- a Google Play Developer account ($25, one time)
- an Apple Developer account ($99 a year)
- a 1024×1024 original of the logo for the store icon (the current icon is upscaled from 512px)
