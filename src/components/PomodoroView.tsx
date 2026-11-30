import React from 'react';
import {
  CheckCircle2,
  Clock,
  Coffee,
  Flame,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PomodoroMode, PomodoroSettings } from '../types';
import { PomodoroMusicCard } from './PomodoroMusicCard';

interface PomodoroViewProps {
  mode: PomodoroMode;
  timeLeft: number;
  isRunning: boolean;
  completedCount: number;
  sessionElapsedSeconds: number;
  settings: PomodoroSettings;
  onSwitchMode: (mode: PomodoroMode) => void;
  onTogglePlay: () => void;
  onReset: () => void;
  onFinalizeEarly: () => void;
  onAddTime: (mins: number) => void;
  onUpdateSettings: (settings: PomodoroSettings) => void;
}

const DIAL_SIZE = 288;
const DIAL_CENTER = DIAL_SIZE / 2;
const DIAL_RADIUS = 114;
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS;

// Precompute 60 static precision ticks once at module scope (zero per-second allocation)
const DIAL_TICKS = Array.from({ length: 60 }, (_, idx) => {
  const angleRad = ((idx * 6 - 90) * Math.PI) / 180;
  const isMajor = idx % 5 === 0;
  const outerR = DIAL_RADIUS - 13;
  const innerR = isMajor ? outerR - 8 : outerR - 4;
  return {
    idx,
    isMajor,
    x1: DIAL_CENTER + innerR * Math.cos(angleRad),
    y1: DIAL_CENTER + innerR * Math.sin(angleRad),
    x2: DIAL_CENTER + outerR * Math.cos(angleRad),
    y2: DIAL_CENTER + outerR * Math.sin(angleRad),
  };
});

