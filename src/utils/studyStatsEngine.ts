import {
  FileCategory,
  PomodoroSession,
  StudyFile,
  extractTimestampFromAny,
  toEnglishDigits,
} from '../types';
import { normalizeFileName } from './fileStorage';

export interface StudyProgressEntry {
  id: string;
  fileId: string;
  fileName: string;
  baselinePage: number;
  endPage: number;
  totalPages: number;
  pagesDelta: number;
  diffPercent: number;
  createdAt: number;
  timestamp: string;
}

export interface SessionProgressSummary {
  percentLabel: string;
  diffPercent: number;
  pagesDelta: number;
  direction: 'up' | 'down' | 'flat' | 'none';
  detailLabel: string;
  basis: 'pages' | 'duration' | 'none';
  sessionCount: number;
}

export interface SubjectShareItem {
  key: string;
  title: string;
  categoryId?: string;
  categoryName?: string;
  minutes: number;
  sessionCount: number;
  sharePercent: number;
  lastStudiedLabel?: string;
  lastStudiedMs?: number;
  file?: StudyFile;
  periodPagesDelta?: number;
  sessionProgress?: SessionProgressSummary;
}

export interface DailyHourPoint {
  hour: number;
  hourLabel: string;
  rangeLabel: string;
  minutes: number;
  yesterdayMinutes: number;
  sevenDayAvgMinutes: number;
  sessionCount: number;
  topSubjects: string[];
  isPeak: boolean;
}

export interface DailyTimelineItem {
  id: string;
  startMs: number;
  endMs: number;
  startTimeLabel: string;
  endTimeLabel: string;
  durationMinutes: number;
  gapBeforeMinutes: number | null;
  title: string;
  categoryName?: string;
  sourceType: 'file' | 'note' | 'sticky';
  isDeep: boolean;
  file?: StudyFile;
  progressSummary?: {
    percentLabel: string;
    direction: 'up' | 'down' | 'flat';
    detailLabel: string;
  };
}

export interface DailySourceBreakdown {
  fileMinutes: number;
  fileSessions: number;
  noteMinutes: number;
  noteSessions: number;
  stickyMinutes: number;
  stickySessions: number;
}

export interface DailyStudyStats {
  dayKey: string;
  isToday: boolean;
  dateLabel: string;
  totalMinutes: number;
  sessionCount: number;
  averageSessionMinutes: number;
  longestSessionMinutes: number;
  longestSessionTitle: string | null;
  deepSessionsCount: number;
  firstSessionTimeLabel: string | null;
  lastSessionTimeLabel: string | null;
  activeWindowMinutes: number;
  focusDensityPercent: number;
  totalBreakMinutes: number;
  averageBreakMinutes: number;
  netPagesProgressed: number;
  progressedFilesCount: number;
  peakHour: DailyHourPoint | null;
  hourlyDistribution: DailyHourPoint[];
  timeOfDayDistribution: TimeOfDayBucket[];
  yesterdayMinutes: number;
  yesterdayDeltaPercent: number | null;
  yesterdayDirection: 'up' | 'down' | 'flat' | 'insufficient';
  sevenDayAvgMinutes: number;
  sevenDayDeltaPercent: number | null;
  sevenDayDirection: 'up' | 'down' | 'flat' | 'insufficient';
  pomodoroFocusCountToday: number;
  pomodoroFocusMinutesToday: number;
  todayStickyNotesCount: number;
  sourceBreakdown: DailySourceBreakdown;
  categoryShares: CategoryShareItem[];
  todayTimeline: DailyTimelineItem[];
  subjectShares: SubjectShareItem[];
  sessionProgress: SessionProgressSummary;
}

export interface WeeklyDayCircadian {
  night: number;
  morning: number;
  afternoon: number;
  evening: number;
}

export interface WeeklyDayPoint {
  dayKey: string;
  weekdayShort: string;
  weekdayLabel: string;
  dateLabel: string;
  minutes: number;
  previousMinutes: number;
  sessionCount: number;
  deepSessionsCount: number;
  topSubject: string | null;
  circadianMinutes: WeeklyDayCircadian;
  isToday: boolean;
}

export interface WeeklyComparison {
  previousMinutes: number;
  previousSessions: number;
  deltaMinutes: number;
  deltaPercent: number | null;
  direction: 'up' | 'down' | 'flat' | 'insufficient';
  summaryLabel: string;
}

export interface WeeklyStudyStats {
  dateRangeLabel: string;
  isCurrentWeek: boolean;
  totalMinutes: number;
  sessionCount: number;
  activeDaysCount: number;
  averageDailyMinutes: number;
  averageActiveDayMinutes: number;
  averageSessionMinutes: number;
  longestSessionMinutes: number;
  longestSessionTitle: string | null;
  deepSessionsCount: number;
  peakDay: WeeklyDayPoint | null;
  netPagesProgressed: number;
  progressedFilesCount: number;
  weeklyStickyNotesCount: number;
  sourceBreakdown: DailySourceBreakdown;
  categoryShares: CategoryShareItem[];
  timeOfDayDistribution: TimeOfDayBucket[];
  dailyPoints: WeeklyDayPoint[];
  subjectShares: SubjectShareItem[];
  comparison: WeeklyComparison;
  sessionProgress: SessionProgressSummary;
}

export interface StreakDayStatus {
  dayKey: string;
  weekdayShort: string;
  weekdayLabel: string;
  dateLabel: string;
  studied: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export interface StudyStreakStats {
  currentStreak: number;
  longestStreak: number;
  studiedToday: boolean;
  recentSevenDays: StreakDayStatus[];
}

export interface BestDayRecord {
  dayKey: string;
  weekdayLabel: string;
  dateLabel: string;
  minutes: number;
  sessionCount: number;
}

export interface BestWeekRecord {
  weekKey: string;
  rangeLabel: string;
  minutes: number;
  sessionCount: number;
  activeDays: number;
}

export interface LongestSessionRecord {
  title: string;
  minutes: number;
  dateLabel: string;
  file?: StudyFile;
}

export interface WeeklyTrendPoint {
  weekKey: string;
  shortLabel: string;
  rangeLabel: string;
  minutes: number;
  sessionCount: number;
  activeDays: number;
  isCurrentWeek: boolean;
}

export interface TimeOfDayBucket {
  key: 'morning' | 'afternoon' | 'evening' | 'night';
  label: string;
  rangeLabel: string;
  minutes: number;
  sessionCount: number;
  sharePercent: number;
  isPeak: boolean;
}

export interface CategoryShareItem {
  categoryId: string;
  name: string;
  minutes: number;
  sessionCount: number;
  fileCount: number;
  sharePercent: number;
}

export interface OverallStudyStats {
  dateRangeLabel: string;
  firstStudyDateLabel: string | null;
  totalMinutes: number;
  sessionCount: number;
  activeDaysCount: number;
  totalSpanDays: number;
  consistencyPercent: number;
  goalMetDaysCount: number;
  totalStickyNotesCount: number;
  averageDailyMinutes: number;
  averageSessionMinutes: number;
  medianSessionMinutes: number;
  deepSessionsCount: number;
  studiedFilesCount: number;
  totalLibraryFilesCount: number;
  totalPagesRead: number;
  totalPagesAvailable: number;
  netPagesProgressed: number;
  sourceBreakdown: DailySourceBreakdown;
  hourlyDistribution: number[];
  bestDay: BestDayRecord | null;
  bestWeek: BestWeekRecord | null;
  longestSession: LongestSessionRecord | null;
  topSubject: SubjectShareItem | null;
  peakWeekday: WeekdayDistributionItem | null;
  peakTimeOfDay: TimeOfDayBucket | null;
  weekdayDistribution: WeekdayDistributionItem[];
  timeOfDayDistribution: TimeOfDayBucket[];
  weeklyTrend: WeeklyTrendPoint[];
  recentFourWeeksMinutes: number;
  previousFourWeeksMinutes: number;
  fourWeekDeltaPercent: number | null;
  heatmapWeeks: HeatmapWeekColumn[];
  longestStreak: number;
  longestStreakRangeLabel: string;
  subjectShares: SubjectShareItem[];
  categoryShares: CategoryShareItem[];
  sessionProgress: SessionProgressSummary;
}

export interface WeekdayDistributionItem {
  dayIndex: number;
  weekdayLabel: string;
  weekdayShort: string;
  minutes: number;
  sessionCount: number;
  sharePercent: number;
  isPeak: boolean;
}

export interface HeatmapDayCell {
  dayKey: string;
  weekdayLabel: string;
  dateLabel: string;
  minutes: number;
  sessionCount: number;
  level: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
  isFuture: boolean;
}

export interface HeatmapWeekColumn {
  weekKey: string;
  days: HeatmapDayCell[];
}

const PERSIAN_WEEKDAYS = [
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه',
  'شنبه',
];

const PERSIAN_WEEKDAY_INITIALS = ['ی', 'د', 'س', 'چ', 'پ', 'ج', 'ش'];

const PERSIAN_SHORT_DATE =
  typeof Intl !== 'undefined'
    ? new Intl.DateTimeFormat('fa-IR-u-nu-latn', { month: 'long', day: 'numeric' })
    : null;

const PERSIAN_SHORT_DATE_WITH_YEAR =
  typeof Intl !== 'undefined'
    ? new Intl.DateTimeFormat('fa-IR-u-nu-latn', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

const PERSIAN_FULL_DATE =
  typeof Intl !== 'undefined'
    ? new Intl.DateTimeFormat('fa-IR-u-nu-latn', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      })
    : null;

export function toEnDigits(value: number | string): string {
  return toEnglishDigits(value);
}

export function formatDurationPersian(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe === 0) return '0 دقیقه';
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins} دقیقه`;
  if (mins === 0) return `${hours} ساعت`;
  return `${hours} ساعت و ${mins} دقیقه`;
}

export function formatCompactMinutesPersian(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe === 0) return '0 دقیقه';
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins} دقیقه`;
  if (mins === 0) return `${hours} ساعت`;
  return `${hours} ساعت و ${mins} دقیقه`;
}

export function toLocalDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function cleanLessonTitle(name: string): string {
  const cleaned = (name || '')
    .replace(/\.(pdf|txt|md|json)$/i, '')
    .trim();
  return cleaned || 'مطالعه آزاد';
}

export const MIN_VALID_STUDY_MINUTES = 5;
export const MIN_VALID_NOTE_STUDY_MINUTES = 5;

/**
 * Includes active study sessions:
 * - PDF/file study ('file-study' / source 'file') lasting MORE than 5 minutes
 * - Note & sticky-note study/review ('note-study', 'sticky-study', source 'note' / 'sticky') lasting at least 5 minutes
 * Excludes general app-browsing ('app-usage') and Pomodoro sessions.
 */
