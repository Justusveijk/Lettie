import { formatDate } from "@/lib/i18n";
import { addDays, todayIn } from "@/lib/time";
import type { Check } from "@/lib/types";

/** "vandaag", "morgen", "over 3 dagen", "nog 2 weken"... with the full date for clarity. */
export function whenText(deadline: string, now = new Date()): { label: string; urgent: boolean; past: boolean } {
  const today = todayIn(now);
  const days = Math.round((Date.parse(`${deadline}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  const full = formatDate(deadline, "nl");
  if (days < 0) return { label: `${full} (voorbij)`, urgent: false, past: true };
  if (days === 0) return { label: `vandaag, ${full}`, urgent: true, past: false };
  if (days === 1) return { label: `morgen, ${full}`, urgent: true, past: false };
  if (days <= 14) return { label: `over ${days} dagen, ${full}`, urgent: days <= 3, past: false };
  return { label: full, urgent: false, past: false };
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("nl-NL", { day: "numeric", month: "long", timeZone: "Europe/Amsterdam" });
}

export function kindLabel(c: Pick<Check, "kind" | "verdict">): string {
  if (c.kind === "shop_check") return "Winkel of aanbieding";
  if (c.kind === "scam_check") {
    return c.verdict === "scam_signs" ? "Oplichting" : c.verdict === "no_warning_signs" ? "Geen waarschuwingstekens" : "Voorzichtig";
  }
  const labels: Partial<Record<Check["kind"], string>> = {
    letter: "Brief",
    question: "Vraag",
    reply_writing: "Antwoord geschreven",
    bill_check: "Vaste lasten",
    receipt: "Bon of garantie",
    tech_help: "Hulp met techniek",
  };
  return labels[c.kind] ?? "Overig";
}

export const shopVerdictText = {
  scam_signs: "Niet bestellen: tekenen van een nepwinkel",
  be_careful: "Wees voorzichtig met deze winkel",
  no_warning_signs: "Geen waarschuwingstekens gevonden",
} as const;

export function verdictFor(c: Pick<Check, "kind" | "verdict">): string | null {
  if (!c.verdict) return null;
  return c.kind === "shop_check" ? shopVerdictText[c.verdict] : verdictText[c.verdict];
}

export const verdictText = {
  scam_signs: "Tekenen van oplichting gevonden",
  be_careful: "Wees voorzichtig",
  no_warning_signs: "Geen waarschuwingstekens gevonden",
} as const;

export function greeting(now = new Date()): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Amsterdam" }).format(now));
  return h < 12 ? "Goedemorgen" : h < 18 ? "Goedemiddag" : "Goedenavond";
}

export { addDays, todayIn };
