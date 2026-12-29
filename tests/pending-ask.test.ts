import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GIVE_UP_MS, JUST_NOW_MS, readLastAsk, saveLastAsk } from "@/app/app/_components/pending-ask";

const NOW = 1_800_000_000_000;

describe("the question from just now", () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("remembers whether the answer is already there", () => {
    saveLastAsk({ rid: "a", at: NOW });
    expect(readLastAsk(NOW)).toEqual({ rid: "a", at: NOW, done: false });
    saveLastAsk({ rid: "a", at: NOW, done: true });
    expect(readLastAsk(NOW)).toEqual({ rid: "a", at: NOW, done: true });
  });

  it("is still known after the wait is over, and forgotten once it isn't just now any more", () => {
    saveLastAsk({ rid: "a", at: NOW });
    expect(readLastAsk(NOW + GIVE_UP_MS + 60_001)).not.toBeNull();
    expect(readLastAsk(NOW + JUST_NOW_MS + 1)).toBeNull();
    expect(readLastAsk(NOW)).toBeNull();
  });

  it("does without storage (private mode) or with something broken in it", () => {
    localStorage.setItem("lettie-pending-ask", "{oops");
    expect(readLastAsk(NOW)).toBeNull();
    vi.stubGlobal("localStorage", undefined);
    expect(() => saveLastAsk({ rid: "a", at: NOW })).not.toThrow();
    expect(readLastAsk(NOW)).toBeNull();
  });
});
