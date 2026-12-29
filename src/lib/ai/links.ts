import { lookupDomain, normalizeDomain } from "./domain";

/**
 * Web address check for scam checks: the links in a message and the sender's email address.
 *
 * What it does, and what it deliberately does not do:
 * - It never opens a link. Opening a scam link from our server could tell the scammer the
 *   message was read (links often carry a code per victim), and fetching user-supplied URLs is
 *   a classic server attack (SSRF). Shortened links are reported as "hides where it goes".
 * - It only sends a bare domain name (no path, no query, nothing from the message) to two
 *   outside services: rdap.org (registration date, already used by the shop check) and Quad9
 *   (a Swiss non-profit DNS service that blocks domains on threat lists from many security
 *   companies). Both are free and need no account.
 * - The rest runs here: lookalike domains of banks, government and parcel services, letters
 *   from other alphabets, raw IP addresses, a "bank" mailing from Gmail, and so on.
 */

export interface Brand {
  name: string;
  /** Official registrable domains. Anything else that uses the name is a lookalike. */
  domains: string[];
  /** Words that point to this brand in a domain. Short ones (< 5 letters) only match as a whole word. */
  keys: string[];
}

export const BRANDS: Brand[] = [
  // Netherlands: government
  { name: "Belastingdienst", domains: ["belastingdienst.nl", "toeslagen.nl", "rijksoverheid.nl", "overheid.nl"], keys: ["belastingdienst", "toeslagen"] },
  { name: "DigiD", domains: ["digid.nl", "rijksoverheid.nl", "overheid.nl"], keys: ["digid"] },
  { name: "MijnOverheid", domains: ["mijnoverheid.nl", "overheid.nl"], keys: ["mijnoverheid", "rijksoverheid"] },
  { name: "CJIB", domains: ["cjib.nl"], keys: ["cjib"] },
  { name: "SVB", domains: ["svb.nl"], keys: ["svb"] },
  { name: "UWV", domains: ["uwv.nl"], keys: ["uwv"] },
  { name: "DUO", domains: ["duo.nl"], keys: ["duo"] },
  { name: "RDW", domains: ["rdw.nl"], keys: ["rdw"] },
  // Netherlands: banks and payments
  { name: "ING", domains: ["ing.nl", "ing.com", "ing.be", "mijn.ing.nl"], keys: ["ing", "mijning"] },
  { name: "Rabobank", domains: ["rabobank.nl", "rabobank.com"], keys: ["rabobank", "rabo"] },
  { name: "ABN AMRO", domains: ["abnamro.nl", "abnamro.com"], keys: ["abnamro", "abn"] },
  { name: "SNS", domains: ["snsbank.nl", "sns.nl"], keys: ["snsbank", "sns"] },
  { name: "ASN Bank", domains: ["asnbank.nl"], keys: ["asnbank"] },
  { name: "RegioBank", domains: ["regiobank.nl"], keys: ["regiobank"] },
  { name: "Triodos", domains: ["triodos.nl", "triodos.com", "triodos.be"], keys: ["triodos"] },
  { name: "Knab", domains: ["knab.nl"], keys: ["knab"] },
  { name: "bunq", domains: ["bunq.com"], keys: ["bunq"] },
  { name: "Tikkie", domains: ["tikkie.me", "abnamro.nl"], keys: ["tikkie"] },
  { name: "iDEAL", domains: ["ideal.nl", "currencenl.nl"], keys: ["ideal"] },
  { name: "PayPal", domains: ["paypal.com", "paypal.me", "paypal.nl"], keys: ["paypal"] },
  { name: "Visa", domains: ["visa.com", "visa.nl", "visa.be"], keys: ["visa"] },
  { name: "Mastercard", domains: ["mastercard.com", "mastercard.nl", "mastercard.us"], keys: ["mastercard"] },
  { name: "ICS", domains: ["icscards.nl", "icscards.com"], keys: ["icscards"] },
  // Netherlands: parcels, shops, telecom, energy
  { name: "PostNL", domains: ["postnl.nl", "postnl.com", "postnl.be"], keys: ["postnl"] },
  { name: "DHL", domains: ["dhl.nl", "dhl.com", "dhl.de", "dhl.be", "dhlparcel.nl", "dhlparcel.be"], keys: ["dhl", "dhlparcel"] },
  { name: "DPD", domains: ["dpd.nl", "dpd.com", "dpd.be", "dpdgroup.com"], keys: ["dpd"] },
  { name: "GLS", domains: ["gls-info.nl", "gls-group.eu", "gls-group.com", "gls-belgium.com"], keys: ["gls"] },
  { name: "bol", domains: ["bol.com"], keys: ["bolcom"] },
  { name: "Marktplaats", domains: ["marktplaats.nl", "marktplaats.com"], keys: ["marktplaats"] },
  { name: "Coolblue", domains: ["coolblue.nl", "coolblue.be"], keys: ["coolblue"] },
  { name: "KPN", domains: ["kpn.com", "kpn.nl"], keys: ["kpn"] },
  { name: "Odido", domains: ["odido.nl"], keys: ["odido"] },
  { name: "Ziggo", domains: ["ziggo.nl"], keys: ["ziggo"] },
  { name: "Vodafone", domains: ["vodafone.nl", "vodafone.com", "vodafone.be"], keys: ["vodafone"] },
  { name: "Eneco", domains: ["eneco.nl", "eneco.be"], keys: ["eneco"] },
  { name: "Vattenfall", domains: ["vattenfall.nl", "vattenfall.com"], keys: ["vattenfall"] },
  { name: "Essent", domains: ["essent.nl"], keys: ["essent"] },
  // Big tech that scams like to copy
  { name: "Microsoft", domains: ["microsoft.com", "live.com", "outlook.com", "office.com", "microsoftonline.com", "hotmail.com"], keys: ["microsoft", "office365", "outlook", "hotmail"] },
  { name: "Apple", domains: ["apple.com", "icloud.com"], keys: ["apple", "icloud", "appleid"] },
  { name: "Google", domains: ["google.com", "google.nl", "gmail.com", "youtube.com"], keys: ["google", "gmail"] },
  { name: "WhatsApp", domains: ["whatsapp.com", "whatsapp.net", "wa.me"], keys: ["whatsapp"] },
  { name: "Facebook", domains: ["facebook.com", "fb.com", "meta.com", "facebookmail.com"], keys: ["facebook"] },
  { name: "Instagram", domains: ["instagram.com"], keys: ["instagram"] },
  { name: "Netflix", domains: ["netflix.com"], keys: ["netflix"] },
  { name: "Amazon", domains: ["amazon.com", "amazon.nl", "amazon.de", "amazon.co.uk"], keys: ["amazon"] },
  // Belgium
  { name: "FOD Financiën", domains: ["belgium.be", "fgov.be", "myminfin.be"], keys: ["myminfin", "minfin", "financien"] },
  { name: "itsme", domains: ["itsme-id.com", "itsme.be"], keys: ["itsme"] },
  { name: "Card Stop", domains: ["cardstop.be"], keys: ["cardstop"] },
  { name: "bpost", domains: ["bpost.be", "bpost.com"], keys: ["bpost"] },
  { name: "Belfius", domains: ["belfius.be"], keys: ["belfius"] },
  { name: "KBC", domains: ["kbc.be", "kbc.com"], keys: ["kbc"] },
  { name: "BNP Paribas Fortis", domains: ["bnpparibasfortis.be", "bnpparibas.com"], keys: ["bnpparibas", "fortis"] },
  { name: "Argenta", domains: ["argenta.be"], keys: ["argenta"] },
  { name: "Mypension", domains: ["mypension.be", "sfpd.fgov.be"], keys: ["mypension"] },
  // United States
  { name: "IRS", domains: ["irs.gov"], keys: ["irs"] },
  { name: "USPS", domains: ["usps.com", "usps.gov"], keys: ["usps"] },
  { name: "UPS", domains: ["ups.com"], keys: ["ups"] },
  { name: "FedEx", domains: ["fedex.com"], keys: ["fedex"] },
  { name: "Social Security", domains: ["ssa.gov"], keys: ["ssa", "socialsecurity"] },
  { name: "Medicare", domains: ["medicare.gov", "cms.gov"], keys: ["medicare"] },
  { name: "Chase", domains: ["chase.com", "jpmorganchase.com"], keys: ["chase"] },
  { name: "Bank of America", domains: ["bankofamerica.com", "bofa.com"], keys: ["bankofamerica"] },
  { name: "Wells Fargo", domains: ["wellsfargo.com"], keys: ["wellsfargo"] },
  // United Kingdom
  { name: "HMRC", domains: ["gov.uk"], keys: ["hmrc"] },
  { name: "NHS", domains: ["nhs.uk", "nhs.net", "gov.uk"], keys: ["nhs"] },
  { name: "Royal Mail", domains: ["royalmail.com"], keys: ["royalmail"] },
  { name: "Evri", domains: ["evri.com"], keys: ["evri"] },
  { name: "Barclays", domains: ["barclays.co.uk", "barclays.com", "barclays"], keys: ["barclays"] },
  { name: "Lloyds Bank", domains: ["lloydsbank.com", "lloydsbank.co.uk", "lloydsbankinggroup.com"], keys: ["lloyds", "lloydsbank"] },
  { name: "NatWest", domains: ["natwest.com"], keys: ["natwest"] },
  { name: "HSBC", domains: ["hsbc.co.uk", "hsbc.com"], keys: ["hsbc"] },
  // Canada, Australia
  { name: "Canada Post", domains: ["canadapost.ca", "canadapost-postescanada.ca"], keys: ["canadapost"] },
  { name: "Australia Post", domains: ["auspost.com.au"], keys: ["auspost"] },
  { name: "myGov", domains: ["my.gov.au"], keys: ["mygov"] },
  { name: "CommBank", domains: ["commbank.com.au", "cba.com.au"], keys: ["commbank"] },
];

