import { urgentHelpFor } from "./countries";
import { APP_STORES, appStoreOf, storeTexts } from "./app-stores";
import { safeReply } from "./ai/guard";
import { forPerson } from "./address";
import { AnalyzeError, isSupportedImage, type Analysis, type AnalysisInput, type Analyzer } from "./ai/analyzer";
import { config, type Lang } from "./config";
import { defaultLangForPhone, formatDate, helpedLine, t } from "./i18n";
import { INTERVAL_MONTHS, type PaymentEvent } from "./payments";
import { claimAiBudget, claimFreeCheck, creditsLeft, refundFreeCheck, freeUsedBefore, LIMITS, withinLimit } from "./limits";
import { canUseFeature, claimFeature, graceEnds, hasEnded, isPaying, monthSummary, shopAnswer, urgentHelp } from "./plan";
import { seatsFor, seatsTaken } from "./seats";
import { newId, redact, signToken } from "./privacy";
import type { Store } from "./store/types";
import type { Transcriber } from "./stt";
import { addDays, addMonths, atLocalHour, isIsoDate, todayIn } from "./time";
import type { Family, InboundMessage, Outbound, ScamVerdict, User } from "./types";
import type { WhatsAppClient } from "./whatsapp/client";
import type { EmailSender } from "./web/email";
import { createPendingFamily, moveToFamily, startLink } from "./families";
import { mailPackBought, mailPlanStarted, planTerms } from "./mails";

export interface Deps {
  store: Store;
  wa: WhatsAppClient;
  analyzer: Analyzer;
  transcriber: Transcriber | null;
  now?: () => Date;
  log?: (event: string, data?: Record<string, unknown>) => void;
  /** Mail to the person who paid (their parent's link, "your parent has joined"). Optional. */
  email?: EmailSender;
}

