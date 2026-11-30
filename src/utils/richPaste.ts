export function cleanPlainTitleText(text: string): string {
  if (!text) return '';
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function htmlToCleanPlainText(html: string): string {
  if (!html) return '';
  if (!/<[a-z][\s\S]*>/i.test(html)) {
    return html.replace(/\r\n/g, '\n').trim();
  }

  let text = html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<img\b[^>]*data-ios-emoji=["']true["'][^>]*alt=["']([^"']*)["'][^>]*>/gi, '$1')
    .replace(/<img\b[^>]*alt=["']([^"']*)["'][^>]*data-ios-emoji=["']true["'][^>]*>/gi, '$1')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(td|th)>\s*<(td|th)\b[^>]*>/gi, ' | ')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr|table)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '');

  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.innerHTML = text;
    text = textarea.value;
  } else {
    text = text
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'");
  }

  return text
    .replace(/\u00A0/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function isMarkdownSeparatorRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = splitMarkdownTableCells(trimmed);
  if (cells.length === 0) return false;
  return cells.every((cell) => /^:?-{2,}:?$/.test(cell.trim()));
}

function parseMarkdownTableAlignments(line: string): Array<'center' | null> | null {
  if (!isMarkdownSeparatorRow(line)) return null;
  const cells = splitMarkdownTableCells(line.trim());
  return cells.map((cell) => {
    const c = cell.trim();
    if (c.startsWith(':') && c.endsWith(':')) return 'center';
    return null;
  });
}

function splitMarkdownTableCells(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) {
    trimmed = trimmed.slice(1);
  }
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) {
    trimmed = trimmed.slice(0, -1);
  }

  const cells: string[] = [];
  let current = '';
  let inCode = false;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '\\' && i + 1 < trimmed.length && trimmed[i + 1] === '|') {
      current += '|';
      i++;
      continue;
    }
    if (ch === '`') {
      inCode = !inCode;
      current += ch;
      continue;
    }
    if (ch === '|' && !inCode) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function isMarkdownPipeLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.includes('|')) return false;
  // At least two cells separated by pipe, or enclosed with outer pipes
  return splitMarkdownTableCells(trimmed).length >= 2 || /^\|.*\|$/.test(trimmed);
}

function hasMarkdownTable(text: string): boolean {
  if (!text || !text.includes('|')) return false;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  for (let i = 0; i < lines.length - 1; i++) {
    if (isMarkdownPipeLine(lines[i]) && isMarkdownSeparatorRow(lines[i + 1])) {
      return true;
    }
  }
  return false;
}

function hasMarkdownBlockSyntax(text: string): boolean {
  if (!text) return false;
  if (hasMarkdownTable(text)) return true;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  return lines.some((line) => {
    const t = line.trim();
    return (
      /^```/.test(t) ||
      /^#{1,6}\s+\S/.test(t) ||
      /^>\s+\S/.test(t) ||
      /^([-*_])\1{2,}\s*$/.test(t) ||
      /^[-*+]\s+\S/.test(t) ||
      /^\d+\.\s+\S/.test(t)
    );
  });
}

function formatMarkdownInline(text: string): string {
  if (!text) return '';

  // Preserve explicit <br> tags commonly emitted inside AI Markdown table cells
  const brTokens: string[] = [];
  const withBrPlaceholders = text.replace(/<br\s*\/?>/gi, () => {
    const idx = brTokens.length;
    brTokens.push('<br>');
    return `\u0000BR${idx}\u0000`;
  });

  // Extract inline code spans first so markdown characters inside code aren't formatted
  const codeTokens: string[] = [];
  const withCodePlaceholders = withBrPlaceholders.replace(/`([^`\n]+)`/g, (_, codeBody: string) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code>${escapeHtml(codeBody)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  // Extract markdown links [label](url)
  const linkTokens: string[] = [];
  const withLinkPlaceholders = withCodePlaceholders.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/gi,
    (_, label: string, url: string) => {
      const idx = linkTokens.length;
      linkTokens.push(
        `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`
      );
      return `\u0000LINK${idx}\u0000`;
    }
  );

  let html = escapeHtml(withLinkPlaceholders);

  // Bold + Italic
  html = html.replace(/\*\*\*([^\n*][\s\S]*?)\*\*\*/g, '<strong><em>$1</em></strong>');
  // Bold
  html = html.replace(/\*\*([^\n*][\s\S]*?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/__([^\n_][\s\S]*?)__/g, '<strong>$1</strong>');
  // Strikethrough
  html = html.replace(/~~([^\n~][\s\S]*?)~~/g, '<s>$1</s>');
  // Italic (avoid breaking snake_case words)
  html = html.replace(/\*([^\n*]+?)\*/g, '<em>$1</em>');
  html = html.replace(/(^|[\s(>])_([^_\n]+?)_(?=[\s).,!?<]|$)/g, '$1<em>$2</em>');

  // Restore tokens
  html = html
    .replace(/\u0000LINK(\d+)\u0000/g, (_, i) => linkTokens[Number(i)] || '')
    .replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeTokens[Number(i)] || '')
    .replace(/\u0000BR(\d+)\u0000/g, (_, i) => brTokens[Number(i)] || '<br>');

  return html;
}

function buildHtmlTableFromMarkdown(
  headerCells: string[],
  alignments: Array<'center' | null>,
  bodyRows: string[][]
): string {
  const colCount = Math.max(
    headerCells.length,
    alignments.length,
    ...bodyRows.map((r) => r.length)
  );

  const renderCells = (cells: string[], tag: 'th' | 'td'): string => {
    const out: string[] = [];
    for (let c = 0; c < colCount; c++) {
      const rawCell = cells[c] ?? '';
      const align = alignments[c];
      const alignAttr = align === 'center' ? ' style="text-align:center"' : '';
      out.push(`<${tag}${alignAttr}>${formatMarkdownInline(rawCell)}</${tag}>`);
    }
    return `<tr>${out.join('')}</tr>`;
  };

  const thead = `<thead>${renderCells(headerCells, 'th')}</thead>`;
  const tbodyRows = bodyRows.map((row) => renderCells(row, 'td')).join('');
  const tbody = tbodyRows ? `<tbody>${tbodyRows}</tbody>` : '';
  return `<div class="study-table-wrap"><table>${thead}${tbody}</table></div>`;
}

export function markdownToCleanHtml(markdown: string): { html: string; isInline: boolean } {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === '') {
      // Preserve intentional blank spacing between sections when not adjacent to a block
      if (blocks.length > 0 && blocks[blocks.length - 1] !== '<br>') {
        blocks.push('<br>');
      }
      i++;
      continue;
    }

    // 1. Fenced code block ```...```
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i++;
      }
      blocks.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // 2. Markdown Pipe Table
    if (i + 1 < lines.length && isMarkdownPipeLine(line)) {
      const alignments = parseMarkdownTableAlignments(lines[i + 1]);
      if (alignments) {
        const headerCells = splitMarkdownTableCells(line);
        i += 2;
        const bodyRows: string[][] = [];
        while (i < lines.length && isMarkdownPipeLine(lines[i]) && !isMarkdownSeparatorRow(lines[i])) {
          bodyRows.push(splitMarkdownTableCells(lines[i]));
          i++;
        }
        blocks.push(buildHtmlTableFromMarkdown(headerCells, alignments, bodyRows));
        continue;
      }
    }

    // 3. Horizontal rule
    if (/^([-*_])\1{2,}\s*$/.test(trimmed)) {
      blocks.push('<hr>');
      i++;
      continue;
    }

    // 4. Headings # .. ###### (clamp to h1..h4)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(4, headingMatch[1].length);
      blocks.push(`<h${level}>${formatMarkdownInline(headingMatch[2].trim())}</h${level}>`);
      i++;
      continue;
    }

    // 5. Blockquote
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(`<blockquote>${quoteLines.map(formatMarkdownInline).join('<br>')}</blockquote>`);
      continue;
    }

    // 6. Unordered list
    if (/^[-*+•]\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^[-*+•]\s+/.test(lines[i].trim())) {
        listItems.push(`<li>${formatMarkdownInline(lines[i].trim().replace(/^[-*+•]\s+/, ''))}</li>`);
        i++;
      }
      blocks.push(`<ul>${listItems.join('')}</ul>`);
      continue;
    }

    // 7. Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        listItems.push(`<li>${formatMarkdownInline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
        i++;
      }
      blocks.push(`<ol>${listItems.join('')}</ol>`);
      continue;
    }

    // 8. Normal text line
    blocks.push(`<div>${formatMarkdownInline(line)}</div>`);
    i++;
  }

  while (blocks[blocks.length - 1] === '<br>') {
    blocks.pop();
  }

  const html = blocks.join('');
  const isInline =
    lines.length === 1 && !/<(div|p|h[1-4]|ul|ol|li|blockquote|pre|table|hr)\b/i.test(html);
  return { html, isInline };
}

