/**
 * One-time WhatsApp setup through the Graph API, so nobody clicks through forms:
 *   npm run whatsapp:setup -- templates   submit the message templates for review
 *   npm run whatsapp:setup -- subscribe   subscribe this app to the WhatsApp Business Account's webhooks
 *   npm run whatsapp:setup -- status      list templates and their review status
 *   npm run whatsapp:setup -- automations set the ice breakers and / commands on the phone number
 *                                         (needs WHATSAPP_PHONE_NUMBER_ID). Welcome Messages itself is a
 *                                         toggle in WhatsApp Manager: Phone numbers > Automations.
 *
 * Needs WHATSAPP_TOKEN (a System User token with whatsapp_business_management) and WHATSAPP_WABA_ID.
 * Submitting templates sends them to Meta for review: run it only with Justus's OK.
 */
import { readFileSync } from "node:fs";

const version = process.env.WHATSAPP_GRAPH_VERSION ?? "v26.0";
const token = process.env.WHATSAPP_TOKEN;
const waba = process.env.WHATSAPP_WABA_ID;
if (!token || !waba) {
  console.error("Set WHATSAPP_TOKEN and WHATSAPP_WABA_ID first (see .env.example).");
  process.exit(1);
}

async function graph(path: string, init?: RequestInit) {
  const res = await fetch(`https://graph.facebook.com/${version}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(json)}`);
  return json;
}

const cmd = process.argv[2];
if (cmd === "templates") {
  const templates = JSON.parse(readFileSync("templates/whatsapp/templates.json", "utf8")) as { name: string }[];
  for (const t of templates) {
    try {
      const r = await graph(`${waba}/message_templates`, { method: "POST", body: JSON.stringify(t) });
      console.log(`submitted ${t.name}: ${r.status ?? "ok"}`);
    } catch (e) {
      console.log(`${t.name}: ${(e as Error).message}`);
    }
  }
} else if (cmd === "subscribe") {
  console.log(await graph(`${waba}/subscribed_apps`, { method: "POST" }));
} else if (cmd === "status") {
  const r = (await graph(`${waba}/message_templates?fields=name,status,language,category&limit=100`)) as {
    data: { name: string; status: string; language: string }[];
  };
  for (const t of r.data.filter((t) => t.name.startsWith("lettie_"))) console.log(`${t.name} (${t.language}): ${t.status}`);
} else if (cmd === "automations") {
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!phoneId) throw new Error("Set WHATSAPP_PHONE_NUMBER_ID");
  // Ice breakers: max 4, max 80 characters, no emoji. Tapping one sends the text as a normal message.
  const body = {
    prompts: ["Ik heb een brief die ik niet begrijp", "Is dit bericht te vertrouwen?", "Hoe werkt Lettie?", "Wat kost Lettie?"],
    commands: [
      { command_name: "hulp", command_description: "Uitleg over Lettie" },
      { command_name: "wisalles", command_description: "Al uw gegevens wissen" },
      { command_name: "opzeggen", command_description: "Uw abonnement opzeggen" },
    ],
  };
  console.log(await graph(`${phoneId}/conversational_automation`, { method: "POST", body: JSON.stringify(body) }));
} else {
  console.log("usage: npm run whatsapp:setup -- templates | subscribe | status | automations");
}
