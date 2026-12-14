import type { Analyzer } from "../ai/analyzer";
import { config } from "../config";
import { getDeps } from "../deps";
import type { Store } from "../store/types";
import { MockTranscriber, type Transcriber } from "../stt";
import { getEmailSender, type EmailSender } from "./email";

/** What the web app needs. Same store and AI as WhatsApp, plus email. */
export interface WebDeps {
  store: Store;
  analyzer: Analyzer;
  transcriber: Transcriber | null;
  email: EmailSender;
  now?: () => Date;
  log?: (event: string, data?: Record<string, unknown>) => void;
}

export function getWebDeps(): WebDeps {
  const { store, analyzer, transcriber, log } = getDeps();
  return {
    store,
    analyzer,
    // In local test mode a fixed sentence stands in for speech-to-text.
    transcriber:
      transcriber ?? (config.simulatorEnabled ? new MockTranscriber("Ik kreeg een brief van de gemeente. Moet ik iets doen?") : null),
    email: getEmailSender(),
    log,
  };
}
