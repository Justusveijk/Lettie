import { toJe, type AddressForm } from "./address";
import { config, type Lang } from "./config";
import type { MonthSummary } from "./plan";
import type { ScamVerdict } from "./types";

/**
 * Every sentence Lettie sends in the chat. Dutch is written with "u" (most users are 65+);
 * people who chose "je" get the same sentences through address.ts.
 * Keep each message short: one WhatsApp message per check (cost and clarity).
 */

const numbered = (steps: string[]) => steps.map((s, i) => `${i + 1}. ${s}`).join("\n");

const nl = {
  welcome: (free: number) =>
    `Hallo, ik ben Lettie, een computerhulp met AI (kunstmatige intelligentie). Ik ben dus geen mens.\n\nKrijgt u een brief die u niet snapt, of een bericht dat niet lekker voelt? Stuur mij een foto, een screenshot of een spraakbericht. Ik vertel u in gewone woorden wat het is en wat u moet doen. Ik kan me vergissen: twijfelt u, bel dan zelf het bedrijf of de instantie.\n\nUw post blijft van u: ik lees alleen mee om u te antwoorden en bewaar geen foto's. Wat ik wel bewaar, staat in Europa. De AI die uw bericht leest, kan in de Verenigde Staten staan. Met WIS ALLES is alles weg.\n\nUw eerste ${free} vragen zijn gratis. Zullen we beginnen?`,
  consentYes: "Ja, graag",
  consentNo: "Nee, dank u",
  consentThanks: "Fijn! Stuur maar een foto van de brief of het bericht. Het werkt het best met de hele pagina in beeld, bij goed licht.",
  askAddress: "Fijn! Nog één ding: zal ik u of je zeggen?\n\nDaarna kunt u meteen een foto van een brief of bericht sturen.",
  addressU: "Zeg maar u",
  addressJe: "Zeg maar je",
  addressSet: "Goed, dat onthoud ik. Stuur maar een foto van de brief of het bericht. Het werkt het best met de hele pagina in beeld, bij goed licht.",
  welcomeBack: "Fijn dat u er weer bent! Stuur gerust een foto van een brief of een bericht waar u over twijfelt.",
  greeting: "Hallo! Waar kan ik u mee helpen? Stuur gerust een foto van een brief, of een bericht waar u niet zeker van bent.",
  thanks: "Graag gedaan! Ik ben er als u weer iets krijgt waar u over twijfelt.",
  intentLetter: "Stuur maar een foto van de brief. Zorg dat de hele pagina in beeld is en dat er genoeg licht is. Zijn het meer pagina's? Stuur ze dan na elkaar.",
  intentScam: "Stuur mij het bericht maar door, of maak een screenshot. Dan kijk ik met u mee. Klik intussen nergens op en betaal niets.",
  price: (free: number) =>
    `De eerste ${free} vragen zijn gratis, voor uw hele gezin samen. Wilt u meer? Het gezinsabonnement kost ${eur(config.priceEurCents)} per maand of ${eur(config.priceYearEurCents)} per jaar: onbeperkt vragen, herinneringen, winkels laten checken, brieven laten schrijven, vaste lasten nakijken, bonnen en garanties bewaren, een maandoverzicht, en ${config.familySeats} mensen in uw gezin (elke persoon extra kost ${eur(config.extraSeatEurCents)} per maand). U kunt elke maand opzeggen. Uw kind of kleinkind kan het ook voor u regelen via ${config.siteHost}.`,
  consentThanksPending: "Dank u. Ik kijk nu naar wat u stuurde…",
  consentDeclined:
    "Dat is goed. Ik heb niets gelezen en niets bewaard. Wilt u het later toch proberen? Stuur dan gewoon een bericht.",
  needConsent: "Ik lees uw bericht pas als u akkoord gaat. Tik op ‘Ja, graag’ hierboven, of stuur JA.",
  help: (free: number) =>
    `Zo werkt Lettie:\n• Stuur een foto van een brief: ik leg uit wat het is, wat u moet doen en wanneer.\n• Stuur een vreemd bericht of screenshot: ik zeg of ik oplichting zie.\n• Twijfelt u over een webwinkel of een aanbieding op Instagram of Facebook? Stuur een screenshot of de link: ik zoek uit of u er veilig kunt kopen.\n• Laat mij een antwoord, bezwaar of opzegbrief schrijven.\n• Stuur een bankafschrift of rekening: ik zet uw vaste lasten op een rij en zeg wat u kunt opzeggen.\n• Stuur een kassabon of garantiebewijs: ik bewaar de gegevens en waarschuw voordat de garantie afloopt.\n• Lukt iets niet op uw telefoon of computer? Stuur een foto van het scherm.\n• Spreek een vraag in.\n\nHandige woorden:\nBONNETJES – uw bonnen en garanties\nFAMILIE TOEVOEGEN – uw zoon, dochter of kleinkind erbij halen\nFAMILIE AAN – uw familie seintje geven bij oplichting\nWIS ALLES – al uw gegevens wissen\nSTOP – geen herinneringen meer\nZEG JE of ZEG U – hoe ik u aanspreek\nENGLISH – switch to English\n\nDe eerste ${free} vragen zijn gratis. Hulp nodig omdat u al bent opgelicht? Dat is altijd gratis. Vragen? Mail ${config.supportEmail}.`,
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
  paywall: (link: string, free: number, done: MonthSummary) =>
    `${helpedNl(done)}De ${free} gratis vragen zijn gebruikt (in een gezin deelt u ze samen).\n\nWilt u verder? Met het gezinsabonnement:\n• stelt u onbeperkt vragen\n• herinnert Lettie u op tijd aan betaaldata\n• checkt Lettie webwinkels en aanbiedingen voor u\n• schrijft Lettie antwoorden, bezwaren en opzegbrieven\n• bewaart Lettie uw bonnen en garanties\n• kunnen ${config.familySeats} mensen in uw gezin meedoen\n\nHet kost ${eur(config.priceEurCents)} per maand of ${eur(config.priceYearEurCents)} per jaar. Betalen kan hier, met iDEAL: ${link}\n\nLiever los? Via dezelfde link koopt u ook ${config.packQuestions} losse vragen voor ${eur(config.packEurCents)}, zonder abonnement. Vraagt u vaker iets, dan is het abonnement voordeliger.\n\nUw kind of kleinkind kan ook voor u betalen via ${config.siteHost}. Bent u al opgelicht? Stuur het gerust, daar help ik altijd gratis mee.`,
  creditsLeft: (n: number) =>
    n === 0
      ? "Dit was uw laatste losse vraag. Met het gezinsabonnement vraagt u onbeperkt, met uw hele gezin."
      : `U heeft nog ${n} losse ${n === 1 ? "vraag" : "vragen"}.`,
  packDone: (n: number) => `Gelukt, uw betaling is binnen. U heeft ${n} losse ${n === 1 ? "vraag" : "vragen"} erbij. Stuur gerust uw brief of bericht.`,
  lastFree: "Dit was de laatste gratis vraag. Met het gezinsabonnement kunt u en uw gezin onbeperkt verder vragen.",
  aftermath:
    "Wat vervelend. Snel handelen helpt, dus doe dit nu:\n\n1. Bel direct uw bank, op het nummer op uw bankpas of de website van de bank. Zeg dat u bent opgelicht; de bank kan betalingen soms nog tegenhouden en uw pas blokkeren.\n2. Heeft u een code, wachtwoord of DigiD gegeven? Verander dat wachtwoord meteen, en meld misbruik van DigiD via digid.nl.\n3. Reageer niet meer op de oplichter en klik nergens meer op.\n4. Doe aangifte bij de politie, via politie.nl of 0900-8844. Bewaar screenshots van de berichten.\n5. Meld het bij de Fraudehelpdesk (fraudehelpdesk.nl). Die helpt ook verder.\n\nU bent niet de enige, en het is niet uw schuld. Wilt u, stuur me dan een screenshot van het bericht, dan kijk ik mee.",
  aftermathBe:
    "Wat vervelend. Snel handelen helpt, dus doe dit nu:\n\n1. Blokkeer uw bankkaarten via Fraudstop: 078 170 170 (dag en nacht). Bel daarna uw bank, op het nummer op uw kaart of de website van de bank.\n2. Heeft u een code, wachtwoord of itsme gegeven? Verander dat wachtwoord meteen, en meld het bij itsme of uw bank.\n3. Reageer niet meer op de oplichter en klik nergens meer op.\n4. Doe aangifte bij de lokale politie. Bewaar screenshots van de berichten.\n5. Stuur verdachte berichten door naar verdacht@safeonweb.be.\n\nU bent niet de enige, en het is niet uw schuld. Wilt u, stuur me dan een screenshot van het bericht, dan kijk ik mee.",
  aftermathAbroad: (report: string) =>
    `Wat vervelend. Snel handelen helpt, dus doe dit nu:\n\n${numbered([
      "Bel direct uw bank, op het nummer op uw bankpas of de website van de bank. Zeg dat u bent opgelicht; de bank kan betalingen soms nog tegenhouden en uw pas blokkeren.",
      "Heeft u een code of wachtwoord gegeven? Verander dat wachtwoord meteen.",
      "Reageer niet meer op de oplichter en klik nergens meer op.",
    ])}\n${report}\n\nU bent niet de enige, en het is niet uw schuld. Wilt u, stuur me dan een screenshot van het bericht, dan kijk ik mee.`,
  whatsappHacked: (report: string) =>
    `Wat vervelend. Zo zet u een ander uit uw WhatsApp:\n\n${numbered([
      "Open WhatsApp. Tik op Instellingen rechtsonder (iPhone) of op de drie puntjes rechtsboven (Android). Kies Gekoppelde apparaten en meld alles af wat u niet kent.",
      "Bel uw familie en vrienden. Zeg dat ze geen geld overmaken en op geen link tikken. U ziet de berichten van de oplichter misschien zelf niet.",
      "Zet in WhatsApp bij Instellingen, Account de verificatie in twee stappen aan. Geef uw codes nooit aan iemand.",
      "Installeer de updates van uw telefoon en van WhatsApp. Start uw telefoon daarna opnieuw op.",
      "Gaat het door, of kunt u er niet meer in? Installeer WhatsApp opnieuw en log in met uw eigen nummer en de nieuwe sms-code. Maak eerst een back-up (Instellingen, Chats), want anders zijn uw gesprekken weg.",
      report,
    ])}\n\nHeeft iemand al geld overgemaakt? Bel dan direct de bank. Het is niet uw schuld. Lukt een stap niet, vraag het me gerust.`,
  whatsappToo: "Is ook uw WhatsApp overgenomen?",
  shopTaste: "Dit was uw gratis proef van de winkelcheck. Met het gezinsabonnement checkt Lettie elke winkel en aanbieding voor u.",
  shopTeaser: (link: string) =>
    `De volledige winkelcheck (reviews, Trustpilot, hoe oud de website is, waar u veilig kunt kopen) zit in het gezinsabonnement. U heeft uw gratis proef al gebruikt. Abonnement nemen kan hier: ${link}\n\nKoopt u toch? Betaal dan achteraf of met creditcard, nooit met een gewone overboeking.`,
  reminderTaste: "Dit was uw gratis proef van herinneringen. Met het gezinsabonnement herinnert Lettie u aan elke brief.",
  reminderUpsell: (date: string) =>
    `Zet ${date} zelf in uw agenda. Met het gezinsabonnement herinnert Lettie u er op tijd aan.`,
  draftIntro: "Hier is de tekst. Houd uw vinger erop om te kopiëren, en vul in wat tussen [haken] staat:",
  replyTaste: "Dit was uw gratis proef van brieven laten schrijven. Met het gezinsabonnement schrijft Lettie zo vaak als u wilt.",
  replyTeaser: (link: string) =>
    `Lettie kan deze tekst voor u schrijven, klaar om te versturen. Dat zit in het gezinsabonnement; uw gratis proef heeft u al gebruikt. Deze vraag telt niet mee. Abonnement nemen: ${link}`,
  billsTaste: "Dit was uw gratis proef van de vaste-lastencheck. Wilt u iets opzeggen? Vraag het gerust, dan schrijf ik de opzegbrief.",
  billsTeaser: (link: string) =>
    `Lettie kan uw afschrift of rekening doorlopen: wat u vast betaalt, wat duurder werd en wat u kunt opzeggen. Dat zit in het gezinsabonnement; uw gratis proef heeft u al gebruikt. Deze vraag telt niet mee. Abonnement nemen: ${link}`,
  receiptSaved: "Ik heb dit bewaard (alleen de gegevens, niet de foto). Stuur BONNETJES om uw lijst te zien.",
  receiptWarranty: (date: string) => `Ik stuur u een maand voor ${date} een herinnering dat de garantie bijna afloopt.`,
  receiptTaste: "Dit was uw gratis proef van de bonnetjeslijst. Met het gezinsabonnement bewaart Lettie al uw bonnen en garanties.",
  receiptTeaser: (link: string) =>
    `Lettie kan uw bonnen en garanties bewaren en u waarschuwen voordat een garantie afloopt. Dat zit in het gezinsabonnement; uw gratis proef heeft u al gebruikt. Deze vraag telt niet mee. Abonnement nemen: ${link}`,
  vaultEmpty: "Uw bonnetjeslijst is nog leeg. Stuur een foto van een kassabon of garantiebewijs, dan bewaar ik de gegevens.",
  vaultList: (lines: string) => `Uw bonnen en garanties:\n\n${lines}\n\nAlleen de gegevens staan bij Lettie, niet de foto's. Bewaar de bon zelf ook.`,
  warrantyWhat: (item: string, shop: string) => `de garantie van uw ${item} (${shop}) loopt bijna af`,
  familyShareOn:
    "Goed. Krijgt u een bericht met tekenen van oplichting, dan laat ik uw familie in het abonnement weten dat ze u even kunnen bellen. Wat er in het bericht staat, deel ik niet. Stuur FAMILIE UIT om dit te stoppen.",
  familyShareOff: "Goed, ik laat uw familie niets meer weten.",
  familyShareNoFamily: "U zit nog niet in een gezinsabonnement. Neemt iemand uit uw familie er een, dan kan het.",
  remindButton: "Herinner mij",
  noThanksButton: "Nee, dank u",
  reminderSet: (date: string, what: string) =>
    `Komt goed. Op ${date} stuur ik u een herinnering: ${what}.`,
  reminderSkipped: "Prima, geen herinnering.",
  reminderTooLate:
    "Die datum is al bijna voorbij, dus een herinnering heeft geen zin meer. Regel het liefst vandaag nog.",
  linked: "Welkom! Iemand uit uw familie heeft Lettie voor u geregeld. U kunt onbeperkt vragen stellen.",
  linkFull: "Dit gezinsabonnement is al vol. Vraag degene die betaalt om een plek erbij te nemen.",
  linkUnknown: "Die code ken ik niet. Controleer de code, of stuur gewoon uw vraag.",
  linkNeedsPlan:
    `In dit gezin zitten al twee mensen. Met het gezinsabonnement passen er ${config.familySeats} in. Vraag degene die u de link stuurde om het te regelen, of stuur gewoon uw vraag.`,
  linkedFree: (free: number) =>
    `Welkom! U zit nu in hetzelfde gezin als degene die u de link stuurde. Samen kunt u ${free} vragen gratis stellen.`,
  familyInviteHow:
    "Fijn dat u uw familie erbij haalt. Hieronder staat een berichtje. Houd het ingedrukt, kies Doorsturen en stuur het naar uw zoon, dochter of kleinkind. Tikken zij op de link en drukken ze op verzenden, dan zitten ze in uw gezin. De link verloopt niet.",
  familyInviteForward: (link: string) =>
    `Ik gebruik Lettie om brieven en vreemde berichten te laten nakijken. Wil jij er ook bij, zodat we samen kunnen kijken? Tik op deze link en druk op verzenden:\n${link}`,
  familyInviteNeedsPlan: (link: string) =>
    `In uw gezin zitten al twee mensen. Met het gezinsabonnement passen er ${config.familySeats} in. Regelen kan hier:\n${link}`,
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
  working: "Ik ben er nog mee bezig en zoek het goed voor u uit. Het antwoord komt zo, u hoeft niets opnieuw te sturen.",
  busy: "Het is nu erg druk bij Lettie. Probeert u het over een paar uur opnieuw? Twijfelt u nu over een bericht: klik nergens op en bel zelf het nummer van uw bankpas.",
};