function convertMarkdownTablesOnly(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (i + 1 < lines.length && isMarkdownPipeLine(line)) {
      const alignments = parseMarkdownTableAlignments(lines[i + 1]);
      if (alignments) {
        const headerCells = splitMarkdownTableCells(line);
        i += 2;
        const bodyRows: string[][] = [];
        while (i < lines.length && isMarkdownPipeLine(lines[i]) && !isMarkdownSeparatorRow(lines[i])) {
          bodyRows.push(splitMarkdownTableCells(lines[i]));
          i++;
        }
        out.push(buildHtmlTableFromMarkdown(headerCells, alignments, bodyRows));
        continue;
      }
    }
    out.push(line.trim() === '' ? '<br>' : `<div>${escapeHtml(line)}</div>`);
    i++;
  }

  return out.join('');
}

function wrapBareTablesInHtml(html: string): string {
  if (!html || !/<table\b/i.test(html) || typeof DOMParser === 'undefined') {
    return html;
  }
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    let changed = false;
    doc.body.querySelectorAll('table').forEach((table) => {
      const parent = table.parentElement;
      if (!parent || !parent.classList.contains('study-table-wrap')) {
        const wrap = doc.createElement('div');
        wrap.className = 'study-table-wrap';
        table.parentNode?.insertBefore(wrap, table);
        wrap.appendChild(table);
        changed = true;
      }
    });
    return changed ? doc.body.innerHTML : html;
  } catch {
    return html;
  }
}

