/**
 * Renders Lettie's verdict and welcome cards from design/cards/card.html into public/cards/{lang}-{card}.png.
 * WhatsApp shows them above Lettie's answer instead of emoji. Needs Chrome or Chromium:
 *   npm run cards            (set CHROME=/path/to/chrome if it isn't found)
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const cards = ["scam", "shop_scam", "careful", "ok", "welcome"];
const langs = ["nl", "en"];
const chrome =
  process.env.CHROME ??
  ["google-chrome", "/opt/pw-browsers/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "chromium"].find(
    (c) => !c.startsWith("/") || existsSync(c),
  )!;

const html = pathToFileURL(resolve("design/cards/card.html")).href;
mkdirSync("public/cards", { recursive: true });
for (const lang of langs) {
  for (const card of cards) {
    const out = resolve(`public/cards/${lang}-${card}.png`);
    execFileSync(chrome, [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--hide-scrollbars",
      "--allow-file-access-from-files",
      "--window-size=1200,400",
      "--virtual-time-budget=2000",
      `--screenshot=${out}`,
      `${html}?card=${card}&lang=${lang}`,
    ], { stdio: "ignore" });
    console.log(`${out}  ${Math.round(statSync(out).size / 1024)} KB`);
  }
}
