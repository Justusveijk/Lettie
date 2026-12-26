/**
 * "u" or "je". All of Lettie's Dutch is written once, with "u"; people who chose "je" get the same
 * sentences rewritten here. The rules only have to fit our own texts (tests/address.test.ts reads
 * every chat message), never something a person or a company wrote.
 */
export type AddressForm = "u" | "je";

/** "heeft u" becomes "heb je": the verb loses its t when je comes after it. */
const INVERTED: Record<string, string> = {
  heeft: "heb", bent: "ben", kunt: "kun", wilt: "wil", zult: "zul", twijfelt: "twijfel", probeert: "probeer", vraagt: "vraag",
  stuurt: "stuur", deelt: "deel", ziet: "zie", wist: "wis", vindt: "vind", stelt: "stel", krijgt: "krijg", koopt: "koop",
  kijkt: "kijk", betaalt: "betaal", begint: "begin", gebruikt: "gebruik", belt: "bel", neemt: "neem", hoeft: "hoef", maakt: "maak",
  typt: "typ", leest: "lees", opent: "open", vertelt: "vertel", kiest: "kies", bespaart: "bespaar", zegt: "zeg", wordt: "word",
  gaat: "ga", doet: "doe", staat: "sta", zoekt: "zoek", tikt: "tik", schrijft: "schrijf", bewaart: "bewaar", geeft: "geef",
};
/** Here someone else does it to u ("Lettie maakt u wegwijs"), so the verb keeps its t. */
const SOMEONE_ELSE = /(?:^|[^\p{L}])(?:lettie|ze|zij|die|dat|familie|bank|iemand)$/iu;

const like = (from: string, to: string) => (from[0] === from[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to);
const L = "(?<![\\p{L}\\d])";
const R = "(?![\\p{L}\\d])";
const re = (body: string) => new RegExp(`${L}(?:${body})${R}`, "giu");
const VERB_U = re(`(${Object.keys(INVERTED).join("|")}) u`);
/** "u ... heeft" in one clause; not when someone else is the one who has it. */
const U_HEEFT = re("(u)((?: (?!lettie|familie|die|dat|wie)[^\\s.,:;?!]+){0,5}) heeft");

function rewrite(text: string): string {
  return text
    .replace(VERB_U, (all: string, verb: string, at: number, whole: string) =>
      SOMEONE_ELSE.test(whole.slice(0, at).trimEnd()) ? `${verb} je` : `${like(verb, INVERTED[verb.toLowerCase()])} je`,
    )
    .replace(U_HEEFT, (_all: string, u: string, between: string) => `${like(u, "je")}${between} hebt`)
    .replace(re("(van) u"), "$1 jou")
    .replace(re("alstublieft"), (m) => like(m, "alsjeblieft"))
    .replace(re("uzelf"), (m) => like(m, "jezelf"))
    .replace(re("uw|u"), (m) => like(m, "je"));
}

export function toJe(text: string): string {
  // Links stay as they are.
  return text
    .split(/(https?:\/\/\S+)/)
    .map((part, i) => (i % 2 ? part : rewrite(part)))
    .join("");
}

/** One of our own Dutch sentences, the way this person wants to be addressed. */
export function forPerson(form: AddressForm | null | undefined, text: string): string {
  return form === "je" ? toJe(text) : text;
}
