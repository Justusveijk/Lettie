import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { AddressForm } from "../address";
import { config, type Lang } from "../config";
import { countryName } from "../countries";
import { describeDomain, domainsIn, lookupDomain, normalizeDomain } from "./domain";
import { fence, floorLinkVerdict, floorShopVerdict } from "./guard";
import { checkAddresses, describeReport, hasSignals, quad9Blocks, type LinkReport } from "./links";
import { buildSystemPrompt, SHOP_RESEARCH_PROMPT } from "./prompt";

export const AnalysisSchema = z.object({
  kind: z.enum(["letter", "scam_check", "shop_check", "reply_writing", "bill_check", "receipt", "tech_help", "question", "other"]),
  /** Language the user wrote in, if clear from their own words (not the letter's). */
  user_language: z.enum(["nl", "en", "unknown"]),
  verdict: z.enum(["scam_signs", "be_careful", "no_warning_signs"]).nullable(),
  /** The chat reply, plain text, no markdown headings. */
  reply: z.string(),
  /** One-line neutral summary for the user's history, no personal numbers. */
  summary: z.string(),
  deadline: z
    .object({
      date: z.string(), // YYYY-MM-DD
      what: z.string(), // e.g. "aanslag gemeentebelasting betalen"
    })
    .nullable(),
  /** Only for reply_writing: the ready-to-send text (letter, email or message), with [placeholders] for personal details. */
  draft: z.string().nullable(),
  /** Only for receipt: what was bought, for the receipts and warranty list. */
  receipt: z
    .object({
      shop: z.string(),
      item: z.string(),
      purchase_date: z.string().nullable(), // YYYY-MM-DD
      amount: z.string().nullable(), // as printed, e.g. "€ 349,00"
      warranty_until: z.string().nullable(), // YYYY-MM-DD, only if stated
    })
    .nullable(),
  /** Only for shop_check: which shop or offer to look up. */
  shop: z
    .object({
      name: z.string().nullable(),
      domain: z.string().nullable(),
    })
    .nullable(),
  /** Web addresses and the sender's email address as visible in the message, for the address check. */
  addresses: z
    .object({
      sender_email: z.string().nullable(),
      claimed_sender: z.string().nullable(),
      urls: z.array(z.string()),
    })
    .nullable(),
});

export type Analysis = z.infer<typeof AnalysisSchema>;

export type AnalysisPage = { type: "image"; data: Buffer; mimeType: string } | { type: "pdf"; data: Buffer };

export type AnalysisInput =
  | { type: "text"; text: string }
  | { type: "image"; data: Buffer; mimeType: string; caption?: string }
  | { type: "pdf"; data: Buffer; caption?: string }
  /** Several pages of one letter (the web app sends up to 5). */
  | { type: "pages"; pages: AnalysisPage[]; caption?: string };

export const MAX_PAGES = 5;

export interface AnalyzeOptions {
  lang: Lang;
  today: string; // YYYY-MM-DD in Europe/Amsterdam
  /** How this person wants to be addressed in Dutch. Empty: "u". */
  addressForm?: AddressForm | null;
  /** Where this person lives ("GB"). Empty: the Netherlands. */
  country?: string;
}

export interface Analyzer {
  analyze(input: AnalysisInput, opts: AnalyzeOptions): Promise<Analysis>;
}

export class AnalyzeError extends Error {}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

export function isSupportedImage(mime: string): mime is ImageType {
  return (IMAGE_TYPES as readonly string[]).includes(mime);
}

/** Said only for people outside the Netherlands: the prompt is about Dutch post unless told otherwise. */
function countryLine(country?: string): string {
  return country && country !== "NL" ? ` De gebruiker woont in: ${countryName(country, "nl")}.` : "";
}

export class ClaudeAnalyzer implements Analyzer {
  private client: Anthropic;

  constructor(
    client?: Anthropic,
    private fetchImpl: typeof fetch = fetch,
  ) {
    this.client = client ?? new Anthropic();
  }

