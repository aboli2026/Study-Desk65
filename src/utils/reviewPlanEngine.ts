import {
  FileCategory,
  PomodoroSession,
  StickyNoteItem,
  StudyFile,
  extractTimestampFromAny,
  formatDisplayDate,
} from '../types';
import { htmlToCleanPlainText } from './richPaste';
import { toLocalDayKey } from './studyStatsEngine';

export interface StickyReviewRecord {
  key: string;
  reviewCount: number; // v2: 0 = waiting 1-day review, 1 = waiting 3-day review, 2+ = completed
  nextReviewDayKey: string; // YYYY-MM-DD local
  lastReviewedAt?: string;
  completed?: boolean;
  archived?: boolean;
  archivedAt?: string;
  cycleVersion?: 2;
}

export interface StickyPlanItem {
  key: string;
  file: StudyFile;
  fileName: string;
  categoryName?: string;
  categoryColor?: string;
  sticky: StickyNoteItem;
  pageNumber: number;
  title: string;
  previewText: string;
  color: string;
  bucket: 'today' | 'new' | 'upcoming' | 'completed' | 'archived';
  reviewStepNumber: number; // 0 = registered today (first review tomorrow), 1 = 1-day review, 2 = 3-day final review
  nextReviewDateLabel: string;
  createdDateLabel: string;
  nextReviewDayKey: string;
}

export interface UpcomingReviewDay {
  dayKey: string;
  relativeLabel: string;
  dateLabel: string;
  items: StickyPlanItem[];
}

export interface StickyReviewPlan {
  totalNotesCount: number;
  todayDue: StickyPlanItem[];
  newItems: StickyPlanItem[];
  upcomingDays: UpcomingReviewDay[];
  upcomingTotalCount: number;
  completedCount: number;
  archivedItems: StickyPlanItem[];
}

const REVIEW_RECORDS_STORAGE_KEY = 'study_sticky_review_records';