export function isStudySession(session: PomodoroSession): boolean {
  if (!session || typeof session.durationMinutes !== 'number') {
    return false;
  }
  if (session.source === 'pomodoro') return false;
  const t = String(session.type || '').toLowerCase();
  if (
    t === 'focus' ||
    t === 'short-break' ||
    t === 'long-break' ||
    t === 'app-usage'
  ) {
    return false;
  }
  if (session.source === 'app' && !session.fileName) {
    return false;
  }
  const isNoteOrSticky =
    t === 'note-study' ||
    t === 'sticky-study' ||
    session.source === 'note' ||
    session.source === 'sticky';
  if (isNoteOrSticky) {
    return session.durationMinutes >= MIN_VALID_NOTE_STUDY_MINUTES;
  }
  const isFileStudy = t === 'file-study' || session.source === 'file';
  if (!isFileStudy) {
    return false;
  }
  return session.durationMinutes > MIN_VALID_STUDY_MINUTES;
}

export const STUDY_PROGRESS_HISTORY_KEY = 'study_file_progress_history';
const MAX_PROGRESS_HISTORY_ENTRIES = 600;

export function formatSignedPercentLabel(diffPctRaw: number): string {
  if (!Number.isFinite(diffPctRaw) || Math.abs(diffPctRaw) < 0.05) {
    return '0%';
  }
  if (Math.abs(diffPctRaw) < 1) {
    return `${diffPctRaw > 0 ? '+' : ''}${Number(diffPctRaw.toFixed(1))}%`;
  }
  return `${diffPctRaw > 0 ? '+' : ''}${Math.round(diffPctRaw)}%`;
}

export function computePageProgressMetrics(
  baselinePage: number,
  currentPage: number,
  totalPages: number
): {
  pagesDelta: number;
  diffPercent: number;
  percentLabel: string;
  direction: 'up' | 'down' | 'flat';
} {
  const safeTotalPages = Math.max(1, totalPages || 1);
  const base = Math.max(1, Math.min(safeTotalPages, baselinePage || 1));
  const curr = Math.max(1, Math.min(safeTotalPages, currentPage || 1));
  const pagesDelta = curr - base;
  const prevPctRaw = base <= 1 ? 0 : (base / safeTotalPages) * 100;
  const currPctRaw = curr <= 1 && base <= 1 ? 0 : (curr / safeTotalPages) * 100;
  const diffPctRaw = currPctRaw - prevPctRaw;
  const percentLabel = pagesDelta === 0 ? '0%' : formatSignedPercentLabel(diffPctRaw);
  const direction: 'up' | 'down' | 'flat' =
    pagesDelta > 0 ? 'up' : pagesDelta < 0 ? 'down' : 'flat';
  return { pagesDelta, diffPercent: diffPctRaw, percentLabel, direction };
}

export function loadStudyProgressHistory(): StudyProgressEntry[] {
  try {
    const raw = localStorage.getItem(STUDY_PROGRESS_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StudyProgressEntry =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.fileName === 'string' &&
        typeof item.createdAt === 'number'
    );
  } catch {
    return [];
  }
}

export function upsertStudyProgressEntry(
  entry: Omit<StudyProgressEntry, 'pagesDelta' | 'diffPercent'>
): void {
  try {
    const metrics = computePageProgressMetrics(
      entry.baselinePage,
      entry.endPage,
      entry.totalPages
    );
    const fullEntry: StudyProgressEntry = {
      ...entry,
      pagesDelta: metrics.pagesDelta,
      diffPercent: metrics.diffPercent,
    };
    const existing = loadStudyProgressHistory();
    const idx = existing.findIndex((item) => item.id === fullEntry.id);
    if (idx >= 0) {
      existing[idx] = fullEntry;
    } else {
      existing.unshift(fullEntry);
    }
    existing.sort((a, b) => b.createdAt - a.createdAt);
    const trimmed = existing.slice(0, MAX_PROGRESS_HISTORY_ENTRIES);
    localStorage.setItem(STUDY_PROGRESS_HISTORY_KEY, JSON.stringify(trimmed));
    window.dispatchEvent(new Event('study_progress_history_updated'));
  } catch {
    // Ignore storage errors
  }
}

export function removeStudyProgressEntry(entryId: string | null): void {
  if (!entryId) return;
  try {
    const existing = loadStudyProgressHistory();
    const filtered = existing.filter((item) => item.id !== entryId);
    if (filtered.length !== existing.length) {
      localStorage.setItem(STUDY_PROGRESS_HISTORY_KEY, JSON.stringify(filtered));
      window.dispatchEvent(new Event('study_progress_history_updated'));
    }
  } catch {
    // Ignore storage errors
  }
}

