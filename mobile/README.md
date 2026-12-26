# Lettie for iPhone

An Expo app around the web app at `/app`. Setup, building and submitting: [docs/APP-STORE.md](../docs/APP-STORE.md).

- `App.tsx`: the web view, the welcome screen and the offline screen
- `src/bridge.ts`: what pages may ask of the phone. The other side is `src/app/app/_components/native-bridge.ts`; change them together, and keep old calls working, because installed apps update later than the website
- `src/store.ts`: App Store purchases. A purchase is only finished after the server has accepted the receipt
