/**
 * Turns a written Dutch answer into text the speech model can read. The model misreads digits
 * ("€ 48" came out as "1840"), so every number is written out in words first: nothing with a digit
 * in it may reach the model. What a number is (an amount, a date, a phone number) decides how it is said.
 */

const ONES = [
  "nul", "één", "twee", "drie", "vier", "vijf", "zes", "zeven", "acht", "negen", "tien",
  "elf", "twaalf", "dertien", "veertien", "vijftien", "zestien", "zeventien", "achttien", "negentien",
];
const TENS = ["", "", "twintig", "dertig", "veertig", "vijftig", "zestig", "zeventig", "tachtig", "negentig"];
const MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const MONTH = MONTHS.join("|");

/**
 * 1284 becomes "duizend tweehonderd vier en tachtig". Officially long numbers are written as one word,
 * but the model stumbles over those (276 was heard as 277, 396 as 390). With spaces it says them right.
 */
export function numberWords(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) {
    const one = n % 10;
    const ten = TENS[Math.floor(n / 10)];
    if (!one) return ten;
    return `${one === 1 ? "een" : ONES[one]} en ${ten}`;
  }
  if (n < 1000) {
    const h = Math.floor(n / 100);
    return `${h === 1 ? "" : ONES[h]}honderd${n % 100 === 1 ? " een" : n % 100 ? ` ${numberWords(n % 100)}` : ""}`;
  }
  const [size, name] = n < 1e6 ? [1e3, "duizend"] : n < 1e9 ? [1e6, " miljoen"] : [1e9, " miljard"];
  const top = Math.floor(n / size);
  const head = size === 1e3 && top === 1 ? "duizend" : `${numberWords(top)}${name}`;
  return n % size ? `${head} ${numberWords(n % size)}` : head;
}

function yearWords(y: number): string {
  if (y < 1100 || y >= 2000) return numberWords(y);
  const rest = y % 100;
  return `${numberWords(Math.floor(y / 100))}honderd${rest ? ` ${numberWords(rest)}` : ""}`;
}

function ordinalWords(n: number): string {
  if (n === 1) return "eerste";
  if (n === 3) return "derde";
  const w = numberWords(n);
  const last = n % 100;
  if (last === 1) return `${w.slice(0, -"één".length)}eerste`;
  if (last === 3) return `${w.slice(0, -"drie".length)}derde`;
  return w + (last === 8 || last >= 20 || last === 0 ? "ste" : "de");
}

/** One digit at a time, with a small pause between the groups as written. */
const digits = (s: string) =>
  s
    .split(/\D+/)
    .filter(Boolean)
    .map((g) => [...g].map((d) => ONES[Number(d)]).join(" "))
    .join(", ");
const letters = (s: string) => [...s].join(" ");
const whole = (s: string) => Number(s.replace(/\./g, ""));

function amount(int: string, cents?: string): string {
  const euros = whole(int);
  const c = cents && /^\d+$/.test(cents) ? Number(cents.padEnd(2, "0")) : 0;
  if (!euros && c) return `${numberWords(c)} cent`;
  return `${numberWords(euros)} euro${c ? ` en ${numberWords(c)} cent` : ""}`;
}

function time(h: string, m: string): string {
  return `${numberWords(Number(h))} uur${Number(m) ? ` ${numberWords(Number(m))}` : ""}`;
}

