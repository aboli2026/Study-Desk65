import {
  DrawingStroke,
  FileCategory,
  FileEdits,
  NoteFolder,
  NoteItem,
  PomodoroSession,
  StickyNoteItem,
  StudyFile,
  StudyTask,
} from '../types';
import {
  clearStudyFilesAndEditsStorage,
  getAllNotesFromStorage,
  getAllStudyFiles,
  getAllTasksFromStorage,
  getFileEditsFromStorage,
  mergePageStrokes,
  mergeStickyNotes,
  normalizeFileName,
  saveAllNotesToStorage,
  saveAllTasksToStorage,
  saveFileEditsToStorage,
  saveStudyFileToStorage,
} from './fileStorage';
import {
  loadStickyReviewRecords,
  saveStickyReviewRecords,
  StickyReviewRecord,
} from './reviewPlanEngine';

export interface BackupFilePayload {
  id: string;
  name: string;
  size: number;
  uploadDate: string;
  lastModified?: string;
  pageCount?: number;
  currentPage?: number;
  scale?: number;
  category?: string;
  tags?: string[];
  isFavorite?: boolean;
  pageStrokes?: StudyFile['pageStrokes'];
  stickyNotes?: StudyFile['stickyNotes'];
  edits?: Partial<FileEdits>;
  dataBase64?: string;
}

export interface WorkspaceBackupSchema {
  app: 'StudySpace';
  version: string;
  backupType: 'full' | 'lightweight';
  exportedAt: string;
  files: BackupFilePayload[];
  notes: NoteItem[];
  tasks: StudyTask[];
  sessions: PomodoroSession[];
  categories?: FileCategory[];
  noteFolders?: NoteFolder[];
  reviewRecords?: Record<string, StickyReviewRecord>;
  settings?: Record<string, unknown>;
}

export interface BackupInspectionResult {
  isValid: boolean;
  version?: string;
  exportedAt?: string;
  errorMessage?: string;
  stats: {
    filesCount: number;
    stickyNotesCount: number;
    notesCount: number;
    sessionsCount: number;
    totalSizeBytes: number;
  };
  filesPreview: {
    id: string;
    name: string;
    size: number;
    stickyNotesCount: number;
  }[];
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 بایت';
  const units = ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer | undefined {
  try {
    const cleaned = base64
      .replace(/^data:[^;]+;base64,/i, '')
      .replace(/\s+/g, '');
    if (!cleaned) return undefined;
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  } catch (err) {
    console.warn('Failed to decode base64 PDF payload:', err);
    return undefined;
  }
}

function normalizeStickyNoteItem(raw: any, index: number): StickyNoteItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const pageRaw = Number(raw.pageNumber ?? raw.page ?? 1);
  const pageNumber = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const xRaw = Number(raw.x);
  const yRaw = Number(raw.y);
  const x = Number.isFinite(xRaw) ? xRaw : 0.15;
  const y = Number.isFinite(yRaw) ? yRaw : 0.15;
  const images = Array.isArray(raw.images)
    ? raw.images.filter((img: unknown): img is string => typeof img === 'string' && img.length > 0)
    : undefined;
  const imageUrl =
    typeof raw.imageUrl === 'string' && raw.imageUrl.length > 0
      ? raw.imageUrl
      : images?.[0];

