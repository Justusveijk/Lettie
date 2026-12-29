import { AnalyzeError, isSupportedImage, MAX_PAGES, type Analysis, type AnalysisInput, type AnalysisPage } from "../ai/analyzer";
import { forPerson } from "../address";
import { config, type Lang } from "../config";
import { safeReply } from "../ai/guard";
import { alertFamily } from "../engine";
import { claimAiBudget, claimFreeCheck, hashKey, refundFreeCheck, withinLimit } from "../limits";
import { formatDate, t } from "../i18n";
import { countryOf, urgentHelpFor, zoneOf } from "../countries";
import { claimFeature, entitlement, isPaying as familyPays, shopAnswer, urgentHelp } from "../plan";
import { newId, redact } from "../privacy";
import { addDays, atLocalHour, isIsoDate, todayIn } from "../time";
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
  return familyPays(await deps.store.getFamily(user.familyId), deps.now?.());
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

/** Free questions left (shared by the family, they don't come back). */
export async function freeLeft(deps: WebDeps, user: User): Promise<number> {
  return (await entitlement(deps.store, user)).freeLeft;
}

/** A request id from the browser: a random UUID, nothing else. */
export function isRequestId(rid: unknown): rid is string {
  return typeof rid === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rid);
}

/**
 * The answer's id for one ask, derived from the person and the browser's request id. So when the
 * phone drops the connection (screen off, app in the background, bad signal) while Lettie is still
 * working, the browser can come back and pick up the answer by its request id. Only the same
 * person gets the same id, so a request id is no use to anyone else.
 */
