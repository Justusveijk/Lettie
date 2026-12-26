import { File } from 'expo-file-system';

/** A file on its way to the web page (same shape as NativeFile in the web app). */
export interface PageFile {
  name: string;
  type: string;
  base64: string;
}

export const MAX_PAGES = 5;

export async function readForPage(uri: string, name: string, type: string): Promise<PageFile> {
  return { name, type, base64: await new File(uri).base64() };
}
