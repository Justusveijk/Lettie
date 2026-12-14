/**
 * Speech-to-text for voice notes. Claude does not take audio, so a separate provider is needed.
 * The plan leaves the provider open (needs Dutch support, a GDPR DPA and no training on data).
 *
 * Any provider with an OpenAI-compatible /audio/transcriptions endpoint works here by setting
 * STT_API_URL, STT_API_KEY and STT_MODEL. With none set, Lettie politely asks people to type.
 * Suggested: Mistral Voxtral (EU company, Dutch supported):
 *   STT_API_URL=https://api.mistral.ai/v1/audio/transcriptions  STT_MODEL=voxtral-mini-transcribe-3
 */
export interface Transcriber {
  transcribe(audio: Buffer, mimeType: string, lang: "nl" | "en"): Promise<string>;
}

export class HttpTranscriber implements Transcriber {
  constructor(
    private url: string,
    private apiKey: string,
    private model: string,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  async transcribe(audio: Buffer, mimeType: string, lang: "nl" | "en"): Promise<string> {
    const form = new FormData();
    // WhatsApp sends ogg/opus; browsers record webm (Chrome, Firefox) or mp4 (Safari).
    const ext = mimeType.includes("ogg") ? "ogg" : mimeType.includes("webm") ? "webm" : mimeType.includes("mpeg") ? "mp3" : mimeType.includes("wav") ? "wav" : "m4a";
    form.append("file", new Blob([new Uint8Array(audio)], { type: mimeType }), `voice.${ext}`);
    form.append("model", this.model);
    form.append("language", lang);
    const res = await this.fetchImpl(this.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}` },
      body: form,
    });
    if (!res.ok) throw new Error(`transcription failed ${res.status}`);
    const json = (await res.json()) as { text?: string };
    return (json.text ?? "").trim();
  }
}

export class MockTranscriber implements Transcriber {
  constructor(private text = "Ik kreeg een brief van de gemeente, wat moet ik doen?") {}
  async transcribe(): Promise<string> {
    return this.text;
  }
}
