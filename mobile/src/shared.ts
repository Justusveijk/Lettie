import type { ResolvedSharePayload } from 'expo-sharing';
import { MAX_PAGES, readForPage, type PageFile } from './files';

export interface Shared {
  text: string;
  files: PageFile[];
}

/** What arrived through the "Deel" button of another app, ready for the question screen. */
export async function readShared(payloads: ResolvedSharePayload[]): Promise<Shared> {
  const words: string[] = [];
  const files: PageFile[] = [];
  for (const p of payloads) {
    if (p.contentType === 'text' || p.contentType === 'website' || p.shareType === 'url' || p.shareType === 'text') {
      if (p.value) words.push(p.value);
    } else if (p.contentUri && files.length < MAX_PAGES) {
      const image = p.contentType === 'image';
      const name = p.originalName ?? (image ? 'foto.jpg' : 'bestand');
      const type = p.contentMimeType ?? (image ? 'image/jpeg' : name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');
      files.push(await readForPage(p.contentUri, name, type));
    }
  }
  return { text: words.join('\n').slice(0, 4000), files };
}
