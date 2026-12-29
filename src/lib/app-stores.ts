import type { Lang } from "./config";
import type { Family } from "./types";

/**
 * A plan bought in the phone app is paid to Apple or Google. They send the receipt, stop the
 * plan and pay money back; Lettie can only point people there, and this is where.
 */
export type AppStore = "apple" | "google";

interface StoreTexts {
  /** "betaald via de App Store" */
  name: string;
  /** "vraagt u bij Apple" */
  company: string;
  refundUrl: string;
  subscriptionsUrl: string;
  /** Follows "Stoppen kan altijd: ". */
  howToStop: string;
  howToFixPayment: string;
}

export const APP_STORES: Record<AppStore, StoreTexts> = {
  apple: {
    name: "de App Store",
    company: "Apple",
    refundUrl: "https://reportaproblem.apple.com",
    subscriptionsUrl: "https://apps.apple.com/account/subscriptions",
    howToStop: "open op uw iPhone de app Instellingen, tik bovenaan op uw naam, dan op Abonnementen",
    howToFixPayment: "Kijk op uw iPhone in Instellingen: tik bovenaan op uw naam, dan op Betaling en verzending.",
  },
  google: {
    name: "Google Play",
    company: "Google",
    refundUrl: "https://play.google.com/store/account/orderhistory",
    subscriptionsUrl: "https://play.google.com/store/account/subscriptions",
    howToStop: "open op uw telefoon de app Play Store, tik rechtsboven op uw foto, dan op Betalingen en abonnementen",
    howToFixPayment: "Open op uw telefoon de app Play Store: tik rechtsboven op uw foto, dan op Betalingen en abonnementen.",
  },
};

/** The app store this family pays through, or null when they pay on the website. */
export function appStoreOf(family: Pick<Family, "provider"> | null | undefined): AppStore | null {
  return family?.provider === "apple" || family?.provider === "google" ? family.provider : null;
}

const IN_ENGLISH: Record<AppStore, Pick<StoreTexts, "name" | "howToStop" | "howToFixPayment">> = {
  apple: {
    name: "the App Store",
    howToStop: "on your iPhone, open the Settings app, tap your name at the top, then Subscriptions",
    howToFixPayment: "On your iPhone, open Settings: tap your name at the top, then Payment & Shipping.",
  },
  google: {
    name: "Google Play",
    howToStop: "on your phone, open the Play Store app, tap your photo at the top right, then Payments & subscriptions",
    howToFixPayment: "On your phone, open the Play Store app: tap your photo at the top right, then Payments & subscriptions.",
  },
};

export const storeTexts = (store: AppStore, lang: Lang): StoreTexts => (lang === "en" ? { ...APP_STORES[store], ...IN_ENGLISH[store] } : APP_STORES[store]);
