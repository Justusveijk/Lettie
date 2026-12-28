import { config, type Lang } from "../config";
import { hashKey, LIMITS, withinLimit } from "../limits";
import { normalizeEmail } from "./accounts";
import type { WebDeps } from "./deps";
import type { EmailMessage } from "./email";

/** "ok": on the list, with a confirmation by mail. "saved": on the list, but that mail could not go out. */
export type WaitlistResult = "ok" | "saved" | "invalid" | "rate" | "failed";

type Deps = Pick<WebDeps, "store" | "email" | "log" | "now">;

/**
 * Puts someone on the waiting list and mails them that it worked.
 * An address that is already on the list gets the same answer: the page never tells who signed up.
 */
export async function joinWaitlist(
  deps: Deps,
  form: { email: string; name: string; lang: Lang; trap: string },
  ipKey: string,
): Promise<WaitlistResult> {
  // A field people can't see: only bots fill it in.
  if (form.trap) return "ok";
  const email = normalizeEmail(form.email);
  if (!email) return "invalid";
  const { window, limit } = LIMITS.waitlistPerIpPerHour;
  const now = deps.now?.() ?? new Date();
  try {
    if (!(await withinLimit(deps.store, `waitlist:${ipKey}`, window, limit))) return "rate";
    const name = form.name.replace(/\s+/g, " ").trim().slice(0, 60) || null;
    await deps.store.joinWaitlist({ email, name, lang: form.lang, createdAt: now.toISOString() });
  } catch (err) {
    deps.log?.("waitlist_failed", { error: String(err).slice(0, 120) });
    return "failed";
  }
  return (await confirm(deps, email, form.lang, now)) ? "ok" : "saved";
}

/** False when no mail went out. The person is on the list either way. */
async function confirm(deps: Deps, email: string, lang: Lang, now: Date): Promise<boolean> {
  const perMail = LIMITS.waitlistMailsPerEmailPerDay;
  const total = LIMITS.waitlistMailsPerDay;
  const mailKey = `waitlist-mail:${hashKey(email)}`;
  const totalKey = `waitlist-mails:${now.toISOString().slice(0, 10)}`;
  const claimed: string[] = [];
  try {
    // Already mailed today: that mail is in their inbox.
    if (!(await withinLimit(deps.store, mailKey, perMail.window, perMail.limit))) return true;
    claimed.push(mailKey);
    if (!(await withinLimit(deps.store, totalKey, total.window, total.limit))) {
      deps.log?.("alert_waitlist_mail_cap", { cap: total.limit });
      await deps.store.refundLimit(mailKey);
      return false;
    }
    claimed.push(totalKey);
    await deps.email.send(confirmation(email, lang));
    return true;
  } catch (err) {
    deps.log?.("email_failed", { what: "waitlist", error: String(err).slice(0, 120) });
    // A mail that didn't go out counts for neither limit.
    for (const key of claimed) await deps.store.refundLimit(key).catch(() => {});
    return false;
  }
}

/** Never the name from the form: anyone can type any words there, next to someone else's address. */
function confirmation(to: string, lang: Lang): EmailMessage {
  const replyTo = config.supportEmail;
  return lang === "en"
    ? {
        to,
        replyTo,
        lang: "en",
        subject: "You're on Lettie's waiting list",
        text: "Hello,\n\nYou're on the list.\n\nLettie is coming in January. You'll get one more email from us when Lettie is here. After that we delete your details. There's nothing else to do.\n\nDidn't sign up, or changed your mind? Reply to this email and we'll take you off the list.\n\nKind regards,\nLettie",
        card: "You're on the list.",
      }
    : {
        to,
        replyTo,
        subject: "U staat op de wachtlijst van Lettie",
        text: "Hallo,\n\nU staat op de lijst.\n\nLettie komt in januari. U krijgt nog één mail van ons, als Lettie er is. Daarna wissen we uw gegevens. U hoeft verder niets te doen.\n\nHeeft u zich niet aangemeld, of wilt u er toch af? Antwoord op deze mail, dan halen we u van de lijst.\n\nGroet,\nLettie",
        card: "U staat op de lijst.",
      };
}
