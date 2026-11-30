const APPLE_EMOJI_HD_BASE = 'https://emojicdn.elk.sh';
const APPLE_EMOJI_CDN_BASE = 'https://cdn.jsdelivr.net/npm/emoji-datasource-apple@16.0.0/img/apple/64';

const REQUIRE_VS16_IF_BARE = new Set<number>([
  0x00a9, 0x00ae, 0x203c, 0x2049, 0x2122, 0x2139, 0x2194, 0x2195, 0x2196,
  0x2197, 0x2198, 0x2199, 0x21a9, 0x21aa, 0x24c2, 0x25aa, 0x25ab, 0x25b6,
  0x25c0, 0x25fb, 0x25fc, 0x25fd, 0x25fe,
]);

const EMOJI_SEQUENCE_SOURCE =
  '(?:[0-9#*]\\uFE0F?\\u20E3)' +
  '|(?:[\\u{1F1E6}-\\u{1F1FF}]{2})' +
  '|(?:\\u{1F3F4}[\\u{E0061}-\\u{E007A}]+\\u{E007F})' +
  '|(?:\\p{Extended_Pictographic}(?:\\uFE0F|[\\u{1F3FB}-\\u{1F3FF}])*' +
  '(?:\\u200D(?:\\p{Extended_Pictographic}|[\\u2640\\u2642\\u2695\\u2696\\u2708\\u2764\\u{1F300}-\\u{1FAFF}])(?:\\uFE0F|[\\u{1F3FB}-\\u{1F3FF}])*)*)' +
  '|(?:[\\u00A9\\u00AE\\u203C\\u2049\\u2122\\u2139\\u2194-\\u2199\\u21A9\\u21AA\\u24C2\\u25AA\\u25AB\\u25B6\\u25C0\\u25FB-\\u25FE\\u2611\\u2714\\u2716\\u2733\\u2734\\u2747]\\uFE0F)';

const EMOJI_TEST_REGEX = new RegExp(EMOJI_SEQUENCE_SOURCE, 'u');

const EXCLUDED_CONTAINER_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEXTAREA',
  'INPUT',
  'SELECT',
  'OPTION',
  'CODE',
  'PRE',
  'SVG',
  'MATH',
  'CANVAS',
  'TITLE',
]);

// Maps exact emoji string -> winning CDN URL (or null if unavailable/offline)
const RESOLVED_URL_CACHE = new Map<string, string | null>();
// Tracks React-safe companion span inserted right after a live Text node
const COMPANION_SPAN_MAP = new WeakMap<Text, HTMLSpanElement>();
const NODE_VALUE_DESCRIPTOR =
  typeof Node !== 'undefined' ? Object.getOwnPropertyDescriptor(Node.prototype, 'nodeValue') : undefined;

function toHexCodepoints(emoji: string): number[] {
  const cps: number[] = [];
  for (const ch of emoji) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined) cps.push(cp);
  }
  return cps;
}

function formatCodepointsSlug(cps: number[]): string {
  return cps.map((cp) => cp.toString(16).toLowerCase().padStart(4, '0')).join('-');
}

function getAppleEmojiCandidateUrls(emoji: string): string[] {
  const cps = toHexCodepoints(emoji);
  if (cps.length === 0) return [];

  if (cps.length === 1 && REQUIRE_VS16_IF_BARE.has(cps[0])) {
    return [];
  }

  const candidates: string[] = [];
  candidates.push(`${APPLE_EMOJI_HD_BASE}/${encodeURIComponent(emoji)}?style=apple`);

  const pushSlug = (slug: string) => {
    const url = `${APPLE_EMOJI_CDN_BASE}/${slug}.png`;
    if (!candidates.includes(url)) {
      candidates.push(url);
    }
  };

  if (cps.length === 2 && cps[1] === 0x20e3) {
    pushSlug(formatCodepointsSlug([cps[0], 0xfe0f, 0x20e3]));
  }

  pushSlug(formatCodepointsSlug(cps));

  if (cps.includes(0xfe0f)) {
    const withoutFe0f = cps.filter((cp) => cp !== 0xfe0f);
    if (withoutFe0f.length > 0) {
      pushSlug(formatCodepointsSlug(withoutFe0f));
    }
  } else if (cps.length === 1 && cps[0] < 0x10000) {
    pushSlug(formatCodepointsSlug([cps[0], 0xfe0f]));
  }

  return candidates;
}

