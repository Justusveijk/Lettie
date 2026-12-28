import type { AddressForm } from "./address";
import type { Lang } from "./config";
import type { User } from "./types";

/**
 * The app's screens in Dutch and English. Both texts sit next to each other where they are used:
 * say("Familie", "Family"). Dutch is written with "u"; address.ts makes the "je" version.
 */
export type Say = <T>(nl: T, en: T) => T;

const inDutch: Say = (nl) => nl;
const inEnglish: Say = (_nl, en) => en;
export const sayIn = (lang: Lang | null | undefined): Say => (lang === "en" ? inEnglish : inDutch);

/** "u" or "je" for `addressed`. English has one "you", so there the rules for "je" must stay away. */
export const formOf = (user: Pick<User, "lang" | "addressForm"> | null | undefined): AddressForm =>
  user?.lang === "en" ? "u" : (user?.addressForm ?? "u");

/** The first of Lettie's languages in what the browser asks for. Someone who reads neither gets English. */
export function langFromBrowser(acceptLanguage: string | null): Lang {
  if (!acceptLanguage) return "nl";
  const wanted = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(/;\s*q=/);
      return { lang: tag.slice(0, 2).toLowerCase(), q: q === undefined ? 1 : Number(q) || 0 };
    })
    .sort((a, b) => b.q - a.q);
  return wanted.find((w) => w.lang === "nl" || w.lang === "en")?.lang === "nl" ? "nl" : "en";
}

/** Where the terms and the privacy page are in this language. */
export const legalPages = (lang: Lang | null | undefined) =>
  lang === "en" ? { terms: "/en/terms", privacy: "/en/privacy" } : { terms: "/voorwaarden", privacy: "/privacy" };

/** The welcome screen still has a question: "u" or "je" in Dutch, and in English where someone lives. */
export const mustBegin = (user: Pick<User, "lang" | "addressForm" | "country">): boolean =>
  user.lang === "en" ? !user.country : !user.addressForm;
