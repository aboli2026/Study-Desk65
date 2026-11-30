import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  BarChart2,
  Minus,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  FileCategory,
  PomodoroSession,
  StudyFile,
  StudyTask,
  extractTimestampFromAny,
  toEnglishDigits,
} from '../types';
import { getAllTasksFromStorage } from '../utils/fileStorage';
import {
  CategoryShareItem,
  SessionProgressSummary,
  StudyProgressEntry,
  SubjectShareItem,
  cleanLessonTitle,
  computeDailyStudyStats,
  computeOverallStudyStats,
  computeStudyStreak,
  computeWeeklyStudyStats,
  formatDurationPersian,
  getSessionTimestampMs,
  isStudySession,
  loadStudyProgressHistory,
  toLocalDayKey,
} from '../utils/studyStatsEngine';
import { WeeklyAnalyticsSection } from './WeeklyAnalyticsSection';
import { OverallAnalyticsSection } from './OverallAnalyticsSection';
import { DailyAnalyticsSection } from './DailyAnalyticsSection';
import {
  countDueStickyReviews,
  loadStickyReviewRecords,
} from '../utils/reviewPlanEngine';
import { getSeriesColor } from '../utils/analyticsTheme';

interface AnalyticsViewProps {
  sessions: PomodoroSession[];
  files: StudyFile[];
  onOpenFileAtPage?: (file: StudyFile, pageNumber: number) => void;
  onOpenReviewPlan?: () => void;
}

type StatsPeriod = 'daily' | 'weekly' | 'all';

const DAILY_GOAL_STORAGE_KEY = 'study_daily_goal_minutes';
const DEFAULT_DAILY_GOAL_MINUTES = 240; // 4 hours

function loadDailyGoalMinutes(): number {
  try {
    const raw = localStorage.getItem(DAILY_GOAL_STORAGE_KEY);
    if (!raw) return DEFAULT_DAILY_GOAL_MINUTES;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 15 && parsed <= 1440) {
      return Math.round(parsed);
    }
    return DEFAULT_DAILY_GOAL_MINUTES;
  } catch {
    return DEFAULT_DAILY_GOAL_MINUTES;
  }
}

