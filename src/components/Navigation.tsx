import React from 'react';
import {
  FileUp,
  Edit3,
  Timer,
  BarChart2,
  BookOpen,
  CalendarCheck,
  ChevronLeft,
  FileText,
  SlidersHorizontal,
} from 'lucide-react';
import { ActiveTab, StudyFile } from '../types';

interface NavigationProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  currentFile: StudyFile | null;
  onOpenFilePicker?: () => void;
}

export const Navigation: React.FC<NavigationProps> = React.memo(({
  activeTab,
  onTabChange,
  currentFile,
  onOpenFilePicker,
}) => {
  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    {
      id: 'open-file',
      label: 'باز کردن فایل',
      icon: FileUp,
    },
    {
      id: 'library',
      label: 'کتابخانه',
      icon: BookOpen,
    },
    {
      id: 'review-plan',
      label: 'برنامه دوره',
      icon: CalendarCheck,
    },
    {
      id: 'notes',
      label: 'یادداشت',
      icon: Edit3,
    },
    {
      id: 'pomodoro',
      label: 'پومودورو',
      icon: Timer,
    },
    {
      id: 'analytics',
      label: 'تحلیل عملکرد',
      icon: BarChart2,
    },
    {
      id: 'settings',
      label: 'تنظیمات',
      icon: SlidersHorizontal,
    },
  ];

  return (
    <>
      {/* =========================================================================
          1. Desktop & Tablet Horizontal Sidebar (نمایشگرهای افقی و دسکتاپ)
          ========================================================================= */}
      <div className="hidden md:flex w-64 lg:w-72 h-full bg-neutral-100/90 dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-3xl shadow-[0_14px_34px_-4px_rgba(0,0,0,0.14),0_4px_12px_-2px_rgba(0,0,0,0.09)] dark:shadow-[0_14px_34px_-4px_rgba(0,0,0,0.6)] flex-col shrink-0 select-none overflow-hidden">
        {/* Brand Header */}
        <div className="mx-3.5 px-0.5 pt-4 pb-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-neutral-900 dark:bg-neutral-800 dark:border dark:border-neutral-700 text-white flex items-center justify-center shadow-md">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">میز مطالعه</h1>
          </div>
        </div>

        {/* Navigation Items List */}
        <nav aria-label="منوی اصلی" className="flex-1 p-3.5 space-y-2.5 overflow-y-auto custom-column-scroll">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  onTabChange(item.id);
                  if (item.id === 'open-file' && onOpenFilePicker) {
                    onOpenFilePicker();
                  }
                }}
                className={`w-full text-right p-3.5 rounded-2xl cursor-pointer flex items-center justify-between group ios-spring-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/30 dark:focus-visible:ring-white/30 ${
                  isActive
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 shadow-[0_12px_28px_-4px_rgba(0,0,0,0.32),0_4px_10px_-2px_rgba(0,0,0,0.18)] dark:shadow-[0_12px_28px_-4px_rgba(0,0,0,0.5)]'
                    : 'bg-white dark:bg-neutral-800/80 dark:hover:bg-neutral-800 dark:border dark:border-neutral-700/60 text-neutral-700 dark:text-neutral-200 shadow-[0_8px_22px_-4px_rgba(0,0,0,0.12),0_3px_8px_-2px_rgba(0,0,0,0.07)] dark:shadow-[0_8px_20px_-4px_rgba(0,0,0,0.35)] hover:shadow-[0_14px_30px_-4px_rgba(0,0,0,0.17),0_4px_12px_-2px_rgba(0,0,0,0.10)] hover:-translate-y-0.5'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isActive
                        ? 'bg-neutral-800 text-white dark:bg-neutral-900/10 dark:text-neutral-950'
                        : 'bg-neutral-100 dark:bg-neutral-900/80 text-neutral-700 dark:text-neutral-300 group-hover:bg-neutral-200 dark:group-hover:bg-neutral-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`text-xs md:text-sm font-bold truncate whitespace-nowrap ${
                        isActive ? 'text-white dark:text-neutral-950' : 'text-neutral-900 dark:text-neutral-100'
                      }`}
                    >
                      {item.label}
                    </div>
                  </div>
                </div>

                <ChevronLeft
                  className={`w-4 h-4 shrink-0 transition-transform ${
                    isActive
                      ? 'text-neutral-300 dark:text-neutral-600 -translate-x-0.5'
                      : 'text-neutral-400 dark:text-neutral-500 group-hover:text-neutral-700 dark:group-hover:text-neutral-200'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Current File Card Indicator (if open) */}
        {currentFile && (
          <div className="px-3.5 pb-3.5 shrink-0">
            <div className="p-3 rounded-2xl bg-white dark:bg-neutral-800/85 dark:border dark:border-neutral-700/60 shadow-[0_8px_22px_-4px_rgba(0,0,0,0.12),0_3px_8px_-2px_rgba(0,0,0,0.07)] dark:shadow-[0_8px_20px_-4px_rgba(0,0,0,0.35)]">
              <div className="flex items-center gap-2 mb-1">
                <FileText className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400 shrink-0" />
                <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 whitespace-nowrap">فایل در حال مطالعه:</span>
              </div>
              <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100 truncate" title={currentFile.name}>
                {currentFile.name}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =========================================================================
          2. Mobile & Portrait Bottom Navigation Bar (نمایشگرهای عمودی و موبایل)
          کاملاً سازگار با لمس انگشت، دسترسی آسان با شست و بدون اشغال عرض صفحه
          ========================================================================= */}
      <nav
        aria-label="ناوبری موبایل"
        className="flex md:hidden w-full order-last md:order-none bg-white dark:bg-neutral-900 dark:border dark:border-neutral-800 rounded-2xl shadow-[0_10px_28px_-4px_rgba(0,0,0,0.16),0_4px_12px_-2px_rgba(0,0,0,0.10)] dark:shadow-[0_10px_28px_-4px_rgba(0,0,0,0.55)] shrink-0 px-1 py-1.5 justify-around items-center z-40 select-none"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                onTabChange(item.id);
                if (item.id === 'open-file' && onOpenFilePicker) {
                  onOpenFilePicker();
                }
              }}
              className={`flex-1 py-1.5 px-1 flex flex-col items-center justify-center rounded-xl cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/30 dark:focus-visible:ring-white/30 ${
                isActive
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5 shrink-0" />
              <span className="text-[10px] leading-tight truncate whitespace-nowrap max-w-[56px]">
                {item.id === 'open-file'
                  ? 'فایل'
                  : item.id === 'review-plan'
                  ? 'دوره'
                  : item.id === 'analytics'
                  ? 'آمار'
                  : item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
});
