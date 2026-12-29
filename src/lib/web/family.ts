import { config, type Lang } from "../config";
import { hasEnded } from "../plan";
import { seatsFor } from "../seats";
import { maySignInFor } from "./accounts";
import type { Check, Family, Reminder, User } from "../types";
import type { WebDeps } from "./deps";

/**
 * The family page. Members see each other's names. A member's reminders and scam warnings are
 * visible only if that member turned on sharing. Letters and answers are never shown to others.
 */
export interface MemberView {
  id: string;
  label: string;
  isMe: boolean;
  viaWhatsApp: boolean;
  managedByFamily: boolean;
  /** I may make a new sign-in link for this member. */
  canRelink: boolean;
  sharing: boolean;
  reminders: Reminder[];
  warnings: Check[];
}

export function memberLabel(u: User, lang: Lang = "nl"): string {
  if (u.name) return u.name;
  if (u.email) return u.email.split("@")[0];
  if (u.phone) return `WhatsApp …${u.phone.slice(-3)}`;
  return lang === "en" ? "Family member" : "Familielid";
}

const WARNING_DAYS = 30;

export async function familyOverview(deps: WebDeps, me: User): Promise<{ family: Family | null; members: MemberView[]; seats: number }> {
  if (!me.familyId) return { family: null, members: [], seats: config.familySeats };
  const family = await deps.store.getFamily(me.familyId);
  if (!family || hasEnded(family, deps.now?.())) return { family: null, members: [], seats: config.familySeats };
  const users = await deps.store.usersInFamily(family.id);
  const since = new Date((deps.now?.() ?? new Date()).getTime() - WARNING_DAYS * 24 * 3600 * 1000).toISOString();
  const members: MemberView[] = [];
  for (const u of users) {
    const isMe = u.id === me.id;
    const visible = !isMe && !!u.shareWithFamily;
    const reminders = visible ? (await deps.store.listReminders(u.id)).slice(0, 5) : [];
    const warnings = visible
      ? (await deps.store.listChecks(u.id, 30)).filter(
          (c) => (c.kind === "scam_check" || c.kind === "shop_check") && c.verdict !== "no_warning_signs" && c.createdAt >= since,
        )
      : [];
    members.push({
      id: u.id,
      label: memberLabel(u, me.lang),
      isMe,
      viaWhatsApp: !!u.phone,
      managedByFamily: !!u.managedByFamily,
      canRelink: maySignInFor(me, u),
      sharing: !!u.shareWithFamily,
      reminders,
      warnings: warnings.slice(0, 5),
    });
  }
  members.sort((a, b) => Number(b.isMe) - Number(a.isMe));
  return { family, members, seats: seatsFor(family) };
}
