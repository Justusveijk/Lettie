import { getLocales } from 'expo-localization';

/**
 * The phone's language: the first of Lettie's two in the person's own list, and English for who reads
 * neither. The web app picks the same way (src/lib/lang.ts), so the first screens don't change language.
 */
export const LANG: 'nl' | 'en' = getLocales().find((l) => l.languageCode === 'nl' || l.languageCode === 'en')?.languageCode === 'nl' ? 'nl' : 'en';

/** say('Opnieuw', 'Again') */
export const say = (nl: string, en: string) => (LANG === 'nl' ? nl : en);
