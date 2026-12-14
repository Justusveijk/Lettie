import { config, type Lang } from "./config";
import type { MonthSummary } from "./plan";
import type { ScamVerdict } from "./types";

/**
 * Every sentence Lettie sends in the chat. Dutch uses "u": most users are 65+.
 * Keep each message short: one WhatsApp message per check (cost and clarity).
 */

const nl = {
  welcome: (free: number) =>
    `Hallo, ik ben Lettie!\n\nKrijgt u een brief die u niet snapt, of een bericht dat niet lekker voelt? Stuur mij een foto, een screenshot of een spraakbericht. Ik vertel u in gewone woorden wat het is en wat u moet doen.\n\nUw post blijft van u: ik lees alleen mee om u te antwoorden, bewaar geen foto's en uw gegevens blijven in Europa. Met WIS ALLES is alles weg.\n\nElke maand zijn ${free} vragen gratis. Zullen we beginnen?`,
  consentYes: "Ja, graag",
  consentNo: "Nee, dank u",
  consentThanks: "Fijn! Stuur maar een foto van de brief of het bericht. Het werkt het best met de hele pagina in beeld, bij goed licht.",
  welcomeBack: "Fijn dat u er weer bent! Stuur gerust een foto van een brief of een bericht waar u over twijfelt.",
  greeting: "Hallo! Waar kan ik u mee helpen? Stuur gerust een foto van een brief, of een bericht waar u niet zeker van bent.",
  thanks: "Graag gedaan! Ik ben er als u weer iets krijgt waar u over twijfelt.",
  intentLetter: "Stuur maar een foto van de brief. Zorg dat de hele pagina in beeld is en dat er genoeg licht is. Zijn het meer pagina's? Stuur ze dan na elkaar.",
  intentScam: "Stuur mij het bericht maar door, of maak een screenshot. Dan kijk ik met u mee. Klik intussen nergens op en betaal niets.",
  price: (free: number) =>
    `Elke maand zijn ${free} vragen gratis. Wilt u meer? Het gezinsabonnement kost ${eur(config.priceEurCents)} per maand: onbeperkt vragen, herinneringen voor uw brieven, winkels laten checken, en tot 6 telefoonnummers in uw gezin. U kunt elke maand opzeggen. Uw kind of kleinkind kan het ook voor u regelen via ${config.siteHost}.`,
  consentThanksPending: "Dank u. Ik kijk nu naar wat u stuurde…",
  consentDeclined:
    "Dat is goed. Ik heb niets gelezen en niets bewaard. Wilt u het later toch proberen? Stuur dan gewoon een bericht.",
  needConsent: "Ik lees uw bericht pas als u akkoord gaat. Tik op ‘Ja, graag’ hierboven, of stuur JA.",
  help: (free: number) =>
    `Zo werkt Lettie:\n• Stuur een foto van een brief: ik leg uit wat het is, wat u moet doen en wanneer.\n• Stuur een vreemd bericht of screenshot: ik zeg of ik oplichting zie.\n• Twijfelt u over een webwinkel of een aanbieding op Instagram of Facebook? Stuur een screenshot of de link: ik zoek uit of u er veilig kunt kopen.\n• Spreek een vraag in.\n\nHandige woorden:\nWIS ALLES – al uw gegevens wissen\nSTOP – geen herinneringen meer\nENGLISH – switch to English\n\nElke maand zijn ${free} vragen gratis. Hulp nodig omdat u al bent opgelicht? Dat is altijd gratis. Vragen? Mail ${config.supportEmail}.`,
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
  paywall: (link: string, free: number, done: MonthSummary, resetsOn: string) =>
    `${helpedNl(done)}U heeft uw ${free} gratis vragen van deze maand gebruikt. Op ${resetsOn} krijgt u er weer ${free}.\n\nWilt u niet wachten? Met het gezinsabonnement:\n• stelt u onbeperkt vragen\n• herinnert Lettie u op tijd aan betaaldata\n• checkt Lettie webwinkels en aanbiedingen voor u\n• kan uw hele gezin meedoen, tot 6 nummers\n\nHet kost ${eur(config.priceEurCents)} per maand en is maandelijks opzegbaar. Betalen kan hier, met iDEAL: ${link}\n\nUw kind of kleinkind kan ook voor u betalen via ${config.siteHost}. Bent u al opgelicht? Stuur het gerust, daar help ik altijd gratis mee.`,
  lastFree: (resetsOn: string) => `Dit was uw laatste gratis vraag van deze maand. Op ${resetsOn} krijgt u er weer nieuwe.`,
  aftermath:
    "Wat vervelend. Snel handelen helpt, dus doe dit nu:\n\n1. Bel direct uw bank, op het nummer op uw bankpas of de website van de bank. Zeg dat u bent opgelicht; de bank kan betalingen soms nog tegenhouden en uw pas blokkeren.\n2. Heeft u een code, wachtwoord of DigiD gegeven? Verander dat wachtwoord meteen, en meld misbruik van DigiD via digid.nl.\n3. Reageer niet meer op de oplichter en klik nergens meer op.\n4. Doe aangifte bij de politie, via politie.nl of 0900-8844. Bewaar screenshots van de berichten.\n5. Meld het bij de Fraudehelpdesk (fraudehelpdesk.nl). Die helpt ook verder.\n\nU bent niet de enige, en het is niet uw schuld. Wilt u, stuur me dan een screenshot van het bericht, dan kijk ik mee.",
  shopTaste: "Dit was uw gratis proef van de winkelcheck. Met het gezinsabonnement checkt Lettie elke winkel en aanbieding voor u.",
  shopTeaser: (link: string) =>
    `De volledige winkelcheck (reviews, Trustpilot, hoe oud de website is, waar u veilig kunt kopen) zit in het gezinsabonnement. U heeft uw gratis proef al gebruikt. Abonnement nemen kan hier: ${link}\n\nKoopt u toch? Betaal dan achteraf of met creditcard, nooit met een gewone overboeking.`,
  reminderTaste: "Dit was uw gratis proef van herinneringen. Met het gezinsabonnement herinnert Lettie u aan elke brief.",
  reminderUpsell: (date: string) =>
    `Zet ${date} zelf in uw agenda. Met het gezinsabonnement herinnert Lettie u er op tijd aan.`,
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
    scam_signs: "*Tekenen van oplichting gevonden*",
    be_careful: "*Wees voorzichtig*",
    no_warning_signs: "*Geen waarschuwingstekens gevonden*",
  } satisfies Record<ScamVerdict, string>,
  scamFooter:
    "Twijfelt u? Bel het bedrijf zelf, op het nummer van uw pas of afschrift. Nooit het nummer uit het bericht.",
  shopLabel: {
    scam_signs: "*Niet bestellen: tekenen van een nepwinkel*",
    be_careful: "*Wees voorzichtig met deze winkel*",
    no_warning_signs: "*Geen waarschuwingstekens gevonden*",
  } satisfies Record<ScamVerdict, string>,
  shopFooter: "Twijfelt u? Koop het liever bij een winkel die u kent, of betaal achteraf of met creditcard.",
  footer: "Lettie geeft uitleg, geen juridisch of financieel advies.",
  tooMany: "U heeft vandaag al heel veel gevraagd. Probeert u het later nog eens? Twijfelt u nu over een bericht: klik nergens op en bel zelf het nummer van uw bankpas.",
  busy: "Het is nu erg druk bij Lettie. Probeert u het over een paar uur opnieuw? Twijfelt u nu over een bericht: klik nergens op en bel zelf het nummer van uw bankpas.",
};

