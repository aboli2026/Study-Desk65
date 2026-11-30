import React from 'react';

export interface SearchMatchAnalysis {
  relevanceScore: number;
  isMultiWord: boolean;
  isExactPhraseMatch: boolean;
  locations: string[];
}

export function normalizePersianSearchText(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '') // Arabic diacritics
    .replace(/[\u200B-\u200F\u061C\u202A-\u202E\uFEFF]/g, ' ') // Invisible / ZWNJ
    .replace(/[يئى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function analyzeSearchMatch(
  fields: {
    title?: string;
    content?: string;
    metaLabel?: string;
    pageLabel?: string;
  },
  query: string,
  preNormalized?: {
    title?: string;
    content?: string;
    meta?: string;
    page?: string;
  }
): SearchMatchAnalysis {
  const normQuery = normalizePersianSearchText(query);
  const tokens = normQuery ? normQuery.split(' ').filter(Boolean) : [];
  const isMultiWord = tokens.length > 1;

  if (tokens.length === 0) {
    return {
      relevanceScore: 0,
      isMultiWord: false,
      isExactPhraseMatch: false,
      locations: [],
    };
  }

  const normTitle = preNormalized?.title ?? normalizePersianSearchText(fields.title || '');
  const normContent = preNormalized?.content ?? normalizePersianSearchText(fields.content || '');
  const normMeta = preNormalized?.meta ?? normalizePersianSearchText(fields.metaLabel || '');
  const normPage = preNormalized?.page ?? normalizePersianSearchText(fields.pageLabel || '');

  const locations: string[] = [];
  let relevanceScore = 0;

  const titleMatchesAll = tokens.every((t) => normTitle.includes(t));
  const contentMatchesAll = tokens.every((t) => normContent.includes(t));
  const metaMatchesAny = tokens.some((t) => normMeta.includes(t));
  const pageMatchesAny = normPage ? tokens.some((t) => normPage.includes(t)) : false;

  if (normTitle && tokens.some((t) => normTitle.includes(t))) {
    locations.push('عنوان');
    relevanceScore += titleMatchesAll ? 40 : 20;
    if (normTitle.includes(normQuery)) relevanceScore += 35;
    if (normTitle === normQuery) relevanceScore += 40;
  }

  if (normContent && tokens.some((t) => normContent.includes(t))) {
    locations.push('متن');
    relevanceScore += contentMatchesAll ? 22 : 10;
    if (normContent.includes(normQuery)) relevanceScore += 20;
  }

  if (metaMatchesAny) {
    locations.push('فایل/دسته');
    relevanceScore += 10;
  }

  if (pageMatchesAny) {
    locations.push('صفحه');
    relevanceScore += 8;
  }

  const isExactPhraseMatch =
    normTitle.includes(normQuery) ||
    normContent.includes(normQuery) ||
    normMeta.includes(normQuery);

  return {
    relevanceScore,
    isMultiWord,
    isExactPhraseMatch,
    locations,
  };
}

function buildCharIndexMap(raw: string): { normalized: string; indexMap: number[] } {
  let normalized = '';
  const indexMap: number[] = [];
  let prevSpace = true;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (/[\u064B-\u065F\u0670\u06D6-\u06ED]/.test(ch)) continue;

    let mapped = ch;
    if (/[\u200B-\u200F\u061C\u202A-\u202E\uFEFF\s]/.test(ch)) {
      if (prevSpace) continue;
      mapped = ' ';
      prevSpace = true;
    } else {
      prevSpace = false;
      if (mapped === 'ي' || mapped === 'ئ' || mapped === 'ى') mapped = 'ی';
      else if (mapped === 'ك') mapped = 'ک';
      else if (mapped === 'أ' || mapped === 'إ' || mapped === 'آ') mapped = 'ا';
      else if (mapped === 'ة') mapped = 'ه';
      else if (mapped === 'ؤ') mapped = 'و';
      else if (mapped >= '۰' && mapped <= '۹') mapped = String(mapped.charCodeAt(0) - 1776);
      else if (mapped >= '٠' && mapped <= '٩') mapped = String(mapped.charCodeAt(0) - 1632);
      else mapped = mapped.toLowerCase();
    }

    normalized += mapped;
    indexMap.push(i);
  }

  return { normalized: normalized.trimEnd(), indexMap };
}

function findNormalizedMatchRanges(raw: string, query: string): [number, number][] {
  const normQuery = normalizePersianSearchText(query);
  if (!normQuery) return [];
  const tokens = Array.from(new Set(normQuery.split(' ').filter(Boolean)));
  if (tokens.length === 0) return [];

  const { normalized, indexMap } = buildCharIndexMap(raw);
  if (!normalized) return [];

  const ranges: [number, number][] = [];
  for (const token of tokens) {
    let startIdx = 0;
    while (startIdx < normalized.length) {
      const found = normalized.indexOf(token, startIdx);
      if (found === -1) break;
      const rawStart = indexMap[found];
      const endNormIdx = found + token.length - 1;
      const rawEnd = (indexMap[endNormIdx] ?? rawStart) + 1;
      ranges.push([rawStart, rawEnd]);
      startIdx = found + token.length;
    }
  }

  if (ranges.length === 0) return [];
  ranges.sort((a, b) => a[0] - b[0]);

  const merged: [number, number][] = [ranges[0]];
  for (let i = 1; i < ranges.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = ranges[i];
    if (curr[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], curr[1]);
    } else {
      merged.push(curr);
    }
  }
  return merged;
}

