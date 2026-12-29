import { cache } from "react";
import { helpedLine } from "../i18n";
import { entitlement, monthSummary, type Entitlement, type MonthSummary } from "../plan";
import type { Lang } from "../config";
import type { User } from "../types";
import { getWebDeps } from "./deps";

export interface PlanView extends Entitlement {
  month: MonthSummary;
}

/** What this person may use now, and what Lettie did for them this month (for upgrade cards). */
export const planView = cache(async (user: User): Promise<PlanView> => {
  const deps = getWebDeps();
  const now = deps.now?.() ?? new Date();
  const [ent, month] = await Promise.all([entitlement(deps.store, user), monthSummary(deps.store, user.id, now)]);
  return { ...ent, month };
});

/** The counter in the top bar of the app. */
export interface Counter {
  unlimited: boolean;
  /** Free and bought questions together. */
  left: number;
}

export function counterOf(plan: Pick<Entitlement, "paying" | "freeLeft" | "creditsLeft">): Counter {
  return { unlimited: plan.paying, left: plan.freeLeft + plan.creditsLeft };
}

/** Everything that can still be asked: free and bought questions together, and what that number is made of. */
export function questionsLeft(plan: Pick<Entitlement, "freeLeft" | "creditsLeft">, shared: boolean, lang: Lang = "nl"): { total: number; label: string; made: string } {
  const { freeLeft: free, creditsLeft: bought } = plan;
  const total = free + bought;
  const one = total === 1;
  const say = (nl: string, en: string) => (lang === "en" ? en : nl);
  const kind = bought === 0 ? say("gratis ", "free ") : free === 0 ? say("losse ", "single ") : "";
  return {
    total,
    label: say(`${kind}${one ? "vraag" : "vragen"}`, `${kind}${one ? "question" : "questions"}`) + (shared ? say(", samen met uw gezin", ", shared with your family") : ""),
    made: free > 0 && bought > 0 ? say(`${free} gratis en ${bought} gekocht.`, `${free} free and ${bought} bought.`) : "",
  };
}

/** "3 brieven uitgelegd, 1 verdacht bericht gecheckt en 2 winkels gecheckt", or "" when nothing yet. */
export function helpedText(m: MonthSummary, lang: Lang = "nl"): string {
  if (lang === "en") return helpedLine(m, "en");
  const parts = [
    m.letters && `${m.letters} ${m.letters === 1 ? "brief" : "brieven"} uitgelegd`,
    m.scams && `${m.scams} verdacht${m.scams === 1 ? " bericht" : "e berichten"} gecheckt`,
    m.shops && `${m.shops} ${m.shops === 1 ? "winkel" : "winkels"} gecheckt`,
    m.replies && `${m.replies} ${m.replies === 1 ? "brief" : "brieven"} geschreven`,
    m.bills && `${m.bills === 1 ? "uw vaste lasten" : `${m.bills} keer uw vaste lasten`} nagekeken`,
    m.receipts && `${m.receipts} ${m.receipts === 1 ? "bon" : "bonnen"} bewaard`,
    m.tech && `${m.tech} keer geholpen met techniek`,
    m.questions && `${m.questions} ${m.questions === 1 ? "vraag" : "vragen"} beantwoord`,
  ].filter(Boolean) as string[];
  if (!parts.length) return "";
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} en ${parts.at(-1)}` : parts[0];
}