function createIosEmojiImg(emoji: string): HTMLImageElement | null {
  const cached = RESOLVED_URL_CACHE.get(emoji);
  if (cached === null) {
    return null;
  }

  const candidates = cached ? [cached] : getAppleEmojiCandidateUrls(emoji);
  if (candidates.length === 0) {
    return null;
  }

  const img = document.createElement('img');
  img.className = 'ios-emoji';
  img.setAttribute('data-ios-emoji', 'true');
  img.alt = emoji;
  img.draggable = false;
  img.decoding = 'async';
  img.loading = 'lazy';

  let attempt = 0;
  img.src = candidates[0];

  if (!cached) {
    const advanceCandidate = () => {
      attempt++;
      if (attempt < candidates.length) {
        img.src = candidates[attempt];
        return true;
      }
      return false;
    };

    const handleLoad = () => {
      if (img.naturalWidth > 0 && img.naturalWidth < 16 && advanceCandidate()) {
        return;
      }
      img.removeEventListener('load', handleLoad);
      img.removeEventListener('error', handleError);
      RESOLVED_URL_CACHE.set(emoji, img.currentSrc || candidates[attempt]);
    };

    const handleError = () => {
      if (advanceCandidate()) {
        return;
      }
      img.removeEventListener('load', handleLoad);
      img.removeEventListener('error', handleError);
      RESOLVED_URL_CACHE.set(emoji, null);
      if (img.parentNode) {
        img.parentNode.replaceChild(document.createTextNode(emoji), img);
      }
    };

    img.addEventListener('load', handleLoad);
    img.addEventListener('error', handleError);
  }

  return img;
}

function buildEmojiFragment(text: string): { fragment: DocumentFragment; replacedAny: boolean } {
  const regex = new RegExp(EMOJI_SEQUENCE_SOURCE, 'gu');
  const fragment = document.createDocumentFragment();
  let match: RegExpExecArray | null;
  let lastIndex = 0;
  let replacedAny = false;

  while ((match = regex.exec(text)) !== null) {
    const emoji = match[0];
    const img = createIosEmojiImg(emoji);
    if (!img) continue;

    if (match.index > lastIndex) {
      fragment.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    fragment.appendChild(img);
    lastIndex = match.index + emoji.length;
    replacedAny = true;
  }

  if (replacedAny && lastIndex < text.length) {
    fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
  }

  return { fragment, replacedAny };
}

function shouldSkipTextNode(textNode: Text, allowInsideEditable: boolean): boolean {
  const value = textNode.nodeValue;
  if (!value || !EMOJI_TEST_REGEX.test(value)) return true;

  let parent: HTMLElement | null = textNode.parentElement;
  while (parent) {
    if (EXCLUDED_CONTAINER_TAGS.has(parent.tagName)) return true;
    if (parent.hasAttribute('data-ios-emoji-run')) return true;
    if (parent.classList.contains('no-ios-emoji')) return true;
    if (!allowInsideEditable && parent.isContentEditable) return true;
    parent = parent.parentElement;
  }
  return false;
}

function setRawNodeValue(textNode: Text, val: string): void {
  if (NODE_VALUE_DESCRIPTOR?.set) {
    NODE_VALUE_DESCRIPTOR.set.call(textNode, val);
  } else {
    textNode.nodeValue = val;
  }
}

function cleanupCompanionForTextNode(textNode: Text): void {
  const companion = COMPANION_SPAN_MAP.get(textNode);
  if (companion) {
    companion.remove();
    COMPANION_SPAN_MAP.delete(textNode);
  }
}

function bindReactSafeNodeValueHook(textNode: Text): void {
  if (!NODE_VALUE_DESCRIPTOR?.get || !NODE_VALUE_DESCRIPTOR?.set || !NODE_VALUE_DESCRIPTOR.configurable) {
    return;
  }
  // Already hooked on this specific Text instance
  if (Object.prototype.hasOwnProperty.call(textNode, 'nodeValue')) {
    return;
  }
  try {
    Object.defineProperty(textNode, 'nodeValue', {
      configurable: true,
      get() {
        return NODE_VALUE_DESCRIPTOR.get!.call(this);
      },
      set(nextVal: string | null) {
        const strVal = nextVal ?? '';
        cleanupCompanionForTextNode(textNode);
        if (strVal && EMOJI_TEST_REGEX.test(strVal) && textNode.parentNode) {
          applyCompanionReplacement(textNode, strVal);
        } else {
          setRawNodeValue(textNode, strVal);
        }
      },
    });
  } catch {}
}

function applyCompanionReplacement(textNode: Text, sourceText: string): boolean {
  const { fragment, replacedAny } = buildEmojiFragment(sourceText);
  if (!replacedAny || !textNode.parentNode) {
    setRawNodeValue(textNode, sourceText);
    return false;
  }

  cleanupCompanionForTextNode(textNode);

  const companion = document.createElement('span');
  companion.className = 'ios-emoji-run';
  companion.setAttribute('data-ios-emoji-run', 'true');
  companion.appendChild(fragment);

  bindReactSafeNodeValueHook(textNode);
  setRawNodeValue(textNode, '');
  textNode.after(companion);
  COMPANION_SPAN_MAP.set(textNode, companion);
  return true;
}

function replaceTextNodeDirect(textNode: Text): boolean {
  const text = textNode.nodeValue;
  if (!text) return false;
  const { fragment, replacedAny } = buildEmojiFragment(text);
  if (!replacedAny || !textNode.parentNode) {
    return false;
  }
  textNode.parentNode.replaceChild(fragment, textNode);
  return true;
}

export function upgradeIosEmojisInElement(
  root: Node | null | undefined,
  options?: { allowInsideEditable?: boolean }
): void {
  if (!root || typeof document === 'undefined') return;
  const allowInsideEditable = Boolean(options?.allowInsideEditable);

  const processTarget = (textNode: Text) => {
    if (allowInsideEditable) {
      replaceTextNodeDirect(textNode);
      return;
    }
    const raw = textNode.nodeValue || '';
    applyCompanionReplacement(textNode, raw);
  };

  if (root.nodeType === Node.TEXT_NODE) {
    const textNode = root as Text;
    if (!shouldSkipTextNode(textNode, allowInsideEditable)) {
      processTarget(textNode);
    }
    return;
  }

  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) {
    return;
  }

  const rootEl = root as HTMLElement;
  if (
    root.nodeType === Node.ELEMENT_NODE &&
    (EXCLUDED_CONTAINER_TAGS.has(rootEl.tagName) ||
      rootEl.hasAttribute?.('data-ios-emoji-run') ||
      rootEl.classList?.contains('no-ios-emoji') ||
      (!allowInsideEditable && rootEl.isContentEditable))
  ) {
    return;
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const targets: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    const textNode = current as Text;
    if (!shouldSkipTextNode(textNode, allowInsideEditable)) {
      targets.push(textNode);
    }
    current = walker.nextNode();
  }

  for (const textNode of targets) {
    processTarget(textNode);
  }
}

