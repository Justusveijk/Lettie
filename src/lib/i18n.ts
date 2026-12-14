import { config, type Lang } from "./config";
import type { ScamVerdict } from "./types";

/**
 * Every sentence Lettie sends in the chat. Dutch uses "u": most users are 65+.
 * Keep each message short: one WhatsApp message per check (cost and clarity).
 */

const nl = {
  welcome: (free: number) =>
    `Hallo, ik ben Lettie. 👋\n\nStuur mij een foto van een brief, een screenshot van een vreemd bericht, of een spraakbericht. Ik leg in gewone taal uit wat het is en wat u moet doen.\n\nWat gebeurt er met uw bericht? Ik lees het alleen om u te antwoorden. Foto's bewaar ik niet. Uw gegevens blijven in Europa en worden niet gebruikt om AI te trainen. U kunt alles wissen met: WIS ALLES.\n\nDe eerste ${free} vragen zijn gratis. Gaat u akkoord?`,
  consentYes: "Ja, akkoord",
  consentNo: "Nee",
  consentThanks: "Dank u. Stuur gerust uw brief of bericht.",
  consentThanksPending: "Dank u. Ik kijk nu naar wat u stuurde…",
  consentDeclined:
    "Dat is goed. Ik heb niets gelezen en niets bewaard. Wilt u het later toch proberen? Stuur dan gewoon een bericht.",
  needConsent: "Ik lees uw bericht pas als u akkoord gaat. Tik op ‘Ja, akkoord’ hierboven, of stuur JA.",
  help: (free: number) =>
    `Zo werkt Lettie:\n• Stuur een foto van een brief: ik leg uit wat het is, wat u moet doen en wanneer.\n• Stuur een vreemd bericht of screenshot: ik zeg of ik oplichting zie.\n• Spreek een vraag in.\n\nHandige woorden:\nWIS ALLES – al uw gegevens wissen\nSTOP – geen herinneringen meer\nENGLISH – switch to English\n\n${free} vragen zijn gratis. Vragen? Mail ${config.supportEmail}.`,
  deleted:
    "Klaar. Al uw gegevens bij Lettie zijn gewist: berichten, samenvattingen en herinneringen. Stuurt u weer een bericht, dan begint u opnieuw.",
  remindersOff: "Goed, u krijgt geen herinneringen meer. Stuur HERINNERINGEN AAN om ze weer aan te zetten.",
  remindersOn: "Herinneringen staan weer aan.",
  langSwitched: "Ik praat vanaf nu Nederlands met u.",
  unsupported:
    "Dit soort bericht kan ik nog niet lezen. Stuur een foto, een screenshot, een PDF, tekst of een spraakbericht.",
  voiceUnavailable:
    "Spraakberichten kan ik op dit moment niet beluisteren. Wilt u uw vraag typen, of een foto sturen?",
  readError:
    "Sorry, dat lukte niet. Probeert u het nog eens? Maak de foto bij goed licht, met de hele brief erop.",
  paywall: (link: string, free: number) =>
    `U heeft uw ${free} gratis vragen gebruikt. Fijn dat Lettie u kon helpen!\n\nMet het gezinsabonnement stelt u onbeperkt vragen, voor uzelf en tot 5 familieleden. Het kost ${eur(config.priceEurCents)} per maand en is maandelijks opzegbaar.\n\nBetalen kan hier, met iDEAL: ${link}\n\nUw kind of kleinkind kan ook voor u betalen via vraaglettie.nl.`,
  lastFree: "Dit was uw laatste gratis vraag. Daarna kunt u een abonnement nemen.",
  remindButton: "Herinner mij",
  noThanksButton: "Nee, dank u",
  reminderSet: (date: string, what: string) =>
    `Komt goed. Op ${date} stuur ik u een herinnering: ${what}.`,
  reminderSkipped: "Prima, geen herinnering.",
  reminderTooLate:
    "Die datum is al bijna voorbij, dus een herinnering heeft geen zin meer. Regel het liefst vandaag nog.",
  linked: "Welkom! Iemand uit uw familie heeft Lettie voor u geregeld. U kunt onbeperkt vragen stellen.",
  linkFull: "Dit gezinsabonnement is al vol (6 nummers). Vraag degene die betaalde om hulp.",
  linkUnknown: "Die code ken ik niet. Controleer de code, of stuur gewoon uw vraag.",
  paymentDone: "Gelukt! Uw abonnement is actief. U kunt nu onbeperkt vragen stellen.",
  notAllowedCountry: "",
  scamLabel: {
    scam_signs: "🚩 Tekenen van oplichting gevonden",
    be_careful: "⚠️ Wees voorzichtig",
    no_warning_signs: "✅ Geen waarschuwingstekens gevonden",
  } satisfies Record<ScamVerdict, string>,
  scamFooter:
    "Twijfelt u? Bel het bedrijf zelf, op het nummer van uw pas of afschrift. Nooit het nummer uit het bericht.",
  footer: "Lettie geeft uitleg, geen juridisch of financieel advies.",
};