function repairSavedMarkdownTableLines(html: string): string {
  if (!html || /<table\b/i.test(html) || !html.includes('|') || typeof DOMParser === 'undefined') {
    return html;
  }
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const nodes = Array.from(doc.body.childNodes);
    const lineEntries: Array<{ text: string; node: Node }> = [];

    for (const node of nodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const val = decodeBasicEntities(node.textContent || '');
        if (val.trim()) {
          lineEntries.push({ text: val, node });
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        const tag = el.tagName.toUpperCase();
        if ((tag === 'DIV' || tag === 'P') && !el.querySelector('table,ul,ol,img,div,p')) {
          const val = decodeBasicEntities(el.textContent || '');
          lineEntries.push({ text: val, node });
        } else {
          // Mixed complex HTML block; leave untouched if not simple line blocks
          lineEntries.push({ text: '', node });
        }
      }
    }

    let repairedAny = false;
    const outputParts: string[] = [];
    let i = 0;

    while (i < lineEntries.length) {
      const curr = lineEntries[i];
      const next = i + 1 < lineEntries.length ? lineEntries[i + 1] : null;
      if (
        curr.text &&
        next &&
        next.text &&
        isMarkdownPipeLine(curr.text) &&
        isMarkdownSeparatorRow(next.text)
      ) {
        const alignments = parseMarkdownTableAlignments(next.text)!;
        const headerCells = splitMarkdownTableCells(curr.text);
        i += 2;
        const bodyRows: string[][] = [];
        while (
          i < lineEntries.length &&
          lineEntries[i].text &&
          isMarkdownPipeLine(lineEntries[i].text) &&
          !isMarkdownSeparatorRow(lineEntries[i].text)
        ) {
          bodyRows.push(splitMarkdownTableCells(lineEntries[i].text));
          i++;
        }
        outputParts.push(buildHtmlTableFromMarkdown(headerCells, alignments, bodyRows));
        repairedAny = true;
        continue;
      }

      if (curr.node.nodeType === Node.ELEMENT_NODE) {
        outputParts.push((curr.node as HTMLElement).outerHTML);
      } else {
        outputParts.push(escapeHtml(curr.node.textContent || ''));
      }
      i++;
    }

    return repairedAny ? outputParts.join('') : html;
  } catch {
    return html;
  }
}

export function normalizeStickyContentToHtml(content: string): string {
  if (!content) return '';
  const trimmed = content.trim();
  if (!trimmed) return '';
  if (/<[a-z][\s\S]*>/i.test(trimmed)) {
    return wrapBareTablesInHtml(repairSavedMarkdownTableLines(trimmed));
  }
  if (hasMarkdownTable(trimmed)) {
    return convertMarkdownTablesOnly(trimmed);
  }
  return trimmed
    .split(/\r?\n/)
    .map((line) => (line.trim() === '' ? '<br>' : `<div>${escapeHtml(line)}</div>`))
    .join('');
}