export function loadStickyReviewRecords(): Record<string, StickyReviewRecord> {
  try {
    const raw = localStorage.getItem(REVIEW_RECORDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveStickyReviewRecords(records: Record<string, StickyReviewRecord>): void {
  try {
    localStorage.setItem(REVIEW_RECORDS_STORAGE_KEY, JSON.stringify(records));
    window.dispatchEvent(new Event('study_sticky_reviews_updated'));
  } catch {}
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

function dayKeyToDate(dayKey: string): Date {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatDayKeyPersian(dayKey: string): string {
  const date = dayKeyToDate(dayKey);
  try {
    return new Intl.DateTimeFormat('fa-IR-u-nu-latn', {
      month: 'long',
      day: 'numeric',
    }).format(date);
  } catch {
    return dayKey;
  }
}

function getRelativeDayLabel(offsetDays: number): string {
  if (offsetDays === 0) return 'امروز';
  if (offsetDays === 1) return 'فردا';
  if (offsetDays === 2) return 'پس‌فردا';
  return `${offsetDays} روز دیگر`;
}

export function getStickyCreatedDateLabel(sticky: StickyNoteItem): string {
  if (sticky.createdAt) {
    const formatted = formatDisplayDate(sticky.createdAt);
    if (formatted) return formatted;
  }
  const ts = extractTimestampFromAny(sticky.id, sticky.createdAt);
  if (ts > 0) {
    return formatDisplayDate(new Date(ts).toISOString());
  }
  return '';
}

function isRecordCompleted(record?: StickyReviewRecord): boolean {
  if (!record) return false;
  if (record.completed) return true;
  if (record.cycleVersion === 2) {
    return record.reviewCount >= 2;
  }
  // Legacy records: >= 3 already completed the 3-day review
  return record.reviewCount >= 3;
}

function getEffectiveStepNumber(record?: StickyReviewRecord, isCreatedToday?: boolean): number {
  if (!record) {
    return isCreatedToday ? 0 : 1;
  }
  if (record.cycleVersion === 2) {
    return record.reviewCount >= 1 ? 2 : 1;
  }
  // Legacy records: reviewCount 0 or 1 -> awaiting 1-day review (step 1); reviewCount 2 -> awaiting 3-day review (step 2)
  return record.reviewCount >= 2 ? 2 : 1;
}

export function markStickyReviewed(
  records: Record<string, StickyReviewRecord>,
  key: string,
  now: Date = new Date(),
  isNewToday: boolean = false
): {
  nextRecords: Record<string, StickyReviewRecord>;
  isCompleted: boolean;
  scheduledDays: number;
} {
  const prev = records[key];

  // If note was created today and hasn't had a record yet, confirm today and schedule 1-day review for tomorrow
  if (!prev && isNewToday) {
    const nextDayKey = toLocalDayKey(addDays(now, 1));
    const nextRecords: Record<string, StickyReviewRecord> = {
      ...records,
      [key]: {
        key,
        reviewCount: 0,
        nextReviewDayKey: nextDayKey,
        lastReviewedAt: now.toISOString(),
        completed: false,
        cycleVersion: 2,
      },
    };
    return { nextRecords, isCompleted: false, scheduledDays: 1 };
  }

  const currentStep = getEffectiveStepNumber(prev, false);

  // Spaced repetition cycle: 1-day review -> 3-day review -> completed
  if (currentStep === 1) {
    const nextDayKey = toLocalDayKey(addDays(now, 3));
    const nextRecords: Record<string, StickyReviewRecord> = {
      ...records,
      [key]: {
        key,
        reviewCount: 1,
        nextReviewDayKey: nextDayKey,
        lastReviewedAt: now.toISOString(),
        completed: false,
        cycleVersion: 2,
      },
    };
    return { nextRecords, isCompleted: false, scheduledDays: 3 };
  }

  const nextDayKey = toLocalDayKey(now);
  const nextRecords: Record<string, StickyReviewRecord> = {
    ...records,
    [key]: {
      key,
      reviewCount: 2,
      nextReviewDayKey: nextDayKey,
      lastReviewedAt: now.toISOString(),
      completed: true,
      cycleVersion: 2,
    },
  };
  return { nextRecords, isCompleted: true, scheduledDays: 0 };
}

export function postponeStickyReview(
  records: Record<string, StickyReviewRecord>,
  key: string,
  now: Date = new Date()
): {
  nextRecords: Record<string, StickyReviewRecord>;
  targetLabel: string;
} {
  const prev = records[key];
  const todayKey = toLocalDayKey(now);
  const baseDate =
    prev?.nextReviewDayKey && prev.nextReviewDayKey > todayKey
      ? dayKeyToDate(prev.nextReviewDayKey)
      : now;

  const targetDate = addDays(baseDate, 1);
  const targetDayKey = toLocalDayKey(targetDate);
  const diffDays = Math.round(
    (targetDate.getTime() - addDays(now, 0).getTime()) / (24 * 60 * 60 * 1000)
  );

  const normalizedCount =
    prev?.cycleVersion === 2
      ? prev.reviewCount
      : prev && prev.reviewCount >= 2
      ? 1
      : 0;

  const nextRecords: Record<string, StickyReviewRecord> = {
    ...records,
    [key]: {
      key,
      reviewCount: normalizedCount,
      nextReviewDayKey: targetDayKey,
      lastReviewedAt: prev?.lastReviewedAt,
      completed: false,
      cycleVersion: 2,
    },
  };

  const targetLabel = diffDays === 1 ? 'فردا' : formatDayKeyPersian(targetDayKey);
  return { nextRecords, targetLabel };
}

export function requestStickyRepeat(
  records: Record<string, StickyReviewRecord>,
  key: string,
  bucket: StickyPlanItem['bucket'],
  now: Date = new Date()
): {
  nextRecords: Record<string, StickyReviewRecord>;
  movedTo: 'today' | 'tomorrow';
} {
  const prev = records[key];
  const movedTo: 'today' | 'tomorrow' = bucket === 'today' ? 'tomorrow' : 'today';
  const targetDayKey = toLocalDayKey(addDays(now, movedTo === 'tomorrow' ? 1 : 0));

  const nextRecords: Record<string, StickyReviewRecord> = {
    ...records,
    [key]: {
      key,
      reviewCount: 0,
      nextReviewDayKey: targetDayKey,
      lastReviewedAt: prev?.lastReviewedAt,
      completed: false,
      cycleVersion: 2,
    },
  };

  return { nextRecords, movedTo };
}

export function archiveStickyReview(
  records: Record<string, StickyReviewRecord>,
  key: string,
  now: Date = new Date()
): Record<string, StickyReviewRecord> {
  const prev = records[key];
  const todayKey = toLocalDayKey(now);
  return {
    ...records,
    [key]: {
      key,
      reviewCount: prev?.reviewCount ?? 0,
      nextReviewDayKey: prev?.nextReviewDayKey || todayKey,
      lastReviewedAt: prev?.lastReviewedAt,
      completed: false,
      archived: true,
      archivedAt: now.toISOString(),
      cycleVersion: 2,
    },
  };
}

export function archiveStickyReviewsBulk(
  records: Record<string, StickyReviewRecord>,
  keys: string[],
  now: Date = new Date()
): Record<string, StickyReviewRecord> {
  if (keys.length === 0) return records;
  const todayKey = toLocalDayKey(now);
  const archivedAt = now.toISOString();
  const nextRecords: Record<string, StickyReviewRecord> = { ...records };
  for (const key of keys) {
    const prev = nextRecords[key];
    nextRecords[key] = {
      key,
      reviewCount: prev?.reviewCount ?? 0,
      nextReviewDayKey: prev?.nextReviewDayKey || todayKey,
      lastReviewedAt: prev?.lastReviewedAt,
      completed: false,
      archived: true,
      archivedAt,
      cycleVersion: 2,
    };
  }
  return nextRecords;
}

export function unarchiveStickyReview(
  records: Record<string, StickyReviewRecord>,
  key: string,
  now: Date = new Date()
): Record<string, StickyReviewRecord> {
  const prev = records[key];
  const todayKey = toLocalDayKey(now);
  const normalizedCount =
    prev?.cycleVersion === 2
      ? Math.min(prev.reviewCount, 1)
      : prev && prev.reviewCount >= 2
      ? 1
      : 0;
  return {
    ...records,
    [key]: {
      key,
      reviewCount: normalizedCount,
      nextReviewDayKey: todayKey,
      lastReviewedAt: prev?.lastReviewedAt,
      completed: false,
      archived: false,
      cycleVersion: 2,
    },
  };
}

export function unarchiveStickyReviewsBulk(
  records: Record<string, StickyReviewRecord>,
  keys: string[],
  now: Date = new Date()
): Record<string, StickyReviewRecord> {
  if (keys.length === 0) return records;
  let nextRecords = records;
  for (const key of keys) {
    nextRecords = unarchiveStickyReview(nextRecords, key, now);
  }
  return nextRecords;
}

export function computeStickyReviewPlan(
  _sessions: PomodoroSession[],
  files: StudyFile[],
  categories: FileCategory[],
  records: Record<string, StickyReviewRecord>,
  now: Date = new Date()
): StickyReviewPlan {
  const todayKey = toLocalDayKey(now);
  const tomorrowKey = toLocalDayKey(addDays(now, 1));
  const categoryMap = new Map<string, FileCategory>();
  for (const c of categories || []) {
    categoryMap.set(c.id, c);
  }

  const upcomingDayKeys: string[] = [];
  for (let i = 1; i <= 7; i++) {
    upcomingDayKeys.push(toLocalDayKey(addDays(now, i)));
  }
  const upcomingSet = new Set(upcomingDayKeys);

  const todayDue: StickyPlanItem[] = [];
  const newItems: StickyPlanItem[] = [];
  const archivedItems: StickyPlanItem[] = [];
  const upcomingBuckets = new Map<string, StickyPlanItem[]>();
  for (const dk of upcomingDayKeys) {
    upcomingBuckets.set(dk, []);
  }

  let totalNotesCount = 0;
  let completedCount = 0;

  for (const file of files || []) {
    const notes = file.stickyNotes || [];
    if (notes.length === 0) continue;

    const cat = file.category ? categoryMap.get(file.category) : undefined;
    const cleanFileName = (file.name || '').replace(/\.pdf$/i, '');

    for (const sticky of notes) {
      totalNotesCount += 1;
      const key = `${file.id}::${sticky.id}`;
      const record = records[key];

      if (isRecordCompleted(record)) {
        completedCount += 1;
        continue;
      }

      const plainText = htmlToCleanPlainText(sticky.content || '');
      const title =
        (sticky.title || '').trim() ||
        (plainText ? plainText.split('\n')[0].slice(0, 48) : `یادداشت صفحه ${sticky.pageNumber}`);
      const previewText = plainText || 'بدون متن';

      const createdTs = extractTimestampFromAny(sticky.id, sticky.createdAt);
      const createdDayKey = createdTs > 0 ? toLocalDayKey(new Date(createdTs)) : todayKey;
      const isCreatedToday = createdDayKey >= todayKey;
      const firstDueDayKey = toLocalDayKey(addDays(dayKeyToDate(createdDayKey), 1));

      const reviewStepNumber = getEffectiveStepNumber(record, isCreatedToday);

      if (record?.archived) {
        archivedItems.push({
          key,
          file,
          fileName: cleanFileName,
          categoryName: cat?.name,
          categoryColor: cat?.color,
          sticky,
          pageNumber: sticky.pageNumber || 1,
          title,
          previewText,
          color: sticky.color || '#fef08a',
          bucket: 'archived',
          reviewStepNumber,
          nextReviewDateLabel: 'بایگانی‌شده',
          createdDateLabel: getStickyCreatedDateLabel(sticky),
          nextReviewDayKey: record.nextReviewDayKey || todayKey,
        });
        continue;
      }

      let bucket: StickyPlanItem['bucket'] = 'new';
      let nextDayKey = tomorrowKey;

      if (!record) {
        if (firstDueDayKey <= todayKey) {
          // 1+ days after note registration -> first review is due today
          bucket = 'today';
          nextDayKey = todayKey;
        } else {
          // Registered today -> sits in new items until tomorrow (1-day review)
          bucket = 'new';
          nextDayKey = tomorrowKey;
        }
      } else if (record.nextReviewDayKey <= todayKey) {
        bucket = 'today';
        nextDayKey = todayKey;
      } else if (upcomingSet.has(record.nextReviewDayKey)) {
        bucket = 'upcoming';
        nextDayKey = record.nextReviewDayKey;
      } else {
        bucket = 'upcoming';
        nextDayKey = record.nextReviewDayKey;
      }

      const nextReviewDateLabel =
        bucket === 'today'
          ? 'امروز'
          : bucket === 'new'
          ? 'فردا (۱ روز بعد)'
          : formatDayKeyPersian(nextDayKey);

      const item: StickyPlanItem = {
        key,
        file,
        fileName: cleanFileName,
        categoryName: cat?.name,
        categoryColor: cat?.color,
        sticky,
        pageNumber: sticky.pageNumber || 1,
        title,
        previewText,
        color: sticky.color || '#fef08a',
        bucket,
        reviewStepNumber,
        nextReviewDateLabel,
        createdDateLabel: getStickyCreatedDateLabel(sticky),
        nextReviewDayKey: nextDayKey,
      };

      if (bucket === 'today') {
        todayDue.push(item);
      } else if (bucket === 'new') {
        newItems.push(item);
      } else if (upcomingBuckets.has(nextDayKey)) {
        upcomingBuckets.get(nextDayKey)!.push(item);
      }
    }
  }

  const upcomingDays: UpcomingReviewDay[] = [];
  let upcomingTotalCount = 0;

  upcomingDayKeys.forEach((dayKey, idx) => {
    const items = upcomingBuckets.get(dayKey) || [];
    if (items.length > 0) {
      upcomingTotalCount += items.length;
      upcomingDays.push({
        dayKey,
        relativeLabel: getRelativeDayLabel(idx + 1),
        dateLabel: formatDayKeyPersian(dayKey),
        items,
      });
    }
  });

  return {
    totalNotesCount,
    todayDue,
    newItems,
    upcomingDays,
    upcomingTotalCount,
    completedCount,
    archivedItems,
  };
}

export function countDueStickyReviews(
  files: StudyFile[],
  records: Record<string, StickyReviewRecord>,
  now: Date = new Date()
): number {
  const todayKey = toLocalDayKey(now);
  let dueCount = 0;

  for (const file of files || []) {
    const notes = file.stickyNotes || [];
    if (notes.length === 0) continue;

    for (const sticky of notes) {
      const key = `${file.id}::${sticky.id}`;
      const record = records[key];
      if (record?.archived || isRecordCompleted(record)) continue;

      if (!record) {
        const createdTs = extractTimestampFromAny(sticky.id, sticky.createdAt);
        const createdDayKey = createdTs > 0 ? toLocalDayKey(new Date(createdTs)) : todayKey;
        const firstDueDayKey = toLocalDayKey(addDays(dayKeyToDate(createdDayKey), 1));
        if (firstDueDayKey <= todayKey) {
          dueCount += 1;
        }
      } else if (record.nextReviewDayKey <= todayKey) {
        dueCount += 1;
      }
    }
  }

  return dueCount;
}