/**
 * Companies with their own site in many countries. "vodafone.ie" or "dhl.co.uk" is theirs, so the bare name on
 * the address of such a country is no lookalike. We don't call it official either: we didn't check them all.
 */
const WORLDWIDE = ["ING", "PayPal", "Visa", "Mastercard", "DHL", "DPD", "Vodafone", "Microsoft", "Apple", "Google", "Facebook", "Netflix", "Amazon", "UPS", "FedEx", "HSBC"];
const COUNTRY_SITES = ["co.uk", "ie", "ca", "com.au", "co.nz", "co.za", "fr", "de", "es", "it", "pt", "at", "ch", "lu", "se", "no", "dk", "fi", "pl", "cz", "nl", "be", "com.br", "co.in", "co.jp", "com.mx", "com.tr"];

function isCountrySite(domain: string, brand: Brand): boolean {
  const dot = domain.indexOf(".");
  return WORLDWIDE.includes(brand.name) && brand.keys.includes(domain.slice(0, dot)) && COUNTRY_SITES.includes(domain.slice(dot + 1));
}

/** Link shorteners: the real destination is hidden. We don't open them to find out. */
const SHORTENERS = [
  "bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "rebrand.ly", "s.id", "shorturl.at", "t.ly", "ow.ly", "tiny.cc", "rb.gy",
  "goo.gl", "buff.ly", "bitly.com", "v.gd", "shorturl.gg", "lnkd.in", "qrco.de", "short.gy", "tiny.one", "urlz.fr",
];

