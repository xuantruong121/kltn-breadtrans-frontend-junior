"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play, Rewind, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { quizService } from "@/lib/api/services/quiz.service";
import { AudioScrubber } from "./AudioScrubber";
import { audioTrackKey, decideQuestionAudio } from "./listeningAutoPlay";
import { useAutoReplayPreference } from "./useAutoReplayPreference";

interface ListeningAudioPlayerProps {
  quizId: number;
  questionId: number;
  audioVersion?: number;
  accent?: string;
  muted?: boolean;
  className?: string;
  onProgress?: (currentTime: number, duration: number) => void;
  onPlaybackChange?: (isPlaying: boolean) => void;
  /** Start playing once the audio is ready (the learner pressed "Câu tiếp theo"). */
  autoPlay?: boolean;
  /** Reports which recording this question plays. */
  onTrackKey?: (trackKey: string) => void;
  /** Offer "Tự phát lại khi sang câu": useful when several questions share one recording. */
  showAutoReplay?: boolean;
}

function formatTime(seconds: number): string {
  if (Number.isNaN(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export function ListeningAudioPlayer({
  quizId,
  questionId,
  audioVersion,
  accent,
  muted = false,
  className,
  onProgress,
  onPlaybackChange,
  autoPlay = false,
  onTrackKey,
  showAutoReplay = false,
}: ListeningAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [autoReplay, setAutoReplay] = useAutoReplayPreference();
  // Read once the URL arrives, so a parent re-render does not refetch the audio.
  const autoPlayRef = useRef({ autoPlay, autoReplay, onTrackKey });
  useEffect(() => {
    autoPlayRef.current = { autoPlay, autoReplay, onTrackKey };
  });
  // The recording now in the <audio>. The player stays mounted across questions,
  // so a question sharing this recording keeps its position, speed and play state.
  const loadedRef = useRef<{ trackKey: string; audioVersion?: number; fetchKey: number } | null>(
    null,
  );

  const [loadedQuestionId, setLoadedQuestionId] = useState<number | null>(null);
  const [errorQuestionId, setErrorQuestionId] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const playbackRateRef = useRef(1);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
  }, [playbackRate]);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [fetchKey, setFetchKey] = useState(0);
  const segmentEndTimeRef = useRef<number | null>(null);

  const isLoading = loadedQuestionId !== questionId && errorQuestionId !== questionId;
  const error = errorQuestionId === questionId;
  // Between two questions the previous recording is still in the player: no spinner flash then.
  const showSpinner = isLoading && loadedQuestionId === null;

  // Ask where the audio lives on question change or manual retry; the browser
  // then streams it from storage (and caches a dialogue's shared track once).
  useEffect(() => {
    const controller = new AbortController();
    const currentAudio = audioRef.current;
    let isMounted = true;

    quizService
      .getQuestionAudioUrl(quizId, questionId, controller.signal)
      .then(({ url, artifact }) => {
        if (!isMounted) return;
        const trackKey = audioTrackKey(url, artifact?.id);
        const { autoPlay: requested, autoReplay: replay, onTrackKey: report } =
          autoPlayRef.current;
        const loaded = loadedRef.current;
        // A retry, a new audio version or a failed stream must load the file again.
        const reusable =
          loaded !== null &&
          loaded.audioVersion === audioVersion &&
          loaded.fetchKey === fetchKey &&
          !!currentAudio?.getAttribute("src") &&
          !currentAudio.error;
        const decision = decideQuestionAudio({
          loadedTrackKey: reusable ? loaded.trackKey : null,
          trackKey,
          requested,
          autoReplay: replay,
        });
        if (currentAudio) {
          if (decision.action === "load") {
            // A different recording replaces the one in the player; never two at once.
            currentAudio.pause();
            currentAudio.src = url;
            currentAudio.playbackRate = playbackRateRef.current;
            currentAudio.load();
            loadedRef.current = { trackKey, audioVersion, fetchKey };
          } else if (decision.action === "restart") {
            currentAudio.currentTime = 0;
          }
          if (decision.play) {
            // A browser that blocks playback leaves the Play button as before.
            void currentAudio.play().catch(() => setIsPlaying(false));
          }
        }
        report?.(trackKey);
        setLoadedQuestionId(questionId);
      })
      .catch((err) => {
        // Silently ignore canceled or aborted requests
        if (
          !isMounted ||
          err?.name === "AbortError" ||
          err?.name === "CanceledError" ||
          err?.code === "ERR_CANCELED"
        ) {
          return;
        }
        // The question has no audio to show: stop the previous question's recording.
        currentAudio?.pause();
        loadedRef.current = null;
        setErrorQuestionId(questionId);
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [audioVersion, quizId, questionId, fetchKey]);

  // Leaving the page is the only time the audio element is emptied.
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      loadedRef.current = null;
      if (audio) {
        audio.pause();
        audio.src = "";
      }
    };
  }, []);

  // Handle Play/Pause
  const togglePlay = () => {
    if (!audioRef.current || isLoading || error) return;
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play().catch(() => {
        setIsPlaying(false);
      });
    }
  };

  // Rewind 5 seconds
  const rewind5s = () => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 5);
  };

  // Change playback rate
  const handleRateChange = (rate: number) => {
    setPlaybackRate(rate);
    playbackRateRef.current = rate;
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

  // Seek bar
  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const targetTime = Number(e.target.value);
    setCurrentTime(targetTime);
    if (audioRef.current) {
      audioRef.current.currentTime = targetTime;
    }
  };

  // Handle retry
  const handleRetry = () => {
    setErrorQuestionId(null);
    setLoadedQuestionId(null);
    setFetchKey((k) => k + 1);
  };

  // Keyboard shortcut listener with stable refs (Space: play/pause, Shift+Left: rewind)
  const togglePlayRef = useRef(togglePlay);
  const rewind5sRef = useRef(rewind5s);

  useEffect(() => {
    togglePlayRef.current = togglePlay;
    rewind5sRef.current = rewind5s;
  });

  useEffect(() => {
    const onToggle = () => togglePlayRef.current();
    const onReplay = () => {
      if (!audioRef.current || isLoading || error) return;
      audioRef.current.currentTime = 0;
      void audioRef.current.play().catch(() => setIsPlaying(false));
    };
    const onSpeed = (event: Event) => {
      const direction = (event as CustomEvent<{ direction?: string }>).detail?.direction;
      const rates = [0.75, 1, 1.25, 1.5];
      const index = rates.indexOf(playbackRateRef.current);
      const nextIndex = direction === "up"
        ? Math.min(rates.length - 1, index + 1)
        : Math.max(0, index - 1);
      handleRateChange(rates[nextIndex < 0 ? 1 : nextIndex]);
    };
    const onSeekToSegment = (event: Event) => {
      const detail = (event as CustomEvent<{ time?: number; endTime?: number }>).detail;
      if (!audioRef.current || !Number.isFinite(detail?.time)) return;
      const target = Math.max(0, Number(detail.time));
      segmentEndTimeRef.current = Number.isFinite(detail.endTime)
        ? Math.max(target, Number(detail.endTime))
        : null;
      audioRef.current.currentTime = target;
      setCurrentTime(target);
      void audioRef.current.play().catch(() => setIsPlaying(false));
    };
    window.addEventListener("breadtrans:toggle-listening-audio", onToggle);
    window.addEventListener("breadtrans:replay-listening-audio", onReplay);
    window.addEventListener("breadtrans:change-listening-speed", onSpeed);
    window.addEventListener("breadtrans:seek-listening-audio", onSeekToSegment);
    return () => {
      window.removeEventListener("breadtrans:toggle-listening-audio", onToggle);
      window.removeEventListener("breadtrans:replay-listening-audio", onReplay);
      window.removeEventListener("breadtrans:change-listening-speed", onSpeed);
      window.removeEventListener("breadtrans:seek-listening-audio", onSeekToSegment);
    };
  }, [error, isLoading]);


  return (
    <div
      className={
        className ??
        "rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6 dark:border-slate-800 dark:bg-slate-900"
      }
    >
      {/* Hidden native audio element */}
      <audio
        ref={audioRef}
        muted={muted}
        onTimeUpdate={() => {
          if (audioRef.current) {
            const nextTime = audioRef.current.currentTime;
            if (segmentEndTimeRef.current !== null && nextTime >= segmentEndTimeRef.current) {
              audioRef.current.pause();
              segmentEndTimeRef.current = null;
            }
            setCurrentTime(nextTime);
            onProgress?.(nextTime, audioRef.current.duration || 0);
          }
        }}
        onLoadedMetadata={() => {
          if (audioRef.current) {
            setDuration(audioRef.current.duration || 0);
            audioRef.current.playbackRate = playbackRateRef.current;
            onProgress?.(audioRef.current.currentTime, audioRef.current.duration || 0);
          }
        }}
        onError={(event) => {
          // The audio now streams from storage: a dropped connection or an
          // expired signed URL shows the retry button, which asks for a new URL.
          // Clearing src on cleanup also fires this; that is not a failure.
          if (!event.currentTarget.getAttribute("src")) return;
          setErrorQuestionId(questionId);
        }}
        onPlay={() => {
          setIsPlaying(true);
          onPlaybackChange?.(true);
        }}
        onPause={() => {
          setIsPlaying(false);
          onPlaybackChange?.(false);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
          onPlaybackChange?.(false);
          onProgress?.(0, audioRef.current?.duration || 0);
        }}
        onEmptied={() => {
          setIsPlaying(false);
          setCurrentTime(0);
          setDuration(0);
        }}
      />

      {/* A quiet header keeps attention on the transcript below. */}
      <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
            <Volume2 size={16} aria-hidden="true" />
          </div>
          <span className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
            ĐOẠN GHI ÂM
          </span>
        </div>

        {accent && (
          <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
            Giọng đọc: {accent}
          </span>
        )}
      </div>

      {error ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-slate-800/60">
          <VolumeX size={32} className="text-slate-500 dark:text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">
            Không thể tải audio cho câu hỏi này
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Vui lòng kiểm tra kết nối mạng hoặc thử tải lại.
          </p>
          <button
            type="button"
            onClick={handleRetry}
            className="mt-3.5 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-extrabold text-white transition hover:bg-amber-600 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 cursor-pointer shadow-xs"
          >
            <RotateCcw size={14} aria-hidden="true" />
            Thử tải lại
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Compact controls: one primary action, one rewind action, one speed menu. */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={togglePlay}
                disabled={isLoading}
                aria-label={isPlaying ? "Tạm dừng" : "Phát âm thanh"}
                className="flex size-12 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm transition-all hover:bg-amber-600 active:scale-95 disabled:cursor-wait focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 cursor-pointer"
              >
                {showSpinner ? (
                  <Loader2 size={21} className="animate-spin" aria-hidden="true" />
                ) : isPlaying ? (
                  <Pause size={21} fill="currentColor" aria-hidden="true" />
                ) : (
                  <Play size={21} fill="currentColor" className="ml-0.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={rewind5s}
                disabled={isLoading}
                title="Lùi 5 giây (Shift + Mũi tên trái)"
                aria-label="Lùi 5 giây"
                className="flex h-11 min-w-11 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 disabled:cursor-wait focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 cursor-pointer dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-slate-100"
              >
                {/* A rewind mark plus the step, so it does not read as "retry" or "reload". */}
                <Rewind size={16} fill="currentColor" aria-hidden="true" />
                <span aria-hidden="true" className="text-xs font-extrabold tabular-nums">5s</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {showAutoReplay && (
                <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={autoReplay}
                    onChange={(event) => setAutoReplay(event.target.checked)}
                    className="size-4 cursor-pointer accent-amber-500"
                  />
                  <span>Tự phát lại khi sang câu</span>
                </label>
              )}

              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                <span>Tốc độ</span>
                <select
                  value={playbackRate}
                  onChange={(event) => handleRateChange(Number(event.target.value))}
                  aria-label="Tốc độ phát audio"
                  className="cursor-pointer bg-transparent font-extrabold text-slate-800 outline-none dark:text-slate-100 [&>option]:bg-white [&>option]:text-slate-900 dark:[&>option]:bg-slate-900 dark:[&>option]:text-slate-100"
                >
                  <option value={0.75}>0.75x</option>
                  <option value={1}>1.0x (Chuẩn)</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                </select>
              </label>
            </div>
          </div>

          {/* Timeline & Scrubber */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <span className="w-10 text-xs font-bold font-mono text-slate-600 dark:text-slate-400">
                {formatTime(currentTime)}
              </span>
              <AudioScrubber
                value={currentTime}
                max={duration}
                onChange={handleSeek}
                disabled={showSpinner || duration === 0}
                ariaLabel="Thanh thời gian âm thanh"
                valueText={`${formatTime(currentTime)} / ${formatTime(duration)}`}
              />
              <span className="w-10 text-right text-xs font-bold font-mono text-slate-600 dark:text-slate-400">
                {formatTime(duration)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
