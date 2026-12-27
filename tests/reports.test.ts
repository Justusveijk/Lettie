import { describe, expect, it } from "vitest";
import { config } from "@/lib/config";
import type { Check, User } from "@/lib/types";
import { ResendEmailSender } from "@/lib/web/email";
import { reportAnswer } from "@/lib/web/reports";
import { setup } from "./helpers";

const user = { id: "u1", phone: "", email: "joke@example.com", consentAt: "2027-01-01T00:00:00Z", createdAt: "2027-01-01T00:00:00Z" } as User;
const check = { id: "c1", userId: "u1", kind: "letter", summary: "Geheime samenvatting", reply: "Geheim antwoord", createdAt: "2027-01-10T08:00:00Z" } as Check;

function start() {
  const { store, email, setNow } = setup();
  const log: string[] = [];
  const deps = { store, email, now: store.now, log: (event: string) => void log.push(event) };
  return { store, email, setNow, deps, log };
}

describe("a report about an answer", () => {
  it("is kept and mailed, without the letter or the answer, and Reply goes to the sender", async () => {
    const { store, email, deps } = start();
    expect(await reportAnswer(deps, user, check, "De datum klopt niet")).toBe(true);
    expect([...store.reports.values()]).toMatchObject([{ userId: "u1", checkId: "c1", kind: "letter", what: "De datum klopt niet" }]);
    expect(email.outbox).toHaveLength(1);
    expect(email.outbox[0]).toMatchObject({ to: config.supportEmail, replyTo: "joke@example.com" });
    expect(JSON.stringify([email.outbox, [...store.reports.values()]])).not.toContain("Geheim");
  });
  it("has no reply address for someone without email", async () => {
    const { email, deps } = start();
    await reportAnswer(deps, { ...user, email: null }, check, "Fout");
    expect(email.outbox[0]).not.toHaveProperty("replyTo");
  });
  it("is not lost when either the mail or the database fails, and says so when both do", async () => {
    const { store, email, deps, log } = start();
    email.send = async () => Promise.reject(new Error("down"));
    expect(await reportAnswer(deps, user, check, "Fout")).toBe(true);
    expect(store.reports.size).toBe(1);
    store.createReport = async () => Promise.reject(new Error("down"));
    expect(await reportAnswer(deps, user, check, "Fout")).toBe(false);
    expect(log).toEqual(["email_failed", "report_not_kept", "email_failed"]);
    const other = start();
    other.store.createReport = async () => Promise.reject(new Error("down"));
    expect(await reportAnswer(other.deps, user, check, "Fout")).toBe(true);
    expect(other.email.outbox).toHaveLength(1);
  });
  it("is deleted after 90 days, and with everything else of that person", async () => {
    const { store, deps } = start();
    await store.createUser(user);
    await reportAnswer(deps, user, check, "Fout");
    expect((await store.purgeExpired(new Date("2027-04-09T09:00:00Z"))).reports).toBe(0);
    expect((await store.purgeExpired(new Date("2027-04-11T09:00:00Z"))).reports).toBe(1);
    await reportAnswer(deps, user, check, "Fout");
    await store.deleteUserData("u1");
    expect(store.reports.size).toBe(0);
  });
  it("passes the reply address on to Resend", async () => {
    let body: Record<string, unknown> = {};
    const fake = (async (_url: string, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return new Response("{}");
    }) as typeof fetch;
    const sender = new ResendEmailSender("key", "Lettie <a@example.com>", fake);
    await sender.send({ to: "b@example.com", subject: "s", text: "t", replyTo: "c@example.com" });
    expect(body.reply_to).toBe("c@example.com");
    await sender.send({ to: "b@example.com", subject: "s", text: "t" });
    expect(body).not.toHaveProperty("reply_to");
  });
});
