import { config } from "../config";
import { forPerson } from "../address";
import { reminderTime } from "../engine";
import { formatDate } from "../i18n";
import { zoneOf } from "../countries";
import { sayIn } from "../lang";
import { claimFeature, isPaying } from "../plan";
import { newId, redact } from "../privacy";
import { addDays, atLocalHour, isIsoDate, todayIn } from "../time";
import type { Reminder, User } from "../types";
import type { WebDeps } from "./deps";
import type { EmailMessage } from "./email";

const DAY_MS = 24 * 3600 * 1000;

/** Reminders made in the web app: from a letter's deadline, or typed in by the user. */

export type ReminderResult =
  | { ok: true; reminder: Reminder; taste: boolean }
  | { ok: false; reason: "not_found" | "past" | "invalid" | "exists" | "paywall" };

/** Reminders are paid, with one free try per person (shared with WhatsApp). Claimed only once all else is fine. */
async function claimReminder(deps: WebDeps, user: User) {
  const family = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  return claimFeature(deps.store, user, "reminder", isPaying(family, deps.now?.()));
}

export async function remindFromCheck(deps: WebDeps, user: User, checkId: string): Promise<ReminderResult> {
  const check = await deps.store.getCheck(checkId);
  if (!check || check.userId !== user.id || !check.deadline) return { ok: false, reason: "not_found" };
  const now = deps.now?.() ?? new Date();
  const existing = await deps.store.listReminders(user.id);
  if (existing.some((r) => r.checkId === check.id)) return { ok: false, reason: "exists" };
  const due = reminderTime(check.deadline, now, zoneOf(user));
  if (!due) return { ok: false, reason: "past" };
  const use = await claimReminder(deps, user);
  if (use === "no") return { ok: false, reason: "paywall" };
  const reminder = await deps.store.createReminder({
    id: newId(),
    userId: user.id,
    checkId: check.id,
    dueAt: due.toISOString(),
    what: check.deadlineWhat ?? check.summary,
    deadline: check.deadline,
    sentAt: null,
    createdAt: now.toISOString(),
    channel: "web",
    doneAt: null,
  });
  deps.log?.("web_reminder_set", { source: "letter", taste: use === "taste" });
  return { ok: true, reminder, taste: use === "taste" };
}

/** `daysBefore`: 0 = on the day itself. */
export async function addOwnReminder(
  deps: WebDeps,
  user: User,
  input: { what: string; date: string; daysBefore: number },
): Promise<ReminderResult> {
  const what = redact(input.what.trim()).slice(0, 120);
  if (!what || !isIsoDate(input.date)) return { ok: false, reason: "invalid" };
  const now = deps.now?.() ?? new Date();
  const today = todayIn(now, zoneOf(user));
  if (input.date < today) return { ok: false, reason: "past" };
  const days = [0, 1, 3, 7].includes(input.daysBefore) ? input.daysBefore : 1;
  let due = atLocalHour(addDays(input.date, -days), config.reminderHour, zoneOf(user));
  if (due < now) due = new Date(now.getTime() + 5 * 60 * 1000); // too late for the ideal moment: soon
  const use = await claimReminder(deps, user);
  if (use === "no") return { ok: false, reason: "paywall" };
  const reminder = await deps.store.createReminder({
    id: newId(),
    userId: user.id,
    checkId: null,
    dueAt: due.toISOString(),
    what,
    deadline: input.date,
    sentAt: null,
    createdAt: now.toISOString(),
    channel: "web",
    doneAt: null,
  });
  deps.log?.("web_reminder_set", { source: "own", taste: use === "taste" });
  return { ok: true, reminder, taste: use === "taste" };
}

async function ownReminder(deps: WebDeps, user: User, id: string) {
  const r = await deps.store.getReminder(id);
  return r && r.userId === user.id ? r : null;
}

export async function setReminderDone(deps: WebDeps, user: User, id: string, done: boolean) {
  const r = await ownReminder(deps, user, id);
  if (!r) return false;
  await deps.store.updateReminder(id, { doneAt: done ? (deps.now?.() ?? new Date()).toISOString() : null });
  return true;
}

export async function deleteReminder(deps: WebDeps, user: User, id: string) {
  const r = await ownReminder(deps, user, id);
  if (!r) return false;
  await deps.store.deleteReminder(id);
  return true;
}

/**
 * What a reminder says when it goes off at `at`, in the mail and on the phone: first what to do, then
 * when ("Morgen, maandag 28 december"), in the language of `reader`.
 */
