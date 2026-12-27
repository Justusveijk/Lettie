import type { Analysis, AnalysisInput, Analyzer } from "@/lib/ai/analyzer";
import type { Deps } from "@/lib/engine";
import { InMemoryStore } from "@/lib/store/memory";
import { MockTranscriber } from "@/lib/stt";
import type { InboundMessage, Outbound } from "@/lib/types";
import { MockWhatsAppClient } from "@/lib/whatsapp/client";
import { MockEmailSender, type EmailMessage } from "@/lib/web/email";

export class ScriptedAnalyzer implements Analyzer {
  calls: AnalysisInput[] = [];
  next: Partial<Analysis> = {};
  fail = false;
  async analyze(input: AnalysisInput): Promise<Analysis> {
    this.calls.push(input);
    if (this.fail) throw new Error("boom");
    return {
      kind: "letter",
      user_language: "unknown",
      verdict: null,
      reply: "Dit is een aanslag van de gemeente. Betaal vóór 31 januari.",
      summary: "Aanslag gemeente",
      deadline: null,
      shop: null,
      draft: null,
      receipt: null,
        addresses: null,
      ...this.next,
    };
  }
}

/** The highlighted words, the code and the button must point at something in the text, or they silently don't show. */
export class CheckedEmailSender extends MockEmailSender {
  async send(msg: EmailMessage) {
    for (const part of [msg.mark, msg.code, msg.card, msg.button?.url])
      if (part !== undefined && !msg.text.includes(part)) throw new Error(`not in the mail: ${part}`);
    await super.send(msg);
  }
}

export function setup(nowIso = "2027-01-10T09:00:00Z") {
  const store = new InMemoryStore();
  const wa = new MockWhatsAppClient();
  const analyzer = new ScriptedAnalyzer();
  const email = new CheckedEmailSender();
  let now = new Date(nowIso);
  store.now = () => now;
  const deps: Deps = { store, wa, analyzer, transcriber: new MockTranscriber("Wat moet ik met deze brief?"), now: () => now, email };
  return {
    email,
    store,
    wa,
    analyzer,
    deps,
    setNow: (iso: string) => {
      now = new Date(iso);
    },
  };
}

let n = 0;
export function text(from: string, body: string): InboundMessage {
  return { id: `m${++n}`, from, kind: "text", text: body, timestamp: 0 };
}
export function button(from: string, id: string): InboundMessage {
  return { id: `m${++n}`, from, kind: "button", buttonId: id, timestamp: 0 };
}
export function image(from: string, mediaId: string): InboundMessage {
  return { id: `m${++n}`, from, kind: "image", mediaId, mimeType: "image/jpeg", timestamp: 0 };
}

export function bodies(out: Outbound[]): string[] {
  return out.map((o) => (o.type === "template" ? `template:${o.name}` : o.type === "image" ? (o.caption ?? `image:${o.link}`) : o.body));
}
