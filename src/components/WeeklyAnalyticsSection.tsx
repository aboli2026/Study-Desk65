import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Layers,
  Moon,
  Sun,
  Sunrise,
  Sunset,
  Target,
} from 'lucide-react';
import { StudyFile } from '../types';
import {
  StudyStreakStats,
  WeeklyDayCircadian,
  WeeklyStudyStats,
  formatCompactMinutesPersian,
  formatDurationPersian,
  formatSignedPercentLabel,
} from '../utils/studyStatsEngine';
import {
  CIRCADIAN_SLOT_COLORS,
  HEATMAP_LEVEL_CLASSES,
  SOURCE_TYPE_COLORS,
  getSeriesColor,
} from '../utils/analyticsTheme';

interface WeeklyAnalyticsSectionProps {
  weeklyStats: WeeklyStudyStats;
  studyStreak: StudyStreakStats;
  dailyGoalMinutes: number;
  weeklyCompletedTasksCount: number;
  canGoPrevWeek: boolean;
  canGoNextWeek: boolean;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onResetCurrentWeek: () => void;
  onOpenFileAtPage?: (file: StudyFile, pageNumber: number) => void;
}

type WeeklyChartMode = 'line' | 'bar';
type BreakdownMode = 'subjects' | 'categories';
type CircadianSlotKey = keyof WeeklyDayCircadian;

const CIRCADIAN_SLOTS: {
  key: CircadianSlotKey;
  label: string;
  rangeLabel: string;
}[] = [
  { key: 'night', label: 'بامداد', rangeLabel: '0 تا 6' },
  { key: 'morning', label: 'صبح', rangeLabel: '6 تا 12' },
  { key: 'afternoon', label: 'ظهر و عصر', rangeLabel: '12 تا 18' },
  { key: 'evening', label: 'شب', rangeLabel: '18 تا 24' },
];

function getCircadianIcon(key: CircadianSlotKey) {
  switch (key) {
    case 'night':
      return Moon;
    case 'morning':
      return Sunrise;
    case 'afternoon':
      return Sun;
    case 'evening':
      return Sunset;
  }
}

