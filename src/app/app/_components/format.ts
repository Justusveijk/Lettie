import type { Lang } from "@/lib/config";
import { zoneOf } from "@/lib/countries";
import { formatDate } from "@/lib/i18n";
import { sayIn } from "@/lib/lang";
import { todayIn } from "@/lib/time";
import type { Check, User } from "@/lib/types";

/** Who reads it: their language, and which day it is where they are. */
type Reader = Pick<User, "lang" | "timezone">;

/** "vandaag", "morgen", "over 3 dagen", "nog 2 weken"... with the full date for clarity. */
export function whenText(deadline: string, reader: Reader, now = new Date()): { label: string; urgent: boolean; past: boolean } {
  const say = sayIn(reader.lang);
  const today = todayIn(now, zoneOf(reader));
  const days = Math.round((Date.parse(`${deadline}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  const full = formatDate(deadline, reader.lang);
  if (days < 0) return { label: `${full} (${say("voorbij", "past")})`, urgent: false, past: true };
  if (days === 0) return { label: `${say("vandaag", "today")}, ${full}`, urgent: true, past: false };
  if (days === 1) return { label: `${say("morgen", "tomorrow")}, ${full}`, urgent: true, past: false };
  if (days <= 14) return { label: `${say(`over ${days} dagen`, `in ${days} days`)}, ${full}`, urgent: days <= 3, past: false };
  return { label: full, urgent: false, past: false };
}

export function shortDate(iso: string, reader: Reader): string {
  return new Date(iso).toLocaleDateString(reader.lang === "en" ? "en-GB" : "nl-NL", { day: "numeric", month: "long", timeZone: zoneOf(reader) });
}

export function kindLabel(c: Pick<Check, "kind" | "verdict">, lang: Lang): string {
  const say = sayIn(lang);
  if (c.kind === "shop_check") return say("Winkel of aanbieding", "Shop or offer");
  if (c.kind === "scam_check") {
    return c.verdict === "scam_signs"
      ? say("Oplichting", "Scam")
      : c.verdict === "no_warning_signs"
        ? say("Geen waarschuwingstekens", "No warning signs")
        : say("Voorzichtig", "Careful");
  }
  const labels: Partial<Record<Check["kind"], string>> = {
    letter: say("Brief", "Letter"),
    question: say("Vraag", "Question"),
    reply_writing: say("Antwoord geschreven", "Letter written"),
    bill_check: say("Vaste lasten", "Regular bills"),
    receipt: say("Bon of garantie", "Receipt or warranty"),
    tech_help: say("Hulp met techniek", "Tech help"),
  };
  return labels[c.kind] ?? say("Overig", "Other");
}

export function verdictFor(c: Pick<Check, "kind" | "verdict">, lang: Lang): string | null {
  const say = sayIn(lang);
  const shop = c.kind === "shop_check";
  switch (c.verdict) {
    case "scam_signs":
      return shop
        ? say("Niet bestellen: tekenen van een nepwinkel", "Don’t order: signs of a fake shop")
        : say("Tekenen van oplichting gevonden", "Scam signs found");
    case "be_careful":
      return shop ? say("Wees voorzichtig met deze winkel", "Be careful with this shop") : say("Wees voorzichtig", "Be careful");
    case "no_warning_signs":
      return say("Geen waarschuwingstekens gevonden", "No warning signs found");
    default:
      return null;
  }
}
