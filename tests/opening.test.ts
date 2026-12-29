import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Read as text: mobile/ is a project of its own, whose settings only load with its own packages installed.
const app = readFileSync("mobile/src/opening-page.ts", "utf8");
const constant = (name: string) => app.match(new RegExp(`const ${name} = \`([^\`]+)\`;`))![1];
const FOLD_CSS = constant("FOLD_CSS");
const LOGO = constant("LOGO");
const css = readFileSync("src/components/logo-fold.css", "utf8");
const parts = (s: string) => [...new Set(s.match(/lfold[a-z0-9-]*/g))].sort();

describe("the opening of the phone app", () => {
  it("folds the logo by the same rules as the website", () => {
    expect(css).toContain(FOLD_CSS);
    expect(css.slice(css.indexOf(FOLD_CSS) + FOLD_CSS.length)).not.toMatch(/@keyframes lfold/);
  });

  it("has the same parts as the logo on the website", () => {
    const site = readFileSync("src/components/logo-fold.tsx", "utf8");
    expect(parts(LOGO)).toEqual(parts(site.slice(site.indexOf("<span"), site.indexOf("<LettieMark size"))));
  });

  it("ends on the same drawing as the logo", () => {
    const drawings = readFileSync("src/components/logo.tsx", "utf8").match(/ d="[^"]+"/g)!;
    expect(drawings).toHaveLength(2);
    for (const d of drawings) expect(LOGO).toContain(d);
  });
});