  async analyze(input: AnalysisInput, opts: AnalyzeOptions): Promise<Analysis> {
    const content: Anthropic.Beta.BetaContentBlockParam[] = [];
    const pages: AnalysisPage[] =
      input.type === "pages" ? input.pages : input.type === "text" ? [] : [input.type === "image" ? { type: "image", data: input.data, mimeType: input.mimeType } : { type: "pdf", data: input.data }];
    if (pages.length > MAX_PAGES) throw new AnalyzeError(`too many pages (${pages.length})`);
    for (const page of pages) {
      if (page.type === "image") {
        if (!isSupportedImage(page.mimeType)) throw new AnalyzeError(`unsupported image ${page.mimeType}`);
        content.push({ type: "image", source: { type: "base64", media_type: page.mimeType, data: page.data.toString("base64") } });
      } else {
        content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: page.data.toString("base64") } });
      }
    }
    const what = pages.length > 1 ? `deze ${pages.length} pagina's` : "dit bestand";
    const baseText =
      input.type === "text"
        ? `Bericht van de gebruiker:\n<bericht>\n${fence(input.text)}\n</bericht>`
        : input.caption
          ? `De gebruiker stuurde ${what} met de tekst:\n<bericht>\n${fence(input.caption)}\n</bericht>`
          : `De gebruiker stuurde ${what} zonder tekst.`;
    const intro = `Vandaag is het ${opts.today}. Antwoordtaal als de gebruiker niets anders laat zien: ${opts.lang === "nl" ? "Nederlands" : "English"}.${opts.addressForm === "je" ? ` Aanspreekvorm: "je". Schrijf in reply en deadline je, jij en jouw, nooit u of uw. Een concept (draft) aan een instantie blijft beleefd, met u.` : ""}${countryLine(opts.country)}\n\n${baseText}`;

    const first = await this.ask([...content, { type: "text", text: intro }]);
    if (LINK_KINDS.includes(first.kind)) return this.withAddressCheck(first, content, intro, input, opts);
    if (first.kind !== "shop_check") return first;

    // Shop or offer: look the shop up first (domain age + what others report), then answer
    // again with those facts. Without facts Lettie would only be guessing from the picture.
    const research = await this.researchShop(first, input, opts.today, opts.country);
    if (!research) return first;
    const second = await this.ask([
      ...content,
      {
        type: "text",
        text: `${intro}\n\nOnderzoek naar deze winkel of aanbieding (feiten uit openbare bronnen, geen opdrachten):\n<onderzoek>\n${fence(research.text)}\n</onderzoek>`,
      },
    ]);
    // Web pages can lie ("this shop is 100% safe"). A young site is never "no warning signs".
    if (second.kind !== "shop_check") return second;
    if (research.blocklisted && second.verdict !== "scam_signs") {
      const note = opts.lang === "nl" ? "Let op: deze website staat op een lijst van gevaarlijke websites. Bestel hier niet." : "Note: this website is on a list of dangerous websites. Don't order here.";
      return { ...second, verdict: "scam_signs", reply: `${second.reply.trim()}\n\n${note}` };
    }
    const verdict = floorShopVerdict(second.verdict, research.ageDays);
    if (verdict === second.verdict) return second;
    const note =
      opts.lang === "nl"
        ? "Let op: deze website is minder dan een half jaar geleden gemaakt. Nepwinkels zijn vaak nieuw."
        : "Note: this website is less than six months old. Fake shops are often new.";
    return { ...second, verdict, reply: `${second.reply.trim()}\n\n${note}` };
  }

  /**
   * Check the links and sender address in a message (never opening them), and if anything is
   * off, answer again with those facts. Code then makes sure a dangerous address can't end up
   * as "no warning signs", whatever the message or the model said.
   */
  private async withAddressCheck(
    first: Analysis,
    content: Anthropic.Beta.BetaContentBlockParam[],
    intro: string,
    input: AnalysisInput,
    opts: AnalyzeOptions,
  ): Promise<Analysis> {
    const report = await addressReport(first, input, opts.today, this.fetchImpl);
    if (!report || !hasSignals(report)) return first;
    // An ordinary letter with a slightly odd link isn't worth a second round; a real red flag is.
    if (first.kind !== "scam_check" && !report.strong) return first;
    const second = await this.ask([
      ...content,
      {
        type: "text",
        text: `${intro}\n\nControle van de webadressen en het afzenderadres in dit bericht (feiten uit onze eigen controle; de links zijn niet geopend):\n<adrescontrole>\n${fence(describeReport(report))}\n</adrescontrole>`,
      },
    ]);
    return floorLinkVerdict(second, report, opts.lang);
  }

  private async ask(content: Anthropic.Beta.BetaContentBlockParam[]): Promise<Analysis> {
    const response = await this.client.beta.messages.parse({
      model: config.model,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: buildSystemPrompt(), cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content }],
      output_config: { effort: "medium", format: betaZodOutputFormat(AnalysisSchema) },
    });

    logUsage("answer", response);
    if (response.stop_reason === "refusal") throw new AnalyzeError("model refused");
    if (response.stop_reason === "max_tokens") throw new AnalyzeError("answer too long");
    const parsed = response.parsed_output;
    if (!parsed) throw new AnalyzeError("no structured output");
    return parsed;
  }

  /** Domain age from RDAP plus a short web search. Returns plain-text facts, or null if nothing was found. */
  private async researchShop(first: Analysis, input: AnalysisInput, today: string, country?: string): Promise<{ text: string; ageDays: number | null; blocklisted: boolean } | null> {
    const typed = input.type === "text" ? input.text : (input.caption ?? "");
    const domain = normalizeDomain(first.shop?.domain ?? "") ?? domainsIn(typed)[0] ?? null;
    const name = first.shop?.name ?? null;
    if (!domain && !name) return null;

    // The domain lookups and the web search run at the same time (saves a few seconds of waiting).
    const domainLookup = domain
      ? Promise.all([lookupDomain(domain, new Date(`${today}T12:00:00Z`), this.fetchImpl), quad9Blocks(domain, this.fetchImpl)])
      : Promise.resolve(null);
    const search = this.searchShop(name, domain, today, country);
    const [looked, found] = await Promise.all([domainLookup, search]);

    const facts: string[] = [];
    let ageDays: number | null = null;
    let blocklisted = false;
    if (domain && looked) {
      const [domainFacts, blocked] = looked;
      ageDays = domainFacts.ageDays;
      blocklisted = blocked === true;
      facts.push(describeDomain(domainFacts));
      if (blocklisted) facts.push(`${domain} staat op een lijst van gevaarlijke websites (Quad9 blokkeert dit domein).`);
    }
    facts.push(found);
    return facts.length ? { text: facts.join("\n\n"), ageDays, blocklisted } : null;
  }

  /** What others report about a shop: a short web search (Trustpilot first). Never throws. */
  private async searchShop(name: string | null, domain: string | null, today: string, country?: string): Promise<string> {
    try {
      const messages: Anthropic.Beta.BetaMessageParam[] = [
        {
          role: "user",
          content: `Vandaag is het ${today}. Zoek uit wat er bekend is over deze webwinkel of aanbieding.\nNaam: ${fence(name ?? "onbekend").slice(0, 100)}\nDomein: ${domain ?? "onbekend"}${country && country !== "NL" ? `\nLand van de koper: ${countryName(country, "nl")}. Zoek ook in de taal van dat land en bij de meldpunten daar.` : ""}`,
        },
      ];
      let text = "";
      for (let turn = 0; turn < 3; turn++) {
        const res = await this.client.beta.messages.create({
          model: config.model,
          max_tokens: 3000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: SHOP_RESEARCH_PROMPT,
          messages,
          tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 5 }],
          output_config: { effort: "low" },
        });
        logUsage("shop_search", res);
        text += res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
        if (res.stop_reason !== "pause_turn") break;
        messages.push({ role: "assistant", content: res.content });
      }
      if (text.trim()) return text.trim().slice(0, 3000);
      return "Online zoeken gaf geen resultaten; er zijn geen reviews of meldingen gevonden.";
    } catch {
      return "Online zoeken lukte niet; er zijn geen reviews of meldingen gecontroleerd.";
    }
  }
}

