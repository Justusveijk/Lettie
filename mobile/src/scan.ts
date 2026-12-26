import DocumentScanner, { ResponseType } from 'react-native-document-scanner-plugin';
import { MAX_PAGES, readForPage, type PageFile } from './files';

/** The phone's own letter scanner (Apple's or Google's): finds the edges, straightens the page, takes several pages. Empty when closed. */
export async function scanLetter(): Promise<PageFile[]> {
  const { scannedImages } = await DocumentScanner.scanDocument({ croppedImageQuality: 80, responseType: ResponseType.ImageFilePath });
  return Promise.all((scannedImages ?? []).slice(0, MAX_PAGES).map((uri, i) => readForPage(uri, `pagina-${i + 1}.jpg`, 'image/jpeg')));
}
