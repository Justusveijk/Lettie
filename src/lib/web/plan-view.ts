import { cache } from "react";
import { formatDate } from "../i18n";
import { entitlement, monthSummary, type Entitlement, type MonthSummary } from "../plan";
import type { User } from "../types";
import { getWebDeps } from "./deps";

export interface PlanView extends Entitlement {
  /** "vrijdag 1 januari": when the free questions come back. */
  resetsOnText: string;
  month: MonthSummary;
}

/** What this person may use now, and what Lettie did for them this month (for upgrade cards). */
export const planView = cache(async (user: User): Promise<PlanView> => {
  const deps = getWebDeps();
  const now = deps.now?.() ?? new Date();
  const [ent, month] = await Promise.all([entitlement(deps.store, user, now), monthSummary(deps.store, user.id, now)]);
  return { ...ent, month, resetsOnText: formatDate(ent.resetsOn, "nl") };
});

/** "3 brieven uitgelegd, 1 verdacht bericht gecheckt en 2 winkels gecheckt", or "" when nothing yet. */
export function helpedText(m: MonthSummary): string {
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