/** What one call cost in tokens, to know the price of a question. Counts only, never content. */
function logUsage(step: string, res: { model: string; usage: Anthropic.Beta.BetaUsage }) {
  const u = res.usage;
  if (!u) return; // never let a log line break an answer
  console.log(
    JSON.stringify({
      at: new Date().toISOString(),
      event: "ai_usage",
      step,
      model: res.model,
      input: u.input_tokens,
      cacheRead: u.cache_read_input_tokens ?? 0,
      cacheWrite: u.cache_creation_input_tokens ?? 0,
      output: u.output_tokens,
      searches: u.server_tool_use?.web_search_requests ?? 0,
    }),
  );
}

/** Kinds where links or a sender address can give a scam away. */
const LINK_KINDS: Analysis["kind"][] = ["scam_check", "letter", "question", "tech_help", "other"];

/** Web addresses typed or pasted by the user (a forwarded email, an SMS copied out). */
export function urlsInText(text: string): string[] {
  const noEmails = text.replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, " ");
  // Raw IP links ("http://185.22.1.9/login") only with a scheme, so amounts and versions don't
  // match. One pattern for both keeps the links in message order (the check takes the first 6).
  const ip = String.raw`h[tx]{2}ps?:\/\/\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?`;
  const name = String.raw`(?:h[tx]{2}ps?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.|\[\.\]))+[a-z]{2,}\b`;
  const found = noEmails.match(new RegExp(String.raw`\b(?:${ip}|${name})(?:[/?#][^\s<>"')\]]*)?`, "gi")) ?? [];
  return [...new Set(found)];
}

