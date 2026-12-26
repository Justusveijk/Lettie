import { createElement as h, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { addressed } from "@/components/addressed";
import { toJe } from "@/lib/address";
import { t } from "@/lib/i18n";

describe("je instead of u", () => {
  it.each([
    ["Twijfelt u? Bel het bedrijf zelf, op het nummer van uw pas.", "Twijfel je? Bel het bedrijf zelf, op het nummer van je pas."],
    ["Uw post blijft van u: ik lees alleen mee om u te antwoorden.", "Je post blijft van jou: ik lees alleen mee om je te antwoorden."],
    ["U heeft nog 2 losse vragen.", "Je hebt nog 2 losse vragen."],
    ["Handig als u een nieuwe telefoon heeft.", "Handig als je een nieuwe telefoon hebt."],
    ["Heeft u een code gegeven? Bent u opgelicht?", "Heb je een code gegeven? Ben je opgelicht?"],
    ["Nee, dank u", "Nee, dank je"],
    ["Dan kunt u deze mail negeren.", "Dan kun je deze mail negeren."],
    ["Met het gezinsabonnement herinnert Lettie u er op tijd aan.", "Met het gezinsabonnement herinnert Lettie je er op tijd aan."],
    ["Lettie mailt u een dag van tevoren.", "Lettie mailt je een dag van tevoren."],
    ["Ze schrijft een brief en herinnert u eraan.", "Ze schrijft een brief en herinnert je eraan."],
    ["Uw familie heeft Lettie voor u geregeld.", "Je familie heeft Lettie voor je geregeld."],
    ["Dit abonnement heeft u nodig. Vindt u het fijn?", "Dit abonnement heb je nodig. Vind je het fijn?"],
    ["Kijk op https://u.nl/uw?u=1 als u wilt.", "Kijk op https://u.nl/uw?u=1 als je wilt."],
  ])("%s", (u, je) => expect(toJe(u)).toBe(je));

  it("leaves no u or uw in any chat message, and never touches the u version or English", () => {
    const args = ["https://x.nl/a", 3, { letters: 1, scams: 1, shops: 0, questions: 0, replies: 0, bills: 1, receipts: 0, tech: 1 }];
    const texts = (m: object): string[] =>
      Object.entries(m).flatMap(([key, v]): string[] => {
        if (typeof v === "string") return [v];
        if (typeof v !== "function") return texts(v);
        const a = key === "paywall" ? args : ["welcome", "help", "price", "linkedFree", "creditsLeft", "packDone"].includes(key) ? [3] : ["https://x.nl/a", "iets"];
        return [String(v(...a))];
      });
    const je = texts(t("nl", "je"));
    expect(je.length).toBe(texts(t("nl")).length);
    expect(je.filter((s) => /\b(u|uw|uzelf)\b/i.test(s))).toEqual([]);
    expect(t("nl", "je").busy).toContain("Het is nu erg druk"); // only whole words
    expect(t("nl", "u").welcome(3)).toBe(t("nl").welcome(3));
    expect(t("en", "je").thanks).toBe(t("en").thanks);
  });

  it("rewrites a page for someone who chose je, but not a letter Lettie wrote", () => {
    const page = h(Fragment, null, h("p", null, "Wat kunt ", h("b", null, "u doen?")), h("input", { placeholder: "Typ uw vraag", name: "uw" }), h("pre", { "data-verbatim": true }, "Geachte heer, kunt u mij helpen?"));
    const html = renderToStaticMarkup(addressed("je", page));
    expect(html).toContain("je doen?");
    expect(html).toContain('placeholder="Typ je vraag"');
    expect(html).toContain('name="uw"');
    expect(html).toContain("Geachte heer, kunt u mij helpen?");
    expect(renderToStaticMarkup(addressed("u", page))).toBe(renderToStaticMarkup(page));
  });
});
