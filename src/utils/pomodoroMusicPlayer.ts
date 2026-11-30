import {
  AUDIO_PICKER_ACCEPT,
  LocalMusicTrackMeta,
  ShortcutFileHandle,
  deleteMusicShortcut,
  getAllMusicShortcutsMeta,
  isSupportedAudioFileName,
  resolveMusicShortcutFile,
  saveMusicShortcut,
  stripAudioExtension,
  toPlayableAudioBlob,
  updateMusicShortcutDuration,
} from './musicStorage';

export type MusicRepeatMode = 'all' | 'one';

export interface MusicPlayerSnapshot {
  tracks: LocalMusicTrackMeta[];
  currentTrackId: string | null;
  isPlaying: boolean;
  isLoadingLibrary: boolean;
  isAddingFiles: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  repeatMode: MusicRepeatMode;
  shuffle: boolean;
  errorMessage: string | null;
}

interface MusicPrefs {
  volume: number;
  repeatMode: MusicRepeatMode;
  shuffle: boolean;
  lastTrackId: string | null;
}

const PREFS_KEY = 'study_pomodoro_music_prefs';

function loadPrefs(): MusicPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { volume: 0.75, repeatMode: 'all', shuffle: false, lastTrackId: null };
    const parsed = JSON.parse(raw);
    return {
      volume: typeof parsed?.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.75,
      repeatMode: parsed?.repeatMode === 'one' ? 'one' : 'all',
      shuffle: Boolean(parsed?.shuffle),
      lastTrackId: typeof parsed?.lastTrackId === 'string' ? parsed.lastTrackId : null,
    };
  } catch {
    return { volume: 0.75, repeatMode: 'all', shuffle: false, lastTrackId: null };
  }
}

function savePrefs(prefs: MusicPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    if (typeof Audio === 'undefined') {
      resolve(0);
      return;
    }
    const url = URL.createObjectURL(toPlayableAudioBlob(file));
    const probe = new Audio();
    probe.preload = 'metadata';
    const cleanup = () => {
      probe.onloadedmetadata = null;
      probe.onerror = null;
      probe.src = '';
      URL.revokeObjectURL(url);
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(0);
    }, 2000);
    probe.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const d = Number.isFinite(probe.duration) ? probe.duration : 0;
      cleanup();
      resolve(d);
    };
    probe.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(0);
    };
    probe.src = url;
  });
}

type ShowOpenFilePickerFn = (options?: {
  multiple?: boolean;
  types?: Array<{
    description?: string;
    accept: Record<string, string[]>;
  }>;
}) => Promise<ShortcutFileHandle[]>;

class PomodoroMusicController {
  private audio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private loadedTrackId: string | null = null;
  // Keeps only live File references in RAM for the current session without copying bytes to storage
  private sessionFileRefs = new Map<string, File>();
  private listeners = new Set<() => void>();
  private initialized = false;
  private lastTimeEmit = 0;

  private state: MusicPlayerSnapshot;

  constructor() {
    const prefs = loadPrefs();
    this.state = {
      tracks: [],
      currentTrackId: prefs.lastTrackId,
      isPlaying: false,
      isLoadingLibrary: true,
      isAddingFiles: false,
      currentTime: 0,
      duration: 0,
      volume: prefs.volume,
      repeatMode: prefs.repeatMode,
      shuffle: prefs.shuffle,
      errorMessage: null,
    };
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (this.audio) return this.audio;

    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = this.state.volume;

    audio.addEventListener('timeupdate', () => {
      const now = Date.now();
      if (now - this.lastTimeEmit < 250) return;
      this.lastTimeEmit = now;
      if (Math.floor(audio.currentTime) !== Math.floor(this.state.currentTime)) {
        this.patchState({ currentTime: audio.currentTime || 0 });
      }
    });

    const syncDuration = () => {
      const d = Number.isFinite(audio.duration) ? audio.duration : 0;
      const trackId = this.loadedTrackId;
      if (d > 0 && trackId) {
        this.patchState({ duration: d });
        const existing = this.state.tracks.find((t) => t.id === trackId);
        if (existing && Math.abs((existing.duration || 0) - d) > 1) {
          const updatedTracks = this.state.tracks.map((t) =>
            t.id === trackId ? { ...t, duration: d } : t
          );
          this.patchState({ tracks: updatedTracks });
          void updateMusicShortcutDuration(trackId, d);
        }
      }
    };

    audio.addEventListener('loadedmetadata', syncDuration);
    audio.addEventListener('durationchange', syncDuration);

    audio.addEventListener('play', () => {
      this.patchState({ isPlaying: true, errorMessage: null });
    });

    audio.addEventListener('pause', () => {
      this.patchState({ isPlaying: false });
    });

    audio.addEventListener('ended', () => {
      if (this.state.repeatMode === 'one') {
        audio.currentTime = 0;
        void audio.play().catch(() => {});
      } else {
        void this.playNext(true);
      }
    });

    audio.addEventListener('error', () => {
      this.patchState({
        isPlaying: false,
        errorMessage: 'فایل صوتی قابل پخش نیست یا از مسیر اصلی جابه‌جا شده است.',
      });
    });

    this.audio = audio;
    return audio;
  }

