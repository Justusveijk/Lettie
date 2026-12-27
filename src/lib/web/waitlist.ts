import type { Lang } from "../config";
import { LIMITS, withinLimit } from "../limits";
import { normalizeEmail } from "./accounts";
import type { WebDeps } from "./deps";

export type WaitlistResult = "ok" | "invalid" | "rate" | "failed";

/**
 * Puts someone on the waiting list. No mail goes out here, so the form can't be used to mail strangers.
 * An address that is already on the list gets the same "ok": the page never tells who signed up.
 */
export async function joinWaitlist(
  deps: Pick<WebDeps, "store" | "log" | "now">,
  form: { email: string; name: string; lang: Lang; trap: string },
  ipKey: string,
): Promise<WaitlistResult> {
  // A field people can't see: only bots fill it in.
  if (form.trap) return "ok";
  const email = normalizeEmail(form.email);
  if (!email) return "invalid";
  const { window, limit } = LIMITS.waitlistPerIpPerHour;
  try {
    if (!(await withinLimit(deps.store, `waitlist:${ipKey}`, window, limit))) return "rate";
    const name = form.name.replace(/\s+/g, " ").trim().slice(0, 60) || null;
    await deps.store.joinWaitlist({ email, name, lang: form.lang, createdAt: (deps.now?.() ?? new Date()).toISOString() });
    return "ok";
  } catch (err) {
    deps.log?.("waitlist_failed", { error: String(err).slice(0, 120) });
    return "failed";
  }
}