const BTN = {
  consentYes: "consent:yes",
  consentNo: "consent:no",
  remind: "remind:",
  noRemind: "noremind",
  formU: "form:u",
  formJe: "form:je",
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_MS = 23.5 * 60 * 60 * 1000; // WhatsApp's 24h customer-service window, with margin

/** Entry point for every WhatsApp message. Idempotent per message id when called via processQueued. */
export async function handleInbound(deps: Deps, msg: InboundMessage): Promise<void> {
  const now = deps.now?.() ?? new Date();
  const { store } = deps;

  let user = await store.getUserByPhone(msg.from);
  const isNew = !user;
  if (!user) {
    user = await store.createUser({
      id: newId(),
      phone: msg.from,
      lang: defaultLangForPhone(msg.from),
      consentAt: null,
      // Free checks used before a WIS ALLES still count (hashed ledger, see limits.ts).
      freeUsed: await freeUsedBefore(store, { phone: msg.from }),
      familyId: null,
      remindersOff: false,
      lastInboundAt: now.toISOString(),
      pendingMessage: null,
      createdAt: now.toISOString(),
    });
  } else {
    user = await store.updateUser(user.id, { lastInboundAt: now.toISOString() });
  }

  const say = (body: string) => deps.wa.send({ type: "text", to: msg.from, body });

  if (config.paused) {
    await say(
      user.lang === "nl"
        ? "Lettie is even met onderhoud. Probeer het over een paar uur opnieuw. Twijfelt u aan een bericht? Klik nergens op en bel zelf het nummer van uw bankpas."
        : "Lettie is down for maintenance. Please try again in a few hours. Unsure about a message? Don't click anything and call the number on your bank card.",
    );
    return;
  }

  // WhatsApp's terms allow AI-first services only for EEA (and Brazil) numbers.
  if (!config.allowedCountryCodes.some((cc) => msg.from.startsWith(cc))) {
    await say(t("en").notAllowedCountry);
    await store.deleteUserData(user.id); // keep nothing about people we can't serve
    return;
  }

  const raw = (msg.text ?? "").trim();
  // "/hulp" from WhatsApp's slash commands works like "HULP".
  const cmd = normalizeCommand(raw);

  // ---- commands that work in any state ----
  if (cmd === "WIS ALLES" || cmd === "DELETE ALL") {
    const lang = user.lang;
    await store.deleteUserData(user.id);
    await deps.wa.send({ type: "text", to: msg.from, body: t(lang, user.addressForm).deleted });
    deps.log?.("user_deleted");
    return;
  }
  if (cmd === "ENGLISH" || cmd === "NEDERLANDS") {
    const lang: Lang = cmd === "ENGLISH" ? "en" : "nl";
    user = await store.updateUser(user.id, { lang });
    await say(t(lang, user.addressForm).langSwitched);
    return;
  }
  const startMatch = cmd.match(/\bSTART-([A-Z0-9]{4,8})\b/);
  if (startMatch) {
    if (!(await withinLimit(store, `start:${user.id}`, LIMITS.startCodesPerUserPerDay.window, LIMITS.startCodesPerUserPerDay.limit))) {
      deps.log?.("security_rate_limited", { gate: "start_code" });
      await say(t(user.lang, user.addressForm).linkUnknown);
      return;
    }
    await linkFamily(deps, user, startMatch[1]);
    return;
  }

  const m = t(user.lang, user.addressForm);

  // ---- WhatsApp's request_welcome: the person opened the chat for the first time ----
  if (msg.kind === "welcome") {
    if (!user.consentAt) await sendWelcome(deps, user);
    else await say(m.welcomeBack);
    return;
  }

  // ---- consent gate: nothing is read before a yes ----
  if (!user.consentAt) {
    const yes = msg.buttonId === BTN.consentYes || ["JA", "YES", "JA, AKKOORD", "AKKOORD", "JA, GRAAG", "JA GRAAG", "YES, PLEASE", "YES PLEASE"].includes(cmd);
    const no = msg.buttonId === BTN.consentNo || cmd === "NEE" || cmd === "NO";
    if (yes) {
      const pending = user.pendingMessage;
      user = await store.updateUser(user.id, { consentAt: now.toISOString(), pendingMessage: null });
      const onlyHello = pending?.kind === "text" && GREETING.test((pending.text ?? "").trim());
      if (pending && !onlyHello) await handleContent(deps, user, pending, now);
      else if (user.lang === "nl" && !user.addressForm) await askAddress(deps, user);
      else await say(m.consentThanks);
      return;
    }
    if (no) {
      await store.deleteUserData(user.id);
      await say(m.consentDeclined);
      return;
    }
    const firstTime = isNew || !user.pendingMessage;
    if (isContent(msg)) user = await store.updateUser(user.id, { pendingMessage: msg });
    if (firstTime) await sendWelcome(deps, user);
    else await say(m.needConsent);
    return;
  }

  if (cmd === "HULP" || cmd === "HELP" || cmd === "?" || cmd === "MENU") {
    await say(m.help(config.freeChecks));
    return;
  }
  // "u" or "je": the buttons after the first yes, or typed later.
  const form = msg.buttonId === BTN.formU || cmd === "ZEG U" || cmd === "ZEG MAAR U" ? "u" : msg.buttonId === BTN.formJe || cmd === "ZEG JE" || cmd === "ZEG MAAR JE" ? "je" : null;
  if (form) {
    await store.updateUser(user.id, { addressForm: form });
    await say(t("nl", form).addressSet);
    return;
  }
  if (cmd === "STOP") {
    await store.updateUser(user.id, { remindersOff: true });
    await say(m.remindersOff);
    return;
  }
  if (cmd === "HERINNERINGEN AAN" || cmd === "REMINDERS ON") {
    await store.updateUser(user.id, { remindersOff: false });
    await say(m.remindersOn);
    return;
  }
  if (["BONNETJES", "MIJN BONNETJES", "GARANTIES", "RECEIPTS", "MY RECEIPTS"].includes(cmd)) {
    await say(await vaultMessage(deps, user));
    return;
  }
  if (cmd === "FAMILIE AAN" || cmd === "FAMILY ON" || cmd === "FAMILIE UIT" || cmd === "FAMILY OFF") {
    const on = cmd.endsWith("AAN") || cmd.endsWith("ON");
    if (on && !user.familyId) return void (await say(m.familyShareNoFamily));
    await store.updateUser(user.id, { shareWithFamily: on });
    await say(on ? m.familyShareOn : m.familyShareOff);
    return;
  }
  if (FAMILY_INVITE.includes(cmd)) {
    await inviteFamily(deps, user);
    return;
  }
  if (cmd === "OPZEGGEN" || cmd === "CANCEL") {
    await say(cancelMessage(user));
    return;
  }

  // ---- buttons ----
  if (msg.kind === "button") {
    if (msg.buttonId?.startsWith(BTN.remind)) {
      await setReminder(deps, user, msg.buttonId.slice(BTN.remind.length), now);
    } else if (msg.buttonId === BTN.noRemind) {
      await say(m.reminderSkipped);
    } else if (msg.buttonId === BTN.consentYes) {
      await say(m.consentThanks);
    }
    return;
  }

  if (msg.kind === "unsupported") {
    await say(m.unsupported);
    return;
  }

  await handleContent(deps, user, msg, now);
}

function normalizeCommand(raw: string): string {
  const c = raw.toUpperCase().replace(/\s+/g, " ").replace(/^\//, "").replace(/[.!]+$/, "");
  const aliases: Record<string, string> = { WISALLES: "WIS ALLES", DELETEALL: "DELETE ALL", HERINNERINGENAAN: "HERINNERINGEN AAN" };
  return aliases[c] ?? c;
}

function isContent(msg: InboundMessage): boolean {
  return ["text", "image", "document", "audio"].includes(msg.kind);
}

/** Lettie's own picture cards (public/cards, made with `npm run cards`), shown instead of emoji. */
export type CardName = "scam" | "shop_scam" | "careful" | "ok" | "welcome";
export function cardUrl(lang: Lang, card: CardName): string {
  return `${config.baseUrl}/cards/${lang}-${card}.png`;
}
export function verdictCard(kind: string, verdict: ScamVerdict): CardName {
  if (verdict === "scam_signs") return kind === "shop_check" ? "shop_scam" : "scam";
  return verdict === "be_careful" ? "careful" : "ok";
}

async function sendWelcome(deps: Deps, user: User, prefix?: string) {
  const m = t(user.lang, user.addressForm);
  await deps.wa.send({
    type: "buttons",
    to: user.phone,
    headerImage: cardUrl(user.lang, "welcome"),
    body: `${prefix ? `${prefix}\n\n` : ""}${m.welcome(config.freeChecks)}`,
    buttons: [
      { id: BTN.consentYes, title: m.consentYes },
      { id: BTN.consentNo, title: m.consentNo },
    ],
  });
}

/** Right after the first yes: how would you like to be addressed? Whoever ignores it gets "u". */
async function askAddress(deps: Deps, user: User) {
  const m = t("nl");
  await deps.wa.send({
    type: "buttons",
    to: user.phone,
    body: m.askAddress,
    buttons: [
      { id: BTN.formU, title: m.addressU },
      { id: BTN.formJe, title: m.addressJe },
    ],
  });
}

const GREETING = /^(hoi|hallo|hey|hi|hello|goedemorgen|goedemiddag|goedenavond|dag|hallo lettie|hoi lettie|hi lettie|hello lettie)[!. ]*$/i;
const THANKS = /^(dank(je| je| u)?( wel)?|bedankt|thanks|thank you|ok(é|e|ay)?|top|fijn|super|duidelijk|👍|🙏)[!. ]*$/i;

/** The ice breakers set by `npm run whatsapp:setup -- automations`, answered without the AI and for free. */
function intentReply(text: string, user: User): string | null {
  const s = text.trim().toLowerCase().replace(/[?!.]+$/, "");
  const m = t(user.lang, user.addressForm);
  if (/^(ik heb een brief die ik niet (begrijp|snap)|i have a letter i don'?t understand)$/.test(s)) return m.intentLetter;
  if (/^(is dit bericht te vertrouwen|can i trust this message)$/.test(s)) return m.intentScam;
  if (/^(hoe werkt lettie|how does lettie work)$/.test(s)) return m.help(config.freeChecks);
  if (/^(wat kost lettie|what does lettie cost|how much is lettie)$/.test(s)) return m.price(config.freeChecks);
  return null;
}

/** A letter, screenshot, voice note or question. Checks entitlement, asks the AI, answers once. */
async function handleContent(deps: Deps, user: User, msg: InboundMessage, now: Date) {
  const { store, wa } = deps;
  const m = t(user.lang, user.addressForm);
  const say = (body: string) => wa.send({ type: "text", to: user.phone, body });

  // Greetings, thanks and the ice breakers don't use up a free check and don't need the AI.
  if (msg.kind === "text") {
    const text = (msg.text ?? "").trim();
    if (GREETING.test(text)) return void (await say(m.greeting));
    if (THANKS.test(text)) return void (await say(m.thanks));
    const intent = intentReply(text, user);
    if (intent) return void (await say(intent));
  }
  // Already scammed? Help is always free, also past the monthly limit, and needs no AI.
  const said = msg.kind === "text" ? msg.text : msg.caption;
  const need = said ? urgentHelp(said) : null;
  if (need) {
    await say(urgentHelpFor(need, msg.from.startsWith("32") ? "BE" : "NL", user.lang, user.addressForm));
    deps.log?.("aftermath_help");
    return;
  }

  const family = user.familyId ? await store.getFamily(user.familyId) : null;
  const paying = isPaying(family, deps.now?.());
  // Claim the free check up front (atomic), so a burst of photos can't all get through.
  let freeKeys: string[] | null = null;
  let freeCount = 0;
  /** Bought questions left after this one, when it came from a pack (null: a free question or the plan). */
  let creditsAfter: number | null = null;
  if (!paying) {
    const gate = await claimFreeCheck(store, user);
    if (!gate.allowed) {
      if (user.freeUsed !== config.freeChecks) user = await store.updateUser(user.id, { freeUsed: config.freeChecks });
      const done = await monthSummary(store, user.id, now);
      await say(m.paywall(paymentLink(user, now), config.freeChecks, done));
      deps.log?.("paywall_shown");
      return;
    }
    freeKeys = gate.keys;
    freeCount = gate.count;
    if (gate.source === "credit") creditsAfter = gate.creditsLeft ?? 0;
  }
  const refundFree = async () => {
    await refundFreeCheck(store, freeKeys);
  };

  const budget = await claimAiBudget(store, user.id, deps.log);
  if (budget !== "ok") {
    await refundFree();
    await say(budget === "service_day" ? m.busy : m.tooMany);
    return;
  }

  await wa.markRead?.(msg.id);

  // Build the AI input.
  let input: AnalysisInput;
  try {
    input = await toAnalysisInput(deps, user, msg);
  } catch (err) {
    await refundFree();
    if (err instanceof VoiceUnavailable) {
      await say(m.voiceUnavailable);
      return;
    }
    if (err instanceof UnsupportedMedia) {
      await say(m.unsupported);
      return;
    }
    throw err;
  }

  const today = todayIn(now);
  // WhatsApp shows "typing…" for at most 25 seconds. A shop check or a long letter can take longer,
  // so after a short while Lettie says she's still on it (once), and that nothing needs resending.
  let holding: Promise<unknown> | null = null;
  const holdTimer =
    config.holdMessageMs > 0
      ? setTimeout(() => {
          holding = say(m.working).catch(() => undefined);
        }, config.holdMessageMs)
      : null;
  const stopHolding = async () => {
    if (holdTimer) clearTimeout(holdTimer);
    if (holding) await holding; // the "still on it" message must arrive before the answer
  };
  let analysis: Analysis;
  const started = Date.now();
  try {
    analysis = await deps.analyzer.analyze(input, { lang: user.lang, today });
    deps.log?.("analyze_done", { kind: analysis.kind, ms: Date.now() - started, held: !!holding });
    await stopHolding();
  } catch (err) {
    await stopHolding();
    deps.log?.("analyze_failed", { error: String(err).slice(0, 200) });
    await refundFree();
    await say(m.readError);
    if (err instanceof AnalyzeError) return;
    throw err;
  }

  // Follow the user's own language if they clearly wrote in the other one.
  let lang = user.lang;
  if (analysis.user_language !== "unknown" && analysis.user_language !== user.lang) {
    lang = analysis.user_language;
    user = await store.updateUser(user.id, { lang });
  }
  const ml = t(lang, user.addressForm);

  const deadline =
    (analysis.kind === "letter" || analysis.kind === "reply_writing") && analysis.deadline && isIsoDate(analysis.deadline.date) && analysis.deadline.date > today
      ? analysis.deadline
      : null;

  const check = await store.createCheck({
    id: newId(),
    userId: user.id,
    kind: analysis.kind,
    verdict: analysis.kind === "scam_check" || analysis.kind === "shop_check" ? (analysis.verdict ?? "be_careful") : null,
    summary: redact(analysis.summary).slice(0, 200),
    deadline: deadline?.date ?? null,
    deadlineWhat: deadline ? redact(deadline.what).slice(0, 120) : null,
    createdAt: now.toISOString(),
  });

  // Count it. Unreadable photos and small talk ("other") are free.
  const counts = !paying && analysis.kind !== "other";
  // freeUsed mirrors this month's ledger count (the ledger decides).
  if (counts) user = await store.updateUser(user.id, { freeUsed: freeCount });
  else await refundFree();

  let body = safeReply(analysis.reply, check.verdict);
  // Shop checks are a paid feature with one free try; a clear fake-shop warning is always given.
  const shop = check.kind === "shop_check";
  const shopMode = shop && check.verdict ? await shopAnswer(store, user, paying, check.verdict) : "full";
  if (shopMode === "teaser") body = ml.shopTeaser(paymentLink(user, now));
  // The label always goes on top. The "call them yourself" line only when Lettie isn't sure:
  // with clear scam signs the reply already says what to do, and on a normal message it is noise.
  if (check.verdict) body = `${(shop ? ml.shopLabel : ml.scamLabel)[check.verdict]}\n\n${body}`;
  if (check.verdict === "be_careful" && shopMode !== "teaser") body += `\n\n${shop ? ml.shopFooter : ml.scamFooter}`;
  if (shopMode === "taste") body += `\n\n${ml.shopTaste}`;
  // Reply writing, the bills check and the receipts list: paid, with one free try. Without it,
  // Lettie says what the plan would do, and the question doesn't count.
  const paidKind = { reply_writing: "reply", bill_check: "bills", receipt: "vault" } as const;
  // Only claim the try when Lettie actually delivers it: a reply that only asks for missing
  // details (no draft) or an unreadable receipt doesn't use it up.
  const delivers = analysis.kind === "reply_writing" ? !!analysis.draft?.trim() : analysis.kind === "receipt" ? !!analysis.receipt : true;
  const feature = delivers ? paidKind[analysis.kind as keyof typeof paidKind] : undefined;
  const featureUse = feature ? await claimFeature(store, user, feature, paying) : "paid";
  let draft: string | null = null;
  if (featureUse === "no") {
    // Only the teaser went out, so the monthly summary shouldn't count this as work done.
    await store.updateCheck(check.id, { kind: "other" });
    await refundFree();
    if (counts) user = await store.updateUser(user.id, { freeUsed: Math.max(0, freeCount - 1) });
    const link = paymentLink(user, now);
    body = analysis.kind === "reply_writing" ? `${body}\n\n${ml.replyTeaser(link)}` : analysis.kind === "bill_check" ? ml.billsTeaser(link) : ml.receiptTeaser(link);
  } else if (analysis.kind === "reply_writing") {
    draft = analysis.draft ? redact(analysis.draft.trim()) : null;
    if (featureUse === "taste") body += `\n\n${ml.replyTaste}`;
  } else if (analysis.kind === "bill_check") {
    if (featureUse === "taste") body += `\n\n${ml.billsTaste}`;
  } else if (analysis.kind === "receipt" && analysis.receipt) {
    body += `\n\n${await keepReceipt(deps, user, analysis.receipt, check.id, lang, now)}`;
    if (featureUse === "taste") body += `\n\n${ml.receiptTaste}`;
  }

  // Reminders: paid, with one free try. Without it, Lettie says what the plan would do.
  const offerReminder = !!deadline && !user.remindersOff && (await canUseFeature(store, user, "reminder", paying));
  if (deadline && !user.remindersOff && !offerReminder) body += `\n\n${ml.reminderUpsell(formatDate(deadline.date, lang))}`;
  if (counts && creditsAfter !== null && featureUse !== "no") body += `\n\n${ml.creditsLeft(creditsAfter)}`;
  else if (counts && freeCount === config.freeChecks) body += `\n\n${ml.lastFree}`;

  // With a verdict, Lettie's card goes on top as a picture (caption = the answer when it fits).
  const card = check.verdict ? cardUrl(lang, verdictCard(check.kind, check.verdict)) : null;
  const out: Outbound[] = [];
  if (deadline && offerReminder) {
    const buttons = [
      { id: `${BTN.remind}${check.id}`, title: ml.remindButton },
      { id: BTN.noRemind, title: ml.noThanksButton },
    ];
    if (body.length <= 1024) {
      out.push({ type: "buttons", to: user.phone, body, buttons, ...(card ? { headerImage: card } : {}) });
    } else {
      if (card) out.push({ type: "image", to: user.phone, link: card });
      out.push({ type: "text", to: user.phone, body });
      out.push({
        type: "buttons",
        to: user.phone,
        body: lang === "nl" ? `${forPerson(user.addressForm, "Zal ik u herinneren aan")}: ${deadline.what}?` : `Shall I remind you to: ${deadline.what}?`,
        buttons,
      });
    }
  } else if (card && body.length <= 1024) {
    out.push({ type: "image", to: user.phone, link: card, caption: body });
  } else {
    if (card) out.push({ type: "image", to: user.phone, link: card });
    out.push({ type: "text", to: user.phone, body });
  }
  if (draft) out.push({ type: "text", to: user.phone, body: `${ml.draftIntro}\n\n${draft}` });
  for (const o of out) await wa.send(o);
  // Family alerts are part of the paid family plan: only while the subscription is active.
  if (check.verdict === "scam_signs" && paying && user.shareWithFamily && user.familyId) await alertFamily(deps, user, now);
  deps.log?.("check_answered", { kind: analysis.kind, verdict: check.verdict, deadline: !!deadline, shop: shop ? shopMode : undefined });
}

class VoiceUnavailable extends Error {}
class UnsupportedMedia extends Error {}

async function toAnalysisInput(deps: Deps, user: User, msg: InboundMessage): Promise<AnalysisInput> {
  if (msg.kind === "text") return { type: "text", text: msg.text ?? "" };
  if (!msg.mediaId) throw new UnsupportedMedia();
  if (msg.kind === "audio") {
    if (!deps.transcriber) throw new VoiceUnavailable();
    const media = await deps.wa.downloadMedia(msg.mediaId);
    const text = await deps.transcriber.transcribe(media.data, media.mimeType, user.lang);
    if (!text) throw new VoiceUnavailable();
    return { type: "text", text: `(spraakbericht, uitgeschreven) ${text}` };
  }
  const media = await deps.wa.downloadMedia(msg.mediaId);
  const mime = media.mimeType.split(";")[0];
  if (mime === "application/pdf") return { type: "pdf", data: media.data, caption: msg.caption };
  if (isSupportedImage(mime)) return { type: "image", data: media.data, mimeType: mime, caption: msg.caption };
  throw new UnsupportedMedia();
}

function paymentLink(user: User, now: Date): string {
  const token = signToken({ u: user.id, exp: Math.floor(now.getTime() / 1000) + 14 * 24 * 3600 }, "pay");
  return `${config.baseUrl}/betalen?t=${token}`;
}

function cancelMessage(user: User): string {
  const token = signToken({ u: user.id, exp: Math.floor(Date.now() / 1000) + 7 * 24 * 3600 }, "cancel");
  const link = `${config.baseUrl}/opzeggen?t=${token}`;
  return user.lang === "nl"
    ? `${forPerson(user.addressForm, "U kunt uw abonnement hier opzeggen")}: ${link}\nEr wordt daarna niets meer afgeschreven.`
    : `You can cancel your subscription here: ${link}\nNothing more will be charged after that.`;
}

/** Words for "invite my son or daughter" (16 Dec): a parent who found Lettie alone brings family in. */
const FAMILY_INVITE = ["FAMILIE TOEVOEGEN", "FAMILIE UITNODIGEN", "FAMILIE", "UITNODIGEN", "FAMILY ADD", "ADD FAMILY", "INVITE FAMILY", "INVITE"];

/** Without the family plan, a family can try it with two people (the same as one free web invite). */
const UNPAID_FAMILY_SEATS = 2;

/**
 * FAMILIE TOEVOEGEN: gives the person a ready message to forward to a son, daughter or anyone
 * else. Tapping its link opens WhatsApp with START-code typed; sending it joins this family.
 * The family (and its code) is made here if there isn't one yet; the code never expires.
 */
async function inviteFamily(deps: Deps, user: User) {
  const { store } = deps;
  const m = t(user.lang, user.addressForm);
  let family = user.familyId ? await store.getFamily(user.familyId) : null;
  // A cancelled family is kept while it still has bought questions (same rule as the web app).
  if (!family || (hasEnded(family, deps.now?.()) && (await creditsLeft(store, family.id)) === 0)) {
    family = await createPendingFamily(store, { email: null, currency: "EUR" });
    user = await moveToFamily(store, user, family.id);
  }
  const members = await seatsTaken(store, family);
  const seats = isPaying(family, deps.now?.()) ? seatsFor(family) : UNPAID_FAMILY_SEATS;
  if (members >= seats) {
    await deps.wa.send({ type: "text", to: user.phone, body: isPaying(family, deps.now?.()) ? m.linkFull : m.familyInviteNeedsPlan(paymentLink(user, deps.now?.() ?? new Date())) });
    return;
  }
  await deps.wa.send({ type: "text", to: user.phone, body: m.familyInviteHow });
  // A separate message, so it can be forwarded as it is (long-press, Doorsturen).
  await deps.wa.send({ type: "text", to: user.phone, body: m.familyInviteForward(startLink(config.whatsappNumber, family.startCode)) });
  deps.log?.("family_invite_made");
}

async function linkFamily(deps: Deps, user: User, code: string) {
  const { store } = deps;
  const m = t(user.lang, user.addressForm);
  const family = await store.getFamilyByStartCode(code);
  if (!family || (hasEnded(family, deps.now?.()) && (await creditsLeft(store, family.id)) === 0)) {
    await deps.wa.send({ type: "text", to: user.phone, body: m.linkUnknown });
    return;
  }
  const paying = isPaying(family, deps.now?.());
  let joined = false;
  if (user.familyId !== family.id) {
    const seats = paying ? seatsFor(family) : UNPAID_FAMILY_SEATS;
    if ((await seatsTaken(store, family)) >= seats) {
      await deps.wa.send({ type: "text", to: user.phone, body: paying ? m.linkFull : m.linkNeedsPlan });
      return;
    }
    user = await moveToFamily(store, user, family.id);
    joined = true;
  }
  deps.log?.("family_linked");
  const hello = paying ? m.linked : m.linkedFree(config.freeChecks);
  if (!user.consentAt) await sendWelcome(deps, user, hello);
  else await deps.wa.send({ type: "text", to: user.phone, body: hello });
  if (joined) await tellPayerJoined(deps, family, user);
}

/** "Someone in your family started with Lettie": mail to whoever paid, so they know it worked. */
async function tellPayerJoined(deps: Deps, family: Family, joiner: User) {
  if (!deps.email || !family.payerEmail) return;
  const tail = joiner.phone.slice(-2);
  try {
    const link = startLink(config.whatsappNumber, family.startCode);
    if (family.currency === "USD") {
      await deps.email.send({
        to: family.payerEmail,
        subject: "Someone in your family started with Lettie",
        text: `Good news: the WhatsApp number ending in ${tail} just started with Lettie in your family.\n\nWant to add someone else? Send the same link:\n${link}\n\nThe link doesn't expire. A family fits ${seatsFor(family)} numbers.\n\nLettie`,
        lang: "en",
        mark: `ending in ${tail} just started`,
      });
      return;
    }
    await deps.email.send({
      to: family.payerEmail,
      subject: "Er is iemand begonnen met Lettie",
      text: `Goed nieuws: het WhatsApp-nummer dat eindigt op ${tail} is net begonnen met Lettie in uw gezin.\n\nNog iemand toevoegen? Stuur dezelfde link door:\n${startLink(config.whatsappNumber, family.startCode)}\n\nDe link verloopt niet. Er passen ${seatsFor(family)} nummers in één gezin.\n\nGroet,\nLettie`,
      mark: `eindigt op ${tail} is net begonnen`,
    });
  } catch (err) {
    deps.log?.("email_failed", { what: "family_joined", error: String(err).slice(0, 120) });
  }
}

/** After paying for a parent: the parent's link by mail too, so it isn't only on a page seen once. */
async function mailParentLink(deps: Deps, family: Family) {
  if (!deps.email || !family.payerEmail) return;
  const usd = family.currency === "USD";
  const page = `${config.baseUrl}/${usd ? "en/thanks" : "bedankt"}?f=${signToken({ f: family.id, exp: Math.floor(Date.now() / 1000) + 365 * 24 * 3600 }, "thanks")}`;
  const link = startLink(config.whatsappNumber, family.startCode);
  try {
    if (usd) {
      await deps.email.send({
        to: family.payerEmail,
        subject: "The Lettie link for your mom or dad",
        text: `Thank you, the family plan is active.\n\nSend this link to your mom or dad:\n${link}\n\nWhen they tap it, a message is ready. Pressing send and saying "Yes, please" is all it takes. The link doesn't expire and works for the whole family (${seatsFor(family)} numbers).\n\nA printable card with a QR code is here:\n${page}\n\nWe'll email you as soon as someone has started.\n\nLettie`,
        lang: "en",
        mark: "Send this link to your mom or dad:",
        button: { label: "Open the card", url: page },
      });
      return;
    }
    await deps.email.send({
      to: family.payerEmail,
      subject: "De Lettie-link voor uw vader of moeder",
      text: `Bedankt, het gezinsabonnement is actief.\n\nStuur deze link via WhatsApp naar uw vader of moeder:\n${startLink(config.whatsappNumber, family.startCode)}\n\nAls die erop tikt, staat er een berichtje klaar. Op verzenden drukken en "Ja, graag" zeggen is genoeg. De link verloopt niet en werkt voor het hele gezin (${seatsFor(family)} nummers).\n\nEen kaartje met QR-code om te printen staat hier:\n${page}\n\nU krijgt een mail zodra iemand begonnen is.\n\n${planTerms(family)}\n\nGroet,\nLettie`,
      mark: "Stuur deze link via WhatsApp naar uw vader of moeder:",
      button: { label: "Open het kaartje", url: page },
    });
  } catch (err) {
    deps.log?.("email_failed", { what: "parent_link", error: String(err).slice(0, 120) });
  }
}

async function setReminder(deps: Deps, user: User, checkId: string, now: Date) {
  const { store } = deps;
  const m = t(user.lang, user.addressForm);
  const check = await store.getCheck(checkId);
  if (!check || check.userId !== user.id || !check.deadline) {
    await deps.wa.send({ type: "text", to: user.phone, body: m.reminderTooLate });
    return;
  }
  const due = reminderTime(check.deadline, now);
  if (!due) {
    await deps.wa.send({ type: "text", to: user.phone, body: m.reminderTooLate });
    return;
  }
  const family = user.familyId ? await store.getFamily(user.familyId) : null;
  const use = await claimFeature(store, user, "reminder", isPaying(family, deps.now?.()));
  if (use === "no") {
    await deps.wa.send({ type: "text", to: user.phone, body: m.reminderUpsell(formatDate(check.deadline, user.lang)) });
    deps.log?.("reminder_upsell");
    return;
  }
  const what = check.deadlineWhat ?? (user.lang === "nl" ? forPerson(user.addressForm, "uw brief") : "your letter");
  await store.createReminder({
    id: newId(),
    userId: user.id,
    checkId: check.id,
    dueAt: due.toISOString(),
    what,
    deadline: check.deadline,
    sentAt: null,
    createdAt: now.toISOString(),
  });
  await deps.wa.send({
    type: "text",
    to: user.phone,
    body: m.reminderSet(formatDate(todayIn(due), user.lang), what) + (use === "taste" ? `\n\n${m.reminderTaste}` : ""),
  });
  deps.log?.("reminder_set");
}

/**
 * When to remind: N days before the deadline at the reminder hour, but never in the past.
 * Returns null if even tomorrow morning would be after the deadline.
 */
export function reminderTime(deadline: string, now: Date, tz = config.timezone): Date | null {
  const ideal = atLocalHour(addDays(deadline, -config.reminderDaysBefore), config.reminderHour, tz);
  if (ideal > now) return ideal;
  const today = todayIn(now, tz);
  const todayAt = atLocalHour(today, config.reminderHour, tz);
  const next = todayAt > new Date(now.getTime() + 60 * 60 * 1000) ? todayAt : atLocalHour(addDays(today, 1), config.reminderHour, tz);
  return todayIn(next, tz) < deadline ? next : null;
}

// ---------------- scheduled jobs ----------------

/** Sends reminders that are due. Runs from the cron route every 15 minutes. */
export async function sendDueReminders(deps: Deps): Promise<number> {
  const now = deps.now?.() ?? new Date();
  const due = await deps.store.dueReminders(now, 200);
  let sent = 0;
  for (const r of due) {
    const user = await deps.store.getUser(r.userId);
    if (user && !user.remindersOff) {
      await deps.wa.send({
        type: "template",
        to: user.phone,
        name: user.lang === "nl" ? "lettie_herinnering_nl" : "lettie_reminder_en",
        lang: user.lang,
        params: [r.what, formatDate(r.deadline, user.lang)],
      });
      sent++;
    }
    await deps.store.markReminderSent(r.id, now);
  }
  return sent;
}

/** Re-runs messages whose background processing died, and purges old raw records. */
export async function maintenance(deps: Deps): Promise<{ retried: number; purged: number }> {
  const now = deps.now?.() ?? new Date();
  const stuck = await deps.store.stuckInbound(new Date(now.getTime() - 2 * 60 * 1000), 50);
  for (const msg of stuck) await processQueued(deps, msg);
  const purged = await deps.store.purgeInbound(new Date(now.getTime() - config.retentionDays * DAY_MS));
  return { retried: stuck.length, purged };
}

/** Processes one recorded message and marks it done/failed. */
export async function processQueued(deps: Deps, msg: InboundMessage): Promise<void> {
  try {
    await handleInbound(deps, msg);
    await deps.store.markInbound(msg.id, "done");
  } catch (err) {
    deps.log?.("inbound_failed", { error: String(err).slice(0, 200) });
    await deps.store.markInbound(msg.id, "failed", String(err).slice(0, 500));
  }
}

// ---------------- receipts, family alerts, monthly overview ----------------

async function keepReceipt(
  deps: Deps,
  user: User,
  r: NonNullable<Analysis["receipt"]>,
  checkId: string,
  lang: Lang,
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
  let text = ml.receiptSaved;
  // A warranty reminder a month before it ends (if that is still in the future).
  const remindOn = warrantyUntil ? addDays(warrantyUntil, -30) : null;
  if (warrantyUntil && remindOn && remindOn > todayIn(now) && !user.remindersOff) {
    await deps.store.createReminder({
      id: newId(),
      userId: user.id,
      checkId,
      dueAt: atLocalHour(remindOn, 10).toISOString(),
      what: ml.warrantyWhat(redact(r.item).slice(0, 60), redact(r.shop).slice(0, 40)),
      deadline: warrantyUntil,
      sentAt: null,
      createdAt: now.toISOString(),
    });
    text += ` ${ml.receiptWarranty(formatDate(warrantyUntil, lang, { year: true }))}`;
  }
  return text;
}

async function vaultMessage(deps: Deps, user: User): Promise<string> {
  const m = t(user.lang, user.addressForm);
  const items = await deps.store.listVaultItems(user.id);
  if (!items.length) return m.vaultEmpty;
  const lines = items.slice(0, 20).map((v) => {
    const bits = [v.purchaseDate && formatDate(v.purchaseDate, user.lang, { year: true }), v.amount, v.warrantyUntil && `${user.lang === "nl" ? "garantie tot" : "warranty until"} ${formatDate(v.warrantyUntil, user.lang, { year: true })}`].filter(Boolean);
    return `• ${v.item}, ${v.shop}${bits.length ? ` (${bits.join(", ")})` : ""}`;
  });
  return m.vaultList(lines.join("\n"));
}

/**
 * Family alert: someone who shares with their family got a message with clear scam signs. The others
 * get a short note ("maybe give them a call") on WhatsApp, or by email when they use the app. Never
 * the content. At most one alert per person per day.
 */
export async function alertFamily(deps: Pick<Deps, "store" | "email" | "log"> & { wa?: WhatsAppClient }, user: User, now: Date) {
  if (!(await withinLimit(deps.store, `family-alert:${user.id}`, DAY_MS / 1000, 1))) return;
  const members = await deps.store.usersInFamily(user.familyId!);
  for (const u of members) {
    if (u.id === user.id || !u.consentAt) continue;
    const who = user.name?.trim() || (u.lang === "nl" ? forPerson(u.addressForm, "Uw familielid") : "Your family member");
    if (!u.phone || !deps.wa) {
      if (!u.email || !deps.email || u.remindersOff) continue;
      try {
        await deps.email.send({
          to: u.email,
          ...(u.lang === "en" && { lang: "en" as const }),
          subject: u.lang === "en" ? `${who} got a suspicious message` : `${who} kreeg een verdacht bericht`,
          text: u.lang === "en" ? `Hello${u.name ? ` ${u.name}` : ""},\n\n${who} got a message that looks like a scam. Lettie warned them and said what to do now.\n\nYou may want to give them a call. You can't see what the message said.\n\n${config.baseUrl}/app/familie\n\nKind regards,\nLettie` : `Hallo${u.name ? ` ${u.name}` : ""},\n\n${who} kreeg een bericht dat op oplichting lijkt. Lettie heeft gewaarschuwd en gezegd wat nu het beste is.\n\n${forPerson(u.addressForm, "Misschien wilt u even bellen. Wat er in het bericht stond, ziet u niet.")}\n\n${config.baseUrl}/app/familie\n\nGroet,\nLettie`,
          mark: u.lang === "en" ? "You may want to give them a call." : forPerson(u.addressForm, "Misschien wilt u even bellen."),
          button: { label: u.lang === "en" ? "Open Lettie" : "Bekijk in Lettie", url: `${config.baseUrl}/app/familie` },
        });
      } catch (err) {
        deps.log?.("email_failed", { what: "family_alert", error: String(err).slice(0, 120) });
      }
      continue;
    }
    await deps.wa.send({
      type: "template",
      to: u.phone,
      name: u.lang === "nl" ? "lettie_familie_alarm_nl" : "lettie_family_alert_en",
      lang: u.lang,
      params: [who],
    });
  }
  deps.log?.("family_alert", { members: members.length - 1, at: now.toISOString().slice(0, 10) });
}

/**
 * Monthly overview for paying families, sent on the 1st from 10:00 (Amsterdam): what Lettie did
 * last month and what is still to do. Once per person per month, only for people who used Lettie.
 */
export async function sendMonthlyOverviews(deps: Deps): Promise<number> {
  const now = deps.now?.() ?? new Date();
  const today = todayIn(now);
  if (!today.endsWith("-01") || now < atLocalHour(today, 10)) return 0;
  const lastMonth = new Date(atLocalHour(today, 10).getTime() - DAY_MS);
  let sent = 0;
  for (const familyId of await deps.store.activeFamilyIds()) {
    if (!isPaying(await deps.store.getFamily(familyId), now)) continue;
    for (const u of await deps.store.usersInFamily(familyId)) {
      if ((!u.phone && !(u.email && deps.email)) || !u.consentAt || u.remindersOff) continue;
      const done = await monthSummary(deps.store, u.id, lastMonth);
      const total = done.letters + done.scams + done.shops + done.questions + done.replies + done.bills + done.receipts + done.tech;
      if (!total) continue;
      if (!(await withinLimit(deps.store, `overview:${today.slice(0, 7)}:${u.id}`, 40 * 24 * 3600, 1))) continue;
      const open = (await deps.store.listReminders(u.id)).filter((r) => !r.sentAt && r.deadline >= today).slice(0, 3);
      const todo = open.length
        ? open.map((r) => `${r.what} (${formatDate(r.deadline, u.lang)})`).join("; ")
        : u.lang === "nl"
          ? "niets, alles is bijgewerkt"
          : "nothing, you're all caught up";
      if (!u.phone) {
        try {
          await deps.email!.send({
            to: u.email!,
            ...(u.lang === "en" && { lang: "en" as const }),
            subject: u.lang === "en" ? "Your month with Lettie" : forPerson(u.addressForm, "Uw maand met Lettie"),
            text: u.lang === "en" ? `Hello${u.name ? ` ${u.name}` : ""},\n\nLast month Lettie ${helpedLine(done, "en")} for you.\n\nStill to do: ${todo}.\n\nYou'll find everything in the app: ${config.baseUrl}/app\nDon't want this monthly email? Turn emails off under Settings.\n\nKind regards,\nLettie` : forPerson(u.addressForm, `Hallo${u.name ? ` ${u.name}` : ""},\n\nVorige maand heeft Lettie voor u ${helpedLine(done, "nl")}.\n\nNog te doen: ${todo}.\n\nU vindt alles terug in de app: ${config.baseUrl}/app\nGeen maandoverzicht meer? Zet de mails uit onder Instellingen.\n\nGroet,\nLettie`),
            button: { label: "Open Lettie", url: `${config.baseUrl}/app` },
          });
          sent++;
        } catch (err) {
          deps.log?.("email_failed", { what: "monthly_overview", error: String(err).slice(0, 120) });
        }
        continue;
      }
      await deps.wa.send({
        type: "template",
        to: u.phone,
        name: u.lang === "nl" ? "lettie_maandoverzicht_nl" : "lettie_monthly_overview_en",
        lang: u.lang,
        params: [helpedLine(done, u.lang), todo],
      });
      sent++;
    }
  }
  return sent;
}

// ---------------- payments ----------------

/** Applies a payment webhook to the family and tells its members. */
export async function applyPaymentEvent(deps: Deps, event: PaymentEvent, provider: Family["provider"]): Promise<void> {
  if (event.type === "ignored") return;
  const { store } = deps;
  if (event.type === "credits") {
    const family = await store.getFamily(event.familyId);
    if (!family) {
      deps.log?.("payment_family_not_found", { type: event.type });
      return;
    }
    const added = await store.addCreditPurchase({
      paymentId: event.paymentId,
      familyId: family.id,
      questions: event.questions,
      amountCents: event.amountCents,
      createdAt: (deps.now?.() ?? new Date()).toISOString(),
    });
    // Mollie and Stripe retry webhooks: only the first one adds questions and says thank you.
    if (added) {
      await notifyPack(deps, family.id, event.questions);
      await mailPackBought(deps, family, event.questions, event.amountCents, appStoreOf({ provider: provider ?? null }));
      deps.log?.("pack_bought", { questions: event.questions });
    }
    return;
  }
  if (event.type === "credits_refunded") {
    if (await store.removeCreditPurchase(event.paymentId)) deps.log?.("pack_refunded");
    return;
  }
  const family =
    (event.familyId ? await store.getFamily(event.familyId) : null) ??
    (await store.getFamilyByProviderRef({ customerId: event.customerId, subscriptionId: event.subscriptionId }));
  if (!family) {
    deps.log?.("payment_family_not_found", { type: event.type });
    return;
  }
  const now = deps.now?.() ?? new Date();
  // The family has since moved to another way of paying (bank or App Store): news about the old one is old news.
  if (provider && family.provider && family.provider !== provider && (event.type !== "activated" || event.renewal)) return;
  if (event.type === "activated") {
    const wasPaying = isPaying(family, now);
    // A repeat about a payment from before the failed one: that one is still not paid. (Apple says exactly
    // until when it is paid, and may date a payment that succeeded later back to the first try.)
    if (!event.paidUntil && family.status === "past_due" && event.paidAt && family.pastDueSince && event.paidAt < family.pastDueSince) return;
    const interval = event.interval ?? family.interval ?? "month";
    const until = event.paidUntil ? new Date(event.paidUntil) : addMonths(event.paidAt ? new Date(event.paidAt) : now, INTERVAL_MONTHS[interval]);
    // A repeated webhook about an older payment never shortens what was paid for.
    const paidUntil = family.paidUntil && new Date(family.paidUntil) > until ? family.paidUntil : until.toISOString();
    if (event.renewal && family.status === "cancelled") {
      // A debit that was already on its way when they cancelled: that period is theirs, but the plan stays cancelled.
      await store.updateFamily(family.id, { paidUntil });
      return;
    }
    const active = await store.updateFamily(family.id, {
      status: "active",
      provider,
      providerCustomerId: event.customerId ?? family.providerCustomerId,
      providerSubscriptionId: event.subscriptionId ?? family.providerSubscriptionId,
      interval,
      extraSeats: event.extraSeats ?? family.extraSeats ?? 0,
      payerEmail: event.payerEmail ?? family.payerEmail,
      pastDueSince: null,
      paidUntil,
    });
    if (!wasPaying) {
      await notifyFamily(deps, family.id);
      // Paid on the website for a parent who isn't on Lettie yet: mail the parent's link.
      if ((await store.countFamilyMembers(family.id)) === 0) await mailParentLink(deps, active);
      else if (!event.renewal) await mailPlanStarted(deps, active);
    }
    deps.log?.("family_activated");
  } else if (event.type === "past_due") {
    // Only a running plan can fall behind; a repeat doesn't restart the grace period.
    if (family.status !== "active") return;
    const pastDueSince = now.toISOString();
    await store.updateFamily(family.id, { status: "past_due", pastDueSince });
    deps.log?.("family_past_due");
    await mailPaymentFailed(deps, family, graceEnds(pastDueSince));
  } else if (event.type === "cancelled") {
    await store.updateFamily(family.id, { status: "cancelled" });
  } else if (event.type === "refunded") {
    await store.updateFamily(family.id, { status: "cancelled", paidUntil: null });
    deps.log?.("family_refunded");
  }
}

/** "The payment didn't go through": to whoever pays, once, with the date Lettie's extras stop. */
async function mailPaymentFailed(deps: Deps, family: Family, until: Date) {
  if (!deps.email || !family.payerEmail) return;
  const usd = family.currency === "USD";
  // Someone who uses the app pays there; a payer from WhatsApp or the website gets a link of their own.
  const account = await deps.store.getUserByEmail(family.payerEmail);
  const english = !usd && account?.lang === "en";
  const date = formatDate(todayIn(until), usd || english ? "en" : "nl");
  const member = account ? null : (await deps.store.usersInFamily(family.id)).find((u) => u.phone);
  const store = appStoreOf(family);
  const link = member ? paymentLink(member, deps.now?.() ?? new Date()) : `${config.baseUrl}/app/abonnement`;
  try {
    await deps.email.send(
      usd
        ? {
            to: family.payerEmail,
            subject: "Your payment for Lettie didn't go through",
            text: `Hello,\n\nThe payment for your Lettie family plan didn't go through. Nothing changes for now: the plan keeps working until ${date}.\n\nPlease check your card, or reply to ${config.supportEmail} and we'll help.\n\nLettie`,
            lang: "en",
            mark: `the plan keeps working until ${date}`,
          }
        : english
        ? {
            to: family.payerEmail,
            subject: "Your payment for Lettie didn't go through",
            text: `Hello,\n\nThe payment for your Lettie family plan didn't go through. Nothing changes for now: the plan keeps working until ${date}.\n\n${store ? storeTexts(store, "en").howToFixPayment : `You can pay again here:\n${link}`}\n\nQuestions? Email ${config.supportEmail}.\n\nKind regards,\nLettie`,
            lang: "en",
            mark: `the plan keeps working until ${date}`,
            ...(store ? {} : { button: { label: "Pay again", url: link } }),
          }
        : {
            to: family.payerEmail,
            subject: "De betaling voor Lettie is niet gelukt",
            text: `Hallo,\n\nDe afschrijving voor uw gezinsabonnement op Lettie is niet gelukt. Er verandert nu nog niets: het abonnement werkt door tot ${date}.\n\n${store ? APP_STORES[store].howToFixPayment : `Opnieuw betalen kan hier:\n${link}`}\n\nVragen? Mail ${config.supportEmail}.\n\nGroet,\nLettie`,
            mark: `het abonnement werkt door tot ${date}`,
            ...(store ? {} : { button: { label: "Opnieuw betalen", url: link } }),
          },
    );
  } catch (err) {
    deps.log?.("email_failed", { what: "payment_failed", error: String(err).slice(0, 120) });
  }
}

/** "Your questions are ready", to WhatsApp members who wrote in the last 24 hours (no template needed). */
async function notifyPack(deps: Deps, familyId: string, questions: number) {
  const now = deps.now?.() ?? new Date();
  for (const u of await deps.store.usersInFamily(familyId)) {
    if (!u.phone || !u.lastInboundAt || now.getTime() - new Date(u.lastInboundAt).getTime() >= WINDOW_MS) continue;
    await deps.wa.send({ type: "text", to: u.phone, body: t(u.lang, u.addressForm).packDone(questions) });
  }
}

async function notifyFamily(deps: Deps, familyId: string) {
  const now = deps.now?.() ?? new Date();
  // Only people who already wrote to Lettie are members; a parent joins later via the START link.
  const members = await deps.store.usersInFamily(familyId);
  for (const u of members) {
    if (!u.phone) continue; // web-only family members have no WhatsApp number
    const inWindow = u.lastInboundAt && now.getTime() - new Date(u.lastInboundAt).getTime() < WINDOW_MS;
    await deps.wa.send(
      inWindow
        ? { type: "text", to: u.phone, body: t(u.lang, u.addressForm).paymentDone }
        : { type: "template", to: u.phone, name: u.lang === "nl" ? "lettie_betaling_gelukt_nl" : "lettie_payment_done_en", lang: u.lang, params: [] },
    );
  }
}
