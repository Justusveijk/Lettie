import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FOLD_CSS, OPENING_PAGE } from "../mobile/src/opening-page";

const css = readFileSync("src/components/logo-fold.css", "utf8");
const parts = (s: string) => [...new Set(s.match(/lfold[a-z0-9-]*/g))].sort();

describe("the opening of the phone app", () => {
  it("folds the logo by the same rules as the website", () => {
    expect(css).toContain(FOLD_CSS);
    expect(css.slice(css.indexOf(FOLD_CSS) + FOLD_CSS.length)).not.toMatch(/@keyframes lfold/);
  });

  it("has the same parts as the logo on the website", () => {
    const page = OPENING_PAGE.slice(OPENING_PAGE.indexOf("<body>"));
    const site = readFileSync("src/components/logo-fold.tsx", "utf8");
    expect(parts(page)).toEqual(parts(site.slice(site.indexOf("<span"), site.indexOf("<LettieMark size"))));
  });

  it("ends on the same drawing as the logo", () => {
    const drawings = readFileSync("src/components/logo.tsx", "utf8").match(/ d="[^"]+"/g)!;
    expect(drawings).toHaveLength(2);
    for (const d of drawings) expect(OPENING_PAGE).toContain(d);
  });
});
