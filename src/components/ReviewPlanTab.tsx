import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  BookmarkPlus,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Image as ImageIcon,
  X,
  ZoomIn,
} from 'lucide-react';
import { ActiveStudyTarget, FileCategory, PomodoroSession, StudyFile } from '../types';
import {
  StickyPlanItem,
  StickyReviewRecord,
  archiveStickyReview,
  archiveStickyReviewsBulk,
  computeStickyReviewPlan,
  getStickyCreatedDateLabel,
  loadStickyReviewRecords,
  markStickyReviewed,
  postponeStickyReview,
  requestStickyRepeat,
  saveStickyReviewRecords,
  unarchiveStickyReview,
  unarchiveStickyReviewsBulk,
} from '../utils/reviewPlanEngine';
import { normalizeFileName } from '../utils/fileStorage';
import { htmlToCleanPlainText, normalizeStickyContentToHtml } from '../utils/richPaste';
import { playMinimalDingSound } from '../utils/pomodoroAudio';
import { ImageZoomLightbox } from './ImageZoomLightbox';

interface ReviewPlanTabProps {
  sessions: PomodoroSession[];
  files: StudyFile[];
  categories?: FileCategory[];
  isActive?: boolean;
  standalone?: boolean;
  onOpenFileAtPage?: (file: StudyFile, pageNumber: number) => void;
  onActiveStudyTargetChange?: (target: ActiveStudyTarget | null) => void;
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

const INITIAL_COLUMN_BATCH = 16;
const COLUMN_BATCH_STEP = 20;

export const ReviewPlanTab: React.FC<ReviewPlanTabProps> = React.memo(({
  sessions,
  files,
  categories,
  isActive = true,
  standalone = false,
  onOpenFileAtPage,
  onActiveStudyTargetChange,
}) => {
  const [storedCategories, setStoredCategories] = useState<FileCategory[]>(() =>
    categories ?? loadCategoriesFromStorage()
  );
  const [records, setRecords] = useState<Record<string, StickyReviewRecord>>(() =>
    loadStickyReviewRecords()
  );
  const [viewingItemKey, setViewingItemKey] = useState<string | null>(null);
  const [readerFontSize, setReaderFontSize] = useState<'normal' | 'large' | 'huge'>('large');
  const [lightboxState, setLightboxState] = useState<{
    images: string[];
    index: number;
    title?: string;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [animatingKeys, setAnimatingKeys] = useState<Record<string, boolean>>({});
  const [todayVisibleLimit, setTodayVisibleLimit] = useState(INITIAL_COLUMN_BATCH);
  const [newVisibleLimit, setNewVisibleLimit] = useState(INITIAL_COLUMN_BATCH);
  const [archivedVisibleLimit, setArchivedVisibleLimit] = useState(INITIAL_COLUMN_BATCH);
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [showArchivedSection, setShowArchivedSection] = useState(false);
  const animationTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      animationTimersRef.current.forEach((id) => window.clearTimeout(id));
      animationTimersRef.current = [];
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    const syncAll = () => {
      setRecords(loadStickyReviewRecords());
      if (categories === undefined) {
        setStoredCategories(loadCategoriesFromStorage());
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'study_sticky_review_records') {
        setRecords(loadStickyReviewRecords());
      }
      if (categories === undefined && (!e.key || e.key === 'study_file_categories')) {
        setStoredCategories(loadCategoriesFromStorage());
      }
    };
    window.addEventListener('study_workspace_data_restored', syncAll);
    window.addEventListener('study_files_updated', syncAll);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('study_workspace_data_restored', syncAll);
      window.removeEventListener('study_files_updated', syncAll);
      window.removeEventListener('storage', handleStorage);
    };
  }, [categories]);

  const effectiveCategories = categories ?? storedCategories;

  const plan = useMemo(
    () => computeStickyReviewPlan(sessions, files, effectiveCategories, records, new Date()),
    [sessions, files, effectiveCategories, records]
  );

  const visibleTodayItems = useMemo(
    () => plan.todayDue.slice(0, todayVisibleLimit),
    [plan.todayDue, todayVisibleLimit]
  );

  const visibleNewItems = useMemo(
    () => plan.newItems.slice(0, newVisibleLimit),
    [plan.newItems, newVisibleLimit]
  );

  const visibleArchivedItems = useMemo(
    () => plan.archivedItems.slice(0, archivedVisibleLimit),
    [plan.archivedItems, archivedVisibleLimit]
  );

  const allVisibleItems = useMemo(() => {
    const map = new Map<string, StickyPlanItem>();
    for (const item of plan.todayDue) map.set(item.key, item);
    for (const item of plan.newItems) map.set(item.key, item);
    for (const day of plan.upcomingDays) {
      for (const item of day.items) map.set(item.key, item);
    }
    for (const item of plan.archivedItems) map.set(item.key, item);
    return map;
  }, [plan]);

