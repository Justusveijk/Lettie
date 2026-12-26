import "./helpers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Home from "@/app/page";
import { site } from "@/lib/site";

const text = () => renderToStaticMarkup(createElement(Home)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
afterEach(() => vi.unstubAllEnvs());

describe("home page", () => {
  it("shows the whole price: per month, per year and per extra person", () => {
    const page = text();
    for (const price of [site.priceNl, site.priceYearNl, site.extraNl]) expect(page).toContain(price);
    expect(page).toContain("Voor 4 mensen");
    expect(page).not.toMatch(/tot 6/i);
  });

  it("never sends people to WhatsApp before there is a real number", () => {
    vi.stubEnv("NEXT_PUBLIC_WHATSAPP_NUMBER", undefined);
    expect(text()).not.toMatch(/WhatsApp|0000 0000|WIS ALLES|Stuur OPZEGGEN/);
  });

  it("gives the WhatsApp steps once there is one", () => {
    vi.stubEnv("NEXT_PUBLIC_WHATSAPP_NUMBER", "31612345678");
    expect(text()).toContain("+31 6 1234 5678");
  });
});
