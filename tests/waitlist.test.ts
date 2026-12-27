import { describe, expect, it } from "vitest";
import { LIMITS } from "@/lib/limits";
import type { User } from "@/lib/types";
import { joinWaitlist } from "@/lib/web/waitlist";
import { setup } from "./helpers";

function start() {
  const { store, email } = setup("2027-01-02T09:00:00Z");
  const log: string[] = [];
  const deps = { store, now: store.now, log: (event: string) => void log.push(event) };
  const join = (over: Partial<Parameters<typeof joinWaitlist>[1]> = {}, ip = "ip1") =>
    joinWaitlist(deps, { email: "kim@example.nl", name: "", lang: "nl", trap: "", ...over }, ip);
  return { store, email, log, join };
}

describe("the waiting list", () => {
  it("keeps only the address, the first name if given, and the language, and sends no mail", async () => {
    const { store, email, join } = start();
    expect(await join({ email: " Kim@Example.nl ", name: "  Kim " })).toBe("ok");
    expect(await join({ email: "sam@example.com", lang: "en" })).toBe("ok");
    expect([...store.waitlist.values()]).toEqual([
      { email: "kim@example.nl", name: "Kim", lang: "nl", createdAt: "2027-01-02T09:00:00.000Z" },
      { email: "sam@example.com", name: null, lang: "en", createdAt: "2027-01-02T09:00:00.000Z" },
    ]);
    expect(email.outbox).toEqual([]);
  });
  it("doesn't tell that an address is already on the list, and changes nothing", async () => {
    const { store, join } = start();
    await join({ name: "Kim" });
    expect(await join({ name: "Someone else", lang: "en" })).toBe("ok");
    expect([...store.waitlist.values()]).toMatchObject([{ name: "Kim", lang: "nl" }]);
  });
  it("refuses a wrong address and ignores bots", async () => {
    const { store, join } = start();
    expect(await join({ email: "kim@example" })).toBe("invalid");
    expect(await join({ trap: "x" })).toBe("ok");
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