/** Free email providers. A bank or government office never writes from one of these. */
const FREE_MAIL = [
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "hotmail.nl", "live.com", "live.nl", "msn.com", "yahoo.com",
  "yahoo.nl", "icloud.com", "me.com", "aol.com", "gmx.com", "gmx.net", "gmx.de", "proton.me", "protonmail.com", "mail.com",
  "zoho.com", "yandex.com", "yandex.ru", "ziggo.nl", "kpnmail.nl", "planet.nl", "home.nl", "telenet.be", "skynet.be",
];

/** Top-level domains that security researchers see far more often in phishing than in normal post. A weak sign on its own. */
const RISKY_TLDS = ["top", "xyz", "icu", "click", "cyou", "sbs", "buzz", "cfd", "rest", "bond", "lol", "monster", "quest", "zip", "mov", "su", "tk", "ml", "ga", "cf", "gq"];

export type LinkSignal =
  | "blocklisted" // on a threat list (Quad9 blocks it)
  | "lookalike" // uses a brand name but isn't that brand's domain
  | "brand_in_subdomain" // belastingdienst.nl.veilig-inloggen.top
  | "foreign_letters" // xn-- (letters from another alphabet that look like ours)
  | "ip_address" // http://185.12.3.4/login
  | "shortener" // bit.ly and friends
  | "young" // registered less than 6 months ago
  | "risky_tld" // .top, .xyz, ...
  | "free_mail_brand" // "Rabobank" writing from a Gmail address
  | "sender_mismatch"; // says it is from ING, the address is someone else's

/** Signals that on their own are enough to say: be careful. */
export const STRONG_SIGNALS: LinkSignal[] = ["blocklisted", "lookalike", "brand_in_subdomain", "foreign_letters", "ip_address", "free_mail_brand", "sender_mismatch"];