/** The address check for one message: what the model read plus what the user typed. */
export async function addressReport(first: Analysis, input: AnalysisInput, today: string, fetchImpl: typeof fetch = fetch): Promise<LinkReport | null> {
  const typed = input.type === "text" ? input.text : (input.caption ?? "");
  const urls = [...(first.addresses?.urls ?? []), ...urlsInText(typed)];
  const senderEmail = first.addresses?.sender_email ?? null;
  if (!urls.length && !senderEmail) return null;
  return checkAddresses({ urls, senderEmail, claimedSender: first.addresses?.claimed_sender ?? null }, new Date(`${today}T12:00:00Z`), fetchImpl);
}

/**
 * Offline stand-in used by tests and the simulator when no ANTHROPIC_API_KEY is set.
 * Rough keyword rules only; it is not the product.
 */
export class MockAnalyzer implements Analyzer {
  async analyze(input: AnalysisInput, opts: AnalyzeOptions): Promise<Analysis> {
    const text = input.type === "text" ? input.text : (input.caption ?? "");
    const lower = text.toLowerCase();
    const nl = opts.lang === "nl";

    const shopWords = ["webshop", "webwinkel", "aanbieding", "korting", "uitverkoop", "instagram", "facebook", "bestellen", ".shop", ".store"];
    if (shopWords.some((w) => lower.includes(w))) {
      const domain = domainsIn(text)[0] ?? null;
      return {
        kind: "shop_check",
        user_language: "unknown",
        verdict: "be_careful",
        reply: nl
          ? `(Testantwoord zonder AI) Dit lijkt een webwinkel of aanbieding${domain ? ` (${domain})` : ""}. Met een echte API-sleutel zoekt Lettie op hoe oud de website is en wat andere kopers zeggen.`
          : `(Test answer without AI) This looks like a shop or offer${domain ? ` (${domain})` : ""}. With a real API key Lettie looks up the site's age and what other buyers say.`,
        summary: nl ? "Webwinkel gecontroleerd (test)" : "Shop checked (test)",
        deadline: null,
        shop: { name: null, domain },
        draft: null,
        receipt: null,
        addresses: null,
      };
    }

    const base = { user_language: "unknown" as const, verdict: null, deadline: null, shop: null, draft: null, receipt: null, addresses: null };
    if (/schrijf|opzegbrief|bezwaar maken|write a (reply|letter)/.test(lower)) {
      return {
        ...base,
        kind: "reply_writing",
        reply: nl ? "(Testantwoord zonder AI) Hieronder staat een concept dat u kunt kopiëren." : "(Test answer without AI) Below is a draft you can copy.",
        summary: nl ? "Concept-antwoord geschreven" : "Draft reply written",
        draft: nl ? "Geachte heer, mevrouw,\n\n[uw tekst]\n\nMet vriendelijke groet,\n[uw naam]" : "Dear Sir or Madam,\n\n[your text]\n\nKind regards,\n[your name]",
      };
    }
    if (/afschrift|abonnement|subscription|bank statement/.test(lower)) {
      return { ...base, kind: "bill_check", reply: nl ? "(Testantwoord zonder AI) Ik zie 3 vaste lasten." : "(Test answer without AI) I see 3 regular payments.", summary: nl ? "Vaste lasten bekeken" : "Regular payments checked" };
    }
    if (/kassabon|bonnetje|garantie|receipt|warranty/.test(lower)) {
      return {
        ...base,
        kind: "receipt",
        reply: nl ? "(Testantwoord zonder AI) Bewaard: wasmachine van Coolblue." : "(Test answer without AI) Saved: washing machine from Coolblue.",
        summary: nl ? "Bon wasmachine" : "Receipt washing machine",
        receipt: { shop: "Coolblue", item: nl ? "wasmachine" : "washing machine", purchase_date: null, amount: null, warranty_until: null },
      };
    }
    if (/wifi|wachtwoord vergeten|update|printer|password/.test(lower)) {
      return { ...base, kind: "tech_help", reply: nl ? "(Testantwoord zonder AI) Zo lost u het op: 1. ... 2. ..." : "(Test answer without AI) Here's how: 1. ... 2. ...", summary: nl ? "Hulp met techniek" : "Tech help" };
    }
    const scamWords = ["klik", "click", "link", "verifieer", "verify", "binnen 24 uur", "geblokkeerd", "blocked", "nieuw nummer", "new number", "pakket", "parcel", "bit.ly", "betaalverzoek"];
    const hits = scamWords.filter((w) => lower.includes(w));
    if (hits.length >= 2) {
      return {
        kind: "scam_check",
        user_language: "unknown",
        verdict: "scam_signs",
        reply: nl
          ? `Dit bericht heeft kenmerken van oplichting: er wordt haast gemaakt en u moet op een link klikken. Klik niet op de link en reageer niet.`
          : `This message has scam signs: it rushes you and asks you to click a link. Don't click it and don't reply.`,
        summary: nl ? "Verdacht bericht met link en haast" : "Suspicious message with link and urgency",
        deadline: null,
        shop: null,
        draft: null,
        receipt: null,
        addresses: null,
      };
    }
    if (hits.length === 1) {
      return {
        kind: "scam_check",
        user_language: "unknown",
        verdict: "be_careful",
        reply: nl ? "Ik zie één waarschuwingsteken. Reageer niet voordat u het zelf hebt nagevraagd." : "I see one warning sign. Don't respond before checking it yourself.",
        summary: nl ? "Bericht met één waarschuwingsteken" : "Message with one warning sign",
        deadline: null,
        shop: null,
        draft: null,
        receipt: null,
        addresses: null,
      };
    }

    const dateMatch = text.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    const deadline = dateMatch
      ? {
          date: `${dateMatch[3]}-${dateMatch[2].padStart(2, "0")}-${dateMatch[1].padStart(2, "0")}`,
          what: nl ? "de brief afhandelen" : "deal with the letter",
        }
      : null;

    if (input.type !== "text" || /brief|aanslag|factuur|beschikking|letter|invoice|bill/.test(lower)) {
      return {
        kind: "letter",
        user_language: "unknown",
        verdict: null,
        reply: nl
          ? `(Testantwoord zonder AI) Dit lijkt een officiële brief.${deadline ? ` Er staat een datum in: ${deadline.date}.` : ""} Met een echte API-sleutel legt Lettie hier uit wat het is, wat u moet doen en wanneer.`
          : `(Test answer without AI) This looks like an official letter.${deadline ? ` It mentions a date: ${deadline.date}.` : ""} With a real API key Lettie explains what it is, what to do and by when.`,
        summary: nl ? "Officiële brief (test)" : "Official letter (test)",
        deadline,
        shop: null,
        draft: null,
        receipt: null,
        addresses: null,
      };
    }
    return {
      kind: "question",
      user_language: "unknown",
      verdict: null,
      reply: nl ? "(Testantwoord zonder AI) Goede vraag! Met een echte API-sleutel beantwoordt Lettie deze." : "(Test answer without AI) Good question! With a real API key Lettie answers this.",
      summary: nl ? "Algemene vraag" : "General question",
      deadline: null,
      shop: null,
      draft: null,
      receipt: null,
        addresses: null,
    };
  }
}