const ALLOWED_TAGS = new Set([
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'SUB',
  'SUP',
  'BR',
  'HR',
  'P',
  'DIV',
  'SPAN',
  'A',
  'UL',
  'OL',
  'LI',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'BLOCKQUOTE',
  'CODE',
  'PRE',
  'IMG',
  'TABLE',
  'THEAD',
  'TBODY',
  'TFOOT',
  'TR',
  'TH',
  'TD',
  'COLGROUP',
  'COL',
  'CAPTION',
]);

const SKIP_UI_TAGS = new Set(['SCRIPT', 'STYLE', 'META', 'LINK', 'BUTTON', 'SVG', 'INPUT', 'TEXTAREA', 'SELECT']);
const TABLE_STRUCTURAL_CONTAINERS = new Set(['TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'COLGROUP']);

function sanitizeTableCellAttrs(el: HTMLElement): string {
  const attrs: string[] = [];
  const colspan = Number(el.getAttribute('colspan'));
  if (Number.isInteger(colspan) && colspan > 1 && colspan <= 50) {
    attrs.push(` colspan="${colspan}"`);
  }
  const rowspan = Number(el.getAttribute('rowspan'));
  if (Number.isInteger(rowspan) && rowspan > 1 && rowspan <= 50) {
    attrs.push(` rowspan="${rowspan}"`);
  }
  const align = (el.style?.textAlign || el.getAttribute('align') || '').trim().toLowerCase();
  if (align === 'center') {
    attrs.push(' style="text-align:center"');
  }
  return attrs.join('');
}

function resolveSemanticTag(el: HTMLElement): string {
  const rawTag = el.tagName.toUpperCase();
  const role = (el.getAttribute('role') || '').trim().toLowerCase();
  if (rawTag === 'DIV' || rawTag === 'SPAN') {
    if (role === 'table') return 'TABLE';
    if (role === 'rowgroup') return 'TBODY';
    if (role === 'row') return 'TR';
    if (role === 'columnheader' || role === 'rowheader') return 'TH';
    if (role === 'cell' || role === 'gridcell') return 'TD';
  }
  return rawTag;
}

function sanitizePastedElement(node: Node, insideTableStruct = false): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = node.textContent || '';
    if (insideTableStruct && !raw.trim()) {
      return '';
    }
    return escapeHtml(raw);
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const tag = resolveSemanticTag(el);

  if (SKIP_UI_TAGS.has(tag)) {
    return '';
  }

  if (tag === 'BR') return '<br>';
  if (tag === 'HR') return '<hr>';

  if (tag === 'IMG') {
    if (el.getAttribute('data-ios-emoji') === 'true') {
      return escapeHtml(el.getAttribute('alt') || '');
    }
    const src = el.getAttribute('src') || '';
    if (src.startsWith('data:image/') || src.startsWith('http://') || src.startsWith('https://')) {
      return `<img src="${escapeHtml(src)}" alt="" style="max-width:100%;border-radius:10px;" />`;
    }
    return '';
  }

  const isTableStruct = TABLE_STRUCTURAL_CONTAINERS.has(tag);
  const childrenHtml = Array.from(el.childNodes)
    .map((child) => sanitizePastedElement(child, isTableStruct))
    .join('');

  if (!ALLOWED_TAGS.has(tag)) {
    return childrenHtml;
  }

  // Clamp H5/H6 to H4 cleanly
  const lower = tag === 'H5' || tag === 'H6' ? 'h4' : tag.toLowerCase();

  if (lower === 'table') {
    if (!childrenHtml.trim()) return '';
    return `<div class="study-table-wrap"><table>${childrenHtml}</table></div>`;
  }

  if (lower === 'th' || lower === 'td') {
    const cellAttrs = sanitizeTableCellAttrs(el);
    return `<${lower}${cellAttrs}>${childrenHtml}</${lower}>`;
  }

  if (lower === 'col') {
    const spanAttr = Number(el.getAttribute('span'));
    const validSpan = Number.isInteger(spanAttr) && spanAttr > 1 && spanAttr <= 50 ? ` span="${spanAttr}"` : '';
    return `<col${validSpan}>`;
  }

  if (lower === 'a') {
    const href = (el.getAttribute('href') || '').trim();
    if (/^(https?:\/\/|mailto:)/i.test(href)) {
      return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${childrenHtml}</a>`;
    }
    return childrenHtml;
  }

  if (lower === 'div') {
    const trimmedChildren = childrenHtml.trim();
    if (
      trimmedChildren.startsWith('<div class="study-table-wrap">') &&
      trimmedChildren.endsWith('</div>') &&
      (trimmedChildren.match(/<div class="study-table-wrap">/g)?.length || 0) === 1
    ) {
      return trimmedChildren;
    }
    return `<div>${childrenHtml}</div>`;
  }

  if (lower === 'span') {
    const color = el.style?.color;
    const fw = el.style?.fontWeight;
    const styles: string[] = [];
    if (color && /^(#[0-9a-f]{3,8}|rgb\(|rgba\()/i.test(color.trim())) {
      styles.push(`color:${color.trim()}`);
    }
    if (fw === 'bold' || Number(fw) >= 600) {
      styles.push('font-weight:bold');
    }
    return styles.length > 0
      ? `<span style="${styles.join(';')}">${childrenHtml}</span>`
      : childrenHtml;
  }

  return `<${lower}>${childrenHtml}</${lower}>`;
}

export function extractCleanHtmlFromClipboard(
  clipboardData: DataTransfer | null
): { html: string; isInline: boolean } | null {
  if (!clipboardData) return null;

  const rawHtml = clipboardData.getData('text/html');
  const rawText = clipboardData.getData('text/plain');

  const htmlHasSemanticBlocks = Boolean(
    rawHtml &&
      (/<(table|tr|th|td|ul|ol|h[1-6]|img|blockquote|strong|b|em)\b/i.test(rawHtml) ||
        /role=["']table["']/i.test(rawHtml))
  );

  // If plain text carries Markdown tables/blocks and clipboard HTML has no semantic tables/lists/headings
  // (e.g., copying Markdown from AI code blocks, editors, or raw text), parse Markdown directly
  if (rawText && !htmlHasSemanticBlocks && hasMarkdownTable(rawText)) {
    return markdownToCleanHtml(rawText);
  }

  if (rawHtml && typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(rawHtml, 'text/html');
      const sanitized = Array.from(doc.body.childNodes)
        .map((node) => sanitizePastedElement(node, false))
        .join('')
        .trim();
      if (sanitized) {
        const isInline = !/<(p|div|ul|ol|li|h[1-6]|blockquote|pre|table|hr)\b/i.test(sanitized);
        return { html: sanitized, isInline };
      }
    } catch {}
  }

  if (rawText) {
    if (hasMarkdownBlockSyntax(rawText)) {
      return markdownToCleanHtml(rawText);
    }
    const lines = rawText.replace(/\r\n/g, '\n').split('\n');
    if (lines.length === 1) {
      return { html: escapeHtml(lines[0]), isInline: true };
    }
    const html = lines
      .map((line) => (line === '' ? '<br>' : `<div>${escapeHtml(line)}</div>`))
      .join('');
    return { html, isInline: false };
  }

  return null;
}

export function insertCleanHtmlAtCursor(
  editorEl: HTMLElement,
  html: string,
  isInline = true
): void {
  if (!editorEl || !html) return;
  editorEl.focus();

  const containsTable = /<table\b/i.test(html);

  const appendHtmlAtEnd = () => {
    editorEl.insertAdjacentHTML('beforeend', html);
    if (containsTable) {
      editorEl.insertAdjacentHTML('beforeend', '<div><br></div>');
    }
  };

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    appendHtmlAtEnd();
    return;
  }

  const range = selection.getRangeAt(0);
  if (!editorEl.contains(range.commonAncestorContainer)) {
    appendHtmlAtEnd();
    return;
  }

  range.deleteContents();
  const temp = document.createElement('div');
  temp.innerHTML = html;
  const fragment = document.createDocumentFragment();
  let lastNode: Node | null = null;

  while (temp.firstChild) {
    lastNode = fragment.appendChild(temp.firstChild);
  }

  let trailingLineEl: HTMLDivElement | null = null;
  if (containsTable && lastNode instanceof HTMLElement && lastNode.classList.contains('study-table-wrap')) {
    trailingLineEl = document.createElement('div');
    trailingLineEl.appendChild(document.createElement('br'));
    lastNode = fragment.appendChild(trailingLineEl);
  } else if (!isInline && lastNode && lastNode.nodeType === Node.TEXT_NODE) {
    const br = document.createElement('br');
    lastNode = fragment.appendChild(br);
  }

  range.insertNode(fragment);

  if (trailingLineEl) {
    const nextRange = document.createRange();
    nextRange.setStart(trailingLineEl, 0);
    nextRange.collapse(true);
    selection.removeAllRanges();
    selection.addRange(nextRange);
  } else if (lastNode) {
    const nextRange = document.createRange();
    nextRange.setStartAfter(lastNode);
    nextRange.collapse(true);
    selection.removeAllRanges();
    selection.addRange(nextRange);
  }
}