type Messages = typeof nl;

const en: Messages = {
  welcome: (free) =>
    `Hi, I'm Lettie, a computer helper that uses AI (artificial intelligence). So I'm not a person.\n\nGot a letter you don't understand, or a message that doesn't feel right? Send me a photo, a screenshot or a voice note. I'll tell you in plain words what it is and what to do. I can make mistakes: if in doubt, call the company yourself.\n\nYour mail stays yours: I only read it to answer you and I don't keep photos. What I do keep is stored in Europe. The AI that reads your message may run in the United States. Send DELETE ALL and everything is gone.\n\nYour first ${free} questions are free. Shall we start?`,
  consentYes: "Yes, please",
  consentNo: "No, thanks",
  consentThanks: "Great! Send me a photo of the letter or message. It works best with the whole page in view, in good light.",
  // Only Dutch has two forms of "you"; these are never sent in English.
  askAddress: "",
  addressU: "",
  addressJe: "",
  addressSet: "",
  welcomeBack: "Good to see you again! Send a photo of a letter or a message you're unsure about any time.",
  greeting: "Hello! How can I help? Send a photo of a letter, or a message you're not sure about.",
  thanks: "You're welcome! I'm here whenever something else turns up.",
  intentLetter: "Send me a photo of the letter. Make sure the whole page is in view and there's enough light. More pages? Send them one after another.",
  intentScam: "Forward me the message or send a screenshot, and I'll take a look with you. Meanwhile, don't click anything or pay anything.",
  price: (free) =>
    `Your first ${free} questions are free, shared by your whole family. Want more? The family plan is ${eur(config.priceEurCents, "en")} a month or ${eur(config.priceYearEurCents, "en")} a year: unlimited questions, reminders, shop checks, letter writing, a bills check, a receipts and warranty list, a monthly overview, and ${config.familySeats} people in your family (each extra person is ${eur(config.extraSeatEurCents, "en")} a month). Cancel any month. A son or daughter can also set it up for you at ${config.siteHost}.`,
  consentThanksPending: "Thank you. I'm looking at what you sent…",
  consentDeclined:
    "That's fine. I haven't read or kept anything. If you change your mind, just send a message.",
  needConsent: "I only read your message once you agree. Tap 'Yes, please' above, or send YES.",
  help: (free) =>
    `How Lettie works:\n• Send a photo of a letter: I explain what it is, what to do and by when.\n• Send a strange message or screenshot: I tell you if I see scam signs.\n• Unsure about a web shop or an offer on Instagram or Facebook? Send a screenshot or the link: I check whether it's safe to buy there.\n• Ask me to write a reply, objection or cancellation letter.\n• Send a bank statement or bill: I list your regular payments and say what you could cancel.\n• Send a receipt or warranty card: I keep the details and warn you before the warranty ends.\n• Stuck on your phone or computer? Send a photo of the screen.\n• Ask by voice note.\n\nUseful words:\nRECEIPTS – your receipts and warranties\nFAMILY ADD – bring your son, daughter or grandchild in\nFAMILY ON – let your family know about scams\nDELETE ALL – erase all your data\nSTOP – no more reminders\nNEDERLANDS – Nederlands praten\n\nYour first ${free} questions are free. Need help because you've already been scammed? That's always free. Questions? Email ${config.supportEmail}.`,
  deleted:
    "Done. Everything Lettie had about you is erased: messages, summaries and reminders. If you write again, you start fresh.",
  remindersOff: "OK, no more reminders. Send REMINDERS ON to turn them back on.",
  remindersOn: "Reminders are on again.",
  langSwitched: "I'll speak English with you from now on.",
  unsupported: "I can't read this kind of message yet. Send a photo, screenshot, PDF, text or voice note.",
  voiceUnavailable: "I can't listen to voice notes right now. Could you type your question or send a photo?",
  readError: "Sorry, that didn't work. Could you try again? Take the photo in good light with the whole letter in view.",
  paywall: (link, free, done) =>
    `${helpedEn(done)}The ${free} free questions have been used (a family shares them).\n\nWant to keep going? With the family plan:\n• ask as much as you like\n• Lettie reminds you of payment dates in time\n• Lettie checks web shops and offers for you\n• Lettie writes replies, objections and cancellation letters\n• Lettie keeps your receipts and warranties\n• ${config.familySeats} people in your family can join\n\nIt's ${eur(config.priceEurCents, "en")} a month or ${eur(config.priceYearEurCents, "en")} a year. Pay here: ${link}\n\nRather pay as you go? The same link also sells ${config.packQuestions} single questions for ${eur(config.packEurCents, "en")}, no subscription. If you ask more often, the plan is the better deal.\n\nA son or daughter can also pay for you at ${config.siteHost}. Already been scammed? Send it anyway, I always help with that for free.`,
  creditsLeft: (n) =>
    n === 0 ? "That was your last single question. With the family plan you ask as much as you like, with your whole family." : `You have ${n} single ${n === 1 ? "question" : "questions"} left.`,
  packDone: (n) => `Done, your payment came through. You have ${n} more single ${n === 1 ? "question" : "questions"}. Go ahead and send your letter or message.`,
  lastFree: "That was the last free question. With the family plan you and your family can keep asking as much as you like.",
  aftermath:
    "I'm sorry. Acting fast helps, so do this now:\n\n1. Call your bank straight away, on the number on your bank card or the bank's website. Say you've been scammed; the bank can sometimes still stop payments and block your card.\n2. Did you give a code, password or DigiD? Change that password now, and report DigiD misuse at digid.nl.\n3. Stop replying to the scammer and don't click anything else.\n4. Report it to the police, at politie.nl or 0900-8844. Keep screenshots of the messages.\n5. Report it to the Fraudehelpdesk (fraudehelpdesk.nl). They help further.\n\nYou're not the only one, and it's not your fault. If you like, send me a screenshot of the message and I'll take a look.",
  aftermathBe:
    "I'm sorry. Acting fast helps, so do this now:\n\n1. Block your bank cards via Fraudstop: 078 170 170 (day and night). Then call your bank, on the number on your card or the bank's website.\n2. Did you give a code, password or itsme? Change that password now, and tell itsme or your bank.\n3. Stop replying to the scammer and don't click anything else.\n4. Report it to the local police. Keep screenshots of the messages.\n5. Forward suspicious messages to suspicious@safeonweb.be.\n\nYou're not the only one, and it's not your fault. If you like, send me a screenshot of the message and I'll take a look.",
  aftermathAbroad: (report) =>
    `I'm sorry. Acting fast helps, so do this now:\n\n${numbered([
      "Call your bank straight away, on the number on your bank card or the bank's website. Say you've been scammed; the bank can sometimes still stop payments and block your card.",
      "Did you give a code or password? Change that password now.",
      "Stop replying to the scammer and don't click anything else.",
    ])}\n${report}\n\nYou're not the only one, and it's not your fault. If you like, send me a screenshot of the message and I'll take a look.`,
  whatsappHacked: (report) =>
    `I'm sorry. Here's how to get someone else out of your WhatsApp:\n\n${numbered([
      "Open WhatsApp. Tap Settings at the bottom right (iPhone) or the three dots at the top right (Android). Choose Linked devices and log out everything you don't know.",
      "Phone your family and friends. Tell them not to send money and not to tap any link. You may not see the scammer's messages yourself.",
      "In WhatsApp, under Settings, Account, turn on two-step verification. Never give your codes to anyone.",
      "Install the updates for your phone and for WhatsApp. Then restart your phone.",
      "Does it go on, or can't you get in? Install WhatsApp again and log in with your own number and the new code you get by text. Make a backup first (Settings, Chats), or you'll lose your chats.",
      report,
    ])}\n\nHas anyone already sent money? They should call their bank right away. It's not your fault. If a step doesn't work, just ask me.`,
  whatsappToo: "Was your WhatsApp taken over too?",
  shopTaste: "That was your free try of the shop check. With the family plan Lettie checks every shop and offer for you.",
  shopTeaser: (link) =>
    `The full shop check (reviews, Trustpilot, how old the website is, where to buy safely) is part of the family plan. You've already used your free try. Subscribe here: ${link}\n\nBuying anyway? Pay afterwards or by credit card, never by a plain bank transfer.`,
  reminderTaste: "That was your free try of reminders. With the family plan Lettie reminds you of every letter.",
  reminderUpsell: (date) => `Put ${date} in your diary yourself. With the family plan Lettie reminds you in time.`,
  draftIntro: "Here's the text. Press and hold to copy it, and fill in what's in [brackets]:",
  replyTaste: "That was your free try of letter writing. With the family plan Lettie writes as often as you like.",
  replyTeaser: (link) =>
    `Lettie can write this for you, ready to send. That's part of the family plan; you've used your free try. This question doesn't count. Subscribe: ${link}`,
  billsTaste: "That was your free try of the bills check. Want to cancel something? Just ask and I'll write the cancellation letter.",
  billsTeaser: (link) =>
    `Lettie can go through your statement or bill: what you pay regularly, what went up and what you could cancel. That's part of the family plan; you've used your free try. This question doesn't count. Subscribe: ${link}`,
  receiptSaved: "I've saved this (only the details, not the photo). Send RECEIPTS to see your list.",
  receiptWarranty: (date) => `I'll remind you a month before ${date} that the warranty is about to end.`,
  receiptTaste: "That was your free try of the receipts list. With the family plan Lettie keeps all your receipts and warranties.",
  receiptTeaser: (link) =>
    `Lettie can keep your receipts and warranties and warn you before a warranty ends. That's part of the family plan; you've used your free try. This question doesn't count. Subscribe: ${link}`,
  vaultEmpty: "Your receipts list is empty. Send a photo of a receipt or warranty card and I'll keep the details.",
  vaultList: (lines) => `Your receipts and warranties:\n\n${lines}\n\nLettie only keeps the details, not the photos. Keep the receipt itself too.`,
  warrantyWhat: (item, shop) => `the warranty on your ${item} (${shop}) is about to end`,
  familyShareOn:
    "OK. If you get a message with scam signs, I'll let your family on the plan know so they can give you a call. I won't share what the message said. Send FAMILY OFF to stop this.",
  familyShareOff: "OK, I won't tell your family anything any more.",
  familyShareNoFamily: "You're not on a family plan yet. Once someone in your family takes one, this works.",
  remindButton: "Remind me",
  noThanksButton: "No, thanks",
  reminderSet: (date, what) => `Will do. On ${date} I'll send you a reminder: ${what}.`,
  reminderSkipped: "Fine, no reminder.",
  reminderTooLate: "That date has almost passed, so a reminder won't help. Best to sort it out today.",
  linked: "Welcome! Someone in your family set up Lettie for you. You can ask as much as you like.",
  linkFull: "This family plan is already full. Please ask the person who pays to add a place.",
  linkUnknown: "I don't recognise that code. Please check it, or just send your question.",
  linkNeedsPlan:
    `This family already has two people. The family plan fits ${config.familySeats}. Ask the person who sent you the link to set it up, or just send your question.`,
  linkedFree: (free) =>
    `Welcome! You're now in the same family as the person who sent you the link. Together you can ask ${free} questions for free.`,
  familyInviteHow:
    "Lovely that you're bringing your family in. Below is a message. Press and hold it, choose Forward and send it to your son, daughter or grandchild. When they tap the link and press send, they're in your family. The link doesn't expire.",
  familyInviteForward: (link) =>
    `I use Lettie to check letters and strange messages. Would you like to join, so we can look at things together? Tap this link and press send:\n${link}`,
  familyInviteNeedsPlan: (link) =>
    `Your family already has two people. The family plan fits ${config.familySeats}. You can set it up here:\n${link}`,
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
  working: "I'm still on it and checking it carefully for you. The answer is coming, there's no need to send it again.",
  busy: "Lettie is very busy right now. Could you try again in a few hours? Unsure about a message right now: don't click anything and call the number on your bank card.",
};

