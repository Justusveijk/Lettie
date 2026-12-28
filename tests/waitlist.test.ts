import { describe, expect, it } from "vitest";
import { LIMITS } from "@/lib/limits";
import type { User } from "@/lib/types";
import { joinWaitlist } from "@/lib/web/waitlist";
import { setup } from "./helpers";

function start() {
  const { store, email } = setup("2027-01-02T09:00:00Z");
  const log: string[] = [];
  const deps = { store, email, now: store.now, log: (event: string) => void log.push(event) };
  const join = (over: Partial<Parameters<typeof joinWaitlist>[1]> = {}, ip = "ip1") =>
    joinWaitlist(deps, { email: "kim@example.nl", name: "", lang: "nl", trap: "", ...over }, ip);
  return { store, email, log, join };
}

describe("the waiting list", () => {
  it("keeps only the address, the first name if given, and the language", async () => {
    const { store, join } = start();
    expect(await join({ email: " Kim@Example.nl ", name: "  Kim " })).toBe("ok");
    expect(await join({ email: "sam@example.com", lang: "en" })).toBe("ok");
    expect([...store.waitlist.values()]).toEqual([
      { email: "kim@example.nl", name: "Kim", lang: "nl", createdAt: "2027-01-02T09:00:00.000Z" },
      { email: "sam@example.com", name: null, lang: "en", createdAt: "2027-01-02T09:00:00.000Z" },
    ]);
  });
  it("mails that it worked, in the language of the page and without the typed name", async () => {
    const { email, join } = start();
    await join({ name: "Win a prize at nep.top" });
    await join({ email: "sam@example.com", lang: "en" });
    expect(email.outbox.map((m) => [m.to, m.subject])).toEqual([
      ["kim@example.nl", "U staat op de wachtlijst van Lettie"],
      ["sam@example.com", "You're on Lettie's waiting list"],
    ]);
    for (const m of email.outbox) {
      expect(m.text).not.toContain("nep.top");
      expect(m.text.split("\n\n")).toContain(m.card);
    }
  });
  it("mails one address at most once a day", async () => {
    const { email, join } = start();
    expect(await join()).toBe("ok");
    expect(await join({}, "ip2")).toBe("ok");
    expect(email.outbox).toHaveLength(1);
  });
  it("keeps room for sign-in codes: past the daily total people are still saved, without a mail", async () => {
    const { store, email, join } = start();
    const { limit } = LIMITS.waitlistMailsPerDay;
    for (let i = 0; i < limit; i++) expect(await join({ email: `p${i}@example.nl` }, `ip${i}`)).toBe("ok");
    expect(await join({ email: "more@example.nl" })).toBe("saved");
    expect(email.outbox).toHaveLength(limit);
    expect(store.waitlist.has("more@example.nl")).toBe(true);
  });
  it("doesn't count failed mails towards the daily total", async () => {
    const { email, join } = start();
    const send = email.send.bind(email);
    email.send = async () => Promise.reject(new Error("down"));
    for (let i = 0; i < LIMITS.waitlistMailsPerDay.limit; i++) await join({ email: `p${i}@example.nl` }, `ip${i}`);
    email.send = send;
    expect(await join()).toBe("ok");
    expect(email.outbox).toHaveLength(1);
  });
  it("still saves when the mail fails, and mails on the next try", async () => {
    const { store, email, join, log } = start();
    const send = email.send.bind(email);
    email.send = async () => Promise.reject(new Error("down"));
    expect(await join()).toBe("saved");
    expect(store.waitlist.size).toBe(1);
    expect(log).toEqual(["email_failed"]);
    email.send = send;
    expect(await join()).toBe("ok");
    expect(email.outbox).toHaveLength(1);
  });
  it("doesn't tell that an address is already on the list, and changes nothing", async () => {
    const { store, join } = start();
    await join({ name: "Kim" });
    expect(await join({ name: "Someone else", lang: "en" })).toBe("ok");
    expect([...store.waitlist.values()]).toMatchObject([{ name: "Kim", lang: "nl" }]);
  });
  it("refuses a wrong address and ignores bots", async () => {
    const { store, email, join } = start();
    expect(await join({ email: "kim@example" })).toBe("invalid");
    expect(await join({ trap: "x" })).toBe("ok");
    expect(email.outbox).toEqual([]);
    expect(store.waitlist.size).toBe(0);
  });
  it("limits sign-ups per network address", async () => {
    const { join } = start();
    for (let i = 0; i < LIMITS.waitlistPerIpPerHour.limit; i++) expect(await join({ email: `p${i}@example.nl` })).toBe("ok");
    expect(await join({ email: "more@example.nl" })).toBe("rate");
    expect(await join({ email: "more@example.nl" }, "ip2")).toBe("ok");
  });
  it("says so when saving fails, without the address in the log", async () => {
    const { store, join, log } = start();
    store.joinWaitlist = async () => Promise.reject(new Error("down"));
    expect(await join()).toBe("failed");
    expect(log).toEqual(["waitlist_failed"]);
  });
  it("goes when that person erases everything in the app", async () => {
    const { store, join } = start();
    await join();
    await store.createUser({ id: "u1", phone: "", email: "kim@example.nl", createdAt: "2027-01-02T09:00:00Z" } as User);
    await store.deleteUserData("u1");
    expect(store.waitlist.size).toBe(0);
  });
  it("is deleted after 180 days", async () => {
    const { store, join } = start();
    await join();
    expect((await store.purgeExpired(new Date("2027-06-30T09:00:00Z"))).waitlist).toBe(0);
    expect((await store.purgeExpired(new Date("2027-07-02T09:00:00Z"))).waitlist).toBe(1);
    expect(store.waitlist.size).toBe(0);
  });
});
