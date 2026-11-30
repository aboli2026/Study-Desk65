import React, { useRef, useState, useSyncExternalStore } from 'react';
import {
  Headphones,
  Link2,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AUDIO_INPUT_ACCEPT } from '../utils/musicStorage';
import { pomodoroMusicPlayer } from '../utils/pomodoroMusicPlayer';

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PomodoroMusicCard: React.FC = React.memo(() => {
  const player = useSyncExternalStore(
    pomodoroMusicPlayer.subscribe,
    pomodoroMusicPlayer.getSnapshot
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const activeTrack =
    player.tracks.find((t) => t.id === player.currentTrackId) ||
    player.tracks[0] ||
    null;

  const effectiveDuration = Math.max(0, player.duration || activeTrack?.duration || 0);
  const clampedCurrent = Math.min(player.currentTime, effectiveDuration || player.currentTime);
  const progressRatio =
    effectiveDuration > 0 ? Math.max(0, Math.min(1, clampedCurrent / effectiveDuration)) : 0;

  const handleOpenPicker = async () => {
    const res = await pomodoroMusicPlayer.pickShortcutsViaNativePicker();
    if (res === 'unsupported') {
      fileInputRef.current?.click();
    }
  };

  const handleFallbackFilePick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await pomodoroMusicPlayer.addFilesFallback(files);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <section
      aria-label="پخش‌کننده موزیک مطالعه"
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          if (!isDraggingOver) setIsDraggingOver(true);
        }
      }}
      onDragLeave={() => {
        if (isDraggingOver) setIsDraggingOver(false);
      }}
      onDrop={(e) => {
        if (e.dataTransfer?.files?.length || e.dataTransfer?.items?.length) {
          e.preventDefault();
          setIsDraggingOver(false);
          void pomodoroMusicPlayer.addFromDataTransfer(e.dataTransfer);
        }
      }}
      className={`bg-white dark:bg-neutral-900 border rounded-3xl p-5 sm:p-6 shadow-[0_12px_30px_-4px_rgba(0,0,0,0.09),0_4px_10px_-2px_rgba(0,0,0,0.05)] dark:shadow-[0_12px_30px_-4px_rgba(0,0,0,0.45)] transition-colors ${
        isDraggingOver
          ? 'border-neutral-900 dark:border-white bg-neutral-50/70 dark:bg-neutral-800/40'
          : 'border-neutral-200/80 dark:border-neutral-800'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={AUDIO_INPUT_ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => void handleFallbackFilePick(e.target.files)}
      />

      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center shrink-0 shadow-xs">
            <Headphones className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-neutral-900 dark:text-neutral-100 truncate">
              موزیک مطالعه
            </h2>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
              شورتکات مستقیم به فایل‌های سیستم · بدون اشغال حجم در برنامه
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={player.isAddingFiles}
          onClick={() => void handleOpenPicker()}
          className="px-3.5 py-2 rounded-2xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-200/70 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ios-spring-btn shrink-0 disabled:opacity-60"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{player.isAddingFiles ? 'در حال ثبت شورتکات...' : 'افزودن آهنگ'}</span>
        </button>
      </div>

      {player.errorMessage && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/60 rounded-xl px-3 py-2">
          <span>{player.errorMessage}</span>
          <button
            type="button"
            onClick={() => void handleOpenPicker()}
            className="px-2.5 py-1 rounded-lg bg-amber-900/10 dark:bg-amber-300/15 hover:bg-amber-900/20 font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Link2 className="w-3 h-3" />
            <span>اتصال دوباره</span>
          </button>
        </div>
      )}

      {/* Body */}
      {player.isLoadingLibrary ? (
        <div className="py-8 text-center text-xs text-neutral-400 dark:text-neutral-500">
          در حال بارگذاری شورتکات‌ها...
        </div>
      ) : player.tracks.length === 0 ? (
        <div className="mt-4 pt-6 pb-4 border-t border-neutral-100 dark:border-neutral-800 text-center">
          <div className="w-11 h-11 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 flex items-center justify-center mx-auto mb-3">
            <Music className="w-5 h-5" />
          </div>
          <p className="text-xs font-extrabold text-neutral-800 dark:text-neutral-100">
            هنوز شورتکات آهنگی ثبت نشده است
          </p>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1 max-w-md mx-auto leading-relaxed">
            آهنگ‌های سیستم خود را انتخاب یا اینجا رها کنید تا فقط لینک مستقیمشان (مثل شورتکات ویندوز) بدون اشغال هیچ حجمی در برنامه بماند.
          </p>
          <button
            type="button"
            onClick={() => void handleOpenPicker()}
            className="mt-4 px-4 py-2 rounded-2xl bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-neutral-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ios-spring-btn shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>انتخاب آهنگ از سیستم</span>
          </button>
        </div>
      ) : (
        <div className="mt-4 pt-5 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Now Playing Deck */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-neutral-800 p-4">
            {/* Active Track Info */}
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                  player.isPlaying
                    ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                    : 'bg-white dark:bg-neutral-800 border border-neutral-200/80 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                }`}
              >
                <Music className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-[13px] font-extrabold text-neutral-900 dark:text-neutral-100 truncate">
                  {activeTrack?.name || 'یک شورتکات انتخاب کنید'}
                </h3>
                <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
                  <span>{player.isPlaying ? 'در حال پخش مستقیم' : 'آماده پخش'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{player.tracks.length} شورتکات</span>
                </div>
              </div>
            </div>

            {/* Seek Timeline (standard LTR media timeline) */}
            <div dir="ltr" className="space-y-1.5">
              <div className="relative h-5 flex items-center">
                <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                  <div
                    className="h-full bg-neutral-900 dark:bg-white rounded-full"
                    style={{ width: `${progressRatio * 100}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, effectiveDuration)}
                  step={0.5}
                  value={Math.min(clampedCurrent, Math.max(1, effectiveDuration))}
                  onChange={(e) => pomodoroMusicPlayer.seekTo(Number(e.target.value))}
                  aria-label="موقعیت پخش آهنگ"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                <span>{formatAudioTime(clampedCurrent)}</span>
                <span>{formatAudioTime(effectiveDuration)}</span>
              </div>
            </div>

            {/* Transport + Volume Controls (LTR media layout) */}
            <div dir="ltr" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => pomodoroMusicPlayer.toggleShuffle()}
                  title="پخش تصادفی"
                  aria-label="پخش تصادفی"
                  aria-pressed={player.shuffle}
                  className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                    player.shuffle
                      ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                      : 'text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-neutral-800'
                  }`}
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void pomodoroMusicPlayer.playPrev()}
                    title="آهنگ قبلی"
                    aria-label="آهنگ قبلی"
                    className="w-9 h-9 rounded-xl bg-white dark:bg-neutral-800 border border-neutral-200/80 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void pomodoroMusicPlayer.togglePlay()}
                    title={player.isPlaying ? 'توقف' : 'پخش'}
                    aria-label={player.isPlaying ? 'توقف' : 'پخش'}
                    className="w-11 h-11 rounded-2xl bg-neutral-900 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-neutral-950 flex items-center justify-center shadow-sm cursor-pointer ios-spring-btn"
                  >
                    {player.isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void pomodoroMusicPlayer.playNext(false)}
                    title="آهنگ بعدی"
                    aria-label="آهنگ بعدی"
                    className="w-9 h-9 rounded-xl bg-white dark:bg-neutral-800 border border-neutral-200/80 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => pomodoroMusicPlayer.toggleRepeatMode()}
                  title={player.repeatMode === 'one' ? 'تکرار همین آهنگ' : 'تکرار لیست'}
                  aria-label={player.repeatMode === 'one' ? 'تکرار همین آهنگ' : 'تکرار لیست'}
                  className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                    player.repeatMode === 'one'
                      ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                      : 'text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-neutral-800'
                  }`}
                >
                  {player.repeatMode === 'one' ? (
                    <Repeat1 className="w-3.5 h-3.5" />
                  ) : (
                    <Repeat className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {/* Volume Control */}
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    pomodoroMusicPlayer.setVolume(player.volume > 0 ? 0 : 0.75)
                  }
                  aria-label={player.volume > 0 ? 'قطع صدا' : 'وصل صدا'}
                  className="text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer shrink-0"
                >
                  {player.volume > 0 ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={player.volume}
                  onChange={(e) => pomodoroMusicPlayer.setVolume(Number(e.target.value))}
                  aria-label="بلندی صدای موزیک"
                  className="flex-1 h-1.5 accent-neutral-900 dark:accent-white cursor-pointer"
                />
                <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 tabular-nums w-8 text-right shrink-0">
                  {Math.round(player.volume * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* Saved Shortcuts Queue */}
          <div className="lg:col-span-7 flex flex-col min-w-0">
            <div className="flex items-center justify-between gap-2 mb-2 px-1">
              <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                شورتکات‌های موزیک
              </span>
              <span className="text-[11px] text-neutral-400 dark:text-neutral-500 truncate">
                پخش مستقیم از سیستم بدون ذخیره حجم
              </span>
            </div>

            <div className="flex-1 max-h-[216px] overflow-y-auto border border-neutral-200/75 dark:border-neutral-800 rounded-2xl divide-y divide-neutral-100 dark:divide-neutral-800/80 custom-column-scroll">
              {player.tracks.map((track) => {
                const isSelected = track.id === activeTrack?.id;
                const isTrackPlaying = isSelected && player.isPlaying;
                return (
                  <div
                    key={track.id}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 transition-colors ${
                      isSelected
                        ? 'bg-neutral-100/85 dark:bg-neutral-800/80'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          void pomodoroMusicPlayer.togglePlay();
                        } else {
                          void pomodoroMusicPlayer.playTrack(track.id, true);
                        }
                      }}
                      className="flex-1 min-w-0 flex items-center gap-2.5 text-right cursor-pointer group"
                    >
                      <span
                        className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          isTrackPlaying
                            ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                            : isSelected
                            ? 'bg-neutral-200 dark:bg-neutral-700 text-neutral-900 dark:text-white'
                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 group-hover:text-neutral-900 dark:group-hover:text-white'
                        }`}
                      >
                        {isTrackPlaying ? (
                          <Pause className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                      </span>
                      <span
                        className={`text-xs truncate flex-1 min-w-0 ${
                          isSelected
                            ? 'font-extrabold text-neutral-950 dark:text-white'
                            : 'font-semibold text-neutral-700 dark:text-neutral-200 group-hover:text-neutral-950 dark:group-hover:text-white'
                        }`}
                      >
                        {track.name}
                      </span>
                      <span className="text-[11px] font-mono text-neutral-400 dark:text-neutral-500 tabular-nums shrink-0">
                        {track.duration > 0 ? formatAudioTime(track.duration) : '--:--'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void pomodoroMusicPlayer.removeTrack(track.id);
                      }}
                      title="حذف شورتکات"
                      aria-label={`حذف ${track.name}`}
                      className="w-7 h-7 rounded-lg text-neutral-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
});
