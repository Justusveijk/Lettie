import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { config, type Lang } from "../config";
import { createPendingFamily, moveToFamily } from "../families";
import { creditsLeft, freeUsedBefore, hashKey, LIMITS, withinLimit } from "../limits";
import { claimFeature, hasEnded, isPaying } from "../plan";
import { newId } from "../privacy";
import { isPayer, paysForFamily, seatsFor, seatsTaken } from "../seats";
import type { LoginToken } from "../store/types";
import type { PaymentProvider } from "../payments";
import type { Family, User } from "../types";
import type { WebDeps } from "./deps";
import type { EmailMessage } from "./email";

/**
 * Web sign-in without passwords:
 *  - email + 6-digit code (15 minutes, 5 tries counted atomically, 5 codes an hour and 10 a day
 *    per address, 10 an hour per network address);
 *  - a family invite link that creates an account for a parent who has no email;
 *  - a new sign-in link a family member can make for such a parent (managedByFamily).
 * Only hashes of codes, links and session tokens are stored.
 */

export const SESSION_DAYS = 180; // older people should not have to sign in again and again
const CODE_MINUTES = 15;
const CODE_TRIES = 5;
const CODES_PER_HOUR = 5;
const INVITE_DAYS = 14;
/** A sign-in link made by family for a parent: short-lived, one use, and a new one voids the old. */
const MEMBER_LINK_DAYS = 3;

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

export function hashSecret(secret: string): string {
  return createHmac("sha256", config.linkSecret).update(secret).digest("hex");
}
export function sessionId(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
function newSecret(): string {
  return randomBytes(24).toString("base64url");
}

export function normalizeEmail(raw: string): string | null {
  const e = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200 ? e : null;
}

const now = (deps: WebDeps) => deps.now?.() ?? new Date();

// ---------------- email codes ----------------

export type RequestCodeResult = { ok: true; email: string; devCode?: string } | { ok: false; reason: "invalid" | "rate" | "mail" };

export async function requestEmailCode(deps: WebDeps, rawEmail: string, opts: { ipKey?: string; lang?: Lang } = {}): Promise<RequestCodeResult> {
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false, reason: "invalid" };
  const t = now(deps);
  if ((await deps.store.countEmailCodes(email, new Date(t.getTime() - 60 * MIN))) >= CODES_PER_HOUR) {
    return { ok: false, reason: "rate" };
  }
  // Stop mail bombing: someone typing a victim's address over and over, or many addresses from one place.
  const perIp = LIMITS.codesPerIpPerHour;
  const perMail = LIMITS.codesPerEmailPerDay;
  if (
    (opts.ipKey && !(await withinLimit(deps.store, `code-ip:${opts.ipKey}`, perIp.window, perIp.limit))) ||
    !(await withinLimit(deps.store, `code-mail:${hashKey(email)}`, perMail.window, perMail.limit))
  ) {
    deps.log?.("security_rate_limited", { gate: "email_code" });
    return { ok: false, reason: "rate" };
  }
  let review = config.reviewLogin?.email === email ? config.reviewLogin : null;
  if (review) {
    // The code never changes, so it must never open an account that shares a family with real people.
    const account = await deps.store.getUserByEmail(email);
    if (account?.familyId && (await deps.store.countFamilyMembers(account.familyId)) > 1) {
      deps.log?.("security_review_login_refused");
      review = null;
    }
  }
  const code = review?.code ?? String(randomInt(0, 1_000_000)).padStart(6, "0");
  await deps.store.createLoginToken({
    id: newId(),
    secretHash: hashSecret(`${email}:${code}`),
    kind: "email_code",
    email,
    userId: null,
    familyId: null,
    name: null,
    createdBy: null,
    attempts: 0,
    expiresAt: new Date(t.getTime() + CODE_MINUTES * MIN).toISOString(),
    usedAt: null,
    createdAt: t.toISOString(),
  });
  if (review) {
    deps.log?.("review_login_requested");
    return { ok: true, email };
  }
  const msg: EmailMessage =
    opts.lang === "en"
      ? {
          to: email,
          lang: "en",
          subject: `Your code for Lettie: ${code}`,
          text: `Hello,\n\nYour code to sign in to Lettie is:\n\n${code}\n\nThe code works for ${CODE_MINUTES} minutes. Didn't ask for this? Then you can ignore this email.\n\nKind regards,\nLettie`,
          code,
        }
      : {
    to: email,
    subject: `Uw code voor Lettie: ${code}`,
    text: `Hallo,\n\nUw code om in te loggen bij Lettie is:\n\n${code}\n\nDe code werkt ${CODE_MINUTES} minuten. Heeft u dit niet zelf gevraagd? Dan kunt u deze mail negeren.\n\nGroet,\nLettie`,
    code,
      };
  try {
    // The stand-in only keeps mail in memory: outside test mode nobody would ever get the code.
    if (!deps.email.real && !config.codeOnScreen) throw new Error("no email service");
    await deps.email.send(msg);
  } catch (err) {
    deps.log?.("email_failed", { what: "code", error: String(err).slice(0, 120) });
    return { ok: false, reason: "mail" };
  }
  deps.log?.("web_code_sent");
  // Test mode only: without a real email service, show the code on screen.
  return { ok: true, email, devCode: !deps.email.real && config.codeOnScreen ? code : undefined };
}

