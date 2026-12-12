import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

let configured = false;

/**
 * Configures PDF.js GlobalWorkerOptions.workerSrc with the exact bundled worker
 * URL from the installed pdfjs-dist version, preventing API/Worker version mismatches.
 */
export function ensurePdfWorker(): string {
  if (typeof window !== 'undefined' && (!configured || pdfjsLib.GlobalWorkerOptions.workerSrc !== pdfWorkerUrl)) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    configured = true;
  }
  return pdfWorkerUrl;
}

ensurePdfWorker();

export { pdfjsLib, pdfWorkerUrl };
