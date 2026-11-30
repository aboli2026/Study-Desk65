import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  ActiveStudyTarget,
  ActiveTab,
  NoteItem,
  PomodoroSession,
  StudyFile,
  PomodoroMode,
  StudySessionType,
  PomodoroSettings,
  EyeComfortSettings,
  ToolShortcuts,
  PerformanceSettings,
  DEFAULT_PERFORMANCE_SETTINGS,
  StickyNoteItem,
  toEnglishDigits,
} from './types';
import { Navigation } from './components/Navigation';
import { OpenFileView } from './components/OpenFileView';
import { LibraryView } from './components/LibraryView';
import { NotesView } from './components/NotesView';
import { PomodoroView } from './components/PomodoroView';
import { AnalyticsView } from './components/AnalyticsView';
import { ReviewPlanTab } from './components/ReviewPlanTab';
import { SettingsView } from './components/SettingsView';
import {
  PomodoroNotificationToast,
  PomodoroNotificationData,
} from './components/PomodoroNotificationToast';
import {
  getAllStudyFiles,
  saveStudyFileToStorage,
  deleteStudyFileFromStorage,
  getAllNotesFromStorage,
  saveAllNotesToStorage,
  getFileEditsFromStorage,
  saveFileEditsToStorage,
  mergeStickyNotes,
  mergePageStrokes,
  requestPersistentStorage,
  normalizeFileName,
} from './utils/fileStorage';
import {
  playMinimalPomodoroSound,
  sendBrowserNotification,
} from './utils/pomodoroAudio';
import { extractWorkspaceDataFromPdf } from './utils/exportPdf';
import { inspectBackupFile, restoreFullWorkspaceBackup } from './utils/backupService';
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_STORAGE_KEY,
  sanitizeShortcuts,
} from './utils/shortcuts';
import { APP_TOAST_EVENT, AppToastDetail, showAppToast } from './utils/appToast';

const STORAGE_KEYS = {
  NOTES: 'study_workspace_notes',
  SESSIONS: 'study_workspace_sessions',
  POMODORO_SETTINGS: 'pomodoro_settings',
};

