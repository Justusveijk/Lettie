/**
 * Pre-launch smoke test against a deployed URL:
 *   npm run launch:check -- https://vraaglettie.nl
 * Reads WHATSAPP_VERIFY_TOKEN from the environment to test the webhook handshake.
 */
const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!base.startsWith("https://")) {
  console.error("usage: npm run launch:check -- https://your-domain");
  process.exit(1);
}

const results: [string, boolean, string?][] = [];
const check = (name: string, ok: boolean, detail?: string) => results.push([name, ok, detail]);

const health = (await (await fetch(`${base}/api/health`)).json()) as { services: Record<string, boolean>; freeChecks: number };
for (const [k, v] of Object.entries(health.services)) check(`service: ${k}`, v || k === "stripe" || k === "voice", v ? "live" : "missing");
check("free checks setting", [3, 5].includes(health.freeChecks), String(health.freeChecks));

const home = await (await fetch(base)).text();
check("home shows KvK number", !home.includes("[KvK-nummer]"));
check("home shows btw id", !home.includes("[btw-id]"));
check("home shows address", !home.includes("[adres]"));
check("home shows the real WhatsApp number", !home.includes("31600000000"));

for (const p of ["/privacy", "/voorwaarden", "/betalen"]) check(`page ${p}`, (await fetch(base + p)).ok);
check("legal pages no longer marked as draft", !(await (await fetch(`${base}/privacy`)).text()).includes("Nog niet juridisch gecontroleerd"));

const sim = await fetch(`${base}/api/simulator`, { method: "POST", body: JSON.stringify({ action: "state" }) });
check("simulator is off", sim.status === 404);

const token = process.env.WHATSAPP_VERIFY_TOKEN;
if (token) {
  const r = await fetch(`${base}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(token)}&hub.challenge=42`);
  check("WhatsApp webhook handshake", r.ok && (await r.text()) === "42");
} else check("WhatsApp webhook handshake", false, "set WHATSAPP_VERIFY_TOKEN to test");

const unsigned = await fetch(`${base}/api/whatsapp/webhook`, { method: "POST", body: "{}" });
check("webhook rejects unsigned posts", unsigned.status === 401);
const cron = await fetch(`${base}/api/cron/reminders`);
check("cron routes need the secret", cron.status === 401);

for (const [name, ok, detail] of results) console.log(`${ok ? "✓" : "✗"} ${name}${detail ? ` (${detail})` : ""}`);
const failed = results.filter((r) => !r[1]).length;
console.log(failed ? `\n${failed} check(s) failed` : "\nAll launch checks passed");
process.exit(failed ? 1 : 0);
