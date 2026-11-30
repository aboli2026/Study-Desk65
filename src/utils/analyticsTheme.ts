export interface SeriesColorTokens {
  stroke: string;
  dot: string;
  bar: string;
  text: string;
}

export const ANALYTICS_SERIES_PALETTE: SeriesColorTokens[] = [
  {
    stroke: 'stroke-indigo-600 dark:stroke-indigo-400',
    dot: 'bg-indigo-600 dark:bg-indigo-400',
    bar: 'bg-indigo-600 dark:bg-indigo-400',
    text: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    stroke: 'stroke-emerald-600 dark:stroke-emerald-400',
    dot: 'bg-emerald-600 dark:bg-emerald-400',
    bar: 'bg-emerald-600 dark:bg-emerald-400',
    text: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    stroke: 'stroke-amber-500 dark:stroke-amber-400',
    dot: 'bg-amber-500 dark:bg-amber-400',
    bar: 'bg-amber-500 dark:bg-amber-400',
    text: 'text-amber-600 dark:text-amber-400',
  },
  {
    stroke: 'stroke-sky-600 dark:stroke-sky-400',
    dot: 'bg-sky-600 dark:bg-sky-400',
    bar: 'bg-sky-600 dark:bg-sky-400',
    text: 'text-sky-600 dark:text-sky-400',
  },
  {
    stroke: 'stroke-rose-600 dark:stroke-rose-400',
    dot: 'bg-rose-600 dark:bg-rose-400',
    bar: 'bg-rose-600 dark:bg-rose-400',
    text: 'text-rose-600 dark:text-rose-400',
  },
  {
    stroke: 'stroke-violet-600 dark:stroke-violet-400',
    dot: 'bg-violet-600 dark:bg-violet-400',
    bar: 'bg-violet-600 dark:bg-violet-400',
    text: 'text-violet-600 dark:text-violet-400',
  },
  {
    stroke: 'stroke-teal-600 dark:stroke-teal-400',
    dot: 'bg-teal-600 dark:bg-teal-400',
    bar: 'bg-teal-600 dark:bg-teal-400',
    text: 'text-teal-600 dark:text-teal-400',
  },
];

export const OTHER_SERIES_COLOR: SeriesColorTokens = {
  stroke: 'stroke-slate-400 dark:stroke-slate-500',
  dot: 'bg-slate-400 dark:bg-slate-500',
  bar: 'bg-slate-400 dark:bg-slate-500',
  text: 'text-slate-500 dark:text-slate-400',
};

export function getSeriesColor(index: number, isOther = false): SeriesColorTokens {
  if (isOther) return OTHER_SERIES_COLOR;
  return ANALYTICS_SERIES_PALETTE[
    ((index % ANALYTICS_SERIES_PALETTE.length) + ANALYTICS_SERIES_PALETTE.length) %
      ANALYTICS_SERIES_PALETTE.length
  ];
}

export const SOURCE_TYPE_COLORS = {
  file: {
    bar: 'bg-indigo-600 dark:bg-indigo-400',
    dot: 'bg-indigo-600 dark:bg-indigo-400',
  },
  note: {
    bar: 'bg-emerald-500 dark:bg-emerald-400',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
  },
  sticky: {
    bar: 'bg-amber-500 dark:bg-amber-400',
    dot: 'bg-amber-500 dark:bg-amber-400',
  },
} as const;

export const CIRCADIAN_SLOT_COLORS: Record<
  'night' | 'morning' | 'afternoon' | 'evening',
  { bar: string; icon: string; dot: string }
> = {
  night: {
    bar: 'bg-indigo-500 dark:bg-indigo-400',
    icon: 'text-indigo-500 dark:text-indigo-400',
    dot: 'bg-indigo-500 dark:bg-indigo-400',
  },
  morning: {
    bar: 'bg-amber-500 dark:bg-amber-400',
    icon: 'text-amber-500 dark:text-amber-400',
    dot: 'bg-amber-500 dark:bg-amber-400',
  },
  afternoon: {
    bar: 'bg-sky-500 dark:bg-sky-400',
    icon: 'text-sky-500 dark:text-sky-400',
    dot: 'bg-sky-500 dark:bg-sky-400',
  },
  evening: {
    bar: 'bg-violet-500 dark:bg-violet-400',
    icon: 'text-violet-500 dark:text-violet-400',
    dot: 'bg-violet-500 dark:bg-violet-400',
  },
};

export const HEATMAP_LEVEL_CLASSES = {
  0: 'bg-neutral-100 dark:bg-neutral-800',
  1: 'bg-emerald-200 dark:bg-emerald-950/90',
  2: 'bg-emerald-400 dark:bg-emerald-800',
  3: 'bg-emerald-500 dark:bg-emerald-600',
  4: 'bg-emerald-700 dark:bg-emerald-400',
} as const;
