import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Sun,
  Moon,
  Eye,
  Sliders,
  BookOpen,
  Volume2,
  Bell,
  Check,
  RotateCcw,
  X,
  MousePointer,
  PenTool,
  Highlighter,
  Ruler,
  Eraser,
  StickyNote,
  Download,
  Trash2,
  ShieldCheck,
  Edit3,
  Upload,
  CheckCircle2,
  AlertCircle,
  Archive,
  FileUp,
  FileDown,
  Loader2,
  RefreshCw,
  Layers,
  FileText,
  FileCheck,
} from 'lucide-react';
import {
  EyeComfortSettings,
  EyeComfortMode,
  PomodoroSettings,
  PomodoroSound,
  ToolShortcuts,
  CapsulePosition,
  isCapsuleVertical,
  PerformanceSettings,
  DEFAULT_PERFORMANCE_SETTINGS,
} from '../types';
import { AppleCapsuleSlider } from './AppleCapsuleSlider';
import { FlatHandIcon } from './FlatHandIcon';
import { playMinimalPomodoroSound } from '../utils/pomodoroAudio';
import {
  downloadFullWorkspaceBackupFile,
  downloadLightweightNotesAndEditsBackup,
  inspectBackupFile,
  restoreFullWorkspaceBackup,
  formatBytes,
  BackupInspectionResult,
} from '../utils/backupService';
import { getAllStudyFiles } from '../utils/fileStorage';
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_STORAGE_KEY,
  TOOL_SHORTCUT_LABELS,
  normalizeShortcutKey,
  isAssignableShortcutEvent,
  formatShortcutLabel,
  sanitizeShortcuts,
  getDuplicateShortcutsInfo,
} from '../utils/shortcuts';
import { showAppToast } from '../utils/appToast';

interface SettingsViewProps {
  eyeComfortSettings: EyeComfortSettings;
  onUpdateEyeComfortSettings: (newSettings: EyeComfortSettings) => void;
  pomodoroSettings?: PomodoroSettings;
  onUpdatePomodoroSettings?: (newSettings: PomodoroSettings) => void;
  shortcuts?: ToolShortcuts;
  onUpdateShortcuts?: (newShortcuts: ToolShortcuts) => void;
  onResetShortcuts?: () => void;
  capsulePosition?: CapsulePosition;
  onUpdateCapsulePosition?: (newPos: CapsulePosition) => void;
  studyFilesCount?: number;
  stickyNotesCount?: number;
  notesCount?: number;
  sessionsCount?: number;
  onClearSessions?: () => void;
  isModal?: boolean;
  onClose?: () => void;
  fileName?: string;
  onDataRestored?: () => Promise<void> | void;
  performanceSettings?: PerformanceSettings;
  onUpdatePerformanceSettings?: (newSettings: PerformanceSettings) => void;
}

const DEFAULT_POMODORO: PomodoroSettings = {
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

const SolidSunIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="4.75" />
    <rect x="11" y="1.75" width="2" height="3.25" rx="1" />
    <rect x="11" y="19" width="2" height="3.25" rx="1" />
    <rect x="1.75" y="11" width="3.25" height="2" rx="1" />
    <rect x="19" y="11" width="3.25" height="2" rx="1" />
    <rect x="11" y="1.75" width="2" height="3.25" rx="1" transform="rotate(45 12 12)" />
    <rect x="11" y="1.75" width="2" height="3.25" rx="1" transform="rotate(135 12 12)" />
    <rect x="11" y="1.75" width="2" height="3.25" rx="1" transform="rotate(225 12 12)" />
    <rect x="11" y="1.75" width="2" height="3.25" rx="1" transform="rotate(315 12 12)" />
  </svg>
);

const SolidPenIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M21.731 2.269a2.625 2.625 0 0 0-3.712 0l-1.157 1.157 3.712 3.712 1.157-1.157a2.625 2.625 0 0 0 0-3.712ZM19.513 8.199l-3.712-3.712-12.15 12.15a5.25 5.25 0 0 0-1.32 2.214l-.8 2.685a.75.75 0 0 0 .933.933l2.685-.8a5.25 5.25 0 0 0 2.214-1.32L19.513 8.2Z" />
  </svg>
);

const SolidTimerIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M9.25 1.5h5.5a.85.85 0 0 1 0 1.7h-5.5a.85.85 0 0 1 0-1.7Z" />
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 4.5a8.75 8.75 0 1 0 0 17.5 8.75 8.75 0 0 0 0-17.5Zm.8 4.1a.8.8 0 0 0-1.6 0v4.65c0 .442.358.8.8.8h3.65a.8.8 0 0 0 0-1.6H12.8V8.6Z"
    />
  </svg>
);

const SolidKeyboardIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M4.5 5A2.5 2.5 0 0 0 2 7.5v9A2.5 2.5 0 0 0 4.5 19h15a2.5 2.5 0 0 0 2.5-2.5v-9A2.5 2.5 0 0 0 19.5 5h-15ZM5 8.25h2v1.8H5v-1.8Zm4 0h2v1.8H9v-1.8Zm4 0h2v1.8h-2v-1.8Zm4 0h2v1.8h-2v-1.8ZM5 11.35h2v1.8H5v-1.8Zm4 0h2v1.8H9v-1.8Zm4 0h2v1.8h-2v-1.8Zm4 0h2v1.8h-2v-1.8ZM5 14.45h2.5v1.8H5v-1.8Zm3.75 0h6.5v1.8h-6.5v-1.8Zm7.75 0H19v1.8h-2.5v-1.8Z"
    />
  </svg>
);

const SolidStorageIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <ellipse cx="12" cy="6" rx="8.5" ry="3.2" />
    <path d="M3.5 7.85A8.5 3.2 0 0 0 20.5 7.85V11.6A8.5 3.2 0 0 1 3.5 11.6Z" />
    <path d="M3.5 13.45A8.5 3.2 0 0 0 20.5 13.45V17.2A8.5 3.2 0 0 1 3.5 17.2Z" />
  </svg>
);

const SolidBoltIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M13.5 2.25a.75.75 0 0 0-1.36-.43l-8 11.5A.75.75 0 0 0 4.75 14.5H11l-.5 7.25a.75.75 0 0 0 1.36.43l8-11.5A.75.75 0 0 0 19.25 9.5H13l.5-7.25Z" />
  </svg>
);

