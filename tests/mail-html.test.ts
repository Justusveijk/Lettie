import { describe, expect, it, vi } from "vitest";
import { config } from "@/lib/config";
import { mailPlanCancelled, mailPlanStarted } from "@/lib/mails";
import { ResendEmailSender, type EmailMessage } from "@/lib/web/email";
import { mailHtml } from "@/lib/web/mail-html";
import { ensureFamily, requestEmailCode, verifyEmailCode } from "@/lib/web/accounts";
import type { WebDeps } from "@/lib/web/deps";
import { setup } from "./helpers";

const msg = (m: Partial<EmailMessage>): EmailMessage => ({ to: "a@b.nl", subject: "s", text: "t", ...m });
const count = (html: string, s: string) => html.split(s).length - 1;

function webSetup() {
  const { deps, email, store } = setup();
  return { deps: { ...deps, transcriber: null, email } as WebDeps, email, store };
}

describe("mail in Lettie's look", () => {
  it("shows the sign-in code once, large and in one piece", async () => {
    const { deps, email } = webSetup();
    await requestEmailCode(deps, "joke@example.nl");
    const mail = email.outbox[0];
    const code = mail.subject.match(/\d{6}/)![0];
    expect(mail.code).toBe(code);
    expect(mailHtml(mail)).toMatch(new RegExp(`font-size:44px[^>]*>${code}</td>`));
  });

  it("never turns words from a letter into markup or a link", () => {
    const html = mailHtml(msg({ text: "Herinnering: <img src=x> betalen op https://nep-bank.top/a en https://wa.me/31699999999." }));
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).not.toContain("<a ");
  });

  it("doesn't take a look-alike of our own address for ours", () => {
    expect(mailHtml(msg({ text: `Kijk op ${config.baseUrl}.nep.top/app` }))).not.toContain("<a ");
    expect(mailHtml(msg({ text: `Kijk op ${config.baseUrl}/app.` }))).toContain(`href="${config.baseUrl}/app"`);
  });

  it("turns the link into a button and keeps the text around it", () => {
    const url = `${config.baseUrl}/app`;
    const html = mailHtml(msg({ text: `U vindt het in de app: ${url}\nTot ziens.`, button: { label: "Open Lettie", url } }));
    expect(html).toContain("U vindt het in de app.");
    expect(html).toContain("Tot ziens.");
    expect(count(html, `href="${url}"`)).toBe(1);
    expect(html).toContain(">Open Lettie</a>");
  });

  it("follows u or je in the highlighted words", async () => {
    for (const form of ["u", "je"] as const) {
      const { deps, email, store } = webSetup();
      await requestEmailCode(deps, "kim@example.nl");
      const res = await verifyEmailCode(deps, "kim@example.nl", email.outbox[0].code!);
      if (!res.ok) throw new Error("sign up failed");
      await store.updateUser(res.user.id, { addressForm: form });
      const own = await ensureFamily(deps, res.user);
      const family = { ...own.family, payerEmail: "kim@example.nl", currency: "EUR" as const, interval: "month" as const, paidUntil: "2027-02-10T10:00:00Z" };
      email.outbox.length = 0;
      await mailPlanStarted(deps, family);
      await mailPlanCancelled(deps, family);
      expect(email.outbox).toHaveLength(2);
      for (const m of email.outbox) {
        expect(m.text).toContain(m.mark!);
        expect(mailHtml(m)).toContain(`${m.mark}</span>`);
      }
    }
  });

  it("sends the text version too, and only text for our own mailbox", async () => {
    const bodies: Record<string, string>[] = [];
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response("{}");
    });
    const sender = new ResendEmailSender("k", "x@y.nl", fetchImpl as unknown as typeof fetch);
    await sender.send(msg({ text: "Hallo" }));
    await sender.send(msg({ text: "Hallo", plain: true }));
    expect(bodies[0].text).toBe("Hallo");
    expect(bodies[0].html).toContain("Hallo");
    expect(bodies[1].html).toBeUndefined();
  });
});