  const viewingItem = viewingItemKey ? allVisibleItems.get(viewingItemKey) || null : null;

  const viewingItemDetails = useMemo(() => {
    if (!viewingItem) return null;
    const content = viewingItem.sticky.content || '';
    return {
      createdDateLabel:
        viewingItem.createdDateLabel || getStickyCreatedDateLabel(viewingItem.sticky),
      rawHtml: normalizeStickyContentToHtml(content),
      plainText: htmlToCleanPlainText(content),
    };
  }, [viewingItem]);

  useEffect(() => {
    if (!onActiveStudyTargetChange) return;
    if (isActive && viewingItem) {
      const norm = normalizeFileName(viewingItem.fileName);
      onActiveStudyTargetChange({
        key: norm ? `sticky-file:${norm}` : `sticky:${viewingItem.sticky.id}`,
        kind: 'sticky',
        title: viewingItem.fileName || viewingItem.title,
        fileName: viewingItem.fileName,
      });
    } else if (isActive && plan.totalNotesCount > 0) {
      onActiveStudyTargetChange({
        key: 'sticky:review-plan',
        kind: 'sticky',
        title: 'برنامه مرور استیکی‌نوت‌ها',
        fileName: 'برنامه مرور استیکی‌نوت‌ها',
      });
    } else {
      onActiveStudyTargetChange(null);
    }
  }, [isActive, viewingItem, plan.totalNotesCount, onActiveStudyTargetChange]);

  useEffect(() => {
    return () => {
      onActiveStudyTargetChange?.(null);
    };
  }, [onActiveStudyTargetChange]);