export const messages: Record<Lang, Messages> = { nl, en };

/** The same messages for someone who chose "je". */
function withJe<T>(messages: T): T {
  if (typeof messages === "string") return toJe(messages) as T;
  if (typeof messages === "function") return ((...args: unknown[]) => toJe(String(messages(...args)))) as T;
  return Object.fromEntries(Object.entries(messages as object).map(([k, v]) => [k, withJe(v)])) as T;
}
const nlJe: Messages = withJe(nl);

export function t(lang: Lang, form?: AddressForm | null): Messages {
  if (lang === "en") return en;
  return form === "je" ? nlJe : nl;
}

export function eur(cents: number, lang: Lang = "nl"): string {
  const amount = (cents / 100).toFixed(2).replace(".00", "");
  return `€${lang === "en" ? amount : amount.replace(".", ",")}`;
}

/** Long readable date, e.g. "vrijdag 15 januari". */
export function formatDate(isoDate: string, lang: Lang, opts: { year?: boolean } = {}): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  return d.toLocaleDateString(lang === "nl" ? "nl-NL" : "en-GB", {
    weekday: opts.year ? undefined : "long",
    day: "numeric",
    month: "long",
    year: opts.year ? "numeric" : undefined,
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
    d.replies && `${d.replies} ${d.replies === 1 ? "brief" : "brieven"} geschreven`,
    d.bills && `${d.bills === 1 ? "uw vaste lasten" : `${d.bills} keer uw vaste lasten`} nagekeken`,
    d.receipts && `${d.receipts} ${d.receipts === 1 ? "bon" : "bonnen"} bewaard`,
    d.tech && `${d.tech} keer geholpen met uw telefoon of computer`,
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
    d.replies && `wrote ${d.replies} ${d.replies === 1 ? "letter" : "letters"}`,
    d.bills && `checked your bills${d.bills > 1 ? ` ${d.bills} times` : ""}`,
    d.receipts && `kept ${d.receipts} ${d.receipts === 1 ? "receipt" : "receipts"}`,
    d.tech && `helped with your phone or computer${d.tech > 1 ? ` ${d.tech} times` : ""}`,
  ].filter(Boolean) as string[];
  if (!parts.length) return "";
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return `This month Lettie ${list} for you.\n\n`;
}

/** "2 brieven uitgelegd en 1 verdacht bericht gecheckt" (for the monthly overview template: one line). */
export function helpedLine(d: MonthSummary, lang: Lang): string {
  const text = (lang === "nl" ? helpedNl(d) : helpedEn(d)).trim();
  const m = lang === "nl" ? text.match(/^Deze maand heeft Lettie voor u (.*)\.$/) : text.match(/^This month Lettie (.*) for you\.$/);
  return m ? m[1] : text;
}