export type VerifyCodeResult = { ok: true; user: User; isNew: boolean } | { ok: false; reason: "wrong" | "expired" | "too_many" };

export async function verifyEmailCode(deps: WebDeps, rawEmail: string, rawCode: string, lang: Lang = "nl"): Promise<VerifyCodeResult> {
  const email = normalizeEmail(rawEmail);
  const code = rawCode.replace(/\D/g, "");
  if (!email) return { ok: false, reason: "wrong" };
  const token = await deps.store.latestEmailCode(email);
  const t = now(deps);
  if (!token || new Date(token.expiresAt) < t) return { ok: false, reason: "expired" };
  if (token.attempts >= CODE_TRIES) return { ok: false, reason: "too_many" };
  // Every guess first claims one of the 5 tries, atomically. Without this, 1,000 guesses sent at
  // the same moment would all read "0 tries so far" and the limit would mean nothing.
  if (!(await deps.store.bumpLoginAttempts(token.id, token.attempts))) return { ok: false, reason: "wrong" };
  if (token.secretHash !== hashSecret(`${email}:${code}`)) {
    if (token.attempts + 1 >= CODE_TRIES) deps.log?.("security_code_locked");
    return { ok: false, reason: token.attempts + 1 >= CODE_TRIES ? "too_many" : "wrong" };
  }
  if (!(await deps.store.claimLoginToken(token.id, t.toISOString()))) return { ok: false, reason: "expired" };

  const existing = await deps.store.getUserByEmail(email);
  if (existing) return { ok: true, user: existing, isNew: false };
  const user = await deps.store.createUser({
    id: newId(),
    phone: "",
    email,
    name: null,
    lang,
    // The sign-in form asks for agreement before a code is sent.
    consentAt: t.toISOString(),
    freeUsed: await freeUsedBefore(deps.store, { email }),
    familyId: null,
    remindersOff: false,
    lastInboundAt: null,
    pendingMessage: null,
    createdAt: t.toISOString(),
    shareWithFamily: false,
    managedByFamily: false,
    keepAnswers: true,
    allowFamilyLink: true,
  });
  deps.log?.("web_user_created");
  return { ok: true, user, isNew: true };
}

/**
 * "Alles wissen". The person who pays (or the last one in the family) also stops the subscription:
 * without an account they could no longer do that themselves, and the debits would go on.
 */
export async function closeAccount(deps: Pick<WebDeps, "store" | "log">, provider: (currency: Family["currency"]) => PaymentProvider, user: User): Promise<void> {
  const family = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  if (family && (family.status === "active" || family.status === "past_due")) {
    if (isPayer(family, user) || (await deps.store.countFamilyMembers(family.id)) === 1) {
      await provider(family.currency).cancel(family);
      await deps.store.updateFamily(family.id, { status: "cancelled" });
    }
  }
  await deps.store.deleteUserData(user.id);
  deps.log?.("web_user_deleted");
}

// ---------------- sessions ----------------

export async function startSession(deps: WebDeps, userId: string): Promise<{ token: string; expires: Date }> {
  const token = randomBytes(32).toString("base64url");
  const t = now(deps);
  const expires = new Date(t.getTime() + SESSION_DAYS * DAY);
  await deps.store.createSession({ id: sessionId(token), userId, createdAt: t.toISOString(), expiresAt: expires.toISOString() });
  return { token, expires };
}

export async function userForSession(deps: WebDeps, token: string | undefined): Promise<User | null> {
  if (!token) return null;
  const session = await deps.store.getSession(sessionId(token));
  if (!session) return null;
  if (new Date(session.expiresAt) < now(deps)) {
    await deps.store.deleteSession(session.id);
    return null;
  }
  return deps.store.getUser(session.userId);
}