export function extractMatchingExcerpts(
  text: string,
  query: string,
  options?: {
    maxFullTextLength?: number;
    contextBefore?: number;
    contextAfter?: number;
    maxExcerpts?: number;
  }
): { excerpts: string[]; hiddenExcerptCount: number } {
  const clean = (text || '').trim();
  if (!clean) return { excerpts: [], hiddenExcerptCount: 0 };

  const maxFull = options?.maxFullTextLength ?? 180;
  const ctxBefore = options?.contextBefore ?? 40;
  const ctxAfter = options?.contextAfter ?? 80;
  const maxExcerpts = options?.maxExcerpts ?? 4;

  const ranges = findNormalizedMatchRanges(clean, query);
  if (ranges.length === 0 || clean.length <= maxFull) {
    return {
      excerpts: [clean.length > maxFull ? `${clean.slice(0, maxFull).trim()}…` : clean],
      hiddenExcerptCount: 0,
    };
  }

  const windows: [number, number][] = [];
  for (const [start, end] of ranges) {
    const winStart = Math.max(0, start - ctxBefore);
    const winEnd = Math.min(clean.length, end + ctxAfter);
    const last = windows[windows.length - 1];
    if (last && winStart <= last[1] + 20) {
      last[1] = Math.max(last[1], winEnd);
    } else {
      windows.push([winStart, winEnd]);
    }
  }

  const excerpts = windows.slice(0, maxExcerpts).map(([ws, we]) => {
    const prefix = ws > 0 ? '…' : '';
    const suffix = we < clean.length ? '…' : '';
    return `${prefix}${clean.slice(ws, we).trim()}${suffix}`;
  });

  return {
    excerpts,
    hiddenExcerptCount: Math.max(0, windows.length - excerpts.length),
  };
}

export const HighlightedText: React.FC<{ text: string; query: string }> = ({ text, query }) => {
  if (!text) return null;
  if (!query || !query.trim()) return <>{text}</>;

  const ranges = findNormalizedMatchRanges(text, query);
  if (ranges.length === 0) return <>{text}</>;

  const parts: React.ReactNode[] = [];
  let cursor = 0;

  ranges.forEach(([start, end], idx) => {
    if (start > cursor) {
      parts.push(<React.Fragment key={`t-${idx}`}>{text.slice(cursor, start)}</React.Fragment>);
    }
    parts.push(
      <mark
        key={`m-${idx}`}
        className="bg-amber-200/90 text-neutral-950 rounded px-0.5 font-semibold"
      >
        {text.slice(start, end)}
      </mark>
    );
    cursor = end;
  });

  if (cursor < text.length) {
    parts.push(<React.Fragment key="t-end">{text.slice(cursor)}</React.Fragment>);
  }

  return <>{parts}</>;
};

export function highlightHtmlContent(html: string, query: string): string {
  if (!html || !query || !query.trim()) return html;
  if (typeof DOMParser === 'undefined') return html;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      if (current.nodeValue && current.nodeValue.trim()) {
        textNodes.push(current as Text);
      }
      current = walker.nextNode();
    }

    for (const node of textNodes) {
      const raw = node.nodeValue || '';
      const ranges = findNormalizedMatchRanges(raw, query);
      if (ranges.length === 0) continue;

      const frag = doc.createDocumentFragment();
      let cursor = 0;
      for (const [start, end] of ranges) {
        if (start > cursor) {
          frag.appendChild(doc.createTextNode(raw.slice(cursor, start)));
        }
        const mark = doc.createElement('mark');
        mark.className = 'bg-amber-200/90 text-neutral-950 rounded px-0.5 font-semibold';
        mark.textContent = raw.slice(start, end);
        frag.appendChild(mark);
        cursor = end;
      }
      if (cursor < raw.length) {
        frag.appendChild(doc.createTextNode(raw.slice(cursor)));
      }
      node.parentNode?.replaceChild(frag, node);
    }

    return doc.body.innerHTML;
  } catch {
    return html;
  }
}