type Messages = typeof nl;

const en: Messages = {
  welcome: (free) =>
    `Hi, I'm Lettie!\n\nGot a letter you don't understand, or a message that doesn't feel right? Send me a photo, a screenshot or a voice note. I'll tell you in plain words what it is and what to do.\n\nYour mail stays yours: I only read it to answer you, I don't keep photos and your data stays in Europe. Send DELETE ALL and everything is gone.\n\nYou get ${free} free questions every month. Shall we start?`,
  consentYes: "Yes, please",
  consentNo: "No, thanks",
  consentThanks: "Great! Send me a photo of the letter or message. It works best with the whole page in view, in good light.",
  welcomeBack: "Good to see you again! Send a photo of a letter or a message you're unsure about any time.",
  greeting: "Hello! How can I help? Send a photo of a letter, or a message you're not sure about.",
  thanks: "You're welcome! I'm here whenever something else turns up.",
  intentLetter: "Send me a photo of the letter. Make sure the whole page is in view and there's enough light. More pages? Send them one after another.",
  intentScam: "Forward me the message or send a screenshot, and I'll take a look with you. Meanwhile, don't click anything or pay anything.",
  price: (free) =>
    `You get ${free} free questions every month. Want more? The family plan is ${eur(config.priceEurCents)} a month: unlimited questions, reminders for your letters, shop checks, and up to 6 phone numbers in your family. Cancel any month. A son or daughter can also set it up for you at ${config.siteHost}.`,
  consentThanksPending: "Thank you. I'm looking at what you sent…",
  consentDeclined:
    "That's fine. I haven't read or kept anything. If you change your mind, just send a message.",
  needConsent: "I only read your message once you agree. Tap 'Yes, please' above, or send YES.",
  help: (free) =>
    `How Lettie works:\n• Send a photo of a letter: I explain what it is, what to do and by when.\n• Send a strange message or screenshot: I tell you if I see scam signs.\n• Unsure about a web shop or an offer on Instagram or Facebook? Send a screenshot or the link: I check whether it's safe to buy there.\n• Ask by voice note.\n\nUseful words:\nDELETE ALL – erase all your data\nSTOP – no more reminders\nNEDERLANDS – Nederlands praten\n\nYou get ${free} free questions every month. Need help because you've already been scammed? That's always free. Questions? Email ${config.supportEmail}.`,
  deleted:
    "Done. Everything Lettie had about you is erased: messages, summaries and reminders. If you write again, you start fresh.",
  remindersOff: "OK, no more reminders. Send REMINDERS ON to turn them back on.",
  remindersOn: "Reminders are on again.",
  langSwitched: "I'll speak English with you from now on.",
  unsupported: "I can't read this kind of message yet. Send a photo, screenshot, PDF, text or voice note.",
  voiceUnavailable: "I can't listen to voice notes right now. Could you type your question or send a photo?",
  readError: "Sorry, that didn't work. Could you try again? Take the photo in good light with the whole letter in view.",
  paywall: (link, free, done, resetsOn) =>
    `${helpedEn(done)}You've used your ${free} free questions for this month. On ${resetsOn} you get ${free} new ones.\n\nDon't want to wait? With the family plan:\n• ask as much as you like\n• Lettie reminds you of payment dates in time\n• Lettie checks web shops and offers for you\n• your whole family can join, up to 6 numbers\n\nIt's ${eur(config.priceEurCents)} a month, cancel any month. Pay here: ${link}\n\nA son or daughter can also pay for you at ${config.siteHost}. Already been scammed? Send it anyway, I always help with that for free.`,
  lastFree: (resetsOn) => `That was your last free question for this month. On ${resetsOn} you get new ones.`,
  aftermath:
    "I'm sorry. Acting fast helps, so do this now:\n\n1. Call your bank straight away, on the number on your bank card or the bank's website. Say you've been scammed; the bank can sometimes still stop payments and block your card.\n2. Did you give a code, password or DigiD? Change that password now, and report DigiD misuse at digid.nl.\n3. Stop replying to the scammer and don't click anything else.\n4. Report it to the police, at politie.nl or 0900-8844. Keep screenshots of the messages.\n5. Report it to the Fraudehelpdesk (fraudehelpdesk.nl). They help further.\n\nYou're not the only one, and it's not your fault. If you like, send me a screenshot of the message and I'll take a look.",
  shopTaste: "That was your free try of the shop check. With the family plan Lettie checks every shop and offer for you.",
  shopTeaser: (link) =>
    `The full shop check (reviews, Trustpilot, how old the website is, where to buy safely) is part of the family plan. You've already used your free try. Subscribe here: ${link}\n\nBuying anyway? Pay afterwards or by credit card, never by a plain bank transfer.`,
  reminderTaste: "That was your free try of reminders. With the family plan Lettie reminds you of every letter.",
  reminderUpsell: (date) => `Put ${date} in your diary yourself. With the family plan Lettie reminds you in time.`,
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
    "Hi, I'm Lettie. On WhatsApp I can only help people with a Dutch or Belgian number for now. In the US, please use the Lettie website instead.",
  scamLabel: {
    scam_signs: "*Scam signs found*",
    be_careful: "*Be careful*",
    no_warning_signs: "*No warning signs found*",
  },
  scamFooter:
    "Not sure? Call the company yourself, on the number from your card or statement. Never the number in the message.",
  shopLabel: {
    scam_signs: "*Don't order: signs of a fake shop*",
    be_careful: "*Be careful with this shop*",
    no_warning_signs: "*No warning signs found*",
  },
  shopFooter: "Not sure? Buy it from a shop you know, or pay afterwards or by credit card.",
  footer: "Lettie explains; it doesn't give legal or financial advice.",
  tooMany: "You've asked a lot today. Could you try again later? Unsure about a message right now: don't click anything and call the number on your bank card.",
  busy: "Lettie is very busy right now. Could you try again in a few hours? Unsure about a message right now: don't click anything and call the number on your bank card.",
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

function helpedNl(d: MonthSummary): string {
  const parts = [
    d.letters && `${d.letters} ${d.letters === 1 ? "brief" : "brieven"} uitgelegd`,
    d.scams && `${d.scams} verdacht${d.scams === 1 ? " bericht" : "e berichten"} gecheckt`,
    d.shops && `${d.shops} ${d.shops === 1 ? "winkel" : "winkels"} gecheckt`,
    d.questions && `${d.questions} ${d.questions === 1 ? "vraag" : "vragen"} beantwoord`,
  ].filter(Boolean) as string[];
  if (!parts.length) return "";
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} en ${parts.at(-1)}` : parts[0];
  return `Deze maand heeft Lettie voor u ${list}.\n\n`;
}

function helpedEn(d: MonthSummary): string {
  const parts = [
    d.letters && `explained ${d.letters} ${d.letters === 1 ? "letter" : "letters"}`,
    d.scams && `checked ${d.scams} suspicious ${d.scams === 1 ? "message" : "messages"}`,
    d.shops && `checked ${d.shops} ${d.shops === 1 ? "shop" : "shops"}`,
    d.questions && `answered ${d.questions} ${d.questions === 1 ? "question" : "questions"}`,
  ].filter(Boolean) as string[];
  if (!parts.length) return "";
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return `This month Lettie ${list} for you.\n\n`;
}

