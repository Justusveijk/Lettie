/**
 * Domain facts for the shop check, from RDAP (the public, free successor of WHOIS).
 * rdap.org redirects to the registry for the TLD. Some registries (like SIDN for .nl)
 * don't publish the registration date; then we say we don't know.
 */
export interface DomainFacts {
  domain: string;
  registered: string | null; // YYYY-MM-DD
  ageDays: number | null;
}

/** "https://www.Shop-Sale.store/nl/p?x=1" -> "shop-sale.store" */
export function normalizeDomain(input: string): string | null {
  const raw = input.trim().toLowerCase();
  if (!raw) return null;
  let host = raw;
  try {
    host = new URL(raw.includes("://") ? raw : `https://${raw}`).hostname;
  } catch {
    return null;
  }
  host = host.replace(/^www\./, "").replace(/\.$/, "");
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
  // Keep the registrable part, also where that has two endings (example.co.uk).
  const parts = host.split(".");
  const twoLevel = [
    "co.uk", "org.uk", "me.uk", "ltd.uk", "gov.uk", "ac.uk", "com.au", "net.au", "org.au", "gov.au", "edu.au", "co.nz", "org.nz", "net.nz",
    "govt.nz", "co.za", "co.in", "co.jp", "com.br", "com.sg", "com.hk", "com.mx", "com.tr", "com.pl",
  ];
  const keep = twoLevel.includes(parts.slice(-2).join(".")) ? 3 : 2;
  return parts.slice(-keep).join(".");
}

/** URLs or bare domains in a piece of text. */
export function domainsIn(text: string): string[] {
  const found = text.match(/\b(?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/\S*)?/gi) ?? [];
  return [...new Set(found.map(normalizeDomain).filter((d): d is string => !!d))];
}

export async function lookupDomain(domain: string, now = new Date(), fetchImpl: typeof fetch = fetch): Promise<DomainFacts> {
  const facts: DomainFacts = { domain, registered: null, ageDays: null };
  try {
    const res = await fetchImpl(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      headers: { Accept: "application/rdap+json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return facts;
    const json = (await res.json()) as { events?: { eventAction?: string; eventDate?: string }[] };
    const reg = json.events?.find((e) => e.eventAction === "registration")?.eventDate;
    if (reg && !Number.isNaN(Date.parse(reg))) {
      facts.registered = reg.slice(0, 10);
      facts.ageDays = Math.floor((now.getTime() - Date.parse(reg)) / 86_400_000);
    }
  } catch {
    /* unknown is fine */
  }
  return facts;
}

export function describeDomain(f: DomainFacts): string {
  if (f.ageDays === null) return `Registratiedatum van ${f.domain}: niet bekend (niet openbaar bij deze registry).`;
  const months = Math.floor(f.ageDays / 30.4);
  const age = f.ageDays < 60 ? `${f.ageDays} dagen` : months < 24 ? `${months} maanden` : `${Math.floor(f.ageDays / 365)} jaar`;
  return `${f.domain} is geregistreerd op ${f.registered}, dus ${age} geleden.`;
}
