import { PDFDocument, LineCapStyle, rgb } from 'pdf-lib';
import { DrawingStroke, StickyNoteItem } from '../types';

export interface EmbeddedWorkspaceData {
  version?: number;
  fileId?: string;
  exportedAt?: string;
  stickyNotes?: StickyNoteItem[];
  pageStrokes?: Record<number, DrawingStroke[]>;
}

const WORKSPACE_DATA_PREFIX = 'STUDY_WORKSPACE_DATA:';

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function parseColor(color: string): { r: number; g: number; b: number } {
  const fallback = { r: 0.1, g: 0.1, b: 0.1 };
  if (!color) return fallback;
  const s = color.trim().toLowerCase();
  if (s.startsWith('#')) {
    let hex = s.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('');
    }
    if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16) / 255;
      const g = parseInt(hex.slice(2, 4), 16) / 255;
      const b = parseInt(hex.slice(4, 6), 16) / 255;
      if (!isNaN(r) && !isNaN(g) && !isNaN(b)) return { r, g, b };
    }
  }
  const match = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (match) {
    return {
      r: Number(match[1]) / 255,
      g: Number(match[2]) / 255,
      b: Number(match[3]) / 255,
    };
  }
  return fallback;
}

export async function extractWorkspaceDataFromPdf(
  pdfBuffer: ArrayBuffer
): Promise<EmbeddedWorkspaceData | null> {
  if (!pdfBuffer || pdfBuffer.byteLength === 0) return null;
  try {
    const pdfDoc = await PDFDocument.load(pdfBuffer, {
      ignoreEncryption: true,
      updateMetadata: false,
    });

    const candidates = [pdfDoc.getKeywords() || '', pdfDoc.getSubject() || ''];
    for (const raw of candidates) {
      if (!raw) continue;
      const idx = raw.indexOf(WORKSPACE_DATA_PREFIX);
      if (idx === -1) continue;
      const payloadPart = raw.slice(idx + WORKSPACE_DATA_PREFIX.length).trim().split(/\s+/)[0];
      if (!payloadPart) continue;
      try {
        const json = decodeBase64Utf8(payloadPart);
        const parsed = JSON.parse(json) as EmbeddedWorkspaceData;
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      } catch {}
    }
  } catch {}
  return null;
}

export async function exportAnnotatedPdf(options: {
  pdfData: ArrayBuffer;
  fileName: string;
  pageStrokes: Record<number, DrawingStroke[]>;
  stickyNotes: StickyNoteItem[];
  fileId?: string;
}): Promise<void> {
  const { pdfData, fileName, pageStrokes, stickyNotes, fileId } = options;
  const pdfDoc = await PDFDocument.load(pdfData.slice(0), { ignoreEncryption: true });
  const pages = pdfDoc.getPages();

  for (let i = 0; i < pages.length; i++) {
    const pageNum = i + 1;
    const page = pages[i];
    const { width, height } = page.getSize();

    // 1. Draw vector strokes (pen, highlighter, ruler)
    const strokes = pageStrokes?.[pageNum] || [];
    for (const stroke of strokes) {
      if (!stroke?.points || stroke.points.length === 0) continue;
      const c = parseColor(stroke.color);
      const isHighlighter = stroke.tool === 'highlighter';
      const opacity = isHighlighter
        ? Math.min(0.42, stroke.opacity ?? 0.36)
        : Math.min(1, stroke.opacity ?? 1);
      const thickness = Math.max(0.5, stroke.width || 2);

      if (stroke.points.length === 1) {
        const pt = stroke.points[0];
        page.drawCircle({
          x: Math.max(0, Math.min(width, pt.x)),
          y: Math.max(0, Math.min(height, height - pt.y)),
          size: thickness / 2,
          color: rgb(c.r, c.g, c.b),
          opacity,
        });
        continue;
      }

      for (let j = 1; j < stroke.points.length; j++) {
        const p1 = stroke.points[j - 1];
        const p2 = stroke.points[j];
        page.drawLine({
          start: { x: p1.x, y: height - p1.y },
          end: { x: p2.x, y: height - p2.y },
          thickness,
          color: rgb(c.r, c.g, c.b),
          opacity,
          lineCap: isHighlighter ? LineCapStyle.Butt : LineCapStyle.Round,
        });
      }
    }

    // 2. Draw subtle marker pins for sticky notes on this page
    const pageNotes = (stickyNotes || []).filter((n) => (n.pageNumber || 1) === pageNum);
    for (const note of pageNotes) {
      const noteColor = parseColor(note.color || '#fef08a');
      const cx = Math.max(10, Math.min(width - 10, note.x || 24));
      const cy = Math.max(10, Math.min(height - 10, height - (note.y || 24)));
      page.drawRectangle({
        x: cx - 7,
        y: cy - 7,
        width: 14,
        height: 14,
        color: rgb(noteColor.r, noteColor.g, noteColor.b),
        borderColor: rgb(0.2, 0.2, 0.2),
        borderWidth: 0.75,
        opacity: 0.92,
      });
    }
  }

  // Embed round-trippable workspace JSON payload in PDF keywords
  try {
    const payload: EmbeddedWorkspaceData = {
      version: 1,
      fileId,
      exportedAt: new Date().toISOString(),
      stickyNotes: stickyNotes || [],
      pageStrokes: pageStrokes || {},
    };
    const encoded = encodeBase64Utf8(JSON.stringify(payload));
    pdfDoc.setKeywords([`${WORKSPACE_DATA_PREFIX}${encoded}`]);
  } catch {}

  const pdfBytes = await pdfDoc.save();
  const safeBytes = new Uint8Array(pdfBytes);
  const blob = new Blob([safeBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  const cleanName = (fileName || 'document.pdf').replace(/\.pdf$/i, '');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${cleanName}_annotated.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
