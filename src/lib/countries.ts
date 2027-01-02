import type { AddressForm } from "./address";
import { config, type Lang } from "./config";
import { t } from "./i18n";
import type { User } from "./types";

/** Where someone lives decides which help Lettie points to: the police, the bank's rules, the offices in letters. */

const CODES =
  "AD AE AF AG AI AL AM AO AR AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BQ BR BS BT BW BZ CA CD CF CG CH CI CL CM CO CR CV CW CY CZ DE DJ DK DM DO DZ EC EE EG ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IS IT JM JO JP KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PS PT PW PY QA RO RS RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SX SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VN VU WS XK YE ZA ZM ZW".split(" ");
/** Shown first in the list. */
const NEAR: Record<Lang, string[]> = { nl: ["NL", "BE"], en: ["NL", "GB", "IE", "US", "CA", "AU", "NZ", "BE"] };

export const isCountry = (code: unknown): code is string => typeof code === "string" && CODES.includes(code);

export function countryName(code: string, lang: Lang): string {
  return new Intl.DisplayNames([lang === "nl" ? "nl" : "en-GB"], { type: "region" }).of(code) ?? code;
}

export function countryList(lang: Lang): { near: { code: string; name: string }[]; all: { code: string; name: string }[] } {
  const named = (codes: string[]) => codes.map((code) => ({ code, name: countryName(code, lang) }));
  return { near: named(NEAR[lang]), all: named(CODES).sort((a, b) => a.name.localeCompare(b.name, lang)) };
}

/** Everyone from before Lettie asked signed up for the Dutch app. */
export function countryOf(user: Pick<User, "country" | "phone">): string {
  return user.country ?? (user.phone.startsWith("32") ? "BE" : "NL");
}

export const zoneOf = (user: Pick<User, "timezone"> | null | undefined): string => user?.timezone ?? config.timezone;

export function isTimeZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || !zone || zone.length > 60) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Step 4 and 5 of the help after a scam. Only numbers and sites checked in December 2026; the rest get general words. */
const REPORT: Record<string, Record<Lang, string[]>> = {
  GB: {
    en: ["Report it to Report Fraud, at reportfraud.police.uk or 0300 123 2040. In Scotland, call the police on 101. Keep screenshots of the messages."],
    nl: ["Meld het bij Report Fraud, via reportfraud.police.uk of 0300 123 2040. In Schotland belt u de politie op 101. Bewaar screenshots van de berichten."],
  },
  IE: {
    en: ["Report it to your local Garda station. Keep screenshots of the messages."],
    nl: ["Meld het bij het politiebureau (Garda) in uw buurt. Bewaar screenshots van de berichten."],
  },
  US: {
    en: ["Report it at reportfraud.ftc.gov and to your local police. Keep screenshots of the messages.", "Did you give your Social Security number? Go to identitytheft.gov for the next steps."],
    nl: ["Meld het via reportfraud.ftc.gov en bij de politie in uw buurt. Bewaar screenshots van de berichten.", "Heeft u uw Social Security-nummer gegeven? Op identitytheft.gov staat wat u dan moet doen."],
  },
  CA: {
    en: ["Report it to your local police, and to the Canadian Anti-Fraud Centre on 1-888-495-8501. Keep screenshots of the messages."],
    nl: ["Meld het bij de politie in uw buurt en bij het Canadian Anti-Fraud Centre, op 1-888-495-8501. Bewaar screenshots van de berichten."],
  },
  AU: {
    en: ["Report it at cyber.gov.au and scamwatch.gov.au. Keep screenshots of the messages.", "Call IDCARE on 1800 595 160. They help people after a scam, for free."],
    nl: ["Meld het via cyber.gov.au en scamwatch.gov.au. Bewaar screenshots van de berichten.", "Bel IDCARE op 1800 595 160. Zij helpen mensen na oplichting, gratis."],
  },
  NZ: {
    en: ["Report it to the police on 105, or at 105.police.govt.nz. Keep screenshots of the messages."],
    nl: ["Meld het bij de politie op 105, of via 105.police.govt.nz. Bewaar screenshots van de berichten."],
  },
};
const ELSEWHERE: Record<Lang, string[]> = {
  en: ["Report it to the police where you live. Look up the number yourself, never use one from the message. Keep screenshots of the messages."],
  nl: ["Meld het bij de politie in uw land. Zoek het nummer zelf op, gebruik nooit een nummer uit het bericht. Bewaar screenshots van de berichten."],
};

/** What to do right after a scam, with the police and helplines of this person's own country. */
export function aftermathFor(country: string, lang: Lang, form?: AddressForm | null): string {
  const m = t(lang, form);
  if (country === "NL") return m.aftermath;
  if (country === "BE") return m.aftermathBe;
  // The first three steps are the same everywhere.
  return m.aftermathAbroad((REPORT[country] ?? ELSEWHERE)[lang].map((step, i) => `${i + 4}. ${step}`).join("\n"));
}

const REPORT_NEAR: Record<string, Record<Lang, string>> = {
  NL: { nl: "Meld het bij de Fraudehelpdesk (fraudehelpdesk.nl of 088 786 73 72).", en: "Report it to the Fraudehelpdesk (fraudehelpdesk.nl or 088 786 73 72)." },
  BE: { nl: "Meld het bij de lokale politie. Stuur verdachte berichten door naar verdacht@safeonweb.be.", en: "Report it to the local police. Forward suspicious messages to suspicious@safeonweb.be." },
};

/** The steps for someone whose own WhatsApp was taken over. */
export function whatsappHelpFor(country: string, lang: Lang, form?: AddressForm | null): string {
  return t(lang, form).whatsappHacked(REPORT_NEAR[country]?.[lang] ?? (REPORT[country] ?? ELSEWHERE)[lang][0]);
}

/** The help Lettie gives at once, free and without the AI. The bank comes first when money is gone. */
export function urgentHelpFor(need: "scam" | "whatsapp" | "both", country: string, lang: Lang, form?: AddressForm | null): string {
  if (need === "whatsapp") return whatsappHelpFor(country, lang, form);
  if (need === "scam") return aftermathFor(country, lang, form);
  return `${aftermathFor(country, lang, form)}\n\n${t(lang, form).whatsappToo}\n\n${whatsappHelpFor(country, lang, form)}`;
}