export const PomodoroView: React.FC<PomodoroViewProps> = React.memo(({
  mode,
  timeLeft,
  isRunning,
  completedCount,
  sessionElapsedSeconds,
  settings,
  onSwitchMode,
  onTogglePlay,
  onReset,
  onFinalizeEarly,
  onAddTime,
  onUpdateSettings,
}) => {
  const activeDurationMinutes =
    mode === 'focus'
      ? settings.focusDuration
      : mode === 'short-break'
      ? settings.shortBreakDuration
      : settings.longBreakDuration;

  const safeTotal = Math.max(1, activeDurationMinutes * 60);
  const clampedTimeLeft = Math.max(0, timeLeft);
  const progress = Math.max(0, Math.min(1, 1 - clampedTimeLeft / safeTotal));
  const progressPercent = Math.round(progress * 100);

  const mins = Math.floor(clampedTimeLeft / 60);
  const secs = clampedTimeLeft % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const strokeDashoffset = DIAL_CIRCUMFERENCE * (1 - progress);
  const headAngleRad = ((progress * 360 - 90) * Math.PI) / 180;
  const headX = DIAL_CENTER + DIAL_RADIUS * Math.cos(headAngleRad);
  const headY = DIAL_CENTER + DIAL_RADIUS * Math.sin(headAngleRad);

  const modeMeta: Record<
    PomodoroMode,
    {
      label: string;
      subtitle: string;
      ctaClass: string;
      ringStrokeClass: string;
      dotStrokeClass: string;
      accentTextClass: string;
      badgeBgClass: string;
    }
  > = {
    focus: {
      label: 'تمرکز عمیق',
      subtitle: 'زمان مطالعه متمرکز بدون حواس‌پرتی',
      ctaClass:
        'bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-neutral-950',
      ringStrokeClass: 'stroke-neutral-900 dark:stroke-white',
      dotStrokeClass: 'stroke-neutral-900 dark:stroke-white',
      accentTextClass: 'text-neutral-900 dark:text-neutral-100',
      badgeBgClass: 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950',
    },
    'short-break': {
      label: 'استراحت کوتاه',
      subtitle: 'تنفس عمیق و استراحت کوتاه چشم‌ها',
      ctaClass: 'bg-emerald-600 hover:bg-emerald-500 text-white',
      ringStrokeClass: 'stroke-emerald-600 dark:stroke-emerald-400',
      dotStrokeClass: 'stroke-emerald-600 dark:stroke-emerald-400',
      accentTextClass: 'text-emerald-700 dark:text-emerald-400',
      badgeBgClass: 'bg-emerald-600 text-white',
    },
    'long-break': {
      label: 'استراحت بلند',
      subtitle: 'بازیابی انرژی پس از یک چرخه کامل',
      ctaClass: 'bg-sky-600 hover:bg-sky-500 text-white',
      ringStrokeClass: 'stroke-sky-600 dark:stroke-sky-400',
      dotStrokeClass: 'stroke-sky-600 dark:stroke-sky-400',
      accentTextClass: 'text-sky-700 dark:text-sky-400',
      badgeBgClass: 'bg-sky-600 text-white',
    },
  };

  const currentMeta = modeMeta[mode];
  const totalRounds = Math.max(1, settings.roundsBeforeLongBreak);
  const completedInCycle = completedCount % totalRounds;
  const isCycleJustFinished = completedCount > 0 && completedInCycle === 0;
  const activeCycleStep = isCycleJustFinished ? totalRounds : completedInCycle;
  const remainingUntilLongBreak = isCycleJustFinished
    ? totalRounds
    : totalRounds - completedInCycle;

  const isSoundEnabled = settings.soundVolume > 0;
  const recordableMinutes = Math.floor(sessionElapsedSeconds / 60);

  const adjustDuration = (field: 'focusDuration' | 'shortBreakDuration' | 'longBreakDuration', delta: number, min: number, max: number) => {
    const next = Math.max(min, Math.min(max, settings[field] + delta));
    if (next === settings[field]) return;
    onUpdateSettings({
      ...settings,
      [field]: next,
    });
  };

  return (
    <div
      className="flex-1 flex flex-col h-full bg-neutral-100/80 dark:bg-neutral-950 overflow-hidden select-none font-sans"
      dir="rtl"
    >
      {/* Top Bar (Cohesive with Analytics, Review Plan, and Settings) */}
      <header className="bg-white dark:bg-neutral-900 dark:border-b dark:border-neutral-800 shadow-[0_8px_24px_-4px_rgba(0,0,0,0.08),0_2px_8px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_8px_24px_-4px_rgba(0,0,0,0.45)] relative z-10 px-4 sm:px-8 py-4 shrink-0">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-md shrink-0 transition-colors ${currentMeta.badgeBgClass}`}
            >
              {mode === 'focus' ? (
                <Timer className="w-5 h-5" />
              ) : (
                <Coffee className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-neutral-900 dark:text-neutral-100 tracking-tight whitespace-nowrap">
                تایمر پومودورو
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 whitespace-nowrap truncate">
                {currentMeta.subtitle}
              </p>
            </div>
          </div>

          {/* Mode Segmented Switcher */}
          <nav
            aria-label="حالت تایمر پومودورو"
            className="flex items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200/70 dark:border-neutral-700/70 rounded-2xl w-full sm:w-auto"
          >
            {(
              [
                { id: 'focus', label: 'مطالعه' },
                { id: 'short-break', label: 'استراحت کوتاه' },
                { id: 'long-break', label: 'استراحت بلند' },
              ] as { id: PomodoroMode; label: string }[]
            ).map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSwitchMode(item.id)}
                  className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/25 dark:focus-visible:ring-white/25 ${
                    active
                      ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 custom-column-scroll">
        <div className="max-w-5xl mx-auto space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Primary Focal Anchor: Precision Chronometer */}
          <section
            aria-label="صفحه تایمر"
            className="lg:col-span-7 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-[0_12px_30px_-4px_rgba(0,0,0,0.09),0_4px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] flex flex-col items-center justify-between gap-6"
          >
            {/* Precision Vector Chronometer Dial */}
            <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center shrink-0">
              <svg
                className="w-full h-full"
                viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`}
                aria-hidden="true"
              >
                {/* 60 Precision Ticks */}
                <g>
                  {DIAL_TICKS.map((t) => (
                    <line
                      key={t.idx}
                      x1={t.x1}
                      y1={t.y1}
                      x2={t.x2}
                      y2={t.y2}
                      strokeWidth={t.isMajor ? 1.75 : 1}
                      strokeLinecap="round"
                      className={
                        t.isMajor
                          ? 'stroke-neutral-300 dark:stroke-neutral-600'
                          : 'stroke-neutral-200 dark:stroke-neutral-800'
                      }
                    />
                  ))}
                </g>

                {/* Track Circle */}
                <circle
                  cx={DIAL_CENTER}
                  cy={DIAL_CENTER}
                  r={DIAL_RADIUS}
                  fill="none"
                  strokeWidth="9"
                  className="stroke-neutral-100 dark:stroke-neutral-800"
                />

                {/* Active Progress Arc */}
                <circle
                  cx={DIAL_CENTER}
                  cy={DIAL_CENTER}
                  r={DIAL_RADIUS}
                  fill="none"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={DIAL_CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                  transform={`rotate(-90 ${DIAL_CENTER} ${DIAL_CENTER})`}
                  className={`${currentMeta.ringStrokeClass} transition-[stroke-dashoffset] duration-300 ease-out`}
                />

                {/* Crisp Leading Indicator Dot */}
                {progress > 0.005 && (
                  <circle
                    cx={headX}
                    cy={headY}
                    r="5.5"
                    strokeWidth="3"
                    className={`fill-white dark:fill-neutral-900 ${currentMeta.dotStrokeClass}`}
                  />
                )}
              </svg>

              {/* Center Clock & Unboxed Metadata */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                <span className={`text-xs font-bold tracking-tight mb-1.5 ${currentMeta.accentTextClass}`}>
                  {currentMeta.label}
                </span>

                <div
                  dir="ltr"
                  className="text-5xl sm:text-[56px] leading-none font-black tracking-tight text-neutral-950 dark:text-white font-mono tabular-nums"
                >
                  {formattedTime}
                </div>

                <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400 tabular-nums">
                  <span>{progressPercent}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {recordableMinutes >= 1 ? (
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {recordableMinutes} دقیقه قابل ثبت
                      </span>
                    ) : (
                      <span>هدف {activeDurationMinutes} دقیقه</span>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Primary Control Bar */}
            <div className="w-full flex flex-col items-center gap-3">
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onReset}
                  aria-label="بازنشانی زمان"
                  title="بازنشانی زمان"
                  className="w-11 h-11 rounded-2xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-200/70 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 flex items-center justify-center cursor-pointer ios-spring-btn shrink-0"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  className={`px-9 h-12 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer ios-spring-btn whitespace-nowrap shrink-0 ${currentMeta.ctaClass}`}
                >
                  {isRunning ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      <span>توقف موقت</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>شروع</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onAddTime(5)}
                  title="افزودن ۵ دقیقه به تایمر فعلی"
                  className="h-11 px-4 rounded-2xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-200/70 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs font-bold flex items-center gap-1 cursor-pointer ios-spring-btn tabular-nums whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>۵ دقیقه</span>
                </button>
              </div>

              {sessionElapsedSeconds >= 60 && (
                <button
                  type="button"
                  onClick={onFinalizeEarly}
                  className="px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 border border-emerald-200/80 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>پایان و ثبت نشست تا الان در آمار</span>
                </button>
              )}
            </div>
          </section>

          {/* Companion Panel: Cycle Progress, Quick Durations & Session Preferences */}
          <aside
            aria-label="تنظیمات و وضعیت دوره"
            className="lg:col-span-5 bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl p-5 sm:p-6 shadow-[0_12px_30px_-4px_rgba(0,0,0,0.09),0_4px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] flex flex-col justify-between divide-y divide-neutral-100 dark:divide-neutral-800"
          >
            {/* 1. Cycle Progress */}
            <div className="pb-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                      دورهای تکمیل‌شده
                    </h2>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
                      {remainingUntilLongBreak} دور تا استراحت بلند
                    </p>
                  </div>
                </div>
                <span className="text-xl font-black text-neutral-950 dark:text-white tabular-nums shrink-0">
                  {completedCount}
                </span>
              </div>

              {/* Stepped Cycle Track */}
              <div className="flex items-center gap-1.5 pt-1" aria-hidden="true">
                {Array.from({ length: totalRounds }).map((_, idx) => {
                  const filled = idx < activeCycleStep;
                  const isCurrentFocus =
                    mode === 'focus' && !filled && idx === activeCycleStep;
                  return (
                    <div
                      key={idx}
                      className={`h-2 flex-1 rounded-full transition-colors ${
                        filled
                          ? 'bg-neutral-900 dark:bg-white'
                          : isCurrentFocus
                          ? 'bg-neutral-400 dark:bg-neutral-500'
                          : 'bg-neutral-100 dark:bg-neutral-800'
                      }`}
                    />
                  );
                })}
                <Coffee
                  className={`w-4 h-4 shrink-0 mr-0.5 ${
                    mode === 'long-break' || isCycleJustFinished
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-neutral-300 dark:text-neutral-600'
                  }`}
                />
              </div>
            </div>

            {/* 2. Quick Duration Controls */}
            <div className="py-5 space-y-4">
              {/* Focus Presets + Fine Stepper */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-neutral-400" />
                    <span>مدت مطالعه</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => adjustDuration('focusDuration', -5, 5, 120)}
                      aria-label="کاهش ۵ دقیقه مطالعه"
                      className="w-7 h-7 rounded-lg bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-extrabold text-neutral-900 dark:text-neutral-100 tabular-nums min-w-[52px] text-center">
                      {settings.focusDuration} دقیقه
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustDuration('focusDuration', 5, 5, 120)}
                      aria-label="افزایش ۵ دقیقه مطالعه"
                      className="w-7 h-7 rounded-lg bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {[25, 45, 50, 60].map((d) => {
                    const active = settings.focusDuration === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            ...settings,
                            focusDuration: d,
                          })
                        }
                        className={`py-2 rounded-xl text-xs font-bold tabular-nums whitespace-nowrap cursor-pointer transition-colors ${
                          active
                            ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 shadow-2xs'
                            : 'bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        {d} د
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Short & Long Break Quick Selectors */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 block">
                    استراحت کوتاه
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {[5, 10, 15].map((d) => {
                      const active = settings.shortBreakDuration === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              shortBreakDuration: d,
                            })
                          }
                          className={`py-1.5 rounded-lg text-[11px] font-bold tabular-nums cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-600 text-white'
                              : 'bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300'
                          }`}
                        >
                          {d} د
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 block">
                    استراحت بلند
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {[15, 20, 30].map((d) => {
                      const active = settings.longBreakDuration === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              longBreakDuration: d,
                            })
                          }
                          className={`py-1.5 rounded-lg text-[11px] font-bold tabular-nums cursor-pointer transition-colors ${
                            active
                              ? 'bg-sky-600 text-white'
                              : 'bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300'
                          }`}
                        >
                          {d} د
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Quick Session Preferences */}
            <div className="pt-5 space-y-2.5">
              <div className="flex items-center justify-between gap-3 py-1">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 block">
                    شروع خودکار استراحت
                  </span>
                  <span className="text-[11px] text-neutral-400 dark:text-neutral-500 block">
                    بلافاصله پس از پایان مطالعه
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.autoStartBreaks}
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      autoStartBreaks: !settings.autoStartBreaks,
                    })
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:focus-visible:ring-neutral-200 ${
                    settings.autoStartBreaks ? 'bg-[#34C759]' : 'bg-neutral-200 dark:bg-neutral-700'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow-md transform transition-transform duration-200 ease-in-out ${
                      settings.autoStartBreaks ? '-translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 py-1">
                <div className="flex items-center gap-2 min-w-0">
                  {isSoundEnabled ? (
                    <Volume2 className="w-4 h-4 text-neutral-500 dark:text-neutral-400 shrink-0" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-neutral-400 dark:text-neutral-500 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 block">
                      صدای پایان دوره
                    </span>
                    <span className="text-[11px] text-neutral-400 dark:text-neutral-500 block">
                      هشدار ملایم هنگام اتمام تایمر
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isSoundEnabled}
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      soundVolume: isSoundEnabled ? 0 : 0.7,
                    })
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:focus-visible:ring-neutral-200 ${
                    isSoundEnabled ? 'bg-[#34C759]' : 'bg-neutral-200 dark:bg-neutral-700'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow-md transform transition-transform duration-200 ease-in-out ${
                      isSoundEnabled ? '-translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </aside>
          </div>

          {/* Dedicated Local Music Player Card (independent from PDF library & persistent across tabs) */}
          <PomodoroMusicCard />
        </div>
      </main>
    </div>
  );
});