export function upgradeIosEmojisInHtml(html: string): string {
  if (!html || typeof document === 'undefined' || !EMOJI_TEST_REGEX.test(html)) {
    return html;
  }
  const container = document.createElement('div');
  container.innerHTML = html;
  upgradeIosEmojisInElement(container, { allowInsideEditable: true });
  return container.innerHTML;
}

export function stripIosEmojiImgs(html: string): string {
  if (!html || !html.includes('data-ios-emoji')) {
    return html;
  }
  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      doc.body.querySelectorAll('img[data-ios-emoji="true"]').forEach((img) => {
        const alt = img.getAttribute('alt') || '';
        img.replaceWith(doc.createTextNode(alt));
      });
      return doc.body.innerHTML;
    } catch {}
  }
  return html.replace(/<img\b[^>]*data-ios-emoji=["']true["'][^>]*alt=["']([^"']*)["'][^>]*>/gi, '$1');
}

export function hasNonEmojiImage(html: string): boolean {
  if (!html || !/<img\b/i.test(html)) return false;
  return /<img\b(?![^>]*data-ios-emoji=["']true["'])[^>]*>/i.test(html);
}

let observerStarted = false;

export function startGlobalIosEmojiObserver(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || observerStarted) {
    return () => {};
  }
  observerStarted = true;

  const runInitial = () => {
    upgradeIosEmojisInElement(document.body);
  };

  if (document.body) {
    runInitial();
  } else {
    window.addEventListener('DOMContentLoaded', runInitial, { once: true });
  }

  const pendingRoots = new Set<Node>();
  let scheduled = false;

  const flush = () => {
    scheduled = false;
    const roots = Array.from(pendingRoots);
    pendingRoots.clear();
    for (const node of roots) {
      if (node.isConnected) {
        upgradeIosEmojisInElement(node);
      }
    }
  };

  const scheduleFlush = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(flush);
  };

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'characterData') {
        const t = mutation.target as Text;
        // Skip our own blanking write when companion is active
        if ((t.nodeValue || '') === '' && COMPANION_SPAN_MAP.has(t)) {
          continue;
        }
        cleanupCompanionForTextNode(t);
        pendingRoots.add(t);
      } else if (mutation.type === 'childList') {
        mutation.removedNodes.forEach((removed) => {
          if (removed.nodeType === Node.TEXT_NODE) {
            cleanupCompanionForTextNode(removed as Text);
          } else if (removed.nodeType === Node.ELEMENT_NODE) {
            const walker = document.createTreeWalker(removed, NodeFilter.SHOW_TEXT);
            let curr = walker.nextNode();
            while (curr) {
              cleanupCompanionForTextNode(curr as Text);
              curr = walker.nextNode();
            }
          }
        });
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const el = node as HTMLElement;
            if (el.hasAttribute?.('data-ios-emoji-run') || el.hasAttribute?.('data-ios-emoji')) {
              return;
            }
          }
          pendingRoots.add(node);
        });
      }
    }
    if (pendingRoots.size > 0) {
      scheduleFlush();
    }
  });

  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  return () => {
    observer.disconnect();
    observerStarted = false;
  };
}