  useEffect(() => {
    if (!isActive || (!lightboxState && !viewingItemKey)) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightboxState) {
        setLightboxState(null);
      } else if (viewingItemKey) {
        setViewingItemKey(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, lightboxState, viewingItemKey]);

  const handleOpenItem = useCallback((item: StickyPlanItem) => {
    setViewingItemKey(item.key);
  }, []);

  const handleReviewed = useCallback(
    (item: StickyPlanItem) => {
      setAnimatingKeys((prev) => {
        if (prev[item.key]) return prev;
        return { ...prev, [item.key]: true };
      });

      playMinimalDingSound(0.6);

      setViewingItemKey((prev) => (prev === item.key ? null : prev));

      const timerId = window.setTimeout(() => {
        setRecords((prevRecords) => {
          const { nextRecords, isCompleted, scheduledDays } = markStickyReviewed(
            prevRecords,
            item.key,
            new Date(),
            item.bucket === 'new'
          );
          saveStickyReviewRecords(nextRecords);
          showToast(
            isCompleted
              ? 'دوره مرور ۱ روزه و ۳ روزه کامل شد و این یادداشت از صف مرور خارج گردید'
              : scheduledDays === 1
              ? 'ثبت شد · مرور اول برای فردا (۱ روز بعد) تنظیم شد'
              : 'مرور اول انجام شد · مرور دوم (نهایی) برای ۳ روز دیگر تنظیم شد'
          );
          return nextRecords;
        });
        setAnimatingKeys((prev) => {
          const next = { ...prev };
          delete next[item.key];
          return next;
        });
      }, 480);

      animationTimersRef.current.push(timerId);
    },
    [showToast]
  );

  const handlePostpone = useCallback(
    (item: StickyPlanItem) => {
      setRecords((prevRecords) => {
        const { nextRecords, targetLabel } = postponeStickyReview(
          prevRecords,
          item.key,
          new Date()
        );
        saveStickyReviewRecords(nextRecords);
        showToast(`به ${targetLabel} منتقل شد`);
        return nextRecords;
      });
      setViewingItemKey((prev) => (prev === item.key ? null : prev));
    },
    [showToast]
  );

  const handleNeedsRepeat = useCallback(
    (item: StickyPlanItem) => {
      setRecords((prevRecords) => {
        const { nextRecords, movedTo } = requestStickyRepeat(
          prevRecords,
          item.key,
          item.bucket,
          new Date()
        );
        saveStickyReviewRecords(nextRecords);
        showToast(
          movedTo === 'today'
            ? 'به «امروز باید مرور کنی» اضافه شد'
            : 'مرور نهایی برای فردا نگه داشته شد'
        );
        return nextRecords;
      });
      setViewingItemKey((prev) => (prev === item.key ? null : prev));
    },
    [showToast]
  );

  const handleArchiveItem = useCallback(
    (item: StickyPlanItem) => {
      setRecords((prevRecords) => {
        const nextRecords = archiveStickyReview(prevRecords, item.key, new Date());
        saveStickyReviewRecords(nextRecords);
        return nextRecords;
      });
      setViewingItemKey((prev) => (prev === item.key ? null : prev));
      showToast('به بایگانی منتقل شد (یادداشت در کتاب حفظ شده است)');
    },
    [showToast]
  );

  const handleArchiveAllToday = useCallback(() => {
    const keys = plan.todayDue.map((i) => i.key);
    if (keys.length === 0) return;
    setRecords((prevRecords) => {
      const nextRecords = archiveStickyReviewsBulk(prevRecords, keys, new Date());
      saveStickyReviewRecords(nextRecords);
      return nextRecords;
    });
    setShowArchiveConfirm(false);
    setShowArchivedSection(true);
    showToast(`${keys.length} یادداشت به بایگانی منتقل شد`);
  }, [plan.todayDue, showToast]);

  const handleUnarchiveItem = useCallback(
    (item: StickyPlanItem) => {
      setRecords((prevRecords) => {
        const nextRecords = unarchiveStickyReview(prevRecords, item.key, new Date());
        saveStickyReviewRecords(nextRecords);
        return nextRecords;
      });
      setViewingItemKey((prev) => (prev === item.key ? null : prev));
      showToast('به «امروز باید مرور کنی» بازگردانده شد');
    },
    [showToast]
  );

  const handleUnarchiveAll = useCallback(() => {
    const keys = plan.archivedItems.map((i) => i.key);
    if (keys.length === 0) return;
    setRecords((prevRecords) => {
      const nextRecords = unarchiveStickyReviewsBulk(prevRecords, keys, new Date());
      saveStickyReviewRecords(nextRecords);
      return nextRecords;
    });
    setShowArchivedSection(false);
    showToast(`${keys.length} یادداشت به صف مرور امروز بازگردانده شد`);
  }, [plan.archivedItems, showToast]);

  const handleCopyText = (text: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).then(() => {
      showToast('متن یادداشت کپی شد');
    });
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      const isEco = document.documentElement.classList.contains('eco-mode');
      el.scrollIntoView({ behavior: isEco ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const bodyContent = plan.totalNotesCount === 0 ? (
    <section className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl shadow-[0_12px_32px_-8px_rgba(0,0,0,0.08)] dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.45)] p-8 sm:p-12 text-center">
      <div className="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center mx-auto mb-3.5">
        <CalendarCheck className="w-6 h-6" />
      </div>
      <h2 className="text-sm sm:text-base font-extrabold text-neutral-900 dark:text-neutral-100">
        هنوز یادداشت چسبانی ثبت نشده است
      </h2>
      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1.5 max-w-md mx-auto leading-relaxed">
        با افزودن یادداشت چسبان روی صفحات کتاب‌ها، برنامه مرور سبک (۱ روز بعد و ۳ روز بعد) اینجا آماده می‌شود.
      </p>
    </section>
  ) : (
    <div className="space-y-6">
      {/* Instant At-a-Glance Overview KPIs */}
      <nav
        aria-label="خلاصه بخش‌های برنامه دوره"
        className="grid grid-cols-1 sm:grid-cols-3 gap-3.5"
      >
        <button
          type="button"
          onClick={() => scrollToSection('review-section-today')}
          className="group bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 rounded-3xl shadow-[0_8px_24px_-6px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.45)] hover:shadow-[0_14px_30px_-6px_rgba(0,0,0,0.10)] p-4 sm:p-5 text-right ios-spring-card cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400">
              امروز باید مرور کنی
            </span>
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                plan.todayDue.length > 0
                  ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400'
                  : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400'
              }`}
            >
              {plan.todayDue.length > 0 ? (
                <Clock className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-[26px] font-black text-neutral-900 dark:text-neutral-100 tabular-nums tracking-tight leading-none">
              {plan.todayDue.length}
            </span>
            <span className="text-xs font-semibold text-neutral-400 dark:text-neutral-500">
              یادداشت
            </span>
          </div>
          <span className="text-[11px] text-neutral-400 dark:text-neutral-500 block mt-1.5">
            {plan.todayDue.length > 0 ? 'یادداشت‌های سررسیدشده' : 'همه مرورهای امروز انجام شده'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => scrollToSection('review-section-new')}
          className="group bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 rounded-3xl shadow-[0_8px_24px_-6px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.45)] hover:shadow-[0_14px_30px_-6px_rgba(0,0,0,0.10)] p-4 sm:p-5 text-right ios-spring-card cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400">
              مطالب جدید
            </span>
            <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400 flex items-center justify-center shrink-0">
              <BookmarkPlus className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-[26px] font-black text-neutral-900 dark:text-neutral-100 tabular-nums tracking-tight leading-none">
              {plan.newItems.length}
            </span>
            <span className="text-xs font-semibold text-neutral-400 dark:text-neutral-500">
              یادداشت
            </span>
          </div>
          <span className="text-[11px] text-neutral-400 dark:text-neutral-500 block mt-1.5">
            ثبت‌شده امروز · مرور اول از فردا
          </span>
        </button>

        <button
          type="button"
          onClick={() => scrollToSection('review-section-upcoming')}
          className="group bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 rounded-3xl shadow-[0_8px_24px_-6px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.45)] hover:shadow-[0_14px_30px_-6px_rgba(0,0,0,0.10)] p-4 sm:p-5 text-right ios-spring-card cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400">
              پیش‌نمای روزهای آینده
            </span>
            <span className="w-8 h-8 rounded-xl bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 flex items-center justify-center shrink-0">
              <CalendarDays className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-[26px] font-black text-neutral-900 dark:text-neutral-100 tabular-nums tracking-tight leading-none">
              {plan.upcomingTotalCount}
            </span>
            <span className="text-xs font-semibold text-neutral-400 dark:text-neutral-500">
              یادداشت
            </span>
          </div>
          <span className="text-[11px] text-neutral-400 dark:text-neutral-500 block mt-1.5">
            مرورهای ۱ روزه و ۳ روزه آینده
          </span>
        </button>
      </nav>

      {/* SECTION 1 & 2 SIDE BY SIDE: امروز باید مرور کنی | مطالب جدید */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* SECTION 1: امروز باید مرور کنی */}
        <section
          id="review-section-today"
          aria-labelledby="heading-review-today"
          className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl shadow-[0_12px_32px_-8px_rgba(0,0,0,0.08)] dark:shadow-[0_14px_34px_-6px_rgba(0,0,0,0.45)] flex flex-col max-h-[460px] lg:h-[460px] min-w-0 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-neutral-100 dark:border-neutral-800/90 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  plan.todayDue.length > 0
                    ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400'
                    : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400'
                }`}
              >
                {plan.todayDue.length > 0 ? (
                  <Clock className="w-4 h-4" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0">
                <h2 id="heading-review-today" className="text-sm sm:text-[15px] font-extrabold text-neutral-900 dark:text-neutral-100 truncate">
                  امروز باید مرور کنی
                </h2>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                  یادداشت‌هایی که تاریخ مرورشان رسیده است
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {plan.todayDue.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowArchiveConfirm((prev) => !prev)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    showArchiveConfirm
                      ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                  title="انتقال یادداشت‌های امروز به بایگانی (بدون حذف از کتاب)"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>بایگانی همه</span>
                </button>
              )}
              <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400 tabular-nums">
                {plan.todayDue.length} مورد
              </span>
            </div>
          </div>

          {showArchiveConfirm && plan.todayDue.length > 0 && (
            <div className="px-5 py-3 bg-neutral-50 dark:bg-neutral-800/70 border-b border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                این <span className="font-extrabold tabular-nums">{plan.todayDue.length}</span> یادداشت از صف مرور امروز به بایگانی بروند؟ (یادداشت داخل کتاب حذف نمی‌شود)
              </p>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowArchiveConfirm(false)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-700 cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  onClick={handleArchiveAllToday}
                  className="px-3 py-1 rounded-lg text-[11px] font-bold bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 hover:bg-neutral-800 dark:hover:bg-neutral-200 cursor-pointer"
                >
                  بایگانی شود
                </button>
              </div>
            </div>
          )}

          <div
            onScroll={(e) => {
              if (todayVisibleLimit >= plan.todayDue.length) return;
              const el = e.currentTarget;
              if (el.scrollHeight - el.scrollTop - el.clientHeight < 180) {
                setTodayVisibleLimit((prev) => prev + COLUMN_BATCH_STEP);
              }
            }}
            className="flex-1 min-h-0 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800/80 custom-column-scroll"
          >
            {plan.todayDue.length === 0 ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center p-6">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2.5">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-neutral-700 dark:text-neutral-200">
                  همه مرورهای امروز انجام شده
                </p>
                <p className="text-[11px] text-neutral-400 dark:text-neutral-500 mt-1">
                  امروز یادداشت سررسیدشده‌ای برای مرور نداری.
                </p>
              </div>
            ) : (
              <>
                {visibleTodayItems.map((item) => (
                  <StickyPlanRow
                    key={item.key}
                    item={item}
                    isAnimating={Boolean(animatingKeys[item.key])}
                    onOpen={handleOpenItem}
                  />
                ))}
                {todayVisibleLimit < plan.todayDue.length && (
                  <button
                    type="button"
                    onClick={() => setTodayVisibleLimit((prev) => prev + COLUMN_BATCH_STEP)}
                    className="w-full py-3 text-[11px] font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer tabular-nums"
                  >
                    نمایش بیشتر ({plan.todayDue.length - todayVisibleLimit} مورد باقی‌مانده)
                  </button>
                )}
              </>
            )}
          </div>
        </section>