const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = {
  focusDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  roundsBeforeLongBreak: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
  soundType: 'crystal',
  soundVolume: 0.65,
  browserNotifications: true,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('open-file');
  const [currentFile, setCurrentFile] = useState<StudyFile | null>(null);
  const currentFileRef = useRef<StudyFile | null>(null);
  useEffect(() => {
    currentFileRef.current = currentFile;
  }, [currentFile]);
  const [studyFiles, setStudyFiles] = useState<StudyFile[]>([]);
  const [appToast, setAppToast] = useState<(AppToastDetail & { id: number }) | null>(null);

  useEffect(() => {
    let dismissTimer: number | null = null;
    const handleToast = (e: Event) => {
      const detail = (e as CustomEvent<AppToastDetail>).detail;
      if (!detail?.message) return;
      if (dismissTimer) window.clearTimeout(dismissTimer);
      setAppToast({
        id: Date.now(),
        message: detail.message,
        variant: detail.variant || 'info',
      });
      dismissTimer = window.setTimeout(() => {
        setAppToast(null);
      }, 4200);
    };
    window.addEventListener(APP_TOAST_EVENT, handleToast);
    return () => {
      window.removeEventListener(APP_TOAST_EVENT, handleToast);
      if (dismissTimer) window.clearTimeout(dismissTimer);
    };
  }, []);

  // Eye Comfort Settings state for whole app
  const [eyeComfortSettings, setEyeComfortSettings] = useState<EyeComfortSettings>(() => {
    try {
      const saved = localStorage.getItem('study_eye_comfort_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...parsed,
          colorMode: parsed.colorMode === 'yellow' || parsed.colorMode === 'dark-gray' ? parsed.colorMode : 'normal',
          brightness: Math.min(100, Math.max(30, parsed.brightness ?? 100)),
        };
      }
    } catch {}
    return {
      brightness: 100,
      colorMode: 'normal',
      warmth: 50,
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem('study_eye_comfort_settings', JSON.stringify(eyeComfortSettings));
    } catch {}
  }, [eyeComfortSettings]);

  // Tool Shortcuts state
  const [shortcuts, setShortcuts] = useState<ToolShortcuts>(() => {
    try {
      const saved = localStorage.getItem(SHORTCUT_STORAGE_KEY);
      if (saved) return sanitizeShortcuts(JSON.parse(saved));
    } catch {}
    return DEFAULT_SHORTCUTS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(SHORTCUT_STORAGE_KEY, JSON.stringify(shortcuts));
    } catch {}
  }, [shortcuts]);

  // Performance Settings for Budget / Economic Systems
  const [performanceSettings, setPerformanceSettings] = useState<PerformanceSettings>(() => {
    try {
      const saved = localStorage.getItem('study_performance_settings');
      if (saved) return { ...DEFAULT_PERFORMANCE_SETTINGS, ...JSON.parse(saved) };
    } catch {}
    return DEFAULT_PERFORMANCE_SETTINGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('study_performance_settings', JSON.stringify(performanceSettings));
    } catch {}
    if (typeof document !== 'undefined') {
      const isLightweight = Boolean(performanceSettings.ecoMode || performanceSettings.reduceAnimations);
      if (isLightweight) {
        document.documentElement.setAttribute('data-eco-mode', 'true');
        document.documentElement.classList.add('eco-mode');
      } else {
        document.documentElement.removeAttribute('data-eco-mode');
        document.documentElement.classList.remove('eco-mode');
      }
    }
  }, [performanceSettings]);

  // Sync Dark Mode class on <html> from localStorage
  useEffect(() => {
    const syncDarkMode = () => {
      if (typeof document === 'undefined') return;
      try {
        const isDark = localStorage.getItem('study_dark_mode') === 'true';
        document.documentElement.classList.toggle('dark', isDark);
      } catch {}
    };
    syncDarkMode();
    window.addEventListener('study_dark_mode_changed', syncDarkMode);
    window.addEventListener('storage', syncDarkMode);
    return () => {
      window.removeEventListener('study_dark_mode_changed', syncDarkMode);
      window.removeEventListener('storage', syncDarkMode);
    };
  }, []);

  // Refresh study files from IndexedDB
  const refreshStudyFiles = useCallback(async () => {
    const files = await getAllStudyFiles();
    setStudyFiles(files);
    return files;
  }, []);

  // Load study files once on mount, and refresh only when returning from reading an open file
  // (all mutations inside views already emit 'study_files_updated')
  const prevTabRef = useRef<ActiveTab>(activeTab);
  const prevHadFileRef = useRef<boolean>(Boolean(currentFile));
  useEffect(() => {
    refreshStudyFiles();
  }, [refreshStudyFiles]);

  useEffect(() => {
    const wasReadingFile = prevTabRef.current === 'open-file' && activeTab !== 'open-file';
    const justClosedFile = prevHadFileRef.current && !currentFile;
    prevTabRef.current = activeTab;
    prevHadFileRef.current = Boolean(currentFile);
    if (wasReadingFile || justClosedFile) {
      refreshStudyFiles();
    }
  }, [activeTab, currentFile, refreshStudyFiles]);

  // Request persistent storage & keep studyFiles synchronized across views
  useEffect(() => {
    requestPersistentStorage();
    const handleFilesUpdated = () => {
      refreshStudyFiles();
    };
    window.addEventListener('study_files_updated', handleFilesUpdated);
    return () => {
      window.removeEventListener('study_files_updated', handleFilesUpdated);
    };
  }, [refreshStudyFiles]);

  // Load notes from localStorage as initial state, then hydrate from IndexedDB
  const [notes, setNotes] = useState<NoteItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.NOTES);
      if (saved) return JSON.parse(saved);
    } catch {
      // Fallback
    }
    return [
      {
        id: '1',
        title: 'نکات فصل اول - مقدمه',
        content: 'تعاریف پایه و مفاهیم اصلی بررسی شد. برای جلسه بعدی مثال‌های صفحه 12 مرور شود.',
        createdAt: '1403/07/15',
        updatedAt: '1403/07/15',
      },
    ];
  });

  // Hydrate notes from IndexedDB on startup (with automatic migration from localStorage)
  useEffect(() => {
    let isCancelled = false;
    const loadNotes = async () => {
      try {
        const idbNotes = await getAllNotesFromStorage();
        if (isCancelled) return;
        if (idbNotes && idbNotes.length > 0) {
          setNotes(idbNotes);
        } else {
          // If IndexedDB is empty, check and migrate from localStorage
          const localStr = localStorage.getItem(STORAGE_KEYS.NOTES);
          if (localStr) {
            try {
              const parsed = JSON.parse(localStr);
              if (Array.isArray(parsed) && parsed.length > 0) {
                setNotes(parsed);
                await saveAllNotesToStorage(parsed);
              }
            } catch (e) {
              console.warn('Failed to parse local notes for migration:', e);
            }
          }
        }
      } catch (err) {
        console.warn('Failed to initialize notes from IndexedDB:', err);
      }
    };
    loadNotes();
    return () => {
      isCancelled = true;
    };
  }, []);

  // Load sessions from localStorage
  const [sessions, setSessions] = useState<PomodoroSession[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SESSIONS);
      if (saved) return JSON.parse(saved);
    } catch {
      // Fallback
    }
    return [];
  });

  // Debounced save of notes to IndexedDB & localStorage (avoids blocking typing with synchronous JSON.stringify)
  const notesRef = useRef<NoteItem[]>(notes);
  notesRef.current = notes;
  const didMountNotesRef = useRef(false);

  useEffect(() => {
    if (!didMountNotesRef.current) {
      didMountNotesRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      saveAllNotesToStorage(notesRef.current);
      try {
        localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notesRef.current));
      } catch {
        // Ignored: If notes exceed 5MB quota (e.g. lots of images), IndexedDB holds all data safely!
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [notes]);

  useEffect(() => {
    const flushNotes = () => {
      try {
        localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notesRef.current));
      } catch {}
    };
    window.addEventListener('beforeunload', flushNotes);
    window.addEventListener('pagehide', flushNotes);
    return () => {
      window.removeEventListener('beforeunload', flushNotes);
      window.removeEventListener('pagehide', flushNotes);
    };
  }, []);

  // Save sessions to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
    } catch {
      // Storage error
    }
  }, [sessions]);

  // Refresh all workspace data (files, notes, sessions, settings) after backup restoration
  const handleRefreshAllData = useCallback(async () => {
    const files = await refreshStudyFiles();
    setCurrentFile((prev) => {
      if (!prev) return prev;
      const matched =
        files.find((f) => f.id === prev.id) ||
        files.find((f) => normalizeFileName(f.name) === normalizeFileName(prev.name));
      return matched ? { ...matched, fileHandle: matched.fileHandle || prev.fileHandle } : null;
    });
    try {
      const loadedNotes = await getAllNotesFromStorage();
      if (loadedNotes && loadedNotes.length > 0) {
        setNotes(loadedNotes);
      } else {
        const rawNotes = localStorage.getItem(STORAGE_KEYS.NOTES);
        if (rawNotes) setNotes(JSON.parse(rawNotes));
      }
    } catch {
      try {
        const rawNotes = localStorage.getItem(STORAGE_KEYS.NOTES);
        if (rawNotes) setNotes(JSON.parse(rawNotes));
      } catch {}
    }
    try {
      const rawSessions = localStorage.getItem(STORAGE_KEYS.SESSIONS);
      if (rawSessions) setSessions(JSON.parse(rawSessions));
    } catch {}
    try {
      const rawComfort = localStorage.getItem('study_eye_comfort_settings');
      if (rawComfort) {
        const parsed = JSON.parse(rawComfort);
        setEyeComfortSettings({
          ...parsed,
          colorMode: parsed.colorMode === 'yellow' || parsed.colorMode === 'dark-gray' ? parsed.colorMode : 'normal',
        });
      }
    } catch {}
    try {
      const rawShortcuts = localStorage.getItem(SHORTCUT_STORAGE_KEY);
      if (rawShortcuts) setShortcuts(sanitizeShortcuts(JSON.parse(rawShortcuts)));
    } catch {}
    try {
      const rawPomodoro = localStorage.getItem('pomodoro_settings');
      if (rawPomodoro) setPomodoroSettings(JSON.parse(rawPomodoro));
    } catch {}
  }, [refreshStudyFiles]);

  // Listen to backup restored custom event to reload state instantly
  useEffect(() => {
    const handleRestoreEvent = () => {
      handleRefreshAllData();
    };
    window.addEventListener('study_workspace_data_restored', handleRestoreEvent);
    return () => {
      window.removeEventListener('study_workspace_data_restored', handleRestoreEvent);
    };
  }, [handleRefreshAllData]);

  // Notes handlers
  const handleAddNote = useCallback((newNoteData: Omit<NoteItem, 'id' | 'createdAt' | 'updatedAt'>) => {
    const nowIso = new Date().toISOString();
    const newNote: NoteItem = {
      ...newNoteData,
      id: Date.now().toString(),
      title: newNoteData.title,
      content: newNoteData.content,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setNotes((prev) => [newNote, ...prev]);
  }, []);

  const handleUpdateNote = useCallback((id: string, title: string, content: string, extra?: Partial<NoteItem>) => {
    const nowIso = new Date().toISOString();
    setNotes((prev) =>
      prev.map((note) =>
        note.id === id ? { ...note, ...extra, title, content, updatedAt: nowIso } : note
      )
    );
  }, []);

  const handleDeleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((note) => note.id !== id));
  }, []);

  // Pomodoro Global State & Settings
  const [pomodoroSettings, setPomodoroSettings] = useState<PomodoroSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.POMODORO_SETTINGS);
      if (saved) return { ...DEFAULT_POMODORO_SETTINGS, ...JSON.parse(saved) };
    } catch {}
    return DEFAULT_POMODORO_SETTINGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.POMODORO_SETTINGS, JSON.stringify(pomodoroSettings));
    } catch {}
  }, [pomodoroSettings]);

  const [pomodoroMode, setPomodoroMode] = useState<PomodoroMode>('focus');
  const [pomodoroTimeLeft, setPomodoroTimeLeft] = useState<number>(
    () => pomodoroSettings.focusDuration * 60
  );
  const [pomodoroIsRunning, setPomodoroIsRunning] = useState<boolean>(false);
  const [pomodoroCompletedCount, setPomodoroCompletedCount] = useState<number>(0);
  const [pomodoroNotification, setPomodoroNotification] = useState<PomodoroNotificationData | null>(
    null
  );

  // Active Pomodoro session tracking state & refs
  const activeSessionIdRef = useRef<string | null>(null);
  const activeSessionStartRef = useRef<number | null>(null);
  const sessionElapsedSecondsRef = useRef<number>(0);
  const lastTickTimestampRef = useRef<number>(Date.now());
  const [sessionElapsedSeconds, setSessionElapsedSeconds] = useState<number>(0);

  // Active Background (Open File & App Activity) session tracking state & refs
  const bgSessionIdRef = useRef<string | null>(null);
  const bgSessionStartRef = useRef<number | null>(null);
  const bgElapsedSecondsRef = useRef<number>(0);
  const bgLastSavedMinutesRef = useRef<number>(0);
  const bgLastTickTimestampRef = useRef<number>(Date.now());
  const lastUserActivityTimestampRef = useRef<number>(Date.now());
  const isDocumentVisibleRef = useRef<boolean>(
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true
  );

  // Track user presence and visibility to avoid logging time when computer is abandoned
  useEffect(() => {
    const handleUserActivity = () => {
      lastUserActivityTimestampRef.current = Date.now();
    };
    const handleVisibilityChange = () => {
      isDocumentVisibleRef.current = document.visibilityState === 'visible';
      if (document.visibilityState === 'visible') {
        lastUserActivityTimestampRef.current = Date.now();
        bgLastTickTimestampRef.current = Date.now();
      }
    };

    window.addEventListener('mousemove', handleUserActivity, { passive: true });
    window.addEventListener('keydown', handleUserActivity, { passive: true });
    window.addEventListener('pointerdown', handleUserActivity, { passive: true });
    window.addEventListener('touchstart', handleUserActivity, { passive: true });
    window.addEventListener('wheel', handleUserActivity, { passive: true });
    window.addEventListener('scroll', handleUserActivity, { passive: true, capture: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('mousemove', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      window.removeEventListener('pointerdown', handleUserActivity);
      window.removeEventListener('touchstart', handleUserActivity);
      window.removeEventListener('wheel', handleUserActivity);
      window.removeEventListener('scroll', handleUserActivity, { capture: true });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const [notesStudyTarget, setNotesStudyTarget] = useState<ActiveStudyTarget | null>(null);
  const [reviewStudyTarget, setReviewStudyTarget] = useState<ActiveStudyTarget | null>(null);
  const [openFileOverlayTarget, setOpenFileOverlayTarget] = useState<ActiveStudyTarget | null>(null);

  const isPomodoroBreakRunning = pomodoroIsRunning && pomodoroMode !== 'focus';

  const isBgStudyDurationValid = (
    kind: ActiveStudyTarget['kind'],
    elapsedSecs: number,
    mins: number
  ): boolean => {
    if (kind === 'note' || kind === 'sticky') {
      return elapsedSecs >= 5 * 60 && mins >= 5;
    }
    return elapsedSecs > 5 * 60 && mins > 5;
  };

  const activeStudyTarget: ActiveStudyTarget | null =
    activeTab === 'open-file' && currentFile
      ? openFileOverlayTarget ?? {
          key: `file:${currentFile.id}`,
          kind: 'file',
          title: currentFile.name,
          fileName: currentFile.name,
        }
      : activeTab === 'notes' && notesStudyTarget
        ? notesStudyTarget
        : activeTab === 'review-plan' && reviewStudyTarget
          ? reviewStudyTarget
          : null;

  const activeStudyTargetRef = useRef<ActiveStudyTarget | null>(activeStudyTarget);
  const prevStudyTargetRef = useRef<ActiveStudyTarget | null>(activeStudyTarget);
  useEffect(() => {
    activeStudyTargetRef.current = activeStudyTarget;
  }, [activeStudyTarget]);

  // Reset active background study session when switching/closing file, note card, or sticky note
  // (finalize valid sessions, and carry over <5m progress across same-kind note/sticky transitions)
  useEffect(() => {
    const prevTarget = prevStudyTargetRef.current;
    if (prevTarget?.key !== activeStudyTarget?.key) {
      const elapsedSecs = bgElapsedSecondsRef.current;
      const roundedMins = Math.round(elapsedSecs / 60);

      const shouldCarryOverSubThreshold =
        Boolean(prevTarget) &&
        Boolean(activeStudyTarget) &&
        prevTarget!.kind === activeStudyTarget!.kind &&
        (prevTarget!.kind === 'note' || prevTarget!.kind === 'sticky') &&
        elapsedSecs > 0 &&
        elapsedSecs < 5 * 60 &&
        bgLastSavedMinutesRef.current === 0;

      if (shouldCarryOverSubThreshold) {
        prevStudyTargetRef.current = activeStudyTarget;
        return;
      }

      if (
        prevTarget &&
        bgSessionIdRef.current &&
        isBgStudyDurationValid(prevTarget.kind, elapsedSecs, roundedMins) &&
        roundedMins > bgLastSavedMinutesRef.current
      ) {
        const finalId = bgSessionIdRef.current;
        const startTime = bgSessionStartRef.current || Date.now() - elapsedSecs * 1000;
        const sessionType: StudySessionType =
          prevTarget.kind === 'file'
            ? 'file-study'
            : prevTarget.kind === 'note'
              ? 'note-study'
              : 'sticky-study';
        const fileName = prevTarget.fileName || prevTarget.title;
        const dateObj = new Date(startTime);

        setSessions((prev) => {
          const idx = prev.findIndex((s) => s.id === finalId);
          if (idx >= 0) {
            const updated = [...prev];
            updated[idx] = {
              ...updated[idx],
              durationMinutes: roundedMins,
              type: sessionType,
              fileName: fileName || updated[idx].fileName,
              source: prevTarget.kind,
            };
            return updated;
          }
          return [
            {
              id: finalId,
              type: sessionType,
              durationMinutes: roundedMins,
              timestamp: dateObj.toISOString(),
              date: toEnglishDigits(dateObj.toLocaleDateString('fa-IR-u-nu-latn')),
              createdAt: startTime,
              fileName,
              source: prevTarget.kind,
            },
            ...prev,
          ];
        });
      }

      bgSessionIdRef.current = null;
      bgSessionStartRef.current = null;
      bgElapsedSecondsRef.current = 0;
      bgLastSavedMinutesRef.current = 0;
      prevStudyTargetRef.current = activeStudyTarget;
    }
  }, [activeStudyTarget]);

  // Background Study Ticker: Records when an open file, note card, or sticky note is active
  // (including during Pomodoro focus mode, pausing only on Pomodoro breaks).
  // Persists >= 5 minutes for note/sticky review and > 5 minutes for PDF/file study.
  useEffect(() => {
    // If Pomodoro break is active or no study material is open, do not track
    if (isPomodoroBreakRunning || !activeStudyTarget) {
      if (isPomodoroBreakRunning && bgElapsedSecondsRef.current >= 60) {
        bgSessionIdRef.current = null;
        bgSessionStartRef.current = null;
        bgElapsedSecondsRef.current = 0;
        bgLastSavedMinutesRef.current = 0;
      }
      return;
    }

    bgLastTickTimestampRef.current = Date.now();

    const interval = setInterval(() => {
      const now = Date.now();
      const deltaSeconds = Math.max(
        1,
        Math.min(10, Math.round((now - bgLastTickTimestampRef.current) / 1000))
      );
      bgLastTickTimestampRef.current = now;

      // Pause tracking if page is hidden or user has been idle for more than 20 minutes
      const isVisible = isDocumentVisibleRef.current;
      const isIdle = now - lastUserActivityTimestampRef.current > 20 * 60 * 1000;
      const target = activeStudyTargetRef.current;
      if (!isVisible || isIdle || !target) {
        return;
      }

      if (!bgSessionIdRef.current) {
        bgSessionIdRef.current = `study-${Date.now()}`;
        bgSessionStartRef.current = now;
        bgElapsedSecondsRef.current = 0;
        bgLastSavedMinutesRef.current = 0;
      }

      bgElapsedSecondsRef.current += deltaSeconds;

      const currentElapsed = bgElapsedSecondsRef.current;
      const minutes = Math.floor(currentElapsed / 60);

      // Persist >= 5 minutes for note/sticky review and strictly > 5 minutes for file study
      if (
        isBgStudyDurationValid(target.kind, currentElapsed, minutes) &&
        minutes !== bgLastSavedMinutesRef.current
      ) {
        bgLastSavedMinutesRef.current = minutes;
        const currentId = bgSessionIdRef.current;
        const startTime = bgSessionStartRef.current || now;
        const sessionType: StudySessionType =
          target.kind === 'file'
            ? 'file-study'
            : target.kind === 'note'
              ? 'note-study'
              : 'sticky-study';
        const fileName = target.fileName || target.title;

        setSessions((prev) => {
          const idx = prev.findIndex((s) => s.id === currentId);
          const dateObj = new Date(startTime);
          if (idx >= 0) {
            const updated = [...prev];
            updated[idx] = {
              ...updated[idx],
              durationMinutes: minutes,
              type: sessionType,
              fileName: fileName || updated[idx].fileName,
              source: target.kind,
            };
            return updated;
          }
          const newSession: PomodoroSession = {
            id: currentId,
            type: sessionType,
            durationMinutes: minutes,
            timestamp: dateObj.toISOString(),
            date: toEnglishDigits(dateObj.toLocaleDateString('fa-IR-u-nu-latn')),
            createdAt: startTime,
            fileName,
            source: target.kind,
          };
          return [newSession, ...prev];
        });
      }
    }, 1000);

    return () => {
      clearInterval(interval);
    };
  }, [isPomodoroBreakRunning, activeStudyTarget?.key]);

  // Store per-mode timer state so switching between sessions NEVER wipes or resets progress!
  const modeTimersRef = useRef<
    Record<
      PomodoroMode,
      {
        timeLeft: number;
        elapsedSeconds: number;
        sessionId: string | null;
        startTimestamp: number | null;
      }
    >
  >({
    focus: {
      timeLeft: pomodoroSettings.focusDuration * 60,
      elapsedSeconds: 0,
      sessionId: null,
      startTimestamp: null,
    },
    'short-break': {
      timeLeft: pomodoroSettings.shortBreakDuration * 60,
      elapsedSeconds: 0,
      sessionId: null,
      startTimestamp: null,
    },
    'long-break': {
      timeLeft: pomodoroSettings.longBreakDuration * 60,
      elapsedSeconds: 0,
      sessionId: null,
      startTimestamp: null,
    },
  });

  // Record or update active Pomodoro session in real time
  const recordOrUpdateSession = useCallback(
    (mode: PomodoroMode, durationMins: number, finalize: boolean = false) => {
      if (durationMins < 1) return;

      const now = new Date();
      const currentId = activeSessionIdRef.current;
      const startTime = activeSessionStartRef.current ? new Date(activeSessionStartRef.current) : now;

      const activeFile = currentFileRef.current;
      const fileName = activeFile?.name;

      setSessions((prev) => {
        if (currentId) {
          const index = prev.findIndex((s) => s.id === currentId);
          if (index >= 0) {
            const updated = [...prev];
            updated[index] = {
              ...updated[index],
              durationMinutes: durationMins,
              type: mode,
              fileName: fileName || updated[index].fileName,
            };
            return updated;
          }
        }
        const newId = currentId || Date.now().toString();
        if (!currentId) {
          activeSessionIdRef.current = newId;
        }
        const newSession: PomodoroSession = {
          id: newId,
          type: mode,
          durationMinutes: durationMins,
          timestamp: startTime.toISOString(),
          date: toEnglishDigits(startTime.toLocaleDateString('fa-IR-u-nu-latn')),
          createdAt: startTime.getTime(),
          fileName: fileName,
          source: 'pomodoro',
        };
        return [newSession, ...prev];
      });

      if (finalize) {
        activeSessionIdRef.current = null;
        activeSessionStartRef.current = null;
        sessionElapsedSecondsRef.current = 0;
        setSessionElapsedSeconds(0);
      }
    },
    []
  );

  // Sync to localStorage before unload so no study seconds are ever lost
  useEffect(() => {
    const handleBeforeUnload = () => {
      // 1. Pomodoro active session
      const elapsedSecs = sessionElapsedSecondsRef.current;
      if (elapsedSecs >= 60 && pomodoroIsRunning) {
        const elapsedMins = Math.round(elapsedSecs / 60);
        try {
          const savedStr = localStorage.getItem(STORAGE_KEYS.SESSIONS);
          const currentList: PomodoroSession[] = savedStr ? JSON.parse(savedStr) : [];
          const currentId = activeSessionIdRef.current || Date.now().toString();
          const startTime = activeSessionStartRef.current ? new Date(activeSessionStartRef.current) : new Date();

          const existingIdx = currentList.findIndex((s) => s.id === currentId);
          if (existingIdx >= 0) {
            currentList[existingIdx].durationMinutes = elapsedMins;
          } else {
            currentList.unshift({
              id: currentId,
              type: pomodoroMode,
              durationMinutes: elapsedMins,
              timestamp: startTime.toISOString(),
              date: toEnglishDigits(startTime.toLocaleDateString('fa-IR-u-nu-latn')),
              createdAt: startTime.getTime(),
              source: 'pomodoro',
            });
          }
          localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(currentList));
        } catch {}
      }

      // 2. Background Study Session (>= 1 min for notes/stickies, strictly > 5 min for files)
      const bgSecs = bgElapsedSecondsRef.current;
      const target = activeStudyTargetRef.current;
      const bgMins = Math.round(bgSecs / 60);
      if (
        target &&
        isBgStudyDurationValid(target.kind, bgSecs, bgMins) &&
        !isPomodoroBreakRunning
      ) {
        try {
          const savedStr = localStorage.getItem(STORAGE_KEYS.SESSIONS);
          const currentList: PomodoroSession[] = savedStr ? JSON.parse(savedStr) : [];
          const currentId = bgSessionIdRef.current || `study-${Date.now()}`;
          const startTime = bgSessionStartRef.current ? new Date(bgSessionStartRef.current) : new Date();
          const sessionType: StudySessionType =
            target.kind === 'file'
              ? 'file-study'
              : target.kind === 'note'
                ? 'note-study'
                : 'sticky-study';
          const fileName = target.fileName || target.title;

          const existingIdx = currentList.findIndex((s) => s.id === currentId);
          if (existingIdx >= 0) {
            currentList[existingIdx].durationMinutes = bgMins;
          } else {
            currentList.unshift({
              id: currentId,
              type: sessionType,
              durationMinutes: bgMins,
              timestamp: startTime.toISOString(),
              date: toEnglishDigits(startTime.toLocaleDateString('fa-IR-u-nu-latn')),
              createdAt: startTime.getTime(),
              fileName,
              source: target.kind,
            });
          }
          localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(currentList));
        } catch {}
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
    };
  }, [pomodoroMode, pomodoroIsRunning, isPomodoroBreakRunning]);

  // Global Pomodoro Ticker Effect: Runs continuously even when reading PDF in fullscreen!
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;

    if (pomodoroIsRunning && pomodoroTimeLeft > 0) {
      lastTickTimestampRef.current = Date.now();

      interval = setInterval(() => {
        const now = Date.now();
        const deltaSeconds = Math.max(1, Math.round((now - lastTickTimestampRef.current) / 1000));
        lastTickTimestampRef.current = now;

        setPomodoroTimeLeft((prev) => {
          const next = prev - deltaSeconds;
          const clamped = next > 0 ? next : 0;
          if (modeTimersRef.current[pomodoroMode]) {
            modeTimersRef.current[pomodoroMode].timeLeft = clamped;
            modeTimersRef.current[pomodoroMode].elapsedSeconds =
              sessionElapsedSecondsRef.current + deltaSeconds;
          }
          return clamped;
        });

        sessionElapsedSecondsRef.current += deltaSeconds;
        setSessionElapsedSeconds(sessionElapsedSecondsRef.current);

        // Auto-save progress every 60 seconds of continuous session
        const currentElapsed = sessionElapsedSecondsRef.current;
        if (currentElapsed >= 60 && currentElapsed % 60 < deltaSeconds) {
          const minutes = Math.floor(currentElapsed / 60);
          recordOrUpdateSession(pomodoroMode, minutes, false);
        }
      }, 1000);
    } else if (pomodoroIsRunning && pomodoroTimeLeft <= 0) {
      setPomodoroIsRunning(false);

      // 1. Play minimal soothing crystal chime sound
      playMinimalPomodoroSound(pomodoroSettings.soundType, pomodoroSettings.soundVolume);

      // 2. Finalize session with completed duration
      const totalElapsedMins = Math.max(1, Math.round(sessionElapsedSecondsRef.current / 60));
      const scheduledDuration =
        pomodoroMode === 'focus'
          ? pomodoroSettings.focusDuration
          : pomodoroMode === 'short-break'
          ? pomodoroSettings.shortBreakDuration
          : pomodoroSettings.longBreakDuration;
      const finalMins = Math.max(totalElapsedMins, scheduledDuration);
      recordOrUpdateSession(pomodoroMode, finalMins, true);

      // Reset completed mode timer in cache
      modeTimersRef.current[pomodoroMode] = {
        timeLeft: scheduledDuration * 60,
        elapsedSeconds: 0,
        sessionId: null,
        startTimestamp: null,
      };

      // 3. Compute next mode and message
      let nextMode: PomodoroMode = 'short-break';
      let nextMinutes = pomodoroSettings.shortBreakDuration;
      let notifTitle = '';
      let notifMessage = '';

      if (pomodoroMode === 'focus') {
        const nextCompleted = pomodoroCompletedCount + 1;
        setPomodoroCompletedCount(nextCompleted);

        const isLongBreak = nextCompleted % pomodoroSettings.roundsBeforeLongBreak === 0;
        nextMode = isLongBreak ? 'long-break' : 'short-break';
        nextMinutes = isLongBreak ? pomodoroSettings.longBreakDuration : pomodoroSettings.shortBreakDuration;

        notifTitle = 'جلسه تمرکز و مطالعه به پایان رسید! 🎉';
        notifMessage = isLongBreak
          ? `فوق‌العاده بود! شما ${pomodoroSettings.roundsBeforeLongBreak} دور متوالی مطالعه کردید. اکنون زمان ${pomodoroSettings.longBreakDuration} دقیقه استراحت عمیق است.`
          : `خسته نباشید! وقت ${pomodoroSettings.shortBreakDuration} دقیقه استراحت کوتاه، تنفس عمیق و نوشیدن آب است.`;

        if (pomodoroSettings.browserNotifications) {
          sendBrowserNotification(notifTitle, notifMessage);
        }
      } else {
        nextMode = 'focus';
        nextMinutes = pomodoroSettings.focusDuration;
        notifTitle = 'زمان استراحت پایان یافت ☕';
        notifMessage = `انرژی‌ها بازیابی شد! آماده‌ای برای شروع جلسه مطالعه و تمرکز جدید (${pomodoroSettings.focusDuration} دقیقه)؟`;

        if (pomodoroSettings.browserNotifications) {
          sendBrowserNotification(notifTitle, notifMessage);
        }
      }

      // 4. Trigger fullscreen top-level in-app toast notification
      setPomodoroNotification({
        isOpen: true,
        title: notifTitle,
        message: notifMessage,
        mode: pomodoroMode,
        nextMode,
        nextMinutes,
      });

      // 5. Automatic transition
      const shouldAutoStart =
        (pomodoroMode === 'focus' && pomodoroSettings.autoStartBreaks) ||
        (pomodoroMode !== 'focus' && pomodoroSettings.autoStartFocus);

      setPomodoroMode(nextMode);
      const nextTimeLeft = nextMinutes * 60;
      setPomodoroTimeLeft(nextTimeLeft);
      modeTimersRef.current[nextMode] = {
        timeLeft: nextTimeLeft,
        elapsedSeconds: 0,
        sessionId: null,
        startTimestamp: null,
      };
      sessionElapsedSecondsRef.current = 0;
      setSessionElapsedSeconds(0);

      if (shouldAutoStart) {
        setPomodoroIsRunning(true);
      }
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [
    pomodoroIsRunning,
    pomodoroTimeLeft,
    pomodoroMode,
    pomodoroSettings,
    pomodoroCompletedCount,
    recordOrUpdateSession,
  ]);

  const handleTogglePomodoroPlay = useCallback(() => {
    setPomodoroIsRunning((prev) => {
      const willBeRunning = !prev;
      if (!willBeRunning) {
        // Paused / Stopped: immediately record and save elapsed study time so far
        const elapsedSecs = sessionElapsedSecondsRef.current;
        if (elapsedSecs >= 60) {
          const elapsedMins = Math.round(elapsedSecs / 60);
          recordOrUpdateSession(pomodoroMode, elapsedMins, false);
        }
      } else {
        lastTickTimestampRef.current = Date.now();
        if (!activeSessionIdRef.current) {
          activeSessionIdRef.current = Date.now().toString();
          activeSessionStartRef.current = Date.now();
        }
      }
      return willBeRunning;
    });
  }, [pomodoroMode, recordOrUpdateSession]);

  const handleResetPomodoro = useCallback(() => {
    setPomodoroIsRunning(false);
    // If user studied >= 1 minute, finalize and preserve it in history so it is never lost!
    const elapsedSecs = sessionElapsedSecondsRef.current;
    if (elapsedSecs >= 60) {
      const elapsedMins = Math.round(elapsedSecs / 60);
      recordOrUpdateSession(pomodoroMode, elapsedMins, true);
    } else {
      activeSessionIdRef.current = null;
      activeSessionStartRef.current = null;
      sessionElapsedSecondsRef.current = 0;
      setSessionElapsedSeconds(0);
    }

    const duration =
      (pomodoroMode === 'focus'
        ? pomodoroSettings.focusDuration
        : pomodoroMode === 'short-break'
        ? pomodoroSettings.shortBreakDuration
        : pomodoroSettings.longBreakDuration) * 60;

    modeTimersRef.current[pomodoroMode] = {
      timeLeft: duration,
      elapsedSeconds: 0,
      sessionId: null,
      startTimestamp: null,
    };
    setPomodoroTimeLeft(duration);
  }, [pomodoroMode, pomodoroSettings, recordOrUpdateSession]);

  const handleSwitchPomodoroMode = useCallback(
    (newMode: PomodoroMode) => {
      // 1. If clicking the currently active mode, DO NOTHING (prevents accidental reset!)
      if (newMode === pomodoroMode) {
        return;
      }

      // 2. Pause if running and save focus progress
      if (pomodoroIsRunning) {
        setPomodoroIsRunning(false);
        const elapsedSecs = sessionElapsedSecondsRef.current;
        if (pomodoroMode === 'focus' && elapsedSecs >= 60) {
          const elapsedMins = Math.round(elapsedSecs / 60);
          recordOrUpdateSession('focus', elapsedMins, false);
        }
      }

      // 3. Save current mode state to modeTimersRef
      modeTimersRef.current[pomodoroMode] = {
        timeLeft: pomodoroTimeLeft,
        elapsedSeconds: sessionElapsedSecondsRef.current,
        sessionId: activeSessionIdRef.current,
        startTimestamp: activeSessionStartRef.current,
      };

      // 4. Switch mode
      setPomodoroMode(newMode);

      // 5. Restore target mode state from modeTimersRef
      const targetState = modeTimersRef.current[newMode];
      const defaultDuration =
        (newMode === 'focus'
          ? pomodoroSettings.focusDuration
          : newMode === 'short-break'
          ? pomodoroSettings.shortBreakDuration
          : pomodoroSettings.longBreakDuration) * 60;

      const restoredTime =
        targetState && targetState.timeLeft > 0 ? targetState.timeLeft : defaultDuration;
      setPomodoroTimeLeft(restoredTime);

      const restoredElapsed = targetState ? targetState.elapsedSeconds : 0;
      sessionElapsedSecondsRef.current = restoredElapsed;
      setSessionElapsedSeconds(restoredElapsed);
      activeSessionIdRef.current = targetState ? targetState.sessionId : null;
      activeSessionStartRef.current = targetState ? targetState.startTimestamp : null;
    },
    [pomodoroMode, pomodoroIsRunning, pomodoroTimeLeft, pomodoroSettings, recordOrUpdateSession]
  );

  const handleFinalizeSessionEarly = useCallback(() => {
    setPomodoroIsRunning(false);
    const elapsedSecs = sessionElapsedSecondsRef.current;
    const elapsedMins = Math.max(1, Math.round(elapsedSecs / 60));
    recordOrUpdateSession(pomodoroMode, elapsedMins, true);

    playMinimalPomodoroSound(pomodoroSettings.soundType, pomodoroSettings.soundVolume);

    if (pomodoroMode === 'focus') {
      const nextCompleted = pomodoroCompletedCount + 1;
      setPomodoroCompletedCount(nextCompleted);

      // Reset focus timer in cache
      const focusDuration = pomodoroSettings.focusDuration * 60;
      modeTimersRef.current.focus = {
        timeLeft: focusDuration,
        elapsedSeconds: 0,
        sessionId: null,
        startTimestamp: null,
      };

      const isLongBreak = nextCompleted % pomodoroSettings.roundsBeforeLongBreak === 0;
      const nextMode: PomodoroMode = isLongBreak ? 'long-break' : 'short-break';
      const breakMinutes = isLongBreak
        ? pomodoroSettings.longBreakDuration
        : pomodoroSettings.shortBreakDuration;

      // Show notification toast
      setPomodoroNotification({
        isOpen: true,
        title: 'نشست مطالعه با موفقیت ثبت شد 🎉',
        message: `${elapsedMins} دقیقه مطالعه با موفقیت در تاریخچه و آمار ذخیره شد.`,
        mode: 'focus',
        nextMode,
        nextMinutes: breakMinutes,
      });

      // Switch to break
      setPomodoroMode(nextMode);
      const breakDuration = breakMinutes * 60;
      setPomodoroTimeLeft(breakDuration);
      modeTimersRef.current[nextMode] = {
        timeLeft: breakDuration,
        elapsedSeconds: 0,
        sessionId: null,
        startTimestamp: null,
      };
      sessionElapsedSecondsRef.current = 0;
      setSessionElapsedSeconds(0);
    } else {
      // Break finalized early -> switch to focus
      const breakDuration =
        (pomodoroMode === 'short-break'
          ? pomodoroSettings.shortBreakDuration
          : pomodoroSettings.longBreakDuration) * 60;
      modeTimersRef.current[pomodoroMode] = {
        timeLeft: breakDuration,
        elapsedSeconds: 0,
        sessionId: null,
        startTimestamp: null,
      };

      setPomodoroMode('focus');
      const focusDuration = pomodoroSettings.focusDuration * 60;
      const targetFocusTime = modeTimersRef.current.focus.timeLeft || focusDuration;
      setPomodoroTimeLeft(targetFocusTime);
      sessionElapsedSecondsRef.current = modeTimersRef.current.focus.elapsedSeconds || 0;
      setSessionElapsedSeconds(sessionElapsedSecondsRef.current);
    }
  }, [pomodoroMode, pomodoroCompletedCount, pomodoroSettings, recordOrUpdateSession]);

  const handleAddPomodoroTime = useCallback((mins: number) => {
    setPomodoroTimeLeft((prev) => prev + mins * 60);
  }, []);

  const handleUpdatePomodoroSettings = useCallback(
    (newSettings: PomodoroSettings) => {
      setPomodoroSettings(newSettings);
      if (!pomodoroIsRunning) {
        const duration =
          pomodoroMode === 'focus'
            ? newSettings.focusDuration
            : pomodoroMode === 'short-break'
            ? newSettings.shortBreakDuration
            : newSettings.longBreakDuration;
        setPomodoroTimeLeft(duration * 60);
      }
    },
    [pomodoroIsRunning, pomodoroMode]
  );

  const handleStartNextFromNotification = useCallback(() => {
    setPomodoroIsRunning(true);
  }, []);

  const handleClearSessions = useCallback(() => {
    setSessions([]);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const processAndOpenDiskFile = useCallback(async (
    file: File,
    fileHandle?: any,
    options?: { skipOpen?: boolean }
  ): Promise<StudyFile | null> => {
    // Check if file is a text or markdown note file
    const isTextFile =
      file.type === 'text/plain' ||
      file.type === 'text/markdown' ||
      file.name.toLowerCase().endsWith('.txt') ||
      file.name.toLowerCase().endsWith('.md');

    if (isTextFile) {
      try {
        const textContent = await file.text();
        const title = file.name.replace(/\.[^/.]+$/, '').trim() || 'یادداشت وارد شده';
        handleAddNote({
          title,
          content: textContent,
        });
        if (!options?.skipOpen) {
          setActiveTab('notes');
        }
        return null;
      } catch (e) {
        console.error('Error importing text file as note:', e);
        showAppToast('خطا در خواندن فایل متنی.', 'error');
        return null;
      }
    }

    const isJsonBackupFile =
      file.type === 'application/json' ||
      file.name.toLowerCase().endsWith('.json') ||
      file.name.toLowerCase().endsWith('.studybackup');

    if (isJsonBackupFile) {
      try {
        const inspection = await inspectBackupFile(file);
        if (!inspection.isValid) {
          showAppToast(inspection.errorMessage || 'ساختار فایل پشتیبان JSON معتبر نیست.', 'error');
          return null;
        }
        await restoreFullWorkspaceBackup(file, {
          mode: 'merge',
          restoreSettings: false,
        });
        await handleRefreshAllData();
        const allFiles = await getAllStudyFiles();
        setStudyFiles(allFiles);
        window.dispatchEvent(new CustomEvent('study_files_updated'));
        if (!options?.skipOpen && allFiles.length > 0 && inspection.filesPreview.length > 0) {
          const firstTargetName = normalizeFileName(inspection.filesPreview[0].name);
          const matched = allFiles.find(
            (f) =>
              normalizeFileName(f.name) === firstTargetName &&
              ((f.data && f.data.byteLength > 0) || (f.originalData && f.originalData.byteLength > 0))
          );
          if (matched) {
            return matched;
          }
        }
        showAppToast('فایل پشتیبان با موفقیت بازیابی و ادغام شد.', 'success');
        return null;
      } catch (e) {
        console.error('Error restoring JSON backup file:', e);
        showAppToast('خطا در خواندن یا بازیابی فایل پشتیبان JSON.', 'error');
        return null;
      }
    }

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      showAppToast('لطفاً یک فایل PDF، فایل متنی (TXT/Markdown) یا فایل پشتیبان JSON انتخاب کنید.', 'error');
      return null;
    }

    try {
      const buffer = await file.arrayBuffer();
      const targetName = normalizeFileName(file.name);

      // Extract embedded workspace data (sticky notes and strokes) if this PDF was exported by the app
      const extracted = await extractWorkspaceDataFromPdf(buffer);

      // Always query fresh stored files so consecutive/multi-file imports never see stale state
      const freshFiles = await getAllStudyFiles();
      const existing = freshFiles.find(
        (f) => normalizeFileName(f.name) === targetName
      );

      let targetFile: StudyFile;
      if (existing) {
        const cleanBuffer =
          existing.originalData && existing.originalData.byteLength > 0
            ? existing.originalData
            : existing.data && existing.data.byteLength > 0
            ? existing.data
            : buffer;
        const existingEdits = await getFileEditsFromStorage(existing.id);

        const baseNotes = mergeStickyNotes(
          existing.stickyNotes || [],
          existingEdits?.stickyNotes || []
        );
        const mergedNotes = mergeStickyNotes(baseNotes, extracted?.stickyNotes || []);

        const baseStrokes = mergePageStrokes(
          existing.pageStrokes || {},
          existingEdits?.pageStrokes || {}
        );
        const mergedStrokes = mergePageStrokes(baseStrokes, extracted?.pageStrokes || {});

        targetFile = {
          ...existing,
          size: existing.size || file.size,
          data: cleanBuffer,
          originalData: cleanBuffer.slice(0),
          fileHandle: fileHandle || existing.fileHandle,
          lastModified: new Date().toISOString(),
          stickyNotes: mergedNotes,
          pageStrokes: mergedStrokes,
        };
      } else {
        targetFile = {
          id: `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          name: file.name,
          size: file.size,
          data: buffer,
          originalData: buffer.slice(0),
          fileHandle: fileHandle,
          uploadDate: new Date().toISOString(),
          lastModified: new Date().toISOString(),
          stickyNotes: extracted?.stickyNotes || [],
          pageStrokes: extracted?.pageStrokes || {},
        };
      }

      await saveStudyFileToStorage(targetFile);

      // Persist all merged notes and strokes into file_edits so other views and NotesView see them immediately
      if (
        (targetFile.stickyNotes && targetFile.stickyNotes.length > 0) ||
        (targetFile.pageStrokes && Object.keys(targetFile.pageStrokes).length > 0)
      ) {
        await saveFileEditsToStorage(targetFile.id, {
          fileId: targetFile.id,
          pageStrokes: targetFile.pageStrokes || {},
          stickyNotes: targetFile.stickyNotes || [],
          currentPage: targetFile.currentPage || 1,
          pageCount: targetFile.pageCount,
          scale: targetFile.scale,
          updatedAt: new Date().toISOString(),
        });
      }

      const allFiles = await getAllStudyFiles();
      setStudyFiles(allFiles);
      const syncedFile = allFiles.find((f) => f.id === targetFile.id) || targetFile;

      window.dispatchEvent(
        new CustomEvent('study_files_updated', {
          detail: {
            fileId: syncedFile.id,
            stickyNotes: syncedFile.stickyNotes || [],
            pageStrokes: syncedFile.pageStrokes || {},
          },
        })
      );

      if (!options?.skipOpen) {
        setCurrentFile(syncedFile);
        setActiveTab('open-file');
      }
      return syncedFile;
    } catch {
      showAppToast('خطا در خواندن فایل.', 'error');
      return null;
    }
  }, [handleAddNote, handleRefreshAllData]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    if (fileList.length === 0) return;
    try {
      let lastPdf: StudyFile | null = null;
      for (let i = 0; i < fileList.length; i++) {
        const isLast = i === fileList.length - 1;
        const result = await processAndOpenDiskFile(fileList[i], undefined, {
          skipOpen: !isLast,
        });
        if (result) lastPdf = result;
      }
      if (lastPdf) {
        setCurrentFile(lastPdf);
        setActiveTab('open-file');
      }
    } finally {
      e.target.value = '';
    }
  };

  const handleDeleteStudyFile = useCallback(async (id: string, fileName?: string) => {
    await deleteStudyFileFromStorage(id, fileName);
    const allFiles = await getAllStudyFiles();
    setStudyFiles(allFiles);
    const active = currentFileRef.current;
    if (active?.id === id || (fileName && active?.name === fileName)) {
      setCurrentFile(null);
    }
  }, []);

  const handleUpdateStudyFile = useCallback(async (updatedFile: StudyFile) => {
    setStudyFiles((prev) => prev.map((f) => (f.id === updatedFile.id ? updatedFile : f)));
    if (currentFileRef.current?.id === updatedFile.id) {
      setCurrentFile(updatedFile);
    }
    await saveStudyFileToStorage(updatedFile);
  }, []);

  const handleOpenFileAtPage = useCallback(async (file: StudyFile, pageNumber: number) => {
    let resolvedNotes = file.stickyNotes || [];
    let resolvedStrokes = file.pageStrokes || {};
    try {
      const existingEdits = await getFileEditsFromStorage(file.id);
      if (existingEdits?.stickyNotes && existingEdits.stickyNotes.length > 0) {
        resolvedNotes = existingEdits.stickyNotes;
      }
      if (
        existingEdits?.pageStrokes &&
        Object.values(existingEdits.pageStrokes).some((arr) => Array.isArray(arr) && arr.length > 0)
      ) {
        resolvedStrokes = existingEdits.pageStrokes;
      }
      await saveFileEditsToStorage(file.id, {
        fileId: file.id,
        pageStrokes: resolvedStrokes,
        stickyNotes: resolvedNotes,
        currentPage: pageNumber,
        pageCount: existingEdits?.pageCount || file.pageCount,
        scale: existingEdits?.scale || file.scale,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      console.warn('Could not update page before opening file:', e);
    }
    setCurrentFile({ ...file, stickyNotes: resolvedNotes, pageStrokes: resolvedStrokes, currentPage: pageNumber });
    setActiveTab('open-file');
  }, []);

  const handleUpdateStickyNote = useCallback(
    async (fileId: string, updatedNote: StickyNoteItem) => {
      try {
        const existingEdits = await getFileEditsFromStorage(fileId);
        const targetFile = studyFiles.find((f) => f.id === fileId);
        const notesList =
          existingEdits?.stickyNotes && existingEdits.stickyNotes.length > 0
            ? existingEdits.stickyNotes
            : targetFile?.stickyNotes || [];
        const updatedNotesList = notesList.map((n) => (n.id === updatedNote.id ? updatedNote : n));

        await saveFileEditsToStorage(fileId, {
          fileId,
          pageStrokes: existingEdits?.pageStrokes || targetFile?.pageStrokes || {},
          stickyNotes: updatedNotesList,
          currentPage: existingEdits?.currentPage || targetFile?.currentPage || 1,
          pageCount: existingEdits?.pageCount || targetFile?.pageCount,
          scale: existingEdits?.scale || targetFile?.scale,
          updatedAt: new Date().toISOString(),
        });

        setStudyFiles((prev) =>
          prev.map((f) => {
            if (f.id === fileId) {
              return { ...f, stickyNotes: updatedNotesList };
            }
            return f;
          })
        );

        if (currentFile && currentFile.id === fileId) {
          setCurrentFile((prev) => (prev ? { ...prev, stickyNotes: updatedNotesList } : null));
        }
      } catch (err) {
        console.error('Error updating sticky note:', err);
      }
    },
    [studyFiles, currentFile]
  );

  const handleDeleteStickyNote = useCallback(
    async (fileId: string, stickyNoteId: string) => {
      try {
        const existingEdits = await getFileEditsFromStorage(fileId);
        const targetFile = studyFiles.find((f) => f.id === fileId);
        const notesList =
          existingEdits?.stickyNotes && existingEdits.stickyNotes.length > 0
            ? existingEdits.stickyNotes
            : targetFile?.stickyNotes || [];
        const updatedNotesList = notesList.filter((n) => n.id !== stickyNoteId);

        await saveFileEditsToStorage(fileId, {
          fileId,
          pageStrokes: existingEdits?.pageStrokes || targetFile?.pageStrokes || {},
          stickyNotes: updatedNotesList,
          currentPage: existingEdits?.currentPage || targetFile?.currentPage || 1,
          pageCount: existingEdits?.pageCount || targetFile?.pageCount,
          scale: existingEdits?.scale || targetFile?.scale,
          updatedAt: new Date().toISOString(),
        });

        setStudyFiles((prev) =>
          prev.map((f) => {
            if (f.id === fileId) {
              return { ...f, stickyNotes: updatedNotesList };
            }
            return f;
          })
        );

        if (currentFile && currentFile.id === fileId) {
          setCurrentFile((prev) => (prev ? { ...prev, stickyNotes: updatedNotesList } : null));
        }
      } catch (err) {
        console.error('Error deleting sticky note:', err);
      }
    },
    [studyFiles, currentFile]
  );

  const handleAddStickyNote = useCallback(
    async (
      fileId: string,
      noteData: {
        pageNumber: number;
        title: string;
        content: string;
        color?: string;
        textColor?: string;
        isBold?: boolean;
      }
    ) => {
      try {
        const existingEdits = await getFileEditsFromStorage(fileId);
        const targetFile = studyFiles.find((f) => f.id === fileId);
        const notesList =
          existingEdits?.stickyNotes && existingEdits.stickyNotes.length > 0
            ? existingEdits.stickyNotes
            : targetFile?.stickyNotes || [];
        const newSticky: StickyNoteItem = {
          id: `sticky-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          pageNumber: noteData.pageNumber || 1,
          x: 0.15,
          y: 0.15,
          title: noteData.title || `استیکی‌نوت صفحه ${noteData.pageNumber || 1}`,
          content: noteData.content || '',
          color: noteData.color || '#fef08a',
          textColor: '#000000',
          isBold: noteData.isBold ?? false,
          createdAt: new Date().toISOString(),
        };
        const updatedNotesList = [...notesList, newSticky];

        await saveFileEditsToStorage(fileId, {
          fileId,
          pageStrokes: existingEdits?.pageStrokes || targetFile?.pageStrokes || {},
          stickyNotes: updatedNotesList,
          currentPage: existingEdits?.currentPage || targetFile?.currentPage || 1,
          pageCount: existingEdits?.pageCount || targetFile?.pageCount,
          scale: existingEdits?.scale || targetFile?.scale,
          updatedAt: new Date().toISOString(),
        });

        setStudyFiles((prev) =>
          prev.map((f) => {
            if (f.id === fileId) {
              return { ...f, stickyNotes: updatedNotesList };
            }
            return f;
          })
        );

        if (currentFile && currentFile.id === fileId) {
          setCurrentFile((prev) => (prev ? { ...prev, stickyNotes: updatedNotesList } : null));
        }
      } catch (err) {
        console.error('Error adding sticky note:', err);
      }
    },
    [studyFiles, currentFile]
  );

  const [targetNoteIdToOpen, setTargetNoteIdToOpen] = useState<string | null>(null);

  const handleSwitchToNotes = useCallback((noteId?: string) => {
    if (noteId) {
      setTargetNoteIdToOpen(noteId);
    }
    setActiveTab('notes');
  }, []);

  const handleOpenFilePicker = useCallback(async () => {
    const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
    if (!isInIframe && typeof window !== 'undefined' && 'showOpenFilePicker' in window) {
      try {
        // @ts-ignore
        const handles = await window.showOpenFilePicker({
          types: [
            {
              description: 'فایل‌های مطالعه، یادداشت و پشتیبان (PDF، متن، JSON)',
              accept: {
                'application/pdf': ['.pdf'],
                'text/plain': ['.txt'],
                'text/markdown': ['.md'],
                'application/json': ['.json'],
              },
            },
          ],
          multiple: true,
        });
        let lastPdf: StudyFile | null = null;
        for (let i = 0; i < handles.length; i++) {
          const handle = handles[i];
          const diskFile = await handle.getFile();
          const isLast = i === handles.length - 1;
          const res = await processAndOpenDiskFile(diskFile, handle, { skipOpen: !isLast });
          if (res) lastPdf = res;
        }
        if (lastPdf) {
          setCurrentFile(lastPdf);
          setActiveTab('open-file');
        }
        return;
      } catch (err: any) {
        if (err.name === 'AbortError') return;
      }
    }
    fileInputRef.current?.click();
  }, [processAndOpenDiskFile]);

  const handleSwitchToNotesTab = useCallback(() => {
    setActiveTab('notes');
  }, []);

  const handleResetShortcuts = useCallback(() => {
    setShortcuts(DEFAULT_SHORTCUTS);
  }, []);

  const handleOpenLibraryFile = useCallback((file: StudyFile) => {
    setCurrentFile(file);
    setActiveTab('open-file');
  }, []);

  const handleCloseSettings = useCallback(() => {
    setActiveTab(currentFileRef.current ? 'open-file' : 'library');
  }, []);

  const handleOpenReviewPlan = useCallback(() => {
    setActiveTab('review-plan');
  }, []);

  const handleClosePomodoroNotification = useCallback(() => {
    setPomodoroNotification(null);
  }, []);

  const totalStickyNotesCount = useMemo(
    () => studyFiles.reduce((acc, f) => acc + (f.stickyNotes?.length || 0), 0),
    [studyFiles]
  );

  const openFilePomodoroState = useMemo(
    () => ({
      isRunning: pomodoroIsRunning,
      timeLeft: pomodoroTimeLeft,
      mode: pomodoroMode,
      sessionElapsedSeconds,
      onTogglePlay: handleTogglePomodoroPlay,
    }),
    [pomodoroIsRunning, pomodoroTimeLeft, pomodoroMode, sessionElapsedSeconds, handleTogglePomodoroPlay]
  );

  const isStudyingFile = Boolean(currentFile) && activeTab === 'open-file';

  // Guarantee that leaving a file or switching tabs immediately removes all hand tool cursor classes from the body
  useEffect(() => {
    if (!isStudyingFile) {
      document.body.classList.remove('hand-tool-active', 'hand-tool-panning');
    }
  }, [isStudyingFile]);

  return (
    <div
      className={`flex ${
        isStudyingFile
          ? 'flex-row p-0 gap-0 bg-neutral-900 dark:bg-neutral-950'
          : `flex-col md:flex-row p-2 sm:p-4 gap-2 sm:gap-4 bg-neutral-100/80 text-neutral-900 ${
              activeTab === 'open-file' || activeTab === 'library' || activeTab === 'review-plan' || activeTab === 'notes' || activeTab === 'pomodoro' || activeTab === 'analytics' || activeTab === 'settings'
                ? 'dark:bg-neutral-950 dark:text-neutral-100'
                : ''
            }`
      } h-screen w-screen select-none overflow-hidden relative`}
    >
      {/* Global Prominent Full-Screen Notification Toast */}
      <PomodoroNotificationToast
        data={pomodoroNotification}
        onClose={handleClosePomodoroNotification}
        onStartNext={handleStartNextFromNotification}
      />

      {/* Non-blocking App-wide Status / Error Toast */}
      {appToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[120] max-w-md w-[calc(100%-2rem)] pointer-events-auto"
        >
          <div
            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl shadow-[0_18px_40px_-8px_rgba(0,0,0,0.32)] text-xs font-semibold ${
              appToast.variant === 'error'
                ? 'bg-rose-600 text-white'
                : appToast.variant === 'success'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-neutral-900 text-white'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {appToast.variant === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : appToast.variant === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <Info className="w-4 h-4 shrink-0" />
              )}
              <span className="leading-relaxed">{appToast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setAppToast(null)}
              aria-label="بستن اعلان"
              className="p-1 rounded-lg hover:bg-white/15 shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Hidden Global File Picker Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        multiple
        accept=".pdf,application/pdf,.txt,.md,text/plain,text/markdown,.json,application/json,.studybackup"
        className="hidden"
      />

      {/* Right Side Options Frame: Shown only when not in full-screen file reading */}
      {!isStudyingFile && (
        <Navigation
          activeTab={activeTab}
          onTabChange={setActiveTab}
          currentFile={currentFile}
          onOpenFilePicker={handleOpenFilePicker}
        />
      )}

      {/* Main Workspace Frame: Full-screen when studying a file */}
      <main
        className={`flex-1 h-full overflow-hidden relative flex flex-col ${
          isStudyingFile
            ? 'w-full h-full rounded-none border-none shadow-none bg-neutral-200 dark:bg-neutral-950'
            : `bg-white rounded-3xl shadow-[0_14px_34px_-4px_rgba(0,0,0,0.13),0_4px_12px_-2px_rgba(0,0,0,0.08)] ${
                activeTab === 'open-file' || activeTab === 'library' || activeTab === 'review-plan' || activeTab === 'notes' || activeTab === 'pomodoro' || activeTab === 'analytics' || activeTab === 'settings'
                  ? 'dark:bg-neutral-900 dark:text-neutral-100 dark:shadow-[0_14px_34px_-4px_rgba(0,0,0,0.55)]'
                  : ''
              }`
        }`}
      >
        {activeTab === 'open-file' && (
          <OpenFileView
            currentFile={currentFile}
            onFileSelect={setCurrentFile}
            onTriggerPicker={handleOpenFilePicker}
            notes={notes}
            onAddNote={handleAddNote}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
            onSwitchToNotes={handleSwitchToNotesTab}
            pomodoroState={openFilePomodoroState}
            pomodoroSettings={pomodoroSettings}
            onUpdatePomodoroSettings={handleUpdatePomodoroSettings}
            shortcuts={shortcuts}
            onUpdateShortcuts={setShortcuts}
            onResetShortcuts={handleResetShortcuts}
            performanceSettings={performanceSettings}
            onUpdatePerformanceSettings={setPerformanceSettings}
            onActiveStudyTargetChange={setOpenFileOverlayTarget}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            files={studyFiles}
            onOpenFile={handleOpenLibraryFile}
            onDeleteFile={handleDeleteStudyFile}
            onTriggerNewFile={handleOpenFilePicker}
            onUpdateFile={handleUpdateStudyFile}
            notes={notes}
            onOpenFileAtPage={handleOpenFileAtPage}
            onAddStickyNote={handleAddStickyNote}
            onUpdateStickyNote={handleUpdateStickyNote}
            onDeleteStickyNote={handleDeleteStickyNote}
            onAddNote={handleAddNote}
            onSwitchToNotes={handleSwitchToNotes}
          />
        )}

        {activeTab === 'review-plan' && (
          <ReviewPlanTab
            standalone
            sessions={sessions}
            files={studyFiles}
            isActive
            onOpenFileAtPage={handleOpenFileAtPage}
            onActiveStudyTargetChange={setReviewStudyTarget}
          />
        )}

        {activeTab === 'notes' && (
          <NotesView
            notes={notes}
            onAddNote={handleAddNote}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
            studyFiles={studyFiles}
            onOpenFileAtPage={handleOpenFileAtPage}
            onUpdateStickyNote={handleUpdateStickyNote}
            onDeleteStickyNote={handleDeleteStickyNote}
            onTriggerNewFile={handleOpenFilePicker}
            initialNoteId={targetNoteIdToOpen}
            onActiveStudyTargetChange={setNotesStudyTarget}
          />
        )}

        {activeTab === 'pomodoro' && (
          <PomodoroView
            mode={pomodoroMode}
            timeLeft={pomodoroTimeLeft}
            isRunning={pomodoroIsRunning}
            completedCount={pomodoroCompletedCount}
            sessionElapsedSeconds={sessionElapsedSeconds}
            settings={pomodoroSettings}
            onSwitchMode={handleSwitchPomodoroMode}
            onTogglePlay={handleTogglePomodoroPlay}
            onReset={handleResetPomodoro}
            onFinalizeEarly={handleFinalizeSessionEarly}
            onAddTime={handleAddPomodoroTime}
            onUpdateSettings={handleUpdatePomodoroSettings}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsView
            sessions={sessions}
            files={studyFiles}
            onOpenFileAtPage={handleOpenFileAtPage}
            onOpenReviewPlan={handleOpenReviewPlan}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            eyeComfortSettings={eyeComfortSettings}
            onUpdateEyeComfortSettings={setEyeComfortSettings}
            pomodoroSettings={pomodoroSettings}
            onUpdatePomodoroSettings={handleUpdatePomodoroSettings}
            studyFilesCount={studyFiles.length}
            stickyNotesCount={totalStickyNotesCount}
            notesCount={notes.length}
            sessionsCount={sessions.length}
            shortcuts={shortcuts}
            onUpdateShortcuts={setShortcuts}
            onResetShortcuts={handleResetShortcuts}
            onClearSessions={handleClearSessions}
            onClose={handleCloseSettings}
            fileName={currentFile?.name}
            onDataRestored={handleRefreshAllData}
            performanceSettings={performanceSettings}
            onUpdatePerformanceSettings={setPerformanceSettings}
          />
        )}
      </main>
    </div>
  );
}
