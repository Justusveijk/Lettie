import { randomUUID } from "node:crypto";
import { config } from "../config";
import type { Check, User } from "../types";
import type { WebDeps } from "./deps";

/**
 * "Dit antwoord klopt niet": kept for 90 days and mailed to the people behind Lettie, with only what
 * was typed and the kind of question. One of the two is enough: true when the report is not lost.
 */
export async function reportAnswer(deps: Pick<WebDeps, "store" | "email" | "log" | "now">, user: User, check: Check, what: string): Promise<boolean> {
  const createdAt = (deps.now?.() ?? new Date()).toISOString();
  const kept = deps.store.createReport({ id: randomUUID(), userId: user.id, checkId: check.id, kind: check.kind, what, createdAt });
  const mailed = deps.email.send({
    to: config.supportEmail,
    ...(user.email && { replyTo: user.email }),
    subject: "Melding over een antwoord",
    text: `${what}\n\nSoort: ${check.kind}\nAntwoord: ${check.id} (${check.createdAt})\nVan: ${user.email ?? "geen e-mailadres"}`,
    plain: true,
  });
  const [keep, mail] = await Promise.allSettled([kept, mailed]);
  if (keep.status === "rejected") deps.log?.("report_not_kept", { error: String(keep.reason).slice(0, 120) });
  if (mail.status === "rejected") deps.log?.("email_failed", { what: "report", error: String(mail.reason).slice(0, 120) });
  return keep.status === "fulfilled" || mail.status === "fulfilled";
}
