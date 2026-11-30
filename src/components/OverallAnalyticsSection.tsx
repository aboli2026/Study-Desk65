import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  Download,
  Flame,
  Layers,
  Moon,
  Sun,
  Sunrise,
  Sunset,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { StudyFile } from '../types';
import {
  OverallStudyStats,
  StudyStreakStats,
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

interface OverallAnalyticsSectionProps {
  overallStats: OverallStudyStats;
  studyStreak: StudyStreakStats;
  dailyGoalMinutes: number;
  totalCompletedTasksCount: number;
  exportSuccess: boolean;
  onExportCsv: () => void;
  onOpenFileAtPage?: (file: StudyFile, pageNumber: number) => void;
  selectedCategoryId: string;
  onSelectCategoryId: React.Dispatch<React.SetStateAction<string>>;
  subjectShareListSlot: React.ReactNode;
}

type TrendChartMode = 'line' | 'bar';
type WeekdayVisualMode = 'radar' | 'bars';
type DonutBreakdownMode = 'categories' | 'subjects';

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

const OverallAnalyticsSectionComponent: React.FC<OverallAnalyticsSectionProps> = ({
  overallStats,
  studyStreak,
  totalCompletedTasksCount,
  exportSuccess,
  onExportCsv,
  onOpenFileAtPage,
  selectedCategoryId,
  onSelectCategoryId,
  subjectShareListSlot,
}) => {
  const [trendMode, setTrendMode] = useState<TrendChartMode>('line');
  const [showTrendAverage, setShowTrendAverage] = useState<boolean>(false);
  const [activeTrendIdx, setActiveTrendIdx] = useState<number | null>(null);

  const [selectedHeatmapCell, setSelectedHeatmapCell] = useState<
    OverallStudyStats['heatmapWeeks'][number]['days'][number] | null
  >(null);

  const [weekdayMode, setWeekdayMode] = useState<WeekdayVisualMode>('radar');
  const [hoveredWeekdayIdx, setHoveredWeekdayIdx] = useState<number | null>(null);

  const [hoveredHourIdx, setHoveredHourIdx] = useState<number | null>(null);

  const canShowCategoryDonut = overallStats.categoryShares.length > 1;
  const [donutMode, setDonutMode] = useState<DonutBreakdownMode>('categories');
  const [hoveredDonutKey, setHoveredDonutKey] = useState<string | null>(null);

  const effectiveDonutMode: DonutBreakdownMode =
    donutMode === 'categories' && canShowCategoryDonut ? 'categories' : 'subjects';

  // Ring metrics for Hero consistency ring
  const heroRingRadius = 42;
  const heroRingCircumference = 2 * Math.PI * heroRingRadius;
  const clampedConsistency = Math.max(0, Math.min(100, overallStats.consistencyPercent));
  const heroRingDashOffset = heroRingCircumference * (1 - clampedConsistency / 100);

  const deepSessionRatioPct =
    overallStats.sessionCount > 0
      ? Math.round((overallStats.deepSessionsCount / overallStats.sessionCount) * 100)
      : 0;
  const goalSuccessRatePct =
    overallStats.activeDaysCount > 0
      ? Math.round((overallStats.goalMetDaysCount / overallStats.activeDaysCount) * 100)
      : 0;
  const libraryCoveragePct =
    overallStats.totalLibraryFilesCount > 0
      ? Math.min(100, Math.round((overallStats.studiedFilesCount / overallStats.totalLibraryFilesCount) * 100))
      : 0;
  const pagesCoveragePct =
    overallStats.totalPagesAvailable > 0
      ? Math.min(100, Math.round((overallStats.totalPagesRead / overallStats.totalPagesAvailable) * 100))
      : 0;

  const sourceTotalMinutes =
    overallStats.sourceBreakdown.fileMinutes +
    overallStats.sourceBreakdown.noteMinutes +
    overallStats.sourceBreakdown.stickyMinutes;

  // 12-week Trend calculations
  const avgWeeklyMinutes = useMemo(() => {
    const nonZero = overallStats.weeklyTrend.filter((p) => p.minutes > 0);
    if (nonZero.length === 0) return 0;
    return Math.round(nonZero.reduce((acc, p) => acc + p.minutes, 0) / nonZero.length);
  }, [overallStats.weeklyTrend]);

  const maxTrendMinutes = useMemo(() => {
    const peak = overallStats.weeklyTrend.reduce((m, p) => Math.max(m, p.minutes), 0);
    if (peak <= 0) return 120;
    return Math.ceil(peak / 60) * 60;
  }, [overallStats.weeklyTrend]);

  const padTopPct = 18;
  const padBottomPct = 10;
  const plotHeightPct = 100 - padTopPct - padBottomPct;
  const baseLineY = padTopPct + plotHeightPct;

  const trendCoords = useMemo(() => {
    const total = Math.max(1, overallStats.weeklyTrend.length);
    return overallStats.weeklyTrend.map((pt, idx) => {
      const xPct = ((idx + 0.5) / total) * 100;
      const yPct = padTopPct + (1 - pt.minutes / maxTrendMinutes) * plotHeightPct;
      return { xPct, yPct, pt };
    });
  }, [overallStats.weeklyTrend, maxTrendMinutes, plotHeightPct]);

  const smoothTrendPath = useMemo(
    () =>
      buildClampedSmoothPath(
        trendCoords.map((c) => ({ x: c.xPct, y: c.yPct })),
        padTopPct,
        baseLineY
      ),
    [trendCoords, baseLineY]
  );

  const smoothTrendArea = useMemo(() => {
    if (trendCoords.length === 0 || !smoothTrendPath) return '';
    const first = trendCoords[0];
    const last = trendCoords[trendCoords.length - 1];
    return `${smoothTrendPath} L ${last.xPct.toFixed(3)} ${baseLineY.toFixed(3)} L ${first.xPct.toFixed(3)} ${baseLineY.toFixed(3)} Z`;
  }, [trendCoords, smoothTrendPath, baseLineY]);

  const avgLineYPct =
    avgWeeklyMinutes > 0
      ? padTopPct + (1 - Math.min(1, avgWeeklyMinutes / maxTrendMinutes)) * plotHeightPct
      : 0;

  const activeTrendPoint =
    activeTrendIdx !== null && overallStats.weeklyTrend[activeTrendIdx]
      ? overallStats.weeklyTrend[activeTrendIdx]
      : null;

  // 7-Axis Radar Geometry for Saturday..Friday Weekday Distribution
  const radarData = useMemo(() => {
    const cx = 130;
    const cy = 122;
    const maxR = 76;
    const count = overallStats.weekdayDistribution.length || 7;
    const maxMins = Math.max(
      1,
      overallStats.weekdayDistribution.reduce((m, d) => Math.max(m, d.minutes), 0)
    );

    const gridLevels = [0.33, 0.66, 1].map((scale) =>
      Array.from({ length: count }, (_, idx) => {
        const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / count;
        const r = maxR * scale;
        return `${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`;
      }).join(' ')
    );

    const axes = overallStats.weekdayDistribution.map((day, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / count;
      const outerX = cx + maxR * Math.cos(angle);
      const outerY = cy + maxR * Math.sin(angle);
      const labelR = maxR + 21;
      const labelX = cx + labelR * Math.cos(angle);
      const labelY = cy + labelR * Math.sin(angle);
      const norm = day.minutes > 0 ? Math.max(0.12, day.minutes / maxMins) : 0.04;
      const vx = cx + maxR * norm * Math.cos(angle);
      const vy = cy + maxR * norm * Math.sin(angle);
      return {
        idx,
        day,
        outerX,
        outerY,
        labelX,
        labelY,
        vx,
        vy,
      };
    });

    const polygonPoints = axes.map((a) => `${a.vx.toFixed(2)},${a.vy.toFixed(2)}`).join(' ');

    return { cx, cy, gridLevels, axes, polygonPoints, hasData: maxMins > 1 || overallStats.totalMinutes > 0 };
  }, [overallStats.weekdayDistribution, overallStats.totalMinutes]);

  const activeWeekdayInfo =
    hoveredWeekdayIdx !== null && overallStats.weekdayDistribution[hoveredWeekdayIdx]
      ? overallStats.weekdayDistribution[hoveredWeekdayIdx]
      : null;

  // 24-hour chronotype bars
  const maxHourlyMinutes = useMemo(() => {
    const peak = overallStats.hourlyDistribution.reduce((m, v) => Math.max(m, v), 0);
    return Math.max(1, peak);
  }, [overallStats.hourlyDistribution]);

  const peakHourlyValue = useMemo(
    () => overallStats.hourlyDistribution.reduce((m, v) => Math.max(m, v), 0),
    [overallStats.hourlyDistribution]
  );

  // Interactive Monochrome Donut for Categories or Top Subjects
  const donutSegments = useMemo(() => {
    const sourceList =
      effectiveDonutMode === 'categories'
        ? overallStats.categoryShares.map((c) => ({
            key: c.categoryId,
            title: c.name,
            minutes: c.minutes,
            sharePercent: c.sharePercent,
            isCategory: true,
          }))
        : overallStats.subjectShares.map((s) => ({
            key: s.key,
            title: s.title,
            minutes: s.minutes,
            sharePercent: s.sharePercent,
            isCategory: false,
          }));

    if (sourceList.length === 0 || overallStats.totalMinutes <= 0) return [];

    const topFour = sourceList.slice(0, 4);
    const rest = sourceList.slice(4);
    const grouped =
      rest.length > 0
        ? [
            ...topFour,
            {
              key: '__other__',
              title: effectiveDonutMode === 'categories' ? 'سایر دسته‌ها' : 'سایر درس‌ها',
              minutes: rest.reduce((acc, r) => acc + r.minutes, 0),
              sharePercent: rest.reduce((acc, r) => acc + r.sharePercent, 0),
              isCategory: effectiveDonutMode === 'categories',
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
        isCategory: item.isCategory,
        strokeClass: shade.stroke,
        dotClass: shade.dot,
        dashArray: `${dashLength} ${circumference}`,
        dashOffset,
      };
    });
  }, [effectiveDonutMode, overallStats.categoryShares, overallStats.subjectShares, overallStats.totalMinutes]);

  const activeDonutSegment = useMemo(
    () => donutSegments.find((seg) => seg.key === hoveredDonutKey) || null,
    [donutSegments, hoveredDonutKey]
  );

  return (
    <div className="space-y-5">
      {/* HERO FOCAL ANCHOR: All-Time Consistency Ring + Lifetime Duration + 4-Week Momentum + 3-Col Strip */}
      <section
        aria-label="نمای کلی عملکرد کل دوره"
        style={{ animationDelay: '55ms' }}
        className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_32px_-4px_rgba(0,0,0,0.10),0_4px_12px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_12px_32px_-4px_rgba(0,0,0,0.45)] overflow-hidden"
      >
        {/* Top Integrated Lifetime Span Bar & CSV Export */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-neutral-100 dark:border-neutral-800/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-bold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap min-w-0">
            <div className="w-7 h-7 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 flex items-center justify-center shrink-0">
              <Calendar className="w-3.5 h-3.5" />
            </div>
            <span className="truncate">
              {overallStats.firstStudyDateLabel
                ? `کارنامه کل دوره · از ${overallStats.firstStudyDateLabel} تا امروز`
                : 'کارنامه و رکوردهای کل دوره مطالعه'}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs tabular-nums shrink-0 whitespace-nowrap">
            {overallStats.totalSpanDays > 0 && (
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 hidden sm:inline">
                {overallStats.activeDaysCount} روز فعال در بازه {overallStats.totalSpanDays} روزه
              </span>
            )}
            {overallStats.sessionCount > 0 && (
              <button
                type="button"
                onClick={onExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {exportSuccess ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-300">گزارش CSV ذخیره شد</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>خروجی گزارش (CSV)</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Main Hero Top Tier: Radial Consistency Gauge + Total Hours + 4-Week Momentum */}
        <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-5 min-w-0">
            <div
              className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0"
              role="progressbar"
              aria-label="شاخص پایداری مطالعه در کل دوره"
              aria-valuenow={clampedConsistency}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r={heroRingRadius}
                  fill="none"
                  className="stroke-neutral-100 dark:stroke-neutral-800"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={heroRingRadius}
                  fill="none"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={heroRingCircumference}
                  strokeDashoffset={heroRingDashOffset}
                  className={`transition-[stroke-dashoffset] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    clampedConsistency >= 75
                      ? 'stroke-emerald-600 dark:stroke-emerald-400'
                      : 'stroke-indigo-600 dark:stroke-indigo-400'
                  }`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums pointer-events-none">
                <span
                  className={`text-lg sm:text-xl font-extrabold leading-none ${
                    clampedConsistency >= 75
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-indigo-600 dark:text-indigo-400'
                  }`}
                >
                  {clampedConsistency}%
                </span>
                <span className="text-[10px] font-medium text-neutral-400 dark:text-neutral-500 mt-1 whitespace-nowrap">
                  پایداری کل
                </span>
              </div>
            </div>

            <div className="min-w-0 space-y-1.5">
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 block whitespace-nowrap">
                مجموع کل زمان مطالعه
              </span>
              <div className="text-2xl sm:text-3xl leading-tight font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
                {formatDurationPersian(overallStats.totalMinutes)}
              </div>
              <div className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 tabular-nums truncate">
                {overallStats.sessionCount > 0
                  ? `${overallStats.sessionCount} نشست ثبت‌شده · میانگین روز فعال: ${formatDurationPersian(overallStats.averageDailyMinutes)}`
                  : 'با ثبت اولین نشست مطالعه، کارنامه کل دوره شکل می‌گیرد'}
              </div>
            </div>
          </div>

          {/* Right/End 4-Week Rolling Momentum Comparison */}
          <div className="md:border-r md:pr-6 border-t md:border-t-0 pt-4 md:pt-0 border-neutral-100 dark:border-neutral-800 space-y-1.5 tabular-nums shrink-0">
            <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 block whitespace-nowrap">
              مومنتوم ۴ هفته اخیر
            </span>
            <div className="flex items-center gap-2 whitespace-nowrap">
              {overallStats.fourWeekDeltaPercent !== null && (
                <span
                  dir="ltr"
                  className={`text-lg font-extrabold ${
                    overallStats.fourWeekDeltaPercent > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : overallStats.fourWeekDeltaPercent < 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-neutral-900 dark:text-neutral-100'
                  }`}
                >
                  {formatSignedPercentLabel(overallStats.fourWeekDeltaPercent)}
                </span>
              )}
              <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300 whitespace-nowrap">
                {overallStats.fourWeekDeltaPercent !== null
                  ? overallStats.fourWeekDeltaPercent > 0
                    ? 'شتاب صعودی نسبت به ماه قبل'
                    : overallStats.fourWeekDeltaPercent < 0
                      ? 'کاهش نسبت به ۴ هفته قبل'
                      : 'ثابت نسبت به ۴ هفته قبل'
                  : overallStats.recentFourWeeksMinutes > 0
                    ? `${formatDurationPersian(overallStats.recentFourWeeksMinutes)} در ۴ هفته اخیر`
                    : 'در انتظار تکمیل روند ماهانه'}
              </span>
            </div>
            <div className="text-[11px] text-neutral-400 dark:text-neutral-500 whitespace-nowrap">
              {overallStats.previousFourWeeksMinutes > 0
                ? `۴ هفته اخیر: ${formatCompactMinutesPersian(overallStats.recentFourWeeksMinutes)} · ماه قبل: ${formatCompactMinutesPersian(overallStats.previousFourWeeksMinutes)}`
                : overallStats.recentFourWeeksMinutes > 0
                  ? `۴ هفته گذشته: ${formatDurationPersian(overallStats.recentFourWeeksMinutes)}`
                  : 'مبنای مقایسه پس از ثبت مطالعه دو ماهه'}
            </div>
          </div>
        </div>

        {/* Bottom Full-Width 3-Column Lifetime Rhythm Strip */}
        <div className="px-5 sm:px-6 py-4 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-0 sm:divide-x divide-neutral-100 dark:divide-neutral-800 tabular-nums">
          {/* Col 1: Goal Days & Deep Focus */}
          <div className="sm:pl-5 min-w-0 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                عمق تمرکز و تحقق هدف
              </span>
              <span className="text-[11px] font-extrabold text-neutral-900 dark:text-neutral-100">
                {overallStats.goalMetDaysCount} روز هدف کامل
              </span>
            </div>
            <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden flex my-1">
              {overallStats.sessionCount > 0 && (
                <div
                  className="analytics-fill-x h-full bg-indigo-600 dark:bg-indigo-400 rounded-full"
                  style={{
                    animationDelay: '200ms',
                    width: `${deepSessionRatioPct > 0 ? Math.max(5, deepSessionRatioPct) : 0}%`,
                  }}
                />
              )}
            </div>
            <span className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate whitespace-nowrap">
              {overallStats.sessionCount > 0
                ? `${overallStats.deepSessionsCount} نشست عمیق (${deepSessionRatioPct}%) · موفقیت روزانه ${goalSuccessRatePct}%`
                : 'پس از ثبت نشست محاسبه می‌شود'}
            </span>
          </div>

          {/* Col 2: Lifetime Source Composition */}
          <div className="sm:px-5 min-w-0 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                ترکیب منابع کل دوره
              </span>
              {sourceTotalMinutes > 0 && (
                <span className="text-[11px] text-neutral-400 dark:text-neutral-500">
                  {overallStats.subjectShares.length} عنوان
                </span>
              )}
            </div>

            {sourceTotalMinutes > 0 ? (
              <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden flex gap-0.5 my-1">
                {overallStats.sourceBreakdown.fileMinutes > 0 && (
                  <div
                    className={`analytics-fill-x h-full ${SOURCE_TYPE_COLORS.file.bar}`}
                    style={{
                      animationDelay: '220ms',
                      width: `${(overallStats.sourceBreakdown.fileMinutes / sourceTotalMinutes) * 100}%`,
                    }}
                    title={`جزوه: ${formatDurationPersian(overallStats.sourceBreakdown.fileMinutes)}`}
                  />
                )}
                {overallStats.sourceBreakdown.noteMinutes > 0 && (
                  <div
                    className={`analytics-fill-x h-full ${SOURCE_TYPE_COLORS.note.bar}`}
                    style={{
                      animationDelay: '260ms',
                      width: `${(overallStats.sourceBreakdown.noteMinutes / sourceTotalMinutes) * 100}%`,
                    }}
                    title={`یادداشت: ${formatDurationPersian(overallStats.sourceBreakdown.noteMinutes)}`}
                  />
                )}
                {overallStats.sourceBreakdown.stickyMinutes > 0 && (
                  <div
                    className={`analytics-fill-x h-full ${SOURCE_TYPE_COLORS.sticky.bar}`}
                    style={{
                      animationDelay: '300ms',
                      width: `${(overallStats.sourceBreakdown.stickyMinutes / sourceTotalMinutes) * 100}%`,
                    }}
                    title={`استیکی: ${formatDurationPersian(overallStats.sourceBreakdown.stickyMinutes)}`}
                  />
                )}
              </div>
            ) : (
              <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full my-1" />
            )}

            <div className="flex items-center gap-3 text-[11px] text-neutral-500 dark:text-neutral-400 overflow-hidden whitespace-nowrap">
              <span className="inline-flex items-center gap-1 shrink-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${SOURCE_TYPE_COLORS.file.dot}`} />
                جزوه {formatCompactMinutesPersian(overallStats.sourceBreakdown.fileMinutes)}
              </span>
              {overallStats.sourceBreakdown.noteMinutes > 0 && (
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${SOURCE_TYPE_COLORS.note.dot}`} />
                  یادداشت {formatCompactMinutesPersian(overallStats.sourceBreakdown.noteMinutes)}
                </span>
              )}
              {overallStats.sourceBreakdown.stickyMinutes > 0 && (
                <span className="inline-flex items-center gap-1 shrink-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${SOURCE_TYPE_COLORS.sticky.dot}`} />
                  استیکی {formatCompactMinutesPersian(overallStats.sourceBreakdown.stickyMinutes)}
                </span>
              )}
              {overallStats.sourceBreakdown.noteMinutes === 0 &&
                overallStats.sourceBreakdown.stickyMinutes === 0 && (
                  <span className="text-neutral-400 dark:text-neutral-500 truncate">
                    یادداشت و استیکی: 0 دقیقه
                  </span>
                )}
            </div>
          </div>

          {/* Col 3: Library, Notes & Tasks Output */}
          <div className="sm:pr-5 min-w-0 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                دستاوردها و کتابخانه
              </span>
              {overallStats.totalLibraryFilesCount > 0 && (
                <span className="text-[11px] font-extrabold text-neutral-900 dark:text-neutral-100">
                  {libraryCoveragePct}% پوشش فایل
                </span>
              )}
            </div>
            <div className="text-sm font-extrabold text-neutral-900 dark:text-neutral-100 truncate whitespace-nowrap">
              {overallStats.totalStickyNotesCount} یادداشت · {totalCompletedTasksCount} کار
              {overallStats.totalPagesRead > 0 ? ` · ${overallStats.totalPagesRead} صفحه` : ''}
            </div>
            <span className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate whitespace-nowrap">
              {overallStats.totalLibraryFilesCount > 0
                ? `${overallStats.studiedFilesCount} از ${overallStats.totalLibraryFilesCount} جزوه مطالعه‌شده`
                : 'مجموع یادداشت‌ها و کارهای تکمیل‌شده'}
            </span>
          </div>
        </div>
      </section>

      {/* 3-COLUMN SUPPORTING KPI STRIP */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {/* KPI 1: Session Quality & Mean vs Median */}
        <div
          style={{ animationDelay: '120ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
                کیفیت و مدت نشست‌ها
              </span>
              <div className="w-10 h-10 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
              {overallStats.sessionCount} نشست
            </div>
          </div>

          <div className="space-y-1 text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums">
            <div className="truncate whitespace-nowrap">
              {overallStats.sessionCount > 0
                ? `میانگین: ${formatDurationPersian(overallStats.averageSessionMinutes)} · میانه: ${formatDurationPersian(overallStats.medianSessionMinutes)}`
                : 'پس از ثبت نشست محاسبه می‌شود'}
            </div>
            <div className="truncate whitespace-nowrap text-neutral-500 dark:text-neutral-400">
              {overallStats.longestSession
                ? `طولانی‌ترین: ${formatDurationPersian(overallStats.longestSession.minutes)} (${overallStats.longestSession.title})`
                : 'حداقل ۵ دقیقه مطالعه برای ثبت'}
            </div>
          </div>
        </div>

        {/* KPI 2: Library & Reading Coverage */}
        <div
          style={{ animationDelay: '165ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
                پوشش منابع و صفحات
              </span>
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
              {overallStats.totalLibraryFilesCount > 0
                ? `${overallStats.studiedFilesCount} از ${overallStats.totalLibraryFilesCount} جزوه`
                : `${overallStats.subjectShares.length} منبع`}
            </div>
          </div>

          <div className="space-y-2 tabular-nums">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px] whitespace-nowrap">
                <span className="text-neutral-500 dark:text-neutral-400">پیشروی کل صفحات</span>
                <span className="font-bold text-sky-600 dark:text-sky-400">
                  {pagesCoveragePct}%
                  {overallStats.totalPagesAvailable > 0
                    ? ` (${overallStats.totalPagesRead} از ${overallStats.totalPagesAvailable})`
                    : ''}
                </span>
              </div>
              <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className="analytics-fill-x h-full bg-sky-500 dark:bg-sky-400 rounded-full"
                  style={{
                    animationDelay: '230ms',
                    width: `${overallStats.totalPagesRead > 0 ? Math.max(5, pagesCoveragePct) : 0}%`,
                  }}
                />
              </div>
            </div>

            <div className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate whitespace-nowrap">
              {overallStats.netPagesProgressed > 0
                ? `+${overallStats.netPagesProgressed} صفحه پیشروی ثبت‌شده در نشست‌ها`
                : `پوشش کتابخانه: ${libraryCoveragePct}%`}
            </div>
          </div>
        </div>

        {/* KPI 3: All-Time Active & Goal Days */}
        <div
          style={{ animationDelay: '210ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
                روزهای فعال و تحقق هدف
              </span>
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Target className="w-5 h-5" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
              {overallStats.activeDaysCount} روز فعال
            </div>
          </div>

          <div className="space-y-2 tabular-nums">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px] whitespace-nowrap">
                <span className="text-neutral-500 dark:text-neutral-400">روزهای هدف کامل</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {overallStats.goalMetDaysCount} روز ({goalSuccessRatePct}%)
                </span>
              </div>
              <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className="analytics-fill-x h-full bg-emerald-500 dark:bg-emerald-400 rounded-full"
                  style={{
                    animationDelay: '260ms',
                    width: `${overallStats.goalMetDaysCount > 0 ? Math.max(5, goalSuccessRatePct) : 0}%`,
                  }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-400 dark:text-neutral-500 whitespace-nowrap">
              <span className="truncate">
                از {overallStats.totalSpanDays} روز کل دوره
              </span>
              {studyStreak.currentStreak > 0 && (
                <span className="shrink-0 font-semibold text-neutral-600 dark:text-neutral-300">
                  استمرار فعلی: {studyStreak.currentStreak} روز
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* INTERACTIVE 12-WEEK DUAL-MODE TREND CHART (Line Spline vs Bar + Average Line) */}
      <section
        aria-label="روند مطالعه 12 هفته اخیر"
        style={{ animationDelay: '250ms' }}
        className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
                <BarChart3 className="w-3.5 h-3.5" />
              </div>
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                روند مطالعه 12 هفته اخیر
              </h2>
            </div>

            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1.5 tabular-nums truncate">
              {activeTrendPoint ? (
                <>
                  <span className="font-bold text-neutral-800 dark:text-neutral-200">
                    {activeTrendPoint.rangeLabel}
                  </span>
                  {' · '}
                  {activeTrendPoint.minutes > 0
                    ? `${formatDurationPersian(activeTrendPoint.minutes)} (${activeTrendPoint.sessionCount} نشست در ${activeTrendPoint.activeDays} روز)`
                    : 'بدون مطالعه'}
                </>
              ) : avgWeeklyMinutes > 0 ? (
                `میانگین هفته‌های فعال: ${formatDurationPersian(avgWeeklyMinutes)} · ۴ هفته اخیر: ${formatDurationPersian(overallStats.recentFourWeeksMinutes)}`
              ) : (
                'روند هفتگی ۳ ماه اخیر — برای جزئیات روی هر هفته بروید'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {avgWeeklyMinutes > 0 && (
              <button
                type="button"
                aria-pressed={showTrendAverage}
                onClick={() => setShowTrendAverage((v) => !v)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  showTrendAverage
                    ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/80 dark:hover:bg-neutral-700'
                }`}
              >
                خط میانگین
              </button>
            )}

            <div
              role="group"
              aria-label="حالت نمایش روند 12 هفته"
              className="inline-flex items-center gap-0.5 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-[11px]"
            >
              <button
                type="button"
                onClick={() => setTrendMode('line')}
                className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  trendMode === 'line'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                منحنی
              </button>
              <button
                type="button"
                onClick={() => setTrendMode('bar')}
                className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  trendMode === 'bar'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                ستونی
              </button>
            </div>
          </div>
        </div>

        {/* Chart Canvas (Oldest left -> Current week right) */}
        <div className="w-full" dir="ltr">
          {trendMode === 'line' ? (
            <div className="relative w-full h-44 sm:h-48">
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                style={{ transformOrigin: '50% 90%', animationDelay: '280ms' }}
                className="analytics-bar-rise absolute inset-0 w-full h-full overflow-visible text-indigo-600 dark:text-indigo-400"
                role="img"
                aria-label="نمودار منحنی 12 هفته اخیر"
              >
                <defs>
                  <linearGradient id="overallTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity="0.00" />
                  </linearGradient>
                </defs>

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

                {showTrendAverage && avgLineYPct > 0 && (
                  <line
                    x1={0}
                    y1={avgLineYPct}
                    x2={100}
                    y2={avgLineYPct}
                    className="stroke-amber-500/80 dark:stroke-amber-400/75"
                    strokeWidth="1.2"
                    strokeDasharray="4 3"
                    vectorEffect="non-scaling-stroke"
                  />
                )}

                {activeTrendIdx !== null && trendCoords[activeTrendIdx] && (
                  <line
                    x1={trendCoords[activeTrendIdx].xPct}
                    y1={trendCoords[activeTrendIdx].yPct}
                    x2={trendCoords[activeTrendIdx].xPct}
                    y2={baseLineY}
                    className="stroke-indigo-300 dark:stroke-indigo-600"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    vectorEffect="non-scaling-stroke"
                  />
                )}

                {smoothTrendArea && <path d={smoothTrendArea} fill="url(#overallTrendFill)" />}
                {smoothTrendPath && (
                  <path
                    d={smoothTrendPath}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>

              <span
                className="pointer-events-none absolute left-0 -translate-y-full pb-0.5 text-[9px] text-neutral-400 dark:text-neutral-500 tabular-nums"
                style={{ top: `${padTopPct}%` }}
              >
                {formatCompactMinutesPersian(maxTrendMinutes)}
              </span>
              {showTrendAverage && avgWeeklyMinutes > 0 && (
                <span
                  className="pointer-events-none absolute right-0 -translate-y-full pb-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-400 tabular-nums"
                  style={{ top: `${avgLineYPct}%` }}
                >
                  میانگین ({formatCompactMinutesPersian(avgWeeklyMinutes)})
                </span>
              )}

              {trendCoords.map((c, idx) => {
                const isSelected = activeTrendIdx === idx;
                const colWidthPct = 100 / Math.max(1, trendCoords.length);
                const labelAlignClass =
                  idx === 0
                    ? 'translate-x-0'
                    : idx === trendCoords.length - 1
                      ? '-translate-x-full'
                      : '-translate-x-1/2';
                return (
                  <React.Fragment key={c.pt.weekKey}>
                    <button
                      type="button"
                      aria-label={`${c.pt.rangeLabel}: ${formatDurationPersian(c.pt.minutes)}`}
                      onClick={() => setActiveTrendIdx((prev) => (prev === idx ? null : idx))}
                      onMouseEnter={() => setActiveTrendIdx(idx)}
                      onFocus={() => setActiveTrendIdx(idx)}
                      onMouseLeave={() => setActiveTrendIdx(null)}
                      className="absolute top-0 bottom-0 cursor-pointer focus:outline-none"
                      style={{
                        left: `${idx * colWidthPct}%`,
                        width: `${colWidthPct}%`,
                      }}
                    />

                    {c.pt.minutes > 0 && (isSelected || c.pt.isCurrentWeek) && (
                      <span
                        className={`pointer-events-none absolute ${labelAlignClass} -translate-y-[calc(100%+9px)] text-[10px] font-bold text-neutral-900 dark:text-white tabular-nums whitespace-nowrap`}
                        style={{ left: `${c.xPct}%`, top: `${c.yPct}%` }}
                      >
                        {formatCompactMinutesPersian(c.pt.minutes)}
                      </span>
                    )}

                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-150 ${
                        isSelected
                          ? 'w-3 h-3 bg-emerald-500 dark:bg-emerald-400 border-2 border-white dark:border-neutral-900 ring-2 ring-emerald-500 dark:ring-emerald-400'
                          : c.pt.isCurrentWeek
                            ? 'w-2.5 h-2.5 bg-emerald-500 dark:bg-emerald-400'
                            : c.pt.minutes > 0
                              ? 'w-2 h-2 bg-white dark:bg-neutral-900 border-2 border-indigo-600 dark:border-indigo-400'
                              : 'w-1.5 h-1.5 bg-neutral-200 dark:bg-neutral-700'
                      }`}
                      style={{ left: `${c.xPct}%`, top: `${c.yPct}%` }}
                    />
                  </React.Fragment>
                );
              })}
            </div>
          ) : (
            <div className="h-44 sm:h-48 pt-6 flex flex-col border-b border-neutral-200/80 dark:border-neutral-800">
              <div className="relative flex-1 min-h-0">
                {showTrendAverage && avgWeeklyMinutes > 0 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 z-20 border-t border-dashed border-amber-500/80 dark:border-amber-400/70"
                    style={{
                      bottom: `${Math.min(100, Math.round((avgWeeklyMinutes / maxTrendMinutes) * 100))}%`,
                    }}
                  >
                    <span className="absolute right-0 -top-4 text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-white/90 dark:bg-neutral-900/90 px-1 tabular-nums">
                      میانگین ({formatCompactMinutesPersian(avgWeeklyMinutes)})
                    </span>
                  </div>
                )}

                <div className="relative z-10 h-full flex items-end gap-1.5 sm:gap-2.5">
                  {overallStats.weeklyTrend.map((pt, idx) => {
                    const heightPct =
                      pt.minutes > 0 ? Math.max(6, Math.round((pt.minutes / maxTrendMinutes) * 100)) : 2;
                    const isSelected = activeTrendIdx === idx;
                    const barLabelAlignClass =
                      idx === 0
                        ? 'left-0 translate-x-0'
                        : idx === overallStats.weeklyTrend.length - 1
                          ? 'right-0 translate-x-0'
                          : 'left-1/2 -translate-x-1/2';
                    return (
                      <button
                        key={pt.weekKey}
                        type="button"
                        onMouseEnter={() => setActiveTrendIdx(idx)}
                        onFocus={() => setActiveTrendIdx(idx)}
                        onMouseLeave={() => setActiveTrendIdx(null)}
                        onClick={() => setActiveTrendIdx((prev) => (prev === idx ? null : idx))}
                        aria-label={`${pt.rangeLabel}: ${formatDurationPersian(pt.minutes)}`}
                        className="relative flex-1 h-full flex items-end group cursor-pointer focus:outline-none"
                      >
                        {pt.minutes > 0 && (
                          <span
                            className={`pointer-events-none absolute ${barLabelAlignClass} mb-1 text-[9px] sm:text-[10px] tabular-nums whitespace-nowrap z-20 transition-opacity ${
                              isSelected || pt.isCurrentWeek
                                ? 'opacity-100 font-bold text-neutral-900 dark:text-white'
                                : 'opacity-0 group-hover:opacity-100 font-medium text-neutral-500 dark:text-neutral-400'
                            }`}
                            style={{ bottom: `${heightPct}%` }}
                          >
                            {formatCompactMinutesPersian(pt.minutes)}
                          </span>
                        )}
                        <div
                          className={`w-full rounded-t-lg transition-all duration-200 ${
                            pt.minutes > 0 ? 'analytics-bar-rise ' : ''
                          }${
                            pt.minutes === 0
                              ? 'bg-neutral-100 dark:bg-neutral-800'
                              : isSelected || pt.isCurrentWeek
                                ? 'bg-emerald-600 dark:bg-emerald-400'
                                : 'bg-indigo-500/85 dark:bg-indigo-400/80 group-hover:bg-indigo-600 dark:group-hover:bg-indigo-300'
                          }`}
                          style={{
                            height: `${heightPct}%`,
                            ...(pt.minutes > 0 ? { animationDelay: `${300 + idx * 24}ms` } : {}),
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 12-Week Active-Days Mini Matrix + X-Axis Labels */}
          <div className="grid grid-cols-12 gap-1.5 sm:gap-2.5 pt-2.5">
            {overallStats.weeklyTrend.map((pt, idx) => {
              const isSelected = activeTrendIdx === idx;
              return (
                <button
                  key={`${pt.weekKey}-axis`}
                  type="button"
                  onMouseEnter={() => setActiveTrendIdx(idx)}
                  onMouseLeave={() => setActiveTrendIdx(null)}
                  onClick={() => setActiveTrendIdx((prev) => (prev === idx ? null : idx))}
                  className="flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
                  title={`${pt.rangeLabel} · ${pt.activeDays} روز فعال`}
                >
                  <div className="w-full h-1 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isSelected || pt.isCurrentWeek
                          ? 'bg-emerald-600 dark:bg-emerald-400'
                          : 'bg-indigo-400 dark:bg-indigo-500'
                      }`}
                      style={{ width: `${Math.round((pt.activeDays / 7) * 100)}%` }}
                    />
                  </div>
                  <span
                    className={`text-[9px] sm:text-[10px] tabular-nums truncate whitespace-nowrap max-w-full ${
                      pt.isCurrentWeek || isSelected
                        ? 'font-bold text-neutral-900 dark:text-white'
                        : 'text-neutral-400 dark:text-neutral-500'
                    }`}
                  >
                    {pt.isCurrentWeek ? 'این هفته' : idx === 0 || idx === 4 || idx === 8 ? pt.shortLabel : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2-COLUMN PATTERN SHOWCASE: 12-Week Activity Heatmap & Interactive Weekday Polar Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Visual 1: 12-Week Activity Heatmap */}
        <section
          style={{ animationDelay: '310ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                نقشه فعالیت 12 هفته اخیر
              </h2>
              <p className="text-[11px] text-neutral-400 dark:text-neutral-500 mt-0.5 tabular-nums truncate">
                {selectedHeatmapCell
                  ? `${selectedHeatmapCell.weekdayLabel} ${selectedHeatmapCell.dateLabel} · ${
                      selectedHeatmapCell.minutes > 0
                        ? `${formatDurationPersian(selectedHeatmapCell.minutes)} (${selectedHeatmapCell.sessionCount} نشست)`
                        : 'بدون مطالعه'
                    }`
                  : 'تراکم مطالعه روزانه در ۸۴ روز گذشته'}
              </p>
            </div>
          </div>

          <div className="space-y-1.5 my-auto" dir="ltr">
            {['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'].map((weekdayShort, rowIdx) => (
              <div
                key={weekdayShort}
                className="grid grid-cols-[16px_repeat(12,minmax(0,1fr))] items-center gap-1 sm:gap-1.5"
              >
                <span className="text-[10px] font-bold text-neutral-400 dark:text-neutral-500 text-center">
                  {weekdayShort}
                </span>
                {overallStats.heatmapWeeks.map((week) => {
                  const cell = week.days[rowIdx];
                  const isSelected = selectedHeatmapCell?.dayKey === cell.dayKey;

                  let levelClass: string = HEATMAP_LEVEL_CLASSES[0];
                  if (cell.isFuture) {
                    levelClass =
                      'bg-neutral-50 dark:bg-neutral-900/40 border border-dashed border-neutral-200/80 dark:border-neutral-800';
                  } else if (cell.level === 1) {
                    levelClass = HEATMAP_LEVEL_CLASSES[1];
                  } else if (cell.level === 2) {
                    levelClass = HEATMAP_LEVEL_CLASSES[2];
                  } else if (cell.level === 3) {
                    levelClass = HEATMAP_LEVEL_CLASSES[3];
                  } else if (cell.level === 4) {
                    levelClass = HEATMAP_LEVEL_CLASSES[4];
                  }

                  return (
                    <button
                      key={cell.dayKey}
                      type="button"
                      disabled={cell.isFuture}
                      onMouseEnter={() => {
                        if (!cell.isFuture) setSelectedHeatmapCell(cell);
                      }}
                      onFocus={() => {
                        if (!cell.isFuture) setSelectedHeatmapCell(cell);
                      }}
                      onClick={() => {
                        if (!cell.isFuture) {
                          setSelectedHeatmapCell((prev) =>
                            prev?.dayKey === cell.dayKey ? null : cell
                          );
                        }
                      }}
                      title={`${cell.weekdayLabel} ${cell.dateLabel}${
                        cell.isFuture
                          ? ' · پیش‌رو'
                          : cell.minutes > 0
                            ? ` · ${formatDurationPersian(cell.minutes)} (${cell.sessionCount} نشست)`
                            : ' · بدون مطالعه'
                      }`}
                      aria-label={`${cell.weekdayLabel} ${cell.dateLabel}`}
                      className={`w-full aspect-square rounded-[5px] transition-all ${levelClass} ${
                        cell.isFuture ? 'cursor-default' : 'cursor-pointer hover:scale-105'
                      } ${cell.isToday && !isSelected ? 'ring-1 ring-emerald-500/70 dark:ring-emerald-400/70' : ''} ${
                        isSelected
                          ? 'ring-2 ring-emerald-600 dark:ring-emerald-300 ring-offset-1 dark:ring-offset-neutral-900'
                          : ''
                      }`}
                    />
                  );
                })}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums whitespace-nowrap">
            <span className="truncate">
              {overallStats.heatmapWeeks[0]?.days[0]?.dateLabel
                ? `از ${overallStats.heatmapWeeks[0].days[0].dateLabel} تا امروز`
                : '12 هفته گذشته'}
            </span>
            <div className="flex items-center gap-1 shrink-0" aria-label="راهنمای شدت مطالعه">
              <span>کم</span>
              <span className={`w-2.5 h-2.5 rounded-[3px] inline-block ${HEATMAP_LEVEL_CLASSES[0]}`} />
              <span className={`w-2.5 h-2.5 rounded-[3px] inline-block ${HEATMAP_LEVEL_CLASSES[1]}`} />
              <span className={`w-2.5 h-2.5 rounded-[3px] inline-block ${HEATMAP_LEVEL_CLASSES[2]}`} />
              <span className={`w-2.5 h-2.5 rounded-[3px] inline-block ${HEATMAP_LEVEL_CLASSES[3]}`} />
              <span className={`w-2.5 h-2.5 rounded-[3px] inline-block ${HEATMAP_LEVEL_CLASSES[4]}`} />
              <span>زیاد</span>
            </div>
          </div>
        </section>

        {/* Visual 2: Weekday Pattern (7-Axis Polar Radar Web + Horizontal Bar Toggle) */}
        <section
          style={{ animationDelay: '355ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 truncate whitespace-nowrap">
                الگوی روزهای هفته
              </h2>
              <p className="text-[11px] text-neutral-400 dark:text-neutral-500 mt-0.5 tabular-nums truncate">
                {activeWeekdayInfo
                  ? `${activeWeekdayInfo.weekdayLabel}: ${formatDurationPersian(activeWeekdayInfo.minutes)} (${activeWeekdayInfo.sessionCount} نشست)`
                  : overallStats.peakWeekday
                    ? `پربازده‌ترین روز: ${overallStats.peakWeekday.weekdayLabel} (${formatDurationPersian(overallStats.peakWeekday.minutes)})`
                    : 'تعادل مطالعه از شنبه تا جمعه'}
              </p>
            </div>

            <div
              role="group"
              aria-label="حالت نمایش الگوی روزهای هفته"
              className="inline-flex items-center gap-0.5 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-[11px] shrink-0"
            >
              <button
                type="button"
                onClick={() => setWeekdayMode('radar')}
                className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  weekdayMode === 'radar'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                رادار
              </button>
              <button
                type="button"
                onClick={() => setWeekdayMode('bars')}
                className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  weekdayMode === 'bars'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                میله‌ای
              </button>
            </div>
          </div>

          {weekdayMode === 'radar' ? (
            <div className="my-auto flex flex-col items-center justify-center">
              <svg
                viewBox="0 0 260 244"
                className="w-full max-w-[270px] h-auto overflow-visible text-indigo-600 dark:text-indigo-400"
                role="img"
                aria-label="نمودار رادار روزهای هفته"
              >
                {radarData.gridLevels.map((pts, ringIdx) => (
                  <polygon
                    key={ringIdx}
                    points={pts}
                    fill="none"
                    className="stroke-neutral-200/80 dark:stroke-neutral-800"
                    strokeWidth="1"
                  />
                ))}

                {radarData.axes.map((a) => (
                  <line
                    key={`spoke-${a.day.dayIndex}`}
                    x1={radarData.cx}
                    y1={radarData.cy}
                    x2={a.outerX}
                    y2={a.outerY}
                    className="stroke-neutral-200/70 dark:stroke-neutral-800"
                    strokeWidth="1"
                  />
                ))}

                {radarData.hasData && (
                  <polygon
                    points={radarData.polygonPoints}
                    fill="currentColor"
                    fillOpacity="0.16"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                )}

                {radarData.axes.map((a) => {
                  const isHovered = hoveredWeekdayIdx === a.idx;
                  const isPeak = a.day.isPeak;
                  return (
                    <g
                      key={a.day.dayIndex}
                      onMouseEnter={() => setHoveredWeekdayIdx(a.idx)}
                      onMouseLeave={() => setHoveredWeekdayIdx(null)}
                      onClick={() =>
                        setHoveredWeekdayIdx((prev) => (prev === a.idx ? null : a.idx))
                      }
                      className="cursor-pointer"
                    >
                      <circle
                        cx={a.labelX}
                        cy={a.labelY}
                        r="14"
                        fill="transparent"
                      />
                      <circle
                        cx={a.vx}
                        cy={a.vy}
                        r={isHovered ? 5 : isPeak ? 4.2 : 3}
                        className={
                          isHovered || isPeak
                            ? 'fill-emerald-500 dark:fill-emerald-400 stroke-white dark:stroke-neutral-900'
                            : 'fill-indigo-500 dark:fill-indigo-400 stroke-white dark:stroke-neutral-900'
                        }
                        strokeWidth="1.5"
                      />
                      <text
                        x={a.labelX}
                        y={a.labelY}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className={`text-[10px] select-none ${
                          isHovered || isPeak
                            ? 'fill-emerald-600 dark:fill-emerald-400 font-extrabold'
                            : 'fill-neutral-500 dark:fill-neutral-400 font-semibold'
                        }`}
                      >
                        {a.day.weekdayLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          ) : (
            <div className="space-y-2.5 my-auto">
              {overallStats.weekdayDistribution.map((day) => (
                <div
                  key={day.dayIndex}
                  className="grid grid-cols-[64px_1fr_auto] items-center gap-3 text-xs"
                >
                  <span
                    className={`truncate whitespace-nowrap ${
                      day.isPeak
                        ? 'font-extrabold text-emerald-600 dark:text-emerald-400'
                        : 'font-semibold text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {day.weekdayLabel}
                  </span>

                  <div className="w-full h-2.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        day.isPeak
                          ? 'bg-emerald-600 dark:bg-emerald-400'
                          : 'bg-indigo-500/85 dark:bg-indigo-400/80'
                      }`}
                      style={{
                        width: day.minutes > 0 ? `${Math.max(4, day.sharePercent)}%` : '0%',
                      }}
                    />
                  </div>

                  <span
                    className={`tabular-nums text-[11px] text-left whitespace-nowrap min-w-[82px] ${
                      day.isPeak
                        ? 'font-bold text-neutral-900 dark:text-white'
                        : 'font-medium text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {day.minutes > 0 ? formatDurationPersian(day.minutes) : '0 دقیقه'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 2-COLUMN DEEP INSIGHTS: 24-Hour Lifetime Chronotype Profile & Interactive Category/Subject Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Visual 3: 24-Hour Lifetime Chronotype Bars + 4-Period Circadian Breakdown */}
        <section
          style={{ animationDelay: '395ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                کرنوتایپ و ساعات طلایی کل دوره
              </h2>
              <p className="text-[11px] text-neutral-400 dark:text-neutral-500 mt-0.5 tabular-nums truncate">
                {hoveredHourIdx !== null
                  ? `ساعت ${String(hoveredHourIdx).padStart(2, '0')}:00 تا ${String((hoveredHourIdx + 1) % 24).padStart(2, '0')}:00 · ${formatDurationPersian(overallStats.hourlyDistribution[hoveredHourIdx] || 0)}`
                  : overallStats.peakTimeOfDay
                    ? `اوج تمرکز در بازه ${overallStats.peakTimeOfDay.label} (${overallStats.peakTimeOfDay.rangeLabel})`
                    : 'الگوی ۲۴ ساعته مطالعه در کل دوره'}
              </p>
            </div>
            <div className="w-9 h-9 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
              <Sun className="w-4 h-4" />
            </div>
          </div>

          {/* 24-Hour Mini Lifetime Bar Profile */}
          <div className="w-full pt-1" dir="ltr">
            <div className="h-20 flex items-end gap-[3px] sm:gap-1 border-b border-neutral-200/80 dark:border-neutral-800 pb-0.5">
              {overallStats.hourlyDistribution.map((mins, hr) => {
                const heightPct =
                  mins > 0 ? Math.max(10, Math.round((mins / maxHourlyMinutes) * 100)) : 5;
                const isPeak = peakHourlyValue > 0 && mins === peakHourlyValue;
                const isHovered = hoveredHourIdx === hr;
                return (
                  <button
                    key={hr}
                    type="button"
                    onMouseEnter={() => setHoveredHourIdx(hr)}
                    onFocus={() => setHoveredHourIdx(hr)}
                    onMouseLeave={() => setHoveredHourIdx(null)}
                    aria-label={`ساعت ${hr}: ${formatDurationPersian(mins)}`}
                    className="flex-1 h-full flex items-end group cursor-pointer focus:outline-none"
                  >
                    <div
                      className={`w-full rounded-t-[4px] transition-all duration-150 ${
                        mins === 0
                          ? 'bg-neutral-100 dark:bg-neutral-800/80'
                          : isHovered || isPeak
                            ? 'bg-emerald-500 dark:bg-emerald-400'
                            : 'bg-indigo-500/80 dark:bg-indigo-400/75 group-hover:bg-indigo-600 dark:group-hover:bg-indigo-300'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[9px] text-neutral-400 dark:text-neutral-500 tabular-nums pt-1 select-none">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>24:00</span>
            </div>
          </div>

          {/* 4-Period Circadian Breakdown */}
          <div className="space-y-2.5 pt-2 border-t border-neutral-100 dark:border-neutral-800">
            {overallStats.timeOfDayDistribution.map((slot) => {
              const SlotIcon = getCircadianIcon(slot.key);
              const slotTheme = CIRCADIAN_SLOT_COLORS[slot.key];
              return (
                <div key={slot.key} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums whitespace-nowrap">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <SlotIcon className={`w-3.5 h-3.5 shrink-0 ${slotTheme.icon}`} />
                      <span
                        className={`truncate ${
                          slot.isPeak
                            ? 'font-extrabold text-neutral-900 dark:text-white'
                            : 'font-semibold text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        {slot.label}
                      </span>
                      <span className="text-[11px] text-neutral-400 dark:text-neutral-500 hidden sm:inline shrink-0">
                        ({slot.rangeLabel})
                      </span>
                    </div>
                    <div className="text-[11px] shrink-0 whitespace-nowrap">
                      <span
                        className={
                          slot.isPeak
                            ? 'font-bold text-neutral-900 dark:text-white'
                            : 'font-medium text-neutral-600 dark:text-neutral-400'
                        }
                      >
                        {slot.minutes > 0 ? formatDurationPersian(slot.minutes) : '0 دقیقه'}
                      </span>
                      {slot.sessionCount > 0 && (
                        <span className="text-neutral-400 dark:text-neutral-500">
                          {' '}· {slot.sessionCount} نشست
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${slotTheme.bar}`}
                      style={{
                        width: slot.minutes > 0 ? `${Math.max(4, slot.sharePercent)}%` : '0%',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Visual 4: Interactive Monochrome Donut (Categories / Top Subjects) + Coverage Gauges */}
        <section
          style={{ animationDelay: '435ms' }}
          className="analytics-rise-in bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_12px_30px_-4px_rgba(0,0,0,0.10),0_4px_10px_-2px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 truncate whitespace-nowrap">
                {effectiveDonutMode === 'categories' ? 'سهم دسته‌بندی‌ها' : 'سهم برترین درس‌ها'}
              </h2>
              {selectedCategoryId !== 'all' && effectiveDonutMode === 'categories' && (
                <button
                  type="button"
                  onClick={() => onSelectCategoryId('all')}
                  className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  · نمایش همه
                </button>
              )}
            </div>

            {canShowCategoryDonut && (
              <div className="inline-flex items-center gap-0.5 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-[11px] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setDonutMode('categories');
                    setHoveredDonutKey(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    effectiveDonutMode === 'categories'
                      ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                  }`}
                >
                  دسته‌ها
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDonutMode('subjects');
                    setHoveredDonutKey(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    effectiveDonutMode === 'subjects'
                      ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                  }`}
                >
                  درس‌ها
                </button>
              </div>
            )}
          </div>

          {donutSegments.length > 0 ? (
            <div className="flex flex-col sm:flex-row items-center gap-5 my-auto">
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
                    const isDimmed = hoveredDonutKey !== null && hoveredDonutKey !== seg.key;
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
                    {activeDonutSegment ? activeDonutSegment.title : 'کل دوره'}
                  </span>
                  <span className="text-[11px] leading-tight font-extrabold text-neutral-900 dark:text-neutral-100 mt-0.5 max-w-[92px] truncate whitespace-nowrap">
                    {activeDonutSegment
                      ? `${formatCompactMinutesPersian(activeDonutSegment.minutes)} · ${activeDonutSegment.sharePercent}%`
                      : formatCompactMinutesPersian(overallStats.totalMinutes)}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-1 tabular-nums">
                {donutSegments.map((seg) => {
                  const isActive =
                    hoveredDonutKey === seg.key ||
                    (seg.isCategory && selectedCategoryId === seg.key);
                  return (
                    <button
                      key={seg.key}
                      type="button"
                      onMouseEnter={() => setHoveredDonutKey(seg.key)}
                      onMouseLeave={() => setHoveredDonutKey(null)}
                      onClick={() => {
                        if (seg.isCategory && seg.key !== '__other__') {
                          onSelectCategoryId((prev) => (prev === seg.key ? 'all' : seg.key));
                        } else {
                          setHoveredDonutKey((prev) => (prev === seg.key ? null : seg.key));
                        }
                      }}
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
          ) : (
            <div className="py-10 px-4 text-center text-xs text-neutral-500 dark:text-neutral-400 bg-neutral-50 dark:bg-neutral-800/50 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl my-auto">
              پس از ثبت مطالعه، نمودار سهم دسته‌بندی‌ها و برترین درس‌ها در اینجا نمایش داده می‌شود.
            </div>
          )}

          {/* Clean All-Time Distribution Highlights Footer */}
          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 tabular-nums">
            <div className="space-y-0.5 min-w-0">
              <span className="text-[10px] text-neutral-400 dark:text-neutral-500 block truncate">
                برترین دسته
              </span>
              <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 block truncate">
                {overallStats.categoryShares[0]?.name || '—'}
              </span>
            </div>

            <div className="space-y-0.5 min-w-0">
              <span className="text-[10px] text-neutral-400 dark:text-neutral-500 block truncate">
                برترین درس
              </span>
              <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 block truncate">
                {overallStats.topSubject?.title || '—'}
              </span>
            </div>

            <div className="space-y-0.5 min-w-0">
              <span className="text-[10px] text-neutral-400 dark:text-neutral-500 block truncate">
                نشست عمیق (+45د)
              </span>
              <span className="text-xs font-bold text-violet-600 dark:text-violet-400 block truncate">
                {overallStats.deepSessionsCount} نشست ({deepSessionRatioPct}%)
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* PERSONAL RECORDS SHOWCASE (6 Milestone Cards — Single-Line Precision) */}
      <section
        aria-labelledby="heading-all-records"
        style={{ animationDelay: '470ms' }}
        className="analytics-rise-in space-y-3"
      >
        <div className="flex items-center justify-between gap-2 px-1 whitespace-nowrap">
          <div className="flex items-baseline gap-2 min-w-0">
            <h2
              id="heading-all-records"
              className="text-sm sm:text-base font-extrabold text-neutral-900 dark:text-neutral-100 shrink-0"
            >
              رکوردهای مطالعه
            </h2>
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate hidden sm:inline">
              بهترین عملکردهای ثبت‌شده در کل دوره
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
          {/* Record 1: Best Single Day */}
          <div className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
                  رکورد مطالعه روزانه
                </span>
                <div className="w-9 h-9 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
                  <Trophy className="w-4 h-4" />
                </div>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
                {overallStats.bestDay ? formatDurationPersian(overallStats.bestDay.minutes) : '0 دقیقه'}
              </div>
            </div>
            <span className="text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums truncate whitespace-nowrap">
              {overallStats.bestDay
                ? `${overallStats.bestDay.weekdayLabel} ${overallStats.bestDay.dateLabel} · ${overallStats.bestDay.sessionCount} نشست`
                : 'هنوز نشستی ثبت نشده است'}
            </span>
          </div>

          {/* Record 2: Best Single Week */}
          <div className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
                  رکورد مطالعه هفتگی
                </span>
                <div className="w-9 h-9 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
                  <Award className="w-4 h-4" />
                </div>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
                {overallStats.bestWeek ? formatDurationPersian(overallStats.bestWeek.minutes) : '0 دقیقه'}
              </div>
            </div>
            <span className="text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums truncate whitespace-nowrap">
              {overallStats.bestWeek
                ? `${overallStats.bestWeek.rangeLabel} · ${overallStats.bestWeek.activeDays} روز`
                : 'هنوز هفته‌ای ثبت نشده است'}
            </span>
          </div>

          {/* Record 3: Longest Single Session */}
          <div className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
                  طولانی‌ترین نشست
                </span>
                <div className="w-9 h-9 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
                {overallStats.longestSession
                  ? formatDurationPersian(overallStats.longestSession.minutes)
                  : '0 دقیقه'}
              </div>
            </div>
            {overallStats.longestSession ? (
              overallStats.longestSession.file && onOpenFileAtPage ? (
                <button
                  type="button"
                  onClick={() =>
                    onOpenFileAtPage(
                      overallStats.longestSession!.file!,
                      overallStats.longestSession!.file!.currentPage || 1
                    )
                  }
                  className="text-[11px] text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:underline tabular-nums truncate text-right cursor-pointer"
                >
                  {overallStats.longestSession.title} · {overallStats.longestSession.dateLabel}
                </button>
              ) : (
                <span className="text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums truncate">
                  {overallStats.longestSession.title} · {overallStats.longestSession.dateLabel}
                </span>
              )
            ) : (
              <span className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate">
                هنوز نشستی ثبت نشده است
              </span>
            )}
          </div>

          {/* Record 4: Longest Streak */}
          <div className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
                  رکورد مطالعه پیاپی
                </span>
                <div className="w-9 h-9 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
                  <Flame className="w-4 h-4" />
                </div>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums whitespace-nowrap">
                {overallStats.longestStreak} روز
              </div>
            </div>
            <span className="text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums truncate whitespace-nowrap">
              {overallStats.longestStreakRangeLabel || 'هنوز زنجیره‌ای ثبت نشده است'}
            </span>
          </div>

          {/* Record 5: Top Studied Subject */}
          <div className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
                  پرمطالعه‌ترین درس
                </span>
                <div className="w-9 h-9 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-neutral-900 dark:text-neutral-100 truncate">
                {overallStats.topSubject ? (
                  overallStats.topSubject.file && onOpenFileAtPage ? (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenFileAtPage(
                          overallStats.topSubject!.file!,
                          overallStats.topSubject!.file!.currentPage || 1
                        )
                      }
                      className="hover:underline text-right truncate max-w-full cursor-pointer"
                    >
                      {overallStats.topSubject.title}
                    </button>
                  ) : (
                    overallStats.topSubject.title
                  )
                ) : (
                  '—'
                )}
              </div>
            </div>
            <div className="text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums truncate whitespace-nowrap">
              {overallStats.topSubject
                ? `${formatDurationPersian(overallStats.topSubject.minutes)} · ${overallStats.topSubject.sharePercent}% (${overallStats.topSubject.sessionCount} نشست)`
                : 'هنوز درسی مطالعه نشده است'}
            </div>
          </div>

          {/* Record 6: Most Productive Weekday */}
          <div className="bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_10px_26px_-4px_rgba(0,0,0,0.09),0_3px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_10px_26px_-4px_rgba(0,0,0,0.45)] p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate whitespace-nowrap">
                  پربازده‌ترین روز هفته
                </span>
                <div className="w-9 h-9 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4" />
                </div>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                {overallStats.peakWeekday ? overallStats.peakWeekday.weekdayLabel : '—'}
              </div>
            </div>
            <span className="text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums truncate whitespace-nowrap">
              {overallStats.peakWeekday
                ? `${formatDurationPersian(overallStats.peakWeekday.minutes)} مجموع · ${overallStats.peakWeekday.sessionCount} نشست`
                : 'هنوز الگوی هفتگی شکل نگرفته است'}
            </span>
          </div>
        </div>
      </section>

      {/* Filterable, Searchable Subject Share List */}
      {subjectShareListSlot}
    </div>
  );
};

export const OverallAnalyticsSection = React.memo(OverallAnalyticsSectionComponent);