type Messages = typeof nl;

const en: Messages = {
  welcome: (free) =>
    `Hi, I'm Lettie. 👋\n\nSend me a photo of a letter, a screenshot of a strange message, or a voice note. I'll explain in plain words what it is and what to do.\n\nWhat happens to your message? I only read it to answer you. I don't keep photos. Your data stays in Europe and is never used to train AI. You can erase everything with: DELETE ALL.\n\nYour first ${free} questions are free. Do you agree?`,
  consentYes: "Yes, I agree",
  consentNo: "No",
  consentThanks: "Thank you. Go ahead and send your letter or message.",
  consentThanksPending: "Thank you. I'm looking at what you sent…",
  consentDeclined:
    "That's fine. I haven't read or kept anything. If you change your mind, just send a message.",
  needConsent: "I only read your message once you agree. Tap 'Yes, I agree' above, or send YES.",
  help: (free) =>
    `How Lettie works:\n• Send a photo of a letter: I explain what it is, what to do and by when.\n• Send a strange message or screenshot: I tell you if I see scam signs.\n• Ask by voice note.\n\nUseful words:\nDELETE ALL – erase all your data\nSTOP – no more reminders\nNEDERLANDS – Nederlands praten\n\n${free} questions are free. Questions? Email ${config.supportEmail}.`,
  deleted:
    "Done. Everything Lettie had about you is erased: messages, summaries and reminders. If you write again, you start fresh.",
  remindersOff: "OK, no more reminders. Send REMINDERS ON to turn them back on.",
  remindersOn: "Reminders are on again.",
  langSwitched: "I'll speak English with you from now on.",
  unsupported: "I can't read this kind of message yet. Send a photo, screenshot, PDF, text or voice note.",
  voiceUnavailable: "I can't listen to voice notes right now. Could you type your question or send a photo?",
  readError: "Sorry, that didn't work. Could you try again? Take the photo in good light with the whole letter in view.",
  paywall: (link, free) =>
    `You've used your ${free} free questions. Glad Lettie could help!\n\nWith the family plan you can ask as much as you like, for yourself and up to 5 family members. It's ${eur(config.priceEurCents)} a month, cancel any month.\n\nPay here: ${link}\n\nA son or daughter can also pay for you at vraaglettie.nl.`,
  lastFree: "That was your last free question. After this you can take a subscription.",
  remindButton: "Remind me",
  noThanksButton: "No, thanks",
  reminderSet: (date, what) => `Will do. On ${date} I'll send you a reminder: ${what}.`,
  reminderSkipped: "Fine, no reminder.",
  reminderTooLate: "That date has almost passed, so a reminder won't help. Best to sort it out today.",
  linked: "Welcome! Someone in your family set up Lettie for you. You can ask as much as you like.",
  linkFull: "This family plan is already full (6 numbers). Please ask the person who paid.",
  linkUnknown: "I don't recognise that code. Please check it, or just send your question.",
  paymentDone: "Done! Your subscription is active. You can now ask as much as you like.",
  notAllowedCountry:
    "Hi, I'm Lettie. On WhatsApp I can only help people with a Dutch or Belgian number for now. In the US, please use asklettie.com.",
  scamLabel: {
    scam_signs: "🚩 Scam signs found",
    be_careful: "⚠️ Be careful",
    no_warning_signs: "✅ No warning signs found",
  },
  scamFooter:
    "Not sure? Call the company yourself, on the number from your card or statement. Never the number in the message.",
  footer: "Lettie explains; it doesn't give legal or financial advice.",
};

export const messages: Record<Lang, Messages> = { nl, en };

export function t(lang: Lang): Messages {
  return messages[lang];
}

export function eur(cents: number): string {
  return `€${(cents / 100).toFixed(2).replace(".", ",")}`;
}

/** Long readable date, e.g. "vrijdag 15 januari". */
export function formatDate(isoDate: string, lang: Lang): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  return d.toLocaleDateString(lang === "nl" ? "nl-NL" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

export function defaultLangForPhone(phone: string): Lang {
  // Dutch and Flemish numbers get Dutch; everyone else English.
  return phone.startsWith("31") || phone.startsWith("32") ? "nl" : "en";
}