export async function endSession(deps: WebDeps, token: string | undefined) {
  if (token) await deps.store.deleteSession(sessionId(token));
}

/** Signs someone out on every other phone and browser, for instance one that a helper used. */
export async function endOtherSessions(deps: WebDeps, userId: string, token: string | undefined) {
  await deps.store.deleteOtherSessions(userId, token ? sessionId(token) : null);
  deps.log?.("web_signed_out_elsewhere");
}

// ---------------- family invites and sign-in links ----------------

async function makeToken(deps: WebDeps, data: Pick<LoginToken, "kind" | "userId" | "familyId" | "name" | "createdBy">) {
  const secret = newSecret();
  const t = now(deps);
  const days = data.kind === "link" ? MEMBER_LINK_DAYS : INVITE_DAYS;
  await deps.store.createLoginToken({
    id: newId(),
    secretHash: hashSecret(secret),
    email: null,
    attempts: 0,
    expiresAt: new Date(t.getTime() + days * DAY).toISOString(),
    usedAt: null,
    createdAt: t.toISOString(),
    ...data,
  });
  return secret;
}

async function usableToken(deps: WebDeps, secret: string, kind: LoginToken["kind"]) {
  if (!secret || secret.length > 100) return null;
  const token = await deps.store.getLoginTokenByHash(hashSecret(secret));
  if (!token || token.kind !== kind || token.usedAt || new Date(token.expiresAt) < now(deps)) return null;
  return token;
}

/** Makes sure the user has a family (pending until someone pays) and returns it. */
export async function ensureFamily(deps: WebDeps, user: User) {
  if (user.familyId) {
    const family = await deps.store.getFamily(user.familyId);
    // A cancelled family is kept while it still has bought questions, so they aren't lost.
    if (family && (!hasEnded(family, deps.now?.()) || (await creditsLeft(deps.store, family.id)) > 0)) return { user, family };
  }
  const family = await createPendingFamily(deps.store, { email: user.email ?? null, currency: "EUR" });
  // Coming from another family, what they allowed there stays behind.
  const updated = user.familyId ? await moveToFamily(deps.store, user, family.id) : await deps.store.updateUser(user.id, { familyId: family.id });
  return { user: updated, family };
}

export type InviteResult = { ok: true; secret: string } | { ok: false; reason: "name" | "full" | "rate" | "paywall" };

export async function createInvite(deps: WebDeps, inviter: User, rawName: string): Promise<InviteResult> {
  const name = rawName.trim().slice(0, 40);
  if (!name) return { ok: false, reason: "name" };
  const { window, limit } = LIMITS.invitesPerUserPerDay;
  if (!(await withinLimit(deps.store, `invite:${inviter.id}`, window, limit))) {
    deps.log?.("security_rate_limited", { gate: "invite" });
    return { ok: false, reason: "rate" };
  }
  const { family } = await ensureFamily(deps, inviter);
  if ((await seatsTaken(deps.store, family)) >= seatsFor(family)) return { ok: false, reason: "full" };
  // Family is paid, with one free invite per person to try it.
  if ((await claimFeature(deps.store, inviter, "family", isPaying(family, deps.now?.()))) === "no") return { ok: false, reason: "paywall" };
  const secret = await makeToken(deps, { kind: "invite", familyId: family.id, name, createdBy: inviter.id, userId: null });
  deps.log?.("web_invite_created");
  return { ok: true, secret };
}

export async function peekInvite(deps: WebDeps, secret: string) {
  const token = await usableToken(deps, secret, "invite");
  if (!token?.familyId) return null;
  const family = await deps.store.getFamily(token.familyId);
  if (!family || hasEnded(family, deps.now?.())) return null;
  const inviter = token.createdBy ? await deps.store.getUser(token.createdBy) : null;
  return { name: token.name ?? "", inviterName: inviter?.name ?? null, familyId: family.id };
}

export type RedeemInviteResult = { ok: true; user: User } | { ok: false; reason: "invalid" | "full" | "consent" | "payer" };

/**
 * Accepts an invite. With `existing` (someone already signed in), that account joins the family.
 * Otherwise a new account is made for the invitee, who can be signed in again by family later.
 */
