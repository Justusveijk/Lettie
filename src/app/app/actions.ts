"use server";

import { appStoreOf } from "@/lib/app-stores";
import { refresh, revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { creditsLeft, ipKey, withinLimit } from "@/lib/limits";
import { closeAccount, createInvite, createMemberLink, ensureFamily, leaveFamily, redeemInvite, redeemMemberLink, requestEmailCode, verifyEmailCode } from "@/lib/web/accounts";
import { getWebDeps } from "@/lib/web/deps";
import { addOwnReminder, ANSWER_GRACE_HOURS, deleteReminder, remindFromCheck, setReminderDone } from "@/lib/web/reminders";
import { reportAnswer } from "@/lib/web/reports";
import type { Lang } from "@/lib/config";
import { isCountry, isTimeZone } from "@/lib/countries";
import { mustBegin, sayIn } from "@/lib/lang";
import { chosenLang, pageLang, rememberLang } from "@/lib/web/page-lang";
import { currentUser, requireUser, signIn, signOut, signOutElsewhere } from "@/lib/web/session";
import { getDeps, getPaymentProvider } from "@/lib/deps";
import { isPaying } from "@/lib/plan";
import { checkPayments, withdraw, withdrawPack } from "@/lib/web/payments";
import { changeExtraSeats } from "@/lib/seats";

/* Every action reads the session itself: never trust ids from the browser without checking ownership. */

const str = (f: FormData, k: string) => String(f.get(k) ?? "");

// ---------------- sign in ----------------

export type LoginState =
  | { step: "email"; error?: string; email?: string }
  | { step: "code"; email: string; error?: string; devCode?: string };

export async function loginAction(prev: LoginState, form: FormData): Promise<LoginState> {
  const deps = getWebDeps();
  const lang = await pageLang();
  const say = sayIn(lang);
  if (form.get("intent") === "restart") return { step: "email" };

  if (prev.step === "email" || form.get("intent") === "resend") {
    const email = prev.step === "code" ? prev.email : str(form, "email");
    if (prev.step === "email" && !form.get("agree")) {
      return { step: "email", email, error: say("Zet eerst een vinkje bij de voorwaarden en de privacyverklaring.", "Tick the box for the terms and the privacy statement first.") };
    }
    const res = await requestEmailCode(deps, email, { ipKey: ipKey(await headers()), lang });
    if (!res.ok) {
      return {
        step: "email",
        email,
        error:
          res.reason === "invalid"
            ? say("Dit e-mailadres klopt niet. Kijkt u het nog even na?", "This email address isn’t right. Please check it.")
            : res.reason === "mail"
              ? say("De mail met de code kon niet worden verstuurd. Probeer het zo nog eens.", "The email with the code couldn’t be sent. Please try again in a moment.")
              : say("U heeft al veel codes gevraagd. Probeer het over een uur opnieuw.", "You’ve asked for many codes. Please try again in an hour."),
      };
    }
    return { step: "code", email: res.email, devCode: res.devCode };
  }

  const res = await verifyEmailCode(deps, prev.email, str(form, "code"), lang);
  if (!res.ok) {
    const error =
      res.reason === "wrong"
        ? say("Deze code klopt niet. Kijk nog eens goed in uw mail.", "This code isn’t right. Please check your email again.")
        : res.reason === "expired"
          ? say("Deze code is verlopen. Vraag een nieuwe code.", "This code has expired. Ask for a new code.")
          : say("Te vaak een verkeerde code. Vraag een nieuwe code.", "Wrong code too many times. Ask for a new code.");
    return { ...prev, error };
  }
  await signIn(res.user.id);
  // Tapped "English" or "Nederlands" on the sign-in page: the app goes on in that language.
  const chosen = await chosenLang();
  const user = chosen && chosen !== res.user.lang ? await deps.store.updateUser(res.user.id, { lang: chosen }) : res.user;
  revalidatePath("/app", "layout");
  redirect(mustBegin(user) ? "/app/begin" : "/app");
}

/** The language button on the pages before the app itself. */
export async function setLangAction(form: FormData) {
  const lang = langFrom(form) ?? "nl";
  await rememberLang(lang);
  const user = await currentUser();
  if (user && user.lang !== lang) await getWebDeps().store.updateUser(user.id, { lang });
  revalidatePath("/app", "layout");
}

export async function logoutAction() {
  await signOut();
  redirect("/app/inloggen");
}

export async function acceptInviteAction(form: FormData) {
  const deps = getWebDeps();
  const secret = str(form, "t");
  const existing = form.get("join") === "me" ? await currentUser() : null;
  const res = await redeemInvite(deps, secret, {
    consent: !!form.get("agree"),
    shareWithFamily: !!form.get("share"),
    allowFamilyLink: !!form.get("relink"),
    existing,
    lang: await pageLang(),
  });
  if (!res.ok) redirect(`/app/welkom?t=${encodeURIComponent(secret)}&fout=${res.reason}`);
  if (!existing) await signIn(res.user.id);
  // Whoever used to help with this account may still be signed in to it somewhere.
  else if (existing.managedByFamily && existing.familyId !== res.user.familyId) await signOutElsewhere(existing.id);
  redirect(existing ? "/app/familie" : "/app/begin");
}

export async function memberLinkLoginAction(form: FormData) {
  const user = await redeemMemberLink(getWebDeps(), str(form, "t"));
  if (!user) redirect(`/app/link?fout=1`);
  await signIn(user.id);
  redirect("/app");
}

// ---------------- reminders ----------------

export async function remindFromCheckAction(form: FormData) {
  const user = await requireUser();
  await remindFromCheck(getWebDeps(), user, str(form, "checkId"));
  refresh();
}

export type ReminderFormState = { ok?: boolean; taste?: boolean; error?: string };

export async function addReminderAction(_prev: ReminderFormState, form: FormData): Promise<ReminderFormState> {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const res = await addOwnReminder(getWebDeps(), user, {
    what: str(form, "what"),
    date: str(form, "date"),
    daysBefore: Number(form.get("before") ?? 1),
  });
  if (!res.ok) {
    return {
      error:
        res.reason === "past"
          ? say("Die datum is al voorbij.", "That date has already passed.")
          : res.reason === "paywall"
            ? say("U heeft uw gratis herinnering al gebruikt. Met het gezinsabonnement zet u er zoveel als u wilt.", "You’ve already used your free reminder. With the family plan you can set as many as you like.")
            : say("Vul in waaraan u herinnerd wilt worden, en een datum.", "Fill in what to remind you of, and a date."),
    };
  }
  refresh();
  return { ok: true, taste: res.taste };
}

export async function toggleReminderAction(form: FormData) {
  const user = await requireUser();
  await setReminderDone(getWebDeps(), user, str(form, "id"), form.get("done") === "1");
  refresh();
}

export async function deleteReminderAction(form: FormData) {
  const user = await requireUser();
  await deleteReminder(getWebDeps(), user, str(form, "id"));
  refresh();
}

// ---------------- family ----------------

export type InviteState = { secret?: string; name?: string; error?: string };

export async function inviteAction(_prev: InviteState, form: FormData): Promise<InviteState> {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const name = str(form, "name");
  const res = await createInvite(getWebDeps(), user, name);
  if (!res.ok) {
    return {
      error:
        res.reason === "name"
          ? say("Vul een naam in.", "Fill in a name.")
          : res.reason === "rate"
            ? say("U heeft vandaag al veel uitnodigingen gemaakt. Probeer het morgen opnieuw.", "You’ve made many invitations today. Please try again tomorrow.")
            : res.reason === "paywall"
              ? say("U heeft uw gratis uitnodiging al gebruikt. Met het gezinsabonnement doet uw hele gezin mee.", "You’ve already used your free invitation. With the family plan your whole family can join.")
              : say("Uw gezin is vol. Bij Abonnement kunt u een plek erbij nemen.", "Your family is full. Under Plan you can add a place."),
    };
  }
  refresh();
  return { secret: res.secret, name: name.trim() };
}

export type MemberLinkState = { secret?: string; memberId?: string; error?: string };

export async function memberLinkAction(_prev: MemberLinkState, form: FormData): Promise<MemberLinkState> {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const memberId = str(form, "memberId");
  const secret = await createMemberLink(getWebDeps(), user, memberId);
  if (!secret) return { error: say("Dat lukte niet.", "That didn’t work."), memberId };
  return { secret, memberId };
}

/** Makes the family (and with it the WhatsApp link for a parent) if there isn't one yet. */
export async function familyLinkAction() {
  const user = await requireUser();
  await ensureFamily(getWebDeps(), user);
  redirect("/app/familie#whatsapp");
}

export async function leaveFamilyAction() {
  const user = await requireUser();
  if ((await leaveFamily(getWebDeps(), user)) === "payer") redirect("/app/familie?fout=betaler");
  // A helper in that family may still be signed in to this account somewhere.
  if (user.managedByFamily) await signOutElsewhere(user.id);
  redirect("/app/familie");
}

/** One paid place more or less (plan page). */
export async function seatsAction(form: FormData) {
  const user = await requireUser();
  const family = user.familyId ? await getWebDeps().store.getFamily(user.familyId) : null;
  const res = await changeExtraSeats(getWebDeps(), getPaymentProvider(family?.currency ?? "EUR"), user, form.get("delta") === "-1" ? -1 : 1);
  redirect(`/app/abonnement?plek=${res.ok ? "ok" : res.reason}`);
}

/**
 * Before buying in the phone app: which family pays. Null when `newPlan` and the family already has the
 * plan, so nobody buys it twice. A family whose app store plan ended is used again, with everyone in it.
 */
export async function storeAccountAction(newPlan: boolean): Promise<string | null> {
  const user = await requireUser();
  const deps = getWebDeps();
  const current = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  const family = current && appStoreOf(current) ? current : (await ensureFamily(deps, user)).family;
  return newPlan && isPaying(family) && family.status !== "cancelled" ? null : family.id;
}

/** After the bank: has the payment come in? Asks the payment service itself, at most 60 times an hour per person. */
export async function checkPaymentAction(kind: "plan" | "pack"): Promise<boolean> {
  const user = await requireUser();
  const deps = getDeps();
  const paid = async () => {
    const family = user.familyId ? await deps.store.getFamily(user.familyId) : null;
    if (!family) return false;
    return kind === "pack" ? (await creditsLeft(deps.store, family.id)) > 0 : family.status === "active" && isPaying(family);
  };
  if (await paid()) return true;
  const family = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  if (!family || !(await withinLimit(deps.store, `payment-check:${user.id}`, 3600, 60))) return false;
  await checkPayments(deps, getPaymentProvider(family.currency), family);
  return paid();
}

/** "Overeenkomst herroepen", after the confirmation step. */
export async function withdrawAction(form: FormData) {
  const user = await requireUser();
  const deps = getDeps();
  const family = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  let done = false;
  try {
    if (family) {
      done =
        form.get("what") === "pack"
          ? (await withinLimit(deps.store, `withdraw:${user.id}`, 24 * 3600, 3)) && (await withdrawPack(deps, family, user))
          : await withdraw(deps, getPaymentProvider(family.currency), family, user);
    }
  } catch (err) {
    deps.log?.("withdraw_failed", { error: String(err).slice(0, 120) });
  }
  redirect(`/app/abonnement/herroepen?${done ? "klaar" : "fout"}=1`);
}

// ---------------- settings ----------------

/** The parts of a form about how and where someone uses Lettie. What the form didn't ask stays as it was. */
function langFrom(form: FormData): Lang | null {
  const lang = form.get("lang");
  return lang === "nl" || lang === "en" ? lang : null;
}
function personal(form: FormData) {
  const [address, country, timezone, lang] = [form.get("address"), form.get("country"), form.get("timezone"), langFrom(form)];
  return {
    ...(address === "u" || address === "je" ? { addressForm: address as "u" | "je" } : {}),
    ...(isCountry(country) ? { country } : {}),
    ...(isTimeZone(timezone) ? { timezone } : {}),
    ...(lang ? { lang } : {}),
  };
}

/** The welcome screen: name, "u" or "je", and country. Asked once; all can be changed under settings. */
export async function beginAction(form: FormData) {
  const user = await requireUser();
  await getWebDeps().store.updateUser(user.id, {
    name: str(form, "name").trim().slice(0, 40) || null,
    ...personal(form),
  });
  revalidatePath("/app", "layout"); // the layout tells client components "u" or "je"
  redirect("/app?nieuw=1");
}

export async function settingsAction(form: FormData) {
  const user = await requireUser();
  const name = str(form, "name").trim().slice(0, 40);
  const deps = getWebDeps();
  const keepAnswers = !!form.get("keep");
  const mayBeLinked = !!user.managedByFamily && !!user.familyLinkBy;
  await deps.store.updateUser(user.id, {
    name: name || null,
    shareWithFamily: !!form.get("share"),
    remindersOff: !form.get("reminders"),
    keepAnswers,
    ...personal(form),
    ...(mayBeLinked ? { allowFamilyLink: !!form.get("relink") } : {}),
  });
  // Sign-in links switched off: links already made stop working, and whoever used one is signed out.
  if (mayBeLinked && user.allowFamilyLink !== false && !form.get("relink")) {
    await deps.store.revokeMemberLinks(user.id);
    await signOutElsewhere(user.id);
  }
  // Turning saving off: older answers go now, newer ones after a day (so the latest answer stays readable).
  if (!keepAnswers && user.keepAnswers !== false) {
    await deps.store.forgetAnswers(new Date(Date.now() - ANSWER_GRACE_HOURS * 3600 * 1000), user.id);
  }
  const lang = langFrom(form);
  if (lang) await rememberLang(lang);
  revalidatePath("/app", "layout");
  redirect("/app/instellingen?opgeslagen=1");
}

export async function signOutElsewhereAction() {
  const user = await requireUser();
  await signOutElsewhere(user.id);
  redirect("/app/instellingen?elders=1#uitloggen");
}

export async function deleteAccountAction(form: FormData) {
  const user = await requireUser();
  // Both, also when the language was just switched.
  if (!["WIS ALLES", "DELETE ALL"].includes(str(form, "confirm").trim().toUpperCase())) redirect("/app/instellingen?wis=fout#wissen");
  // Before signing out: if stopping the subscription fails, they can still try again.
  await closeAccount(getWebDeps(), getPaymentProvider, user);
  await signOut();
  redirect("/app/inloggen?gewist=1");
}

export interface ReportState {
  sent?: boolean;
  error?: string;
}

/** "Dit antwoord klopt niet": goes to the people behind Lettie (src/lib/web/reports.ts). */
export async function reportAnswerAction(_: ReportState, form: FormData): Promise<ReportState> {
  const user = await requireUser();
  const say = sayIn(user.lang);
  const deps = getWebDeps();
  const what = str(form, "what").trim().slice(0, 1000);
  if (!what) return { error: say("Schrijf kort wat er niet klopt.", "Write briefly what is wrong.") };
  const check = await deps.store.getCheck(str(form, "checkId"));
  if (!check || check.userId !== user.id) return { error: say("Dit antwoord bestaat niet meer.", "This answer no longer exists.") };
  const ok = (await withinLimit(deps.store, `report:${user.id}`, 24 * 3600, 10)) && (await reportAnswer(deps, user, check, what));
  if (!ok) return { error: say("Versturen lukt nu niet. Probeer het later nog eens.", "Sending doesn’t work right now. Please try again later.") };
  return { sent: true };
}
