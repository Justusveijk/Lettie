import type { Lang } from "@/lib/config";
import { sayIn } from "@/lib/lang";
import { IconAsk, IconBell, IconCoins, IconFamily, IconFile, IconHistory, IconPhone, IconReceipt, IconShield, IconShop, IconType } from "./icons";

/** The big button on the ask screen: take a photo, pick one (a screenshot), or type. */
export type AskWay = "photo" | "choose" | "type";

/**
 * Everything Lettie can do, in one list. The first group opens the ask screen with a title that fits
 * (/app?doe=...); Lettie recognises what was sent by itself, so the choice only helps the person.
 */
type Both = readonly [nl: string, en: string];

const ASK_TOPICS = {
  brief: { label: ["Een brief uitleggen", "Explain a letter"], Icon: IconFile, title: ["Uw brief", "Your letter"], lede: ["Maak een foto van de hele brief.", "Take a photo of the whole letter."], way: "photo" },
  bericht: { label: ["Een vreemd bericht checken", "Check a strange message"], Icon: IconShield, title: ["Vreemd bericht?", "Strange message?"], lede: ["Maak een schermafbeelding en kies die hier.", "Take a screenshot and choose it here."], way: "choose" },
  winkel: { label: ["Een webwinkel checken", "Check a web shop"], Icon: IconShop, title: ["Welke winkel?", "Which shop?"], lede: ["Typ de naam of de website, of stuur een foto.", "Type the name or website, or send a photo."], way: "type" },
  schrijven: { label: ["Een brief laten schrijven", "Have a letter written"], Icon: IconType, title: ["Brief schrijven", "Write a letter"], lede: ["Typ of vertel wat erin moet staan.", "Type or tell what it should say."], way: "type" },
  lasten: { label: ["Uw vaste lasten nakijken", "Look at your regular bills"], Icon: IconCoins, title: ["Vaste lasten", "Regular bills"], lede: ["Stuur een foto of PDF van uw bankafschrift.", "Send a photo or PDF of your bank statement."], way: "photo" },
  telefoon: { label: ["Hulp met uw telefoon", "Help with your phone"], Icon: IconPhone, title: ["Wat lukt niet?", "What isn’t working?"], lede: ["Vertel het, of stuur een foto van het scherm.", "Tell Lettie, or send a photo of the screen."], way: "type" },
  bon: { label: ["Een bon bewaren", "Keep a receipt"], Icon: IconReceipt, title: ["Uw bon", "Your receipt"], lede: ["Maak een foto van de bon of garantie.", "Take a photo of the receipt or warranty."], way: "photo" },
  vraag: { label: ["Iets anders vragen", "Ask something else"], Icon: IconAsk, title: ["Uw vraag", "Your question"], lede: ["Typ uw vraag, of stuur een foto.", "Type your question, or send a photo."], way: "type" },
} as const satisfies Record<string, { label: Both; Icon: typeof IconAsk; title: Both; lede: Both; way: AskWay }>;

export type AskTopic = keyof typeof ASK_TOPICS;

export function askTopics(lang: Lang) {
  const say = sayIn(lang);
  return Object.entries(ASK_TOPICS).map(([key, t]) => ({ key, Icon: t.Icon, way: t.way as AskWay, label: say<string>(t.label[0], t.label[1]), title: say<string>(t.title[0], t.title[1]), lede: say<string>(t.lede[0], t.lede[1]) }));
}
export const askTopic = (doe: string | undefined, lang: Lang) => askTopics(lang).find((t) => t.key === doe) ?? null;

const KEPT = [
  { href: "/app/geschiedenis", label: ["Eerdere antwoorden", "Earlier answers"], Icon: IconHistory },
  { href: "/app/herinneringen", label: ["Herinneringen", "Reminders"], Icon: IconBell },
  { href: "/app/bonnetjes", label: ["Bonnen en garanties", "Receipts and warranties"], Icon: IconReceipt },
  { href: "/app/familie", label: ["Familie", "Family"], Icon: IconFamily },
] as const satisfies { href: string; label: Both; Icon: typeof IconAsk }[];

export const keptPages = (lang: Lang) => KEPT.map((k) => ({ ...k, label: sayIn(lang)<string>(k.label[0], k.label[1]) }));
