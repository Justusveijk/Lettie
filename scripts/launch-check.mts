/**
 * Pre-launch smoke test against a deployed URL:
 *   npm run launch:check -- https://lettie.numinalabs.app
 * Add --web while only the web app goes live: WhatsApp checks are then skipped.
 * Reads WHATSAPP_VERIFY_TOKEN from the environment to test the webhook handshake.
 */
const web = process.argv.includes("--web");
const base = (process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "").replace(/\/$/, "");
if (!base.startsWith("https://")) {
  console.error("usage: npm run launch:check -- https://your-domain");
  process.exit(1);
}

const results: [string, boolean, string?][] = [];
const check = (name: string, ok: boolean, detail?: string) => results.push([name, ok, detail]);

const health = (await (await fetch(`${base}/api/health`)).json()) as { services: Record<string, boolean>; freeChecks: number; mollieMode: string | null };
for (const [k, v] of Object.entries(health.services)) check(`service: ${k}`, v || k === "stripe" || k === "voice" || k === "apple" || k === "google" || (web && k === "whatsapp"), v ? "live" : "missing");
check("Mollie takes real money", health.mollieMode === "live", String(health.mollieMode));
check("free checks setting", [3, 5].includes(health.freeChecks), String(health.freeChecks));

const home = await (await fetch(base)).text();
check("home shows KvK number", !home.includes("[KvK-nummer]"));
check("home shows btw id", !home.includes("[btw-id]"));
check("home shows address", !home.includes("[adres]"));
if (!web) check("home shows the real WhatsApp number", !home.includes("31600000000"));

for (const p of ["/privacy", "/voorwaarden", "/betalen"]) check(`page ${p}`, (await fetch(base + p)).ok);
check("legal pages no longer marked as draft", !(await (await fetch(`${base}/privacy`)).text()).includes("Nog niet juridisch gecontroleerd"));

const sim = await fetch(`${base}/api/simulator`, { method: "POST", body: JSON.stringify({ action: "state" }) });
check("simulator is off", sim.status === 404);

const token = process.env.WHATSAPP_VERIFY_TOKEN;
if (web) {
  // no WhatsApp yet
} else if (token) {
  const r = await fetch(`${base}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(token)}&hub.challenge=42`);
  check("WhatsApp webhook handshake", r.ok && (await r.text()) === "42");
} else check("WhatsApp webhook handshake", false, "set WHATSAPP_VERIFY_TOKEN to test");

const unsigned = await fetch(`${base}/api/whatsapp/webhook`, { method: "POST", body: "{}" });
check("webhook rejects unsigned posts", unsigned.status === 401);
const cron = await fetch(`${base}/api/cron/reminders`);
check("cron routes need the secret", cron.status === 401);

// Security headers and closed doors.
const head = await fetch(base);
for (const h of ["content-security-policy", "strict-transport-security", "referrer-policy", "x-content-type-options", "permissions-policy"]) {
  check(`header ${h}`, head.headers.has(h));
}
check("referrer policy hides link secrets", head.headers.get("referrer-policy") === "no-referrer");
const mock = await fetch(`${base}/api/payments/mock/complete?family=x&next=/`, { redirect: "manual" });
check("fake payments are off", mock.status === 404);
const mollie = await fetch(`${base}/api/payments/mollie/webhook`, { method: "POST", body: "id=tr_doesnotexist", headers: { "content-type": "application/x-www-form-urlencoded" } });
check("Mollie webhook ignores unknown payments", mollie.status === 200);
check("link secret is strong", health.services.linkSecret === true);

for (const [name, ok, detail] of results) console.log(`${ok ? "✓" : "✗"} ${name}${detail ? ` (${detail})` : ""}`);
const failed = results.filter((r) => !r[1]).length;
console.log(failed ? `\n${failed} check(s) failed` : "\nAll launch checks passed");
process.exit(failed ? 1 : 0);
