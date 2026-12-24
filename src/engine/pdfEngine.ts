import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { TocItem } from '../types';
import { cleanFileTitle } from '../utils/format';

// Version-pinned cdnjs worker matching pdfjs-dist@4.10.38
const PDF_WORKER_URL =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

export function loadPdfJs(): Promise<typeof import('pdfjs-dist')> {
  if (pdfjsPromise) return pdfjsPromise;
  pdfjsPromise = (async () => {
    const lib = await import('pdfjs-dist');
    lib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
    return lib;
  })();
  return pdfjsPromise;
}

export async function openPdfDocument(blob: Blob): Promise<PDFDocumentProxy> {
  const lib = await loadPdfJs();
  const data = new Uint8Array(await blob.arrayBuffer());
  const task = lib.getDocument({
    data,
    useSystemFonts: true,
    isEvalSupported: false,
  });
  return task.promise;
}

export async function extractPdfMetadata(file: File): Promise<{
  title: string;
  author: string;
  pageCount: number;
  coverBlob: Blob | null;
}> {
  const pdf = await openPdfDocument(file);
  try {
    let title = cleanFileTitle(file.name);
    let author = 'Unknown Author';

    try {
      const meta = await pdf.getMetadata();
      const info = (meta?.info ?? {}) as Record<string, unknown>;
      if (typeof info.Title === 'string' && info.Title.trim()) {
        title = info.Title.trim();
      }
      if (typeof info.Author === 'string' && info.Author.trim()) {
        author = info.Author.trim();
      }
    } catch {
      // Metadata optional
    }

    let coverBlob: Blob | null = null;
    try {
      const page = await pdf.getPage(1);
      const baseVp = page.getViewport({ scale: 1 });
      const targetWidth = 640;
      const scale = Math.min(2, targetWidth / Math.max(1, baseVp.width));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        coverBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.82)
        );
      }
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
    } catch {
      coverBlob = null;
    }

    return {
      title,
      author,
      pageCount: pdf.numPages,
      coverBlob,
    };
  } finally {
    try {
      await pdf.destroy();
    } catch {
      // Ignore cleanup error
    }
  }
}

interface PdfOutlineNode {
  title?: string;
  dest?: string | unknown[] | null;
  items?: PdfOutlineNode[];
}

export async function extractPdfToc(pdf: PDFDocumentProxy): Promise<TocItem[]> {
  try {
    const raw = (await pdf.getOutline()) as PdfOutlineNode[] | null;
    if (!raw || raw.length === 0) return [];

    const walk = async (nodes: PdfOutlineNode[], level: number): Promise<TocItem[]> => {
      const items: TocItem[] = [];
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        let pageNum = 1;
        try {
          let dest = node.dest;
          if (typeof dest === 'string') {
            dest = await pdf.getDestination(dest);
          }
          if (Array.isArray(dest) && dest[0]) {
            const pageIndex = await pdf.getPageIndex(dest[0] as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
            pageNum = pageIndex + 1;
          }
        } catch {
          pageNum = 1;
        }
        const subitems = node.items?.length ? await walk(node.items, level + 1) : undefined;
        items.push({
          id: `pdf-${level}-${i}-${pageNum}`,
          label: (node.title ?? '').trim() || `Page ${pageNum}`,
          href: String(pageNum),
          level,
          subitems,
        });
      }
      return items;
    };

    return await walk(raw, 0);
  } catch {
    return [];
  }
}

export async function extractPageText(page: PDFPageProxy): Promise<string> {
  const tc = await page.getTextContent();
  return tc.items
    .map((item) => ('str' in item ? item.str : ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getEffectivePdfDpr(): number {
  return Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
}
