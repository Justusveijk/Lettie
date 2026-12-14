import { AnalyzeError, isSupportedImage, MAX_PAGES, type Analysis, type AnalysisInput, type AnalysisPage } from "../ai/analyzer";
import { config } from "../config";
import { safeReply } from "../ai/guard";
import { claimAiBudget, claimFreeCheck, withinLimit } from "../limits";
import { t } from "../i18n";
import { entitlement, isPaying as familyPays, isScamAftermath, shopAnswer } from "../plan";
import { newId, redact } from "../privacy";
import { isIsoDate, todayIn } from "../time";
import type { Check, ThreadTurn, User } from "../types";
import type { WebDeps } from "./deps";

/**
 * Asking Lettie from the web app: the same AI, the same free-check counter and paywall as
 * WhatsApp, but the answer is kept (masked) so it can be re-read and asked about.
 */

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // Vercel's request limit is 4.5 MB; the browser shrinks photos first
export const MAX_FOLLOW_UPS = 6;

export interface Upload {
  data: Buffer;
  mimeType: string;
}

export type AskResult =
  | { status: "ok"; check: Check }
  | { status: "paywall" }
  | { status: "busy"; reason: "too_many_today" | "service_busy" }
  | { status: "invalid"; reason: "empty" | "too_big" | "file_type" | "too_long" | "too_many" }
  | { status: "error" };

export async function isPaying(deps: WebDeps, user: User): Promise<boolean> {
  if (!user.familyId) return false;
  return familyPays(await deps.store.getFamily(user.familyId));
}

function toPage(file: Upload): AnalysisPage | null {
  const mime = file.mimeType.split(";")[0].trim();
  if (mime === "application/pdf") return { type: "pdf", data: file.data };
  if (isSupportedImage(mime)) return { type: "image", data: file.data, mimeType: mime };
  return null;
}

function toInput(text: string, files: Upload[]): AnalysisInput | { invalid: "file_type" } {
  if (files.length === 0) return { type: "text", text };
  const pages = files.map(toPage);
  if (pages.some((p) => !p)) return { invalid: "file_type" };
  const caption = text || undefined;
  const ok = pages as AnalysisPage[];
  if (ok.length === 1) return ok[0].type === "pdf" ? { type: "pdf", data: ok[0].data, caption } : { ...ok[0], caption };
  return { type: "pages", pages: ok, caption };
}

/** Free questions left this month (from the monthly ledger, so it resets on the 1st). */
export async function freeLeft(deps: WebDeps, user: User, now = deps.now?.() ?? new Date()): Promise<number> {
  return (await entitlement(deps.store, user, now)).freeLeftThisMonth;
}

/** `files`: one photo or PDF, or up to MAX_PAGES pages of the same letter. */
export async function askLettie(
  deps: WebDeps,
  user: User,
  rawText: string,
  upload: Upload | Upload[] | null,
  opts: { ipKey?: string } = {},
): Promise<AskResult> {
  const files = upload ? (Array.isArray(upload) ? upload : [upload]) : [];
  const text = rawText.trim();
  if (!text && files.length === 0) return { status: "invalid", reason: "empty" };
  if (text.length > 4000) return { status: "invalid", reason: "too_long" };
  if (files.length > MAX_PAGES) return { status: "invalid", reason: "too_many" };
  if (files.reduce((n, f) => n + f.data.length, 0) > MAX_UPLOAD_BYTES) return { status: "invalid", reason: "too_big" };

  const input = toInput(text, files);
  if ("invalid" in input) return { status: "invalid", reason: input.invalid };

  const now = deps.now?.() ?? new Date();
  // Already scammed? Help is always free, also past the monthly limit, and needs no AI (same as WhatsApp).
  if (text && isScamAftermath(text)) {
    // The steps are always the same: reuse today's answer rather than store a new one each time.
    const summary = user.lang === "en" ? "Help after a scam" : "Hulp na oplichting";
    const recent = (await deps.store.listChecks(user.id, 20)).find(
      (c) => c.summary === summary && c.channel === "web" && now.getTime() - new Date(c.createdAt).getTime() < 24 * 3600 * 1000,
    );
    if (recent) return { status: "ok", check: recent };
    const check = await deps.store.createCheck({
      id: newId(),
      userId: user.id,
      kind: "question",
      verdict: null,
      summary,
      deadline: null,
      deadlineWhat: null,
      createdAt: now.toISOString(),
      channel: "web",
      reply: t(user.lang).aftermath,
      thread: [],
    });
    deps.log?.("aftermath_help", { channel: "web" });
    return { status: "ok", check };
  }

  const paying = await isPaying(deps, user);
  // Free checks: claimed up front (atomic), on a ledger that survives deleting the account,
  // and capped per network address so new email addresses don't mean endless free checks.
  let freeKey: string | null = null;
  let freeCount = 0;
  if (!paying) {
    const gate = await claimFreeCheck(deps.store, user, now);
    if (!gate.allowed) {
      if (user.freeUsed < config.freeChecks) await deps.store.updateUser(user.id, { freeUsed: config.freeChecks });
      return { status: "paywall" };
    }
    freeKey = gate.key;
    freeCount = gate.count;
    if (opts.ipKey && !(await withinLimit(deps.store, `free-ip:${opts.ipKey}`, 24 * 3600, config.freeWebChecksPerIpPerDay))) {
      await deps.store.refundLimit(freeKey);
      deps.log?.("security_rate_limited", { gate: "free_per_ip" });
      return { status: "paywall" };
    }
  }
  const refundFree = async () => {
    if (freeKey) await deps.store.refundLimit(freeKey);
  };
  const budget = await claimAiBudget(deps.store, user.id, deps.log);
  if (budget !== "ok") {
    await refundFree();
    return { status: "busy", reason: budget === "service_day" ? "service_busy" : "too_many_today" };
  }

  const today = todayIn(now);
  let analysis: Analysis;
  try {
    analysis = await deps.analyzer.analyze(input, { lang: user.lang, today });
  } catch (err) {
    deps.log?.("web_analyze_failed", { error: String(err).slice(0, 200), refused: err instanceof AnalyzeError });
    await refundFree();
    return { status: "error" };
  }

  if (analysis.user_language !== "unknown" && analysis.user_language !== user.lang) {
    user = await deps.store.updateUser(user.id, { lang: analysis.user_language });
  }

  const deadline =
    analysis.kind === "letter" && analysis.deadline && isIsoDate(analysis.deadline.date) && analysis.deadline.date > today
      ? analysis.deadline
      : null;

  const verdict = analysis.kind === "scam_check" || analysis.kind === "shop_check" ? (analysis.verdict ?? "be_careful") : null;
  // Shop checks are paid, with one free try. A clear fake-shop warning is always given in full.
  let reply = safeReply(analysis.reply, verdict);
  if (analysis.kind === "shop_check" && verdict) {
    const mode = await shopAnswer(deps.store, user, paying, verdict);
    if (mode === "teaser") reply = t(user.lang).shopTeaser(`${config.baseUrl}/app/abonnement`);
    if (mode === "taste") reply += `\n\n${t(user.lang).shopTaste}`;
  }
  const check = await deps.store.createCheck({
    id: newId(),
    userId: user.id,
    kind: analysis.kind,
    verdict,
    summary: redact(analysis.summary).slice(0, 200),
    deadline: deadline?.date ?? null,
    deadlineWhat: deadline ? redact(deadline.what).slice(0, 120) : null,
    createdAt: now.toISOString(),
    channel: "web",
    reply,
    thread: [],
  });

  // Same rule as WhatsApp: unreadable photos ("other") are free.
  // user.freeUsed only mirrors the monthly ledger.
  if (!paying && analysis.kind !== "other") await deps.store.updateUser(user.id, { freeUsed: freeCount });
  else await refundFree();
  deps.log?.("web_check_answered", { kind: analysis.kind, verdict: check.verdict, deadline: !!deadline, pages: files.length });
  return { status: "ok", check };
}

