/**
 * Sends the browser on to the bank's page. Not a plain redirect: browsers apply our form-action rule
 * to every hop after a submitted form, and the payment service may hop on to iDEAL or a bank we
 * can't list. A small page of our own that moves on by itself works for all of them.
 */
export function goToPayment(url: string, lang: "nl" | "en" = "nl"): Response {
  const target = new URL(url);
  if (target.protocol !== "https:" && target.hostname !== "localhost") throw new Error("unexpected payment address");
  const href = target.toString().replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const [title, link] = lang === "nl" ? ["Even geduld, de betaalpagina gaat open", "Gaat het niet vanzelf? Tik hier."] : ["One moment, opening the payment page", "Nothing happening? Tap here."];
  return new Response(
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="0;url=${href}"><title>${title}</title></head><body style="font:1.25rem/1.5 system-ui,sans-serif;background:#f8f7f2;color:#16214f;padding:2rem"><p>${title}.</p><p><a style="color:inherit" href="${href}">${link}</a></p></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}
