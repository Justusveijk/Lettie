import type { Analyzer } from "../ai/analyzer";
import { config } from "../config";
import { getDeps } from "../deps";
import type { Store } from "../store/types";
import { MockTranscriber, type Transcriber } from "../stt";
import type { WhatsAppClient } from "../whatsapp/client";
import { getEmailSender, type EmailSender } from "./email";

/** What the web app needs. Same store and AI as WhatsApp, plus email. */
export interface WebDeps {
  store: Store;
  analyzer: Analyzer;
  transcriber: Transcriber | null;
  email: EmailSender;
  /** To warn family members who use WhatsApp. */
  wa?: WhatsAppClient;
  now?: () => Date;
  log?: (event: string, data?: Record<string, unknown>) => void;
}

export function getWebDeps(): WebDeps {
  const { store, wa, analyzer, transcriber, log } = getDeps();
  return {
    store,
    wa,
    analyzer,
    // In test mode a fixed sentence stands in for speech-to-text; never next to the real database,
    // where people would get an answer to something they didn't say.
    transcriber:
      transcriber ?? (config.simulatorEnabled && !process.env.SUPABASE_URL ? new MockTranscriber("Ik kreeg een brief van de gemeente. Moet ik iets doen?") : null),
    email: getEmailSender(),
    log,
  };
}
