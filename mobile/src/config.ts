import Constants from 'expo-constants';

/** The web app this app is built around. EXPO_PUBLIC_LETTIE_URL points a test build at another address. */
export const ORIGIN = (process.env.EXPO_PUBLIC_LETTIE_URL ?? 'https://lettie.numinalabs.app').replace(/\/$/, '');
export const HOME = `${ORIGIN}/app`;

/** Tells the web app it runs inside the phone app (src/lib/web/native.ts looks for "LettieApp/"; Android adds its own name). */
export const USER_AGENT = `LettieApp/${Constants.expoConfig?.version ?? '1.0.0'}`;

export const NAVY = '#16214F';
export const LIME = '#E4FF3A';
export const PAPER = '#FFFFFF';
export const DESK = '#F8F7F2';

/** Only Lettie's own app pages may stay inside, and only they may use the phone's functions. */
export function isAppPage(url: string): boolean {
  return url === HOME || ['/', '?', '#'].some((c) => url.startsWith(HOME + c));
}
