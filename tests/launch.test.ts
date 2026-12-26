import { afterEach, describe, expect, it } from "vitest";
import { config } from "@/lib/config";
import { site } from "@/lib/site";

const env = process.env as Record<string, string | undefined>;
const KEY = "NEXT_PUBLIC_WHATSAPP_NUMBER";
const saved = env[KEY];
afterEach(() => {
  if (saved === undefined) delete env[KEY];
  else env[KEY] = saved;
});

describe("web app first, WhatsApp later", () => {
  it("sends people to the app while there is no real WhatsApp number", () => {
    delete env[KEY];
    expect(config.whatsappReady).toBe(false);
    expect(site.startHref).toBe("/app/inloggen");
    env[KEY] = "31600000000"; // the placeholder from .env.example
    expect(config.whatsappReady).toBe(false);
  });
  it("sends people to WhatsApp once the number is set", () => {
    env[KEY] = "31687654321";
    expect(config.whatsappReady).toBe(true);
    expect(site.startHref).toContain("https://wa.me/31687654321");
  });
});
