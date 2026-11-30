import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpLeft,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Flame,
  Layers,
  Moon,
  SlidersHorizontal,
  StickyNote,
  Sun,
  Sunrise,
  Sunset,
  Zap,
} from 'lucide-react';
import { StudyFile } from '../types';
import {
  DailyStudyStats,
  DailyTimelineItem,
  SessionProgressSummary,
  StudyStreakStats,
  formatCompactMinutesPersian,
  formatDurationPersian,
  formatSignedPercentLabel,
} from '../utils/studyStatsEngine';
import {
  CIRCADIAN_SLOT_COLORS,
  SOURCE_TYPE_COLORS,
  getSeriesColor,
} from '../utils/analyticsTheme';

interface DailyAnalyticsSectionProps {
  dailyStats: DailyStudyStats;
  studyStreak: StudyStreakStats;
  dailyGoalMinutes: number;
  dailyGoalPercent: number;
  todayCompletedTasksCount: number;
  dueReviewsCountToday?: number;
  canGoPrevDay: boolean;
  canGoNextDay: boolean;
  onPrevDay: () => void;
  onNextDay: () => void;
  onResetToday: () => void;
  onOpenReviewPlan?: () => void;
  onUpdateDailyGoal: (minutes: number) => void;
  onOpenFileAtPage?: (file: StudyFile, pageNumber: number) => void;
  SessionProgressKpiCard: React.FC<{
    progress: SessionProgressSummary;
    className?: string;
    style?: React.CSSProperties;
  }>;
}

const DAILY_GOAL_PRESETS = [120, 180, 240, 360, 480];

type ChartBaselineMode = 'none' | 'yesterday' | 'avg7';
type HourlyChartMode = 'line' | 'bar';
type BreakdownMode = 'subjects' | 'categories';

function getProgressToneClass(direction: SessionProgressSummary['direction']): string {
  if (direction === 'up') return 'text-emerald-600 dark:text-emerald-400';
  if (direction === 'down') return 'text-amber-600 dark:text-amber-400';
  return 'text-neutral-900 dark:text-neutral-100';
}