function loadCategoriesFromStorage(): FileCategory[] {
  try {
    const raw = localStorage.getItem('study_file_categories');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getProgressToneClass(direction: SessionProgressSummary['direction']): string {
  if (direction === 'up') return 'text-emerald-600 dark:text-emerald-400';
  if (direction === 'down') return 'text-amber-600 dark:text-amber-400';
  return 'text-neutral-900 dark:text-neutral-100';
}

const SessionProgressKpiCard: React.FC<{
  progress: SessionProgressSummary;
  className?: string;
  style?: React.CSSProperties;
}> = ({ progress, className = '', style }) => {
  const iconWrapClass =
    progress.direction === 'up'
      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
      : progress.direction === 'down'
        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200';

  return (
    <div
      style={style}
      className={`bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3 ${className}`}
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
            پیشرفت نشست قبلی
          </span>
          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${iconWrapClass}`}>
            {progress.direction === 'up' ? (
              <TrendingUp className="w-5 h-5" />
            ) : progress.direction === 'down' ? (
              <TrendingDown className="w-5 h-5" />
            ) : (
              <Minus className="w-5 h-5" />
            )}
          </div>
        </div>
        <div
          dir="ltr"
          className={`text-xl sm:text-2xl font-extrabold tabular-nums text-right whitespace-nowrap ${getProgressToneClass(
            progress.direction
          )}`}
        >
          {progress.percentLabel}
        </div>
      </div>

      <span className="text-[11px] text-neutral-400 dark:text-neutral-500 block truncate tabular-nums">
        {progress.detailLabel}
      </span>
    </div>
  );
};

type SubjectSortOption = 'minutes' | 'recent' | 'sessions';

const SubjectShareList: React.FC<{
  title: string;
  items: SubjectShareItem[];
  emptyMessage: string;
  onOpenFileAtPage?: (file: StudyFile, pageNumber: number) => void;
  showDetailedMeta?: boolean;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  totalItemsCount?: number;
  categoryOptions?: CategoryShareItem[];
  selectedCategoryId?: string;
  onCategoryChange?: (categoryId: string) => void;
  sortBy?: SubjectSortOption;
  onSortChange?: (sort: SubjectSortOption) => void;
  style?: React.CSSProperties;
}> = ({
  title,
  items,
  emptyMessage,
  onOpenFileAtPage,
  showDetailedMeta = false,
  searchQuery = '',
  onSearchChange,
  totalItemsCount,
  categoryOptions,
  selectedCategoryId = 'all',
  onCategoryChange,
  sortBy = 'minutes',
  onSortChange,
  style,
}) => {
  const effectiveTotal = totalItemsCount ?? items.length;
  const isFiltered = Boolean(searchQuery.trim()) || selectedCategoryId !== 'all';

  return (
    <section
      style={style}
      className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">{title}</h2>
          {effectiveTotal > 0 && (
            <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 tabular-nums shrink-0">
              {isFiltered ? `${items.length} از ${effectiveTotal} درس` : `${effectiveTotal} درس`}
            </span>
          )}
        </div>

        {effectiveTotal > 0 && (onSearchChange || onCategoryChange || onSortChange) && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {onCategoryChange && categoryOptions && categoryOptions.length > 1 && (
              <select
                value={selectedCategoryId}
                onChange={(e) => onCategoryChange(e.target.value)}
                aria-label="فیلتر بر اساس دسته‌بندی"
                className="h-8 px-2.5 rounded-xl bg-neutral-100/90 dark:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 dark:border dark:border-neutral-700/70 focus:outline-none focus:ring-2 focus:ring-neutral-900/15 dark:focus:ring-white/20 cursor-pointer"
              >
                <option value="all">همه دسته‌ها</option>
                {categoryOptions.map((cat) => (
                  <option key={cat.categoryId} value={cat.categoryId}>
                    {cat.name}
                  </option>
                ))}
              </select>
            )}

            {onSortChange && effectiveTotal > 1 && (
              <select
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value as SubjectSortOption)}
                aria-label="مرتب‌سازی درس‌ها"
                className="h-8 px-2.5 rounded-xl bg-neutral-100/90 dark:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 dark:border dark:border-neutral-700/70 focus:outline-none focus:ring-2 focus:ring-neutral-900/15 dark:focus:ring-white/20 cursor-pointer"
              >
                <option value="minutes">بیشترین زمان</option>
                <option value="recent">جدیدترین مطالعه</option>
                <option value="sessions">بیشترین نشست</option>
              </select>
            )}

            {onSearchChange && effectiveTotal > 3 && (
              <div className="relative flex-1 sm:flex-initial sm:w-48">
                <Search className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="جستجوی درس..."
                  aria-label="جستجوی درس"
                  className="w-full h-8 pr-8 pl-7 rounded-xl bg-neutral-100/90 dark:bg-neutral-800 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 dark:border dark:border-neutral-700/70 focus:outline-none focus:ring-2 focus:ring-neutral-900/15 dark:focus:ring-white/20 transition-shadow"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="پاک کردن جستجو"
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="py-8 text-center text-xs text-neutral-500 dark:text-neutral-400 bg-neutral-100/70 dark:bg-neutral-800/60 rounded-2xl">
          {isFiltered ? 'درسی مطابق با فیلتر یا جستجوی شما یافت نشد.' : emptyMessage}
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item, idx) => {
            const hasPages = Boolean(item.file?.pageCount && item.file.pageCount > 0);
            const currentPage = item.file?.currentPage || 1;
            const seriesColor = getSeriesColor(idx);

            return (
              <div key={item.key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-xs sm:text-[13px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seriesColor.dot}`} />
                    {onOpenFileAtPage && item.file ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenFileAtPage(item.file!, item.file!.currentPage || 1)
                        }
                        className="font-bold text-neutral-900 dark:text-neutral-100 hover:underline truncate cursor-pointer text-right"
                      >
                        {item.title}
                      </button>
                    ) : (
                      <span className="font-bold text-neutral-900 dark:text-neutral-100 truncate">{item.title}</span>
                    )}
                    {item.categoryName && (
                      <span className="text-[11px] text-neutral-400 dark:text-neutral-500 shrink-0 hidden sm:inline">
                        · {item.categoryName}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 tabular-nums text-xs whitespace-nowrap">
                    <span className="font-bold text-neutral-900 dark:text-neutral-100">
                      {formatDurationPersian(item.minutes)}
                    </span>
                    <span className="text-neutral-400 dark:text-neutral-500">·</span>
                    <span className="font-semibold text-neutral-600 dark:text-neutral-400 w-9 text-left">
                      {item.sharePercent}%
                    </span>
                  </div>
                </div>

                <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${seriesColor.bar}`}
                    style={{ width: `${Math.min(100, Math.max(3, item.sharePercent))}%` }}
                  />
                </div>

                {showDetailedMeta && (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums">
                    <div className="min-w-0 truncate whitespace-nowrap">
                      <span>{item.sessionCount} نشست</span>
                      {item.lastStudiedLabel && (
                        <span> · آخرین مطالعه: {item.lastStudiedLabel}</span>
                      )}
                      {hasPages && (
                        <span>
                          {' '}
                          · صفحه {currentPage} از {item.file!.pageCount}
                        </span>
                      )}
                    </div>

                    {hasPages && (
                      <span className="shrink-0 whitespace-nowrap font-bold text-indigo-600 dark:text-indigo-400">
                        پیشروی جزوه:{' '}
                        {Math.min(
                          100,
                          Math.round((currentPage / item.file!.pageCount!) * 100)
                        )}
                        %
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export const AnalyticsView: React.FC<AnalyticsViewProps> = React.memo(({
  sessions,
  files,
  onOpenFileAtPage,
  onOpenReviewPlan,
}) => {
  const [statsPeriod, setStatsPeriod] = useState<StatsPeriod>('daily');
  const [dailyOffsetDays, setDailyOffsetDays] = useState<number>(0);
  const [weeklyOffsetWeeks, setWeeklyOffsetWeeks] = useState<number>(0);
  const [categories, setCategories] = useState<FileCategory[]>(() =>
    loadCategoriesFromStorage()
  );
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(() =>
    loadDailyGoalMinutes()
  );
  const [tasks, setTasks] = useState<StudyTask[]>(() => getAllTasksFromStorage());
  const [subjectQuery, setSubjectQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [subjectSortBy, setSubjectSortBy] = useState<SubjectSortOption>('minutes');
  const [exportSuccess, setExportSuccess] = useState(false);
  const exportTimeoutRef = useRef<number | null>(null);
  const [progressHistory, setProgressHistory] = useState<StudyProgressEntry[]>(() =>
    loadStudyProgressHistory()
  );
  const [reviewRecords, setReviewRecords] = useState(() => loadStickyReviewRecords());

  useEffect(() => {
    const RELEVANT_STORAGE_KEYS = new Set([
      'study_file_categories',
      'study_daily_goal_minutes',
      'study_progress_history',
      'study_workspace_tasks',
      'study_sticky_review_records',
    ]);
    const syncCategories = () => {
      setCategories(loadCategoriesFromStorage());
      setDailyGoalMinutes(loadDailyGoalMinutes());
      setProgressHistory(loadStudyProgressHistory());
      setTasks(getAllTasksFromStorage());
      setReviewRecords(loadStickyReviewRecords());
    };
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || RELEVANT_STORAGE_KEYS.has(e.key)) {
        syncCategories();
      }
    };
    const syncProgress = () => {
      setProgressHistory(loadStudyProgressHistory());
    };
    const syncTasks = () => {
      setTasks(getAllTasksFromStorage());
    };
    const syncReviews = () => {
      setReviewRecords(loadStickyReviewRecords());
    };
    window.addEventListener('study_files_updated', syncCategories);
    window.addEventListener('study_workspace_data_restored', syncCategories);
    window.addEventListener('study_progress_history_updated', syncProgress);
    window.addEventListener('study_tasks_updated', syncTasks);
    window.addEventListener('study_sticky_reviews_updated', syncReviews);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('study_files_updated', syncCategories);
      window.removeEventListener('study_workspace_data_restored', syncCategories);
      window.removeEventListener('study_progress_history_updated', syncProgress);
      window.removeEventListener('study_tasks_updated', syncTasks);
      window.removeEventListener('study_sticky_reviews_updated', syncReviews);
      window.removeEventListener('storage', handleStorage);
      if (exportTimeoutRef.current !== null) {
        window.clearTimeout(exportTimeoutRef.current);
      }
    };
  }, []);

  const updateDailyGoal = (nextMinutes: number) => {
    const clamped = Math.max(30, Math.min(960, Math.round(nextMinutes)));
    setDailyGoalMinutes(clamped);
    try {
      localStorage.setItem(DAILY_GOAL_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
  };

  const selectedDailyDate = useMemo(() => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + dailyOffsetDays);
    return d;
  }, [dailyOffsetDays]);

  const dailyStats = useMemo(() => {
    if (statsPeriod !== 'daily') return null;
    return computeDailyStudyStats(sessions, files, categories, selectedDailyDate, progressHistory);
  }, [statsPeriod, sessions, files, categories, selectedDailyDate, progressHistory]);

  const selectedWeeklyEndDate = useMemo(() => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + weeklyOffsetWeeks * 7);
    return d;
  }, [weeklyOffsetWeeks]);

  const weeklyStats = useMemo(() => {
    if (statsPeriod !== 'weekly') return null;
    return computeWeeklyStudyStats(
      sessions,
      files,
      categories,
      selectedWeeklyEndDate,
      progressHistory
    );
  }, [statsPeriod, sessions, files, categories, selectedWeeklyEndDate, progressHistory]);

  const overallStats = useMemo(() => {
    if (statsPeriod !== 'all') return null;
    return computeOverallStudyStats(
      sessions,
      files,
      categories,
      dailyGoalMinutes,
      new Date(),
      progressHistory
    );
  }, [statsPeriod, sessions, files, categories, dailyGoalMinutes, progressHistory]);

  const effectiveSelectedCategoryId = useMemo(() => {
    if (selectedCategoryId === 'all' || !overallStats) return 'all';
    return overallStats.categoryShares.some((c) => c.categoryId === selectedCategoryId)
      ? selectedCategoryId
      : 'all';
  }, [selectedCategoryId, overallStats]);

  const filteredOverallSubjects = useMemo(() => {
    if (!overallStats) return [];
    const q = subjectQuery.trim().toLowerCase();
    const list = overallStats.subjectShares.filter((item) => {
      if (effectiveSelectedCategoryId !== 'all') {
        const itemCatId = item.categoryId || '__uncategorized__';
        if (itemCatId !== effectiveSelectedCategoryId) return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.categoryName && item.categoryName.toLowerCase().includes(q))
      );
    });

    if (subjectSortBy === 'recent') {
      return [...list].sort(
        (a, b) => (b.lastStudiedMs || 0) - (a.lastStudiedMs || 0) || b.minutes - a.minutes
      );
    }
    if (subjectSortBy === 'sessions') {
      return [...list].sort(
        (a, b) => b.sessionCount - a.sessionCount || b.minutes - a.minutes
      );
    }
    return list;
  }, [overallStats, subjectQuery, effectiveSelectedCategoryId, subjectSortBy]);

  const handleExportOverallCsv = () => {
    const valid = sessions
      .filter((s) => isStudySession(s) && getSessionTimestampMs(s) > 0)
      .sort((a, b) => getSessionTimestampMs(b) - getSessionTimestampMs(a));

    const escapeCsv = (val: string | number) => {
      const str = String(val ?? '').replace(/"/g, '""');
      return `"${str}"`;
    };

    const dateFmt = new Intl.DateTimeFormat('fa-IR-u-nu-latn', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const timeFmt = new Intl.DateTimeFormat('fa-IR-u-nu-latn', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const rows: string[] = [
      ['تاریخ', 'ساعت', 'عنوان درس', 'مدت (دقیقه)', 'نوع ثبت'].map(escapeCsv).join(','),
    ];

    for (const s of valid) {
      const ms = getSessionTimestampMs(s);
      const d = new Date(ms);
      const title = s.fileName ? cleanLessonTitle(s.fileName) : 'مطالعه آزاد و یادداشت';
      const sourceLabel =
        s.source === 'note' || s.type === 'note-study'
          ? 'کارت یادداشت'
          : s.source === 'sticky' || s.type === 'sticky-study'
            ? 'استیکی نوت'
            : 'مطالعه جزوه';
      rows.push(
        [
          toEnglishDigits(dateFmt.format(d)),
          toEnglishDigits(timeFmt.format(d)),
          title,
          Math.round(s.durationMinutes),
          sourceLabel,
        ]
          .map(escapeCsv)
          .join(',')
      );
    }

    const blob = new Blob(['\uFEFF' + rows.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `study-report-${toLocalDayKey(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportSuccess(true);
    if (exportTimeoutRef.current !== null) {
      window.clearTimeout(exportTimeoutRef.current);
    }
    exportTimeoutRef.current = window.setTimeout(() => {
      setExportSuccess(false);
      exportTimeoutRef.current = null;
    }, 2500);
  };

  const studyStreak = useMemo(
    () => computeStudyStreak(sessions, new Date()),
    [sessions]
  );

  const dailyGoalPercent = useMemo(() => {
    if (dailyGoalMinutes <= 0 || !dailyStats) return 0;
    return Math.min(100, Math.round((dailyStats.totalMinutes / dailyGoalMinutes) * 100));
  }, [dailyStats, dailyGoalMinutes]);

  const selectedDayCompletedTasksCount = useMemo(() => {
    const targetKey = toLocalDayKey(selectedDailyDate);
    let count = 0;
    for (const task of tasks) {
      if (!task.completed) continue;
      const ts = extractTimestampFromAny(task.id, task.completedTimestamp || task.completedAt);
      if (ts > 0 && toLocalDayKey(new Date(ts)) === targetKey) {
        count += 1;
      }
    }
    return count;
  }, [tasks, selectedDailyDate]);

  const selectedWeekCompletedTasksCount = useMemo(() => {
    const end = new Date(selectedWeeklyEndDate);
    end.setHours(0, 0, 0, 0);
    const tomorrowMs = new Date(
      end.getFullYear(),
      end.getMonth(),
      end.getDate() + 1
    ).getTime();
    const startMs = new Date(
      end.getFullYear(),
      end.getMonth(),
      end.getDate() - 6
    ).getTime();
    let count = 0;
    for (const task of tasks) {
      if (!task.completed) continue;
      const ts = extractTimestampFromAny(task.id, task.completedTimestamp || task.completedAt);
      if (ts >= startMs && ts < tomorrowMs) {
        count += 1;
      }
    }
    return count;
  }, [tasks, selectedWeeklyEndDate]);

  const totalCompletedTasksCount = useMemo(
    () => tasks.filter((t) => t.completed).length,
    [tasks]
  );

  const dueReviewsCountToday = useMemo(() => {
    if (statsPeriod !== 'daily' || dailyOffsetDays !== 0) return 0;
    return countDueStickyReviews(files, reviewRecords, new Date());
  }, [statsPeriod, dailyOffsetDays, files, reviewRecords]);

  return (
    <div
      className="flex-1 flex flex-col h-full bg-neutral-100/80 dark:bg-neutral-950 overflow-hidden select-none font-sans"
      dir="rtl"
    >
      {/* Top Bar */}
      <header className="bg-white dark:bg-neutral-900 dark:border-b dark:border-neutral-800 shadow-[0_8px_24px_-4px_rgba(0,0,0,0.08),0_2px_8px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_8px_24px_-4px_rgba(0,0,0,0.45)] relative z-10 px-4 sm:px-8 py-4 shrink-0">
        <div className="analytics-rise-in max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center shadow-md shrink-0">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-neutral-900 dark:text-neutral-100 tracking-tight whitespace-nowrap">
                تحلیل عملکرد
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 whitespace-nowrap truncate">
                {statsPeriod === 'daily'
                  ? dailyStats?.dateLabel || ''
                  : statsPeriod === 'weekly'
                    ? weeklyStats?.dateRangeLabel || ''
                    : overallStats?.dateRangeLabel || ''}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 custom-column-scroll">
        <div className="max-w-5xl mx-auto space-y-5">
          <div className="space-y-5">
              {/* Clean Daily / Weekly / All Toggle Bar */}
              <div
                style={{ animationDelay: '30ms' }}
                className="analytics-rise-in flex flex-wrap items-center justify-between gap-3 min-h-[42px]"
              >
                <div
                  role="group"
                  aria-label="بازه زمانی آمار مطالعه"
                  className="inline-grid grid-cols-3 items-center gap-1 p-1.5 bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-2xl shadow-[0_8px_22px_-4px_rgba(0,0,0,0.09),0_2px_6px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_8px_22px_-4px_rgba(0,0,0,0.45)]"
                >
                  <button
                    type="button"
                    aria-pressed={statsPeriod === 'daily'}
                    onClick={() => setStatsPeriod('daily')}
                    className={`w-full px-4 py-1.5 rounded-xl text-xs font-bold text-center whitespace-nowrap cursor-pointer ios-spring-btn ${
                      statsPeriod === 'daily'
                        ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    روزانه
                  </button>
                  <button
                    type="button"
                    aria-pressed={statsPeriod === 'weekly'}
                    onClick={() => setStatsPeriod('weekly')}
                    className={`w-full px-4 py-1.5 rounded-xl text-xs font-bold text-center whitespace-nowrap cursor-pointer ios-spring-btn ${
                      statsPeriod === 'weekly'
                        ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    هفتگی
                  </button>
                  <button
                    type="button"
                    aria-pressed={statsPeriod === 'all'}
                    onClick={() => setStatsPeriod('all')}
                    className={`w-full px-4 py-1.5 rounded-xl text-xs font-bold text-center whitespace-nowrap cursor-pointer ios-spring-btn ${
                      statsPeriod === 'all'
                        ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    کل
                  </button>
                </div>
              </div>

              {/* DAILY VIEW */}
              {statsPeriod === 'daily' && dailyStats && (
                <DailyAnalyticsSection
                  dailyStats={dailyStats}
                  studyStreak={studyStreak}
                  dailyGoalMinutes={dailyGoalMinutes}
                  dailyGoalPercent={dailyGoalPercent}
                  todayCompletedTasksCount={selectedDayCompletedTasksCount}
                  dueReviewsCountToday={dueReviewsCountToday}
                  canGoPrevDay={dailyOffsetDays > -90}
                  canGoNextDay={dailyOffsetDays < 0}
                  onPrevDay={() => setDailyOffsetDays((d) => Math.max(-90, d - 1))}
                  onNextDay={() => setDailyOffsetDays((d) => Math.min(0, d + 1))}
                  onResetToday={() => setDailyOffsetDays(0)}
                  onOpenReviewPlan={() => onOpenReviewPlan?.()}
                  onUpdateDailyGoal={updateDailyGoal}
                  onOpenFileAtPage={onOpenFileAtPage}
                  SessionProgressKpiCard={SessionProgressKpiCard}
                />
              )}

              {/* WEEKLY VIEW */}
              {statsPeriod === 'weekly' && weeklyStats && (
                <WeeklyAnalyticsSection
                  weeklyStats={weeklyStats}
                  studyStreak={studyStreak}
                  dailyGoalMinutes={dailyGoalMinutes}
                  weeklyCompletedTasksCount={selectedWeekCompletedTasksCount}
                  canGoPrevWeek={weeklyOffsetWeeks > -24}
                  canGoNextWeek={weeklyOffsetWeeks < 0}
                  onPrevWeek={() => setWeeklyOffsetWeeks((w) => Math.max(-24, w - 1))}
                  onNextWeek={() => setWeeklyOffsetWeeks((w) => Math.min(0, w + 1))}
                  onResetCurrentWeek={() => setWeeklyOffsetWeeks(0)}
                  onOpenFileAtPage={onOpenFileAtPage}
                />
              )}

              {/* ALL-TIME & RECORDS VIEW */}
              {statsPeriod === 'all' && overallStats && (
                <OverallAnalyticsSection
                  overallStats={overallStats}
                  studyStreak={studyStreak}
                  dailyGoalMinutes={dailyGoalMinutes}
                  totalCompletedTasksCount={totalCompletedTasksCount}
                  exportSuccess={exportSuccess}
                  onExportCsv={handleExportOverallCsv}
                  onOpenFileAtPage={onOpenFileAtPage}
                  selectedCategoryId={effectiveSelectedCategoryId}
                  onSelectCategoryId={setSelectedCategoryId}
                  subjectShareListSlot={
                    <SubjectShareList
                      title="سهم هر درس از کل زمان مطالعه"
                      items={filteredOverallSubjects}
                      totalItemsCount={overallStats.subjectShares.length}
                      searchQuery={subjectQuery}
                      onSearchChange={setSubjectQuery}
                      categoryOptions={overallStats.categoryShares}
                      selectedCategoryId={effectiveSelectedCategoryId}
                      onCategoryChange={setSelectedCategoryId}
                      sortBy={subjectSortBy}
                      onSortChange={setSubjectSortBy}
                      showDetailedMeta
                      emptyMessage="با ثبت اولین نشست مطالعه، سهم هر درس در کل زمان در اینجا نمایش داده می‌شود."
                      onOpenFileAtPage={onOpenFileAtPage}
                      style={{ animationDelay: '510ms' }}
                    />
                  }
                />
              )}
          </div>
        </div>
      </main>
    </div>
  );
});