export function reminderText(r: Pick<Reminder, "what" | "deadline">, at: Date, reader?: Pick<User, "lang" | "timezone"> | null): { title: string; body: string } {
  const what = r.what.replace(/\s+/g, " ").trim();
  const say = sayIn(reader?.lang);
  const days = Math.round((Date.parse(r.deadline) - Date.parse(todayIn(at, zoneOf(reader)))) / DAY_MS);
  const soon = days === 0 ? say("Vandaag, ", "Today, ") : days === 1 ? say("Morgen, ", "Tomorrow, ") : days > 1 ? say(`Over ${days} dagen, `, `In ${days} days, `) : "";
  return { title: what.charAt(0).toUpperCase() + what.slice(1), body: soon + formatDate(r.deadline, reader?.lang ?? "nl") };
}

/**
 * Sends web reminders that are due, by email. People without email (a parent set up by family)
 * see them in the app; family members who may see them get the email instead.
 */
export async function sendWebReminders(deps: WebDeps): Promise<number> {
  const now = deps.now?.() ?? new Date();
  const due = await deps.store.dueWebReminders(now, 200);
  let sent = 0;
  const mail = async (msg: EmailMessage) => {
    try {
      await deps.email.send(msg);
      sent++;
      return true;
    } catch (err) {
      deps.log?.("email_failed", { what: "reminder", error: String(err).slice(0, 120) });
      return false;
    }
  };
  for (const r of due) {
    const user = await deps.store.getUser(r.userId);
    if (user && !user.remindersOff) {
      const { title, body } = reminderText(r, now, user);
      const card = `${title}\n${body}`;
      if (user.email) {
        const say = sayIn(user.lang);
        const hello = `${say("Hallo", "Hello")}${user.name ? ` ${user.name}` : ""}`;
        const button = { label: say(forPerson(user.addressForm, "Uw herinneringen"), "Your reminders"), url: `${config.baseUrl}/app/herinneringen` };
        const ok = await mail({
          to: user.email,
          subject: `${say("Herinnering", "Reminder")}: ${r.what}`,
          text: `${hello},\n\n${say(forPerson(user.addressForm, "U vroeg Lettie om u te herinneren"), "You asked Lettie to remind you")}:\n\n${card}\n\n${button.label}: ${button.url}\n\n${say("Groet", "Kind regards")},\nLettie`,
          ...(user.lang === "en" && { lang: "en" as const }),
          card,
          button,
        });
        // Not marked as sent, so the next run tries again. After a day that has no use any more.
        if (!ok && now.getTime() - new Date(r.dueAt).getTime() < DAY_MS) continue;
      }
      if (user.shareWithFamily && user.familyId) {
        const family = await deps.store.usersInFamily(user.familyId);
        for (const helper of family) {
          if (helper.id === user.id || !helper.email || helper.remindersOff) continue;
          const say = sayIn(helper.lang);
          const who = user.name ?? say(forPerson(helper.addressForm, "Uw familielid"), "Your family member");
          const theirs = reminderText(r, now, helper);
          const helperCard = `${theirs.title}\n${theirs.body}`;
          const button = { label: say("Bekijk in Lettie", "See it in Lettie"), url: `${config.baseUrl}/app/familie` };
          await mail({
            to: helper.email,
            subject: `${who}: ${r.what}`,
            text: `${say("Hallo", "Hello")}${helper.name ? ` ${helper.name}` : ""},\n\n${who} ${say("heeft een herinnering van Lettie", "has a reminder from Lettie")}:\n\n${helperCard}\n\n${say("Misschien fijn om even te helpen.", "You may want to lend a hand.")}\n\n${button.label}: ${button.url}\n\n${say("Groet", "Kind regards")},\nLettie`,
            ...(helper.lang === "en" && { lang: "en" as const }),
            card: helperCard,
            button,
          });
        }
      }
    }
    await deps.store.markReminderSent(r.id, now);
  }
  return sent;
}

/** People who turned "keep answers" off: answers stay readable for a day, then only the summary remains. */
export const ANSWER_GRACE_HOURS = 24;

export async function forgetOldAnswers(deps: WebDeps): Promise<number> {
  const now = deps.now?.() ?? new Date();
  return deps.store.forgetAnswers(new Date(now.getTime() - ANSWER_GRACE_HOURS * 3600 * 1000));
}