export function getSessionTimestampMs(session: PomodoroSession): number {
  if (typeof session.createdAt === 'number' && Number.isFinite(session.createdAt) && session.createdAt > 0) {
    return session.createdAt;
  }
  if (session.timestamp) {
    const parsed = Date.parse(session.timestamp);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  const idNum = Number(String(session.id || '').replace(/^study-/, ''));
  if (Number.isFinite(idNum) && idNum > 1000000000000) return idNum;
  return 0;
}

function formatShortDate(date: Date): string {
  if (PERSIAN_SHORT_DATE) {
    return toEnglishDigits(PERSIAN_SHORT_DATE.format(date));
  }
  return toEnglishDigits(date.toLocaleDateString('fa-IR-u-nu-latn'));
}

function formatSmartShortDate(date: Date, referenceYear: number): string {
  if (date.getFullYear() !== referenceYear && PERSIAN_SHORT_DATE_WITH_YEAR) {
    return toEnglishDigits(PERSIAN_SHORT_DATE_WITH_YEAR.format(date));
  }
  return formatShortDate(date);
}

function formatFullDate(date: Date): string {
  if (PERSIAN_FULL_DATE) {
    return toEnglishDigits(PERSIAN_FULL_DATE.format(date));
  }
  return toEnglishDigits(date.toLocaleDateString('fa-IR-u-nu-latn'));
}

function buildProgressSummaryFromData(
  periodProgressEntries: StudyProgressEntry[],
  periodSessions: PomodoroSession[],
  allOrderedSessions: PomodoroSession[],
  fallbackFile?: StudyFile,
  includeTitleInDetail: boolean = false
): SessionProgressSummary {
  const sortedProgress = [...periodProgressEntries].sort((a, b) => b.createdAt - a.createdAt);
  if (sortedProgress.length > 0) {
    const latest = sortedProgress[0];
    const metrics = computePageProgressMetrics(
      latest.baselinePage,
      latest.endPage,
      latest.totalPages
    );
    const titlePrefix = includeTitleInDetail
      ? `${cleanLessonTitle(latest.fileName)} · `
      : '';
    const pageInfo =
      metrics.pagesDelta === 0
        ? `${titlePrefix}صفحه ${latest.endPage} از ${latest.totalPages} (بدون تغییر صفحه)`
        : `${titlePrefix}صفحه ${latest.baselinePage} ← ${latest.endPage} (${metrics.pagesDelta > 0 ? `+${metrics.pagesDelta}` : metrics.pagesDelta} صفحه)`;

    return {
      percentLabel: metrics.percentLabel,
      diffPercent: metrics.diffPercent,
      pagesDelta: metrics.pagesDelta,
      direction: metrics.direction,
      detailLabel: pageInfo,
      basis: 'pages',
      sessionCount: sortedProgress.length,
    };
  }

  const orderedPeriodSessions = [...periodSessions].sort(
    (a, b) => getSessionTimestampMs(b) - getSessionTimestampMs(a)
  );
  if (orderedPeriodSessions.length > 0) {
    const latestSession = orderedPeriodSessions[0];
    const latestMs = getSessionTimestampMs(latestSession);
    const prevSession = allOrderedSessions.find(
      (s) => s.id !== latestSession.id && getSessionTimestampMs(s) <= latestMs
    );

    if (prevSession && prevSession.durationMinutes > 0) {
      const latestMins = Math.max(0, latestSession.durationMinutes);
      const prevMins = Math.max(1, prevSession.durationMinutes);
      const diffPct = ((latestMins - prevMins) / prevMins) * 100;
      const percentLabel = formatSignedPercentLabel(diffPct);
      const direction: SessionProgressSummary['direction'] =
        Math.abs(diffPct) < 0.05 ? 'flat' : diffPct > 0 ? 'up' : 'down';
      const titlePrefix =
        includeTitleInDetail && latestSession.fileName
          ? `${cleanLessonTitle(latestSession.fileName)} · `
          : '';
      return {
        percentLabel,
        diffPercent: diffPct,
        pagesDelta: 0,
        direction,
        detailLabel: `${titlePrefix}${Math.round(latestMins)} دقیقه در برابر ${Math.round(prevMins)} دقیقه نشست قبلی`,
        basis: 'duration',
        sessionCount: orderedPeriodSessions.length,
      };
    }

    if (fallbackFile && fallbackFile.pageCount && fallbackFile.pageCount > 0 && (fallbackFile.currentPage || 1) > 1) {
      const metrics = computePageProgressMetrics(
        1,
        fallbackFile.currentPage || 1,
        fallbackFile.pageCount
      );
      return {
        percentLabel: metrics.percentLabel,
        diffPercent: metrics.diffPercent,
        pagesDelta: metrics.pagesDelta,
        direction: metrics.direction,
        detailLabel: `صفحه 1 ← ${fallbackFile.currentPage} از ${fallbackFile.pageCount}`,
        basis: 'pages',
        sessionCount: 1,
      };
    }

    return {
      percentLabel: '0%',
      diffPercent: 0,
      pagesDelta: 0,
      direction: 'flat',
      detailLabel: 'نخستین نشست ثبت‌شده (بدون نشست قبلی)',
      basis: 'none',
      sessionCount: orderedPeriodSessions.length,
    };
  }

  return {
    percentLabel: '0%',
    diffPercent: 0,
    pagesDelta: 0,
    direction: 'none',
    detailLabel: 'هنوز نشستی ثبت نشده است',
    basis: 'none',
    sessionCount: 0,
  };
}

function buildSubjectShares(
  studySessions: PomodoroSession[],
  files: StudyFile[],
  categories: FileCategory[],
  totalMinutes: number,
  referenceYear: number = new Date().getFullYear(),
  allStudySessions: PomodoroSession[] = studySessions,
  periodProgressEntries: StudyProgressEntry[] = []
): SubjectShareItem[] {
  if (studySessions.length === 0 || totalMinutes <= 0) return [];

  const fileByNormalizedName = new Map<string, StudyFile>();
  for (const f of files) {
    fileByNormalizedName.set(normalizeFileName(f.name), f);
  }

  const categoryById = new Map<string, FileCategory>();
  for (const c of categories) {
    categoryById.set(c.id, c);
  }

  const allSessionsByKey = new Map<string, PomodoroSession[]>();
  for (const s of allStudySessions) {
    if (!isStudySession(s)) continue;
    const rawFileName = (s.fileName || '').trim();
    const key = rawFileName ? `file::${normalizeFileName(rawFileName)}` : 'general::study';
    const list = allSessionsByKey.get(key) || [];
    list.push(s);
    allSessionsByKey.set(key, list);
  }
  for (const list of allSessionsByKey.values()) {
    list.sort((a, b) => getSessionTimestampMs(b) - getSessionTimestampMs(a));
  }

  const progressByKey = new Map<string, StudyProgressEntry[]>();
  for (const p of periodProgressEntries) {
    const rawFileName = (p.fileName || '').trim();
    if (!rawFileName) continue;
    const key = `file::${normalizeFileName(rawFileName)}`;
    const list = progressByKey.get(key) || [];
    list.push(p);
    progressByKey.set(key, list);
  }

  const grouped = new Map<
    string,
    {
      title: string;
      categoryId?: string;
      categoryName?: string;
      minutes: number;
      sessionCount: number;
      lastMs: number;
      file?: StudyFile;
      sessions: PomodoroSession[];
    }
  >();

  for (const s of studySessions) {
    const rawFileName = (s.fileName || '').trim();
    const key = rawFileName ? `file::${normalizeFileName(rawFileName)}` : 'general::study';
    const matchedFile = rawFileName ? fileByNormalizedName.get(normalizeFileName(rawFileName)) : undefined;
    const categoryId = matchedFile?.category || undefined;
    const categoryName = categoryId ? categoryById.get(categoryId)?.name : undefined;
    const title = rawFileName ? cleanLessonTitle(rawFileName) : 'مطالعه آزاد و یادداشت';
    const ms = getSessionTimestampMs(s);

    const existing = grouped.get(key);
    if (existing) {
      existing.minutes += Math.max(0, s.durationMinutes);
      existing.sessionCount += 1;
      existing.sessions.push(s);
      if (ms > existing.lastMs) existing.lastMs = ms;
      if (!existing.file && matchedFile) existing.file = matchedFile;
      if (!existing.categoryId && categoryId) existing.categoryId = categoryId;
      if (!existing.categoryName && categoryName) existing.categoryName = categoryName;
    } else {
      grouped.set(key, {
        title,
        categoryId,
        categoryName,
        minutes: Math.max(0, s.durationMinutes),
        sessionCount: 1,
        lastMs: ms,
        file: matchedFile,
        sessions: [s],
      });
    }
  }

  return Array.from(grouped.entries())
    .map(([key, item]) => {
      const subjectProgressEntries = progressByKey.get(key) || [];
      const periodPagesDelta = subjectProgressEntries.reduce(
        (acc, p) => acc + Math.max(0, p.endPage - p.baselinePage),
        0
      );
      return {
        key,
        title: item.title,
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        minutes: Math.round(item.minutes),
        sessionCount: item.sessionCount,
        sharePercent: Math.max(1, Math.round((item.minutes / totalMinutes) * 100)),
        lastStudiedLabel:
          item.lastMs > 0 ? formatSmartShortDate(new Date(item.lastMs), referenceYear) : undefined,
        lastStudiedMs: item.lastMs,
        file: item.file,
        periodPagesDelta,
        sessionProgress: buildProgressSummaryFromData(
          subjectProgressEntries,
          item.sessions,
          allSessionsByKey.get(key) || item.sessions,
          item.file,
          false
        ),
      };
    })
    .filter((item) => item.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes || b.sessionCount - a.sessionCount);
}

const PERSIAN_TIME_HHMM =
  typeof Intl !== 'undefined'
    ? new Intl.DateTimeFormat('fa-IR-u-nu-latn', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : null;

export function formatTimeHHmm(ms: number): string {
  const d = new Date(ms);
  if (PERSIAN_TIME_HHMM) {
    return toEnglishDigits(PERSIAN_TIME_HHMM.format(d));
  }
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function distributeSessionIntoHourArray(
  hourMinutes: number[],
  startMs: number,
  endMs: number,
  dayStartMs: number,
  dayEndMs: number
): void {
  let cur = Math.max(dayStartMs, startMs);
  const clippedEnd = Math.min(dayEndMs, Math.max(cur + 60 * 1000, endMs));
  while (cur < clippedEnd) {
    const curDate = new Date(cur);
    const hr = curDate.getHours();
    const nextHourMs = new Date(
      curDate.getFullYear(),
      curDate.getMonth(),
      curDate.getDate(),
      hr + 1,
      0,
      0,
      0
    ).getTime();
    const sliceEnd = Math.min(clippedEnd, nextHourMs);
    const sliceMins = Math.max(0, (sliceEnd - cur) / 60000);
    if (hr >= 0 && hr < 24) {
      hourMinutes[hr] += sliceMins;
    }
    cur = sliceEnd;
  }
}

export function computeDailyStudyStats(
  sessions: PomodoroSession[],
  files: StudyFile[],
  categories: FileCategory[],
  now: Date = new Date(),
  progressHistory: StudyProgressEntry[] = loadStudyProgressHistory()
): DailyStudyStats {
  const realTodayKey = toLocalDayKey(new Date());
  const todayStart = startOfLocalDay(now);
  const y = todayStart.getFullYear();
  const m = todayStart.getMonth();
  const d0 = todayStart.getDate();
  const todayKey = toLocalDayKey(todayStart);
  const isToday = todayKey === realTodayKey;
  const todayStartMs = todayStart.getTime();
  const todayEndMs = new Date(y, m, d0 + 1).getTime();

  const yesterdayDate = new Date(y, m, d0 - 1);
  const yesterdayKey = toLocalDayKey(yesterdayDate);
  const yesterdayStartMs = yesterdayDate.getTime();
  const yesterdayEndMs = todayStartMs;

  const pastSevenKeys = new Set<string>();
  const pastSevenBounds = new Map<string, { startMs: number; endMs: number }>();
  for (let offset = 1; offset <= 7; offset += 1) {
    const d = new Date(y, m, d0 - offset);
    const k = toLocalDayKey(d);
    pastSevenKeys.add(k);
    pastSevenBounds.set(k, {
      startMs: d.getTime(),
      endMs: new Date(y, m, d0 - offset + 1).getTime(),
    });
  }

  const allStudySessions = sessions
    .filter((s) => isStudySession(s) && getSessionTimestampMs(s) > 0)
    .sort((a, b) => getSessionTimestampMs(b) - getSessionTimestampMs(a));

  const todaySessions = allStudySessions.filter(
    (s) => toLocalDayKey(new Date(getSessionTimestampMs(s))) === todayKey
  );

  // Separate Pomodoro focus rounds for selected day (never mixed into totalMinutes)
  let pomodoroFocusCountToday = 0;
  let pomodoroFocusMinutesToday = 0;
  for (const s of sessions) {
    if (!s || typeof s.durationMinutes !== 'number' || s.durationMinutes <= 0) continue;
    const isPomodoroFocus =
      String(s.type || '').toLowerCase() === 'focus' && s.source === 'pomodoro';
    if (!isPomodoroFocus) continue;
    const ms = getSessionTimestampMs(s);
    if (ms > 0 && toLocalDayKey(new Date(ms)) === todayKey) {
      pomodoroFocusCountToday += 1;
      pomodoroFocusMinutesToday += Math.round(s.durationMinutes);
    }
  }

  // Yesterday & past 7-day baseline (including hourly baselines)
  let yesterdayRawMinutes = 0;
  const yesterdayHourRaw = Array.from({ length: 24 }, () => 0);
  const pastSevenHourRaw = Array.from({ length: 24 }, () => 0);
  const pastSevenDayTotals = new Map<string, number>();

  for (const s of allStudySessions) {
    const ms = getSessionTimestampMs(s);
    const key = toLocalDayKey(new Date(ms));
    const mins = Math.max(0, s.durationMinutes);
    const endMs = ms + Math.max(1, mins) * 60 * 1000;

    if (key === yesterdayKey) {
      yesterdayRawMinutes += mins;
      distributeSessionIntoHourArray(
        yesterdayHourRaw,
        ms,
        endMs,
        yesterdayStartMs,
        yesterdayEndMs
      );
    }
    if (pastSevenKeys.has(key)) {
      pastSevenDayTotals.set(key, (pastSevenDayTotals.get(key) || 0) + mins);
      const bounds = pastSevenBounds.get(key);
      if (bounds) {
        distributeSessionIntoHourArray(
          pastSevenHourRaw,
          ms,
          endMs,
          bounds.startMs,
          bounds.endMs
        );
      }
    }
  }
  const yesterdayMinutes = Math.round(yesterdayRawMinutes);

  const activePastSevenDays = Array.from(pastSevenDayTotals.values()).filter((v) => v > 0);
  const activePastSevenCount = activePastSevenDays.length;
  const sevenDayAvgMinutes =
    activePastSevenCount > 0
      ? Math.round(activePastSevenDays.reduce((acc, v) => acc + v, 0) / activePastSevenCount)
      : 0;

  const todayProgress = progressHistory.filter(
    (p) => toLocalDayKey(new Date(p.createdAt)) === todayKey
  );

  // Net pages progressed across PDFs on the selected day
  let netPagesProgressed = 0;
  const progressedFilesSet = new Set<string>();
  for (const p of todayProgress) {
    const delta = Math.max(0, p.endPage - p.baselinePage);
    if (delta > 0) {
      netPagesProgressed += delta;
      progressedFilesSet.add(normalizeFileName(p.fileName));
    }
  }

  const totalMinutes = Math.round(
    todaySessions.reduce((acc, s) => acc + Math.max(0, s.durationMinutes), 0)
  );
  const sessionCount = todaySessions.length;
  const averageSessionMinutes = sessionCount > 0 ? Math.round(totalMinutes / sessionCount) : 0;

  // Comparisons vs Yesterday & 7-day average
  let yesterdayDeltaPercent: number | null = null;
  let yesterdayDirection: DailyStudyStats['yesterdayDirection'] = 'insufficient';
  if (yesterdayMinutes > 0) {
    const diff = totalMinutes - yesterdayMinutes;
    yesterdayDeltaPercent = Math.round((diff / yesterdayMinutes) * 100);
    yesterdayDirection = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
  } else if (totalMinutes > 0) {
    yesterdayDirection = 'insufficient';
  }

  let sevenDayDeltaPercent: number | null = null;
  let sevenDayDirection: DailyStudyStats['sevenDayDirection'] = 'insufficient';
  if (sevenDayAvgMinutes > 0) {
    const diff = totalMinutes - sevenDayAvgMinutes;
    sevenDayDeltaPercent = Math.round((diff / sevenDayAvgMinutes) * 100);
    sevenDayDirection = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
  }

  // Count sticky notes created on the selected day across all files
  let todayStickyNotesCount = 0;
  const fileByNormalizedName = new Map<string, StudyFile>();
  for (const f of files) {
    fileByNormalizedName.set(normalizeFileName(f.name), f);
    for (const st of f.stickyNotes || []) {
      const ts = extractTimestampFromAny(st.id, st.createdAt);
      if (ts > 0 && toLocalDayKey(new Date(ts)) === todayKey) {
        todayStickyNotesCount += 1;
      }
    }
  }

  const categoryById = new Map<string, FileCategory>();
  for (const c of categories) {
    categoryById.set(c.id, c);
  }

  // 24-hour distribution + timeline + source/category metrics
  const hourBuckets = Array.from({ length: 24 }, () => ({
    rawMinutes: 0,
    sessionIds: new Set<string>(),
    subjectMinutes: new Map<string, number>(),
  }));

  const sourceBreakdown: DailySourceBreakdown = {
    fileMinutes: 0,
    fileSessions: 0,
    noteMinutes: 0,
    noteSessions: 0,
    stickyMinutes: 0,
    stickySessions: 0,
  };

  const categoryAccumulator = new Map<
    string,
    { name: string; minutes: number; sessionCount: number; fileKeys: Set<string> }
  >();

  let longestSessionMinutes = 0;
  let longestSessionTitle: string | null = null;
  let deepSessionsCount = 0;
  let earliestStartMs = Infinity;
  let latestEndMs = 0;
  let totalBreakMinutes = 0;
  let breakCount = 0;

  // Match progress entries to selected day's sessions cleanly (at most once per entry)
  const usedProgressIds = new Set<string>();
  const sortedTodayAsc = [...todaySessions].sort(
    (a, b) => getSessionTimestampMs(a) - getSessionTimestampMs(b)
  );

  let prevTimelineEndMs: number | null = null;

  const todayTimeline: DailyTimelineItem[] = sortedTodayAsc.map((s) => {
    const startMs = getSessionTimestampMs(s);
    const rawMins = Math.max(1, s.durationMinutes);
    const durMins = Math.max(1, Math.round(rawMins));
    const endMs = startMs + rawMins * 60 * 1000;

    if (startMs < earliestStartMs) earliestStartMs = startMs;
    if (endMs > latestEndMs) latestEndMs = endMs;
    if (durMins >= 45) deepSessionsCount += 1;

    let gapBeforeMinutes: number | null = null;
    if (prevTimelineEndMs !== null) {
      const gapMins = Math.round((startMs - prevTimelineEndMs) / 60000);
      if (gapMins >= 2 && gapMins <= 240) {
        gapBeforeMinutes = gapMins;
        totalBreakMinutes += gapMins;
        breakCount += 1;
      }
    }
    prevTimelineEndMs = Math.max(prevTimelineEndMs ?? 0, endMs);

    const rawFileName = (s.fileName || '').trim();
    const normName = rawFileName ? normalizeFileName(rawFileName) : '';
    const matchedFile = normName ? fileByNormalizedName.get(normName) : undefined;
    const title = rawFileName ? cleanLessonTitle(rawFileName) : 'مطالعه آزاد و یادداشت';
    const categoryId = matchedFile?.category || '__uncategorized__';
    const categoryName = matchedFile?.category
      ? categoryById.get(matchedFile.category)?.name
      : undefined;

    const sessionSourceType: DailyTimelineItem['sourceType'] =
      s.type === 'note-study' || s.source === 'note'
        ? 'note'
        : s.type === 'sticky-study' || s.source === 'sticky'
          ? 'sticky'
          : 'file';

    if (sessionSourceType === 'note') {
      sourceBreakdown.noteMinutes += durMins;
      sourceBreakdown.noteSessions += 1;
    } else if (sessionSourceType === 'sticky') {
      sourceBreakdown.stickyMinutes += durMins;
      sourceBreakdown.stickySessions += 1;
    } else {
      sourceBreakdown.fileMinutes += durMins;
      sourceBreakdown.fileSessions += 1;
    }

    const catLabel =
      categoryName ||
      (sessionSourceType === 'note'
        ? 'کارت‌های یادداشت'
        : sessionSourceType === 'sticky'
          ? 'استیکی نوت‌ها'
          : 'بدون دسته‌بندی');
    const catKey =
      matchedFile?.category ||
      (sessionSourceType === 'note'
        ? '__notes__'
        : sessionSourceType === 'sticky'
          ? '__sticky__'
          : categoryId);
    const catEntry = categoryAccumulator.get(catKey);
    const itemKey = normName || title;
    if (catEntry) {
      catEntry.minutes += rawMins;
      catEntry.sessionCount += 1;
      catEntry.fileKeys.add(itemKey);
    } else {
      categoryAccumulator.set(catKey, {
        name: catLabel,
        minutes: rawMins,
        sessionCount: 1,
        fileKeys: new Set([itemKey]),
      });
    }

    if (durMins > longestSessionMinutes) {
      longestSessionMinutes = durMins;
      longestSessionTitle = title;
    }

    // Distribute minutes accurately across hours clipped to selected day
    let cur = Math.max(todayStartMs, startMs);
    const clippedEnd = Math.min(todayEndMs, Math.max(cur + 60 * 1000, endMs));
    while (cur < clippedEnd) {
      const curDate = new Date(cur);
      const hr = curDate.getHours();
      const nextHourMs = new Date(
        curDate.getFullYear(),
        curDate.getMonth(),
        curDate.getDate(),
        hr + 1,
        0,
        0,
        0
      ).getTime();
      const sliceEnd = Math.min(clippedEnd, nextHourMs);
      const sliceMins = Math.max(0, (sliceEnd - cur) / 60000);
      if (hourBuckets[hr]) {
        hourBuckets[hr].rawMinutes += sliceMins;
        hourBuckets[hr].sessionIds.add(s.id);
        hourBuckets[hr].subjectMinutes.set(
          title,
          (hourBuckets[hr].subjectMinutes.get(title) || 0) + sliceMins
        );
      }
      cur = sliceEnd;
    }

    // Find matching page progress entry for this file & window
    let matchedProgress: DailyTimelineItem['progressSummary'] = undefined;
    if (sessionSourceType === 'file' && normName && todayProgress.length > 0) {
      const candidates = todayProgress
        .filter(
          (p) =>
            !usedProgressIds.has(p.id) &&
            normalizeFileName(p.fileName) === normName &&
            p.createdAt >= startMs - 5 * 60 * 1000 &&
            p.createdAt <= endMs + 15 * 60 * 1000
        )
        .sort((a, b) => b.createdAt - a.createdAt);

      if (candidates.length > 0) {
        const entry = candidates[0];
        usedProgressIds.add(entry.id);
        const metrics = computePageProgressMetrics(
          entry.baselinePage,
          entry.endPage,
          entry.totalPages
        );
        matchedProgress = {
          percentLabel: metrics.percentLabel,
          direction: metrics.direction,
          detailLabel:
            metrics.pagesDelta === 0
              ? `صفحه ${entry.endPage} از ${entry.totalPages}`
              : `صفحه ${entry.baselinePage} ← ${entry.endPage}`,
        };
      }
    }

    return {
      id: s.id,
      startMs,
      endMs,
      startTimeLabel: formatTimeHHmm(startMs),
      endTimeLabel: formatTimeHHmm(Math.min(todayEndMs - 60000, endMs)),
      durationMinutes: durMins,
      gapBeforeMinutes,
      title,
      categoryName,
      sourceType: sessionSourceType,
      isDeep: durMins >= 45,
      file: matchedFile,
      progressSummary: matchedProgress,
    };
  });

  const activeWindowMinutes =
    Number.isFinite(earliestStartMs) && latestEndMs > earliestStartMs
      ? Math.max(totalMinutes, Math.round((latestEndMs - earliestStartMs) / 60000))
      : 0;
  const focusDensityPercent =
    activeWindowMinutes > 0 && totalMinutes > 0
      ? Math.min(100, Math.round((totalMinutes / activeWindowMinutes) * 100))
      : 0;
  const averageBreakMinutes = breakCount > 0 ? Math.round(totalBreakMinutes / breakCount) : 0;

  let maxHourMins = 0;
  let peakHourIdx = -1;
  for (let h = 0; h < 24; h += 1) {
    const mins = Math.round(hourBuckets[h].rawMinutes);
    if (mins > maxHourMins) {
      maxHourMins = mins;
      peakHourIdx = h;
    }
  }

  const hourlyDistribution: DailyHourPoint[] = hourBuckets.map((bucket, h) => {
    const mins = Math.round(bucket.rawMinutes);
    const padH = String(h).padStart(2, '0');
    const padNext = String((h + 1) % 24).padStart(2, '0');
    const topSubjects = Array.from(bucket.subjectMinutes.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name);

    return {
      hour: h,
      hourLabel: padH,
      rangeLabel: `${padH}:00 تا ${padNext}:00`,
      minutes: mins,
      yesterdayMinutes: Math.round(yesterdayHourRaw[h] || 0),
      sevenDayAvgMinutes:
        activePastSevenCount > 0
          ? Math.round((pastSevenHourRaw[h] || 0) / activePastSevenCount)
          : 0,
      sessionCount: bucket.sessionIds.size,
      topSubjects,
      isPeak: maxHourMins > 0 && h === peakHourIdx,
    };
  });
  const peakHour = hourlyDistribution.find((h) => h.isPeak) || null;

  // Time-of-day distribution for selected day (from hourly buckets)
  const todDefs: {
    key: TimeOfDayBucket['key'];
    label: string;
    rangeLabel: string;
    hours: number[];
  }[] = [
    { key: 'morning', label: 'صبح', rangeLabel: '6 تا 12', hours: [6, 7, 8, 9, 10, 11] },
    { key: 'afternoon', label: 'ظهر و عصر', rangeLabel: '12 تا 18', hours: [12, 13, 14, 15, 16, 17] },
    { key: 'evening', label: 'شب', rangeLabel: '18 تا 24', hours: [18, 19, 20, 21, 22, 23] },
    { key: 'night', label: 'بامداد', rangeLabel: '0 تا 6', hours: [0, 1, 2, 3, 4, 5] },
  ];

  const todRaw = todDefs.map((def) => {
    let rawMins = 0;
    const sessIds = new Set<string>();
    for (const hr of def.hours) {
      rawMins += hourBuckets[hr].rawMinutes;
      for (const sid of hourBuckets[hr].sessionIds) sessIds.add(sid);
    }
    return { ...def, minutes: Math.round(rawMins), sessionCount: sessIds.size };
  });

  const maxTodToday = todRaw.reduce((mVal, item) => Math.max(mVal, item.minutes), 0);
  let peakTodAssigned = false;
  const timeOfDayDistribution: TimeOfDayBucket[] = todRaw.map((item) => {
    const isPeak = !peakTodAssigned && maxTodToday > 0 && item.minutes === maxTodToday;
    if (isPeak) peakTodAssigned = true;
    return {
      key: item.key,
      label: item.label,
      rangeLabel: item.rangeLabel,
      minutes: item.minutes,
      sessionCount: item.sessionCount,
      sharePercent: maxTodToday > 0 ? Math.round((item.minutes / maxTodToday) * 100) : 0,
      isPeak,
    };
  });

  const categoryShares: CategoryShareItem[] =
    totalMinutes > 0
      ? Array.from(categoryAccumulator.entries())
          .map(([catId, item]) => ({
            categoryId: catId,
            name: item.name,
            minutes: Math.round(item.minutes),
            sessionCount: item.sessionCount,
            fileCount: item.fileKeys.size,
            sharePercent: Math.max(1, Math.round((item.minutes / totalMinutes) * 100)),
          }))
          .filter((item) => item.minutes > 0)
          .sort((a, b) => b.minutes - a.minutes)
      : [];

  return {
    dayKey: todayKey,
    isToday,
    dateLabel: formatFullDate(now),
    totalMinutes,
    sessionCount,
    averageSessionMinutes,
    longestSessionMinutes,
    longestSessionTitle,
    deepSessionsCount,
    firstSessionTimeLabel:
      Number.isFinite(earliestStartMs) && earliestStartMs > 0
        ? formatTimeHHmm(earliestStartMs)
        : null,
    lastSessionTimeLabel:
      latestEndMs > 0 ? formatTimeHHmm(Math.min(todayEndMs - 60000, latestEndMs)) : null,
    activeWindowMinutes,
    focusDensityPercent,
    totalBreakMinutes,
    averageBreakMinutes,
    netPagesProgressed,
    progressedFilesCount: progressedFilesSet.size,
    peakHour,
    hourlyDistribution,
    timeOfDayDistribution,
    yesterdayMinutes,
    yesterdayDeltaPercent,
    yesterdayDirection,
    sevenDayAvgMinutes,
    sevenDayDeltaPercent,
    sevenDayDirection,
    pomodoroFocusCountToday,
    pomodoroFocusMinutesToday,
    todayStickyNotesCount,
    sourceBreakdown,
    categoryShares,
    todayTimeline,
    subjectShares: buildSubjectShares(
      todaySessions,
      files,
      categories,
      totalMinutes,
      now.getFullYear(),
      allStudySessions,
      todayProgress
    ),
    sessionProgress: buildProgressSummaryFromData(
      todayProgress,
      todaySessions,
      allStudySessions,
      undefined,
      true
    ),
  };
}

export function computeWeeklyStudyStats(
  sessions: PomodoroSession[],
  files: StudyFile[],
  categories: FileCategory[],
  now: Date = new Date(),
  progressHistory: StudyProgressEntry[] = loadStudyProgressHistory()
): WeeklyStudyStats {
  const realTodayKey = toLocalDayKey(new Date());
  const todayStart = startOfLocalDay(now);
  const todayKey = toLocalDayKey(todayStart);
  const isCurrentWeek = todayKey === realTodayKey;
  const y = todayStart.getFullYear();
  const m = todayStart.getMonth();
  const d0 = todayStart.getDate();

  const currentWindowStart = new Date(y, m, d0 - 6);
  const prevWindowStart = new Date(y, m, d0 - 13);
  const tomorrowStart = new Date(y, m, d0 + 1);

  interface DayAcc {
    minutes: number;
    previousMinutes: number;
    sessionCount: number;
    deepSessionsCount: number;
    subjectMinutes: Map<string, number>;
    hourMinutes: number[];
    dayStartMs: number;
    dayEndMs: number;
  }

  const dayBuckets = new Map<string, DayAcc>();
  const prevDayToCurrentKey = new Map<string, string>();
  const dailyPoints: WeeklyDayPoint[] = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(y, m, d0 - offset);
    const key = toLocalDayKey(d);
    const prevD = new Date(y, m, d0 - offset - 7);
    const prevKey = toLocalDayKey(prevD);
    prevDayToCurrentKey.set(prevKey, key);

    const dayStartMs = d.getTime();
    const dayEndMs = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();

    dayBuckets.set(key, {
      minutes: 0,
      previousMinutes: 0,
      sessionCount: 0,
      deepSessionsCount: 0,
      subjectMinutes: new Map(),
      hourMinutes: Array.from({ length: 24 }, () => 0),
      dayStartMs,
      dayEndMs,
    });
    const weekday = PERSIAN_WEEKDAYS[d.getDay()];
    dailyPoints.push({
      dayKey: key,
      weekdayShort: key === realTodayKey ? 'امروز' : weekday,
      weekdayLabel: weekday,
      dateLabel: formatShortDate(d),
      minutes: 0,
      previousMinutes: 0,
      sessionCount: 0,
      deepSessionsCount: 0,
      topSubject: null,
      circadianMinutes: { night: 0, morning: 0, afternoon: 0, evening: 0 },
      isToday: key === realTodayKey,
    });
  }

  const fileByNormalizedName = new Map<string, StudyFile>();
  for (const f of files) {
    fileByNormalizedName.set(normalizeFileName(f.name), f);
  }
  const categoryById = new Map<string, FileCategory>();
  for (const c of categories) {
    categoryById.set(c.id, c);
  }

  const currentWeekSessions: PomodoroSession[] = [];
  let previousMinutes = 0;
  let previousSessions = 0;

  const currentStartMs = currentWindowStart.getTime();
  const prevStartMs = prevWindowStart.getTime();
  const tomorrowStartMs = tomorrowStart.getTime();

  const sourceBreakdown: DailySourceBreakdown = {
    fileMinutes: 0,
    fileSessions: 0,
    noteMinutes: 0,
    noteSessions: 0,
    stickyMinutes: 0,
    stickySessions: 0,
  };
  const categoryAccumulator = new Map<
    string,
    { name: string; minutes: number; sessionCount: number; fileKeys: Set<string> }
  >();
  let longestSessionMinutes = 0;
  let longestSessionTitle: string | null = null;
  let deepSessionsCount = 0;

  for (const s of sessions) {
    if (!isStudySession(s)) continue;
    const ms = getSessionTimestampMs(s);
    if (ms <= 0 || ms >= tomorrowStartMs) continue;

    if (ms >= currentStartMs) {
      currentWeekSessions.push(s);
      const rawMins = Math.max(0, s.durationMinutes);
      const durMins = Math.max(1, Math.round(rawMins));
      const endMs = ms + Math.max(1, rawMins) * 60 * 1000;
      const key = toLocalDayKey(new Date(ms));
      const bucket = dayBuckets.get(key);

      const rawFileName = (s.fileName || '').trim();
      const normName = rawFileName ? normalizeFileName(rawFileName) : '';
      const matchedFile = normName ? fileByNormalizedName.get(normName) : undefined;
      const title = rawFileName ? cleanLessonTitle(rawFileName) : 'مطالعه آزاد و یادداشت';

      if (durMins >= 45) deepSessionsCount += 1;
      if (durMins > longestSessionMinutes) {
        longestSessionMinutes = durMins;
        longestSessionTitle = title;
      }

      const sessionSourceType: DailyTimelineItem['sourceType'] =
        s.type === 'note-study' || s.source === 'note'
          ? 'note'
          : s.type === 'sticky-study' || s.source === 'sticky'
            ? 'sticky'
            : 'file';

      if (sessionSourceType === 'note') {
        sourceBreakdown.noteMinutes += durMins;
        sourceBreakdown.noteSessions += 1;
      } else if (sessionSourceType === 'sticky') {
        sourceBreakdown.stickyMinutes += durMins;
        sourceBreakdown.stickySessions += 1;
      } else {
        sourceBreakdown.fileMinutes += durMins;
        sourceBreakdown.fileSessions += 1;
      }

      const categoryName = matchedFile?.category
        ? categoryById.get(matchedFile.category)?.name
        : undefined;
      const catLabel =
        categoryName ||
        (sessionSourceType === 'note'
          ? 'کارت‌های یادداشت'
          : sessionSourceType === 'sticky'
            ? 'استیکی نوت‌ها'
            : 'بدون دسته‌بندی');
      const catKey =
        matchedFile?.category ||
        (sessionSourceType === 'note'
          ? '__notes__'
          : sessionSourceType === 'sticky'
            ? '__sticky__'
            : '__uncategorized__');
      const itemKey = normName || title;
      const catEntry = categoryAccumulator.get(catKey);
      if (catEntry) {
        catEntry.minutes += rawMins;
        catEntry.sessionCount += 1;
        catEntry.fileKeys.add(itemKey);
      } else {
        categoryAccumulator.set(catKey, {
          name: catLabel,
          minutes: rawMins,
          sessionCount: 1,
          fileKeys: new Set([itemKey]),
        });
      }

      if (bucket) {
        bucket.minutes += rawMins;
        bucket.sessionCount += 1;
        if (durMins >= 45) bucket.deepSessionsCount += 1;
        bucket.subjectMinutes.set(title, (bucket.subjectMinutes.get(title) || 0) + rawMins);
        distributeSessionIntoHourArray(
          bucket.hourMinutes,
          ms,
          endMs,
          bucket.dayStartMs,
          bucket.dayEndMs
        );
      }
    } else if (ms >= prevStartMs) {
      const rawMins = Math.max(0, s.durationMinutes);
      previousMinutes += rawMins;
      previousSessions += 1;
      const prevKey = toLocalDayKey(new Date(ms));
      const mappedKey = prevDayToCurrentKey.get(prevKey);
      if (mappedKey) {
        const bucket = dayBuckets.get(mappedKey);
        if (bucket) bucket.previousMinutes += rawMins;
      }
    }
  }

  const weeklyHourTotals = Array.from({ length: 24 }, () => 0);

  for (const pt of dailyPoints) {
    const bucket = dayBuckets.get(pt.dayKey);
    if (bucket) {
      pt.minutes = Math.round(bucket.minutes);
      pt.previousMinutes = Math.round(bucket.previousMinutes);
      pt.sessionCount = bucket.sessionCount;
      pt.deepSessionsCount = bucket.deepSessionsCount;

      let topName: string | null = null;
      let topMins = 0;
      for (const [subj, mins] of bucket.subjectMinutes.entries()) {
        if (mins > topMins) {
          topMins = mins;
          topName = subj;
        }
      }
      pt.topSubject = topName;

      let night = 0;
      let morning = 0;
      let afternoon = 0;
      let evening = 0;
      for (let h = 0; h < 24; h += 1) {
        const v = bucket.hourMinutes[h] || 0;
        weeklyHourTotals[h] += v;
        if (h < 6) night += v;
        else if (h < 12) morning += v;
        else if (h < 18) afternoon += v;
        else evening += v;
      }
      pt.circadianMinutes = {
        night: Math.round(night),
        morning: Math.round(morning),
        afternoon: Math.round(afternoon),
        evening: Math.round(evening),
      };
    }
  }

  const totalMinutes = Math.round(
    currentWeekSessions.reduce((acc, s) => acc + Math.max(0, s.durationMinutes), 0)
  );
  const sessionCount = currentWeekSessions.length;
  previousMinutes = Math.round(previousMinutes);

  const activeDaysCount = dailyPoints.filter((p) => p.minutes > 0).length;
  const averageDailyMinutes = Math.round(totalMinutes / 7);
  const averageActiveDayMinutes =
    activeDaysCount > 0 ? Math.round(totalMinutes / activeDaysCount) : 0;
  const averageSessionMinutes = sessionCount > 0 ? Math.round(totalMinutes / sessionCount) : 0;

  let peakDay: WeeklyDayPoint | null = null;
  for (const pt of dailyPoints) {
    if (pt.minutes > 0 && (!peakDay || pt.minutes > peakDay.minutes)) {
      peakDay = pt;
    }
  }

  // Time-of-day distribution across the 7-day window
  const todDefs: {
    key: TimeOfDayBucket['key'];
    label: string;
    rangeLabel: string;
    hours: number[];
  }[] = [
    { key: 'night', label: 'بامداد', rangeLabel: '0 تا 6', hours: [0, 1, 2, 3, 4, 5] },
    { key: 'morning', label: 'صبح', rangeLabel: '6 تا 12', hours: [6, 7, 8, 9, 10, 11] },
    { key: 'afternoon', label: 'ظهر و عصر', rangeLabel: '12 تا 18', hours: [12, 13, 14, 15, 16, 17] },
    { key: 'evening', label: 'شب', rangeLabel: '18 تا 24', hours: [18, 19, 20, 21, 22, 23] },
  ];
  const todRaw = todDefs.map((def) => {
    let mins = 0;
    for (const hr of def.hours) mins += weeklyHourTotals[hr] || 0;
    return { ...def, minutes: Math.round(mins) };
  });
  const maxTodWeek = todRaw.reduce((acc, item) => Math.max(acc, item.minutes), 0);
  let peakTodDone = false;
  const timeOfDayDistribution: TimeOfDayBucket[] = todRaw.map((item) => {
    const isPeak = !peakTodDone && maxTodWeek > 0 && item.minutes === maxTodWeek;
    if (isPeak) peakTodDone = true;
    return {
      key: item.key,
      label: item.label,
      rangeLabel: item.rangeLabel,
      minutes: item.minutes,
      sessionCount: 0,
      sharePercent: maxTodWeek > 0 ? Math.round((item.minutes / maxTodWeek) * 100) : 0,
      isPeak,
    };
  });

  // Sticky notes created in the 7-day window
  let weeklyStickyNotesCount = 0;
  for (const f of files) {
    for (const st of f.stickyNotes || []) {
      const ts = extractTimestampFromAny(st.id, st.createdAt);
      if (ts >= currentStartMs && ts < tomorrowStartMs) {
        weeklyStickyNotesCount += 1;
      }
    }
  }

  let direction: WeeklyComparison['direction'] = 'insufficient';
  let deltaPercent: number | null = null;
  const deltaMinutes = totalMinutes - previousMinutes;
  let summaryLabel = 'هفته قبل نشستی ثبت نشده است';

  if (previousMinutes > 0) {
    deltaPercent = Math.round((Math.abs(deltaMinutes) / previousMinutes) * 100);
    if (deltaMinutes > 0) {
      direction = 'up';
      summaryLabel = `${deltaPercent}% بیشتر از هفته قبل`;
    } else if (deltaMinutes < 0) {
      direction = 'down';
      summaryLabel = `${deltaPercent}% کمتر از هفته قبل`;
    } else {
      direction = 'flat';
      summaryLabel = 'برابر با هفته قبل';
    }
  } else if (totalMinutes > 0) {
    direction = 'insufficient';
    summaryLabel = 'نخستین هفته دارای نشست مطالعه';
  }

  const allStudySessions = sessions
    .filter((s) => isStudySession(s) && getSessionTimestampMs(s) > 0)
    .sort((a, b) => getSessionTimestampMs(b) - getSessionTimestampMs(a));
  const weeklyProgressEntries = progressHistory.filter(
    (p) => p.createdAt >= currentStartMs && p.createdAt < tomorrowStartMs
  );

  let netPagesProgressed = 0;
  const progressedFilesSet = new Set<string>();
  for (const p of weeklyProgressEntries) {
    const delta = Math.max(0, p.endPage - p.baselinePage);
    if (delta > 0) {
      netPagesProgressed += delta;
      progressedFilesSet.add(normalizeFileName(p.fileName));
    }
  }

  const categoryShares: CategoryShareItem[] =
    totalMinutes > 0
      ? Array.from(categoryAccumulator.entries())
          .map(([catId, item]) => ({
            categoryId: catId,
            name: item.name,
            minutes: Math.round(item.minutes),
            sessionCount: item.sessionCount,
            fileCount: item.fileKeys.size,
            sharePercent: Math.max(1, Math.round((item.minutes / totalMinutes) * 100)),
          }))
          .filter((item) => item.minutes > 0)
          .sort((a, b) => b.minutes - a.minutes)
      : [];

  return {
    dateRangeLabel: `${formatShortDate(currentWindowStart)} تا ${formatShortDate(todayStart)}`,
    isCurrentWeek,
    totalMinutes,
    sessionCount,
    activeDaysCount,
    averageDailyMinutes,
    averageActiveDayMinutes,
    averageSessionMinutes,
    longestSessionMinutes,
    longestSessionTitle,
    deepSessionsCount,
    peakDay,
    netPagesProgressed,
    progressedFilesCount: progressedFilesSet.size,
    weeklyStickyNotesCount,
    sourceBreakdown,
    categoryShares,
    timeOfDayDistribution,
    dailyPoints,
    subjectShares: buildSubjectShares(
      currentWeekSessions,
      files,
      categories,
      totalMinutes,
      now.getFullYear(),
      allStudySessions,
      weeklyProgressEntries
    ),
    comparison: {
      previousMinutes,
      previousSessions,
      deltaMinutes,
      deltaPercent,
      direction,
      summaryLabel,
    },
    sessionProgress: buildProgressSummaryFromData(
      weeklyProgressEntries,
      currentWeekSessions,
      allStudySessions,
      undefined,
      true
    ),
  };
}

export function computeStudyStreak(
  sessions: PomodoroSession[],
  now: Date = new Date()
): StudyStreakStats {
  const studiedDays = new Set<string>();

  for (const s of sessions) {
    if (!isStudySession(s)) continue;
    const ms = getSessionTimestampMs(s);
    if (ms <= 0) continue;
    studiedDays.add(toLocalDayKey(new Date(ms)));
  }

  const todayStart = startOfLocalDay(now);
  const y = todayStart.getFullYear();
  const m = todayStart.getMonth();
  const d0 = todayStart.getDate();

  const todayKey = toLocalDayKey(todayStart);
  const studiedToday = studiedDays.has(todayKey);

  const daysSinceSaturday = (todayStart.getDay() + 1) % 7;
  const recentSevenDays: StreakDayStatus[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(y, m, d0 - daysSinceSaturday + i);
    const dayKey = toLocalDayKey(d);
    const dayIndex = d.getDay();
    recentSevenDays.push({
      dayKey,
      weekdayShort: PERSIAN_WEEKDAY_INITIALS[dayIndex],
      weekdayLabel: PERSIAN_WEEKDAYS[dayIndex],
      dateLabel: formatShortDate(d),
      studied: studiedDays.has(dayKey),
      isToday: i === daysSinceSaturday,
      isFuture: i > daysSinceSaturday,
    });
  }

  let longestStreak = 0;
  if (studiedDays.size > 0) {
    const sortedDayMs = Array.from(studiedDays)
      .map((key) => {
        const [yy, mm, dd] = key.split('-').map(Number);
        return new Date(yy, mm - 1, dd).getTime();
      })
      .sort((a, b) => a - b);

    let run = 1;
    longestStreak = 1;
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    for (let i = 1; i < sortedDayMs.length; i += 1) {
      const diffDays = Math.round((sortedDayMs[i] - sortedDayMs[i - 1]) / ONE_DAY_MS);
      if (diffDays === 1) {
        run += 1;
        if (run > longestStreak) longestStreak = run;
      } else if (diffDays > 1) {
        run = 1;
      }
    }
  }

  const yesterdayKey = toLocalDayKey(new Date(y, m, d0 - 1));
  if (!studiedToday && !studiedDays.has(yesterdayKey)) {
    return { currentStreak: 0, longestStreak, studiedToday: false, recentSevenDays };
  }

  let offset = studiedToday ? 0 : 1;
  let currentStreak = 0;

  while (studiedDays.has(toLocalDayKey(new Date(y, m, d0 - offset)))) {
    currentStreak += 1;
    offset += 1;
  }

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    studiedToday,
    recentSevenDays,
  };
}

const PERSIAN_WEEKDAY_ORDER = [6, 0, 1, 2, 3, 4, 5]; // شنبه تا جمعه

function buildEmptyHeatmapWeeks(now: Date): HeatmapWeekColumn[] {
  const todayStart = startOfLocalDay(now);
  const y = todayStart.getFullYear();
  const m = todayStart.getMonth();
  const d0 = todayStart.getDate();
  const daysSinceSaturday = (todayStart.getDay() + 1) % 7;
  const currentWeekSat = new Date(y, m, d0 - daysSinceSaturday);
  const firstWeekSat = new Date(
    currentWeekSat.getFullYear(),
    currentWeekSat.getMonth(),
    currentWeekSat.getDate() - 11 * 7
  );
  const todayKey = toLocalDayKey(todayStart);
  const todayMs = todayStart.getTime();
  const referenceYear = now.getFullYear();

  const weeks: HeatmapWeekColumn[] = [];
  for (let w = 0; w < 12; w += 1) {
    const weekStart = new Date(
      firstWeekSat.getFullYear(),
      firstWeekSat.getMonth(),
      firstWeekSat.getDate() + w * 7
    );
    const days: HeatmapDayCell[] = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(
        weekStart.getFullYear(),
        weekStart.getMonth(),
        weekStart.getDate() + i
      );
      const dayKey = toLocalDayKey(d);
      days.push({
        dayKey,
        weekdayLabel: PERSIAN_WEEKDAYS[d.getDay()],
        dateLabel: formatSmartShortDate(d, referenceYear),
        minutes: 0,
        sessionCount: 0,
        level: 0,
        isToday: dayKey === todayKey,
        isFuture: d.getTime() > todayMs,
      });
    }
    weeks.push({ weekKey: toLocalDayKey(weekStart), days });
  }
  return weeks;
}

