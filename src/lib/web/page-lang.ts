import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import type { Lang } from "../config";
import { langFromBrowser, sayIn } from "../lang";
import { currentUser } from "./session";

export const LANG_COOKIE = "lettie_lang";

/** The language of an app page: what this person chose, on this phone if nobody is signed in, or else the browser's. */
export async function pageLang(): Promise<Lang> {
  const user = await currentUser();
  if (user) return user.lang;
  return (await chosenLang()) ?? langFromBrowser((await headers()).get("accept-language"));
}

/** The language someone picked on this phone, if they did. */
export async function chosenLang(): Promise<Lang | null> {
  const chosen = (await cookies()).get(LANG_COOKIE)?.value;
  return chosen === "nl" || chosen === "en" ? chosen : null;
}

/** Remembered on this phone, so the sign-in page has the right language too. */
export async function rememberLang(lang: Lang) {
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 365 * 24 * 3600 });
}

/** The page's name in the browser tab. */
export const titled = (nl: string, en: string) => async (): Promise<Metadata> => ({ title: sayIn(await pageLang())(nl, en) });
