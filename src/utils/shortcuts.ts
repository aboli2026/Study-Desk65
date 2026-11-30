import { ToolShortcuts } from '../types';

export const SHORTCUT_STORAGE_KEY = 'study_tool_shortcuts';

export const DEFAULT_SHORTCUTS: ToolShortcuts = {
  hand: 'h',
  select: 'v',
  pen: 'p',
  highlighter: 'm',
  ruler: 'r',
  eraser: 'e',
  stickyNote: 's',
  quickNotes: 'n',
};

export const TOOL_SHORTCUT_LABELS: Record<keyof ToolShortcuts, string> = {
  hand: 'ابزار دست',
  select: 'ابزار انتخاب',
  pen: 'مداد',
  highlighter: 'هایلایتر',
  ruler: 'خط‌کش',
  eraser: 'پاک‌کن',
  stickyNote: 'یادداشت چسبان',
  quickNotes: 'دفترچه یادداشت سریع',
};

export const FA_TO_EN_KEY_MAP: Record<string, string> = {
  'ض': 'q',
  'ص': 'w',
  'ث': 'e',
  'ق': 'r',
  'ف': 't',
  'غ': 'y',
  'ع': 'u',
  'ه': 'i',
  'خ': 'o',
  'ح': 'p',
  'ج': '[',
  'چ': ']',
  'ش': 'a',
  'س': 's',
  'ی': 'd',
  'ي': 'd',
  'ب': 'f',
  'ل': 'g',
  'ا': 'h',
  'ت': 'j',
  'ن': 'k',
  'م': 'l',
  'ک': ';',
  'ك': ';',
  'گ': "'",
  'ظ': 'z',
  'ط': 'x',
  'ز': 'c',
  'ر': 'v',
  'ذ': 'b',
  'د': 'n',
  'پ': 'm',
  'ئ': 'm',
  'و': ',',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

export const EN_TO_FA_KEY_MAP: Record<string, string> = Object.entries(FA_TO_EN_KEY_MAP).reduce(
  (acc, [fa, en]) => {
    if (!acc[en]) acc[en] = fa;
    return acc;
  },
  {} as Record<string, string>
);

const PERSIAN_TO_ENGLISH_KEY_MAP = FA_TO_EN_KEY_MAP;

const MODIFIER_KEYS = new Set([
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'Tab',
  'Enter',
  'Escape',
  'Backspace',
  'Delete',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

export function isAssignableShortcutEvent(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (MODIFIER_KEYS.has(e.key)) return false;
  if (/^F\d{1,2}$/.test(e.key)) return false;
  return Boolean(normalizeShortcutKey(e));
}

export function normalizeShortcutKey(e: KeyboardEvent): string {
  if (e.code) {
    if (e.code.startsWith('Key') && e.code.length === 4) {
      return e.code.slice(3).toLowerCase();
    }
    if (e.code.startsWith('Digit') && e.code.length === 6) {
      return e.code.slice(5);
    }
    if (e.code.startsWith('Numpad') && e.code.length === 7 && /\d/.test(e.code.slice(6))) {
      return e.code.slice(6);
    }
    if (e.code === 'Space') {
      return 'space';
    }
    if (e.code === 'BracketLeft') return '[';
    if (e.code === 'BracketRight') return ']';
    if (e.code === 'Semicolon') return ';';
    if (e.code === 'Quote') return "'";
    if (e.code === 'Comma') return ',';
    if (e.code === 'Period') return '.';
    if (e.code === 'Slash') return '/';
    if (e.code === 'Backslash') return '\\';
    if (e.code === 'Backquote') return '`';
  }

  const rawKey = (e.key || '').trim();
  if (!rawKey) return '';
  if (rawKey === ' ') return 'space';
  const mapped = PERSIAN_TO_ENGLISH_KEY_MAP[rawKey];
  if (mapped) return mapped;
  if (rawKey.length === 1) {
    return rawKey.toLowerCase();
  }
  return rawKey.toLowerCase();
}

export function formatShortcutLabel(key?: string): string {
  if (!key) return '—';
  const k = key.trim().toLowerCase();
  if (k === 'space' || k === ' ') return 'Space';
  if (k.length === 1) return k.toUpperCase();
  return k.charAt(0).toUpperCase() + k.slice(1);
}

export function sanitizeShortcuts(raw: Partial<ToolShortcuts> | null | undefined): ToolShortcuts {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const cleanKey = (val: unknown, fallback: string): string => {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim().toLowerCase();
    return trimmed || fallback;
  };
  return {
    hand: cleanKey(safe.hand, DEFAULT_SHORTCUTS.hand),
    select: cleanKey(safe.select, DEFAULT_SHORTCUTS.select),
    pen: cleanKey(safe.pen, DEFAULT_SHORTCUTS.pen),
    highlighter: cleanKey(safe.highlighter, DEFAULT_SHORTCUTS.highlighter),
    ruler: cleanKey(safe.ruler, DEFAULT_SHORTCUTS.ruler),
    eraser: cleanKey(safe.eraser, DEFAULT_SHORTCUTS.eraser),
    stickyNote: cleanKey(safe.stickyNote, DEFAULT_SHORTCUTS.stickyNote),
    quickNotes: cleanKey(safe.quickNotes, DEFAULT_SHORTCUTS.quickNotes || 'n'),
  };
}

export function getDuplicateShortcutsInfo(shortcuts: ToolShortcuts): {
  hasDuplicates: boolean;
  duplicates: { key: string; tools: (keyof ToolShortcuts)[] }[];
  byTool: Partial<Record<keyof ToolShortcuts, (keyof ToolShortcuts)[]>>;
} {
  const keys = Object.keys(TOOL_SHORTCUT_LABELS) as (keyof ToolShortcuts)[];
  const byKey = new Map<string, (keyof ToolShortcuts)[]>();

  for (const tool of keys) {
    const val = (shortcuts[tool] || '').trim().toLowerCase();
    if (!val) continue;
    const list = byKey.get(val) || [];
    list.push(tool);
    byKey.set(val, list);
  }

  const duplicates: { key: string; tools: (keyof ToolShortcuts)[] }[] = [];
  const byTool: Partial<Record<keyof ToolShortcuts, (keyof ToolShortcuts)[]>> = {};

  for (const [key, tools] of byKey.entries()) {
    if (tools.length > 1) {
      duplicates.push({ key, tools });
      for (const tool of tools) {
        byTool[tool] = tools.filter((t) => t !== tool);
      }
    }
  }

  return {
    hasDuplicates: duplicates.length > 0,
    duplicates,
    byTool,
  };
}

export function isShortcutMatch(e: KeyboardEvent, shortcutKey?: string): boolean {
  if (!shortcutKey) return false;
  const normalizedEventKey = normalizeShortcutKey(e);
  if (!normalizedEventKey) return false;
  return normalizedEventKey === shortcutKey.trim().toLowerCase();
}