export async function redeemInvite(
  deps: WebDeps,
  secret: string,
  opts: { consent: boolean; shareWithFamily: boolean; allowFamilyLink?: boolean; existing?: User | null; lang?: Lang },
): Promise<RedeemInviteResult> {
  if (!opts.consent) return { ok: false, reason: "consent" };
  const token = await usableToken(deps, secret, "invite");
  if (!token?.familyId) return { ok: false, reason: "invalid" };
  if (opts.existing?.familyId === token.familyId) {
    await deps.store.claimLoginToken(token.id, now(deps).toISOString());
    return { ok: true, user: opts.existing };
  }
  const family = await deps.store.getFamily(token.familyId);
  if (!family || hasEnded(family, deps.now?.())) return { ok: false, reason: "invalid" };
  if (opts.existing && (await paysForFamily(deps.store, opts.existing))) return { ok: false, reason: "payer" };
  if ((await seatsTaken(deps.store, family)) >= seatsFor(family)) return { ok: false, reason: "full" };
  const t = now(deps).toISOString();
  // One invite, one account: two taps at once (or a forwarded link) can't both create one.
  if (!(await deps.store.claimLoginToken(token.id, t))) return { ok: false, reason: "invalid" };
  let user: User;
  if (opts.existing) {
    // Someone who already has letters here: the new family may only sign them in if they ticked that now.
    const mayLink = !!opts.existing.managedByFamily && opts.allowFamilyLink === true;
    user = await moveToFamily(deps.store, opts.existing, token.familyId, {
      shareWithFamily: opts.shareWithFamily,
      familyLinkBy: mayLink ? token.createdBy : null,
    });
    if (mayLink) user = await deps.store.updateUser(user.id, { allowFamilyLink: true });
  } else {
    user = await deps.store.createUser({
      id: newId(),
      phone: "",
      email: null,
      name: token.name,
      lang: opts.lang ?? "nl",
      consentAt: t,
      freeUsed: 0,
      familyId: token.familyId,
      remindersOff: false,
      lastInboundAt: null,
      pendingMessage: null,
      createdAt: t,
      shareWithFamily: opts.shareWithFamily,
      managedByFamily: true,
      keepAnswers: true,
      allowFamilyLink: opts.allowFamilyLink ?? true,
      familyLinkBy: token.createdBy,
    });
  }
  deps.log?.("web_invite_accepted");
  return { ok: true, user };
}

/**
 * May `helper` make a sign-in link for this member? Such a link opens all their letters, so only the
 * person who set the account up may, as the invitation says. Not just anyone who is in the family.
 */
export function maySignInFor(helper: Pick<User, "id" | "familyId">, member: User): boolean {
  return (
    !!helper.familyId &&
    member.familyId === helper.familyId &&
    member.id !== helper.id &&
    !!member.managedByFamily &&
    member.allowFamilyLink !== false &&
    member.familyLinkBy === helper.id
  );
}

/** Whoever set up a parent's account makes a fresh sign-in link for them (new phone, lost session). */
export async function createMemberLink(deps: WebDeps, helper: User, memberId: string): Promise<string | null> {
  const member = await deps.store.getUser(memberId);
  if (!member || !maySignInFor(helper, member)) return null;
  const { window, limit } = LIMITS.memberLinksPerUserPerDay;
  if (!(await withinLimit(deps.store, `member-link:${helper.id}`, window, limit))) {
    deps.log?.("security_rate_limited", { gate: "member_link" });
    return null;
  }
  // Only the newest link works: making a new one voids any older one still lying around in a chat.
  await deps.store.revokeMemberLinks(member.id);
  deps.log?.("web_member_link_created");
  return makeToken(deps, { kind: "link", userId: member.id, familyId: null, name: null, createdBy: helper.id });
}

export async function redeemMemberLink(deps: WebDeps, secret: string): Promise<User | null> {
  const token = await usableToken(deps, secret, "link");
  if (!token?.userId) return null;
  if (!(await deps.store.claimLoginToken(token.id, now(deps).toISOString()))) return null;
  const user = await deps.store.getUser(token.userId);
  const helper = token.createdBy ? await deps.store.getUser(token.createdBy) : null;
  // Since this link was made, the parent may have switched links off, or either may have left the family.
  if (!user || !helper || !maySignInFor(helper, user)) return null;
  return user;
}

/** Leaves the family. Whoever pays for a running plan has to stop that first. */
export async function leaveFamily(deps: WebDeps, user: User): Promise<"ok" | "payer"> {
  if (await paysForFamily(deps.store, user)) return "payer";
  await moveToFamily(deps.store, user, null);
  return "ok";
}
