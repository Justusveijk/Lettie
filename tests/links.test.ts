import { describe, expect, it } from "vitest";
import { addressReport, ClaudeAnalyzer, urlsInText, type Analysis } from "@/lib/ai/analyzer";
import { floorLinkVerdict, safeReply } from "@/lib/ai/guard";
import { brandIn, checkAddresses, dnsQuery, hostOf, inspectAddress, parseDnsAnswer, quad9Blocks } from "@/lib/ai/links";

const NOW = new Date("2027-01-10T12:00:00Z");

/** DNS answer bytes: header with rcode and answer count. */
function dnsAnswer(rcode: number, answers: number): ArrayBuffer {
  const b = new Uint8Array(12);
  b[3] = rcode;
  b[7] = answers;
  return b.buffer;
}

/** A fake internet: Quad9 blocks `blocked`, RDAP knows `ages` (days), every request is recorded. */
function fakeNet(opts: { blocked?: string[]; ages?: Record<string, number> } = {}) {
  const urls: string[] = [];
  const impl = (async (input: string | URL) => {
    const url = String(input);
    urls.push(url);
    if (url.includes("quad9.net")) {
      const q = Buffer.from(new URL(url).searchParams.get("dns")!.replace(/-/g, "+").replace(/_/g, "/"), "base64");
      let i = 12;
      const labels: string[] = [];
      while (q[i]) {
        labels.push(q.subarray(i + 1, i + 1 + q[i]).toString());
        i += q[i] + 1;
      }
      const name = labels.join(".");
      const secure = url.includes("dns9.");
      const blocked = opts.blocked?.includes(name);
      return new Response(secure && blocked ? dnsAnswer(3, 0) : dnsAnswer(0, 1));
    }
    if (url.startsWith("https://rdap.org/domain/")) {
      const name = decodeURIComponent(url.slice("https://rdap.org/domain/".length));
      const days = opts.ages?.[name];
      if (days === undefined) return new Response("{}", { status: 404 });
      const reg = new Date(NOW.getTime() - days * 86_400_000).toISOString();
      return new Response(JSON.stringify({ events: [{ eventAction: "registration", eventDate: reg }] }));
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
  return { impl, urls };
}

describe("reading addresses", () => {
  it("takes the host only, from links, emails and defanged text", () => {
    expect(hostOf("https://Mijn-ING.veilig-login.top/nl/verify?id=123")).toBe("mijn-ing.veilig-login.top");
    expect(hostOf("noreply@rabobank-service.com")).toBe("rabobank-service.com");
    expect(hostOf("pakket-bezorging[.]top")).toBe("pakket-bezorging.top");
    expect(hostOf("javascript:alert(1)")).toBeNull();
    expect(hostOf("hallo")).toBeNull();
  });

  it("finds links in typed text but not amounts or email addresses", () => {
    expect(urlsInText("Betaal € 12.50 via https://postnl-bezorging.top/betaal of mail info@bank.nl")).toEqual(["https://postnl-bezorging.top/betaal"]);
    expect(urlsInText("kijk op www.ing.nl en bit.ly/3xYz")).toEqual(["www.ing.nl", "bit.ly/3xYz"]);
    expect(urlsInText("Log in op http://185.22.1.9/login vóór 1.2.3.4 uur")).toEqual(["http://185.22.1.9/login"]);
    expect(urlsInText("eerst http://10.1.2.3/a dan a.nl")).toEqual(["http://10.1.2.3/a", "a.nl"]);
  });
});

describe("lookalikes", () => {
  it("spots brand names on someone else's domain", () => {
    expect(inspectAddress("https://ing-veilig-bankieren.com/login", "link", null)).toMatchObject({ brand: "ING", signals: ["lookalike"] });
    expect(inspectAddress("rabobamk.nl", "link", null)?.signals).toContain("lookalike");
    expect(inspectAddress("postn1-pakket.nl", "link", null)?.signals).toContain("lookalike");
    expect(inspectAddress("belastingdienst.nl.terugbetaling.top", "link", null)?.signals).toEqual(["brand_in_subdomain", "risky_tld"]);
    expect(inspectAddress("http://185.22.1.9/digid", "link", null)?.signals).toEqual(["ip_address"]);
    expect(inspectAddress("xn--rbobank-2wa.nl", "link", null)?.signals).toContain("foreign_letters");
    expect(inspectAddress("bit.ly/abc", "link", null)?.signals).toEqual(["shortener"]);
  });

  it("leaves the real sites and ordinary words alone", () => {
    for (const ok of ["https://mijn.ing.nl/login", "www.rabobank.nl", "belastingdienst.nl", "bol.com", "booking.com", "purchase-portal.com", "pineapple-shop.nl", "groups.io", "gemeente.amsterdam"]) {
      const f = inspectAddress(ok, "link", null);
      expect(f?.signals ?? [], ok).toEqual([]);
    }
    expect(inspectAddress("https://mijn.ing.nl", "link", null)).toMatchObject({ official: true, brand: "ING" });
    expect(brandIn("Ingrid de Vries")).toBeNull();
    expect(brandIn("Uw Rabobank")?.name).toBe("Rabobank");
  });

  it("checks the sender against who the email says it is from", () => {
    expect(inspectAddress("klantenservice.rabobank@gmail.com", "sender", "Rabobank")?.signals).toContain("free_mail_brand");
    expect(inspectAddress("info@mijn-zorg-portaal.eu", "sender", "Belastingdienst")?.signals).toEqual(["sender_mismatch"]);
    expect(inspectAddress("noreply@belastingdienst.nl", "sender", "Belastingdienst")?.signals).toEqual([]);
    expect(inspectAddress("oma@gmail.com", "sender", "Oma")?.signals).toEqual([]);
  });
});

describe("outside lookups", () => {
  it("builds and reads DNS messages", () => {
    const q = dnsQuery("ab.nl");
    expect(Array.from(q.slice(12))).toEqual([2, 97, 98, 2, 110, 108, 0, 0, 1, 0, 1]);
    expect(parseDnsAnswer(new Uint8Array(dnsAnswer(3, 0)))).toEqual({ rcode: 3, answers: 0 });
  });

  it("treats Quad9 'does not exist' plus a real answer elsewhere as blocked", async () => {
    const net = fakeNet({ blocked: ["evil.top"] });
    expect(await quad9Blocks("evil.top", net.impl)).toBe(true);
    expect(await quad9Blocks("fine.nl", net.impl)).toBe(false);
    const down = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await quad9Blocks("evil.top", down)).toBeNull();
  });

  it("sends only domain names out, never the path, and skips official domains", async () => {
    const net = fakeNet({ blocked: ["pakket-bezorging.top"], ages: { "pakket-bezorging.top": 4 } });
    const report = await checkAddresses(
      { urls: ["https://pakket-bezorging.top/betaal?code=SECRET123", "https://www.postnl.nl/"], senderEmail: null, claimedSender: null },
      NOW,
      net.impl,
    );
    expect(net.urls.some((u) => u.includes("SECRET") || u.includes("betaal"))).toBe(false);
    expect(net.urls.some((u) => u.includes("postnl"))).toBe(false);
    expect(report.blocklisted).toBe(true);
    expect(report.findings[0].signals).toEqual(["blocklisted", "risky_tld", "young"]);
  });
});

function analysis(over: Partial<Analysis>): Analysis {
  return {
    kind: "scam_check",
    user_language: "unknown",
    verdict: "no_warning_signs",
    reply: "Dit lijkt een gewone e-mail.",
    summary: "E-mail",
    deadline: null,
    shop: null,
    draft: null,
    receipt: null,
    addresses: null,
    ...over,
  };
}

describe("verdict floor", () => {
  it("a link on a threat list is always scam signs, with the reason shown", async () => {
    const net = fakeNet({ blocked: ["pakket-bezorging.top"] });
    const report = await checkAddresses({ urls: ["pakket-bezorging.top/x"], senderEmail: null, claimedSender: null }, NOW, net.impl);
    const out = floorLinkVerdict(analysis({}), report, "nl");
    expect(out.verdict).toBe("scam_signs");
    expect(safeReply(out.reply, out.verdict)).toContain("pakket-bezorging[.]top staat op een lijst van gevaarlijke websites");
  });

  it("turns a 'letter' with a fake bank link into a scam check", async () => {
    const report = await checkAddresses({ urls: ["https://ing-verificatie.com"], senderEmail: null, claimedSender: null }, NOW, fakeNet().impl);
    const out = floorLinkVerdict(analysis({ kind: "letter", verdict: null, deadline: { date: "2027-01-12", what: "gegevens bevestigen" } }), report, "nl");
    expect(out).toMatchObject({ kind: "scam_check", verdict: "be_careful", deadline: null });
    expect(out.reply).toContain("niet de echte website van ING");
  });

  it("doesn't touch an answer that is already strict enough, or a normal letter", async () => {
    const report = await checkAddresses({ urls: ["https://ing-verificatie.com"], senderEmail: null, claimedSender: null }, NOW, fakeNet().impl);
    const strict = analysis({ verdict: "scam_signs", reply: "Oplichting." });
    expect(floorLinkVerdict(strict, report, "nl")).toBe(strict);
    const fine = await checkAddresses({ urls: ["https://www.gemeente.nl/afval"], senderEmail: null, claimedSender: null }, NOW, fakeNet({ ages: { "gemeente.nl": 5000 } }).impl);
    const letter = analysis({ kind: "letter", verdict: null });
    expect(floorLinkVerdict(letter, fine, "nl")).toBe(letter);
  });
});

describe("analyzer flow", () => {
  /** A fake Anthropic client that returns queued answers and records what it was sent. */
  function fakeClient(answers: Analysis[]) {
    const sent: string[] = [];
    const client = {
      beta: {
        messages: {
          parse: async (req: { messages: { content: { type: string; text?: string }[] }[] }) => {
            sent.push(req.messages[0].content.map((c) => c.text ?? "").join(""));
            return { stop_reason: "end_turn", parsed_output: answers.shift() };
          },
        },
      },
    };
    return { client: client as never, sent };
  }

  it("tells the AI how to address someone who chose je", async () => {
    const { client, sent } = fakeClient([analysis({ kind: "question", verdict: null }), analysis({ kind: "question", verdict: null })]);
    const lettie = new ClaudeAnalyzer(client, fakeNet().impl);
    await lettie.analyze({ type: "text", text: "Wat is WOZ?" }, { lang: "nl", today: "2027-01-10", addressForm: "je" });
    await lettie.analyze({ type: "text", text: "Wat is WOZ?" }, { lang: "nl", today: "2027-01-10" });
    expect(sent[0]).toContain('Aanspreekvorm: "je"');
    expect(sent[1]).not.toContain("Aanspreekvorm");
  });

  it("asks again with the address facts when something is off, then applies the floor", async () => {
    const { client, sent } = fakeClient([
      analysis({ addresses: { sender_email: "service@rabo-beveiliging.net", claimed_sender: "Rabobank", urls: ["https://rabo-beveiliging.net/inlog"] } }),
      analysis({ verdict: "no_warning_signs", reply: "Geen bijzonderheden." }),
    ]);
    const out = await new ClaudeAnalyzer(client, fakeNet().impl).analyze({ type: "text", text: "Is deze mail echt?" }, { lang: "nl", today: "2027-01-10" });
    expect(sent).toHaveLength(2);
    expect(sent[1]).toContain("<adrescontrole>");
    expect(sent[1]).toContain("niet een website van Rabobank");
    expect(out.verdict).toBe("be_careful");
  });

  it("answers in one round when the addresses are clean", async () => {
    const { client, sent } = fakeClient([analysis({ addresses: { sender_email: "noreply@ing.nl", claimed_sender: "ING", urls: ["https://www.ing.nl"] } })]);
    const out = await new ClaudeAnalyzer(client, fakeNet().impl).analyze({ type: "text", text: "Mail van ING" }, { lang: "nl", today: "2027-01-10" });
    expect(sent).toHaveLength(1);
    expect(out.verdict).toBe("no_warning_signs");
  });

  it("also checks links the user typed when the model listed none", async () => {
    const first = analysis({ addresses: null });
    const report = await addressReport(first, { type: "text", text: "Ik kreeg: https://digid-verlopen.com/nu" }, "2027-01-10", fakeNet().impl);
    expect(report?.strong).toBe(true);
  });
});