function buildClampedSmoothPath(
  pts: { x: number; y: number }[],
  minY: number,
  maxY: number
): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(3)} ${pts[0].y.toFixed(3)}`;

  const clampY = (val: number) => Math.max(minY, Math.min(maxY, val));
  let d = `M ${pts[0].x.toFixed(3)} ${pts[0].y.toFixed(3)}`;

  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    const tension = 0.18;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = clampY(p1.y + (p2.y - p0.y) * tension);
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = clampY(p2.y - (p3.y - p1.y) * tension);

    d += ` C ${cp1x.toFixed(3)} ${cp1y.toFixed(3)}, ${cp2x.toFixed(3)} ${cp2y.toFixed(3)}, ${p2.x.toFixed(3)} ${p2.y.toFixed(3)}`;
  }

  return d;
}

const WeeklyAnalyticsSectionComponent: React.FC<WeeklyAnalyticsSectionProps> = ({
  weeklyStats,
  studyStreak,
  dailyGoalMinutes,
  weeklyCompletedTasksCount,
  canGoPrevWeek,
  canGoNextWeek,
  onPrevWeek,
  onNextWeek,
  onResetCurrentWeek,
  onOpenFileAtPage,
}) => {
  const [chartMode, setChartMode] = useState<WeeklyChartMode>('line');
  const [showPrevWeekOverlay, setShowPrevWeekOverlay] = useState<boolean>(false);
  const [showGoalLine, setShowGoalLine] = useState<boolean>(false);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const [hoveredMatrixCell, setHoveredMatrixCell] = useState<{
    dayIdx: number;
    slotKey: CircadianSlotKey;
  } | null>(null);
  const [breakdownMode, setBreakdownMode] = useState<BreakdownMode>('subjects');
  const [hoveredDonutKey, setHoveredDonutKey] = useState<string | null>(null);

  useEffect(() => {
    setSelectedDayIdx(null);
    setHoveredMatrixCell(null);
    setHoveredDonutKey(null);
  }, [weeklyStats.dateRangeLabel]);

  const weeklyGoalMinutes = Math.max(60, dailyGoalMinutes * 7);
  const weeklyGoalPercent =
    weeklyGoalMinutes > 0
      ? Math.min(100, Math.round((weeklyStats.totalMinutes / weeklyGoalMinutes) * 100))
      : 0;
  const rawGoalPercent =
    weeklyGoalMinutes > 0
      ? Math.round((weeklyStats.totalMinutes / weeklyGoalMinutes) * 100)
      : 0;
  const remainingWeeklyMinutes = Math.max(0, weeklyGoalMinutes - weeklyStats.totalMinutes);
  const surplusWeeklyMinutes = Math.max(0, weeklyStats.totalMinutes - weeklyGoalMinutes);

  const goalMetDaysCount = useMemo(
    () =>
      weeklyStats.dailyPoints.filter((pt) => pt.minutes >= Math.max(15, dailyGoalMinutes)).length,
    [weeklyStats.dailyPoints, dailyGoalMinutes]
  );

  const maxConsecutiveActiveDaysInWeek = useMemo(() => {
    let best = 0;
    let run = 0;
    for (const pt of weeklyStats.dailyPoints) {
      if (pt.minutes > 0) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    return best;
  }, [weeklyStats.dailyPoints]);

  const avgDailyGoalPct = useMemo(() => {
    const safeGoal = Math.max(15, dailyGoalMinutes);
    if (weeklyStats.dailyPoints.length === 0) return 0;
    const sumPct = weeklyStats.dailyPoints.reduce(
      (acc, pt) => acc + Math.min(100, Math.round((pt.minutes / safeGoal) * 100)),
      0
    );
    return Math.round(sumPct / weeklyStats.dailyPoints.length);
  }, [weeklyStats.dailyPoints, dailyGoalMinutes]);

  const goalRingRadius = 42;
  const goalRingCircumference = 2 * Math.PI * goalRingRadius;
  const goalRingDashOffset = goalRingCircumference * (1 - weeklyGoalPercent / 100);

  const sourceTotalMinutes =
    weeklyStats.sourceBreakdown.fileMinutes +
    weeklyStats.sourceBreakdown.noteMinutes +
    weeklyStats.sourceBreakdown.stickyMinutes;

  const hasPreviousWeekPoints = useMemo(
    () => weeklyStats.dailyPoints.some((p) => p.previousMinutes > 0),
    [weeklyStats.dailyPoints]
  );

  const maxChartMinutes = useMemo(() => {
    let peak = showGoalLine ? dailyGoalMinutes : 0;
    for (const p of weeklyStats.dailyPoints) {
      peak = Math.max(peak, p.minutes);
      if (showPrevWeekOverlay && hasPreviousWeekPoints) {
        peak = Math.max(peak, p.previousMinutes);
      }
    }
    if (peak <= 0) return 60;
    if (peak <= 60) return 60;
    return Math.ceil(peak / 30) * 30;
  }, [weeklyStats.dailyPoints, showGoalLine, dailyGoalMinutes, showPrevWeekOverlay, hasPreviousWeekPoints]);

  const padTopPct = 18;
  const padBottomPct = 10;
  const plotHeightPct = 100 - padTopPct - padBottomPct;
  const baseLineY = padTopPct + plotHeightPct;

  const chartCoords = useMemo(() => {
    const total = Math.max(1, weeklyStats.dailyPoints.length);
    return weeklyStats.dailyPoints.map((pt, idx) => {
      const xPct = ((idx + 0.5) / total) * 100;
      const yPct = padTopPct + (1 - pt.minutes / maxChartMinutes) * plotHeightPct;
      const prevYPct = padTopPct + (1 - pt.previousMinutes / maxChartMinutes) * plotHeightPct;
      return { xPct, yPct, prevYPct, pt };
    });
  }, [weeklyStats.dailyPoints, maxChartMinutes, plotHeightPct]);

  const smoothLinePath = useMemo(
    () =>
      buildClampedSmoothPath(
        chartCoords.map((c) => ({ x: c.xPct, y: c.yPct })),
        padTopPct,
        baseLineY
      ),
    [chartCoords, baseLineY]
  );

  const smoothPrevPath = useMemo(
    () =>
      buildClampedSmoothPath(
        chartCoords.map((c) => ({ x: c.xPct, y: c.prevYPct })),
        padTopPct,
        baseLineY
      ),
    [chartCoords, baseLineY]
  );

  const smoothAreaPath = useMemo(() => {
    if (chartCoords.length === 0 || !smoothLinePath) return '';
    const first = chartCoords[0];
    const last = chartCoords[chartCoords.length - 1];
    return `${smoothLinePath} L ${last.xPct.toFixed(3)} ${baseLineY.toFixed(3)} L ${first.xPct.toFixed(3)} ${baseLineY.toFixed(3)} Z`;
  }, [chartCoords, smoothLinePath, baseLineY]);

  const goalLineYPct =
    padTopPct + (1 - Math.min(1, dailyGoalMinutes / maxChartMinutes)) * plotHeightPct;

  const activeDayCoord =
    selectedDayIdx !== null && chartCoords[selectedDayIdx] ? chartCoords[selectedDayIdx] : null;

  // Max minutes in any single circadian matrix cell (day × slot) for scaling heat intensity
  const maxMatrixCellMinutes = useMemo(() => {
    let peak = 0;
    for (const pt of weeklyStats.dailyPoints) {
      for (const slot of CIRCADIAN_SLOTS) {
        peak = Math.max(peak, pt.circadianMinutes[slot.key] || 0);
      }
    }
    return peak;
  }, [weeklyStats.dailyPoints]);

  const activeMatrixInfo = useMemo(() => {
    if (!hoveredMatrixCell) return null;
    const day = weeklyStats.dailyPoints[hoveredMatrixCell.dayIdx];
    const slot = CIRCADIAN_SLOTS.find((s) => s.key === hoveredMatrixCell.slotKey);
    if (!day || !slot) return null;
    const mins = day.circadianMinutes[slot.key] || 0;
    return {
      weekdayLabel: day.weekdayLabel,
      dateLabel: day.dateLabel,
      slotLabel: slot.label,
      rangeLabel: slot.rangeLabel,
      minutes: mins,
    };
  }, [hoveredMatrixCell, weeklyStats.dailyPoints]);

  const canToggleCategories = weeklyStats.categoryShares.length > 1;
  const activeBreakdownMode: BreakdownMode =
    breakdownMode === 'categories' && canToggleCategories ? 'categories' : 'subjects';

  const donutSegments = useMemo(() => {
    const sourceList =
      activeBreakdownMode === 'categories'
        ? weeklyStats.categoryShares.map((c) => ({
            key: c.categoryId,
            title: c.name,
            minutes: c.minutes,
            sharePercent: c.sharePercent,
          }))
        : weeklyStats.subjectShares.map((s) => ({
            key: s.key,
            title: s.title,
            minutes: s.minutes,
            sharePercent: s.sharePercent,
          }));

    if (sourceList.length === 0 || weeklyStats.totalMinutes <= 0) return [];

    const topFour = sourceList.slice(0, 4);
    const rest = sourceList.slice(4);
    const grouped =
      rest.length > 0
        ? [
            ...topFour,
            {
              key: '__other__',
              title: activeBreakdownMode === 'categories' ? 'سایر دسته‌ها' : 'سایر درس‌ها',
              minutes: rest.reduce((acc, r) => acc + r.minutes, 0),
              sharePercent: rest.reduce((acc, r) => acc + r.sharePercent, 0),
            },
          ]
        : topFour;

    const total = grouped.reduce((acc, item) => acc + item.minutes, 0) || 1;
    const radius = 42;
    const circumference = 2 * Math.PI * radius;
    let cumulative = 0;

    return grouped.map((item, idx) => {
      const fraction = item.minutes / total;
      const dashLength = fraction * circumference;
      const dashOffset = -cumulative * circumference;
      cumulative += fraction;
      const shade = getSeriesColor(idx, item.key === '__other__');
      return {
        key: item.key,
        title: item.title,
        minutes: item.minutes,
        sharePercent: Math.max(1, Math.round(fraction * 100)),
        strokeClass: shade.stroke,
        dotClass: shade.dot,
        barClass: shade.bar,
        dashArray: `${dashLength} ${circumference}`,
        dashOffset,
      };
    });
  }, [
    activeBreakdownMode,
    weeklyStats.categoryShares,
    weeklyStats.subjectShares,
    weeklyStats.totalMinutes,
  ]);

  const activeDonutSegment = useMemo(
    () => donutSegments.find((seg) => seg.key === hoveredDonutKey) || null,
    [donutSegments, hoveredDonutKey]
  );

  const deepSessionRatioPct =
    weeklyStats.sessionCount > 0
      ? Math.round((weeklyStats.deepSessionsCount / weeklyStats.sessionCount) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* HERO FOCAL ANCHOR: Weekly Navigator + Goal Ring + Weekly Rhythm Strip */}
      <section
        aria-label="نمای کلی مطالعه هفتگی"
        style={{ animationDelay: '55ms' }}
        className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_32px_-4px_rgba(0,0,0,0.10),0_4px_12px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_12px_32px_-4px_rgba(0,0,0,0.45)] overflow-hidden"
      >
        {/* Top Integrated 7-Day Range Navigator */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-neutral-100 dark:border-neutral-800/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 bg-neutral-100/90 dark:bg-neutral-800 p-1 rounded-2xl">
              <button
                type="button"
                onClick={onPrevWeek}
                disabled={!canGoPrevWeek}
                aria-label="7 روز قبل"
                title="7 روز قبل"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  canGoPrevWeek
                    ? 'text-neutral-700 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-white cursor-pointer'
                    : 'text-neutral-300 dark:text-neutral-600 cursor-not-allowed'
                }`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">هفته قبل</span>
              </button>

              <div className="px-3 py-1 flex items-center gap-2 text-xs font-extrabold text-neutral-900 dark:text-neutral-100 whitespace-nowrap tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400 shrink-0" />
                <span>
                  {weeklyStats.isCurrentWeek
                    ? `7 روز اخیر · ${weeklyStats.dateRangeLabel}`
                    : weeklyStats.dateRangeLabel}
                </span>
              </div>

              <button
                type="button"
                onClick={onNextWeek}
                disabled={!canGoNextWeek}
                aria-label="7 روز بعد"
                title="7 روز بعد"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  canGoNextWeek
                    ? 'text-neutral-700 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-white cursor-pointer'
                    : 'text-neutral-300 dark:text-neutral-600 cursor-not-allowed'
                }`}
              >
                <span className="hidden sm:inline">هفته بعد</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {!weeklyStats.isCurrentWeek && (
              <button
                type="button"
                onClick={onResetCurrentWeek}
                className="px-3 py-1.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-bold hover:bg-neutral-800 dark:hover:bg-neutral-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                بازگشت به این هفته
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs tabular-nums whitespace-nowrap">
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
              هدف هفتگی:{' '}
              <strong className="text-neutral-800 dark:text-neutral-200 font-bold">
                {formatDurationPersian(weeklyGoalMinutes)}
              </strong>
              <span className="hidden sm:inline text-neutral-400 dark:text-neutral-500">
                {' '}
                (روزی {formatDurationPersian(dailyGoalMinutes)})
              </span>
            </span>
          </div>
        </div>

        {/* Main Hero Top Tier: Goal Ring + Total Hours + Previous Week Comparison */}
        <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          {/* Primary Focal Anchor: Weekly Goal Radial Ring + Total Hours */}
          <div className="flex items-center gap-5 min-w-0">
            <div
              className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0"
              role="progressbar"
              aria-label="پیشرفت هدف مطالعه هفتگی"
              aria-valuenow={weeklyGoalPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r={goalRingRadius}
                  fill="none"
                  className="stroke-neutral-100 dark:stroke-neutral-800"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={goalRingRadius}
                  fill="none"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={goalRingCircumference}
                  strokeDashoffset={goalRingDashOffset}
                  className={`transition-[stroke-dashoffset] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    rawGoalPercent >= 100
                      ? 'stroke-emerald-600 dark:stroke-emerald-400'
                      : 'stroke-indigo-600 dark:stroke-indigo-400'
                  }`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums pointer-events-none">
                <span
                  className={`text-lg sm:text-xl font-extrabold leading-none ${
                    rawGoalPercent >= 100
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-indigo-600 dark:text-indigo-400'
                  }`}
                >
                  {rawGoalPercent}%
                </span>
                <span className="text-[10px] font-medium text-neutral-400 dark:text-neutral-500 mt-1 whitespace-nowrap">
                  هدف هفته
                </span>
              </div>
            </div>

            <div className="min-w-0 space-y-1.5">
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 block whitespace-nowrap">
                {weeklyStats.isCurrentWeek ? 'کل مطالعه 7 روز اخیر' : 'کل مطالعه این هفته'}
              </span>

              <div className="text-2xl sm:text-3xl leading-tight font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
                {formatDurationPersian(weeklyStats.totalMinutes)}
              </div>

              <div
                className={`text-xs font-semibold tabular-nums truncate ${
                  rawGoalPercent >= 100
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                {rawGoalPercent >= 100
                  ? surplusWeeklyMinutes > 0
                    ? `هدف هفته تکمیل شد (+${formatDurationPersian(surplusWeeklyMinutes)})`
                    : 'هدف هفتگی تکمیل شد'
                  : `مانده تا هدف: ${formatDurationPersian(remainingWeeklyMinutes)}`}
              </div>
            </div>
          </div>

          {/* Right/Left Comparison Block (Clean single-line rows) */}
          <div className="md:border-r md:pr-6 border-t md:border-t-0 pt-4 md:pt-0 border-neutral-100 dark:border-neutral-800 space-y-1.5 tabular-nums shrink-0">
            <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 block whitespace-nowrap">
              مقایسه با هفته قبل
            </span>
            <div className="flex items-center gap-2 whitespace-nowrap">
              {weeklyStats.comparison.deltaPercent !== null && (
                <span
                  dir="ltr"
                  className={`text-lg font-extrabold ${
                    weeklyStats.comparison.direction === 'up'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : weeklyStats.comparison.direction === 'down'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-neutral-900 dark:text-neutral-100'
                  }`}
                >
                  {formatSignedPercentLabel(
                    weeklyStats.comparison.direction === 'down'
                      ? -weeklyStats.comparison.deltaPercent
                      : weeklyStats.comparison.deltaPercent
                  )}
                </span>
              )}
              <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                {weeklyStats.comparison.deltaPercent !== null
                  ? weeklyStats.comparison.direction === 'up'
                    ? 'رشد نسبت به هفته قبل'
                    : weeklyStats.comparison.direction === 'down'
                      ? 'کمتر از هفته قبل'
                      : 'برابر با هفته قبل'
                  : weeklyStats.comparison.summaryLabel}
              </span>
            </div>
            <div className="text-[11px] text-neutral-400 dark:text-neutral-500 whitespace-nowrap">
              {weeklyStats.comparison.previousMinutes > 0
                ? `هفته قبل: ${formatDurationPersian(weeklyStats.comparison.previousMinutes)} · ${weeklyStats.comparison.previousSessions} نشست`
                : 'مبنای مقایسه پس از دو هفته شکل می‌گیرد'}
            </div>
          </div>
        </div>

        {/* Bottom Full-Width 3-Column Weekly Rhythm Strip */}
        <div className="px-5 sm:px-6 py-4 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-0 sm:divide-x divide-neutral-100 dark:divide-neutral-800 tabular-nums">
          {/* Rhythm 1: Daily Average & Peak Day */}
          <div className="sm:pl-5 min-w-0 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                میانگین و روز اوج
              </span>
              <span className="text-[11px] font-extrabold text-neutral-900 dark:text-neutral-100">
                {weeklyStats.activeDaysCount} از 7 روز فعال
              </span>
            </div>
            <div className="text-sm font-extrabold text-neutral-900 dark:text-neutral-100 truncate">
              {weeklyStats.averageActiveDayMinutes > 0
                ? `${formatDurationPersian(weeklyStats.averageActiveDayMinutes)} در روز فعال`
                : '0 دقیقه'}
            </div>
            <span className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate">
              {weeklyStats.peakDay
                ? `اوج هفته: ${weeklyStats.peakDay.weekdayLabel} (${formatCompactMinutesPersian(weeklyStats.peakDay.minutes)})`
                : 'هنوز روز فعالی ثبت نشده است'}
            </span>
          </div>

          {/* Rhythm 2: Weekly Source Composition */}
          <div className="sm:px-5 min-w-0 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                ترکیب منابع هفته
              </span>
              {sourceTotalMinutes > 0 && (
                <span className="text-[11px] text-neutral-400 dark:text-neutral-500">
                  {weeklyStats.subjectShares.length} درس
                </span>
              )}
            </div>

            {sourceTotalMinutes > 0 ? (
              <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden flex gap-0.5 my-1">
                {weeklyStats.sourceBreakdown.fileMinutes > 0 && (
                  <div
                    className={`analytics-fill-x h-full ${SOURCE_TYPE_COLORS.file.bar}`}
                    style={{
                      animationDelay: '220ms',
                      width: `${(weeklyStats.sourceBreakdown.fileMinutes / sourceTotalMinutes) * 100}%`,
                    }}
                    title={`جزوه: ${formatDurationPersian(weeklyStats.sourceBreakdown.fileMinutes)}`}
                  />
                )}
                {weeklyStats.sourceBreakdown.noteMinutes > 0 && (
                  <div
                    className={`analytics-fill-x h-full ${SOURCE_TYPE_COLORS.note.bar}`}
                    style={{
                      animationDelay: '260ms',
                      width: `${(weeklyStats.sourceBreakdown.noteMinutes / sourceTotalMinutes) * 100}%`,
                    }}
                    title={`کارت یادداشت: ${formatDurationPersian(weeklyStats.sourceBreakdown.noteMinutes)}`}
                  />
                )}
                {weeklyStats.sourceBreakdown.stickyMinutes > 0 && (
                  <div
                    className={`analytics-fill-x h-full ${SOURCE_TYPE_COLORS.sticky.bar}`}
                    style={{
                      animationDelay: '300ms',
                      width: `${(weeklyStats.sourceBreakdown.stickyMinutes / sourceTotalMinutes) * 100}%`,
                    }}
                    title={`استیکی نوت: ${formatDurationPersian(weeklyStats.sourceBreakdown.stickyMinutes)}`}
                  />
                )}
              </div>
            ) : (
              <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full my-1" />
            )}

            <div className="flex items-center gap-3 text-[11px] text-neutral-500 dark:text-neutral-400 overflow-hidden whitespace-nowrap">
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${SOURCE_TYPE_COLORS.file.dot}`} />
                جزوه {formatCompactMinutesPersian(weeklyStats.sourceBreakdown.fileMinutes)}
              </span>
              {weeklyStats.sourceBreakdown.noteMinutes > 0 && (
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${SOURCE_TYPE_COLORS.note.dot}`} />
                  یادداشت {formatCompactMinutesPersian(weeklyStats.sourceBreakdown.noteMinutes)}
                </span>
              )}
              {weeklyStats.sourceBreakdown.stickyMinutes > 0 && (
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${SOURCE_TYPE_COLORS.sticky.dot}`} />
                  استیکی {formatCompactMinutesPersian(weeklyStats.sourceBreakdown.stickyMinutes)}
                </span>
              )}
              {weeklyStats.sourceBreakdown.noteMinutes === 0 &&
                weeklyStats.sourceBreakdown.stickyMinutes === 0 && (
                  <span className="text-neutral-400 dark:text-neutral-500 truncate">
                    یادداشت و استیکی: 0 دقیقه
                  </span>
                )}
            </div>
          </div>

          {/* Rhythm 3: Weekly Outputs & Goal Days */}
          <div className="sm:pr-5 min-w-0 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                خروجی و پیشرفت هفته
              </span>
              <span className="text-[11px] font-extrabold text-neutral-900 dark:text-neutral-100">
                {goalMetDaysCount} روز هدف کامل
              </span>
            </div>
            <div className="text-sm font-extrabold text-neutral-900 dark:text-neutral-100 truncate">
              {weeklyStats.weeklyStickyNotesCount} یادداشت · {weeklyCompletedTasksCount} کار
              {weeklyStats.netPagesProgressed > 0
                ? ` · +${weeklyStats.netPagesProgressed} صفحه`
                : ''}
            </div>
            <span className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate">
              {weeklyStats.netPagesProgressed > 0
                ? `پیشروی در ${weeklyStats.progressedFilesCount} جزوه · میانگین کل ${formatCompactMinutesPersian(weeklyStats.averageDailyMinutes)}`
                : `میانگین روزانه کل هفته: ${formatDurationPersian(weeklyStats.averageDailyMinutes)}`}
            </span>
          </div>
        </div>
      </section>

      {/* 3-COLUMN SUPPORTING KPI STRIP */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {/* KPI 1: Weekly Sessions & Deep Focus Gauge */}
        <div
          style={{ animationDelay: '120ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 block">
                نشست‌ها و عمق تمرکز هفته
              </span>
              <div className="text-xl sm:text-2xl font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums mt-1.5">
                {weeklyStats.sessionCount} نشست
              </div>
            </div>
            <div className="w-11 h-11 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
          </div>

          <div className="space-y-1.5 tabular-nums">
            <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden flex mb-2">
              {weeklyStats.sessionCount > 0 && (
                <div
                  className="analytics-fill-x h-full bg-indigo-600 dark:bg-indigo-400 rounded-full"
                  style={{
                    animationDelay: '210ms',
                    width: `${deepSessionRatioPct > 0 ? Math.max(6, deepSessionRatioPct) : 0}%`,
                  }}
                />
              )}
            </div>
            <div className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate whitespace-nowrap">
              {weeklyStats.sessionCount > 0
                ? `میانگین: ${formatDurationPersian(weeklyStats.averageSessionMinutes)} · عمیق (+45 دقیقه): ${weeklyStats.deepSessionsCount}`
                : 'در این هفته نشستی ثبت نشده است'}
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
              {weeklyStats.longestSessionMinutes > 0
                ? `طولانی‌ترین نشست: ${formatDurationPersian(weeklyStats.longestSessionMinutes)}`
                : 'حداقل ۵ دقیقه مطالعه برای ثبت'}
            </div>
          </div>
        </div>

        {/* KPI 2: Daily Goal Achievement Across This Week */}
        <div
          style={{ animationDelay: '170ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
                تحقق هدف روزانه هفته
              </span>
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  goalMetDaysCount > 0
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                    : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                }`}
              >
                <Target className="w-5 h-5" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
              {goalMetDaysCount} از 7 روز
            </div>
          </div>

          <div className="space-y-2 tabular-nums">
            <div
              className="grid grid-cols-7 gap-1.5 items-end h-7"
              dir="ltr"
              aria-label="نسبت تحقق هدف در هر یک از ۷ روز هفته"
            >
              {weeklyStats.dailyPoints.map((pt) => {
                const safeGoal = Math.max(15, dailyGoalMinutes);
                const pct = Math.min(100, Math.round((pt.minutes / safeGoal) * 100));
                const met = pt.minutes >= safeGoal;
                return (
                  <div
                    key={pt.dayKey}
                    title={`${pt.weekdayLabel} (${pt.dateLabel}): ${formatDurationPersian(pt.minutes)} (${pct}% هدف)`}
                    className="h-full bg-neutral-100 dark:bg-neutral-800 rounded-md flex items-end overflow-hidden"
                  >
                    <div
                      className={`w-full rounded-md transition-all ${
                        met
                          ? 'bg-emerald-500 dark:bg-emerald-400'
                          : pt.minutes > 0
                            ? 'bg-indigo-500 dark:bg-indigo-400'
                            : 'bg-transparent'
                      }`}
                      style={{ height: pt.minutes > 0 ? `${Math.max(16, pct)}%` : '0%' }}
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400 dark:text-neutral-500 whitespace-nowrap">
              <span className="truncate">
                میانگین تحقق: {avgDailyGoalPct}% هدف روزانه
              </span>
              {weeklyStats.netPagesProgressed > 0 && (
                <span className="shrink-0 font-semibold text-emerald-600 dark:text-emerald-400">
                  +{weeklyStats.netPagesProgressed} صفحه
                </span>
              )}
            </div>
          </div>
        </div>

        {/* KPI 3: Selected Week Active Days & Consistency */}
        <div
          style={{ animationDelay: '220ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
                روزهای فعال در هفته
              </span>
              <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Flame className="w-5 h-5" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
              {weeklyStats.activeDaysCount} از 7 روز
            </div>
          </div>

          <div className="space-y-2 tabular-nums">
            <div
              className="grid grid-cols-7 gap-1.5"
              dir="ltr"
              aria-label="وضعیت فعالیت در ۷ روز هفته انتخاب‌شده"
            >
              {weeklyStats.dailyPoints.map((pt) => {
                const studied = pt.minutes > 0;
                const shortChar =
                  pt.weekdayLabel === 'پنج‌شنبه'
                    ? 'پ'
                    : pt.weekdayLabel.charAt(0);
                const tileClass = studied
                  ? pt.isToday
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white ring-2 ring-emerald-500/35 dark:ring-emerald-400/40'
                    : 'bg-emerald-600 dark:bg-emerald-500 text-white'
                  : pt.isToday
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-400 dark:ring-indigo-500'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500';
                return (
                  <div
                    key={pt.dayKey}
                    title={`${pt.weekdayLabel} ${pt.dateLabel}: ${studied ? formatDurationPersian(pt.minutes) : 'بدون مطالعه'}`}
                    className={`h-7 rounded-xl flex items-center justify-center text-[11px] font-bold transition-colors ${tileClass}`}
                  >
                    {shortChar}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400 dark:text-neutral-500 whitespace-nowrap">
              <span className="truncate">
                تداوم این هفته: {maxConsecutiveActiveDaysInWeek} روز پیاپی
              </span>
              {studyStreak.currentStreak > 0 && (
                <span className="shrink-0">
                  زنجیره فعلی: {studyStreak.currentStreak} روز
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* INTERACTIVE 7-DAY DUAL-MODE CHART (Line / Bar) + Goal Line + Previous Week + Daily Goal Strip */}
      <section
        aria-label="نمودار روند و مقایسه مطالعه 7 روزه"
        style={{ animationDelay: '270ms' }}
        className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
                <BarChart3 className="w-3.5 h-3.5" />
              </div>
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                روند مطالعه روزانه در هفته
              </h2>
            </div>

            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1.5 tabular-nums truncate">
              {activeDayCoord ? (
                <>
                  <span className="font-bold text-neutral-800 dark:text-neutral-200">
                    {activeDayCoord.pt.weekdayLabel} ({activeDayCoord.pt.dateLabel})
                  </span>
                  {' · '}
                  {activeDayCoord.pt.minutes > 0
                    ? `${formatDurationPersian(activeDayCoord.pt.minutes)} (${activeDayCoord.pt.sessionCount} نشست)`
                    : 'بدون مطالعه'}
                  {activeDayCoord.pt.topSubject && ` · ${activeDayCoord.pt.topSubject}`}
                  {showPrevWeekOverlay &&
                    activeDayCoord.pt.previousMinutes > 0 &&
                    ` · هفته قبل: ${formatCompactMinutesPersian(activeDayCoord.pt.previousMinutes)}`}
                </>
              ) : weeklyStats.peakDay ? (
                `پربازده‌ترین روز: ${weeklyStats.peakDay.weekdayLabel} (${formatDurationPersian(weeklyStats.peakDay.minutes)})${
                  weeklyStats.peakDay.topSubject ? ` · ${weeklyStats.peakDay.topSubject}` : ''
                }`
              ) : (
                'برای مشاهده جزئیات هر روز، نشانگر را روی نمودار ببرید'
              )}
            </p>
          </div>

          {/* Interactive Chart Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Overlay Toggles */}
            <button
              type="button"
              aria-pressed={showGoalLine}
              onClick={() => setShowGoalLine((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                showGoalLine
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/80 dark:hover:bg-neutral-700'
              }`}
            >
              خط هدف روزانه
            </button>

            {hasPreviousWeekPoints && (
              <button
                type="button"
                aria-pressed={showPrevWeekOverlay}
                onClick={() => setShowPrevWeekOverlay((v) => !v)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  showPrevWeekOverlay
                    ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/80 dark:hover:bg-neutral-700'
                }`}
              >
                مقایسه با هفته قبل
              </button>
            )}

            {/* Chart Mode Switcher: Line vs Bar */}
            <div
              role="group"
              aria-label="نوع نمودار هفتگی"
              className="inline-flex items-center gap-0.5 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-[11px]"
            >
              <button
                type="button"
                onClick={() => setChartMode('line')}
                className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  chartMode === 'line'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                منحنی
              </button>
              <button
                type="button"
                onClick={() => setChartMode('bar')}
                className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  chartMode === 'bar'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                ستونی
              </button>
            </div>
          </div>
        </div>

        {/* Chart Canvas (Left -> Right chronologically across the 7 days) */}
        <div className="w-full" dir="ltr">
          {chartMode === 'line' ? (
            <div className="relative w-full h-48 sm:h-52">
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                style={{ transformOrigin: '50% 90%', animationDelay: '280ms' }}
                className="analytics-bar-rise absolute inset-0 w-full h-full overflow-visible text-indigo-600 dark:text-indigo-400"
                role="img"
                aria-label="نمودار منحنی مطالعه 7 روز"
              >
                <defs>
                  <linearGradient id="weeklySmoothArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity="0.00" />
                  </linearGradient>
                </defs>

                {/* Horizontal Reference Gridlines (0%, 50%, 100%) */}
                {[0, 0.5, 1].map((ratio) => {
                  const y = padTopPct + (1 - ratio) * plotHeightPct;
                  return (
                    <line
                      key={ratio}
                      x1={0}
                      y1={y}
                      x2={100}
                      y2={y}
                      className={
                        ratio === 0
                          ? 'stroke-neutral-200 dark:stroke-neutral-700'
                          : 'stroke-neutral-100 dark:stroke-neutral-800'
                      }
                      strokeWidth="1"
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                })}

                {/* Daily Goal Dashed Reference Line */}
                {showGoalLine && (
                  <line
                    x1={0}
                    y1={goalLineYPct}
                    x2={100}
                    y2={goalLineYPct}
                    className="stroke-emerald-500/75 dark:stroke-emerald-400/70"
                    strokeWidth="1.25"
                    strokeDasharray="4 3"
                    vectorEffect="non-scaling-stroke"
                  />
                )}

                {/* Previous Week Ghost Dashed Curve */}
                {showPrevWeekOverlay && hasPreviousWeekPoints && smoothPrevPath && (
                  <path
                    d={smoothPrevPath}
                    fill="none"
                    className="stroke-amber-400/80 dark:stroke-amber-400/70"
                    strokeWidth="1.8"
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}

                {/* Active Day Vertical Guide */}
                {activeDayCoord && (
                  <line
                    x1={activeDayCoord.xPct}
                    y1={activeDayCoord.yPct}
                    x2={activeDayCoord.xPct}
                    y2={baseLineY}
                    className="stroke-indigo-300 dark:stroke-indigo-600"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    vectorEffect="non-scaling-stroke"
                  />
                )}

                {/* Smooth Gradient Fill + Primary Smooth Curve */}
                {smoothAreaPath && <path d={smoothAreaPath} fill="url(#weeklySmoothArea)" />}
                {smoothLinePath && (
                  <path
                    d={smoothLinePath}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>

              {/* Y-Axis Scale & Goal Pill-free Micro-Labels */}
              <span
                className="pointer-events-none absolute left-0 -translate-y-full pb-0.5 text-[9px] text-neutral-400 dark:text-neutral-500 tabular-nums"
                style={{ top: `${padTopPct}%` }}
              >
                {formatCompactMinutesPersian(maxChartMinutes)}
              </span>
              {showGoalLine && (
                <span
                  className="pointer-events-none absolute right-0 -translate-y-full pb-0.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums"
                  style={{ top: `${goalLineYPct}%` }}
                >
                  هدف ({formatCompactMinutesPersian(dailyGoalMinutes)})
                </span>
              )}

              {/* Interactive Hit Targets, Value Labels & Nodes */}
              {chartCoords.map((c, idx) => {
                const isSelected = selectedDayIdx === idx;
                const isToday = c.pt.isToday;
                const colWidthPct = 100 / Math.max(1, chartCoords.length);
                const metGoal = c.pt.minutes >= dailyGoalMinutes;
                const labelAlignClass =
                  idx === 0
                    ? 'translate-x-0'
                    : idx === chartCoords.length - 1
                      ? '-translate-x-full'
                      : '-translate-x-1/2';

                return (
                  <React.Fragment key={c.pt.dayKey}>
                    <button
                      type="button"
                      aria-label={`${c.pt.weekdayLabel} ${c.pt.dateLabel}: ${formatDurationPersian(c.pt.minutes)}`}
                      onClick={() => setSelectedDayIdx((prev) => (prev === idx ? null : idx))}
                      onMouseEnter={() => setSelectedDayIdx(idx)}
                      onFocus={() => setSelectedDayIdx(idx)}
                      onMouseLeave={() => setSelectedDayIdx(null)}
                      className="absolute top-0 bottom-0 cursor-pointer focus:outline-none"
                      style={{
                        left: `${idx * colWidthPct}%`,
                        width: `${colWidthPct}%`,
                      }}
                    />

                    {c.pt.minutes > 0 && (
                      <span
                        className={`pointer-events-none absolute ${labelAlignClass} -translate-y-[calc(100%+10px)] text-[10px] tabular-nums whitespace-nowrap ${
                          isSelected || isToday
                            ? 'font-bold text-neutral-900 dark:text-white'
                            : 'font-semibold text-neutral-500 dark:text-neutral-400'
                        }`}
                        style={{ left: `${c.xPct}%`, top: `${c.yPct}%` }}
                      >
                        {formatCompactMinutesPersian(c.pt.minutes)}
                      </span>
                    )}

                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-150 ${
                        isSelected
                          ? 'w-3.5 h-3.5 bg-indigo-600 dark:bg-indigo-400 border-2 border-white dark:border-neutral-900 scale-110 ring-2 ring-indigo-600 dark:ring-indigo-400'
                          : metGoal
                            ? 'w-2.5 h-2.5 bg-emerald-500 dark:bg-emerald-400 border-2 border-white dark:border-neutral-900'
                            : isToday
                              ? 'w-2.5 h-2.5 bg-indigo-600 dark:bg-indigo-400 border-2 border-white dark:border-neutral-900'
                              : 'w-2.5 h-2.5 bg-white dark:bg-neutral-900 border-2 border-indigo-600 dark:border-indigo-400'
                      }`}
                      style={{ left: `${c.xPct}%`, top: `${c.yPct}%` }}
                    />
                  </React.Fragment>
                );
              })}
            </div>
          ) : (
            /* Comparative 7-Day Vertical Bars Mode */
            <div className="h-48 sm:h-52 pt-7 flex flex-col border-b border-neutral-200/80 dark:border-neutral-800">
              <div className="relative flex-1 min-h-0">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex flex-col justify-between"
                >
                  <div className="border-t border-dashed border-neutral-200/75 dark:border-neutral-700/70 relative">
                    <span className="absolute -top-3.5 left-0 text-[9px] text-neutral-400 dark:text-neutral-500 tabular-nums bg-white/95 dark:bg-neutral-900/95 pr-1.5">
                      {formatCompactMinutesPersian(maxChartMinutes)}
                    </span>
                  </div>
                  <div className="border-t border-dashed border-neutral-100 dark:border-neutral-800 relative">
                    <span className="absolute -top-3.5 left-0 text-[9px] text-neutral-300 dark:text-neutral-600 tabular-nums bg-white/95 dark:bg-neutral-900/95 pr-1.5">
                      {formatCompactMinutesPersian(Math.round(maxChartMinutes / 2))}
                    </span>
                  </div>
                  <div />
                </div>

                {showGoalLine && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 z-20 border-t border-dashed border-emerald-500/80 dark:border-emerald-400/70"
                    style={{
                      bottom: `${Math.min(100, Math.round((dailyGoalMinutes / maxChartMinutes) * 100))}%`,
                    }}
                  >
                    <span className="absolute right-0 -top-4 text-[9px] font-bold text-emerald-600 dark:text-emerald-400 bg-white/90 dark:bg-neutral-900/90 px-1 tabular-nums">
                      هدف ({formatCompactMinutesPersian(dailyGoalMinutes)})
                    </span>
                  </div>
                )}

                <div className="relative z-10 h-full grid grid-cols-7 gap-2 sm:gap-4 items-end px-1 sm:px-3">
                  {weeklyStats.dailyPoints.map((pt, idx) => {
                    const curPct =
                      pt.minutes > 0 ? Math.max(6, Math.round((pt.minutes / maxChartMinutes) * 100)) : 2;
                    const prevPct =
                      pt.previousMinutes > 0
                        ? Math.max(6, Math.round((pt.previousMinutes / maxChartMinutes) * 100))
                        : 0;
                    const isSelected = selectedDayIdx === idx;
                    const metGoal = pt.minutes >= dailyGoalMinutes;
                    const barLabelAlignClass =
                      idx === 0
                        ? 'left-0 translate-x-0'
                        : idx === weeklyStats.dailyPoints.length - 1
                          ? 'right-0 translate-x-0'
                          : 'left-1/2 -translate-x-1/2';

                    return (
                      <button
                        key={pt.dayKey}
                        type="button"
                        onMouseEnter={() => setSelectedDayIdx(idx)}
                        onFocus={() => setSelectedDayIdx(idx)}
                        onMouseLeave={() => setSelectedDayIdx(null)}
                        onClick={() => setSelectedDayIdx((prev) => (prev === idx ? null : idx))}
                        aria-label={`${pt.weekdayLabel} ${pt.dateLabel}: ${formatDurationPersian(pt.minutes)}`}
                        className="relative h-full flex items-end group cursor-pointer focus:outline-none"
                      >
                        {pt.minutes > 0 && (
                          <span
                            className={`pointer-events-none absolute ${barLabelAlignClass} mb-1 text-[9px] sm:text-[10px] tabular-nums whitespace-nowrap z-20 ${
                              isSelected || pt.isToday
                                ? 'font-bold text-neutral-900 dark:text-white'
                                : 'font-medium text-neutral-500 dark:text-neutral-400 group-hover:text-neutral-900 dark:group-hover:text-white'
                            }`}
                            style={{ bottom: `${curPct}%` }}
                          >
                            {formatCompactMinutesPersian(pt.minutes)}
                          </span>
                        )}

                        <div className="relative w-full h-full flex items-end justify-center gap-1">
                          {showPrevWeekOverlay && hasPreviousWeekPoints && prevPct > 0 && (
                            <div
                              aria-hidden="true"
                              className="w-2.5 sm:w-3.5 rounded-t-md bg-amber-400/45 dark:bg-amber-400/35 transition-all duration-200"
                              style={{ height: `${prevPct}%` }}
                            />
                          )}
                          <div
                            className={`w-full max-w-[28px] sm:max-w-[34px] rounded-t-lg transition-all duration-200 ${
                              pt.minutes > 0 ? 'analytics-bar-rise ' : ''
                            }${
                              pt.minutes === 0
                                ? 'bg-neutral-100 dark:bg-neutral-800'
                                : metGoal
                                  ? 'bg-emerald-600 dark:bg-emerald-400'
                                  : isSelected || pt.isToday
                                    ? 'bg-indigo-600 dark:bg-indigo-400'
                                    : 'bg-indigo-500/80 dark:bg-indigo-400/75 group-hover:bg-indigo-600 dark:group-hover:bg-indigo-300'
                            }`}
                            style={{
                              height: `${curPct}%`,
                              ...(pt.minutes > 0 ? { animationDelay: `${290 + idx * 35}ms` } : {}),
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Crisp X-Axis Labels + Daily Goal Achievement Indicators */}
          <div className="grid grid-cols-7 pt-2.5 gap-1">
            {weeklyStats.dailyPoints.map((pt, idx) => {
              const isSelected = selectedDayIdx === idx;
              const metGoal = pt.minutes >= dailyGoalMinutes;
              const delta = pt.minutes - pt.previousMinutes;
              return (
                <button
                  key={pt.dayKey}
                  type="button"
                  onClick={() => setSelectedDayIdx((prev) => (prev === idx ? null : idx))}
                  onMouseEnter={() => setSelectedDayIdx(idx)}
                  onMouseLeave={() => setSelectedDayIdx(null)}
                  className={`flex flex-col items-center py-1.5 px-1 rounded-xl transition-colors cursor-pointer min-w-0 ${
                    isSelected
                      ? 'bg-neutral-100 dark:bg-neutral-800'
                      : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1 max-w-full">
                    {metGoal && (
                      <Check
                        className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0"
                        aria-label="هدف روزانه تکمیل شد"
                      />
                    )}
                    <span
                      className={`text-[11px] truncate whitespace-nowrap ${
                        pt.isToday || isSelected
                          ? 'font-bold text-neutral-900 dark:text-white'
                          : 'font-medium text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      {pt.weekdayShort}
                    </span>
                  </div>
                  <span className="text-[10px] text-neutral-400 dark:text-neutral-500 tabular-nums truncate whitespace-nowrap max-w-full mt-0.5">
                    {pt.dateLabel}
                  </span>
                  {showPrevWeekOverlay && hasPreviousWeekPoints && (pt.minutes > 0 || pt.previousMinutes > 0) && (
                    <span
                      dir="ltr"
                      className={`text-[9px] font-bold tabular-nums mt-0.5 truncate whitespace-nowrap max-w-full ${
                        delta > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : delta < 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-neutral-400 dark:text-neutral-500'
                      }`}
                    >
                      {delta > 0
                        ? `+${formatCompactMinutesPersian(delta)}`
                        : delta < 0
                          ? `-${formatCompactMinutesPersian(Math.abs(delta))}`
                          : '='}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Chart Legend */}
          <div
            dir="rtl"
            className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-1 border-t border-neutral-100 dark:border-neutral-800 text-[10px] text-neutral-400 dark:text-neutral-500 whitespace-nowrap"
          >
            <div className="flex items-center gap-4 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 dark:bg-indigo-400" />
                <span>{weeklyStats.isCurrentWeek ? 'این هفته' : 'هفته انتخاب‌شده'}</span>
              </span>
              {showPrevWeekOverlay && hasPreviousWeekPoints && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-400/75 dark:bg-amber-400/65" />
                  <span>هفته قبل</span>
                </span>
              )}
              {showGoalLine && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 border-t-2 border-dashed border-emerald-500 dark:border-emerald-400" />
                  <span>هدف روزانه</span>
                </span>
              )}
            </div>
            <span className="tabular-nums truncate">
              {goalMetDaysCount > 0
                ? `${goalMetDaysCount} روز رسیدن به هدف روزانه`
                : 'نشانگر سبز نشان‌دهنده تکمیل هدف روزانه است'}
            </span>
          </div>
        </div>
      </section>

      {/* 2-COLUMN VISUAL PATTERNS: Weekly Circadian Rhythm Matrix (7×4) + Subject/Category Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Visual 1: 7×4 Weekly Circadian Rhythm Matrix + 4-Period Summary */}
        <section
          aria-label="ریتم شبانه‌روزی مطالعه در هفته"
          style={{ animationDelay: '325ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                ماتریس ریتم شبانه‌روزی هفته
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums truncate">
                {activeMatrixInfo ? (
                  <>
                    <span className="font-bold text-neutral-800 dark:text-neutral-200">
                      {activeMatrixInfo.weekdayLabel} ({activeMatrixInfo.dateLabel}) ·{' '}
                      {activeMatrixInfo.slotLabel}
                    </span>
                    {' · '}
                    {activeMatrixInfo.minutes > 0
                      ? formatDurationPersian(activeMatrixInfo.minutes)
                      : 'بدون مطالعه'}
                  </>
                ) : (
                  'توزیع ساعات طلایی مطالعه از بامداد تا شب در هر ۷ روز'
                )}
              </p>
            </div>

            <div className="flex items-center gap-1 text-[10px] text-neutral-400 dark:text-neutral-500 shrink-0 whitespace-nowrap">
              <span>کم</span>
              <span className={`w-2.5 h-2.5 rounded-[3px] inline-block ${HEATMAP_LEVEL_CLASSES[0]}`} />
              <span className={`w-2.5 h-2.5 rounded-[3px] inline-block ${HEATMAP_LEVEL_CLASSES[1]}`} />
              <span className={`w-2.5 h-2.5 rounded-[3px] inline-block ${HEATMAP_LEVEL_CLASSES[2]}`} />
              <span className={`w-2.5 h-2.5 rounded-[3px] inline-block ${HEATMAP_LEVEL_CLASSES[4]}`} />
              <span>زیاد</span>
            </div>
          </div>

          {/* 4 rows (Night/Morning/Afternoon/Evening) × 7 columns (rolling 7 days left -> right) */}
          <div className="space-y-2 my-auto" dir="ltr">
            <div className="grid grid-cols-[76px_repeat(7,minmax(0,1fr))] sm:grid-cols-[92px_repeat(7,minmax(0,1fr))] items-center gap-1.5 text-[10px] text-neutral-400 dark:text-neutral-500 pb-1">
              <span />
              {weeklyStats.dailyPoints.map((pt) => (
                <span
                  key={pt.dayKey}
                  className={`text-center truncate whitespace-nowrap ${
                    pt.isToday ? 'font-extrabold text-indigo-600 dark:text-indigo-400' : 'font-semibold'
                  }`}
                >
                  {pt.weekdayShort}
                </span>
              ))}
            </div>

            {CIRCADIAN_SLOTS.map((slot) => {
              const SlotIcon = getCircadianIcon(slot.key);
              const slotTheme = CIRCADIAN_SLOT_COLORS[slot.key];
              return (
                <div
                  key={slot.key}
                  className="grid grid-cols-[76px_repeat(7,minmax(0,1fr))] sm:grid-cols-[92px_repeat(7,minmax(0,1fr))] items-center gap-1.5"
                >
                  <div
                    dir="rtl"
                    className="flex items-center justify-end gap-1.5 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 pr-1 whitespace-nowrap"
                  >
                    <span className="whitespace-nowrap">{slot.label}</span>
                    <SlotIcon className={`w-3.5 h-3.5 shrink-0 ${slotTheme.icon}`} />
                  </div>

                  {weeklyStats.dailyPoints.map((pt, dayIdx) => {
                    const mins = pt.circadianMinutes[slot.key] || 0;
                    const ratio = maxMatrixCellMinutes > 0 ? mins / maxMatrixCellMinutes : 0;
                    const isHovered =
                      hoveredMatrixCell?.dayIdx === dayIdx &&
                      hoveredMatrixCell?.slotKey === slot.key;

                    let cellTone =
                      'bg-neutral-100/90 dark:bg-neutral-800/80 text-neutral-300 dark:text-neutral-600';
                    if (mins > 0) {
                      if (ratio >= 0.72) {
                        cellTone = 'bg-emerald-700 dark:bg-emerald-400 text-white dark:text-neutral-950';
                      } else if (ratio >= 0.42) {
                        cellTone = 'bg-emerald-500 dark:bg-emerald-600 text-white';
                      } else if (ratio >= 0.18) {
                        cellTone =
                          'bg-emerald-400 dark:bg-emerald-800 text-emerald-950 dark:text-emerald-100';
                      } else {
                        cellTone =
                          'bg-emerald-200 dark:bg-emerald-950/90 text-emerald-900 dark:text-emerald-200';
                      }
                    }

                    return (
                      <button
                        key={`${pt.dayKey}-${slot.key}`}
                        type="button"
                        onMouseEnter={() => setHoveredMatrixCell({ dayIdx, slotKey: slot.key })}
                        onFocus={() => setHoveredMatrixCell({ dayIdx, slotKey: slot.key })}
                        onMouseLeave={() => setHoveredMatrixCell(null)}
                        aria-label={`${pt.weekdayLabel} ${slot.label}: ${formatDurationPersian(mins)}`}
                        title={`${pt.weekdayLabel} (${pt.dateLabel}) · ${slot.label}: ${formatDurationPersian(mins)}`}
                        className={`h-9 rounded-xl flex items-center justify-center text-[10px] font-bold tabular-nums transition-transform duration-150 cursor-pointer focus:outline-none ${cellTone} ${
                          isHovered
                            ? 'scale-[1.06] ring-2 ring-emerald-600 dark:ring-emerald-300 ring-offset-1 dark:ring-offset-neutral-900'
                            : 'hover:scale-[1.03]'
                        }`}
                      >
                        {mins >= 60
                          ? `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`
                          : mins > 0
                            ? `${mins}`
                            : '·'}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* 4-Period Weekly Aggregate Bars (Clean 2x2 grid — zero cramping) */}
          <div
            dir="rtl"
            className="grid grid-cols-2 gap-x-6 gap-y-3 pt-4 border-t border-neutral-100 dark:border-neutral-800 tabular-nums"
          >
            {weeklyStats.timeOfDayDistribution.map((bucket) => {
              const bucketTheme = CIRCADIAN_SLOT_COLORS[bucket.key];
              return (
                <div key={bucket.key} className="space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-[11px] whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${bucketTheme.dot}`} />
                      <span
                        className={
                          bucket.isPeak
                            ? 'font-extrabold text-neutral-900 dark:text-white truncate'
                            : 'font-semibold text-neutral-600 dark:text-neutral-300 truncate'
                        }
                      >
                        {bucket.label}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 text-[10px] whitespace-nowrap ${
                        bucket.isPeak
                          ? 'font-bold text-neutral-900 dark:text-white'
                          : 'text-neutral-400 dark:text-neutral-500'
                      }`}
                    >
                      {bucket.minutes > 0 ? formatCompactMinutesPersian(bucket.minutes) : '0 دقیقه'}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        bucket.minutes > 0 ? 'analytics-fill-x ' : ''
                      }${bucketTheme.bar}`}
                      style={{
                        width: bucket.minutes > 0 ? `${Math.max(6, bucket.sharePercent)}%` : '0%',
                        ...(bucket.minutes > 0 ? { animationDelay: '360ms' } : {}),
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Visual 2: Interactive Monochrome Donut + Subject/Category Share Breakdown */}
        <section
          aria-label="سهم درس‌ها و دسته‌بندی‌ها در هفته"
          style={{ animationDelay: '375ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 flex flex-col gap-4 max-h-[540px] overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 truncate whitespace-nowrap">
                {activeBreakdownMode === 'categories' ? 'سهم دسته‌بندی‌ها' : 'سهم هر درس'}
              </h2>
              {weeklyStats.subjectShares.length > 0 && (
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 tabular-nums shrink-0 whitespace-nowrap">
                  ·{' '}
                  {activeBreakdownMode === 'categories'
                    ? `${weeklyStats.categoryShares.length} دسته`
                    : `${weeklyStats.subjectShares.length} درس`}
                </span>
              )}
            </div>

            {canToggleCategories && (
              <div className="inline-flex items-center gap-0.5 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setBreakdownMode('subjects');
                    setHoveredDonutKey(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    activeBreakdownMode === 'subjects'
                      ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                  }`}
                >
                  درس‌ها
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBreakdownMode('categories');
                    setHoveredDonutKey(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    activeBreakdownMode === 'categories'
                      ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                  }`}
                >
                  دسته‌بندی‌ها
                </button>
              </div>
            )}
          </div>

          {weeklyStats.subjectShares.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-neutral-500 dark:text-neutral-400 bg-neutral-50 dark:bg-neutral-800/50 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl my-auto">
              در این بازه ۷ روزه هنوز نشست مطالعه‌ای برای درس‌ها ثبت نشده است.
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col gap-4">
              {donutSegments.length > 0 && (
                <div className="flex flex-col sm:flex-row items-center gap-5 pb-4 border-b border-neutral-100 dark:border-neutral-800 shrink-0">
                  <div className="relative w-36 h-36 shrink-0">
                    <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-hidden="true">
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        fill="none"
                        className="stroke-neutral-100 dark:stroke-neutral-800"
                        strokeWidth="8.5"
                      />
                      {donutSegments.map((seg) => {
                        const isDimmed =
                          hoveredDonutKey !== null && hoveredDonutKey !== seg.key;
                        return (
                          <circle
                            key={seg.key}
                            cx="50"
                            cy="50"
                            r="42"
                            fill="none"
                            strokeWidth={hoveredDonutKey === seg.key ? '10.5' : '8.5'}
                            strokeDasharray={seg.dashArray}
                            strokeDashoffset={seg.dashOffset}
                            strokeLinecap="butt"
                            opacity={isDimmed ? 0.3 : 1}
                            className={`${seg.strokeClass} transition-all duration-150 cursor-pointer`}
                            onMouseEnter={() => setHoveredDonutKey(seg.key)}
                            onMouseLeave={() => setHoveredDonutKey(null)}
                          />
                        );
                      })}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-5 tabular-nums">
                      <span className="text-[10px] text-neutral-400 dark:text-neutral-500 truncate max-w-[92px] whitespace-nowrap">
                        {activeDonutSegment ? activeDonutSegment.title : 'مجموع هفته'}
                      </span>
                      <span className="text-[11px] leading-tight font-extrabold text-neutral-900 dark:text-neutral-100 mt-0.5 max-w-[92px] truncate whitespace-nowrap">
                        {activeDonutSegment
                          ? `${formatCompactMinutesPersian(activeDonutSegment.minutes)} · ${activeDonutSegment.sharePercent}%`
                          : formatCompactMinutesPersian(weeklyStats.totalMinutes)}
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 w-full space-y-1 tabular-nums">
                    {donutSegments.map((seg) => {
                      const isActive = hoveredDonutKey === seg.key;
                      return (
                        <button
                          key={seg.key}
                          type="button"
                          onMouseEnter={() => setHoveredDonutKey(seg.key)}
                          onMouseLeave={() => setHoveredDonutKey(null)}
                          onClick={() =>
                            setHoveredDonutKey((prev) => (prev === seg.key ? null : seg.key))
                          }
                          className={`w-full flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-xl transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:focus-visible:ring-indigo-400/50 ${
                            isActive
                              ? 'bg-neutral-100 dark:bg-neutral-800'
                              : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seg.dotClass}`} />
                            <span className="font-semibold text-neutral-700 dark:text-neutral-200 truncate">
                              {seg.title}
                            </span>
                          </div>
                          <span className="text-neutral-500 dark:text-neutral-400 shrink-0 text-[11px] whitespace-nowrap">
                            {formatCompactMinutesPersian(seg.minutes)} · {seg.sharePercent}%
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Detailed Scrollable Ranked Breakdown */}
              <div className="flex-1 min-h-0 overflow-y-auto custom-column-scroll [scrollbar-gutter:stable] pl-2 space-y-4">
                {activeBreakdownMode === 'categories'
                  ? weeklyStats.categoryShares.map((cat, idx) => {
                      const seriesColor = getSeriesColor(idx);
                      return (
                        <div key={cat.categoryId} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-3 text-xs sm:text-[13px]">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seriesColor.dot}`} />
                              <span className="font-bold text-neutral-900 dark:text-neutral-100 truncate">
                                {cat.name}
                              </span>
                              <span className="text-[11px] text-neutral-400 dark:text-neutral-500 shrink-0 tabular-nums whitespace-nowrap">
                                · {cat.fileCount} منبع · {cat.sessionCount} نشست
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 tabular-nums text-xs whitespace-nowrap">
                              <span className="font-bold text-neutral-900 dark:text-neutral-100">
                                {formatDurationPersian(cat.minutes)}
                              </span>
                              <span className="text-neutral-400 dark:text-neutral-500">·</span>
                              <span className="font-semibold text-neutral-600 dark:text-neutral-400 w-9 text-left">
                                {cat.sharePercent}%
                              </span>
                            </div>
                          </div>
                          <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                            <div
                              className={`analytics-fill-x h-full rounded-full transition-all duration-300 ${seriesColor.bar}`}
                              style={{
                                animationDelay: '370ms',
                                width: `${Math.min(100, Math.max(3, cat.sharePercent))}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })
                  : weeklyStats.subjectShares.map((item, idx) => {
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
                                <span className="font-bold text-neutral-900 dark:text-neutral-100 truncate">
                                  {item.title}
                                </span>
                              )}
                              {item.categoryName && (
                                <span className="text-[11px] text-neutral-400 dark:text-neutral-500 shrink-0 hidden sm:inline whitespace-nowrap">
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
                              className={`analytics-fill-x h-full rounded-full transition-all duration-300 ${seriesColor.bar}`}
                              style={{
                                animationDelay: '370ms',
                                width: `${Math.min(100, Math.max(3, item.sharePercent))}%`,
                              }}
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums">
                            <span className="min-w-0 truncate">
                              {item.sessionCount} نشست در هفته · میانگین{' '}
                              {formatCompactMinutesPersian(
                                Math.round(item.minutes / Math.max(1, item.sessionCount))
                              )}
                            </span>
                            {item.periodPagesDelta && item.periodPagesDelta > 0 ? (
                              <span className="font-bold text-emerald-600 dark:text-emerald-400 shrink-0 whitespace-nowrap">
                                +{item.periodPagesDelta} صفحه این هفته
                              </span>
                            ) : item.lastStudiedLabel ? (
                              <span className="shrink-0 whitespace-nowrap">
                                آخرین: {item.lastStudiedLabel}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export const WeeklyAnalyticsSection = React.memo(WeeklyAnalyticsSectionComponent);
