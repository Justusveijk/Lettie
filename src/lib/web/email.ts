import { mailHtml } from "./mail-html";

/**
 * Email for the web app: sign-in codes and reminders. Resend when RESEND_API_KEY is set
 * (EU sending region recommended), otherwise a stand-in that keeps mail in memory.
 */
export interface EmailMessage {
  to: string;
  subject: string;
  /** The whole mail. Lettie's look (mail-html.ts) is made from this; the extras below only point into it. */
  text: string;
  lang?: "en";
  /** Sign-in code: the paragraph with exactly this text is shown large, on the highlighter. */
  code?: string;
  /** What to do and when: the paragraph with exactly this text goes on the highlighter, its first line large. */
  card?: string;
  /** The words in the text that matter most: these get the highlighter. */
  mark?: string;
  /** The link at the end of a line in the text that becomes a button. */
  button?: { label: string; url: string };
  /** For ourselves (support, refunds): text only. */
  plain?: boolean;
  /** Where "Reply" goes, when that is not Lettie's own mailbox. */
  replyTo?: string;
}

export interface EmailSender {
  /** False for the stand-in: the sign-in page then shows the code on screen in test mode. */
  readonly real: boolean;
  send(msg: EmailMessage): Promise<void>;
}

export class ResendEmailSender implements EmailSender {
  readonly real = true;
  constructor(
    private apiKey: string,
    private from: string,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  async send(msg: EmailMessage) {
    for (let attempt = 1; ; attempt++) {
      const res = await this.fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: this.from, to: [msg.to], subject: msg.subject, text: msg.text, reply_to: msg.replyTo, ...(msg.plain ? {} : { html: mailHtml(msg) }) }),
      });
      if (res.ok) return;
      // Resend allows only a few mails a second; many reminders are due at the same hour.
      if (res.status !== 429 || attempt === 4) throw new Error(`email failed ${res.status}`);
      await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  }
}

export class MockEmailSender implements EmailSender {
  readonly real = false;
  outbox: EmailMessage[] = [];
  async send(msg: EmailMessage) {
    this.outbox.push(msg);
  }
}

const g = globalThis as typeof globalThis & { __lettieMail?: MockEmailSender };

export function getEmailSender(): EmailSender {
  const { RESEND_API_KEY, LETTIE_EMAIL_FROM } = process.env;
  if (RESEND_API_KEY) return new ResendEmailSender(RESEND_API_KEY, LETTIE_EMAIL_FROM || "Lettie <lettie@numinalabs.app>");
  return (g.__lettieMail ??= new MockEmailSender());
}