export function answerIdFor(userId: string, requestId: string): string {
  const h = Buffer.from(hashKey(`answer:${userId}:${requestId.toLowerCase()}`), "base64url").toString("hex").padEnd(32, "0");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** The answer for this request id, once it is ready (null while Lettie is still working, or if it failed). */
export async function answerFor(deps: WebDeps, user: User, requestId: string): Promise<Check | null> {
  if (!isRequestId(requestId)) return null;
  const check = await deps.store.getCheck(answerIdFor(user.id, requestId));
  return check && check.userId === user.id ? check : null;
}

/** `files`: one photo or PDF, or up to MAX_PAGES pages of the same letter. */
export async function askLettie(
  deps: WebDeps,
  user: User,
  rawText: string,
  upload: Upload | Upload[] | null,
  opts: { ipKey?: string; requestId?: string } = {},
): Promise<AskResult> {
  const requestId = isRequestId(opts.requestId) ? opts.requestId : null;
  // The same request sent twice (a retry after the connection dropped): give the answer that's there.
  if (requestId) {
    const done = await answerFor(deps, user, requestId);
    if (done) return { status: "ok", check: done };
  }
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
  const need = text ? urgentHelp(text) : null;
  if (need) {
    // The steps are always the same: reuse today's answer rather than store a new one each time.
    const summary =
      need === "whatsapp"
        ? user.lang === "en" ? "Help with a hacked WhatsApp" : "Hulp bij gehackte WhatsApp"
        : user.lang === "en" ? "Help after a scam" : "Hulp na oplichting";
    const recent = (await deps.store.listChecks(user.id, 20)).find(
      (c) => c.summary === summary && c.reply === urgentHelpFor(need, countryOf(user), user.lang, user.addressForm) && c.channel === "web" && now.getTime() - new Date(c.createdAt).getTime() < 24 * 3600 * 1000,
    );
    // Reuse it only without a request id: with one, the browser may need to find this answer by
    // that id after a dropped connection, so it gets its own copy (no AI, no cost).
    if (recent && !requestId) return { status: "ok", check: recent };
    const check = await deps.store.createCheck({
      id: requestId ? answerIdFor(user.id, requestId) : newId(),
      userId: user.id,
      kind: "question",
      verdict: null,
      summary,
      deadline: null,
      deadlineWhat: null,
      createdAt: now.toISOString(),
      channel: "web",
      reply: urgentHelpFor(need, countryOf(user), user.lang, user.addressForm),
      thread: [],
    });
    deps.log?.("aftermath_help", { channel: "web" });
    return { status: "ok", check };
  }

  const paying = await isPaying(deps, user);
  // Free checks: claimed up front (atomic), on a ledger that survives deleting the account,
  // and capped per network address so new email addresses don't mean endless free checks.
  let freeKeys: string[] | null = null;
  let freeCount = 0;
  if (!paying) {
    const gate = await claimFreeCheck(deps.store, user);
    if (!gate.allowed) {
      if (user.freeUsed < config.freeChecks) await deps.store.updateUser(user.id, { freeUsed: config.freeChecks });
      return { status: "paywall" };
    }
    freeKeys = gate.keys;
    freeCount = gate.count;
    // The per-address cap is for free questions only; bought ones are paid for.
    if (gate.source === "free" && opts.ipKey && !(await withinLimit(deps.store, `free-ip:${opts.ipKey}`, 24 * 3600, config.freeWebChecksPerIpPerDay))) {
      await refundFreeCheck(deps.store, freeKeys);
      deps.log?.("security_rate_limited", { gate: "free_per_ip" });
      return { status: "paywall" };
    }
  }
  const refundFree = async () => {
    await refundFreeCheck(deps.store, freeKeys);
  };
  const budget = await claimAiBudget(deps.store, user.id, deps.log);
  if (budget !== "ok") {
    await refundFree();
    return { status: "busy", reason: budget === "service_day" ? "service_busy" : "too_many_today" };
  }

  const today = todayIn(now, zoneOf(user));
  let analysis: Analysis;
  const started = Date.now();
  try {
    analysis = await deps.analyzer.analyze(input, { lang: user.lang, addressForm: user.addressForm, today, country: countryOf(user) });
  } catch (err) {
    deps.log?.("web_analyze_failed", { error: String(err).slice(0, 200), refused: err instanceof AnalyzeError });
    await refundFree();
    return { status: "error" };
  }

  // Asked in the other language: this answer follows, the screens stay as the person chose them.
  const answerLang = analysis.user_language === "unknown" ? user.lang : analysis.user_language;

  const deadline =
    (analysis.kind === "letter" || analysis.kind === "reply_writing") && analysis.deadline && isIsoDate(analysis.deadline.date) && analysis.deadline.date > today
      ? analysis.deadline
      : null;

  const verdict = analysis.kind === "scam_check" || analysis.kind === "shop_check" ? (analysis.verdict ?? "be_careful") : null;
  // Shop checks are paid, with one free try. A clear fake-shop warning is always given in full.
  let reply = safeReply(analysis.reply, verdict);
  if (analysis.kind === "shop_check" && verdict) {
    const mode = await shopAnswer(deps.store, user, paying, verdict);
    if (mode === "teaser") reply = t(answerLang, user.addressForm).shopTeaser(`${config.baseUrl}/app/abonnement`);
    if (mode === "taste") reply += `\n\n${t(answerLang, user.addressForm).shopTaste}`;
  }
  // Reply writing, the bills check and the receipts list: paid, with one free try (same as WhatsApp).
  // Without it, Lettie says what the plan would do, and the question doesn't count.
  const ml = t(answerLang, user.addressForm);
  const upgradeLink = `${config.baseUrl}/app/abonnement`;
  const paidKind = { reply_writing: "reply", bill_check: "bills", receipt: "vault" } as const;
  const feature = paidKind[analysis.kind as keyof typeof paidKind];
  // Only claim the try when there is a result: a reply without a draft (Lettie asks for details first)
  // or a receipt she couldn't read doesn't use it up, and doesn't cost a free question either.
  const hasResult =
    analysis.kind === "reply_writing" ? !!analysis.draft?.trim() : analysis.kind === "receipt" ? !!analysis.receipt : true;
  const featureUse = feature && hasResult ? await claimFeature(deps.store, user, feature, paying) : "paid";
  let draft: string | null = null;
  let counts = analysis.kind !== "other" && (!feature || hasResult);
  if (featureUse === "no") {
    counts = false;
    reply =
      analysis.kind === "reply_writing"
        ? `${reply}\n\n${ml.replyTeaser(upgradeLink)}`
        : analysis.kind === "bill_check"
          ? ml.billsTeaser(upgradeLink)
          : ml.receiptTeaser(upgradeLink);
  } else if (analysis.kind === "reply_writing") {
    draft = analysis.draft ? redact(analysis.draft.trim()).slice(0, 6000) : null;
    if (featureUse === "taste" && draft) reply += `\n\n${ml.replyTaste}`;
  } else if (analysis.kind === "bill_check") {
    if (featureUse === "taste") reply += `\n\n${ml.billsTaste}`;
  }
  const checkId = requestId ? answerIdFor(user.id, requestId) : newId();
  if (featureUse !== "no" && analysis.kind === "receipt" && analysis.receipt) {
    reply += `\n\n${await keepReceipt(deps, user, answerLang, analysis.receipt, checkId, now)}`;
    if (featureUse === "taste") reply += `\n\n${ml.receiptTaste}`;
  }
  const check = await deps.store.createCheck({
    id: checkId,
    userId: user.id,
    // A teaser is not work done: saved as "other", so "what Lettie did this month" doesn't count it.
    kind: featureUse === "no" ? "other" : analysis.kind,
    verdict,
    summary: redact(analysis.summary).slice(0, 200),
    deadline: deadline?.date ?? null,
    deadlineWhat: deadline ? redact(deadline.what).slice(0, 120) : null,
    createdAt: now.toISOString(),
    channel: "web",
    reply,
    thread: draft ? [{ role: "draft", text: draft, at: now.toISOString() }] : [],
  });

  // Same rule as WhatsApp: unreadable photos ("other") are free.
  // user.freeUsed only mirrors the monthly ledger.
  if (!paying && counts) await deps.store.updateUser(user.id, { freeUsed: freeCount });
  else await refundFree();
  // Part of the plan, like on WhatsApp: a sign to the family, only for who chose to share.
  if (check.verdict === "scam_signs" && paying && user.shareWithFamily && user.familyId) {
    await alertFamily(deps, user, now).catch((err) => deps.log?.("family_alert_failed", { error: String(err).slice(0, 120) }));
  }
  deps.log?.("web_check_answered", { kind: analysis.kind, verdict: check.verdict, deadline: !!deadline, pages: files.length, ms: Date.now() - started });
  return { status: "ok", check };
}

/** Keeps a receipt's details (never the photo), with a web reminder a month before the warranty ends. */
async function keepReceipt(
  deps: WebDeps,
  user: User,
  lang: Lang,
  r: NonNullable<Analysis["receipt"]>,
  checkId: string,
  now: Date,
): Promise<string> {
  const ml = t(lang, user.addressForm);
  const purchaseDate = isIsoDate(r.purchase_date) ? r.purchase_date : null;
  const warrantyUntil = isIsoDate(r.warranty_until) ? r.warranty_until : null;
  await deps.store.createVaultItem({
    id: newId(),
    userId: user.id,
    shop: redact(r.shop).slice(0, 80),
    item: redact(r.item).slice(0, 120),
    purchaseDate,
    amount: r.amount ? redact(r.amount).slice(0, 30) : null,
    warrantyUntil,
    createdAt: now.toISOString(),
  });
  let text = lang === "en" ? "I've kept the details (not the photo). You'll find them under Receipts." : forPerson(user.addressForm, "Ik heb de gegevens bewaard (niet de foto). U vindt ze onder Bonnetjes.");
  const remindOn = warrantyUntil ? addDays(warrantyUntil, -30) : null;
  if (warrantyUntil && remindOn && remindOn > todayIn(now, zoneOf(user))) {
    await deps.store.createReminder({
      id: newId(),
      userId: user.id,
      checkId,
      dueAt: atLocalHour(remindOn, config.reminderHour, zoneOf(user)).toISOString(),
      what: ml.warrantyWhat(redact(r.item).slice(0, 60), redact(r.shop).slice(0, 40)),
      deadline: warrantyUntil,
      sentAt: null,
      createdAt: now.toISOString(),
      channel: "web",
      doneAt: null,
    });
    text += ` ${ml.receiptWarranty(formatDate(warrantyUntil, lang, { year: true }))}`;
  }
  return text;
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

  const draft = thread.findLast((t) => t.role === "draft")?.text;
  const history = thread.filter((t) => t.role !== "draft").map((t) => `${t.role === "user" ? "Gebruiker" : "Lettie"}: ${t.text}`).join("\n");
  const text = [
    `Dit is een vervolgvraag over iets dat je eerder hebt uitgelegd. De foto of het bestand is niet bewaard; je eerdere uitleg wel.`,
    `Onderwerp: ${check.summary}${check.deadline ? ` (uiterste datum ${check.deadline})` : ""}`,
    `Je eerdere uitleg:\n"""\n${check.reply ?? "(niet bewaard)"}\n"""`,
    draft ? `De tekst die je voor de gebruiker schreef:\n"""\n${draft}\n"""\nWil de gebruiker die anders, geef dan de hele nieuwe tekst in draft (kind "reply_writing").` : "",
    history ? `Eerdere vervolgvragen:\n${history}` : "",
    `De nieuwe vraag van de gebruiker: ${question}`,
    `Beantwoord alleen de nieuwe vraag, kort. Weet je iets niet zeker omdat je de brief niet meer ziet, zeg dat en vraag om de foto opnieuw.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const now = deps.now?.() ?? new Date();
  let analysis: Analysis;
  try {
    analysis = await deps.analyzer.analyze({ type: "text", text }, { lang: user.lang, addressForm: user.addressForm, today: todayIn(now, zoneOf(user)), country: countryOf(user) });
  } catch (err) {
    deps.log?.("web_followup_failed", { error: String(err).slice(0, 200) });
    return { status: "error" };
  }
  // "Schrijf een bezwaar" or "Kan het korter?": the text itself comes with the answer. Changing a text
  // that is already there is part of that one; a new one is paid, with one free try.
  const written = analysis.kind === "reply_writing" && analysis.draft ? redact(analysis.draft.trim()).slice(0, 6000) : "";
  const use = written && !draft ? await claimFeature(deps.store, user, "reply", await isPaying(deps, user)) : "paid";
  const ml = t(user.lang, user.addressForm);
  if (use === "no") analysis.reply = ml.replyTeaser(`${config.baseUrl}/app/abonnement`);
  if (use === "taste") analysis.reply += `\n\n${ml.replyTaste}`;
  const newDraft = use === "no" ? "" : written;
  const turns: ThreadTurn[] = [
    ...thread.filter((t) => !newDraft || t.role !== "draft"),
    ...(newDraft ? [{ role: "draft" as const, text: newDraft, at: now.toISOString() }] : []),
    { role: "user", text: redact(question), at: now.toISOString() },
    // Defang if either the original answer or this follow-up is a warning.
    { role: "lettie", text: safeReply(analysis.reply, strictest(check.verdict, analysis.kind === "scam_check" || analysis.kind === "shop_check" ? (analysis.verdict ?? "be_careful") : null)), at: now.toISOString() },
  ];
  const updated = await deps.store.updateCheck(check.id, { thread: turns });
  deps.log?.("web_followup_answered");
  return { status: "ok", check: updated };
}
