export interface ShortcutFileHandle extends FileSystemFileHandle {
  queryPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

export interface LocalMusicTrackMeta {
  id: string;
  name: string;
  fileName: string;
  duration: number;
  addedAt: string;
  hasHandle: boolean;
}

interface StoredMusicShortcut {
  id: string;
  name: string;
  fileName: string;
  duration: number;
  addedAt: string;
  handle?: ShortcutFileHandle;
}

const MUSIC_DB_NAME = 'StudyMusicDB';
const MUSIC_DB_VERSION = 2;
const SHORTCUTS_STORE = 'track_shortcuts';

export const AUDIO_EXTENSION_TO_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  mp2: 'audio/mpeg',
  mpga: 'audio/mpeg',
  aac: 'audio/aac',
  adts: 'audio/aac',
  m4a: 'audio/mp4',
  m4b: 'audio/mp4',
  m4p: 'audio/mp4',
  m4r: 'audio/mp4',
  mp4: 'audio/mp4',
  alac: 'audio/mp4',
  wav: 'audio/wav',
  wave: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/opus',
  spx: 'audio/ogg',
  flac: 'audio/flac',
  webm: 'audio/webm',
  weba: 'audio/webm',
  wma: 'audio/x-ms-wma',
  aiff: 'audio/aiff',
  aif: 'audio/aiff',
  aifc: 'audio/aiff',
  amr: 'audio/amr',
  awb: 'audio/amr-wb',
  ac3: 'audio/ac3',
  eac3: 'audio/eac3',
  dts: 'audio/vnd.dts',
  mka: 'audio/x-matroska',
  mkv: 'audio/x-matroska',
  '3gp': 'audio/3gpp',
  '3g2': 'audio/3gpp2',
  caf: 'audio/x-caf',
  ape: 'audio/ape',
  wv: 'audio/wavpack',
  mpc: 'audio/musepack',
  tta: 'audio/tta',
  ra: 'audio/vnd.rn-realaudio',
  rm: 'audio/vnd.rn-realaudio',
  mid: 'audio/midi',
  midi: 'audio/midi',
};

const AUDIO_EXTENSIONS_PATTERN = new RegExp(
  `\\.(${Object.keys(AUDIO_EXTENSION_TO_MIME).join('|')})$`,
  'i'
);

export const AUDIO_INPUT_ACCEPT = [
  'audio/*',
  ...Object.keys(AUDIO_EXTENSION_TO_MIME).map((ext) => `.${ext}`),
].join(',');

export const AUDIO_PICKER_ACCEPT: Record<string, string[]> = {
  'audio/mpeg': ['.mp3', '.mp2', '.mpga'],
  'audio/aac': ['.aac', '.adts'],
  'audio/mp4': ['.m4a', '.m4b', '.m4p', '.m4r', '.mp4', '.alac'],
  'audio/wav': ['.wav', '.wave'],
  'audio/ogg': ['.ogg', '.oga', '.opus', '.spx'],
  'audio/flac': ['.flac'],
  'audio/webm': ['.webm', '.weba'],
  'audio/x-ms-wma': ['.wma'],
  'audio/aiff': ['.aiff', '.aif', '.aifc'],
  'audio/amr': ['.amr', '.awb'],
  'audio/ac3': ['.ac3', '.eac3'],
  'audio/x-matroska': ['.mka'],
  'audio/3gpp': ['.3gp', '.3g2'],
  'audio/x-caf': ['.caf'],
};

function openMusicDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(MUSIC_DB_NAME, MUSIC_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      // Remove any legacy blob store so zero audio bytes remain stored inside the app
      if (db.objectStoreNames.contains('track_blobs')) {
        db.deleteObjectStore('track_blobs');
      }
      if (db.objectStoreNames.contains('track_meta')) {
        db.deleteObjectStore('track_meta');
      }
      if (!db.objectStoreNames.contains(SHORTCUTS_STORE)) {
        db.createObjectStore(SHORTCUTS_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function stripAudioExtension(fileName: string): string {
  return (fileName || 'آهنگ بدون نام').replace(AUDIO_EXTENSIONS_PATTERN, '').trim() || 'آهنگ بدون نام';
}

export function isSupportedAudioFileName(fileName: string, mimeType?: string): boolean {
  if (mimeType && (mimeType.startsWith('audio/') || mimeType === 'application/ogg')) {
    return true;
  }
  return AUDIO_EXTENSIONS_PATTERN.test((fileName || '').trim());
}

/**
 * Ensures Chrome/Edge receives a clean audio MIME type for raw streams like .aac
 * without copying any bytes in memory (File.slice creates a lightweight view).
 */
export function toPlayableAudioBlob(file: File): Blob {
  const rawType = (file.type || '').toLowerCase();
  if (
    rawType &&
    rawType !== 'application/octet-stream' &&
    rawType !== 'audio/vnd.dlna.adts'
  ) {
    return file;
  }
  const match = (file.name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = match?.[1] || '';
  const inferred = AUDIO_EXTENSION_TO_MIME[ext];
  if (!inferred) return file;
  return file.slice(0, file.size, inferred);
}

export async function getAllMusicShortcutsMeta(): Promise<LocalMusicTrackMeta[]> {
  try {
    const db = await openMusicDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(SHORTCUTS_STORE, 'readonly');
      const req = tx.objectStore(SHORTCUTS_STORE).getAll();
      req.onsuccess = () => {
        const raw = (req.result || []) as StoredMusicShortcut[];
        const list: LocalMusicTrackMeta[] = raw.map((r) => ({
          id: r.id,
          name: r.name,
          fileName: r.fileName,
          duration: r.duration || 0,
          addedAt: r.addedAt,
          hasHandle: Boolean(r.handle),
        }));
        list.sort((a, b) => Date.parse(a.addedAt) - Date.parse(b.addedAt));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('Failed reading music shortcuts from IndexedDB:', err);
    return [];
  }
}

export async function saveMusicShortcut(
  meta: Omit<LocalMusicTrackMeta, 'hasHandle'>,
  handle?: ShortcutFileHandle
): Promise<boolean> {
  const db = await openMusicDB();
  const payload: StoredMusicShortcut = {
    id: meta.id,
    name: meta.name,
    fileName: meta.fileName,
    duration: meta.duration,
    addedAt: meta.addedAt,
    ...(handle ? { handle } : {}),
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SHORTCUTS_STORE, 'readwrite');
      tx.objectStore(SHORTCUTS_STORE).put(payload);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return Boolean(handle);
  } catch {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SHORTCUTS_STORE, 'readwrite');
      tx.objectStore(SHORTCUTS_STORE).put({
        id: meta.id,
        name: meta.name,
        fileName: meta.fileName,
        duration: meta.duration,
        addedAt: meta.addedAt,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return false;
  }
}

export async function updateMusicShortcutDuration(id: string, duration: number): Promise<void> {
  if (!id || !Number.isFinite(duration) || duration <= 0) return;
  try {
    const db = await openMusicDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SHORTCUTS_STORE, 'readwrite');
      const store = tx.objectStore(SHORTCUTS_STORE);
      const req = store.get(id);
      req.onsuccess = () => {
        const existing = req.result as StoredMusicShortcut | undefined;
        if (existing) {
          existing.duration = duration;
          store.put(existing);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

export async function resolveMusicShortcutFile(
  id: string,
  allowPermissionPrompt: boolean
): Promise<{
  file: File | null;
  reason?: 'no-handle' | 'denied' | 'missing';
}> {
  try {
    const db = await openMusicDB();
    const record = await new Promise<StoredMusicShortcut | undefined>((resolve, reject) => {
      const tx = db.transaction(SHORTCUTS_STORE, 'readonly');
      const req = tx.objectStore(SHORTCUTS_STORE).get(id);
      req.onsuccess = () => resolve(req.result as StoredMusicShortcut | undefined);
      req.onerror = () => reject(req.error);
    });

    const handle = record?.handle;
    if (!handle) {
      return { file: null, reason: 'no-handle' };
    }

    if (typeof handle.queryPermission === 'function') {
      let perm = await handle.queryPermission({ mode: 'read' });
      if (perm !== 'granted') {
        if (!allowPermissionPrompt || typeof handle.requestPermission !== 'function') {
          return { file: null, reason: 'denied' };
        }
        perm = await handle.requestPermission({ mode: 'read' });
        if (perm !== 'granted') {
          return { file: null, reason: 'denied' };
        }
      }
    }

    const file = await handle.getFile();
    return { file };
  } catch {
    return { file: null, reason: 'missing' };
  }
}

export async function deleteMusicShortcut(id: string): Promise<void> {
  try {
    const db = await openMusicDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SHORTCUTS_STORE, 'readwrite');
      tx.objectStore(SHORTCUTS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Failed deleting music shortcut:', err);
  }
}
