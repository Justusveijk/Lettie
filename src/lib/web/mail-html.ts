import { APP_STORES } from "../app-stores";
import { config } from "../config";
import type { EmailMessage } from "./email";

/**
 * Lettie's look for mail, made from the same plain text that every mail also carries: a navy band with
 * the logo, large print, and the highlighter on the one thing that matters.
 *
 * Mail programs are picky, so: tables, styles on the elements themselves, and no images. The logo is
 * drawn with table cells, so it is there even when images are blocked. Colours for dark mode sit in the
 * style block; programs that skip it show the light version.
 */

const INK = "#16214f";
const LIME = "#e4ff3a";
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Only our own links become links. An address in a reminder may come from a scam letter. */
function isOurs(url: string): boolean {
  return (
    url === config.baseUrl ||
    url.startsWith(`${config.baseUrl}/`) ||
    url.startsWith(`https://wa.me/${config.whatsappNumber}`) ||
    Object.values(APP_STORES).some((s) => url === s.refundUrl || url === s.subscriptionsUrl)
  );
}

function withLinks(text: string): string {
  return text
    .split(/(https?:\/\/[^\s<>"']+)/)
    .map((part, i) => {
      if (i % 2 === 0) return escape(part);
      const url = part.replace(/[.,;:!?)]+$/, "");
      if (!isOurs(url)) return escape(part);
      const link = `<a class="ink" href="${escape(url)}" style="color:${INK};font-weight:600;word-break:break-word;overflow-wrap:anywhere">${escape(url.replace(/^https:\/\//, "")).replace(/[/?]/g, "$&<wbr>")}</a>`;
      return link + escape(part.slice(url.length));
    })
    .join("");
}

function inline(line: string, mark?: string): string {
  const at = mark ? line.indexOf(mark) : -1;
  if (!mark || at < 0) return withLinks(line);
  const marked = `<span style="background-color:${LIME};color:${INK};font-weight:700;padding:2px 3px">${escape(mark)}</span>`;
  return withLinks(line.slice(0, at)) + marked + withLinks(line.slice(at + mark.length));
}

const paragraph = (html: string) => `<p style="margin:0 0 22px">${html}</p>`;

/** One piece of text, so the code can be copied and phones can fill it in. */
const codeBlock = (code: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px"><tr><td bgcolor="${LIME}" style="background-color:${LIME};color:${INK};padding:14px 18px 14px 24px;border-radius:6px;font-family:${FONT};font-size:44px;line-height:52px;font-weight:800;letter-spacing:6px;white-space:nowrap">${escape(code)}</td></tr></table>`;

const card = (text: string) => {
  // "28 december" stays on one line.
  const [first, ...rest] = text.split("\n");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 26px"><tr><td bgcolor="${LIME}" style="background-color:${LIME};color:${INK};padding:18px 20px;border-radius:6px;font-family:${FONT};overflow-wrap:anywhere"><div style="font-size:28px;line-height:34px;font-weight:800;letter-spacing:-0.4px">${escape(first)}</div><div style="font-size:19px;line-height:28px;font-weight:600;padding-top:4px">${rest.map((l) => escape(l).replace(/(\d) (?=[a-z])/g, "$1&nbsp;")).join("<br>")}</div></td></tr></table>`;
};

const button = ({ label, url }: { label: string; url: string }) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 26px"><tr><td class="btn" bgcolor="${INK}" style="background-color:${INK};border-radius:10px"><a class="btn-text" href="${escape(url)}" style="display:inline-block;padding:15px 26px;color:#ffffff;font-family:${FONT};font-size:19px;line-height:26px;font-weight:700;text-decoration:none">${escape(label)}</a></td></tr></table>`;

function body(msg: EmailMessage): string {
  const out: string[] = [];
  let marked = false;
  for (const block of msg.text.trim().split(/\n{2,}/)) {
    if (msg.code && block === msg.code) {
      out.push(codeBlock(block));
      continue;
    }
    if (msg.card && block === msg.card) {
      out.push(card(block));
      continue;
    }
    let lines: string[] = [];
    const flush = () => {
      if (lines.length) out.push(paragraph(lines.join("<br>")));
      lines = [];
    };
    for (const line of block.split("\n")) {
      if (msg.button && line.endsWith(msg.button.url)) {
        // "U vindt het in de app: <link>" becomes that sentence with the button under it; "Uw herinneringen: <link>" is the button itself.
        const before = line.slice(0, -msg.button.url.length).trim().replace(/:$/, ".");
        if (before && before !== `${msg.button.label}.`) lines.push(inline(before));
        flush();
        out.push(button(msg.button));
        continue;
      }
      const here: boolean = !marked && !!msg.mark && line.includes(msg.mark);
      lines.push(inline(line, here ? msg.mark : undefined));
      marked ||= here;
    }
    flush();
  }
  return out.join("\n");
}

/** The mark from src/components/logo.tsx in table cells: a lime L with the letter in its corner. */
const cell = (w: number, h: number, colour?: string, extra = "") =>
  `<td width="${w}" height="${h}"${colour ? ` bgcolor="${colour}"` : ""} style="width:${w}px;height:${h}px;font-size:0;line-height:0;padding:0;${colour ? `background-color:${colour};` : ""}${extra}">`;
const LOGO =
  `<table role="presentation" aria-hidden="true" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate"><tr>` +
  `${cell(9, 27, LIME, "border-radius:2px 0 0 0;")}&nbsp;</td>${cell(2, 27)}&nbsp;</td>` +
  `${cell(16, 27, undefined, "vertical-align:top;")}<div style="width:7px;height:0;border-right:9px solid ${INK};border-bottom:9px solid #ffffff;font-size:0;line-height:0"></div><div style="width:16px;height:16px;background-color:#ffffff;font-size:0;line-height:0"></div></td></tr>` +
  `<tr><td colspan="3" width="27" height="9" bgcolor="${LIME}" style="height:9px;font-size:0;line-height:0;padding:0;background-color:${LIME};border-radius:0 0 2px 2px">&nbsp;</td></tr></table>`;

export function mailHtml(msg: EmailMessage): string {
  return `<!doctype html>
<html lang="${msg.lang ?? "nl"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<title>${escape(msg.subject)}</title>
<style>
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .desk { background-color: #0a1029 !important; }
  .sheet { background-color: #1e2a5c !important; color: #ffffff !important; }
  .ink { color: #ffffff !important; }
  .btn { background-color: #dee4f5 !important; }
  .btn-text { color: ${INK} !important; }
}
</style>
</head>
<body class="desk" style="margin:0;padding:0;background-color:#f8f7f2;-webkit-text-size-adjust:100%">
<table role="presentation" class="desk" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f8f7f2" style="background-color:#f8f7f2"><tr><td align="center" style="padding:16px 10px 32px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;border-collapse:separate">
<tr><td bgcolor="${INK}" style="background-color:${INK};padding:18px 24px;border-radius:14px 14px 0 0">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:0 14px 0 0">${LOGO}</td><td style="color:#ffffff;font-family:${FONT};font-size:26px;line-height:32px;font-weight:800;letter-spacing:-0.4px">Lettie</td></tr></table>
</td></tr>
<tr><td class="sheet" align="left" bgcolor="#ffffff" style="background-color:#ffffff;color:#121a3a;padding:30px 24px 10px;border-radius:0 0 14px 14px;font-family:${FONT};font-size:19px;line-height:29px;overflow-wrap:anywhere">
${body(msg)}
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}
