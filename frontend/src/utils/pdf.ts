import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { TemplateField } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfSource = string | ArrayBuffer | Uint8Array;

export async function loadPdfDocument(source: PdfSource): Promise<pdfjsLib.PDFDocumentProxy> {
  if (typeof source === 'string') {
    const loadingTask = pdfjsLib.getDocument(source);
    return loadingTask.promise;
  }
  const data = source instanceof Uint8Array ? source.slice() : new Uint8Array(source.slice(0));
  const loadingTask = pdfjsLib.getDocument({ data });
  return loadingTask.promise;
}

/**
 * Extracts text inside a normalized percentage bounding box (x, y, width, height in 0..100)
 * on the specified 1-indexed page of a PDF document.
 */
export async function extractTextInRegion(
  doc: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  region: { x: number; y: number; width: number; height: number }
): Promise<{ text: string; confidence: number }> {
  const safePage = Math.max(1, Math.min(pageNumber, doc.numPages));
  const page = await doc.getPage(safePage);
  const viewport = page.getViewport({ scale: 1.0 });
  const textContent = await page.getTextContent();

  const rx1 = (region.x / 100) * viewport.width;
  const ry1 = (region.y / 100) * viewport.height;
  const rx2 = ((region.x + region.width) / 100) * viewport.width;
  const ry2 = ((region.y + region.height) / 100) * viewport.height;

  const matched: { str: string; x: number; y: number }[] = [];

  for (const item of textContent.items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(item.height) || 10;
    const ix1 = tx[4];
    const iy2 = tx[5]; // baseline
    const iy1 = iy2 - fontHeight;
    const iw = item.width || fontHeight * item.str.length * 0.5;
    const ix2 = ix1 + iw;

    // Match strictly when the text item's center falls inside the drawn region
    const cx = (ix1 + ix2) / 2;
    const cy = (iy1 + iy2) / 2;
    const overlaps = cx >= rx1 && cx <= rx2 && cy >= ry1 && cy <= ry2;

    if (overlaps) {
      matched.push({ str: item.str.trim(), x: ix1, y: iy1 });
    }
  }

  matched.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 5) return a.y - b.y;
    return a.x - b.x;
  });

  const text = matched.map((m) => m.str).join(' ').trim();
  return {
    text,
    confidence: text ? 98.5 : 40.0,
  };
}

export async function extractFieldsFromPdf(
  doc: pdfjsLib.PDFDocumentProxy,
  fields: TemplateField[]
) {
  const results = [];
  for (const f of fields) {
    const { text, confidence } = await extractTextInRegion(doc, f.page_number, {
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
    });
    results.push({
      field_key: f.field_key,
      label: f.label,
      data_type: f.data_type,
      value: text,
      confidence,
      page_number: f.page_number,
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
    });
  }
  return results;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return null;
  }
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}
