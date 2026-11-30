import React from 'react';
import { BellRing, Play, X } from 'lucide-react';
import { PomodoroMode } from '../types';

export interface PomodoroNotificationData {
  isOpen: boolean;
  title: string;
  message: string;
  mode: PomodoroMode;
  nextMode: PomodoroMode;
  nextMinutes: number;
}

interface PomodoroNotificationToastProps {
  data: PomodoroNotificationData | null;
  onClose: () => void;
  onStartNext: () => void;
}

export const PomodoroNotificationToast: React.FC<PomodoroNotificationToastProps> = ({
  data,
  onClose,
  onStartNext,
}) => {
  if (!data || !data.isOpen) return null;

  const nextLabel =
    data.nextMode === 'focus'
      ? `شروع مطالعه (${data.nextMinutes} دقیقه)`
      : data.nextMode === 'short-break'
      ? `شروع استراحت کوتاه (${data.nextMinutes} دقیقه)`
      : `شروع استراحت بلند (${data.nextMinutes} دقیقه)`;

  return (
    <div
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[150] w-[calc(100%-2rem)] max-w-md pointer-events-auto animate-ios-modal"
      dir="rtl"
    >
      <div className="bg-neutral-900 text-white rounded-2xl p-4 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.45)] border border-white/10 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-sm font-extrabold text-white leading-snug">
                {data.title}
              </h4>
              <p className="text-[11px] sm:text-xs text-neutral-300 mt-1 leading-relaxed">
                {data.message}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0 transition-colors"
            aria-label="بستن اعلان"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl text-[11px] font-semibold text-neutral-300 hover:text-white hover:bg-white/10 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            بعداً
          </button>
          <button
            type="button"
            onClick={() => {
              onStartNext();
              onClose();
            }}
            className="px-3.5 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-500 hover:bg-emerald-400 text-neutral-950 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{nextLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