export interface AddressFinding {
  /** What we saw, reduced to the host (never the path or query). */
  host: string;
  /** Registrable domain, e.g. "veilig-ing.top". Null for IP addresses. */
  domain: string | null;
  role: "link" | "sender";
  signals: LinkSignal[];
  /** The brand this address pretends to be, or is officially. */
  brand: string | null;
  /** True when the domain is one of that brand's own. */
  official: boolean;
  ageDays: number | null;
}

export interface LinkReport {
  findings: AddressFinding[];
  /** Strongest signal across all findings drives the floor on the verdict. */
  strong: boolean;
  blocklisted: boolean;
}

export interface AddressInput {
  /** Links as seen in the message (with or without https://). */
  urls: string[];
  /** The sender's email address, if visible. */
  senderEmail: string | null;
  /** Who the message says it is from ("ING", "Belastingdienst"), if any. */
  claimedSender: string | null;
}

const MAX_ADDRESSES = 6;

/** Host of a link or email address, lower case, IDN kept as xn-- (so lookalike letters show). */
export function hostOf(raw: string): string | null {
  let s = raw.trim().replace(/^[<("'[]+|[>)"'\].,;:!?]+$/g, "");
  if (!s) return null;
  s = s.replace(/\[\.\]/g, ".").replace(/^hxxp/i, "http");
  if (s.includes("@") && !s.includes("/")) s = s.slice(s.lastIndexOf("@") + 1);
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase().replace(/\.$/, "").replace(/^\[|\]$/g, "");
    if (!host.includes(".") && !host.includes(":")) return null;
    if (!/^[a-z0-9.:-]+$/.test(host)) return null;
    return host;
  } catch {
    return null;
  }
}

function isIp(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":");
}

/** Words in a domain label: "mijn-ing2-veilig" -> ["mijn", "ing", "veilig"]. */
function words(label: string): string[] {
  return label.split(/[^a-z]+/).filter(Boolean);
}

/** Levenshtein distance, small strings only. */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** Common letter swaps in lookalikes: rn -> m, vv -> w, 0 -> o, 1/l -> i. */
function unconfuse(s: string): string {
  return s.replace(/rn/g, "m").replace(/vv/g, "w").replace(/0/g, "o").replace(/[1l|]/g, "i").replace(/5/g, "s").replace(/3/g, "e");
}

/** Names that are also ordinary words; they only count as a whole word. */
const WHOLE_WORD = ["ideal", "visa", "apple", "chase", "lloyds", "mygov"];

/**
 * Does a domain label or sender name use this brand key? Short keys must be a whole word
 * ("mijn-ing" yes, "booking" no); middle ones must start a word ("appleid" yes, "pineapple"
 * no); long ones may sit anywhere, also with lookalike letters ("rab0bank").
 */
function keyIn(text: string, key: string): boolean {
  const ws = words(text);
  if (key.length < 5 || WHOLE_WORD.includes(key)) return ws.includes(key);
  if (key.length < 8) return ws.some((w) => w.startsWith(key)) || text.split(/[^a-z0-9|]+/).some((w) => unconfuse(w).startsWith(unconfuse(key)));
  return text.replace(/[^a-z]/g, "").includes(key) || unconfuse(text.replace(/[^a-z0-9|]/g, "")).includes(unconfuse(key));
}

function isOfficial(domain: string, brand: Brand): boolean {
  return brand.domains.some((d) => domain === d || domain.endsWith(`.${d}`));
}

function officialBrand(domain: string): Brand | null {
  return BRANDS.find((b) => isOfficial(domain, b)) ?? null;
}

/** Brand that a piece of text (a domain label or a sender name) points to. */
export function brandIn(text: string): Brand | null {
  const t = text.toLowerCase();
  for (const brand of BRANDS) if (brand.keys.some((k) => keyIn(t, k))) return brand;
  // One-letter typos of longer names: "rabobamk", "postn1", "belastingdlenst".
  for (const word of t.split(/[^a-z0-9]+/).filter((w) => w.length >= 6)) {
    for (const brand of BRANDS) if (brand.keys.some((k) => k.length >= 6 && distance(unconfuse(word), unconfuse(k)) <= 1)) return brand;
  }
  return null;
}

/** Everything we can say about one address without asking anyone. */
export function inspectAddress(raw: string, role: "link" | "sender", claimedSender: string | null): AddressFinding | null {
  const host = hostOf(raw);
  if (!host) return null;
  const finding: AddressFinding = { host, domain: null, role, signals: [], brand: null, official: false, ageDays: null };
  if (isIp(host)) {
    finding.signals.push("ip_address");
    return finding;
  }
  const domain = normalizeDomain(host);
  finding.domain = domain;
  if (!domain) return null;
  if (host.split(".").some((l) => l.startsWith("xn--"))) finding.signals.push("foreign_letters");

  const own = officialBrand(domain);
  if (own) {
    finding.brand = own.name;
    finding.official = true;
  } else {
    const label = domain.slice(0, domain.indexOf("."));
    const fromDomain = brandIn(label);
    const sub = host.slice(0, Math.max(0, host.length - domain.length - 1));
    const fromSub = sub ? (brandIn(sub) ?? (BRANDS.find((b) => b.domains.some((d) => sub.includes(d))) || null)) : null;
    if (fromDomain && isCountrySite(domain, fromDomain)) {
      finding.brand = fromDomain.name;
    } else if (fromDomain) {
      finding.brand = fromDomain.name;
      finding.signals.push("lookalike");
    } else if (fromSub) {
      finding.brand = fromSub.name;
      finding.signals.push("brand_in_subdomain");
    }
    if (SHORTENERS.includes(domain) || SHORTENERS.includes(host)) finding.signals.push("shortener");
    if (RISKY_TLDS.includes(domain.split(".").pop() ?? "")) finding.signals.push("risky_tld");
  }

  if (role === "sender" && claimedSender) {
    const claimed = brandIn(claimedSender);
    if (claimed && !isOfficial(domain, claimed) && !isCountrySite(domain, claimed)) {
      finding.brand = claimed.name;
      finding.signals.push(FREE_MAIL.includes(domain) ? "free_mail_brand" : "sender_mismatch");
    }
  }
  finding.signals = [...new Set(finding.signals)];
  return finding;
}

// --- Outside lookups (domain name only) ------------------------------------------------------

const QUAD9_SECURE = "https://dns9.quad9.net/dns-query";
const QUAD9_PLAIN = "https://dns10.quad9.net/dns-query";

/** A DNS question for an A record, in the binary format DoH expects (RFC 8484). */
export function dnsQuery(domain: string): Uint8Array {
  const labels = domain.split(".").filter(Boolean);
  const bytes: number[] = [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0];
  for (const l of labels) {
    if (l.length > 63) throw new Error("label too long");
    bytes.push(l.length, ...Array.from(l, (c) => c.charCodeAt(0)));
  }
  bytes.push(0, 0, 1, 0, 1);
  return Uint8Array.from(bytes);
}

function base64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** RCODE and answer count from a DNS response. */
export function parseDnsAnswer(buf: Uint8Array): { rcode: number; answers: number } | null {
  if (buf.length < 12) return null;
  return { rcode: buf[3] & 0x0f, answers: (buf[6] << 8) | buf[7] };
}

async function resolve(endpoint: string, domain: string, fetchImpl: typeof fetch): Promise<{ rcode: number; answers: number } | null> {
  try {
    const res = await fetchImpl(`${endpoint}?dns=${base64url(dnsQuery(domain))}`, {
      headers: { Accept: "application/dns-message" },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    return parseDnsAnswer(new Uint8Array(await res.arrayBuffer()));
  } catch {
    return null;
  }
}

/**
 * Quad9 answers "does not exist" (NXDOMAIN) for domains on its threat lists, while its
 * unfiltered twin still resolves them. Both answers together mean: blocked as dangerous.
 * Null when we couldn't tell (timeout, domain really doesn't exist).
 */
export async function quad9Blocks(domain: string, fetchImpl: typeof fetch = fetch): Promise<boolean | null> {
  const [secure, plain] = await Promise.all([resolve(QUAD9_SECURE, domain, fetchImpl), resolve(QUAD9_PLAIN, domain, fetchImpl)]);
  if (!secure || !plain) return null;
  if (secure.rcode === 3 && plain.rcode === 0 && plain.answers > 0) return true;
  if (secure.rcode === 0) return false;
  return null;
}

const SAFE_DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/** All checks for the addresses in one message. Outside lookups run in parallel and are capped at a few seconds. */
export async function checkAddresses(input: AddressInput, now: Date, fetchImpl: typeof fetch = fetch): Promise<LinkReport> {
  const seen = new Set<string>();
  const findings: AddressFinding[] = [];
  const add = (f: AddressFinding | null) => {
    if (!f || seen.has(`${f.role}:${f.host}`) || findings.length >= MAX_ADDRESSES) return;
    seen.add(`${f.role}:${f.host}`);
    findings.push(f);
  };
  if (input.senderEmail) add(inspectAddress(input.senderEmail, "sender", input.claimedSender));
  for (const u of input.urls) add(inspectAddress(u, "link", null));

  await Promise.all(
    findings.map(async (f) => {
      // Big brands' own domains don't need looking up; everything else does.
      if (!f.domain || f.official || !SAFE_DOMAIN.test(f.domain)) return;
      const [blocked, facts] = await Promise.all([quad9Blocks(f.domain, fetchImpl), lookupDomain(f.domain, now, fetchImpl)]);
      if (blocked) f.signals.unshift("blocklisted");
      f.ageDays = facts.ageDays;
      if (facts.ageDays !== null && facts.ageDays < 180) f.signals.push("young");
    }),
  );

  return {
    findings,
    strong: findings.some((f) => f.signals.some((s) => STRONG_SIGNALS.includes(s))),
    blocklisted: findings.some((f) => f.signals.includes("blocklisted")),
  };
}

/** True when there is anything worth telling the model or the user. */
export function hasSignals(report: LinkReport): boolean {
  return report.findings.some((f) => f.signals.length > 0);
}

const SIGNAL_TEXT: Record<LinkSignal, (f: AddressFinding) => string> = {
  blocklisted: () => "staat op een lijst van gevaarlijke websites (Quad9 blokkeert dit domein)",
  lookalike: (f) => `gebruikt de naam ${f.brand}, maar is niet een website van ${f.brand} (nagemaakt adres)`,
  brand_in_subdomain: (f) => `zet ${f.brand} vooraan in het adres, maar het echte domein is ${f.domain}`,
  foreign_letters: () => "bevat letters uit een ander alfabet die op gewone letters lijken",
  ip_address: () => "is een kaal IP-adres in plaats van een websitenaam",
  shortener: () => "is een verkorte link: waar die naartoe gaat, is niet te zien (niet geopend)",
  young: (f) => `is pas ${f.ageDays} dagen geleden geregistreerd`,
  risky_tld: (f) => `eindigt op .${(f.domain ?? "").split(".").pop()}, een extensie die vaak voor oplichting wordt gebruikt`,
  free_mail_brand: (f) => `komt van een gratis e-maildienst (${f.domain}), terwijl het bericht zegt van ${f.brand} te zijn`,
  sender_mismatch: (f) => `hoort niet bij ${f.brand}, terwijl het bericht zegt van ${f.brand} te zijn`,
};

/** Plain facts for the model, inside <adrescontrole>. Hosts only, never paths. */
export function describeReport(report: LinkReport): string {
  return report.findings
    .map((f) => {
      const what = f.role === "sender" ? `Afzenderadres (domein ${f.host})` : `Link naar ${f.host}`;
      if (f.signals.length) return `${what}: ${f.signals.map((s) => SIGNAL_TEXT[s](f)).join("; ")}.`;
      if (f.official) return `${what}: dit is een eigen domein van ${f.brand}.${f.role === "sender" ? " Let op: een afzenderadres kan worden nagemaakt." : ""}`;
      return `${what}: geen waarschuwingen gevonden in de controles${f.ageDays !== null ? ` (${Math.floor(f.ageDays / 365)} jaar oud)` : ""}.`;
    })
    .join("\n");
}

/** A short line the user always sees when the code found a strong sign, whatever the model wrote. */
export function linkNote(report: LinkReport, lang: "nl" | "en"): string | null {
  const f = report.findings.find((x) => x.signals.includes("blocklisted")) ?? report.findings.find((x) => x.signals.some((s) => STRONG_SIGNALS.includes(s)));
  if (!f) return null;
  const where = f.domain ?? f.host;
  const nl = lang === "nl";
  if (f.signals.includes("blocklisted"))
    return nl ? `Let op: ${where} staat op een lijst van gevaarlijke websites. Open de link niet.` : `Note: ${where} is on a list of dangerous websites. Don't open the link.`;
  if (f.signals.includes("free_mail_brand") || f.signals.includes("sender_mismatch"))
    return nl
      ? `Let op: het afzenderadres (${where}) is niet van ${f.brand}.`
      : `Note: the sender's address (${where}) doesn't belong to ${f.brand}.`;
  if (f.brand)
    return nl ? `Let op: ${where} is niet de echte website van ${f.brand}.` : `Note: ${where} is not ${f.brand}'s real website.`;
  return nl ? `Let op: het webadres ${where} ziet er niet normaal uit. Open de link niet.` : `Note: the web address ${where} doesn't look normal. Don't open the link.`;
}