        {/* SECTION 2: مطالب جدید */}
        <section
          id="review-section-new"
          aria-labelledby="heading-review-new"
          className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl shadow-[0_12px_32px_-8px_rgba(0,0,0,0.08)] dark:shadow-[0_14px_34px_-6px_rgba(0,0,0,0.45)] flex flex-col max-h-[460px] lg:h-[460px] min-w-0 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-neutral-100 dark:border-neutral-800/90 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400 flex items-center justify-center shrink-0">
                <BookmarkPlus className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 id="heading-review-new" className="text-sm sm:text-[15px] font-extrabold text-neutral-900 dark:text-neutral-100 truncate">
                  مطالب جدید
                </h2>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                  یادداشت‌های ثبت‌شده امروز (مرور اول از فردا آغاز می‌شود)
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400 tabular-nums shrink-0">
              {plan.newItems.length} مورد
            </span>
          </div>

          <div
            onScroll={(e) => {
              if (newVisibleLimit >= plan.newItems.length) return;
              const el = e.currentTarget;
              if (el.scrollHeight - el.scrollTop - el.clientHeight < 180) {
                setNewVisibleLimit((prev) => prev + COLUMN_BATCH_STEP);
              }
            }}
            className="flex-1 min-h-0 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800/80 custom-column-scroll"
          >
            {plan.newItems.length === 0 ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center p-6">
                <div className="w-10 h-10 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 flex items-center justify-center mb-2.5">
                  <BookmarkPlus className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-neutral-700 dark:text-neutral-200">
                  امروز یادداشت جدیدی ثبت نشده است
                </p>
                <p className="text-[11px] text-neutral-400 dark:text-neutral-500 mt-1 max-w-xs leading-relaxed">
                  یادداشت‌های روزهای قبل به بخش «امروز باید مرور کنی» منتقل شده‌اند.
                </p>
              </div>
            ) : (
              <>
                {visibleNewItems.map((item) => (
                  <StickyPlanRow
                    key={item.key}
                    item={item}
                    isAnimating={Boolean(animatingKeys[item.key])}
                    onOpen={handleOpenItem}
                  />
                ))}
                {newVisibleLimit < plan.newItems.length && (
                  <button
                    type="button"
                    onClick={() => setNewVisibleLimit((prev) => prev + COLUMN_BATCH_STEP)}
                    className="w-full py-3 text-[11px] font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer tabular-nums"
                  >
                    نمایش بیشتر ({plan.newItems.length - newVisibleLimit} مورد باقی‌مانده)
                  </button>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      {/* SECTION 3: پیش‌نمای روزهای آینده */}
      <section
        id="review-section-upcoming"
        aria-labelledby="heading-review-upcoming"
        className="space-y-3.5"
      >
        <div className="flex items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 flex items-center justify-center shadow-2xs shrink-0">
              <CalendarDays className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 id="heading-review-upcoming" className="text-sm sm:text-[15px] font-extrabold text-neutral-900 dark:text-neutral-100">
                پیش‌نمای روزهای آینده
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                یادداشت‌هایی که برای مرور ۱ روزه و ۳ روزه آینده زمان‌بندی شده‌اند
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400 tabular-nums shrink-0">
            {plan.upcomingTotalCount} مورد
          </span>
        </div>

        {plan.upcomingDays.length === 0 ? (
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl shadow-[0_8px_24px_-6px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.45)] px-5 py-7 text-center text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
            در روزهای آینده یادداشتی زمان‌بندی نشده است. با زدن «مرور کردم» یا «به تعویق بنداز»، برنامه مرور ۳ روزه اینجا شکل می‌گیرد.
          </div>
        ) : (
          <div className="space-y-3.5">
            {plan.upcomingDays.map((day) => (
              <div
                key={day.dayKey}
                className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl shadow-[0_8px_24px_-6px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.45)] overflow-hidden"
              >
                <div className="px-5 py-3 bg-neutral-50/90 dark:bg-neutral-800/55 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs min-w-0">
                    <span className="font-extrabold text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                      {day.relativeLabel}
                    </span>
                    <span className="text-neutral-300 dark:text-neutral-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-neutral-500 dark:text-neutral-400 truncate">{day.dateLabel}</span>
                  </div>
                  <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 tabular-nums shrink-0">
                    {day.items.length} یادداشت
                  </span>
                </div>

                <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                  {day.items.map((item) => (
                    <StickyPlanRow
                      key={item.key}
                      item={item}
                      isAnimating={Boolean(animatingKeys[item.key])}
                      onOpen={handleOpenItem}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {plan.completedCount > 0 && (
          <p className="text-[11px] text-neutral-400 dark:text-neutral-500 text-center pt-1 tabular-nums">
            {plan.completedCount} یادداشت دوره ۱ روزه و ۳ روزه خود را کامل کرده‌اند.
          </p>
        )}
      </section>

      {/* Collapsible Archive Section */}
      {plan.archivedItems.length > 0 && (
        <section
          id="review-section-archived"
          aria-labelledby="heading-review-archived"
          className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl shadow-[0_8px_24px_-6px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.45)] overflow-hidden"
        >
          <button
            type="button"
            onClick={() => setShowArchivedSection((prev) => !prev)}
            className="w-full px-5 py-4 flex items-center justify-between gap-3 text-right hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0">
                <Archive className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 id="heading-review-archived" className="text-sm sm:text-[15px] font-extrabold text-neutral-900 dark:text-neutral-100">
                  بایگانی یادداشت‌ها
                </h2>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                  خارج‌شده از صف مرور برای خلوت‌شدن برنامه (داخل کتاب‌ها محفوظند)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-bold text-neutral-500 dark:text-neutral-400 tabular-nums">
                {plan.archivedItems.length} مورد
              </span>
              <ChevronDown
                className={`w-4 h-4 text-neutral-400 transition-transform duration-200 ${
                  showArchivedSection ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          {showArchivedSection && (
            <div className="border-t border-neutral-100 dark:border-neutral-800">
              <div className="px-5 py-2.5 bg-neutral-50/90 dark:bg-neutral-800/55 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  هر موردی را بخواهید می‌توانید دوباره به صف مرور امروز برگردانید.
                </span>
                <button
                  type="button"
                  onClick={handleUnarchiveAll}
                  className="px-2.5 py-1 rounded-xl text-[11px] font-bold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200/70 dark:hover:bg-neutral-700 inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                >
                  <ArchiveRestore className="w-3.5 h-3.5" />
                  <span>بازگردانی همه</span>
                </button>
              </div>

              <div
                onScroll={(e) => {
                  if (archivedVisibleLimit >= plan.archivedItems.length) return;
                  const el = e.currentTarget;
                  if (el.scrollHeight - el.scrollTop - el.clientHeight < 180) {
                    setArchivedVisibleLimit((prev) => prev + COLUMN_BATCH_STEP);
                  }
                }}
                className="max-h-[360px] overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800/80 custom-column-scroll"
              >
                {visibleArchivedItems.map((item) => (
                  <StickyPlanRow
                    key={item.key}
                    item={item}
                    isAnimating={Boolean(animatingKeys[item.key])}
                    onOpen={handleOpenItem}
                    onRestore={handleUnarchiveItem}
                  />
                ))}
                {archivedVisibleLimit < plan.archivedItems.length && (
                  <button
                    type="button"
                    onClick={() => setArchivedVisibleLimit((prev) => prev + COLUMN_BATCH_STEP)}
                    className="w-full py-3 text-[11px] font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer tabular-nums"
                  >
                    نمایش بیشتر ({plan.archivedItems.length - archivedVisibleLimit} مورد باقی‌مانده)
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Clean Sticky Note Reader Modal */}
      {viewingItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/60 dark:bg-black/75 backdrop-blur-2xs flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto animate-in fade-in duration-150"
            onClick={() => setViewingItemKey(null)}
            dir="rtl"
          >
            <div
              className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl max-w-xl w-full p-4 sm:p-5 shadow-[0_24px_60px_-8px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_60px_-8px_rgba(0,0,0,0.65)] flex flex-col max-h-[min(85vh,700px)] overflow-hidden my-auto shrink-0 animate-ios-modal select-none"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3.5 border-b border-neutral-100 dark:border-neutral-800 shrink-0 gap-3">
                <div className="flex items-center gap-2 min-w-0 text-xs text-neutral-600 dark:text-neutral-400">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0 ring-1 ring-black/10 dark:ring-white/15"
                    style={{ backgroundColor: viewingItem.color }}
                  />
                  <span className="font-bold text-neutral-900 dark:text-neutral-100 truncate">
                    {viewingItem.fileName}
                  </span>
                  <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">
                    ·
                  </span>
                  <span className="shrink-0 tabular-nums">
                    صفحه {viewingItem.pageNumber}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-0.5 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl text-xs font-bold text-neutral-600 dark:text-neutral-400">
                    {(['normal', 'large', 'huge'] as const).map((sz, i) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setReaderFontSize(sz)}
                        className={`px-2 py-1 rounded-lg transition-colors cursor-pointer text-xs ${
                          readerFontSize === sz
                            ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-2xs font-extrabold'
                            : 'hover:text-neutral-900 dark:hover:text-neutral-100'
                        }`}
                      >
                        {i === 0 ? 'A' : i === 1 ? 'A+' : 'A++'}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setViewingItemKey(null)}
                    className="w-9 h-9 rounded-full bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    title="بستن (Esc)"
                    aria-label="بستن"
                  >
                    <X className="w-4 h-4 stroke-[2.25]" />
                  </button>
                </div>
              </div>

              <div
                className="overflow-y-auto flex-1 min-h-0 space-y-3 pl-1 pr-0.5 custom-column-scroll select-text mt-2"
                dir="rtl"
              >
                <div className="space-y-1">
                  <h3 className="text-base sm:text-lg font-black text-neutral-950 dark:text-neutral-100 leading-snug text-right">
                    {viewingItem.title}
                  </h3>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center gap-x-1.5">
                    {viewingItem.bucket === 'archived' ? (
                      <span className="font-bold text-neutral-600 dark:text-neutral-300">بایگانی‌شده (خارج از صف مرور)</span>
                    ) : (
                      <>
                        <span className="font-bold text-red-600 dark:text-red-400">مرور بعدی: {viewingItem.nextReviewDateLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {viewingItem.reviewStepNumber === 0
                            ? 'ثبت امروز (مرور اول: فردا · ۱ روز بعد)'
                            : viewingItem.reviewStepNumber === 1
                            ? 'مرور اول (۱ روز بعد)'
                            : 'مرور دوم (۳ روز بعد · نهایی)'}
                        </span>
                      </>
                    )}
                    {viewingItemDetails?.createdDateLabel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>ساخته‌شده در {viewingItemDetails.createdDateLabel}</span>
                      </>
                    )}
                  </div>
                </div>

                <div
                  className="sticky-paper-box px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl border border-black/15 select-text flex flex-col justify-start items-start text-right w-full shadow-[0_6px_18px_-4px_rgba(0,0,0,0.11),0_2px_4px_-1px_rgba(0,0,0,0.06)]"
                  style={{ backgroundColor: viewingItem.color, color: '#0a0a0a' }}
                  dir="rtl"
                >
                  {(() => {
                    const rawHtml = viewingItemDetails?.rawHtml || '';
                    const images =
                      viewingItem.sticky.images && viewingItem.sticky.images.length > 0
                        ? viewingItem.sticky.images
                        : viewingItem.sticky.imageUrl
                        ? [viewingItem.sticky.imageUrl]
                        : [];

                    return (
                      <>
                        {rawHtml ? (
                          <div
                            dangerouslySetInnerHTML={{ __html: rawHtml }}
                            className={`study-rich-content font-sans text-right w-full break-words text-neutral-950 ${
                              viewingItem.sticky.isBold ? 'font-bold' : 'font-normal'
                            } ${
                              readerFontSize === 'normal'
                                ? 'text-[14px] sm:text-[15px] leading-[1.85]'
                                : readerFontSize === 'large'
                                ? 'text-[16px] sm:text-[17px] leading-[2.0]'
                                : 'text-[18px] sm:text-[20px] leading-[2.2]'
                            }`}
                            dir="rtl"
                            style={{ color: '#0a0a0a' }}
                          />
                        ) : (
                          <div
                            className={`whitespace-pre-wrap font-sans text-right w-full break-words text-neutral-950 ${
                              viewingItem.sticky.isBold ? 'font-bold' : 'font-normal'
                            } ${
                              readerFontSize === 'normal'
                                ? 'text-[14px] sm:text-[15px] leading-[1.85]'
                                : readerFontSize === 'large'
                                ? 'text-[16px] sm:text-[17px] leading-[2.0]'
                                : 'text-[18px] sm:text-[20px] leading-[2.2]'
                            }`}
                            dir="rtl"
                            style={{ color: '#0a0a0a' }}
                          >
                            {viewingItemDetails?.plainText || (
                              <span className="text-neutral-500 italic">بدون متن</span>
                            )}
                          </div>
                        )}

                        {images.length > 0 && (
                          <div className="mt-4 pt-3.5 w-full">
                            <div className="text-xs font-bold mb-2 opacity-80 flex items-center gap-1.5">
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>تصاویر ضمیمه ({images.length})</span>
                            </div>
                            <div className="flex items-center gap-2.5 overflow-x-auto pb-1.5 custom-column-scroll">
                              {images.map((img, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLightboxState({
                                      images,
                                      index: idx,
                                      title: viewingItem.title,
                                    });
                                  }}
                                  className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-white/80 group shadow-xs shrink-0 cursor-pointer hover:ring-2 hover:ring-black/40 transition-all select-none"
                                >
                                  <img
                                    src={img}
                                    alt={`تصویر ${idx + 1}`}
                                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105 pointer-events-none"
                                    loading="lazy"
                                  />
                                  <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                    <ZoomIn className="w-4 h-4 drop-shadow-xs" />
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>

              <div className="pt-3.5 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 shrink-0 mt-3">
                <div className="flex items-center gap-1.5">
                  {onOpenFileAtPage && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetFile = viewingItem.file;
                        const targetPage = viewingItem.pageNumber;
                        setViewingItemKey(null);
                        onOpenFileAtPage(targetFile, targetPage);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ios-spring-btn"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" />
                      <span>مشاهده در کتاب</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        viewingItemDetails?.plainText ||
                          htmlToCleanPlainText(viewingItem.sticky.content || '')
                      )
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ios-spring-btn"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>کپی</span>
                  </button>

                  {viewingItem.bucket !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => handleArchiveItem(viewingItem)}
                      className="px-3 py-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-300 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ios-spring-btn"
                      title="انتقال به بایگانی (بدون حذف از کتاب)"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>بایگانی</span>
                    </button>
                  )}
                </div>

                {viewingItem.bucket === 'archived' ? (
                  <button
                    type="button"
                    onClick={() => handleUnarchiveItem(viewingItem)}
                    className="px-3.5 py-1.5 text-xs font-bold text-white dark:text-neutral-950 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-xl cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ios-spring-btn"
                  >
                    <ArchiveRestore className="w-3.5 h-3.5" />
                    <span>بازگردانی به مرور</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleNeedsRepeat(viewingItem)}
                      className="px-3 py-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-300 bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200/70 dark:border-neutral-700/70 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-xl cursor-pointer whitespace-nowrap shrink-0 ios-spring-btn"
                    >
                      دوباره لازم است
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePostpone(viewingItem)}
                      className="px-3 py-1.5 text-xs font-bold text-neutral-800 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl cursor-pointer whitespace-nowrap shrink-0 ios-spring-btn"
                    >
                      به تعویق بنداز
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewed(viewingItem)}
                      className="px-3.5 py-1.5 text-xs font-bold text-white dark:text-neutral-950 bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-xl cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0 ios-spring-btn"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>مرور کردم</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {lightboxState && (
        <ImageZoomLightbox
          isOpen={Boolean(lightboxState)}
          images={lightboxState.images}
          initialIndex={lightboxState.index}
          title={lightboxState.title}
          onClose={() => setLightboxState(null)}
        />
      )}

      {toastMessage &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[10000] px-4 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-bold shadow-lg whitespace-nowrap">
            {toastMessage}
          </div>,
          document.body
        )}
    </div>
  );

  if (!standalone) {
    return bodyContent;
  }

  return (
    <div
      className="flex-1 flex flex-col h-full bg-neutral-100/80 dark:bg-neutral-950 overflow-hidden select-none font-sans"
      dir="rtl"
    >
      <header className="bg-white dark:bg-neutral-900 border-b border-neutral-200/70 dark:border-neutral-800 shadow-[0_8px_24px_-4px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_24px_-4px_rgba(0,0,0,0.45)] relative z-10 px-4 sm:px-8 py-4 shrink-0">
        <div className="analytics-rise-in max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center shadow-md shrink-0">
              <CalendarCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-neutral-900 dark:text-neutral-100 tracking-tight whitespace-nowrap">
                برنامه دوره
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 whitespace-nowrap truncate">
                مرور یادداشت‌های چسبان (۱ روز و ۳ روز بعد)
              </p>
            </div>
          </div>

          {plan.totalNotesCount > 0 && (
            <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-neutral-500 dark:text-neutral-400 tabular-nums shrink-0">
              <span>{plan.totalNotesCount} یادداشت در چرخه</span>
              {plan.completedCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">·</span>
                  <span>{plan.completedCount} تکمیل‌شده</span>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 custom-column-scroll">
        <div className="max-w-5xl mx-auto">{bodyContent}</div>
      </main>
    </div>
  );
});

interface StickyPlanRowProps {
  item: StickyPlanItem;
  isAnimating: boolean;
  onOpen: (item: StickyPlanItem) => void;
  onRestore?: (item: StickyPlanItem) => void;
}

const StickyPlanRow: React.FC<StickyPlanRowProps> = React.memo(({
  item,
  isAnimating,
  onOpen,
  onRestore,
}) => {
  return (
    <article
      className={`task-card-contain relative overflow-hidden transition-[background-color,transform] duration-200 flex items-center ${
        isAnimating
          ? 'bg-neutral-900 dark:bg-neutral-100 scale-[0.99]'
          : 'hover:bg-neutral-50/90 dark:hover:bg-neutral-800/50'
      }`}
    >
      {/* Sliding Black Overlay Animation */}
      <div
        className={`absolute inset-0 bg-neutral-900 dark:bg-neutral-100 transition-transform duration-500 ease-out pointer-events-none z-0 ${
          isAnimating ? 'translate-x-0' : 'translate-x-full'
        }`}
      />

      {/* Minimal Title-Only Row Button */}
      <button
        type="button"
        disabled={isAnimating}
        onClick={() => onOpen(item)}
        className="relative z-10 flex-1 min-w-0 flex items-center gap-3 text-right cursor-pointer group px-5 py-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-neutral-900/15 dark:focus-visible:ring-white/20"
      >
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/10 dark:ring-white/15"
          style={{ backgroundColor: item.color }}
          aria-hidden="true"
        />
        <h3
          className={`text-[13.5px] font-semibold truncate flex-1 min-w-0 transition-colors duration-300 ${
            isAnimating
              ? 'text-white dark:text-neutral-950 line-through opacity-90'
              : 'text-neutral-800 dark:text-neutral-100 group-hover:text-neutral-950 dark:group-hover:text-white'
          }`}
        >
          {item.title}
        </h3>
      </button>

      {onRestore && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRestore(item);
          }}
          className="relative z-10 ml-3 px-2.5 py-1 rounded-xl text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-700 inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
          title="بازگردانی به صف مرور امروز"
        >
          <ArchiveRestore className="w-3.5 h-3.5" />
          <span>بازگردانی</span>
        </button>
      )}
    </article>
  );
});