const SettingsViewComponent: React.FC<SettingsViewProps> = ({
  eyeComfortSettings,
  onUpdateEyeComfortSettings,
  pomodoroSettings,
  onUpdatePomodoroSettings,
  shortcuts,
  onUpdateShortcuts,
  onResetShortcuts,
  capsulePosition,
  onUpdateCapsulePosition,
  studyFilesCount = 0,
  stickyNotesCount,
  notesCount = 0,
  sessionsCount = 0,
  onClearSessions,
  isModal = false,
  onClose,
  fileName,
  onDataRestored,
  performanceSettings,
  onUpdatePerformanceSettings,
}) => {
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [editingShortcut, setEditingShortcut] = useState<keyof ToolShortcuts | null>(null);

  // Full Backup & Restore state
  const [isExportingFullBackup, setIsExportingFullBackup] = useState(false);
  const [exportProgressText, setExportProgressText] = useState('');
  const [exportSuccessInfo, setExportSuccessInfo] = useState<{
    fileName: string;
    sizeBytes: number;
    filesCount: number;
    stickyNotesCount: number;
  } | null>(null);

  // Restore states & modal
  const [inspectModalOpen, setInspectModalOpen] = useState(false);
  const [inspectionResult, setInspectionResult] = useState<BackupInspectionResult | null>(null);
  const [selectedBackupFiles, setSelectedBackupFiles] = useState<File[]>([]);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [restoreIncludeSettings, setRestoreIncludeSettings] = useState(true);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreProgressText, setRestoreProgressText] = useState('');
  const [restoreSuccessStats, setRestoreSuccessStats] = useState<{
    filesRestored: number;
    stickyNotesRestored: number;
    notesRestored: number;
    sessionsRestored: number;
  } | null>(null);
  const [totalStickyNotesCount, setTotalStickyNotesCount] = useState<number>(stickyNotesCount ?? 0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Automatically count sticky notes across all files (skip heavy IDB scan if caller provides precomputed count)
  useEffect(() => {
    if (typeof stickyNotesCount === 'number') {
      setTotalStickyNotesCount(stickyNotesCount);
      return;
    }
    let isCancelled = false;
    getAllStudyFiles().then((files) => {
      if (isCancelled) return;
      const count = files.reduce((acc, f) => acc + (f.stickyNotes?.length || 0), 0);
      setTotalStickyNotesCount(count);
    });
    return () => {
      isCancelled = true;
    };
  }, [studyFilesCount, stickyNotesCount]);

  const handleDownloadFullBackup = async () => {
    if (isExportingFullBackup) return;
    setIsExportingFullBackup(true);
    setExportProgressText('در حال آماده‌سازی فایل‌ها...');
    setExportSuccessInfo(null);
    try {
      const result = await downloadFullWorkspaceBackupFile((status) => {
        setExportProgressText(status);
      });
      setExportSuccessInfo({
        fileName: result.fileName,
        sizeBytes: result.sizeBytes,
        filesCount: result.stats.filesCount,
        stickyNotesCount: result.stats.stickyNotesCount,
      });
    } catch (err: any) {
      console.error('Failed to create full workspace backup:', err);
      showAppToast('خطا در تهیه نسخه پشتیبان کامل: ' + (err?.message || 'لطفاً دوباره تلاش کنید.'), 'error');
    } finally {
      setIsExportingFullBackup(false);
      setExportProgressText('');
    }
  };

  const [isExportingLightBackup, setIsExportingLightBackup] = useState(false);
  const [exportLightProgressText, setExportLightProgressText] = useState('');

  const handleDownloadLightBackup = async () => {
    if (isExportingLightBackup) return;
    setIsExportingLightBackup(true);
    setExportLightProgressText('در حال آماده‌سازی نوت‌ها...');
    setExportSuccessInfo(null);
    try {
      const result = await downloadLightweightNotesAndEditsBackup((status) => {
        setExportLightProgressText(status);
      });
      setExportSuccessInfo({
        fileName: result.fileName,
        sizeBytes: result.sizeBytes,
        filesCount: result.stats.filesCount,
        stickyNotesCount: result.stats.stickyNotesCount,
      });
    } catch (err: any) {
      console.error('Failed to create lightweight backup:', err);
      showAppToast('خطا در تهیه نسخه پشتیبان یادداشت‌ها: ' + (err?.message || 'لطفاً دوباره تلاش کنید.'), 'error');
    } finally {
      setIsExportingLightBackup(false);
      setExportLightProgressText('');
    }
  };

  const handleFileSelectedForRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setSelectedBackupFiles(files);
    try {
      const inspections = await Promise.all(files.map((f) => inspectBackupFile(f)));
      const validInspections = inspections.filter((ins) => ins.isValid);
      if (validInspections.length === 0) {
        setInspectionResult(inspections[0]);
      } else {
        const aggregated: BackupInspectionResult = {
          isValid: true,
          version: validInspections[0].version,
          exportedAt: validInspections[0].exportedAt,
          stats: {
            filesCount: validInspections.reduce((acc, i) => acc + i.stats.filesCount, 0),
            stickyNotesCount: validInspections.reduce((acc, i) => acc + i.stats.stickyNotesCount, 0),
            notesCount: validInspections.reduce((acc, i) => acc + i.stats.notesCount, 0),
            sessionsCount: validInspections.reduce((acc, i) => acc + i.stats.sessionsCount, 0),
            totalSizeBytes: validInspections.reduce((acc, i) => acc + i.stats.totalSizeBytes, 0),
          },
          filesPreview: validInspections.flatMap((i) => i.filesPreview),
        };
        setInspectionResult(aggregated);
      }
      setInspectModalOpen(true);
    } catch (err: any) {
      showAppToast('خطا در ارزیابی فایل پشتیبان JSON: ' + (err?.message || 'قالب نامعتبر است.'), 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleExecuteRestore = async () => {
    if (selectedBackupFiles.length === 0 || !inspectionResult?.isValid) return;
    setIsRestoring(true);
    setRestoreProgressText('در حال آماده‌سازی بازیابی...');
    try {
      const totalStats = {
        filesRestored: 0,
        stickyNotesRestored: 0,
        notesRestored: 0,
        sessionsRestored: 0,
      };
      for (let i = 0; i < selectedBackupFiles.length; i++) {
        const file = selectedBackupFiles[i];
        const modeForFile: 'merge' | 'replace' =
          i === 0 ? restoreMode : 'merge';
        const stats = await restoreFullWorkspaceBackup(
          file,
          {
            mode: modeForFile,
            restoreSettings: restoreIncludeSettings,
          },
          (status) => {
            const prefix = selectedBackupFiles.length > 1 ? `[فایل ${i + 1} از ${selectedBackupFiles.length}] ` : '';
            setRestoreProgressText(`${prefix}${status}`);
          }
        );
        totalStats.filesRestored += stats.filesRestored;
        totalStats.stickyNotesRestored += stats.stickyNotesRestored;
        if (stats.notesRestored > 0) {
          totalStats.notesRestored = Math.max(totalStats.notesRestored, stats.notesRestored);
        }
        if (stats.sessionsRestored > 0) {
          totalStats.sessionsRestored = Math.max(totalStats.sessionsRestored, stats.sessionsRestored);
        }
      }
      setRestoreSuccessStats(totalStats);
      setInspectModalOpen(false);
      if (onDataRestored) {
        await onDataRestored();
      }
      const updatedFiles = await getAllStudyFiles();
      setTotalStickyNotesCount(
        updatedFiles.reduce((acc, f) => acc + (f.stickyNotes?.length || 0), 0)
      );
    } catch (err: any) {
      console.error('Failed to restore backup:', err);
      showAppToast('خطا در بازیابی اطلاعات: ' + (err?.message || 'فایل JSON نامعتبر یا خراب است.'), 'error');
    } finally {
      setIsRestoring(false);
      setRestoreProgressText('');
    }
  };

  // Capsule Position State
  const [capsulePos, setCapsulePos] = useState<CapsulePosition>(() => {
    if (capsulePosition) return capsulePosition;
    try {
      const saved = localStorage.getItem('study_capsule_position');
      if (saved) return saved as CapsulePosition;
    } catch {}
    return 'bottom-center';
  });

  useEffect(() => {
    if (capsulePosition) {
      setCapsulePos(capsulePosition);
    }
  }, [capsulePosition]);

  const handleSelectCapsulePos = (pos: CapsulePosition) => {
    setCapsulePos(pos);
    try {
      localStorage.setItem('study_capsule_position', pos);
    } catch {}
    if (onUpdateCapsulePosition) {
      onUpdateCapsulePosition(pos);
    }
  };

  // Self-sufficient Shortcuts state: always populated, active and persisted
  const [localShortcuts, setLocalShortcuts] = useState<ToolShortcuts>(() => {
    if (shortcuts) return sanitizeShortcuts(shortcuts);
    try {
      const saved = localStorage.getItem(SHORTCUT_STORAGE_KEY);
      if (saved) return sanitizeShortcuts(JSON.parse(saved));
    } catch {}
    return DEFAULT_SHORTCUTS;
  });

  useEffect(() => {
    if (shortcuts) {
      setLocalShortcuts(sanitizeShortcuts(shortcuts));
    }
  }, [shortcuts]);

  const activeShortcuts = useMemo(
    () => sanitizeShortcuts(shortcuts || localShortcuts),
    [shortcuts, localShortcuts]
  );

  const duplicateInfo = useMemo(
    () => getDuplicateShortcutsInfo(activeShortcuts),
    [activeShortcuts]
  );

  const handleSaveShortcuts = (newShortcuts: ToolShortcuts) => {
    setLocalShortcuts(newShortcuts);
    try {
      localStorage.setItem(SHORTCUT_STORAGE_KEY, JSON.stringify(newShortcuts));
    } catch {}
    if (onUpdateShortcuts) {
      onUpdateShortcuts(newShortcuts);
    }
  };

  const handleResetShortcutsInternal = () => {
    handleSaveShortcuts(DEFAULT_SHORTCUTS);
    if (onResetShortcuts) {
      onResetShortcuts();
    }
  };

  // Self-sufficient Pomodoro state: always populated and active
  const [localPomodoro, setLocalPomodoro] = useState<PomodoroSettings>(() => {
    if (pomodoroSettings) return pomodoroSettings;
    try {
      const saved = localStorage.getItem('pomodoro_settings');
      if (saved) return { ...DEFAULT_POMODORO, ...JSON.parse(saved) };
    } catch {}
    return DEFAULT_POMODORO;
  });

  useEffect(() => {
    if (pomodoroSettings) {
      setLocalPomodoro(pomodoroSettings);
    }
  }, [pomodoroSettings]);

  const handleSavePomodoro = (newSettings: PomodoroSettings) => {
    setLocalPomodoro(newSettings);
    try {
      localStorage.setItem('pomodoro_settings', JSON.stringify(newSettings));
    } catch {}
    if (onUpdatePomodoroSettings) {
      onUpdatePomodoroSettings(newSettings);
    }
  };

  // Tool preferences (persisted in localStorage)
  const [autoStraighten, setAutoStraighten] = useState<boolean>(() => {
    return localStorage.getItem('study_pref_straighten') !== 'false';
  });
  const [rulerLock90, setRulerLock90] = useState<boolean>(() => {
    return localStorage.getItem('study_pref_ruler90') !== 'false';
  });
  const [autoSaveOnExit, setAutoSaveOnExit] = useState<boolean>(() => {
    return localStorage.getItem('study_pref_autosave') !== 'false';
  });

  const handleToggleAutoStraighten = (val: boolean) => {
    setAutoStraighten(val);
    localStorage.setItem('study_pref_straighten', String(val));
  };

  const handleToggleRulerLock90 = (val: boolean) => {
    setRulerLock90(val);
    localStorage.setItem('study_pref_ruler90', String(val));
  };

  const handleToggleAutoSave = (val: boolean) => {
    setAutoSaveOnExit(val);
    localStorage.setItem('study_pref_autosave', String(val));
  };

  // Dark Mode toggle state (persisted in localStorage, synced with <html>.dark)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('study_dark_mode') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const syncDark = () => {
      try {
        setIsDarkMode(localStorage.getItem('study_dark_mode') === 'true');
      } catch {}
    };
    window.addEventListener('study_dark_mode_changed', syncDark);
    window.addEventListener('storage', syncDark);
    return () => {
      window.removeEventListener('study_dark_mode_changed', syncDark);
      window.removeEventListener('storage', syncDark);
    };
  }, []);

  const handleToggleDarkMode = (enabled: boolean) => {
    setIsDarkMode(enabled);
    try {
      localStorage.setItem('study_dark_mode', String(enabled));
    } catch {}
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', enabled);
    }
    window.dispatchEvent(new Event('study_dark_mode_changed'));
  };

  // Performance / Lightweight Mode state (always synced with App.tsx & localStorage)
  const [localPerformance, setLocalPerformance] = useState<PerformanceSettings>(() => {
    if (performanceSettings) return performanceSettings;
    try {
      const saved = localStorage.getItem('study_performance_settings');
      if (saved) return { ...DEFAULT_PERFORMANCE_SETTINGS, ...JSON.parse(saved) };
    } catch {}
    return DEFAULT_PERFORMANCE_SETTINGS;
  });

  useEffect(() => {
    if (performanceSettings) {
      setLocalPerformance(performanceSettings);
    }
  }, [performanceSettings]);

  const activePerformance = performanceSettings || localPerformance;
  const isLightweightMode = Boolean(
    activePerformance.ecoMode || activePerformance.reduceAnimations
  );

  const handleToggleLightweightMode = (enabled: boolean) => {
    const next: PerformanceSettings = {
      ...activePerformance,
      ecoMode: enabled,
      reduceAnimations: enabled,
      renderQuality: enabled ? 'eco' : 'balanced',
      virtualization: true,
      simplifyStrokes: true,
      hardwareAcceleration: !enabled,
    };
    setLocalPerformance(next);
    try {
      localStorage.setItem('study_performance_settings', JSON.stringify(next));
    } catch {}
    if (typeof document !== 'undefined') {
      if (enabled) {
        document.documentElement.setAttribute('data-eco-mode', 'true');
        document.documentElement.classList.add('eco-mode');
      } else {
        document.documentElement.removeAttribute('data-eco-mode');
        document.documentElement.classList.remove('eco-mode');
      }
    }
    if (onUpdatePerformanceSettings) {
      onUpdatePerformanceSettings(next);
    }
    showAppToast(
      enabled
        ? 'حالت بهینه فعال شد — انیمیشن‌ها و افکت‌های سنگین غیرفعال شدند'
        : 'حالت بهینه غیرفعال شد',
      'success'
    );
  };

  // Factory reset
  const handleFactoryReset = () => {
    onUpdateEyeComfortSettings({
      brightness: 100,
      colorMode: 'normal',
      warmth: 50,
    });
    handleSavePomodoro(DEFAULT_POMODORO);
    handleResetShortcutsInternal();
    handleToggleLightweightMode(false);
    setAutoStraighten(true);
    setRulerLock90(true);
    setAutoSaveOnExit(true);
    localStorage.removeItem('study_pref_straighten');
    localStorage.removeItem('study_pref_ruler90');
    localStorage.removeItem('study_pref_autosave');
    setShowResetConfirm(false);
  };

  // Export JSON Backup
  const handleExportBackup = () => {
    try {
      const backupData = {
        exportedAt: new Date().toISOString(),
        eyeComfortSettings,
        pomodoroSettings: localPomodoro,
        shortcuts,
        preferences: {
          autoStraighten,
          rulerLock90,
          autoSaveOnExit,
        },
      };
      const blob = new Blob([JSON.stringify(backupData, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `study_space_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Failed to export backup', e);
    }
  };


  // Shortcut key assignment via window capture phase (works across Persian & English layouts, Numpad, and modal overlays)
  useEffect(() => {
    if (!editingShortcut) return;

    const handleWindowKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      if (e.key === 'Escape') {
        setEditingShortcut(null);
        return;
      }

      if (!isAssignableShortcutEvent(e)) {
        return;
      }

      const assignedKey = normalizeShortcutKey(e);
      if (!assignedKey) return;

      handleSaveShortcuts({
        ...activeShortcuts,
        [editingShortcut]: assignedKey,
      });
      setEditingShortcut(null);
    };

    window.addEventListener('keydown', handleWindowKeyDown, true);
    return () => window.removeEventListener('keydown', handleWindowKeyDown, true);
  }, [editingShortcut, activeShortcuts]);


  // Apple UISwitch Toggle
  const AppleToggle = ({
    checked,
    onChange,
    disabled = false,
  }: {
    checked: boolean;
    onChange: (val: boolean) => void;
    disabled?: boolean;
  }) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors duration-250 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:focus-visible:ring-neutral-200 ${
        checked ? 'bg-[#34C759]' : 'bg-neutral-200 dark:bg-neutral-700'
      } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow-md transform transition-transform duration-250 ease-in-out ${
          checked ? '-translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );

  // Live preview calculations for display tab
  let previewBg = 'bg-white text-neutral-900 border-neutral-200';
  let previewHighlight = 'bg-neutral-100 text-neutral-900 border border-neutral-200';
  let previewMuted = 'text-neutral-500';

  if (eyeComfortSettings.colorMode === 'yellow') {
    previewBg = 'bg-[#faf2df] text-amber-950 border-amber-300/80';
    previewHighlight = 'bg-amber-200/80 text-amber-950 border border-amber-300';
    previewMuted = 'text-amber-900/80';
  } else if (eyeComfortSettings.colorMode === 'dark-gray') {
    previewBg = 'bg-[#18181b] text-neutral-100 border-neutral-700/80';
    previewHighlight = 'bg-neutral-800 text-neutral-200 border border-neutral-600';
    previewMuted = 'text-neutral-400';
  }

  // Unified all-in-one settings sections
  const renderAllSettingsSections = () => (
    <div className="max-w-3xl mx-auto space-y-5 pb-3">
      {/* Hidden File Input for Restore */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelectedForRestore}
        accept=".json,application/json,.studybackup"
        multiple
        className="hidden"
      />

      {/* Section 1: نمایشگر و راحتی چشم */}
      <section className="space-y-2">
        <div className="px-1 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-neutral-900 dark:bg-neutral-800 dark:border dark:border-neutral-700/80 text-white dark:text-neutral-100 flex items-center justify-center shadow-xs shrink-0">
            <SolidSunIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-neutral-900 dark:text-neutral-100">
              نمایشگر و راحتی چشم
            </h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              نور، رنگ بهینه کاغذ و فیلترهای ضد خستگی چشم در جلسات طولانی مطالعه
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-2xl shadow-[0_10px_24px_-4px_rgba(0,0,0,0.10),0_3px_8px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_24px_-4px_rgba(0,0,0,0.45)] overflow-hidden divide-y divide-neutral-100/80 dark:divide-neutral-800">
          {/* Dark Mode Toggle */}
          <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
                <Moon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs sm:text-[13px] font-bold text-neutral-900 dark:text-neutral-100 block">
                  حالت تاریک (Dark Mode)
                </span>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5">
                  تغییر ظاهر کلی برنامه به تم تیره برای مطالعه در محیط کم‌نور
                </span>
              </div>
            </div>
            <AppleToggle
              checked={isDarkMode}
              onChange={handleToggleDarkMode}
            />
          </div>

          {/* Paper color modes */}
          <div className="p-3.5 sm:p-4 space-y-3">
            <div>
              <span className="text-xs sm:text-[13px] font-bold text-neutral-900 dark:text-neutral-100 block">
                حالت رنگ و پس‌زمینه صفحات
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5">
                انتخاب رنگ صفحه متناسب با نور محیط
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Mode 1: Normal White */}
              <button
                type="button"
                onClick={() =>
                  onUpdateEyeComfortSettings({
                    ...eyeComfortSettings,
                    colorMode: 'normal',
                  })
                }
                className={`p-3 rounded-xl text-center cursor-pointer flex flex-col items-center justify-between h-28 transition-all ${
                  eyeComfortSettings.colorMode === 'normal'
                    ? 'ring-2 ring-neutral-900 dark:ring-white bg-neutral-100/85 dark:bg-neutral-800 shadow-sm'
                    : 'bg-neutral-100/55 dark:bg-neutral-800/60 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <div className="w-14 h-9 rounded-lg bg-white shadow-[0_3px_10px_rgba(0,0,0,0.08)] flex flex-col justify-center items-center gap-1 p-1.5">
                  <div className="w-9 h-1 bg-neutral-300 rounded-full" />
                  <div className="w-6 h-1 bg-neutral-200 rounded-full" />
                </div>
                <div>
                  <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 block">سفید روز</span>
                  <span className="text-[10px] text-neutral-400 dark:text-neutral-400 block">استاندارد</span>
                </div>
                <div
                  className={`w-3.5 h-3.5 rounded-full flex items-center justify-center ${
                    eyeComfortSettings.colorMode === 'normal'
                      ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                      : 'bg-neutral-200/80 dark:bg-neutral-700'
                  }`}
                >
                  {eyeComfortSettings.colorMode === 'normal' && (
                    <Check className="w-2.5 h-2.5" />
                  )}
                </div>
              </button>

              {/* Mode 2: Yellow Paper */}
              <button
                type="button"
                onClick={() =>
                  onUpdateEyeComfortSettings({
                    ...eyeComfortSettings,
                    colorMode: 'yellow',
                  })
                }
                className={`p-3 rounded-xl text-center cursor-pointer flex flex-col items-center justify-between h-28 transition-all ${
                  eyeComfortSettings.colorMode === 'yellow'
                    ? 'ring-2 ring-neutral-900 dark:ring-amber-400 bg-[#fbf5e6] dark:bg-amber-950/40 shadow-sm'
                    : 'bg-neutral-100/55 dark:bg-neutral-800/60 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <div className="w-14 h-9 rounded-lg bg-[#fcf4de] shadow-[0_3px_10px_rgba(180,130,40,0.16)] flex flex-col justify-center items-center gap-1 p-1.5">
                  <div className="w-9 h-1 bg-amber-800/40 rounded-full" />
                  <div className="w-6 h-1 bg-amber-700/30 rounded-full" />
                </div>
                <div>
                  <span className="text-xs font-bold text-amber-950 dark:text-amber-200 block">کاغذ کتاب</span>
                  <span className="text-[10px] text-amber-800/80 dark:text-amber-300/80 block">ضد خستگی</span>
                </div>
                <div
                  className={`w-3.5 h-3.5 rounded-full flex items-center justify-center ${
                    eyeComfortSettings.colorMode === 'yellow'
                      ? 'bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950'
                      : 'bg-neutral-200/80 dark:bg-neutral-700'
                  }`}
                >
                  {eyeComfortSettings.colorMode === 'yellow' && (
                    <Check className="w-2.5 h-2.5" />
                  )}
                </div>
              </button>

              {/* Mode 3: Dark Gray */}
              <button
                type="button"
                onClick={() =>
                  onUpdateEyeComfortSettings({
                    ...eyeComfortSettings,
                    colorMode: 'dark-gray',
                  })
                }
                className={`p-3 rounded-xl text-center cursor-pointer flex flex-col items-center justify-between h-28 transition-all ${
                  eyeComfortSettings.colorMode === 'dark-gray'
                    ? 'ring-2 ring-neutral-900 dark:ring-white bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                    : 'bg-neutral-100/55 dark:bg-neutral-800/60 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <div className="w-14 h-9 rounded-lg bg-[#222225] dark:ring-1 dark:ring-neutral-700 shadow-[0_3px_10px_rgba(0,0,0,0.22)] flex flex-col justify-center items-center gap-1 p-1.5">
                  <div className="w-9 h-1 bg-neutral-500 rounded-full" />
                  <div className="w-6 h-1 bg-neutral-600 rounded-full" />
                </div>
                <div>
                  <span
                    className={`text-xs font-bold block ${
                      eyeComfortSettings.colorMode === 'dark-gray'
                        ? 'text-white'
                        : 'text-neutral-900 dark:text-neutral-100'
                    }`}
                  >
                    طوسی شب
                  </span>
                  <span className="text-[10px] text-neutral-400 block">تاریک ملایم</span>
                </div>
                <div
                  className={`w-3.5 h-3.5 rounded-full flex items-center justify-center ${
                    eyeComfortSettings.colorMode === 'dark-gray'
                      ? 'bg-white text-neutral-900'
                      : 'bg-neutral-200/80 dark:bg-neutral-700'
                  }`}
                >
                  {eyeComfortSettings.colorMode === 'dark-gray' && (
                    <Check className="w-2.5 h-2.5" />
                  )}
                </div>
              </button>
            </div>
          </div>

          {/* Brightness Slider */}
          <div className="p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sun className="w-4 h-4 text-neutral-700 dark:text-neutral-300" />
                <div>
                  <span className="text-xs sm:text-[13px] font-bold text-neutral-900 dark:text-neutral-100 block">
                    روشنایی نمایشگر و جزوه
                  </span>
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5">
                    تنظیم شدت نور متناسب با روشنایی محیط اتاق
                  </span>
                </div>
              </div>
              <span className="text-xs font-mono font-bold text-neutral-900 dark:text-neutral-100 tabular-nums bg-neutral-100/90 dark:bg-neutral-800 px-3 py-1 rounded-lg">
                {eyeComfortSettings.brightness}%
              </span>
            </div>

            <AppleCapsuleSlider
              value={Math.min(100, eyeComfortSettings.brightness)}
              min={30}
              max={100}
              step={1}
              onChange={(val) =>
                onUpdateEyeComfortSettings({
                  ...eyeComfortSettings,
                  brightness: Math.min(100, val),
                })
              }
              color="neutral"
              unit="%"
              leftIcon={<Sun className="w-4 h-4 text-neutral-400" />}
              rightIcon={<Sun className="w-5 h-5 text-neutral-400" />}
            />
          </div>

          {/* Warmth Slider (Active when Book Paper is chosen) */}
          {eyeComfortSettings.colorMode === 'yellow' && (
            <div className="p-3.5 sm:p-4 space-y-3 bg-neutral-50/50 dark:bg-neutral-800/40">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs sm:text-[13px] font-bold text-neutral-900 dark:text-neutral-100 block">
                    گرمای رنگ زرد کاغذ
                  </span>
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5">
                    کاهش نور آبی برای حفظ شادابی چشم و تمرکز پایدار
                  </span>
                </div>
                <span className="text-[11px] font-mono font-bold text-neutral-800 dark:text-neutral-100 tabular-nums bg-white dark:bg-neutral-800 shadow-xs px-2.5 py-0.5 rounded-lg">
                  {eyeComfortSettings.warmth}%
                </span>
              </div>

              <AppleCapsuleSlider
                value={eyeComfortSettings.warmth}
                min={0}
                max={100}
                step={1}
                onChange={(val) =>
                  onUpdateEyeComfortSettings({
                    ...eyeComfortSettings,
                    warmth: val,
                  })
                }
                color="neutral"
                unit="%"
              />
            </div>
          )}

          {/* Live Reading Mode Preview */}
          <div className="p-3.5 sm:p-4 space-y-2 bg-neutral-50/40 dark:bg-neutral-950/40">
            <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 block">
              پیش‌نمایش بلادرنگ نمونه متن مطالعه
            </span>
            <div
              className={`relative p-3 sm:p-3.5 rounded-xl border transition-all overflow-hidden ${previewBg}`}
              style={
                eyeComfortSettings.brightness < 100
                  ? { filter: `brightness(${eyeComfortSettings.brightness}%)` }
                  : undefined
              }
            >
              <div className="flex items-center justify-between text-[11px] font-bold mb-1.5">
                <span>فصل اول: ساختار یادگیری و تمرکز عمیق</span>
                <span className={`text-[10px] ${previewMuted}`}>صفحه 1 از 24</span>
              </div>
              <p className="text-[11px] sm:text-xs leading-relaxed mb-2">
                تحقیقات نشان می‌دهد تنظیم بهینه نور صفحه متناسب با روشنایی محیط، خستگی عضله‌های
                چشم را تا 65 درصد کاهش داده و بازدهی جلسات مطالعه را به حداکثر می‌رساند.
              </p>
              <div className={`p-2.5 rounded-lg text-[11px] font-medium ${previewHighlight}`}>
                نکته کلیدی: هر 45 دقیقه به مدت 20 ثانیه به فاصله‌ای دور نگاه کنید تا چشم استراحت
                کند.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: ابزارها و نشانه‌گذاری */}
      <section className="space-y-2">
        <div className="px-1 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-neutral-900 dark:bg-neutral-800 dark:border dark:border-neutral-700/80 text-white dark:text-neutral-100 flex items-center justify-center shadow-xs shrink-0">
            <SolidPenIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-neutral-900 dark:text-neutral-100">
              ابزارها و نشانه‌گذاری
            </h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              تنظیم موقعیت نوار ابزار شناور، عملکرد قلم، هایلایتر، خط‌کش و ذخیره‌سازی جزوه‌ها
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-2xl shadow-[0_10px_24px_-4px_rgba(0,0,0,0.10),0_3px_8px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_24px_-4px_rgba(0,0,0,0.45)] overflow-hidden divide-y divide-neutral-100/80 dark:divide-neutral-800">
          {/* Capsule Position Selector */}
          <div className="p-3.5 sm:p-4 space-y-3">
            <div>
              <span className="text-xs sm:text-[13px] font-bold text-neutral-900 dark:text-neutral-100 block">
                موقعیت کپسول ابزار روی صفحه
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5">
                انتخاب محل قرارگیری نوار شناور ابزارها (بالای صفحه، پایین یا گوشه‌ها)
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
              {[
                {
                  id: 'bottom-center' as const,
                  label: 'پایین (افقی - وسط)',
                  desc: 'افقی وسط پایین صفحه',
                  isVertical: false,
                  pillClass: 'bottom-1 left-1/2 -translate-x-1/2 w-7 h-1.5 rounded-full',
                },
                {
                  id: 'top-center' as const,
                  label: 'بالا (افقی - وسط)',
                  desc: 'افقی وسط بالای صفحه',
                  isVertical: false,
                  pillClass: 'top-1 left-1/2 -translate-x-1/2 w-7 h-1.5 rounded-full',
                },
                {
                  id: 'right-center' as const,
                  label: 'لبه راست (عمودی)',
                  desc: 'عمودی وسط لبه راست',
                  isVertical: true,
                  pillClass: 'top-1/2 -translate-y-1/2 right-1.5 w-1.5 h-6 rounded-full',
                },
                {
                  id: 'left-center' as const,
                  label: 'لبه چپ (عمودی)',
                  desc: 'عمودی وسط لبه چپ',
                  isVertical: true,
                  pillClass: 'top-1/2 -translate-y-1/2 left-1.5 w-1.5 h-6 rounded-full',
                },
              ].map((item) => {
                const isSelected = capsulePos === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectCapsulePos(item.id)}
                    className={`p-2 sm:p-2.5 rounded-xl text-right cursor-pointer flex flex-col justify-between transition-all ios-spring-card ${
                      isSelected
                        ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 shadow-[0_6px_16px_-4px_rgba(0,0,0,0.24)]'
                        : 'bg-neutral-100/80 dark:bg-neutral-800/75 hover:bg-neutral-200/75 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
                    }`}
                  >
                    <div
                      className={`w-full h-9 rounded-lg mb-2 relative overflow-hidden transition-colors ${
                        isSelected ? 'bg-neutral-800 dark:bg-neutral-200' : 'bg-white dark:bg-neutral-900 shadow-2xs'
                      }`}
                    >
                      <div
                        className={`w-3/5 h-1 rounded mx-auto mt-1.5 ${
                          isSelected ? 'bg-neutral-700 dark:bg-neutral-300' : 'bg-neutral-100 dark:bg-neutral-800'
                        }`}
                      />
                      <div
                        className={`w-2/5 h-1 rounded mx-auto mt-1 ${
                          isSelected ? 'bg-neutral-700 dark:bg-neutral-300' : 'bg-neutral-100 dark:bg-neutral-800'
                        }`}
                      />
                      <div
                        className={`absolute shadow-xs ${item.pillClass} ${
                          isSelected ? 'bg-white dark:bg-neutral-900 ring-1 ring-neutral-400' : 'bg-neutral-900 dark:bg-neutral-200'
                        }`}
                      />
                    </div>

                    <div className="flex items-center justify-between w-full">
                      <span className="text-[10px] sm:text-[11px] font-bold truncate">{item.label}</span>
                      {isSelected && <Check className="w-3 h-3 text-white dark:text-neutral-950 shrink-0 mr-1" />}
                    </div>
                    <span
                      className={`text-[9px] mt-0.5 line-clamp-1 ${
                        isSelected ? 'text-neutral-300 dark:text-neutral-600' : 'text-neutral-400 dark:text-neutral-500'
                      }`}
                    >
                      {item.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs sm:text-[13px] font-semibold text-neutral-900 dark:text-neutral-100 block">
                صاف کردن خودکار خطوط هایلایتر
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5">
                خطوط هایلایت کشیده شده به طور هوشمند روی خط صاف تراز می‌شوند
              </span>
            </div>
            <AppleToggle
              checked={autoStraighten}
              onChange={handleToggleAutoStraighten}
            />
          </div>

          <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs sm:text-[13px] font-semibold text-neutral-900 dark:text-neutral-100 block">
                قفل زاویه خط‌کش روی 90 درجه
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5">
                خطوط رسم شده با خط‌کش به صورت افقی یا عمودی دقیق ثبت می‌شوند
              </span>
            </div>
            <AppleToggle
              checked={rulerLock90}
              onChange={handleToggleRulerLock90}
            />
          </div>

          <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs sm:text-[13px] font-semibold text-neutral-900 dark:text-neutral-100 block">
                ذخیره خودکار تغییرات در هنگام خروج
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5">
                یادداشت‌ها و خطوط رسم‌شده بدون نیاز به تایید دستی روی جزوه ذخیره می‌شوند
              </span>
            </div>
            <AppleToggle
              checked={autoSaveOnExit}
              onChange={handleToggleAutoSave}
            />
          </div>

          <div className="p-3 sm:p-3.5 bg-neutral-50/60 dark:bg-neutral-800/40 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-neutral-600 dark:text-neutral-400 shrink-0 mt-0.5" />
            <div className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
              برای تغییر رنگ یا ضخامت هر ابزار (قلم، هایلایتر، خط‌کش، پاک‌کن)، در نوار ابزار روی
              آیکون آن ابزار <strong className="text-neutral-900 dark:text-neutral-100 font-bold">دوبار کلیک</strong> کنید
              یا از کلیدهای میانبر کیبورد بهره بگیرید.
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: پومودورو و تمرکز */}
      <section className="space-y-2">
        <div className="px-1 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-neutral-900 dark:bg-neutral-800 dark:border dark:border-neutral-700/80 text-white dark:text-neutral-100 flex items-center justify-center shadow-xs shrink-0">
            <SolidTimerIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-neutral-900 dark:text-neutral-100">
              پومودورو و تمرکز
            </h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              تنظیم زمان‌بندی چرخه‌های مطالعه، استراحت، صدای اعلان و هشدار مرورگر
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-2xl shadow-[0_10px_24px_-4px_rgba(0,0,0,0.10),0_3px_8px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_24px_-4px_rgba(0,0,0,0.45)] overflow-hidden divide-y divide-neutral-100/80 dark:divide-neutral-800">
          {/* Focus duration */}
          <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0 flex-1">
              <span className="text-xs sm:text-[13px] font-semibold text-neutral-900 dark:text-neutral-100 block">
                مدت زمان تمرکز (دقیقه)
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5 leading-relaxed">
                مدت زمان هر دور مطالعه بدون حواس‌پرتی
              </span>
            </div>
            <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-lg flex-wrap shrink-0">
              {[15, 20, 25, 30, 45, 50].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() =>
                    handleSavePomodoro({
                      ...localPomodoro,
                      focusDuration: mins,
                    })
                  }
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer tabular-nums ${
                    localPomodoro.focusDuration === mins
                      ? 'bg-white dark:bg-white text-neutral-900 dark:text-neutral-950 shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {mins}
                </button>
              ))}
            </div>
          </div>

          {/* Short break duration */}
          <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0 flex-1">
              <span className="text-xs sm:text-[13px] font-semibold text-neutral-900 dark:text-neutral-100 block">
                استراحت کوتاه (دقیقه)
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5 leading-relaxed">
                فاصله میان هر دور مطالعه
              </span>
            </div>
            <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-lg flex-wrap shrink-0">
              {[3, 5, 8, 10].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() =>
                    handleSavePomodoro({
                      ...localPomodoro,
                      shortBreakDuration: mins,
                    })
                  }
                  className={`px-3 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer tabular-nums ${
                    localPomodoro.shortBreakDuration === mins
                      ? 'bg-white dark:bg-white text-neutral-900 dark:text-neutral-950 shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {mins}
                </button>
              ))}
            </div>
          </div>

          {/* Long break duration */}
          <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0 flex-1">
              <span className="text-xs sm:text-[13px] font-semibold text-neutral-900 dark:text-neutral-100 block">
                استراحت طولانی (دقیقه)
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5 leading-relaxed">
                استراحت عمیق پس از تکمیل چندین دور متوالی
              </span>
            </div>
            <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-lg flex-wrap shrink-0">
              {[15, 20, 30].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() =>
                    handleSavePomodoro({
                      ...localPomodoro,
                      longBreakDuration: mins,
                    })
                  }
                  className={`px-3 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer tabular-nums ${
                    localPomodoro.longBreakDuration === mins
                      ? 'bg-white dark:bg-white text-neutral-900 dark:text-neutral-950 shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {mins}
                </button>
              ))}
            </div>
          </div>

          {/* Auto-start breaks */}
          <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="text-xs sm:text-[13px] font-semibold text-neutral-900 dark:text-neutral-100 block">
                شروع خودکار زمان استراحت
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5 leading-relaxed">
                پس از پایان زمان تمرکز، تایمر استراحت بلافاصله فعال شود
              </span>
            </div>
            <AppleToggle
              checked={localPomodoro.autoStartBreaks}
              onChange={(val) =>
                handleSavePomodoro({
                  ...localPomodoro,
                  autoStartBreaks: val,
                })
              }
            />
          </div>

          {/* Sound Type */}
          <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0 flex-1">
              <span className="text-xs sm:text-[13px] font-semibold text-neutral-900 dark:text-neutral-100 block">
                صدای زنگ پایان زمان
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5 leading-relaxed">
                تن ملایم و آرامش‌بخش اعلان (همراه با تست صدا)
              </span>
            </div>
            <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-lg flex-wrap shrink-0">
              {(
                [
                  { id: 'crystal', label: 'کریستال' },
                  { id: 'zen', label: 'ذن' },
                  { id: 'marimba', label: 'ماریمبا' },
                  { id: 'bell', label: 'زنگوله' },
                ] as { id: PomodoroSound; label: string }[]
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    handleSavePomodoro({
                      ...localPomodoro,
                      soundType: s.id,
                    });
                    playMinimalPomodoroSound(s.id, localPomodoro.soundVolume);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                    localPomodoro.soundType === s.id
                      ? 'bg-white dark:bg-white text-neutral-900 dark:text-neutral-950 shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Browser Notifications */}
          <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs sm:text-[13px] font-semibold text-neutral-900 dark:text-neutral-100 block">
                اعلان‌های مرورگر
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5">
                نمایش اعلان سیستم هنگام کار در تب‌های دیگر
              </span>
            </div>
            <AppleToggle
              checked={localPomodoro.browserNotifications}
              onChange={(val) => {
                if (val && 'Notification' in window) {
                  Notification.requestPermission();
                }
                handleSavePomodoro({
                  ...localPomodoro,
                  browserNotifications: val,
                });
              }}
            />
          </div>
        </div>
      </section>

      {/* Section 4: کلیدهای میانبر */}
      <section className="space-y-2">
        <div className="px-1 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-neutral-900 dark:bg-neutral-800 dark:border dark:border-neutral-700/80 text-white dark:text-neutral-100 flex items-center justify-center shadow-xs shrink-0">
              <SolidKeyboardIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-neutral-900 dark:text-neutral-100">
                کلیدهای میانبر
              </h3>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                برای تغییر هر کلید روی آن کلیک کنید و سپس کلید جدید را روی کیبورد فشار دهید.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetShortcutsInternal}
            className="px-3 py-1.5 text-[11px] text-neutral-700 dark:text-neutral-200 hover:text-neutral-900 dark:hover:text-white bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 dark:border dark:border-neutral-700/70 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
          >
            <RotateCcw className="w-3 h-3" />
            <span>بازنشانی پیش‌فرض</span>
          </button>
        </div>

        {duplicateInfo.hasDuplicates && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-300 text-[11px] flex items-start gap-2 shadow-2xs">
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-bold block">تداخل کلیدهای میانبر شناسایی شد!</span>
              <p className="text-[11px] text-red-600 dark:text-red-300 leading-relaxed">
                کلیدهای قرمز شده برای بیش از یک ابزار انتخاب شده‌اند (
                {duplicateInfo.duplicates
                  .map((d) => `«${formatShortcutLabel(d.key)}»`)
                  .join('، ')}
                ). لطفاً برای عملکرد صحیح، برای هر ابزار کلید مجزایی تعیین کنید.
              </p>
            </div>
          </div>
        )}

        <div className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-2xl shadow-[0_10px_24px_-4px_rgba(0,0,0,0.10),0_3px_8px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_24px_-4px_rgba(0,0,0,0.45)] overflow-hidden divide-y divide-neutral-100/80 dark:divide-neutral-800">
          {[
            { id: 'hand' as const, label: 'ابزار دست (جابجایی)', icon: FlatHandIcon },
            { id: 'select' as const, label: 'ابزار انتخاب و حرکت دادن', icon: MousePointer },
            { id: 'pen' as const, label: 'قلم یادداشت‌برداری', icon: PenTool },
            { id: 'highlighter' as const, label: 'هایلایتر متن', icon: Highlighter },
            { id: 'ruler' as const, label: 'خط‌کش و آندرلاین', icon: Ruler },
            { id: 'eraser' as const, label: 'پاک‌کن خطوط', icon: Eraser },
            { id: 'stickyNote' as const, label: 'یادداشت چسبان', icon: StickyNote },
            { id: 'quickNotes' as const, label: 'دفترچه یادداشت اصلی (در فایل باز)', icon: Edit3 },
          ].map((item) => {
            const Icon = item.icon;
            const currentKey = activeShortcuts[item.id] || '';
            const isEditing = editingShortcut === item.id;
            const conflicts = duplicateInfo.byTool[item.id] || [];
            const isDuplicate = conflicts.length > 0;

            return (
              <div
                key={item.id}
                className={`p-3 sm:p-3.5 flex items-center justify-between gap-3 transition-colors ${
                  isDuplicate && !isEditing ? 'bg-red-50/70 dark:bg-red-950/35' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isDuplicate && !isEditing
                        ? 'bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs sm:text-[13px] font-semibold text-neutral-900 dark:text-neutral-100 block">
                      {item.label}
                    </span>
                    {isDuplicate && !isEditing && (
                      <span className="text-[10px] font-medium text-red-600 dark:text-red-400 flex items-center gap-1 mt-0.5">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span>
                          تکراری با: {conflicts.map((t) => TOOL_SHORTCUT_LABELS[t]).join('، ')}
                        </span>
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  dir="ltr"
                  onClick={() => setEditingShortcut(isEditing ? null : item.id)}
                  className={`min-w-16 px-2.5 py-1.5 rounded-lg font-mono font-bold text-[11px] transition-all cursor-pointer flex items-center justify-center shrink-0 ${
                    isEditing
                      ? 'bg-amber-500 text-white shadow-sm ring-2 ring-amber-300 dark:ring-amber-500/50 animate-pulse'
                      : isDuplicate
                      ? 'bg-red-100 dark:bg-red-950/70 hover:bg-red-200/80 dark:hover:bg-red-900/70 text-red-700 dark:text-red-300 border border-red-400 dark:border-red-700 ring-2 ring-red-200 dark:ring-red-900/60'
                      : 'bg-neutral-100/90 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 dark:border dark:border-neutral-700/70 shadow-2xs'
                  }`}
                >
                  {isEditing ? 'فشار دهید...' : formatShortcutLabel(currentKey)}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 5: حافظه و داده‌ها */}
      <section className="space-y-2">
        <div className="px-1 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-neutral-900 dark:bg-neutral-800 dark:border dark:border-neutral-700/80 text-white dark:text-neutral-100 flex items-center justify-center shadow-xs shrink-0">
            <SolidStorageIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-neutral-900 dark:text-neutral-100">
              حافظه و داده‌ها
            </h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              مدیریت فضای ذخیره‌سازی، پشتیبان‌گیری کامل و بازیابی تمام فایل‌ها و یادداشت‌ها
            </p>
          </div>
        </div>

        {/* Success notification banners */}
        {exportSuccessInfo && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 dark:border dark:border-emerald-900/70 shadow-[0_6px_16px_-4px_rgba(16,185,129,0.16)] text-emerald-800 dark:text-emerald-200 text-[11px] flex items-center justify-between gap-2.5 animate-ios-jelly">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                فایل پشتیبان کامل با موفقیت دانلود شد ({exportSuccessInfo.filesCount} فایل، {exportSuccessInfo.stickyNotesCount} استیکی‌نوت).
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExportSuccessInfo(null)}
              className="p-1 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg text-emerald-700 dark:text-emerald-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {restoreSuccessStats && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 dark:border dark:border-emerald-900/70 shadow-[0_6px_16px_-4px_rgba(16,185,129,0.16)] text-emerald-800 dark:text-emerald-200 text-[11px] flex items-center justify-between gap-2.5 animate-ios-jelly">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                اطلاعات با موفقیت بازیابی شد ({restoreSuccessStats.filesRestored} فایل، {restoreSuccessStats.stickyNotesRestored} استیکی‌نوت، {restoreSuccessStats.notesRestored} یادداشت).
              </span>
            </div>
            <button
              type="button"
              onClick={() => setRestoreSuccessStats(null)}
              className="p-1 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg text-emerald-700 dark:text-emerald-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-2xl shadow-[0_10px_24px_-4px_rgba(0,0,0,0.10),0_3px_8px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_24px_-4px_rgba(0,0,0,0.45)] overflow-hidden divide-y divide-neutral-100/80 dark:divide-neutral-800">
          {/* 1. دانلود همه چی کامل */}
          <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-50/50 dark:hover:bg-neutral-800/40 transition-colors">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0 shadow-2xs">
                <Download className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <span className="text-xs sm:text-[13px] font-bold text-neutral-900 dark:text-neutral-100 block leading-snug">
                  دانلود همه چی کامل (JSON)
                </span>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  خروجی جامع در قالب فایل JSON شامل تمام فایل‌های PDF، یادداشت‌ها، استیکی‌نوت‌ها و تنظیمات
                </p>
                {isExportingFullBackup && (
                  <div className="pt-1 space-y-1 max-w-md">
                    <div className="flex items-center justify-between text-[10px] text-neutral-600 dark:text-neutral-300 font-medium">
                      <span>{exportProgressText || 'در حال آماده‌سازی فایل‌ها...'}</span>
                    </div>
                    <div className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-full h-1.5 overflow-hidden">
                      <div className="bg-neutral-900 dark:bg-white h-1.5 rounded-full animate-pulse w-full"></div>
                    </div>
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadFullBackup}
              disabled={isExportingFullBackup}
              className="w-full sm:w-36 h-9 px-3 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 active:scale-[0.99] text-white dark:text-neutral-950 text-[11px] font-bold rounded-lg cursor-pointer shadow-xs flex items-center justify-center gap-1.5 shrink-0 transition-all disabled:opacity-60 disabled:cursor-not-allowed text-center"
            >
              {isExportingFullBackup ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>در حال دریافت...</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>دانلود همه چی کامل</span>
                </>
              )}
            </button>
          </div>

          {/* 2. بازیابی */}
          <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-50/50 dark:hover:bg-neutral-800/40 transition-colors">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0 shadow-2xs">
                <Upload className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <span className="text-xs sm:text-[13px] font-bold text-neutral-900 dark:text-neutral-100 block leading-snug">
                  بازیابی از فایل JSON
                </span>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  انتخاب یک یا چند فایل پشتیبان (.json) برای بازگردانی و ادغام خودکار اطلاعات
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full sm:w-36 h-9 px-3 bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 active:bg-emerald-800 active:scale-[0.99] text-white text-[11px] font-bold rounded-lg cursor-pointer shadow-xs flex items-center justify-center gap-1.5 shrink-0 transition-all text-center"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>بازیابی</span>
            </button>
          </div>
        </div>

        {/* Clean Minimal Restore Confirmation Modal */}
        {inspectModalOpen && inspectionResult && (
          <div className="fixed inset-0 z-[100] bg-black/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div
              dir="rtl"
              className="w-full max-w-md bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.65)] overflow-hidden animate-ios-modal flex flex-col"
            >
              {/* Modal Header */}
              <div className="p-4 sm:p-5 flex items-center justify-between bg-white dark:bg-neutral-900">
                <div className="flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h4 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">تایید بازیابی اطلاعات</h4>
                </div>
                <button
                  type="button"
                  disabled={isRestoring}
                  onClick={() => setInspectModalOpen(false)}
                  className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="px-4 sm:px-5 pb-4 space-y-3.5 text-xs">
                {inspectionResult.isValid ? (
                  <>
                    <div className="p-3.5 bg-neutral-100/80 dark:bg-neutral-800/80 rounded-2xl space-y-1.5 text-neutral-600 dark:text-neutral-400">
                      {selectedBackupFiles.length > 1 && (
                        <div className="flex justify-between">
                          <span>فایل‌های پشتیبان انتخاب‌شده:</span>
                          <strong className="text-emerald-700 dark:text-emerald-400">{selectedBackupFiles.length} فایل JSON</strong>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>فایل‌های درسی:</span>
                        <strong className="text-neutral-900 dark:text-neutral-100">{inspectionResult.stats.filesCount} فایل</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>استیکی‌نوت‌ها:</span>
                        <strong className="text-amber-700 dark:text-amber-400">{inspectionResult.stats.stickyNotesCount} عدد</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>یادداشت‌های متنی:</span>
                        <strong className="text-neutral-900 dark:text-neutral-100">{inspectionResult.stats.notesCount} مورد</strong>
                      </div>
                    </div>

                    {/* Mode selection */}
                    <div className="space-y-1.5">
                      <span className="font-semibold text-neutral-700 dark:text-neutral-300 block">شیوه بازیابی:</span>
                      <div className="space-y-2">
                        <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-neutral-100/75 dark:bg-neutral-800/70 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors">
                          <input
                            type="radio"
                            name="restoreMode"
                            checked={restoreMode === 'merge'}
                            onChange={() => setRestoreMode('merge')}
                            className="text-emerald-600"
                          />
                          <div>
                            <span className="font-bold text-neutral-900 dark:text-neutral-100 block">ترکیب و ادغام با فایل‌های فعلی (پیشنهادی)</span>
                            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block">تمام فایل‌ها، استیکی‌نوت‌ها و هایلایت‌های قبلی حفظ شده و با بکاپ جدید ادغام می‌شوند</span>
                          </div>
                        </label>
                        <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-neutral-100/75 dark:bg-neutral-800/70 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors">
                          <input
                            type="radio"
                            name="restoreMode"
                            checked={restoreMode === 'replace'}
                            onChange={() => setRestoreMode('replace')}
                            className="text-emerald-600"
                          />
                          <div>
                            <span className="font-bold text-neutral-900 dark:text-neutral-100 block">جایگزینی کامل (Clean Restore)</span>
                            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block">تمام فایل‌ها و استیکی‌نوت‌های فعلی برنامه پاک شده و فقط اطلاعات این بکاپ جایگزین می‌شود</span>
                          </div>
                        </label>
                      </div>
                    </div>

                    {isRestoring && (
                      <div className="p-3 rounded-xl bg-neutral-900 dark:bg-neutral-800 text-white flex items-center gap-2 text-xs">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                        <span>{restoreProgressText || 'در حال بازیابی فایل‌ها...'}</span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 space-y-1">
                    <span className="font-bold block">فایل پشتیبان نامعتبر است:</span>
                    <p>{inspectionResult.errorMessage || 'قالب این فایل معتبر نیست.'}</p>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-3.5 bg-neutral-100/60 dark:bg-neutral-950/60 dark:border-t dark:border-neutral-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isRestoring}
                  onClick={() => setInspectModalOpen(false)}
                  className="px-3.5 py-1.5 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-semibold rounded-xl shadow-2xs cursor-pointer transition-colors"
                >
                  انصراف
                </button>
                {inspectionResult.isValid && (
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={handleExecuteRestore}
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isRestoring ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>در حال اجرا...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3 h-3" />
                        <span>تایید و بازیابی</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Section 6: حالت بهینه */}
      <section className="space-y-2">
        <div className="px-1 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-neutral-900 dark:bg-neutral-800 dark:border dark:border-neutral-700/80 text-white dark:text-neutral-100 flex items-center justify-center shadow-xs shrink-0">
            <SolidBoltIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-neutral-900 dark:text-neutral-100">
              حالت بهینه
            </h3>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              حذف بار گرافیکی و انیمیشن‌ها برای جابه‌جایی فوری و اجرای روان در سیستم‌های ضعیف
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-2xl shadow-[0_10px_24px_-4px_rgba(0,0,0,0.10),0_3px_8px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_24px_-4px_rgba(0,0,0,0.45)] overflow-hidden divide-y divide-neutral-100/80 dark:divide-neutral-800">
          <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-[13px] font-bold text-neutral-900 dark:text-neutral-100">
                  حالت بهینه
                </span>
                {isLightweightMode && (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                    فعال
                  </span>
                )}
              </div>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block mt-0.5 leading-relaxed">
                غیرفعال‌سازی کامل همه انیمیشن‌ها، افکت‌های محوشدگی (Blur)، سایه‌های سنگین، اسکرول نرم و رندر سنگین صفحات PDF برای بالاترین سرعت پاسخ‌گویی
              </span>
            </div>
            <AppleToggle
              checked={isLightweightMode}
              onChange={handleToggleLightweightMode}
            />
          </div>
        </div>
      </section>
    </div>
  );

  // Main Card: Full, spacious, expansive window
  const content = (
    <div
      className={`bg-neutral-100/80 dark:bg-neutral-950 flex flex-col select-none overflow-hidden ${
        isModal
          ? 'w-[96vw] sm:w-[94vw] max-w-5xl h-[86vh] max-h-[760px] rounded-3xl my-auto animate-ios-modal shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.7)] dark:border dark:border-neutral-800'
          : 'w-full h-full rounded-3xl'
      }`}
      dir="rtl"
    >
      {/* Top Header (only shown in modal mode for close affordance) */}
      {isModal && (
        <div className="px-4 sm:px-6 md:px-8 py-3.5 sm:py-5 flex items-center justify-between bg-white dark:bg-neutral-900 dark:border-b dark:border-neutral-800 shadow-[0_6px_22px_-4px_rgba(0,0,0,0.10),0_2px_8px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_6px_22px_-4px_rgba(0,0,0,0.45)] relative z-20 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-neutral-900 dark:bg-neutral-800 dark:border dark:border-neutral-700 text-white flex items-center justify-center shadow-xs shrink-0">
              <Sliders className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-neutral-100">تنظیمات</h2>
              {fileName && (
                <p className="text-[11px] sm:text-xs text-neutral-400 truncate max-w-[200px] sm:max-w-md mt-0.5">
                  سند فعال: {fileName}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-rose-500 hover:bg-rose-600 active:scale-90 text-white flex items-center justify-center cursor-pointer shadow-lg shadow-rose-500/30 ios-spring-btn transition-transform"
                title="خروج و بستن تنظیمات"
                aria-label="خروج و بستن"
              >
                <X className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5]" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Unified Scrollable Content Pane */}
      <div className="flex-1 p-3.5 sm:p-5 md:p-6 overflow-y-auto min-h-0 bg-neutral-100/80 dark:bg-neutral-950">
        {renderAllSettingsSections()}
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-50 bg-black/50 dark:bg-black/75 backdrop-blur-2xs flex items-center justify-center p-2 sm:p-3 md:p-4 overflow-y-auto transition-opacity duration-150">
        {content}
      </div>
    );
  }

  return <div className="w-full h-full">{content}</div>;
};

export const SettingsView = React.memo(SettingsViewComponent);
