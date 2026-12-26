import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { t } from "@/lib/i18n";

/** Lettie stores data in Europe, but the AI that reads a message may run in the US. No text may promise otherwise. */

const sources = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f));

describe("what we say about where data goes", () => {
  it("never says that all data stays in Europe", () => {
    const wrong = sources.filter((f) =>
      /gegevens blijven in Europa|data stays in Europe/i.test(readFileSync(join("src", f), "utf8").replace(/\s+/g, " ")),
    );
    expect(wrong).toEqual([]);
  });

  it("says in the welcome message that the AI may read it in the US, and still fits a WhatsApp button message", () => {
    expect(t("nl").welcome(3)).toContain("Verenigde Staten");
    expect(t("en").welcome(3)).toContain("United States");
    for (const lang of ["nl", "en"] as const) expect(t(lang).welcome(3).length).toBeLessThanOrEqual(1024);
  });
});