/** Web and mail addresses: "belastingdienst punt nl". Digits in them are handled by the last rules. */
const address = (s: string) =>
  s
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "")
    .replace(/@/g, " apenstaartje ")
    .replace(/\./g, " punt ")
    .replace(/\//g, " schuine streep ")
    .replace(/-/g, " streepje ")
    .replace(/_/g, " laag streepje ")
    .replace(/[?=&#%:]+/g, " ");

const SHORT: [RegExp, string][] = [
  [/\bbijv\./gi, "bijvoorbeeld"],
  [/\bbv\./g, "bijvoorbeeld"],
  [/\bd\.w\.z\./gi, "dat wil zeggen"],
  [/\bi\.v\.m\./gi, "in verband met"],
  [/\bm\.b\.t\./gi, "met betrekking tot"],
  [/\bo\.a\./gi, "onder andere"],
  [/\be\.d\./gi, "en dergelijke"],
  [/\bt\.a\.v\./gi, "ter attentie van"],
  [/\ba\.u\.b\./gi, "alstublieft"],
  [/\bt\/m\b/gi, "tot en met"],
  [/\bp\/m\b/gi, "per maand"],
  [/\ben\/of\b/gi, "en of"],
  [/\benz\./gi, "enzovoort"],
  [/\bca\./gi, "ongeveer"],
  [/\bmax\./gi, "maximaal"],
  [/\bmin\./gi, "minimaal"],
  [/\bincl\./gi, "inclusief"],
  [/\bexcl\./gi, "exclusief"],
  [/\bnr\./gi, "nummer"],
  [/\btel\./gi, "telefoon"],
  [/\bdhr\./gi, "de heer"],
  [/\bmevr?\./gi, "mevrouw"],
];

const NUM = String.raw`\d{1,3}(?:\.\d{3})+|\d+`;

export function speakable(written: string): string {
  let t = written.normalize("NFC").replace(/[\u00a0\u202f\u2009]/g, " ").replace(/[‐‑]/g, "-").replace(/[*#`]+/g, " ");
  for (const [short, long] of SHORT) t = t.replace(short, long);

  t = t
    // addresses first: their dots and digits are not sentence ends or amounts
    .replace(/\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, address)
    .replace(/\b(?:https?:\/\/|www\.)[^\s,;)]*[^\s,;).!?:]/gi, address)
    .replace(/\b(?:[a-z0-9-]+\.)+(?:nl|be|com|eu|org|net|nu|ly|info|shop|app|gov|site|online|top|xyz|vlaanderen|amsterdam)\b(?:\/[^\s,;)]*[^\s,;).!?:])?/gi, address)
    // bank account numbers
    .replace(/\b([A-Z]{2})(\d{2}) ?([A-Z]{4}) ?(\d{4}) ?(\d{4}) ?(\d{2})\b/g, (_, c, k, bank, a, b, d) => `${letters(c)}, ${digits(k)}, ${letters(bank)}, ${digits(`${a} ${b} ${d}`)}`)
    .replace(/\b(BE)(\d{2}) ?(\d{4}) ?(\d{4}) ?(\d{4})\b/g, (_, c, k, a, b, d) => `${letters(c)}, ${digits(`${k} ${a} ${b} ${d}`)}`)
    // dates
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y, mo, d) => (MONTHS[Number(mo) - 1] ? `${Number(d)} ${MONTHS[Number(mo) - 1]} ${y}` : m))
    .replace(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/g, (m, d, mo, y) => (MONTHS[Number(mo) - 1] && Number(d) <= 31 ? `${Number(d)} ${MONTHS[Number(mo) - 1]} ${y}` : m))
    .replace(new RegExp(String.raw`\b(${MONTH}) (\d{4})\b`, "gi"), (_, mo, y) => `${mo} ${yearWords(Number(y))}`)
    .replace(new RegExp(String.raw`\b(\d{1,2})(?= (?:${MONTH})\b)`, "gi"), (_, d) => numberWords(Number(d)))
    // amounts
    .replace(new RegExp(String.raw`€ ?(${NUM}(?:,\d+)?) (miljoen|miljard)\b`, "g"), "$1 $2 euro")
    .replace(new RegExp(String.raw`(?:€|\bEUR\b) ?(${NUM})(?:,(\d{1,2}|-{1,2}|–))?(?![\d])(?: euro\b)?`, "g"), (_, i, c) => amount(i, c))
    .replace(new RegExp(String.raw`(?<![\d.,])(${NUM})(?:,(\d{2}|-{1,2}|–))? ?(?:euro\b|€)`, "gi"), (_, i, c) => amount(i, c))
    // phone numbers: +31, 0800, 088, 06, 14 020
    .replace(/(?<![\w.,])\+\d[\d ()-]{7,}\d\b/g, (m) => `plus ${digits(m.replace("(0)", ""))}`)
    .replace(/(?<![\w.,])0\d{1,3}[- ]?\d(?:[ -]?\d){3,8}\b/g, digits)
    .replace(/\b14 (0\d{2,3})\b/g, (_, n) => `veertien, ${digits(n)}`)
    .replace(/\b11([23])\b/g, (m) => digits(m))
    // times
    .replace(/\b([01]?\d|2[0-3])[:.]([0-5]\d) ?uur\b/gi, (_, h, m) => time(h, m))
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_, h, m) => time(h, m))
    .replace(/ uur ?[-–] ?/g, " uur tot ")
    .replace(/\b24\/7\b/g, "dag en nacht")
    .replace(/(?<![\w/])1\/2(?![\w/])/g, "een half")
    .replace(/(?<![\w/])([13])\/4(?![\w/])/g, (_, n) => `${numberWords(Number(n))} kwart`)
    .replace(/(?<![\w/])([12])\/3(?![\w/])/g, (_, n) => `${numberWords(Number(n))} derde`)
    // 1e, 2de, 20ste
    .replace(/\b(\d{1,3})(?:e|de|ste)\b/g, (_, n) => ordinalWords(Number(n)))
    // house numbers: 12a
    .replace(/(?<![\w./-])(\d{1,3})([a-z])\b(?![./-]\w)/g, (_, n, l) => `${numberWords(Number(n))} ${l.toUpperCase()}`)
    // postcode
    .replace(/\b([1-9]\d)(\d{2}) ?([A-Z]{2})\b/g, (_, a, b, l) => `${numberWords(Number(a))} ${b[0] === "0" ? digits(b[0] + " " + b[1]).replace(",", "") : numberWords(Number(b))} ${letters(l)}`)
    // ranges
    .replace(/(\d) ?[-–] ?(?=\d{1,3}(?:\s|%)(?!\d))/g, (m, d, at, all) => (/\d[-–]\d*$/.test(all.slice(0, at + 1)) ? m : `${d} tot `))
    .replace(/ ?%/g, " procent")
    .replace(/(\d) ?[x×](?= |$)/g, "$1 keer")
    // reference numbers: letters and digits mixed, digits with separators, five or more digits, or a leading zero
    .replace(/\b(?=[\w./-]*\d)(?=[\w./-]*(?:[a-z]\d|\d[a-z]|\d[/-]\d|\.\d+\.\d))[a-z\d]+(?:[./-][a-z\d]+)*\b/gi, (m) => (isGrouped(m) ? m : reference(m)))
    .replace(/(?<![\d.,])\d{5,}(?![.,]?\d)/g, digits)
    .replace(/(?<![\d.,])0\d+\b/g, digits)
    // years, decimals, all other numbers
    .replace(/\b(in|van|over|voor|jaar|sinds|tot|vanaf|en|belastingjaar) ((?:19|20)\d{2})\b(?![.,]\d)/gi, (_, w, y) => `${w} ${yearWords(Number(y))}`)
    .replace(new RegExp(String.raw`(${NUM}),(\d+)`, "g"), (_, i, d) => `${numberWords(whole(i))} komma ${d.length <= 2 && d[0] !== "0" ? numberWords(Number(d)) : digits(d)}`)
    .replace(new RegExp(NUM, "g"), (n) => (whole(n) < 1e12 ? numberWords(whole(n)) : digits(n)))
    .replace(/€/g, "euro")
    .replace(/&/g, " en ")
    .replace(/\+/g, " plus ")
    // Letters the model would try to read as a word.
    .replace(/\b(BSN|UWV|SVB|CJIB|CAK|CBR|RDW|ING|KPN|GGD|SMS|PDF|QR|BTW|KVK)\b/gi, (m) => (m === m.toUpperCase() || /^(kvk|sms|btw|qr|pdf)$/i.test(m) ? letters(m.toUpperCase()) : m));

  return t
    .replace(/[•▪●]/g, "\n")
    .replace(/ ?\(/g, ", ")
    .replace(/\)(?= ?\p{L})/gu, ", ")
    .replace(/[“”„"«»‘()[\]{}<>|\\~^_]/g, " ")
    .replace(/ [-–—] /g, ", ")
    .replace(/[ \t]+/g, " ")
    .replace(/ +([.,!?;:])/g, "$1")
    .replace(/,(?=[.!?;:,])/g, "")
    .trim();
}

const isGrouped = (s: string) => /^\d{1,3}(?:\.\d{3})+$/.test(s);
const reference = (s: string) =>
  (s.match(/\d+|[a-z]+/gi) ?? []).map((p) => (/\d/.test(p) ? digits(p) : p.length <= 3 ? letters(p.toUpperCase()) : p)).join(", ");

const LONGEST = 220;
const SHORTEST = 40;

/** Pieces of one or two sentences. The first can be heard while the next is being made. */
export function speechParts(written: string): string[] {
  const sentences = speakable(written)
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => /\p{L}/u.test(l))
    .map((l) => (/[.!?]$/.test(l) ? l : `${l.replace(/[,;:]$/, "")}.`))
    .flatMap((l) => l.split(/(?<=[.!?])\s+/))
    .flatMap(shorten);
  const parts: string[] = [];
  for (const s of sentences) {
    const last = parts.at(-1);
    if (last !== undefined && last.length < SHORTEST && last.length + s.length < LONGEST) parts[parts.length - 1] = `${last} ${s}`;
    else parts.push(s);
  }
  return parts;
}

/** A very long sentence is cut at a comma, or else at a space. */
function shorten(s: string): string[] {
  if (s.length <= LONGEST) return [s];
  const comma = Math.max(s.lastIndexOf(", ", LONGEST), s.lastIndexOf("; ", LONGEST), s.lastIndexOf(": ", LONGEST));
  const space = s.lastIndexOf(" ", LONGEST);
  const at = comma > SHORTEST ? comma + 1 : space > 0 ? space : LONGEST;
  return [s.slice(0, at).trim(), ...shorten(s.slice(at).trim())];
}