function getCircadianIcon(key: 'night' | 'morning' | 'afternoon' | 'evening') {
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

function getSourceIcon(sourceType: DailyTimelineItem['sourceType']) {
  switch (sourceType) {
    case 'file':
      return BookOpen;
    case 'note':
      return FileText;
    case 'sticky':
      return StickyNote;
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

const DailyAnalyticsSectionComponent: React.FC<DailyAnalyticsSectionProps> = ({
  dailyStats,
  studyStreak,
  dailyGoalMinutes,
  dailyGoalPercent,
  todayCompletedTasksCount,
  dueReviewsCountToday = 0,
  canGoPrevDay,
  canGoNextDay,
  onPrevDay,
  onNextDay,
  onResetToday,
  onOpenReviewPlan,
  onUpdateDailyGoal,
  onOpenFileAtPage,
  SessionProgressKpiCard,
}) => {
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [activeHourIdx, setActiveHourIdx] = useState<number | null>(null);
  const [hourlyChartMode, setHourlyChartMode] = useState<HourlyChartMode>('line');
  const [chartBaseline, setChartBaseline] = useState<ChartBaselineMode>('none');
  const [hoveredRibbonId, setHoveredRibbonId] = useState<string | null>(null);
  const [breakdownMode, setBreakdownMode] = useState<BreakdownMode>('subjects');
  const [hoveredDonutKey, setHoveredDonutKey] = useState<string | null>(null);
  const [timelineOrder, setTimelineOrder] = useState<'desc' | 'asc'>('desc');
  const [timelineFilter, setTimelineFilter] = useState<'all' | 'file'>('all');

  useEffect(() => {
    setActiveHourIdx(null);
    setHoveredRibbonId(null);
    setHoveredDonutKey(null);
  }, [dailyStats.dayKey]);

  const remainingToGoalMinutes = Math.max(0, dailyGoalMinutes - dailyStats.totalMinutes);
  const surplusMinutes = Math.max(0, dailyStats.totalMinutes - dailyGoalMinutes);
  const dayLabelWord = dailyStats.isToday ? 'امروز' : 'این روز';

  const hasBaselineData = useMemo(() => {
    const hasYest = dailyStats.hourlyDistribution.some((h) => h.yesterdayMinutes > 0);
    const hasAvg7 = dailyStats.hourlyDistribution.some((h) => h.sevenDayAvgMinutes > 0);
    return { hasYest, hasAvg7 };
  }, [dailyStats.hourlyDistribution]);

  const effectiveBaseline: ChartBaselineMode =
    chartBaseline === 'yesterday' && !hasBaselineData.hasYest
      ? hasBaselineData.hasAvg7
        ? 'avg7'
        : 'none'
      : chartBaseline === 'avg7' && !hasBaselineData.hasAvg7
        ? 'none'
        : chartBaseline;

  const maxHourMinutes = useMemo(() => {
    const peak = dailyStats.hourlyDistribution.reduce((m, h) => {
      const baseVal =
        effectiveBaseline === 'yesterday'
          ? h.yesterdayMinutes
          : effectiveBaseline === 'avg7'
            ? h.sevenDayAvgMinutes
            : 0;
      return Math.max(m, h.minutes, baseVal);
    }, 0);
    if (peak <= 0) return 60;
    return Math.max(30, Math.ceil(peak / 15) * 15);
  }, [dailyStats.hourlyDistribution, effectiveBaseline]);

  // Smooth Spline Geometry for 24-Hour Curve Chart
  const padTopPct = 18;
  const padBottomPct = 8;
  const plotHeightPct = 100 - padTopPct - padBottomPct;
  const baseLineY = padTopPct + plotHeightPct;

  const hourlyCoords = useMemo(() => {
    const total = Math.max(1, dailyStats.hourlyDistribution.length);
    return dailyStats.hourlyDistribution.map((pt, idx) => {
      const xPct = ((idx + 0.5) / total) * 100;
      const yPct = padTopPct + (1 - pt.minutes / maxHourMinutes) * plotHeightPct;
      const baseMins =
        effectiveBaseline === 'yesterday'
          ? pt.yesterdayMinutes
          : effectiveBaseline === 'avg7'
            ? pt.sevenDayAvgMinutes
            : 0;
      const baseYPct = padTopPct + (1 - baseMins / maxHourMinutes) * plotHeightPct;
      return { xPct, yPct, baseYPct, baseMins, pt };
    });
  }, [dailyStats.hourlyDistribution, maxHourMinutes, plotHeightPct, effectiveBaseline]);

  const smoothHourlyPath = useMemo(
    () =>
      buildClampedSmoothPath(
        hourlyCoords.map((c) => ({ x: c.xPct, y: c.yPct })),
        padTopPct,
        baseLineY
      ),
    [hourlyCoords, baseLineY]
  );

  const smoothBaselinePath = useMemo(
    () =>
      effectiveBaseline !== 'none'
        ? buildClampedSmoothPath(
            hourlyCoords.map((c) => ({ x: c.xPct, y: c.baseYPct })),
            padTopPct,
            baseLineY
          )
        : '',
    [hourlyCoords, baseLineY, effectiveBaseline]
  );

  const smoothHourlyArea = useMemo(() => {
    if (hourlyCoords.length === 0 || !smoothHourlyPath) return '';
    const first = hourlyCoords[0];
    const last = hourlyCoords[hourlyCoords.length - 1];
    return `${smoothHourlyPath} L ${last.xPct.toFixed(3)} ${baseLineY.toFixed(3)} L ${first.xPct.toFixed(3)} ${baseLineY.toFixed(3)} Z`;
  }, [hourlyCoords, smoothHourlyPath, baseLineY]);

  const activeHourPoint =
    activeHourIdx !== null && dailyStats.hourlyDistribution[activeHourIdx]
      ? dailyStats.hourlyDistribution[activeHourIdx]
      : null;

  const activeHoursCount = useMemo(
    () => dailyStats.hourlyDistribution.filter((h) => h.minutes > 0).length,
    [dailyStats.hourlyDistribution]
  );

  // 24-Hour Continuous Session Gantt Blocks (for Hero Mini-Track & Main Timeline Ribbon)
  const sessionGanttBlocks = useMemo(() => {
    return dailyStats.todayTimeline.map((item) => {
      const d = new Date(item.startMs);
      const startMin = Math.max(0, Math.min(1435, d.getHours() * 60 + d.getMinutes()));
      const rawEndMin = startMin + Math.max(5, item.durationMinutes);
      const endMin = Math.min(1440, rawEndMin);
      const leftPct = (startMin / 1440) * 100;
      const widthPct = Math.max(0.85, ((endMin - startMin) / 1440) * 100);
      return {
        ...item,
        leftPct,
        widthPct,
      };
    });
  }, [dailyStats.todayTimeline]);

  const activeRibbonItem = useMemo(
    () => sessionGanttBlocks.find((b) => b.id === hoveredRibbonId) || null,
    [sessionGanttBlocks, hoveredRibbonId]
  );

  // 24-Hour Analog Polar Clock SVG spokes geometry
  const polarClockSpokes = useMemo(() => {
    const cx = 110;
    const cy = 110;
    const innerR = 46;
    const maxOuterR = 84;
    const peakHourMins = Math.max(
      1,
      dailyStats.hourlyDistribution.reduce((m, h) => Math.max(m, h.minutes), 0)
    );

    return dailyStats.hourlyDistribution.map((pt, h) => {
      const angle = -Math.PI / 2 + (h / 24) * 2 * Math.PI;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const hasStudy = pt.minutes > 0;
      const outerR = hasStudy
        ? innerR + Math.max(9, (pt.minutes / peakHourMins) * (maxOuterR - innerR))
        : innerR + 5;

      return {
        hour: h,
        pt,
        hasStudy,
        x1: cx + innerR * cos,
        y1: cy + innerR * sin,
        x2: cx + outerR * cos,
        y2: cy + outerR * sin,
        hitX2: cx + (maxOuterR + 8) * cos,
        hitY2: cy + (maxOuterR + 8) * sin,
      };
    });
  }, [dailyStats.hourlyDistribution]);

  const hasMixedSources = useMemo(() => {
    const hasFile = dailyStats.todayTimeline.some((item) => item.sourceType === 'file');
    const hasNotes = dailyStats.todayTimeline.some(
      (item) => item.sourceType === 'note' || item.sourceType === 'sticky'
    );
    return hasFile && hasNotes;
  }, [dailyStats.todayTimeline]);

  const effectiveTimelineFilter = hasMixedSources ? timelineFilter : 'all';

  const visibleTimeline = useMemo(() => {
    const base =
      effectiveTimelineFilter === 'file'
        ? dailyStats.todayTimeline.filter((item) => item.sourceType === 'file')
        : dailyStats.todayTimeline;
    return timelineOrder === 'desc' ? [...base].reverse() : base;
  }, [dailyStats.todayTimeline, effectiveTimelineFilter, timelineOrder]);

  const maxTimelineMinutes = useMemo(
    () => dailyStats.todayTimeline.reduce((m, item) => Math.max(m, item.durationMinutes), 1),
    [dailyStats.todayTimeline]
  );

  const totalTimelineMinutesSum = useMemo(
    () => dailyStats.todayTimeline.reduce((acc, item) => acc + item.durationMinutes, 0) || 1,
    [dailyStats.todayTimeline]
  );

  const canToggleCategories = dailyStats.categoryShares.length > 1;
  const activeBreakdownMode: BreakdownMode =
    breakdownMode === 'categories' && canToggleCategories ? 'categories' : 'subjects';

  // Monochrome SVG Donut segments for selected day's subject or category distribution
  const donutSegments = useMemo(() => {
    const sourceList =
      activeBreakdownMode === 'categories'
        ? dailyStats.categoryShares.map((c) => ({
            key: c.categoryId,
            title: c.name,
            minutes: c.minutes,
            sharePercent: c.sharePercent,
          }))
        : dailyStats.subjectShares.map((s) => ({
            key: s.key,
            title: s.title,
            minutes: s.minutes,
            sharePercent: s.sharePercent,
          }));

    if (sourceList.length === 0 || dailyStats.totalMinutes <= 0) return [];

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
  }, [activeBreakdownMode, dailyStats.categoryShares, dailyStats.subjectShares, dailyStats.totalMinutes]);

  const activeDonutSegment = useMemo(
    () => donutSegments.find((seg) => seg.key === hoveredDonutKey) || null,
    [donutSegments, hoveredDonutKey]
  );

  const sourceTotalMinutes =
    dailyStats.sourceBreakdown.fileMinutes +
    dailyStats.sourceBreakdown.noteMinutes +
    dailyStats.sourceBreakdown.stickyMinutes;

  const comparisonScaleMax = Math.max(
    1,
    dailyStats.totalMinutes,
    dailyStats.yesterdayMinutes,
    dailyStats.sevenDayAvgMinutes
  );

  const deepSessionRatioPct =
    dailyStats.sessionCount > 0
      ? Math.round((dailyStats.deepSessionsCount / dailyStats.sessionCount) * 100)
      : 0;

  const goalRingRadius = 42;
  const goalRingCircumference = 2 * Math.PI * goalRingRadius;
  const clampedGoalPct = Math.max(0, Math.min(100, dailyGoalPercent));
  const goalRingDashOffset = goalRingCircumference * (1 - clampedGoalPct / 100);

  return (
    <div className="space-y-5">
      {/* HERO FOCAL ANCHOR: Daily Date Navigator + Goal Ring + Comparative Bars + Rhythm Strip */}
      <section
        aria-label="نمای کلی مطالعه روزانه"
        style={{ animationDelay: '55ms' }}
        className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_32px_-4px_rgba(0,0,0,0.10),0_4px_12px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_12px_32px_-4px_rgba(0,0,0,0.45)] overflow-hidden"
      >
        {/* Top Integrated Navigator & Goal Action Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-neutral-100 dark:border-neutral-800/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 bg-neutral-100/90 dark:bg-neutral-800 p-1 rounded-2xl">
              <button
                type="button"
                onClick={onPrevDay}
                disabled={!canGoPrevDay}
                aria-label="روز قبل"
                title="روز قبل"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  canGoPrevDay
                    ? 'text-neutral-700 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-white cursor-pointer'
                    : 'text-neutral-300 dark:text-neutral-600 cursor-not-allowed'
                }`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">روز قبل</span>
              </button>

              <div className="px-3 py-1 flex items-center gap-2 text-xs font-extrabold text-neutral-900 dark:text-neutral-100 whitespace-nowrap tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400 shrink-0" />
                <span>{dailyStats.isToday ? `امروز · ${dailyStats.dateLabel}` : dailyStats.dateLabel}</span>
              </div>

              <button
                type="button"
                onClick={onNextDay}
                disabled={!canGoNextDay}
                aria-label="روز بعد"
                title="روز بعد"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  canGoNextDay
                    ? 'text-neutral-700 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-white cursor-pointer'
                    : 'text-neutral-300 dark:text-neutral-600 cursor-not-allowed'
                }`}
              >
                <span className="hidden sm:inline">روز بعد</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {!dailyStats.isToday && (
              <button
                type="button"
                onClick={onResetToday}
                className="px-3 py-1.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-bold hover:bg-neutral-800 dark:hover:bg-neutral-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                بازگشت به امروز
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs tabular-nums whitespace-nowrap">
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 hidden sm:inline">
              هدف روزانه: <strong className="text-neutral-800 dark:text-neutral-200 font-bold">{formatDurationPersian(dailyGoalMinutes)}</strong>
            </span>
            <button
              type="button"
              onClick={() => setIsEditingGoal((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isEditingGoal
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200/80 dark:hover:bg-neutral-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{isEditingGoal ? 'بستن تنظیم هدف' : 'تغییر هدف'}</span>
            </button>
          </div>
        </div>

        {/* Collapsible Goal Presets Drawer */}
        {isEditingGoal && (
          <div className="px-4 sm:px-6 py-3 bg-neutral-50/80 dark:bg-neutral-950/50 border-b border-neutral-100 dark:border-neutral-800/90 flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
              انتخاب سریع هدف مطالعه روزانه:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {DAILY_GOAL_PRESETS.map((presetMins) => {
                const isSelected = dailyGoalMinutes === presetMins;
                const hrs = presetMins / 60;
                return (
                  <button
                    key={presetMins}
                    type="button"
                    onClick={() => {
                      onUpdateDailyGoal(presetMins);
                      setIsEditingGoal(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0 cursor-pointer ios-spring-btn ${
                      isSelected
                        ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                        : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700'
                    }`}
                  >
                    {hrs} ساعت
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => onUpdateDailyGoal(dailyGoalMinutes - 30)}
                className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                title="30 دقیقه کمتر"
              >
                -30 دقیقه
              </button>
              <button
                type="button"
                onClick={() => onUpdateDailyGoal(dailyGoalMinutes + 30)}
                className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-700 tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                title="30 دقیقه بیشتر"
              >
                +30 دقیقه
              </button>
            </div>
          </div>
        )}

        {/* Main Hero Top Tier: Goal Ring + Total Duration + Visual Benchmark Comparison Bars */}
        <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          {/* Primary Focal Anchor: Radial Goal Gauge + Display Metric */}
          <div className="flex items-center gap-5 min-w-0">
            <div
              className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0"
              role="progressbar"
              aria-label="پیشرفت هدف مطالعه روزانه"
              aria-valuenow={dailyGoalPercent}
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
                    dailyGoalPercent >= 100
                      ? 'stroke-emerald-600 dark:stroke-emerald-400'
                      : 'stroke-indigo-600 dark:stroke-indigo-400'
                  }`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums pointer-events-none">
                <span
                  className={`text-lg sm:text-xl font-extrabold leading-none ${
                    dailyGoalPercent >= 100
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-indigo-600 dark:text-indigo-400'
                  }`}
                >
                  {dailyGoalPercent}%
                </span>
                <span className="text-[10px] font-medium text-neutral-400 dark:text-neutral-500 mt-1 whitespace-nowrap">
                  از هدف
                </span>
              </div>
            </div>

            <div className="min-w-0 space-y-1.5">
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 block whitespace-nowrap">
                {dailyStats.isToday ? 'کل زمان مطالعه امروز' : 'کل زمان مطالعه این روز'}
              </span>

              <div className="text-2xl sm:text-3xl leading-tight font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
                {formatDurationPersian(dailyStats.totalMinutes)}
              </div>

              <div
                className={`text-xs font-semibold tabular-nums truncate ${
                  dailyGoalPercent >= 100
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                {dailyGoalPercent >= 100
                  ? surplusMinutes > 0
                    ? `هدف تکمیل شد (+${formatDurationPersian(surplusMinutes)})`
                    : 'هدف روزانه تکمیل شد'
                  : `مانده تا هدف: ${formatDurationPersian(remainingToGoalMinutes)}`}
              </div>
            </div>
          </div>

          {/* Comparative Visual Bars: Selected Day vs Yesterday vs 7-Day Average */}
          <div className="md:border-r md:pr-6 border-t md:border-t-0 pt-4 md:pt-0 border-neutral-100 dark:border-neutral-800 space-y-2.5 tabular-nums shrink-0 md:min-w-[260px]">
            <div className="flex items-center justify-between gap-3 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                مقایسه با روز قبل و میانگین
              </span>
              {dailyStats.yesterdayDeltaPercent !== null && (
                <span
                  dir="ltr"
                  className={`text-xs font-extrabold ${
                    dailyStats.yesterdayDirection === 'up'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : dailyStats.yesterdayDirection === 'down'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {formatSignedPercentLabel(dailyStats.yesterdayDeltaPercent)}
                </span>
              )}
            </div>

            <div className="space-y-1.5 text-[11px]">
              {/* Selected Day Bar */}
              <div className="flex items-center gap-2.5">
                <span className="w-20 inline-flex items-center gap-1.5 text-neutral-700 dark:text-neutral-200 font-bold shrink-0 whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-indigo-600 dark:bg-indigo-400 shrink-0" />
                  <span>{dayLabelWord}</span>
                </span>
                <div className="flex-1 h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                  <div
                    className="analytics-fill-x h-full bg-indigo-600 dark:bg-indigo-400 rounded-full"
                    style={{
                      animationDelay: '160ms',
                      width:
                        dailyStats.totalMinutes > 0
                          ? `${Math.max(4, Math.round((dailyStats.totalMinutes / comparisonScaleMax) * 100))}%`
                          : '0%',
                    }}
                  />
                </div>
                <span className="w-20 text-left font-bold text-neutral-900 dark:text-neutral-100 shrink-0 whitespace-nowrap">
                  {formatCompactMinutesPersian(dailyStats.totalMinutes)}
                </span>
              </div>

              {/* Yesterday Bar */}
              <div className="flex items-center gap-2.5">
                <span className="w-20 inline-flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400 shrink-0 whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-sky-500 dark:bg-sky-400 shrink-0" />
                  <span>روز قبل</span>
                </span>
                <div className="flex-1 h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                  <div
                    className="analytics-fill-x h-full bg-sky-500 dark:bg-sky-400 rounded-full"
                    style={{
                      animationDelay: '200ms',
                      width:
                        dailyStats.yesterdayMinutes > 0
                          ? `${Math.max(4, Math.round((dailyStats.yesterdayMinutes / comparisonScaleMax) * 100))}%`
                          : '0%',
                    }}
                  />
                </div>
                <span className="w-20 text-left text-neutral-500 dark:text-neutral-400 shrink-0 whitespace-nowrap">
                  {formatCompactMinutesPersian(dailyStats.yesterdayMinutes)}
                </span>
              </div>

              {/* 7-Day Average Bar */}
              <div className="flex items-center gap-2.5">
                <span className="w-20 inline-flex items-center gap-1.5 text-neutral-400 dark:text-neutral-500 shrink-0 whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400 shrink-0" />
                  <span>میانگین ۷ روز</span>
                </span>
                <div className="flex-1 h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                  <div
                    className="analytics-fill-x h-full bg-amber-500 dark:bg-amber-400 rounded-full"
                    style={{
                      animationDelay: '240ms',
                      width:
                        dailyStats.sevenDayAvgMinutes > 0
                          ? `${Math.max(4, Math.round((dailyStats.sevenDayAvgMinutes / comparisonScaleMax) * 100))}%`
                          : '0%',
                    }}
                  />
                </div>
                <span className="w-20 text-left text-neutral-400 dark:text-neutral-500 shrink-0 whitespace-nowrap">
                  {formatCompactMinutesPersian(dailyStats.sevenDayAvgMinutes)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Full-Width 3-Column Daily Rhythm Strip */}
        <div className="px-5 sm:px-6 py-4 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-0 sm:divide-x divide-neutral-100 dark:divide-neutral-800 tabular-nums">
          {/* Rhythm 1: Active Window + Mini 24h Span Track */}
          <div className="sm:pl-5 min-w-0 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                بازه حضور و تمرکز
              </span>
              {dailyStats.focusDensityPercent > 0 && (
                <span className="text-[11px] font-extrabold text-indigo-600 dark:text-indigo-400">
                  {dailyStats.focusDensityPercent}% خالص
                </span>
              )}
            </div>

            {/* Miniature 24h Day Track showing exact session clusters */}
            <div
              dir="ltr"
              className="relative w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden my-1"
              title={
                dailyStats.firstSessionTimeLabel && dailyStats.lastSessionTimeLabel
                  ? `${dailyStats.firstSessionTimeLabel} → ${dailyStats.lastSessionTimeLabel}`
                  : 'خط زمانی روزانه'
              }
            >
              {sessionGanttBlocks.map((block) => (
                <span
                  key={block.id}
                  className={`absolute top-0 bottom-0 rounded-full ${
                    block.isDeep
                      ? 'bg-indigo-600 dark:bg-indigo-400'
                      : 'bg-sky-400 dark:bg-sky-400/80'
                  }`}
                  style={{
                    left: `${block.leftPct}%`,
                    width: `${block.widthPct}%`,
                  }}
                />
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
              <span className="font-bold text-neutral-800 dark:text-neutral-200 shrink-0">
                {dailyStats.firstSessionTimeLabel && dailyStats.lastSessionTimeLabel ? (
                  <span dir="ltr">{dailyStats.firstSessionTimeLabel} → {dailyStats.lastSessionTimeLabel}</span>
                ) : (
                  '—'
                )}
              </span>
              <span className="truncate text-neutral-400 dark:text-neutral-500">
                {dailyStats.activeWindowMinutes > 0
                  ? dailyStats.averageBreakMinutes > 0
                    ? `بازه ${formatCompactMinutesPersian(dailyStats.activeWindowMinutes)} · وقفه ${dailyStats.averageBreakMinutes} دقیقه`
                    : `بازه: ${formatCompactMinutesPersian(dailyStats.activeWindowMinutes)}`
                  : 'بدون نشست ثبت‌شده'}
              </span>
            </div>
          </div>

          {/* Rhythm 2: Study Source Composition */}
          <div className="sm:px-5 min-w-0 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                ترکیب منابع
              </span>
              {sourceTotalMinutes > 0 && (
                <span className="text-[11px] text-neutral-400 dark:text-neutral-500">
                  {dailyStats.subjectShares.length} مورد
                </span>
              )}
            </div>

            {sourceTotalMinutes > 0 ? (
              <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden flex gap-0.5 my-1">
                {dailyStats.sourceBreakdown.fileMinutes > 0 && (
                  <div
                    className={`analytics-fill-x h-full ${SOURCE_TYPE_COLORS.file.bar}`}
                    style={{
                      animationDelay: '220ms',
                      width: `${(dailyStats.sourceBreakdown.fileMinutes / sourceTotalMinutes) * 100}%`,
                    }}
                    title={`جزوه: ${formatDurationPersian(dailyStats.sourceBreakdown.fileMinutes)}`}
                  />
                )}
                {dailyStats.sourceBreakdown.noteMinutes > 0 && (
                  <div
                    className={`analytics-fill-x h-full ${SOURCE_TYPE_COLORS.note.bar}`}
                    style={{
                      animationDelay: '260ms',
                      width: `${(dailyStats.sourceBreakdown.noteMinutes / sourceTotalMinutes) * 100}%`,
                    }}
                    title={`کارت یادداشت: ${formatDurationPersian(dailyStats.sourceBreakdown.noteMinutes)}`}
                  />
                )}
                {dailyStats.sourceBreakdown.stickyMinutes > 0 && (
                  <div
                    className={`analytics-fill-x h-full ${SOURCE_TYPE_COLORS.sticky.bar}`}
                    style={{
                      animationDelay: '300ms',
                      width: `${(dailyStats.sourceBreakdown.stickyMinutes / sourceTotalMinutes) * 100}%`,
                    }}
                    title={`استیکی نوت: ${formatDurationPersian(dailyStats.sourceBreakdown.stickyMinutes)}`}
                  />
                )}
              </div>
            ) : (
              <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full my-1" />
            )}

            <div className="flex items-center gap-3 text-[11px] text-neutral-500 dark:text-neutral-400 overflow-hidden whitespace-nowrap">
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${SOURCE_TYPE_COLORS.file.dot}`} />
                جزوه {formatCompactMinutesPersian(dailyStats.sourceBreakdown.fileMinutes)}
              </span>
              {dailyStats.sourceBreakdown.noteMinutes > 0 && (
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${SOURCE_TYPE_COLORS.note.dot}`} />
                  یادداشت {formatCompactMinutesPersian(dailyStats.sourceBreakdown.noteMinutes)}
                </span>
              )}
              {dailyStats.sourceBreakdown.stickyMinutes > 0 && (
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${SOURCE_TYPE_COLORS.sticky.dot}`} />
                  استیکی {formatCompactMinutesPersian(dailyStats.sourceBreakdown.stickyMinutes)}
                </span>
              )}
              {dailyStats.sourceBreakdown.noteMinutes === 0 &&
                dailyStats.sourceBreakdown.stickyMinutes === 0 && (
                  <span className="text-neutral-400 dark:text-neutral-500 truncate">
                    یادداشت و استیکی: 0 دقیقه
                  </span>
                )}
            </div>
          </div>

          {/* Rhythm 3: Daily Outputs & Spaced Repetition Reviews */}
          <div className="sm:pr-5 min-w-0 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                خروجی و مرورهای {dayLabelWord}
              </span>
              {dailyStats.netPagesProgressed > 0 && (
                <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                  +{dailyStats.netPagesProgressed} صفحه
                </span>
              )}
            </div>
            <div className="text-sm font-extrabold text-neutral-900 dark:text-neutral-100 truncate">
              {dailyStats.todayStickyNotesCount} یادداشت · {todayCompletedTasksCount} کار تکمیل‌شده
            </div>
            <div className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate">
              {dailyStats.isToday && dueReviewsCountToday > 0 && onOpenReviewPlan ? (
                <button
                  type="button"
                  onClick={onOpenReviewPlan}
                  className="inline-flex items-center gap-1 text-neutral-900 dark:text-neutral-100 font-bold hover:underline cursor-pointer truncate max-w-full"
                >
                  <span className="truncate">{dueReviewsCountToday} یادداشت در نوبت مرور امروز</span>
                  <ArrowUpLeft className="w-3 h-3 shrink-0" />
                </button>
              ) : (
                <span className="truncate block">
                  {dailyStats.isToday
                    ? 'تمام مرورهای نوبتی انجام شده است'
                    : `برنامه یادداشت و کارهای ${dayLabelWord}`}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3-COLUMN SUPPORTING KPI STRIP */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {/* KPI 1: Sessions, Visual Session Architecture Strip & Depth */}
        <div
          style={{ animationDelay: '120ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 block whitespace-nowrap">
                {dailyStats.isToday ? 'نشست‌ها و عمق تمرکز امروز' : 'نشست‌ها و عمق تمرکز'}
              </span>
              <div className="text-xl sm:text-2xl font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums mt-1.5 whitespace-nowrap">
                {dailyStats.sessionCount} نشست
              </div>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
          </div>

          {/* Visual Session Architecture Strip: Every session proportional capsule */}
          <div className="space-y-1.5">
            {dailyStats.todayTimeline.length > 0 ? (
              <div
                className="w-full h-2.5 flex items-center gap-0.5 rounded-full overflow-hidden"
                aria-label="ساختار نشست‌های امروز"
              >
                {dailyStats.todayTimeline.map((sess) => {
                  const pct = Math.max(4, (sess.durationMinutes / totalTimelineMinutesSum) * 100);
                  return (
                    <div
                      key={sess.id}
                      style={{ width: `${pct}%` }}
                      title={`${sess.title} · ${formatDurationPersian(sess.durationMinutes)}${sess.isDeep ? ' (تمرکز عمیق)' : ''}`}
                      className={`h-full rounded-full transition-opacity ${
                        sess.isDeep
                          ? 'bg-indigo-600 dark:bg-indigo-400'
                          : 'bg-sky-400 dark:bg-sky-400/80'
                      }`}
                    />
                  );
                })}
              </div>
            ) : (
              <div className="w-full h-2.5 bg-neutral-100 dark:bg-neutral-800 rounded-full" />
            )}

            <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums whitespace-nowrap">
              <span className="truncate">
                {dailyStats.sessionCount > 0
                  ? `میانگین: ${formatDurationPersian(dailyStats.averageSessionMinutes)} · عمیق: ${dailyStats.deepSessionsCount}`
                  : `در ${dayLabelWord} نشستی ثبت نشده است`}
              </span>
              {dailyStats.longestSessionMinutes > 0 && (
                <span className="shrink-0 font-semibold text-neutral-600 dark:text-neutral-300">
                  بلندترین: {formatCompactMinutesPersian(dailyStats.longestSessionMinutes)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* KPI 2: Session Progress vs Previous Session */}
        <SessionProgressKpiCard
          progress={dailyStats.sessionProgress}
          className="analytics-rise-in"
          style={{ animationDelay: '170ms' }}
        />

        {/* KPI 3: Daily Streak Check-in (Today-focused, without weekly 7-day grid) */}
        <div
          style={{ animationDelay: '220ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
                {dailyStats.isToday ? 'وضعیت زنجیره امروز' : 'وضعیت زنجیره فعلی'}
              </span>
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  studyStreak.studiedToday
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                }`}
              >
                <Flame className="w-5 h-5" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
              {studyStreak.currentStreak} روز پیاپی
            </div>
          </div>

          <div className="space-y-2 tabular-nums">
            <div className="flex items-center gap-2 text-xs font-semibold whitespace-nowrap">
              {studyStreak.studiedToday ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="text-emerald-700 dark:text-emerald-300 truncate">
                    زنجیره امروز تثبیت شد
                  </span>
                </>
              ) : studyStreak.currentStreak > 0 ? (
                <>
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="text-amber-700 dark:text-amber-300 truncate">
                    امروز هنوز مطالعه‌ای ثبت نشده
                  </span>
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="text-neutral-600 dark:text-neutral-300 truncate">
                    با یک نشست مطالعه شروع کنید
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400 dark:text-neutral-500 whitespace-nowrap">
              <span className="truncate">
                {dailyStats.peakHour
                  ? `ساعت اوج ${dayLabelWord}: ${dailyStats.peakHour.rangeLabel}`
                  : `آغاز زنجیره روزانه`}
              </span>
              {studyStreak.longestStreak > 0 && (
                <span className="shrink-0 font-semibold text-neutral-600 dark:text-neutral-300">
                  رکورد: {studyStreak.longestStreak} روز
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* INTERACTIVE DUAL-MODE 24-HOUR FOCUS CHART + CONTINUOUS SESSION GANTT RIBBON */}
      <section
        aria-label="توزیع ساعتی مطالعه"
        style={{ animationDelay: '270ms' }}
        className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
                <Clock className="w-3.5 h-3.5" />
              </div>
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap truncate">
                {dailyStats.isToday
                  ? 'توزیع ساعتی مطالعه امروز (24 ساعت)'
                  : `توزیع ساعتی مطالعه (${dailyStats.dateLabel})`}
              </h2>
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1.5 tabular-nums truncate">
              {activeRibbonItem ? (
                <>
                  <span dir="ltr" className="font-bold text-neutral-800 dark:text-neutral-200">
                    {activeRibbonItem.startTimeLabel}–{activeRibbonItem.endTimeLabel}
                  </span>
                  {' · '}
                  <span className="font-bold text-neutral-900 dark:text-neutral-100">
                    {activeRibbonItem.title}
                  </span>
                  {' · '}
                  {formatDurationPersian(activeRibbonItem.durationMinutes)}
                  {activeRibbonItem.isDeep ? ' · تمرکز عمیق' : ''}
                </>
              ) : activeHourPoint ? (
                <>
                  <span className="font-bold text-neutral-800 dark:text-neutral-200">
                    ساعت {activeHourPoint.rangeLabel}
                  </span>
                  {' · '}
                  {activeHourPoint.minutes > 0
                    ? `${formatDurationPersian(activeHourPoint.minutes)} (${activeHourPoint.sessionCount} نشست)`
                    : 'بدون مطالعه'}
                  {activeHourPoint.topSubjects.length > 0 &&
                    ` · ${activeHourPoint.topSubjects.join('، ')}`}
                  {effectiveBaseline === 'yesterday' &&
                    activeHourPoint.yesterdayMinutes > 0 &&
                    ` · روز قبل: ${formatCompactMinutesPersian(activeHourPoint.yesterdayMinutes)}`}
                  {effectiveBaseline === 'avg7' &&
                    activeHourPoint.sevenDayAvgMinutes > 0 &&
                    ` · میانگین 7 روز: ${formatCompactMinutesPersian(activeHourPoint.sevenDayAvgMinutes)}`}
                </>
              ) : dailyStats.peakHour ? (
                `اوج تمرکز در ساعت ${dailyStats.peakHour.rangeLabel} (${formatDurationPersian(dailyStats.peakHour.minutes)})${
                  dailyStats.peakHour.topSubjects.length > 0
                    ? ` · ${dailyStats.peakHour.topSubjects[0]}`
                    : ''
                }`
              ) : (
                'برای مشاهده جزئیات و درس‌های هر ساعت، نشانگر را روی نمودار ببرید'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(hasBaselineData.hasYest || hasBaselineData.hasAvg7) && (
              <div
                role="group"
                aria-label="مبنای مقایسه ساعتی"
                className="inline-flex items-center gap-0.5 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => setChartBaseline('none')}
                  className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    effectiveBaseline === 'none'
                      ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                  }`}
                >
                  فقط {dayLabelWord}
                </button>
                {hasBaselineData.hasYest && (
                  <button
                    type="button"
                    onClick={() => setChartBaseline('yesterday')}
                    className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      effectiveBaseline === 'yesterday'
                        ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                        : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                    }`}
                  >
                    روز قبل
                  </button>
                )}
                {hasBaselineData.hasAvg7 && (
                  <button
                    type="button"
                    onClick={() => setChartBaseline('avg7')}
                    className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      effectiveBaseline === 'avg7'
                        ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                        : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                    }`}
                  >
                    میانگین 7 روز
                  </button>
                )}
              </div>
            )}

            {/* Chart Mode Toggle: Smooth Curve vs Column Bars */}
            <div
              role="group"
              aria-label="حالت نمایش نمودار ساعتی"
              className="inline-flex items-center gap-0.5 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-[11px]"
            >
              <button
                type="button"
                onClick={() => setHourlyChartMode('line')}
                className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  hourlyChartMode === 'line'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                منحنی
              </button>
              <button
                type="button"
                onClick={() => setHourlyChartMode('bar')}
                className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  hourlyChartMode === 'bar'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                ستونی
              </button>
            </div>
          </div>
        </div>

        {/* 24-Hour Interactive Chart Canvas (00:00 left -> 24:00 right) */}
        <div className="w-full" dir="ltr">
          {hourlyChartMode === 'line' ? (
            <div className="relative w-full h-44 sm:h-48">
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                style={{ transformOrigin: '50% 90%', animationDelay: '280ms' }}
                className="analytics-bar-rise absolute inset-0 w-full h-full overflow-visible text-indigo-600 dark:text-indigo-400"
                role="img"
                aria-label="نمودار منحنی مطالعه ۲۴ ساعته"
              >
                <defs>
                  <linearGradient id="dailyHourlyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity="0.00" />
                  </linearGradient>
                </defs>

                {/* Horizontal Gridlines (0%, 50%, 100%) */}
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

                {/* Baseline Ghost Dashed Curve (Yesterday / 7-Day Avg) */}
                {effectiveBaseline !== 'none' && smoothBaselinePath && (
                  <path
                    d={smoothBaselinePath}
                    fill="none"
                    className="stroke-amber-400/80 dark:stroke-amber-400/70"
                    strokeWidth="1.6"
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}

                {/* Vertical Guide on Hovered Hour */}
                {activeHourIdx !== null && hourlyCoords[activeHourIdx] && (
                  <line
                    x1={hourlyCoords[activeHourIdx].xPct}
                    y1={hourlyCoords[activeHourIdx].yPct}
                    x2={hourlyCoords[activeHourIdx].xPct}
                    y2={baseLineY}
                    className="stroke-indigo-300 dark:stroke-indigo-600"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    vectorEffect="non-scaling-stroke"
                  />
                )}

                {smoothHourlyArea && <path d={smoothHourlyArea} fill="url(#dailyHourlyFill)" />}
                {smoothHourlyPath && (
                  <path
                    d={smoothHourlyPath}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>

              {/* Y-Axis Scale */}
              <span
                className="pointer-events-none absolute left-0 -translate-y-full pb-0.5 text-[9px] text-neutral-400 dark:text-neutral-500 tabular-nums"
                style={{ top: `${padTopPct}%` }}
              >
                {formatCompactMinutesPersian(maxHourMinutes)}
              </span>
              <span
                className="pointer-events-none absolute left-0 -translate-y-full pb-0.5 text-[9px] text-neutral-300 dark:text-neutral-600 tabular-nums"
                style={{ top: `${padTopPct + 0.5 * plotHeightPct}%` }}
              >
                {formatCompactMinutesPersian(Math.round(maxHourMinutes / 2))}
              </span>

              {/* 24 Interactive Column Hit Areas + Circular Dots */}
              {hourlyCoords.map((c, idx) => {
                const isSelected = activeHourIdx === idx;
                const colWidthPct = 100 / Math.max(1, hourlyCoords.length);
                const showNode = c.pt.minutes > 0 || isSelected;
                const labelAlignClass =
                  idx === 0
                    ? 'translate-x-0'
                    : idx === hourlyCoords.length - 1
                      ? '-translate-x-full'
                      : '-translate-x-1/2';
                return (
                  <React.Fragment key={c.pt.hour}>
                    <button
                      type="button"
                      aria-label={`ساعت ${c.pt.rangeLabel}: ${formatDurationPersian(c.pt.minutes)}`}
                      onMouseEnter={() => setActiveHourIdx(idx)}
                      onFocus={() => setActiveHourIdx(idx)}
                      onMouseLeave={() => setActiveHourIdx(null)}
                      onClick={() => setActiveHourIdx((prev) => (prev === idx ? null : idx))}
                      className="absolute top-0 bottom-0 cursor-pointer focus:outline-none"
                      style={{
                        left: `${idx * colWidthPct}%`,
                        width: `${colWidthPct}%`,
                      }}
                    />

                    {showNode && (isSelected || c.pt.isPeak) && c.pt.minutes > 0 && (
                      <span
                        className={`pointer-events-none absolute ${labelAlignClass} -translate-y-[calc(100%+9px)] z-20 text-[9px] font-bold text-neutral-900 dark:text-white bg-white/90 dark:bg-neutral-900/90 px-1 rounded whitespace-nowrap tabular-nums`}
                        style={{ left: `${c.xPct}%`, top: `${c.yPct}%` }}
                      >
                        {formatCompactMinutesPersian(c.pt.minutes)}
                      </span>
                    )}

                    {showNode && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-10 block rounded-full transition-transform duration-150 ${
                          isSelected || c.pt.isPeak
                            ? 'w-2.5 h-2.5 bg-emerald-500 dark:bg-emerald-400 ring-2 ring-white dark:ring-neutral-900 scale-110'
                            : c.pt.minutes > 0
                              ? 'w-1.5 h-1.5 bg-indigo-600 dark:bg-indigo-400 ring-1 ring-white dark:ring-neutral-900'
                              : 'w-1.5 h-1.5 bg-neutral-300 dark:bg-neutral-600'
                        }`}
                        style={{ left: `${c.xPct}%`, top: `${c.yPct}%` }}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          ) : (
            <div className="h-44 sm:h-48 pt-6 flex flex-col border-b border-neutral-200/80 dark:border-neutral-800">
              <div className="relative flex-1 min-h-0">
                {/* Subtle Horizontal Reference Gridlines */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex flex-col justify-between"
                >
                  <div className="border-t border-dashed border-neutral-200/75 dark:border-neutral-700/70 relative">
                    <span className="absolute -top-3.5 left-0 text-[9px] text-neutral-400 dark:text-neutral-500 tabular-nums bg-white/95 dark:bg-neutral-900/95 pr-1.5">
                      {formatCompactMinutesPersian(maxHourMinutes)}
                    </span>
                  </div>
                  <div className="border-t border-dashed border-neutral-100 dark:border-neutral-800 relative">
                    <span className="absolute -top-3.5 left-0 text-[9px] text-neutral-300 dark:text-neutral-600 tabular-nums bg-white/95 dark:bg-neutral-900/95 pr-1.5">
                      {formatCompactMinutesPersian(Math.round(maxHourMinutes / 2))}
                    </span>
                  </div>
                  <div />
                </div>

                <div className="relative z-10 h-full flex items-end gap-1 sm:gap-1.5">
                  {dailyStats.hourlyDistribution.map((pt, idx) => {
                    const heightPct =
                      pt.minutes > 0 ? Math.max(8, Math.round((pt.minutes / maxHourMinutes) * 100)) : 2;
                    const baselineMinutes =
                      effectiveBaseline === 'yesterday'
                        ? pt.yesterdayMinutes
                        : effectiveBaseline === 'avg7'
                          ? pt.sevenDayAvgMinutes
                          : 0;
                    const baselinePct =
                      baselineMinutes > 0
                        ? Math.max(6, Math.round((baselineMinutes / maxHourMinutes) * 100))
                        : 0;
                    const isSelected = activeHourIdx === idx;
                    const barLabelAlignClass =
                      idx === 0
                        ? 'left-0 translate-x-0'
                        : idx === dailyStats.hourlyDistribution.length - 1
                          ? 'right-0 translate-x-0'
                          : 'left-1/2 -translate-x-1/2';

                    return (
                      <button
                        key={pt.hour}
                        type="button"
                        onMouseEnter={() => setActiveHourIdx(idx)}
                        onFocus={() => setActiveHourIdx(idx)}
                        onMouseLeave={() => setActiveHourIdx(null)}
                        onClick={() => setActiveHourIdx((prev) => (prev === idx ? null : idx))}
                        aria-label={`ساعت ${pt.rangeLabel}: ${formatDurationPersian(pt.minutes)}`}
                        title={`${pt.rangeLabel} · ${formatDurationPersian(pt.minutes)}${
                          baselineMinutes > 0 ? ` (مبنا: ${formatDurationPersian(baselineMinutes)})` : ''
                        }`}
                        className="relative flex-1 h-full flex items-end group cursor-pointer focus:outline-none"
                      >
                        {pt.minutes > 0 && (
                          <span
                            className={`pointer-events-none absolute ${barLabelAlignClass} mb-1 text-[9px] tabular-nums transition-opacity whitespace-nowrap z-20 ${
                              isSelected || pt.isPeak
                                ? 'opacity-100 font-bold text-neutral-900 dark:text-white'
                                : 'opacity-0 group-hover:opacity-100 font-medium text-neutral-500 dark:text-neutral-400'
                            }`}
                            style={{ bottom: `${heightPct}%` }}
                          >
                            {formatCompactMinutesPersian(pt.minutes)}
                          </span>
                        )}

                        <div className="relative w-full h-full flex items-end">
                          {baselinePct > 0 && (
                            <div
                              aria-hidden="true"
                              className="absolute inset-x-0 bottom-0 rounded-t-md bg-amber-400/40 dark:bg-amber-400/30 transition-all duration-200"
                              style={{ height: `${baselinePct}%` }}
                            />
                          )}
                          <div
                            className={`relative z-10 w-full rounded-t-md transition-all duration-200 ${
                              pt.minutes > 0 ? 'analytics-bar-rise ' : ''
                            }${
                              pt.minutes === 0
                                ? baselinePct > 0
                                  ? 'bg-transparent'
                                  : 'bg-neutral-100 dark:bg-neutral-800/90 group-hover:bg-neutral-200 dark:group-hover:bg-neutral-700'
                                : isSelected || pt.isPeak
                                  ? 'bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.22)]'
                                  : 'bg-indigo-500/85 dark:bg-indigo-400/80 group-hover:bg-indigo-600 dark:group-hover:bg-indigo-300'
                            }`}
                            style={{
                              height: `${heightPct}%`,
                              ...(pt.minutes > 0 ? { animationDelay: `${290 + idx * 10}ms` } : {}),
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

          {/* Continuous 24-Hour Session Gantt Ribbon */}
          <div className="mt-2.5 space-y-1.5">
            <div className="relative h-4 w-full bg-neutral-100/90 dark:bg-neutral-800/80 rounded-xl overflow-hidden">
              {/* Quarter-day divider ticks (06:00, 12:00, 18:00) */}
              <span aria-hidden="true" className="absolute inset-y-0 left-1/4 w-px bg-neutral-200/80 dark:bg-neutral-700/70" />
              <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px bg-neutral-200/80 dark:bg-neutral-700/70" />
              <span aria-hidden="true" className="absolute inset-y-0 left-3/4 w-px bg-neutral-200/80 dark:bg-neutral-700/70" />

              {sessionGanttBlocks.map((block) => {
                const isHovered = hoveredRibbonId === block.id;
                return (
                  <button
                    key={block.id}
                    type="button"
                    onMouseEnter={() => setHoveredRibbonId(block.id)}
                    onFocus={() => setHoveredRibbonId(block.id)}
                    onMouseLeave={() => setHoveredRibbonId(null)}
                    onClick={() =>
                      setHoveredRibbonId((prev) => (prev === block.id ? null : block.id))
                    }
                    aria-label={`${block.title} (${block.startTimeLabel} تا ${block.endTimeLabel})`}
                    title={`${block.startTimeLabel}–${block.endTimeLabel} · ${block.title} (${formatDurationPersian(block.durationMinutes)})`}
                    style={{
                      left: `${block.leftPct}%`,
                      width: `${block.widthPct}%`,
                    }}
                    className={`absolute top-0.5 bottom-0.5 rounded-lg transition-all cursor-pointer focus:outline-none ${
                      block.isDeep
                        ? 'bg-indigo-600 dark:bg-indigo-400'
                        : 'bg-sky-500/80 dark:bg-sky-400/75'
                    } ${isHovered ? 'ring-2 ring-indigo-500/50 dark:ring-indigo-300/60 z-20' : 'z-10'}`}
                  />
                );
              })}
            </div>

            <div className="relative h-4 text-[10px] text-neutral-400 dark:text-neutral-500 tabular-nums select-none">
              <span className="absolute left-0 top-0">00:00</span>
              <span className="absolute left-1/4 -translate-x-1/2 top-0">06:00</span>
              <span className="absolute left-1/2 -translate-x-1/2 top-0">12:00</span>
              <span className="absolute left-3/4 -translate-x-1/2 top-0">18:00</span>
              <span className="absolute right-0 top-0">24:00</span>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-3 pt-2 text-[10px] text-neutral-400 dark:text-neutral-500 tabular-nums"
            dir="rtl"
          >
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600 dark:bg-indigo-400" />
                <span>{dayLabelWord} (عمیق)</span>
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-500/80 dark:bg-sky-400/75" />
                <span>نشست عادی</span>
              </span>
              {effectiveBaseline !== 'none' && (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-400/75 dark:bg-amber-400/65" />
                  <span>{effectiveBaseline === 'yesterday' ? 'روز قبل' : 'میانگین 7 روز اخیر'}</span>
                </span>
              )}
            </div>
            <span className="whitespace-nowrap">
              {activeHoursCount > 0 ? `${activeHoursCount} ساعت فعال` : 'بدون ساعت فعال'}
            </span>
          </div>
        </div>
      </section>

      {/* 2-COLUMN VISUAL INSIGHTS ROW: 24-Hour Polar Study Clock SVG & Circadian Rhythm + Focus Gauges */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* 24-Hour Polar Study Clock SVG */}
        <section
          aria-label="ساعت تمرکز ۲۴ ساعته"
          style={{ animationDelay: '300ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap truncate">
                ساعت تمرکز ۲۴ ساعته
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1 tabular-nums truncate">
                {activeHourPoint
                  ? `ساعت ${activeHourPoint.rangeLabel} · ${
                      activeHourPoint.minutes > 0
                        ? formatDurationPersian(activeHourPoint.minutes)
                        : 'بدون مطالعه'
                    }`
                  : dailyStats.peakHour
                    ? `بیشترین تمرکز ساعت ${dailyStats.peakHour.rangeLabel}`
                    : 'توزیع پرتوهای مطالعه روی صفحه ساعت ۲۴ ساعته'}
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
            {/* Polar 24h Clock Dial */}
            <div dir="ltr" className="relative w-52 h-52 sm:w-56 sm:h-56 shrink-0 mx-auto sm:mx-0">
              <svg viewBox="0 0 220 220" className="w-full h-full overflow-visible" aria-label="ساعت تمرکز ۲۴ ساعته">
                {/* Outer Reference Rings */}
                <circle
                  cx="110"
                  cy="110"
                  r="88"
                  fill="none"
                  className="stroke-neutral-100 dark:stroke-neutral-800"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx="110"
                  cy="110"
                  r="66"
                  fill="none"
                  className="stroke-neutral-100 dark:stroke-neutral-800/80"
                  strokeWidth="1"
                />
                <circle
                  cx="110"
                  cy="110"
                  r="45"
                  fill="none"
                  className="stroke-neutral-200 dark:stroke-neutral-800"
                  strokeWidth="1"
                />

                {/* Cardinal 24h Clock Markers: 00 top, 06 right, 12 bottom, 18 left */}
                <text
                  x="110"
                  y="13"
                  textAnchor="middle"
                  className="fill-neutral-400 dark:fill-neutral-500 text-[9px] font-bold"
                >
                  00
                </text>
                <text
                  x="208"
                  y="113"
                  textAnchor="middle"
                  className="fill-neutral-400 dark:fill-neutral-500 text-[9px] font-bold"
                >
                  06
                </text>
                <text
                  x="110"
                  y="214"
                  textAnchor="middle"
                  className="fill-neutral-400 dark:fill-neutral-500 text-[9px] font-bold"
                >
                  12
                </text>
                <text
                  x="12"
                  y="113"
                  textAnchor="middle"
                  className="fill-neutral-400 dark:fill-neutral-500 text-[9px] font-bold"
                >
                  18
                </text>

                {/* 24 Hourly Radial Rays */}
                {polarClockSpokes.map((spoke) => {
                  const isActive = activeHourIdx === spoke.hour;
                  const isPeak = spoke.pt.isPeak;
                  return (
                    <g key={spoke.hour}>
                      <line
                        x1={spoke.x1}
                        y1={spoke.y1}
                        x2={spoke.x2}
                        y2={spoke.y2}
                        strokeLinecap="round"
                        strokeWidth={isActive ? 6.5 : isPeak ? 6 : spoke.hasStudy ? 4.5 : 2}
                        className={`transition-all duration-150 ${
                          !spoke.hasStudy
                            ? isActive
                              ? 'stroke-neutral-400 dark:stroke-neutral-500'
                              : 'stroke-neutral-200 dark:stroke-neutral-800'
                            : isActive || isPeak
                              ? 'stroke-emerald-500 dark:stroke-emerald-400'
                              : 'stroke-indigo-500 dark:stroke-indigo-400'
                        }`}
                      />
                      {/* Wider Invisible Hit-Area for Smooth Hover */}
                      <line
                        x1={spoke.x1}
                        y1={spoke.y1}
                        x2={spoke.hitX2}
                        y2={spoke.hitY2}
                        stroke="transparent"
                        strokeWidth="12"
                        className="cursor-pointer"
                        onMouseEnter={() => setActiveHourIdx(spoke.hour)}
                        onMouseLeave={() => setActiveHourIdx(null)}
                        onClick={() =>
                          setActiveHourIdx((prev) => (prev === spoke.hour ? null : spoke.hour))
                        }
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Center Dial Readout */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-6 tabular-nums">
                <span className="text-[10px] text-neutral-400 dark:text-neutral-500 whitespace-nowrap">
                  {activeHourPoint
                    ? `${activeHourPoint.hourLabel}:00`
                    : dailyStats.peakHour
                      ? `اوج ${dailyStats.peakHour.hourLabel}:00`
                      : '24 ساعت'}
                </span>
                <span className="text-xs font-extrabold text-neutral-900 dark:text-neutral-100 mt-0.5 whitespace-nowrap">
                  {activeHourPoint
                    ? formatCompactMinutesPersian(activeHourPoint.minutes)
                    : dailyStats.peakHour
                      ? formatCompactMinutesPersian(dailyStats.peakHour.minutes)
                      : '0 دقیقه'}
                </span>
              </div>
            </div>

            {/* Key Daily Rhythm Metrics beside the Clock */}
            <div className="flex-1 w-full space-y-3 tabular-nums">
              <div className="pb-2.5 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2 whitespace-nowrap">
                <span className="text-xs text-neutral-500 dark:text-neutral-400">ساعت اوج تمرکز</span>
                <span className="text-xs font-extrabold text-neutral-900 dark:text-neutral-100">
                  {dailyStats.peakHour
                    ? `${dailyStats.peakHour.rangeLabel} (${formatCompactMinutesPersian(dailyStats.peakHour.minutes)})`
                    : '—'}
                </span>
              </div>

              <div className="pb-2.5 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2 whitespace-nowrap">
                <span className="text-xs text-neutral-500 dark:text-neutral-400">ساعات فعال روز</span>
                <span className="text-xs font-extrabold text-neutral-900 dark:text-neutral-100">
                  {activeHoursCount} از 24 ساعت
                </span>
              </div>

              <div className="pb-2.5 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2 whitespace-nowrap">
                <span className="text-xs text-neutral-500 dark:text-neutral-400">شروع تا پایان</span>
                <span dir="ltr" className="text-xs font-extrabold text-neutral-900 dark:text-neutral-100">
                  {dailyStats.firstSessionTimeLabel && dailyStats.lastSessionTimeLabel
                    ? `${dailyStats.firstSessionTimeLabel} – ${dailyStats.lastSessionTimeLabel}`
                    : '—'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                <span className="text-xs text-neutral-500 dark:text-neutral-400">مجموع وقفه‌ها</span>
                <span className="text-xs font-extrabold text-neutral-900 dark:text-neutral-100">
                  {dailyStats.totalBreakMinutes > 0
                    ? formatCompactMinutesPersian(dailyStats.totalBreakMinutes)
                    : 'بدون وقفه'}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Circadian Distribution + Focus Quality Gauges */}
        <section
          aria-label="ریتم شبانه‌روزی و کیفیت تمرکز"
          style={{ animationDelay: '320ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap truncate">
              ریتم شبانه‌روزی و عمق تمرکز
            </h2>
            <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 tabular-nums whitespace-nowrap shrink-0">
              {dailyStats.totalMinutes > 0
                ? formatCompactMinutesPersian(dailyStats.totalMinutes)
                : '4 بازه روز'}
            </span>
          </div>

          {/* 4-Period Circadian Bars */}
          <div className="space-y-3 tabular-nums">
            {(['night', 'morning', 'afternoon', 'evening'] as const)
              .map((key) => dailyStats.timeOfDayDistribution.find((s) => s.key === key))
              .filter((slot): slot is NonNullable<typeof slot> => Boolean(slot))
              .map((slot) => {
                const SlotIcon = getCircadianIcon(slot.key);
                const slotTheme = CIRCADIAN_SLOT_COLORS[slot.key];
                const pctOfDay =
                  dailyStats.totalMinutes > 0
                    ? Math.round((slot.minutes / dailyStats.totalMinutes) * 100)
                    : 0;
                return (
                  <div key={slot.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-xs whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-2 min-w-0 ${
                          slot.isPeak
                            ? 'font-extrabold text-neutral-900 dark:text-white'
                            : 'font-semibold text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        <SlotIcon className={`w-3.5 h-3.5 shrink-0 ${slotTheme.icon}`} />
                        <span>{slot.label}</span>
                        <span className="text-[11px] font-normal text-neutral-400 dark:text-neutral-500">
                          ({slot.rangeLabel})
                        </span>
                      </span>
                      <span
                        className={`shrink-0 text-[11px] ${
                          slot.isPeak
                            ? 'font-extrabold text-neutral-900 dark:text-white'
                            : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        {slot.minutes > 0
                          ? `${formatCompactMinutesPersian(slot.minutes)} · ${pctOfDay}%`
                          : '0 دقیقه'}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          slot.minutes > 0 ? 'analytics-fill-x ' : ''
                        }${slotTheme.bar}`}
                        style={{
                          width: slot.minutes > 0 ? `${Math.max(4, slot.sharePercent)}%` : '0%',
                          ...(slot.minutes > 0 ? { animationDelay: '350ms' } : {}),
                        }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>

          {/* 3 Compact Visual Quality Gauges */}
          <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-3 gap-3 tabular-nums">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-1 text-[11px] whitespace-nowrap">
                <span className="text-neutral-500 dark:text-neutral-400 truncate">چگالی تمرکز</span>
                <span className="font-extrabold text-indigo-600 dark:text-indigo-400 shrink-0">
                  {dailyStats.focusDensityPercent}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className="analytics-fill-x h-full bg-indigo-600 dark:bg-indigo-400 rounded-full"
                  style={{ animationDelay: '380ms', width: `${dailyStats.focusDensityPercent}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-1 text-[11px] whitespace-nowrap">
                <span className="text-neutral-500 dark:text-neutral-400 truncate">نشست عمیق</span>
                <span className="font-extrabold text-sky-600 dark:text-sky-400 shrink-0">
                  {deepSessionRatioPct}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className="analytics-fill-x h-full bg-sky-500 dark:bg-sky-400 rounded-full"
                  style={{ animationDelay: '410ms', width: `${deepSessionRatioPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-1 text-[11px] whitespace-nowrap">
                <span className="text-neutral-500 dark:text-neutral-400 truncate">پیشرفت هدف</span>
                <span
                  className={`font-extrabold shrink-0 ${
                    dailyGoalPercent >= 100
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {dailyGoalPercent}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className={`analytics-fill-x h-full rounded-full ${
                    dailyGoalPercent >= 100
                      ? 'bg-emerald-600 dark:bg-emerald-400'
                      : 'bg-amber-500 dark:bg-amber-400'
                  }`}
                  style={{ animationDelay: '440ms', width: `${clampedGoalPct}%` }}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 2-Column Row: Subject/Category Share (Interactive Donut + Bars) & Chronological Session + Break Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Subject / Category Share with Interactive Monochrome Donut */}
        <section
          style={{ animationDelay: '350ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 flex flex-col gap-4 max-h-[540px] overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 truncate whitespace-nowrap">
                {activeBreakdownMode === 'categories' ? 'سهم دسته‌بندی‌ها' : 'سهم هر درس'}
              </h2>
              {dailyStats.subjectShares.length > 0 && (
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 tabular-nums shrink-0 whitespace-nowrap">
                  ·{' '}
                  {activeBreakdownMode === 'categories'
                    ? `${dailyStats.categoryShares.length} دسته`
                    : `${dailyStats.subjectShares.length} درس`}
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

          {dailyStats.subjectShares.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-neutral-500 dark:text-neutral-400 bg-neutral-50 dark:bg-neutral-800/50 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl my-auto">
              با باز کردن و مطالعه جزوه، کارت یادداشت یا استیکی‌نوت (حداقل ۵ دقیقه)، سهم هر درس در اینجا نمایش داده می‌شود.
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col gap-4">
              {/* Interactive Minimalist Donut Ring + Legend Summary */}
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
                        {activeDonutSegment ? activeDonutSegment.title : `مجموع ${dayLabelWord}`}
                      </span>
                      <span className="text-[11px] leading-tight font-extrabold text-neutral-900 dark:text-neutral-100 mt-0.5 max-w-[92px] truncate whitespace-nowrap">
                        {activeDonutSegment
                          ? `${formatCompactMinutesPersian(activeDonutSegment.minutes)} · ${activeDonutSegment.sharePercent}%`
                          : formatCompactMinutesPersian(dailyStats.totalMinutes)}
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
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${seg.dotClass}`}
                            />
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

              {/* Detailed Scrollable Subject / Category Breakdown */}
              <div className="flex-1 min-h-0 overflow-y-auto custom-column-scroll [scrollbar-gutter:stable] pl-2 space-y-4">
                {activeBreakdownMode === 'categories'
                  ? dailyStats.categoryShares.map((cat, idx) => {
                      const seriesColor = getSeriesColor(idx);
                      return (
                        <div key={cat.categoryId} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-3 text-xs sm:text-[13px]">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seriesColor.dot}`} />
                              <span className="font-bold text-neutral-900 dark:text-neutral-100 truncate">{cat.name}</span>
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
                  : dailyStats.subjectShares.map((item, idx) => {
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

                          {item.sessionProgress && (
                            <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums">
                              <span className="min-w-0 truncate">
                                {item.sessionCount} نشست
                                {item.sessionProgress.detailLabel
                                  ? ` · ${item.sessionProgress.detailLabel}`
                                  : ''}
                              </span>
                              <span
                                className="font-extrabold shrink-0 whitespace-nowrap"
                                title={item.sessionProgress.detailLabel}
                              >
                                <span className="text-neutral-500 dark:text-neutral-400 font-semibold">
                                  پیشرفت:{' '}
                                </span>
                                <span
                                  dir="ltr"
                                  className={getProgressToneClass(item.sessionProgress.direction)}
                                >
                                  {item.sessionProgress.percentLabel}
                                </span>
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
              </div>
            </div>
          )}
        </section>

        {/* Chronological Study Session & Break Timeline */}
        <section
          style={{ animationDelay: '390ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 flex flex-col gap-4 max-h-[540px] overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 truncate whitespace-nowrap">
                تایم‌لاین نشست‌ها
              </h2>
              {visibleTimeline.length > 0 && (
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 tabular-nums shrink-0 whitespace-nowrap">
                  · {visibleTimeline.length} مورد
                </span>
              )}
            </div>

            {dailyStats.todayTimeline.length > 0 && (
              <div className="flex items-center gap-1.5">
                {hasMixedSources && (
                  <div className="inline-flex items-center gap-0.5 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-[11px]">
                    <button
                      type="button"
                      onClick={() => setTimelineFilter('all')}
                      className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        effectiveTimelineFilter === 'all'
                          ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                          : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                      }`}
                    >
                      همه
                    </button>
                    <button
                      type="button"
                      onClick={() => setTimelineFilter('file')}
                      className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        effectiveTimelineFilter === 'file'
                          ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                          : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                      }`}
                    >
                      فایل‌ها
                    </button>
                  </div>
                )}

                {dailyStats.todayTimeline.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setTimelineOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                    className="px-2.5 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 text-[11px] font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    {timelineOrder === 'desc' ? 'جدیدترین بالا' : 'قدیمی‌ترین بالا'}
                  </button>
                )}
              </div>
            )}
          </div>

          {visibleTimeline.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-neutral-500 dark:text-neutral-400 bg-neutral-50 dark:bg-neutral-800/50 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl my-auto">
              در {dayLabelWord} هنوز نشست مطالعه‌ای ثبت نشده است. با مطالعه فایل‌ها، یادداشت‌ها یا استیکی‌نوت‌ها (حداقل ۵ دقیقه)، زمان دقیق شروع و پایان هر نشست اینجا ثبت می‌شود.
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto custom-column-scroll [scrollbar-gutter:stable] pl-2.5 py-0.5">
              <div className="relative pr-6 space-y-3.5">
                <div
                  aria-hidden="true"
                  className="absolute right-[7px] top-2 bottom-2 w-px bg-neutral-200 dark:bg-neutral-800"
                />

                {visibleTimeline.map((item) => {
                  const durationBarPct = Math.max(
                    12,
                    Math.round((item.durationMinutes / maxTimelineMinutes) * 100)
                  );
                  const SourceIcon = getSourceIcon(item.sourceType);
                  return (
                    <React.Fragment key={item.id}>
                      {timelineOrder === 'asc' && item.gapBeforeMinutes !== null && (
                        <div className="relative text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums py-0.5">
                          <span
                            aria-hidden="true"
                            className="absolute -right-[19px] top-2 w-1.5 h-1.5 rounded-full bg-neutral-300 dark:bg-neutral-600 ring-4 ring-white dark:ring-neutral-900"
                          />
                          <span>
                            فاصله تا نشست بعدی: {formatDurationPersian(item.gapBeforeMinutes)}
                          </span>
                        </div>
                      )}

                      <div className="relative flex items-start justify-between gap-3 pb-3 border-b border-neutral-100 dark:border-neutral-800 last:border-b-0 last:pb-0">
                        <span
                          aria-hidden="true"
                          className={`absolute -right-[21px] top-1.5 w-2.5 h-2.5 rounded-full ring-4 ring-white dark:ring-neutral-900 ${
                            item.isDeep
                              ? 'bg-indigo-600 dark:bg-indigo-400'
                              : 'bg-sky-500 dark:bg-sky-400'
                          }`}
                        />

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <SourceIcon className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 shrink-0" />
                            {onOpenFileAtPage && item.file ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenFileAtPage(item.file!, item.file!.currentPage || 1)
                                }
                                className="text-xs sm:text-[13px] font-bold text-neutral-900 dark:text-neutral-100 hover:underline truncate cursor-pointer text-right"
                              >
                                {item.title}
                              </button>
                            ) : (
                              <span className="text-xs sm:text-[13px] font-bold text-neutral-900 dark:text-neutral-100 truncate">
                                {item.title}
                              </span>
                            )}
                            {item.isDeep && (
                              <Zap
                                className="w-3 h-3 text-amber-500 dark:text-amber-400 shrink-0"
                                aria-label="تمرکز عمیق"
                              />
                            )}
                          </div>

                          <div className="text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums truncate whitespace-nowrap">
                            <span dir="ltr" className="font-semibold text-neutral-600 dark:text-neutral-300">
                              {item.startTimeLabel} – {item.endTimeLabel}
                            </span>
                            {item.categoryName && ` · ${item.categoryName}`}
                            {' · '}
                            {item.sourceType === 'file'
                              ? 'مطالعه جزوه'
                              : item.sourceType === 'note'
                                ? 'کارت یادداشت'
                                : 'استیکی نوت'}
                            {timelineOrder === 'desc' &&
                              item.gapBeforeMinutes !== null &&
                              ` · بعد از ${item.gapBeforeMinutes} دقیقه وقفه`}
                          </div>

                          {/* Subtle Proportional Duration Indicator */}
                          <div className="w-full max-w-[180px] h-1 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                            <div
                              className={`analytics-fill-x h-full rounded-full ${
                                item.isDeep
                                  ? 'bg-indigo-600 dark:bg-indigo-400'
                                  : 'bg-sky-500 dark:bg-sky-400'
                              }`}
                              style={{
                                animationDelay: '410ms',
                                width: `${durationBarPct}%`,
                              }}
                            />
                          </div>
                        </div>

                        <div className="text-left shrink-0 tabular-nums space-y-0.5 whitespace-nowrap">
                          <div className="text-xs font-extrabold text-neutral-900 dark:text-neutral-100">
                            {formatDurationPersian(item.durationMinutes)}
                          </div>
                          {item.progressSummary && (
                            <div
                              className="text-[11px] flex items-center justify-end gap-1"
                              title={item.progressSummary.detailLabel}
                            >
                              <span className="text-neutral-400 dark:text-neutral-500">
                                {item.progressSummary.detailLabel}
                              </span>
                              <span
                                dir="ltr"
                                className={`font-extrabold ${getProgressToneClass(
                                  item.progressSummary.direction
                                )}`}
                              >
                                {item.progressSummary.percentLabel}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </React.Fragment>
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

export const DailyAnalyticsSection = React.memo(DailyAnalyticsSectionComponent);