export function computeOverallStudyStats(
  sessions: PomodoroSession[],
  files: StudyFile[],
  categories: FileCategory[],
  dailyGoalMinutes: number = 240,
  now: Date = new Date(),
  progressHistory: StudyProgressEntry[] = loadStudyProgressHistory()
): OverallStudyStats {
  const referenceYear = now.getFullYear();
  const totalStickyNotesCount = files.reduce(
    (acc, f) => acc + (f.stickyNotes?.length || 0),
    0
  );
  let totalPagesRead = 0;
  let totalPagesAvailable = 0;
  for (const f of files) {
    if (typeof f.pageCount === 'number' && f.pageCount > 0) {
      totalPagesAvailable += f.pageCount;
      const cur = typeof f.currentPage === 'number' && f.currentPage > 0 ? f.currentPage : 0;
      totalPagesRead += Math.min(f.pageCount, cur);
    }
  }

  const validSessions: { session: PomodoroSession; ms: number; date: Date; dayKey: string }[] = [];

  for (const s of sessions) {
    if (!isStudySession(s)) continue;
    const ms = getSessionTimestampMs(s);
    if (ms <= 0) continue;
    const d = new Date(ms);
    validSessions.push({
      session: s,
      ms,
      date: d,
      dayKey: toLocalDayKey(d),
    });
  }

  const emptyWeekdayDist: WeekdayDistributionItem[] = PERSIAN_WEEKDAY_ORDER.map((dayIndex) => ({
    dayIndex,
    weekdayLabel: PERSIAN_WEEKDAYS[dayIndex],
    weekdayShort: PERSIAN_WEEKDAY_INITIALS[dayIndex],
    minutes: 0,
    sessionCount: 0,
    sharePercent: 0,
    isPeak: false,
  }));

  const emptyTimeOfDayDist: TimeOfDayBucket[] = [
    { key: 'morning', label: 'صبح', rangeLabel: '6 تا 12', minutes: 0, sessionCount: 0, sharePercent: 0, isPeak: false },
    { key: 'afternoon', label: 'ظهر و عصر', rangeLabel: '12 تا 18', minutes: 0, sessionCount: 0, sharePercent: 0, isPeak: false },
    { key: 'evening', label: 'شب', rangeLabel: '18 تا 24', minutes: 0, sessionCount: 0, sharePercent: 0, isPeak: false },
    { key: 'night', label: 'بامداد', rangeLabel: '0 تا 6', minutes: 0, sessionCount: 0, sharePercent: 0, isPeak: false },
  ];

  const emptyHeatmapWeeks = buildEmptyHeatmapWeeks(now);
  const emptyWeeklyTrend: WeeklyTrendPoint[] = emptyHeatmapWeeks.map((w, idx) => {
    const startDay = w.days[0];
    const endDay = w.days[6];
    return {
      weekKey: w.weekKey,
      shortLabel: startDay?.dateLabel || '',
      rangeLabel: startDay && endDay ? `${startDay.dateLabel} تا ${endDay.dateLabel}` : '',
      minutes: 0,
      sessionCount: 0,
      activeDays: 0,
      isCurrentWeek: idx === emptyHeatmapWeeks.length - 1,
    };
  });

  const emptySourceBreakdown: DailySourceBreakdown = {
    fileMinutes: 0,
    fileSessions: 0,
    noteMinutes: 0,
    noteSessions: 0,
    stickyMinutes: 0,
    stickySessions: 0,
  };
  const emptyHourlyDistribution = Array.from({ length: 24 }, () => 0);

  let netPagesProgressed = 0;
  for (const p of progressHistory) {
    netPagesProgressed += Math.max(0, p.endPage - p.baselinePage);
  }

  if (validSessions.length === 0) {
    return {
      dateRangeLabel: 'آمار و رکوردهای کل دوره مطالعه',
      firstStudyDateLabel: null,
      totalMinutes: 0,
      sessionCount: 0,
      activeDaysCount: 0,
      totalSpanDays: 0,
      consistencyPercent: 0,
      goalMetDaysCount: 0,
      totalStickyNotesCount,
      averageDailyMinutes: 0,
      averageSessionMinutes: 0,
      medianSessionMinutes: 0,
      deepSessionsCount: 0,
      studiedFilesCount: 0,
      totalLibraryFilesCount: files.length,
      totalPagesRead,
      totalPagesAvailable,
      netPagesProgressed,
      sourceBreakdown: emptySourceBreakdown,
      hourlyDistribution: emptyHourlyDistribution,
      bestDay: null,
      bestWeek: null,
      longestSession: null,
      topSubject: null,
      peakWeekday: null,
      peakTimeOfDay: null,
      weekdayDistribution: emptyWeekdayDist,
      timeOfDayDistribution: emptyTimeOfDayDist,
      weeklyTrend: emptyWeeklyTrend,
      recentFourWeeksMinutes: 0,
      previousFourWeeksMinutes: 0,
      fourWeekDeltaPercent: null,
      heatmapWeeks: emptyHeatmapWeeks,
      longestStreak: 0,
      longestStreakRangeLabel: '',
      subjectShares: [],
      categoryShares: [],
      sessionProgress: {
        percentLabel: '0%',
        diffPercent: 0,
        pagesDelta: 0,
        direction: 'none',
        detailLabel: 'هنوز نشستی ثبت نشده است',
        basis: 'none',
        sessionCount: 0,
      },
    };
  }

  const fileByNormalizedName = new Map<string, StudyFile>();
  for (const f of files) {
    fileByNormalizedName.set(normalizeFileName(f.name), f);
  }

  const dayMap = new Map<
    string,
    { date: Date; minutes: number; sessionCount: number }
  >();
  const weekMap = new Map<
    string,
    { weekStart: Date; weekEnd: Date; minutes: number; sessionCount: number; days: Set<string> }
  >();
  const weekdayMap = new Map<number, { minutes: number; sessionCount: number }>();
  for (const idx of PERSIAN_WEEKDAY_ORDER) {
    weekdayMap.set(idx, { minutes: 0, sessionCount: 0 });
  }
  const timeOfDayMap = new Map<TimeOfDayBucket['key'], { minutes: number; sessionCount: number }>([
    ['morning', { minutes: 0, sessionCount: 0 }],
    ['afternoon', { minutes: 0, sessionCount: 0 }],
    ['evening', { minutes: 0, sessionCount: 0 }],
    ['night', { minutes: 0, sessionCount: 0 }],
  ]);

  const sourceBreakdown: DailySourceBreakdown = {
    fileMinutes: 0,
    fileSessions: 0,
    noteMinutes: 0,
    noteSessions: 0,
    stickyMinutes: 0,
    stickySessions: 0,
  };
  const rawHourDistribution = Array.from({ length: 24 }, () => 0);

  let totalRawMinutes = 0;
  let earliestMs = Infinity;
  let deepSessionsCount = 0;
  const sessionDurations: number[] = [];
  let longestItem: { session: PomodoroSession; date: Date; minutes: number } | null = null;

  for (const entry of validSessions) {
    const mins = Math.max(0, entry.session.durationMinutes);
    totalRawMinutes += mins;
    sessionDurations.push(mins);
    if (mins >= 45) deepSessionsCount += 1;
    if (entry.ms < earliestMs) earliestMs = entry.ms;

    if (!longestItem || mins > longestItem.minutes) {
      longestItem = { session: entry.session, date: entry.date, minutes: mins };
    }

    const durRounded = Math.max(1, Math.round(mins));
    const sessionSourceType =
      entry.session.type === 'note-study' || entry.session.source === 'note'
        ? 'note'
        : entry.session.type === 'sticky-study' || entry.session.source === 'sticky'
          ? 'sticky'
          : 'file';
    if (sessionSourceType === 'note') {
      sourceBreakdown.noteMinutes += durRounded;
      sourceBreakdown.noteSessions += 1;
    } else if (sessionSourceType === 'sticky') {
      sourceBreakdown.stickyMinutes += durRounded;
      sourceBreakdown.stickySessions += 1;
    } else {
      sourceBreakdown.fileMinutes += durRounded;
      sourceBreakdown.fileSessions += 1;
    }

    // Spread session duration across exact 24 hours
    let curHourMs = entry.ms;
    const endHourMs = entry.ms + Math.max(1, mins) * 60 * 1000;
    while (curHourMs < endHourMs) {
      const curD = new Date(curHourMs);
      const hr = curD.getHours();
      const nextHrMs = new Date(
        curD.getFullYear(),
        curD.getMonth(),
        curD.getDate(),
        hr + 1,
        0,
        0,
        0
      ).getTime();
      const sliceEnd = Math.min(endHourMs, nextHrMs);
      const sliceMins = Math.max(0, (sliceEnd - curHourMs) / 60000);
      if (hr >= 0 && hr < 24) {
        rawHourDistribution[hr] += sliceMins;
      }
      curHourMs = sliceEnd;
    }

    const hour = entry.date.getHours();
    const todKey: TimeOfDayBucket['key'] =
      hour >= 6 && hour < 12
        ? 'morning'
        : hour >= 12 && hour < 18
          ? 'afternoon'
          : hour >= 18
            ? 'evening'
            : 'night';
    const todBucket = timeOfDayMap.get(todKey);
    if (todBucket) {
      todBucket.minutes += mins;
      todBucket.sessionCount += 1;
    }

    const dayIndex = entry.date.getDay();
    const wBucket = weekdayMap.get(dayIndex);
    if (wBucket) {
      wBucket.minutes += mins;
      wBucket.sessionCount += 1;
    }

    const dayStart = startOfLocalDay(entry.date);
    const existingDay = dayMap.get(entry.dayKey);
    if (existingDay) {
      existingDay.minutes += mins;
      existingDay.sessionCount += 1;
    } else {
      dayMap.set(entry.dayKey, {
        date: dayStart,
        minutes: mins,
        sessionCount: 1,
      });
    }

    // Group into Saturday-to-Friday Persian calendar week
    const daysSinceSaturday = (dayStart.getDay() + 1) % 7;
    const weekStart = new Date(
      dayStart.getFullYear(),
      dayStart.getMonth(),
      dayStart.getDate() - daysSinceSaturday
    );
    const weekKey = toLocalDayKey(weekStart);
    const existingWeek = weekMap.get(weekKey);
    if (existingWeek) {
      existingWeek.minutes += mins;
      existingWeek.sessionCount += 1;
      existingWeek.days.add(entry.dayKey);
    } else {
      const weekEnd = new Date(
        weekStart.getFullYear(),
        weekStart.getMonth(),
        weekStart.getDate() + 6
      );
      weekMap.set(weekKey, {
        weekStart,
        weekEnd,
        minutes: mins,
        sessionCount: 1,
        days: new Set([entry.dayKey]),
      });
    }
  }

  sessionDurations.sort((a, b) => a - b);
  const midIdx = Math.floor(sessionDurations.length / 2);
  const medianSessionMinutes =
    sessionDurations.length === 0
      ? 0
      : sessionDurations.length % 2 === 1
        ? Math.round(sessionDurations[midIdx])
        : Math.round((sessionDurations[midIdx - 1] + sessionDurations[midIdx]) / 2);

  const totalMinutes = Math.round(totalRawMinutes);
  const sessionCount = validSessions.length;
  const activeDaysCount = dayMap.size;
  const averageDailyMinutes = activeDaysCount > 0 ? Math.round(totalMinutes / activeDaysCount) : 0;
  const averageSessionMinutes = sessionCount > 0 ? Math.round(totalMinutes / sessionCount) : 0;

  const firstDayStart = startOfLocalDay(new Date(earliestMs));
  const todayStart = startOfLocalDay(now);
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;
  const totalSpanDays = Math.max(
    1,
    Math.round((todayStart.getTime() - firstDayStart.getTime()) / ONE_DAY_MS) + 1
  );
  const consistencyPercent = Math.min(
    100,
    Math.round((activeDaysCount / totalSpanDays) * 100)
  );

  let bestDay: BestDayRecord | null = null;
  let goalMetDaysCount = 0;
  const safeGoal = Math.max(15, dailyGoalMinutes);

  for (const [dayKey, day] of dayMap.entries()) {
    const rounded = Math.round(day.minutes);
    if (rounded >= safeGoal) {
      goalMetDaysCount += 1;
    }
    if (
      !bestDay ||
      rounded > bestDay.minutes ||
      (rounded === bestDay.minutes && dayKey > bestDay.dayKey)
    ) {
      bestDay = {
        dayKey,
        weekdayLabel: PERSIAN_WEEKDAYS[day.date.getDay()],
        dateLabel: formatSmartShortDate(day.date, referenceYear),
        minutes: rounded,
        sessionCount: day.sessionCount,
      };
    }
  }

  let bestWeek: BestWeekRecord | null = null;
  for (const [weekKey, week] of weekMap.entries()) {
    const rounded = Math.round(week.minutes);
    if (
      !bestWeek ||
      rounded > bestWeek.minutes ||
      (rounded === bestWeek.minutes && weekKey > bestWeek.weekKey)
    ) {
      bestWeek = {
        weekKey,
        rangeLabel: `${formatSmartShortDate(week.weekStart, referenceYear)} تا ${formatSmartShortDate(week.weekEnd, referenceYear)}`,
        minutes: rounded,
        sessionCount: week.sessionCount,
        activeDays: week.days.size,
      };
    }
  }

  let longestSession: LongestSessionRecord | null = null;
  if (longestItem && Math.round(longestItem.minutes) > 0) {
    const rawFileName = (longestItem.session.fileName || '').trim();
    const matchedFile = rawFileName
      ? fileByNormalizedName.get(normalizeFileName(rawFileName))
      : undefined;
    longestSession = {
      title: rawFileName ? cleanLessonTitle(rawFileName) : 'مطالعه آزاد و یادداشت',
      minutes: Math.round(longestItem.minutes),
      dateLabel: formatSmartShortDate(longestItem.date, referenceYear),
      file: matchedFile,
    };
  }

  // Weekday distribution (Saturday..Friday)
  let maxWeekdayMinutes = 0;
  let peakDayIndex = -1;
  for (const idx of PERSIAN_WEEKDAY_ORDER) {
    const mins = Math.round(weekdayMap.get(idx)?.minutes || 0);
    if (mins > maxWeekdayMinutes) {
      maxWeekdayMinutes = mins;
      peakDayIndex = idx;
    }
  }

  const weekdayDistribution: WeekdayDistributionItem[] = PERSIAN_WEEKDAY_ORDER.map((dayIndex) => {
    const bucket = weekdayMap.get(dayIndex)!;
    const mins = Math.round(bucket.minutes);
    return {
      dayIndex,
      weekdayLabel: PERSIAN_WEEKDAYS[dayIndex],
      weekdayShort: PERSIAN_WEEKDAY_INITIALS[dayIndex],
      minutes: mins,
      sessionCount: bucket.sessionCount,
      sharePercent: maxWeekdayMinutes > 0 ? Math.round((mins / maxWeekdayMinutes) * 100) : 0,
      isPeak: maxWeekdayMinutes > 0 && dayIndex === peakDayIndex,
    };
  });

  const peakWeekday =
    weekdayDistribution.find((d) => d.isPeak) || null;

  // Time-of-day distribution
  const todDefs: { key: TimeOfDayBucket['key']; label: string; rangeLabel: string }[] = [
    { key: 'morning', label: 'صبح', rangeLabel: '6 تا 12' },
    { key: 'afternoon', label: 'ظهر و عصر', rangeLabel: '12 تا 18' },
    { key: 'evening', label: 'شب', rangeLabel: '18 تا 24' },
    { key: 'night', label: 'بامداد', rangeLabel: '0 تا 6' },
  ];
  let maxTodMinutes = 0;
  let peakTodKey: TimeOfDayBucket['key'] | null = null;
  for (const def of todDefs) {
    const mins = Math.round(timeOfDayMap.get(def.key)?.minutes || 0);
    if (mins > maxTodMinutes) {
      maxTodMinutes = mins;
      peakTodKey = def.key;
    }
  }
  const timeOfDayDistribution: TimeOfDayBucket[] = todDefs.map((def) => {
    const bucket = timeOfDayMap.get(def.key)!;
    const mins = Math.round(bucket.minutes);
    return {
      key: def.key,
      label: def.label,
      rangeLabel: def.rangeLabel,
      minutes: mins,
      sessionCount: bucket.sessionCount,
      sharePercent: maxTodMinutes > 0 ? Math.round((mins / maxTodMinutes) * 100) : 0,
      isPeak: maxTodMinutes > 0 && def.key === peakTodKey,
    };
  });
  const peakTimeOfDay = timeOfDayDistribution.find((t) => t.isPeak) || null;

  // 12-week activity heatmap + 12-week volume trend
  const heatmapWeeks = buildEmptyHeatmapWeeks(now);
  const scaleRef = Math.max(60, bestDay?.minutes || safeGoal, safeGoal);
  const weeklyTrend: WeeklyTrendPoint[] = [];

  for (let wIdx = 0; wIdx < heatmapWeeks.length; wIdx += 1) {
    const week = heatmapWeeks[wIdx];
    let weekMins = 0;
    let weekSessions = 0;
    let weekActiveDays = 0;

    for (const cell of week.days) {
      if (cell.isFuture) continue;
      const dayEntry = dayMap.get(cell.dayKey);
      if (dayEntry) {
        const mins = Math.round(dayEntry.minutes);
        cell.minutes = mins;
        cell.sessionCount = dayEntry.sessionCount;
        weekMins += mins;
        weekSessions += dayEntry.sessionCount;
        if (mins > 0) {
          weekActiveDays += 1;
          const ratio = mins / scaleRef;
          if (ratio >= 0.75) cell.level = 4;
          else if (ratio >= 0.45) cell.level = 3;
          else if (ratio >= 0.2) cell.level = 2;
          else cell.level = 1;
        }
      }
    }

    const startDay = week.days[0];
    const endDay = week.days[6];
    weeklyTrend.push({
      weekKey: week.weekKey,
      shortLabel: startDay?.dateLabel || '',
      rangeLabel: startDay && endDay ? `${startDay.dateLabel} تا ${endDay.dateLabel}` : '',
      minutes: weekMins,
      sessionCount: weekSessions,
      activeDays: weekActiveDays,
      isCurrentWeek: wIdx === heatmapWeeks.length - 1,
    });
  }

  const recentFourWeeksMinutes = weeklyTrend
    .slice(8, 12)
    .reduce((acc, w) => acc + w.minutes, 0);
  const previousFourWeeksMinutes = weeklyTrend
    .slice(4, 8)
    .reduce((acc, w) => acc + w.minutes, 0);
  const fourWeekDeltaPercent =
    previousFourWeeksMinutes > 0
      ? Math.round(
          ((recentFourWeeksMinutes - previousFourWeeksMinutes) / previousFourWeeksMinutes) * 100
        )
      : null;

  // Compute longest streak with exact start/end date range
  const sortedDays = Array.from(dayMap.entries())
    .map(([key, val]) => ({ key, ms: val.date.getTime(), date: val.date }))
    .sort((a, b) => a.ms - b.ms);

  let longestStreak = 0;
  let longestStreakRangeLabel = '';
  if (sortedDays.length > 0) {
    let run = 1;
    let runStart = sortedDays[0].date;
    let bestStart = sortedDays[0].date;
    let bestEnd = sortedDays[0].date;
    longestStreak = 1;

    for (let i = 1; i < sortedDays.length; i += 1) {
      const diffDays = Math.round((sortedDays[i].ms - sortedDays[i - 1].ms) / ONE_DAY_MS);
      if (diffDays === 1) {
        run += 1;
        if (run >= longestStreak) {
          longestStreak = run;
          bestStart = runStart;
          bestEnd = sortedDays[i].date;
        }
      } else if (diffDays > 1) {
        run = 1;
        runStart = sortedDays[i].date;
      }
    }

    longestStreakRangeLabel =
      longestStreak === 1
        ? formatSmartShortDate(bestStart, referenceYear)
        : `از ${formatSmartShortDate(bestStart, referenceYear)} تا ${formatSmartShortDate(bestEnd, referenceYear)}`;
  }

  const allOrderedSessions = validSessions
    .map((v) => v.session)
    .sort((a, b) => getSessionTimestampMs(b) - getSessionTimestampMs(a));

  const subjectShares = buildSubjectShares(
    allOrderedSessions,
    files,
    categories,
    totalMinutes,
    referenceYear,
    allOrderedSessions,
    progressHistory
  );
  const topSubject = subjectShares.length > 0 ? subjectShares[0] : null;

  // Group subjects by category
  const catMap = new Map<
    string,
    { name: string; minutes: number; sessionCount: number; fileCount: number }
  >();
  for (const subj of subjectShares) {
    const catId = subj.categoryId || '__uncategorized__';
    const catName = subj.categoryName || 'سایر / بدون دسته‌بندی';
    const existing = catMap.get(catId);
    if (existing) {
      existing.minutes += subj.minutes;
      existing.sessionCount += subj.sessionCount;
      existing.fileCount += 1;
    } else {
      catMap.set(catId, {
        name: catName,
        minutes: subj.minutes,
        sessionCount: subj.sessionCount,
        fileCount: 1,
      });
    }
  }
  const categoryShares: CategoryShareItem[] = Array.from(catMap.entries())
    .map(([categoryId, item]) => ({
      categoryId,
      name: item.name,
      minutes: item.minutes,
      sessionCount: item.sessionCount,
      fileCount: item.fileCount,
      sharePercent: totalMinutes > 0 ? Math.max(1, Math.round((item.minutes / totalMinutes) * 100)) : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  const firstStudyDateLabel = formatSmartShortDate(firstDayStart, referenceYear);
  const dateRangeLabel = `از ${firstStudyDateLabel} تا امروز · ${activeDaysCount} روز فعال`;
  const hourlyDistribution = rawHourDistribution.map((v) => Math.round(v));

  return {
    dateRangeLabel,
    firstStudyDateLabel,
    totalMinutes,
    sessionCount,
    activeDaysCount,
    totalSpanDays,
    consistencyPercent,
    goalMetDaysCount,
    totalStickyNotesCount,
    averageDailyMinutes,
    averageSessionMinutes,
    medianSessionMinutes,
    deepSessionsCount,
    studiedFilesCount: subjectShares.filter((s) => Boolean(s.file)).length,
    totalLibraryFilesCount: files.length,
    totalPagesRead,
    totalPagesAvailable,
    netPagesProgressed,
    sourceBreakdown,
    hourlyDistribution,
    bestDay,
    bestWeek,
    longestSession,
    topSubject,
    peakWeekday,
    peakTimeOfDay,
    weekdayDistribution,
    timeOfDayDistribution,
    weeklyTrend,
    recentFourWeeksMinutes,
    previousFourWeeksMinutes,
    fourWeekDeltaPercent,
    heatmapWeeks,
    longestStreak,
    longestStreakRangeLabel,
    subjectShares,
    categoryShares,
    sessionProgress: buildProgressSummaryFromData(
      progressHistory,
      allOrderedSessions,
      allOrderedSessions,
      undefined,
      true
    ),
  };
}