function strictest(a: Check["verdict"], b: Check["verdict"]): Check["verdict"] {
  const rank = { scam_signs: 3, be_careful: 2, no_warning_signs: 1 } as const;
  return (a ? rank[a] : 0) >= (b ? rank[b] : 0) ? a : b;
}

export type FollowUpResult =
  | { status: "ok"; check: Check }
  | { status: "not_found" }
  | { status: "invalid"; reason: "empty" | "too_long" | "limit" }
  | { status: "busy"; reason: "too_many_today" | "service_busy" }
  | { status: "error" };

/**
 * A follow-up question about an earlier answer ("What if I can't pay on time?").
 * The photo is not kept, so Lettie answers from her earlier explanation. Follow-ups are free,
 * up to MAX_FOLLOW_UPS per check.
 */
export async function followUp(deps: WebDeps, user: User, checkId: string, rawQuestion: string): Promise<FollowUpResult> {
  const question = rawQuestion.trim();
  if (!question) return { status: "invalid", reason: "empty" };
  if (question.length > 1500) return { status: "invalid", reason: "too_long" };
  const check = await deps.store.getCheck(checkId);
  if (!check || check.userId !== user.id) return { status: "not_found" };
  const thread = check.thread ?? [];
  if (thread.filter((t) => t.role === "user").length >= MAX_FOLLOW_UPS) return { status: "invalid", reason: "limit" };

  const budget = await claimAiBudget(deps.store, user.id, deps.log);
  if (budget !== "ok") return { status: "busy", reason: budget === "service_day" ? "service_busy" : "too_many_today" };

  const history = thread.map((t) => `${t.role === "user" ? "Gebruiker" : "Lettie"}: ${t.text}`).join("\n");
  const text = [
    `Dit is een vervolgvraag over iets dat je eerder hebt uitgelegd. De foto of het bestand is niet bewaard; je eerdere uitleg wel.`,
    `Onderwerp: ${check.summary}${check.deadline ? ` (uiterste datum ${check.deadline})` : ""}`,
    `Je eerdere uitleg:\n"""\n${check.reply ?? "(niet bewaard)"}\n"""`,
    history ? `Eerdere vervolgvragen:\n${history}` : "",
    `De nieuwe vraag van de gebruiker: ${question}`,
    `Beantwoord alleen de nieuwe vraag, kort. Weet je iets niet zeker omdat je de brief niet meer ziet, zeg dat en vraag om de foto opnieuw.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const now = deps.now?.() ?? new Date();
  let analysis: Analysis;
  try {
    analysis = await deps.analyzer.analyze({ type: "text", text }, { lang: user.lang, today: todayIn(now) });
  } catch (err) {
    deps.log?.("web_followup_failed", { error: String(err).slice(0, 200) });
    return { status: "error" };
  }
  const turns: ThreadTurn[] = [
    ...thread,
    { role: "user", text: redact(question), at: now.toISOString() },
    // Defang if either the original answer or this follow-up is a warning.
    { role: "lettie", text: safeReply(analysis.reply, strictest(check.verdict, analysis.kind === "scam_check" || analysis.kind === "shop_check" ? (analysis.verdict ?? "be_careful") : null)), at: now.toISOString() },
  ];
  const updated = await deps.store.updateCheck(check.id, { thread: turns });
  deps.log?.("web_followup_answered");
  return { status: "ok", check: updated };
}
