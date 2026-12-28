import { IconAsk, IconBell, IconCoins, IconFamily, IconFile, IconHistory, IconPhone, IconReceipt, IconShield, IconShop, IconType } from "./icons";

/** The big button on the ask screen: take a photo, pick one (a screenshot), or type. */
export type AskWay = "photo" | "choose" | "type";

/**
 * Everything Lettie can do, in one list. The first group opens the ask screen with a title that fits
 * (/app?doe=...); Lettie recognises what was sent by itself, so the choice only helps the person.
 */
export const ASK_TOPICS = {
  brief: { label: "Een brief uitleggen", Icon: IconFile, title: "Uw brief", lede: "Maak een foto van de hele brief.", way: "photo" },
  bericht: { label: "Een vreemd bericht checken", Icon: IconShield, title: "Vreemd bericht?", lede: "Maak een schermafbeelding en kies die hier.", way: "choose" },
  winkel: { label: "Een webwinkel checken", Icon: IconShop, title: "Welke winkel?", lede: "Typ de naam of de website, of stuur een foto.", way: "type" },
  schrijven: { label: "Een brief laten schrijven", Icon: IconType, title: "Brief schrijven", lede: "Typ of vertel wat erin moet staan.", way: "type" },
  lasten: { label: "Uw vaste lasten nakijken", Icon: IconCoins, title: "Vaste lasten", lede: "Stuur een foto of PDF van uw bankafschrift.", way: "photo" },
  telefoon: { label: "Hulp met uw telefoon", Icon: IconPhone, title: "Wat lukt niet?", lede: "Vertel het, of stuur een foto van het scherm.", way: "type" },
  bon: { label: "Een bon bewaren", Icon: IconReceipt, title: "Uw bon", lede: "Maak een foto van de bon of garantie.", way: "photo" },
  vraag: { label: "Iets anders vragen", Icon: IconAsk, title: "Uw vraag", lede: "Typ uw vraag, of stuur een foto.", way: "type" },
} as const satisfies Record<string, { label: string; Icon: typeof IconAsk; title: string; lede: string; way: AskWay }>;

export type AskTopic = keyof typeof ASK_TOPICS;
export const askTopic = (doe: string | undefined) => (doe && Object.hasOwn(ASK_TOPICS, doe) ? ASK_TOPICS[doe as AskTopic] : null);

export const KEPT = [
  { href: "/app/geschiedenis", label: "Eerdere antwoorden", Icon: IconHistory },
  { href: "/app/herinneringen", label: "Herinneringen", Icon: IconBell },
  { href: "/app/bonnetjes", label: "Bonnen en garanties", Icon: IconReceipt },
  { href: "/app/familie", label: "Familie", Icon: IconFamily },
];