  return {
    id:
      typeof raw.id === 'string' && raw.id.trim().length > 0
        ? raw.id
        : `sticky_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    pageNumber,
    x,
    y,
    title: typeof raw.title === 'string' ? raw.title : `یادداشت صفحه ${pageNumber}`,
    content: typeof raw.content === 'string' ? raw.content : '',
    color: typeof raw.color === 'string' && raw.color.trim() ? raw.color : '#fef08a',
    textColor: typeof raw.textColor === 'string' && raw.textColor.trim() ? raw.textColor : '#171717',
    isBold: Boolean(raw.isBold),
    createdAt:
      typeof raw.createdAt === 'string' && raw.createdAt.trim()
        ? raw.createdAt
        : new Date().toISOString(),
    ...(imageUrl ? { imageUrl } : {}),
    ...(images && images.length > 0 ? { images } : {}),
  };
}

function normalizePageStrokesMap(raw: any): Record<number, DrawingStroke[]> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<number, DrawingStroke[]> = {};
  for (const [k, v] of Object.entries(raw)) {
    const pageNum = Number(k);
    if (!Number.isFinite(pageNum) || pageNum < 1 || !Array.isArray(v)) continue;
    const valid = v.filter((s) => s && typeof s === 'object' && Array.isArray(s.points));
    if (valid.length > 0) {
      result[Math.floor(pageNum)] = valid as DrawingStroke[];
    }
  }
  return result;
}

function extractFileStickyNotes(bf: BackupFilePayload): StickyNoteItem[] {
  const rawList: any[] = [];
  if (Array.isArray(bf.stickyNotes)) rawList.push(...bf.stickyNotes);
  if (Array.isArray(bf.edits?.stickyNotes)) rawList.push(...bf.edits!.stickyNotes);
  const normalized = rawList
    .map((item, idx) => normalizeStickyNoteItem(item, idx))
    .filter((item): item is StickyNoteItem => Boolean(item));
  return mergeStickyNotes([], normalized);
}

function extractFilePageStrokes(bf: BackupFilePayload): Record<number, DrawingStroke[]> {
  return mergePageStrokes(
    normalizePageStrokesMap(bf.pageStrokes),
    normalizePageStrokesMap(bf.edits?.pageStrokes)
  );
}

function readJsonLocalStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function collectSettingsSnapshot(): Record<string, unknown> {
  const keys = [
    'study_eye_comfort_settings',
    'pomodoro_settings',
    'study_tool_shortcuts',
    'study_performance_settings',
    'study_capsule_position',
    'study_daily_goal_minutes',
    'study_pref_straighten',
    'study_pref_ruler90',
    'study_pref_autosave',
  ];
  const snapshot: Record<string, unknown> = {};
  for (const k of keys) {
    try {
      const v = localStorage.getItem(k);
      if (v !== null) snapshot[k] = v;
    } catch {}
  }
  return snapshot;
}

async function buildBackupObject(
  includePdfBinaries: boolean,
  onProgress?: (status: string) => void
): Promise<{
  payload: WorkspaceBackupSchema;
  stickyNotesCount: number;
}> {
  onProgress?.('در حال خواندن فایل‌ها از حافظه...');
  const files = await getAllStudyFiles();
  const notes = await getAllNotesFromStorage();
  const tasks = getAllTasksFromStorage();
  const sessions = readJsonLocalStorage<PomodoroSession[]>('study_workspace_sessions', []);
  const categories = readJsonLocalStorage<FileCategory[]>('study_file_categories', []);
  const noteFolders = readJsonLocalStorage<NoteFolder[]>('study_note_folders', []);
  const reviewRecords = loadStickyReviewRecords();

  let stickyNotesCount = 0;
  const serializedFiles: BackupFilePayload[] = [];

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    onProgress?.(`در حال آماده‌سازی فایل ${i + 1} از ${files.length}: ${f.name}`);
    const edits = await getFileEditsFromStorage(f.id);
    const stickyNotes = mergeStickyNotes(f.stickyNotes || [], edits?.stickyNotes || []);
    const pageStrokes = mergePageStrokes(f.pageStrokes || {}, edits?.pageStrokes || {});
    stickyNotesCount += stickyNotes.length;

    const rawBuf = f.originalData && f.originalData.byteLength > 0 ? f.originalData : f.data;
    serializedFiles.push({
      id: f.id,
      name: f.name,
      size: f.size,
      uploadDate: f.uploadDate,
      lastModified: edits?.updatedAt || f.lastModified,
      pageCount: edits?.pageCount ?? f.pageCount,
      currentPage: edits?.currentPage ?? f.currentPage,
      scale: edits?.scale ?? f.scale,
      category: f.category,
      tags: f.tags,
      isFavorite: f.isFavorite,
      pageStrokes,
      stickyNotes,
      dataBase64: includePdfBinaries && rawBuf ? arrayBufferToBase64(rawBuf) : undefined,
    });
  }

  return {
    payload: {
      app: 'StudySpace',
      version: '2.0',
      backupType: includePdfBinaries ? 'full' : 'lightweight',
      exportedAt: new Date().toISOString(),
      files: serializedFiles,
      notes,
      tasks,
      sessions,
      categories,
      noteFolders,
      reviewRecords,
      settings: collectSettingsSnapshot(),
    },
    stickyNotesCount,
  };
}

function triggerJsonDownload(payload: unknown, fileName: string): number {
  const json = JSON.stringify(payload);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return blob.size;
}

export async function downloadFullWorkspaceBackupFile(
  onProgress?: (status: string) => void
): Promise<{
  fileName: string;
  sizeBytes: number;
  stats: { filesCount: number; stickyNotesCount: number };
}> {
  const { payload, stickyNotesCount } = await buildBackupObject(true, onProgress);
  onProgress?.('در حال ایجاد فایل پشتیبان JSON...');
  const fileName = `study_space_full_backup_${new Date().toISOString().slice(0, 10)}.json`;
  const sizeBytes = triggerJsonDownload(payload, fileName);
  return {
    fileName,
    sizeBytes,
    stats: {
      filesCount: payload.files.length,
      stickyNotesCount,
    },
  };
}

export async function downloadLightweightNotesAndEditsBackup(
  onProgress?: (status: string) => void
): Promise<{
  fileName: string;
  sizeBytes: number;
  stats: { filesCount: number; stickyNotesCount: number };
}> {
  const { payload, stickyNotesCount } = await buildBackupObject(false, onProgress);
  onProgress?.('در حال ایجاد فایل پشتیبان سبک...');
  const fileName = `study_space_notes_backup_${new Date().toISOString().slice(0, 10)}.json`;
  const sizeBytes = triggerJsonDownload(payload, fileName);
  return {
    fileName,
    sizeBytes,
    stats: {
      filesCount: payload.files.length,
      stickyNotesCount,
    },
  };
}

function parseBackupPayload(rawText: string): WorkspaceBackupSchema | null {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') return null;

    const hasWorkspaceFields =
      Array.isArray(parsed.files) ||
      Array.isArray(parsed.notes) ||
      Array.isArray(parsed.sessions) ||
      Array.isArray(parsed.tasks) ||
      Array.isArray(parsed.stickyNotes) ||
      (parsed.fileEdits && typeof parsed.fileEdits === 'object') ||
      parsed.app === 'StudySpace';

    if (!hasWorkspaceFields) return null;

    const files: BackupFilePayload[] = Array.isArray(parsed.files)
      ? parsed.files.map((f: any) => ({
          ...f,
          stickyNotes: extractFileStickyNotes(f),
          pageStrokes: extractFilePageStrokes(f),
        }))
      : [];

    // Support backups that also store fileEdits map/array or top-level stickyNotes
    if (parsed.fileEdits && typeof parsed.fileEdits === 'object') {
      const editsList: any[] = Array.isArray(parsed.fileEdits)
        ? parsed.fileEdits
        : Object.values(parsed.fileEdits);
      for (const ed of editsList) {
        if (!ed || typeof ed !== 'object') continue;
        const targetId = ed.fileId || ed.id;
        const targetName = ed.fileName || ed.name;
        const edNotes = Array.isArray(ed.stickyNotes)
          ? ed.stickyNotes
              .map((n: any, idx: number) => normalizeStickyNoteItem(n, idx))
              .filter((n: StickyNoteItem | null): n is StickyNoteItem => Boolean(n))
          : [];
        const edStrokes = normalizePageStrokesMap(ed.pageStrokes);
        if (edNotes.length === 0 && Object.keys(edStrokes).length === 0) continue;

        const existingBf = files.find(
          (f) =>
            (targetId && f.id === targetId) ||
            (targetName && normalizeFileName(f.name) === normalizeFileName(targetName))
        );
        if (existingBf) {
          existingBf.stickyNotes = mergeStickyNotes(existingBf.stickyNotes || [], edNotes);
          existingBf.pageStrokes = mergePageStrokes(existingBf.pageStrokes || {}, edStrokes);
        } else if (targetId || targetName) {
          files.push({
            id: String(targetId || `file_${Date.now()}_${files.length}`),
            name: String(targetName || targetId || 'فایل بازیابی‌شده'),
            size: 0,
            uploadDate: parsed.exportedAt || new Date().toISOString(),
            stickyNotes: edNotes,
            pageStrokes: edStrokes,
          });
        }
      }
    }

    if (Array.isArray(parsed.stickyNotes) && parsed.stickyNotes.length > 0) {
      for (let i = 0; i < parsed.stickyNotes.length; i++) {
        const rawNote = parsed.stickyNotes[i];
        const normNote = normalizeStickyNoteItem(rawNote, i);
        if (!normNote) continue;
        const targetId = rawNote?.fileId;
        const targetName = rawNote?.fileName;
        let existingBf = files.find(
          (f) =>
            (targetId && f.id === targetId) ||
            (targetName && normalizeFileName(f.name) === normalizeFileName(targetName))
        );
        if (!existingBf && files.length === 1 && !targetId && !targetName) {
          existingBf = files[0];
        }
        if (existingBf) {
          existingBf.stickyNotes = mergeStickyNotes(existingBf.stickyNotes || [], [normNote]);
        } else if (targetId || targetName) {
          files.push({
            id: String(targetId || `file_${Date.now()}_${files.length}`),
            name: String(targetName || targetId || 'فایل بازیابی‌شده'),
            size: 0,
            uploadDate: parsed.exportedAt || new Date().toISOString(),
            stickyNotes: [normNote],
            pageStrokes: {},
          });
        }
      }
    }

    return {
      app: 'StudySpace',
      version: String(parsed.version || '1.0'),
      backupType: parsed.backupType === 'lightweight' ? 'lightweight' : 'full',
      exportedAt: parsed.exportedAt || new Date().toISOString(),
      files,
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : undefined,
      noteFolders: Array.isArray(parsed.noteFolders) ? parsed.noteFolders : undefined,
      reviewRecords:
        parsed.reviewRecords && typeof parsed.reviewRecords === 'object'
          ? parsed.reviewRecords
          : undefined,
      settings:
        parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : undefined,
    };
  } catch {
    return null;
  }
}

export async function inspectBackupFile(file: File): Promise<BackupInspectionResult> {
  try {
    const text = await file.text();
    const parsed = parseBackupPayload(text);
    if (!parsed) {
      return {
        isValid: false,
        errorMessage: 'ساختار فایل پشتیبان JSON با فرمت میز مطالعه مطابقت ندارد.',
        stats: {
          filesCount: 0,
          stickyNotesCount: 0,
          notesCount: 0,
          sessionsCount: 0,
          totalSizeBytes: file.size,
        },
        filesPreview: [],
      };
    }

    const filesPreview = parsed.files.map((f) => ({
      id: f.id,
      name: f.name,
      size: f.size || 0,
      stickyNotesCount: extractFileStickyNotes(f).length,
    }));

    const stickyNotesCount = filesPreview.reduce((sum, f) => sum + f.stickyNotesCount, 0);

    return {
      isValid: true,
      version: parsed.version,
      exportedAt: parsed.exportedAt,
      stats: {
        filesCount: parsed.files.length,
        stickyNotesCount,
        notesCount: parsed.notes.length,
        sessionsCount: parsed.sessions.length,
        totalSizeBytes: file.size,
      },
      filesPreview,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'خطا در خواندن فایل';
    return {
      isValid: false,
      errorMessage: msg,
      stats: {
        filesCount: 0,
        stickyNotesCount: 0,
        notesCount: 0,
        sessionsCount: 0,
        totalSizeBytes: file.size,
      },
      filesPreview: [],
    };
  }
}

export async function restoreFullWorkspaceBackup(
  file: File,
  options: {
    mode: 'merge' | 'replace';
    restoreSettings?: boolean;
  },
  onProgress?: (status: string) => void
): Promise<{
  filesRestored: number;
  stickyNotesRestored: number;
  notesRestored: number;
  sessionsRestored: number;
}> {
  onProgress?.('در حال خواندن فایل پشتیبان...');
  const text = await file.text();
  const backup = parseBackupPayload(text);
  if (!backup) {
    throw new Error('فایل پشتیبان معتبر نیست.');
  }

  const isReplace = options.mode === 'replace';
  if (isReplace) {
    onProgress?.('در حال پاکسازی داده‌های قبلی...');
    await clearStudyFilesAndEditsStorage();
  }

  // 1. Restore files & edits
  const existingFiles = isReplace ? [] : await getAllStudyFiles();
  const byNormName = new Map<string, StudyFile>();
  const byId = new Map<string, StudyFile>();
  for (const ef of existingFiles) {
    byNormName.set(normalizeFileName(ef.name), ef);
    byId.set(ef.id, ef);
  }

  let filesRestored = 0;
  let stickyNotesRestored = 0;
  const restoredFileIds: string[] = [];

  for (let i = 0; i < backup.files.length; i++) {
    const bf = backup.files[i];
    onProgress?.(`در حال بازیابی فایل ${i + 1} از ${backup.files.length}: ${bf.name}`);
    const normName = normalizeFileName(bf.name);
    const existing = (bf.id ? byId.get(bf.id) : undefined) || byNormName.get(normName);
    const decodedBuffer = bf.dataBase64 ? base64ToArrayBuffer(bf.dataBase64) : undefined;
    const incomingNotes = extractFileStickyNotes(bf);
    const incomingStrokes = extractFilePageStrokes(bf);
    const restoredTimestamp = new Date().toISOString();

    if (existing) {
      const existingEdits = await getFileEditsFromStorage(existing.id);
      const mergedNotes = mergeStickyNotes(
        mergeStickyNotes(existing.stickyNotes || [], existingEdits?.stickyNotes || []),
        incomingNotes
      );
      const mergedStrokes = mergePageStrokes(
        mergePageStrokes(existing.pageStrokes || {}, existingEdits?.pageStrokes || {}),
        incomingStrokes
      );
      const finalData =
        existing.originalData && existing.originalData.byteLength > 0
          ? existing.originalData
          : existing.data && existing.data.byteLength > 0
          ? existing.data
          : decodedBuffer || new ArrayBuffer(0);

      const updatedFile: StudyFile = {
        ...existing,
        data: finalData,
        originalData: finalData,
        size: existing.size || bf.size || finalData.byteLength,
        pageCount: existing.pageCount ?? bf.pageCount,
        currentPage: existing.currentPage ?? bf.currentPage ?? 1,
        scale: existing.scale ?? bf.scale ?? 1.2,
        category: existing.category || bf.category,
        tags: existing.tags?.length ? existing.tags : bf.tags,
        isFavorite: existing.isFavorite ?? bf.isFavorite,
        stickyNotes: mergedNotes,
        pageStrokes: mergedStrokes,
        lastModified: restoredTimestamp,
      };
      await saveStudyFileToStorage(updatedFile);
      const editsPayload: FileEdits = {
        fileId: updatedFile.id,
        pageStrokes: mergedStrokes,
        stickyNotes: mergedNotes,
        currentPage: updatedFile.currentPage,
        pageCount: updatedFile.pageCount,
        scale: updatedFile.scale,
        updatedAt: restoredTimestamp,
      };
      await saveFileEditsToStorage(updatedFile.id, editsPayload);
      byNormName.set(normName, updatedFile);
      byId.set(updatedFile.id, updatedFile);
      restoredFileIds.push(updatedFile.id);
      filesRestored += 1;
      stickyNotesRestored += incomingNotes.length;
    } else {
      const buf = decodedBuffer || new ArrayBuffer(0);
      const newFileId = bf.id || `file_${Date.now()}_${i}`;
      const newFile: StudyFile = {
        id: newFileId,
        name: bf.name,
        size: bf.size || buf.byteLength,
        data: buf,
        originalData: buf,
        uploadDate: bf.uploadDate || restoredTimestamp,
        lastModified: restoredTimestamp,
        pageCount: bf.pageCount,
        currentPage: bf.currentPage || 1,
        scale: bf.scale || 1.2,
        category: bf.category,
        tags: bf.tags,
        isFavorite: bf.isFavorite,
        stickyNotes: incomingNotes,
        pageStrokes: incomingStrokes,
      };
      await saveStudyFileToStorage(newFile);
      await saveFileEditsToStorage(newFile.id, {
        fileId: newFile.id,
        pageStrokes: incomingStrokes,
        stickyNotes: incomingNotes,
        currentPage: newFile.currentPage,
        pageCount: newFile.pageCount,
        scale: newFile.scale,
        updatedAt: restoredTimestamp,
      });
      byNormName.set(normName, newFile);
      byId.set(newFile.id, newFile);
      restoredFileIds.push(newFile.id);
      filesRestored += 1;
      stickyNotesRestored += incomingNotes.length;
    }
  }

  // 2. Restore notes
  const currentNotes = isReplace ? [] : await getAllNotesFromStorage();
  const noteMap = new Map<string, NoteItem>();
  for (const n of currentNotes) noteMap.set(n.id, n);
  for (const n of backup.notes) {
    noteMap.set(n.id, n);
  }
  const mergedNotesList = Array.from(noteMap.values());
  await saveAllNotesToStorage(mergedNotesList);
  try {
    localStorage.setItem('study_workspace_notes', JSON.stringify(mergedNotesList));
  } catch {}

  // 3. Restore tasks
  const currentTasks = isReplace ? [] : getAllTasksFromStorage();
  const taskMap = new Map<string, StudyTask>();
  for (const t of currentTasks) taskMap.set(t.id, t);
  for (const t of backup.tasks) taskMap.set(t.id, t);
  saveAllTasksToStorage(Array.from(taskMap.values()));

  // 4. Restore sessions
  const currentSessions = isReplace
    ? []
    : readJsonLocalStorage<PomodoroSession[]>('study_workspace_sessions', []);
  const sessionMap = new Map<string, PomodoroSession>();
  for (const s of currentSessions) sessionMap.set(s.id, s);
  for (const s of backup.sessions) sessionMap.set(s.id, s);
  const mergedSessions = Array.from(sessionMap.values());
  try {
    localStorage.setItem('study_workspace_sessions', JSON.stringify(mergedSessions));
  } catch {}

  // 5. Restore categories, note folders, review records
  if (backup.categories) {
    const existingCats = isReplace
      ? []
      : readJsonLocalStorage<FileCategory[]>('study_file_categories', []);
    const catMap = new Map<string, FileCategory>();
    for (const c of existingCats) catMap.set(c.id, c);
    for (const c of backup.categories) catMap.set(c.id, c);
    try {
      localStorage.setItem('study_file_categories', JSON.stringify(Array.from(catMap.values())));
    } catch {}
  }

  if (backup.noteFolders) {
    const existingFolders = isReplace
      ? []
      : readJsonLocalStorage<NoteFolder[]>('study_note_folders', []);
    const folderMap = new Map<string, NoteFolder>();
    for (const f of existingFolders) folderMap.set(f.id, f);
    for (const f of backup.noteFolders) folderMap.set(f.id, f);
    try {
      localStorage.setItem('study_note_folders', JSON.stringify(Array.from(folderMap.values())));
    } catch {}
  }

  if (backup.reviewRecords) {
    const existingRecords = isReplace ? {} : loadStickyReviewRecords();
    saveStickyReviewRecords({ ...existingRecords, ...backup.reviewRecords });
  }

  // 6. Optional settings restore
  if (options.restoreSettings && backup.settings) {
    for (const [k, v] of Object.entries(backup.settings)) {
      if (typeof v === 'string') {
        try {
          localStorage.setItem(k, v);
        } catch {}
      }
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('study_workspace_data_restored', {
        detail: { restoredFileIds, mode: options.mode },
      })
    );
    window.dispatchEvent(
      new CustomEvent('study_files_updated', {
        detail: { restoredFileIds },
      })
    );
  }

  return {
    filesRestored,
    stickyNotesRestored,
    notesRestored: backup.notes.length,
    sessionsRestored: backup.sessions.length,
  };
}