  private revokeUrl(): void {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    this.loadedTrackId = null;
  }

  private patchState(partial: Partial<MusicPlayerSnapshot>): void {
    this.state = { ...this.state, ...partial };
    this.listeners.forEach((l) => l());
  }

  private persistPrefs(): void {
    savePrefs({
      volume: this.state.volume,
      repeatMode: this.state.repeatMode,
      shuffle: this.state.shuffle,
      lastTrackId: this.state.currentTrackId,
    });
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    if (!this.initialized) {
      void this.init();
    }
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): MusicPlayerSnapshot => this.state;

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    const tracks = await getAllMusicShortcutsMeta();
    const hasCurrent =
      this.state.currentTrackId && tracks.some((t) => t.id === this.state.currentTrackId);
    const nextTrackId = hasCurrent ? this.state.currentTrackId : tracks[0]?.id ?? null;
    const nextTrack = tracks.find((t) => t.id === nextTrackId);
    this.patchState({
      tracks,
      currentTrackId: nextTrackId,
      duration: nextTrack?.duration || 0,
      isLoadingLibrary: false,
    });
    this.persistPrefs();
  }

  hasSessionRef(id: string): boolean {
    return this.sessionFileRefs.has(id);
  }

  /**
   * Picks audio shortcuts directly via File System Access API (zero copy, persistent disk handle).
   * Returns 'unsupported' if blocked by iframe/browser so UI can trigger file-input fallback.
   */
  async pickShortcutsViaNativePicker(): Promise<'picked' | 'cancelled' | 'unsupported'> {
    const picker = (window as unknown as { showOpenFilePicker?: ShowOpenFilePickerFn })
      .showOpenFilePicker;
    if (typeof picker !== 'function') {
      return 'unsupported';
    }

    try {
      const handles = await picker({
        multiple: true,
        types: [
          {
            description: 'Audio Files',
            accept: AUDIO_PICKER_ACCEPT,
          },
        ],
      });
      if (!handles || handles.length === 0) return 'cancelled';

      const entries: Array<{ file: File; handle: ShortcutFileHandle }> = [];
      for (const handle of handles) {
        try {
          const file = await handle.getFile();
          entries.push({ file, handle });
        } catch {}
      }
      await this.addShortcutEntries(entries);
      return 'picked';
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'AbortError') return 'cancelled';
      // Cross-origin iframe or restricted context -> let caller fall back seamlessly
      return 'unsupported';
    }
  }

  async addFromDataTransfer(dataTransfer: DataTransfer): Promise<void> {
    const entries: Array<{ file: File; handle?: ShortcutFileHandle }> = [];
    const items = Array.from(dataTransfer.items || []);

    if (items.length > 0) {
      for (const item of items) {
        if (item.kind !== 'file') continue;
        const handleGetter = (
          item as DataTransferItem & {
            getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
          }
        ).getAsFileSystemHandle;

        if (typeof handleGetter === 'function') {
          try {
            const fsHandle = await handleGetter.call(item);
            if (fsHandle && fsHandle.kind === 'file') {
              const fileHandle = fsHandle as ShortcutFileHandle;
              const file = await fileHandle.getFile();
              entries.push({ file, handle: fileHandle });
              continue;
            }
          } catch {}
        }

        const fallbackFile = item.getAsFile();
        if (fallbackFile) {
          entries.push({ file: fallbackFile });
        }
      }
    } else if (dataTransfer.files?.length) {
      for (const f of Array.from(dataTransfer.files)) {
        entries.push({ file: f });
      }
    }

    await this.addShortcutEntries(entries);
  }

  async addFilesFallback(files: FileList | File[]): Promise<void> {
    const entries = Array.from(files || []).map((file) => ({ file }));
    await this.addShortcutEntries(entries);
  }

  private async addShortcutEntries(
    entries: Array<{ file: File; handle?: ShortcutFileHandle }>
  ): Promise<void> {
    if (entries.length === 0) return;
    this.patchState({ isAddingFiles: true, errorMessage: null });

    const existingByName = new Map(
      this.state.tracks.map((t) => [t.fileName.toLowerCase(), t])
    );
    const updatedList = [...this.state.tracks];
    let firstAddedId: string | null = null;
    let addedOrLinkedCount = 0;

    for (const { file, handle } of entries) {
      if (!isSupportedAudioFileName(file.name, file.type)) continue;
      addedOrLinkedCount += 1;

      const lower = file.name.toLowerCase();
      const existing = existingByName.get(lower);

      // Re-link an existing shortcut smoothly if the user selects the same filename again
      if (existing) {
        this.sessionFileRefs.set(existing.id, file);
        if (handle) {
          const savedWithHandle = await saveMusicShortcut(
            {
              id: existing.id,
              name: existing.name,
              fileName: existing.fileName,
              duration: existing.duration,
              addedAt: existing.addedAt,
            },
            handle
          );
          const idx = updatedList.findIndex((t) => t.id === existing.id);
          if (idx >= 0) {
            updatedList[idx] = { ...existing, hasHandle: savedWithHandle };
          }
        }
        if (!firstAddedId) firstAddedId = existing.id;
        continue;
      }

      const duration = await readAudioDuration(file);
      const id = `shortcut_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const baseMeta = {
        id,
        name: stripAudioExtension(file.name),
        fileName: file.name,
        duration,
        addedAt: new Date().toISOString(),
      };

      const savedHandle = await saveMusicShortcut(baseMeta, handle);
      this.sessionFileRefs.set(id, file);

      const trackMeta: LocalMusicTrackMeta = {
        ...baseMeta,
        hasHandle: savedHandle,
      };
      updatedList.push(trackMeta);
      existingByName.set(lower, trackMeta);
      if (!firstAddedId) firstAddedId = id;
    }

    const nextTrackId = this.state.currentTrackId || firstAddedId || null;
    const activeMeta = updatedList.find((t) => t.id === nextTrackId);

    this.patchState({
      tracks: updatedList,
      currentTrackId: nextTrackId,
      duration: this.loadedTrackId === nextTrackId ? this.state.duration : activeMeta?.duration || 0,
      isAddingFiles: false,
      errorMessage:
        addedOrLinkedCount === 0
          ? 'فرمت فایل انتخاب‌شده پشتیبانی نشد یا فایل صوتی معتبری نبود.'
          : null,
    });
    this.persistPrefs();
  }

  async playTrack(id: string, isUserGesture: boolean = true): Promise<void> {
    const track = this.state.tracks.find((t) => t.id === id);
    if (!track) return;

    const audio = this.ensureAudio();
    if (!audio) return;

    if (this.loadedTrackId === id && this.activeObjectUrl) {
      this.patchState({ currentTrackId: id, errorMessage: null });
      this.persistPrefs();
      if (audio.paused) {
        await audio.play().catch(() => {
          this.patchState({ isPlaying: false });
        });
      }
      return;
    }

    let file: File | null = this.sessionFileRefs.get(id) || null;
    if (!file) {
      const resolved = await resolveMusicShortcutFile(id, isUserGesture);
      if (!resolved.file) {
        const msg =
          resolved.reason === 'denied'
            ? 'برای پخش این شورتکات، اجازه خواندن فایل را تایید کنید یا دوباره انتخابش کنید.'
            : resolved.reason === 'no-handle'
            ? 'این مرورگر اجازه دسترسی خودکار بعد از بسته شدن صفحه را نداده است؛ برای پخش، آهنگ را دوباره انتخاب کنید تا متصل شود.'
            : 'فایل اصلی در مسیر قبلی سیستم پیدا نشد؛ آن را دوباره اضافه کنید.';
        this.patchState({
          currentTrackId: id,
          isPlaying: false,
          errorMessage: msg,
        });
        this.persistPrefs();
        return;
      }
      file = resolved.file;
      this.sessionFileRefs.set(id, file);
    }

    audio.pause();
    this.revokeUrl();

    const objectUrl = URL.createObjectURL(toPlayableAudioBlob(file));
    this.activeObjectUrl = objectUrl;
    this.loadedTrackId = id;
    audio.src = objectUrl;
    audio.currentTime = 0;
    audio.volume = this.state.volume;

    this.patchState({
      currentTrackId: id,
      currentTime: 0,
      duration: track.duration || 0,
      errorMessage: null,
    });
    this.persistPrefs();

    try {
      await audio.play();
    } catch {
      this.patchState({ isPlaying: false });
    }
  }

  async togglePlay(): Promise<void> {
    if (this.state.tracks.length === 0) return;

    const targetId = this.state.currentTrackId || this.state.tracks[0]?.id;
    if (!targetId) return;

    const audio = this.ensureAudio();
    if (!audio) return;

    if (this.loadedTrackId !== targetId || !this.activeObjectUrl) {
      await this.playTrack(targetId, true);
      return;
    }

    if (audio.paused) {
      await audio.play().catch(() => {
        this.patchState({ isPlaying: false });
      });
    } else {
      audio.pause();
    }
  }

  async playNext(autoAdvance: boolean = false): Promise<void> {
    const list = this.state.tracks;
    if (list.length === 0) return;

    if (list.length === 1) {
      if (autoAdvance && this.audio) {
        this.audio.currentTime = 0;
        await this.audio.play().catch(() => {});
      }
      return;
    }

    const currentIdx = list.findIndex((t) => t.id === this.state.currentTrackId);
    let nextIdx = currentIdx >= 0 ? (currentIdx + 1) % list.length : 0;

    if (this.state.shuffle && list.length > 1) {
      let randIdx = Math.floor(Math.random() * list.length);
      if (randIdx === currentIdx) {
        randIdx = (currentIdx + 1) % list.length;
      }
      nextIdx = randIdx;
    }

    await this.playTrack(list[nextIdx].id, !autoAdvance);
  }

  async playPrev(): Promise<void> {
    const list = this.state.tracks;
    if (list.length === 0) return;

    if (this.audio && this.audio.currentTime > 4) {
      this.audio.currentTime = 0;
      this.patchState({ currentTime: 0 });
      return;
    }

    const currentIdx = list.findIndex((t) => t.id === this.state.currentTrackId);
    const prevIdx = currentIdx > 0 ? currentIdx - 1 : list.length - 1;
    await this.playTrack(list[prevIdx].id, true);
  }

  seekTo(seconds: number): void {
    const audio = this.audio;
    const maxD = this.state.duration || 0;
    const clamped = Math.max(0, Math.min(maxD, seconds));
    if (audio && this.loadedTrackId) {
      audio.currentTime = clamped;
    }
    this.patchState({ currentTime: clamped });
  }

  setVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    if (this.audio) {
      this.audio.volume = clamped;
    }
    this.patchState({ volume: clamped });
    this.persistPrefs();
  }

  toggleRepeatMode(): void {
    const next: MusicRepeatMode = this.state.repeatMode === 'all' ? 'one' : 'all';
    this.patchState({ repeatMode: next });
    this.persistPrefs();
  }

  toggleShuffle(): void {
    this.patchState({ shuffle: !this.state.shuffle });
    this.persistPrefs();
  }

  async removeTrack(id: string): Promise<void> {
    const wasCurrent = this.state.currentTrackId === id;
    const wasPlaying = wasCurrent && this.state.isPlaying;

    if (wasCurrent && this.audio) {
      this.audio.pause();
      this.audio.src = '';
      this.revokeUrl();
    }

    this.sessionFileRefs.delete(id);
    await deleteMusicShortcut(id);

    const remaining = this.state.tracks.filter((t) => t.id !== id);
    const nextTrack = wasCurrent
      ? remaining[0] ?? null
      : remaining.find((t) => t.id === this.state.currentTrackId) ?? null;

    this.patchState({
      tracks: remaining,
      currentTrackId: nextTrack?.id ?? null,
      isPlaying: false,
      currentTime: wasCurrent ? 0 : this.state.currentTime,
      duration: wasCurrent ? nextTrack?.duration || 0 : this.state.duration,
      errorMessage: null,
    });
    this.persistPrefs();

    if (wasPlaying && nextTrack) {
      await this.playTrack(nextTrack.id, true);
    }
  }
}

export const pomodoroMusicPlayer = new PomodoroMusicController();
