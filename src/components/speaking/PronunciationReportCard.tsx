"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  SpeakingSubmissionDetail,
  WordAssessmentItem,
  speakingService,
} from "@/lib/api/services/speaking.service";
import type { SpeakingAttemptPhase } from "@/lib/speaking/speakingPracticeLogic";
import { AiQuotaNotice } from "@/components/subscription/AiQuotaNotice";
import { speakingQuestNote } from "@/lib/gamification/questThreshold";
import type { AiQuotaExhausted } from "@/modules/subscription/aiQuota";
import {
  formatSpeakingTime,
  formatAudioTime,
  formatSampleDuration,
  getAccuracyTier,
  contentRelevanceLabel,
  getSpeakingScoreLabel,
  getWordDiagnosticDetails,
  RHYTHM_GUIDANCE_TEXT,
} from "@/lib/speaking/speakingPracticeLogic";
import {
  AlertTriangle,
  RefreshCw,
  Volume2,
  Award,
  Loader2,
  Activity,
  Play,
  Pause,
  BookOpen,
  CheckCircle2,
  RotateCcw,
  Headphones,
  Mic,
  Flame,
  StopCircle,
  X,
  Target,
  MessageSquareText,
} from "lucide-react";
import { selectSpeakingFeedback } from "@/lib/speaking/speakingFeedbackLogic";

export interface PronunciationReportCardProps {
  phase: SpeakingAttemptPhase;
  submission: SpeakingSubmissionDetail | null;
  targetText: string;
  /**
   * False for a free answer (respond to a question, opinion, picture): it is
   * assessed on what the learner said, so there is no completeness score and
   * no per-word comparison against the prompt.
   */
  scripted?: boolean;
  /** The day's AI gradings are used up: shown instead of the failure card. */
  quotaNotice?: AiQuotaExhausted | null;
  /** The exercise's approved reference clip for the selected accent. */
  referenceAudioUrl?: string | null;
  userAudioUrl?: string | null;
  qualityWarning?: string | null;
  recordingSeconds?: number;
  maxRecordingSeconds?: number;
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
  onCancelRecording?: () => void;
  onRetryRecord: () => void;
  onRetrySubmit?: () => void;
  isPreviewReady?: boolean;
  onNextExercise?: () => void;
  onSelectWord?: (word: string) => void;
  onPlaySample?: (word: string) => void;
  ttsAccent?: "US" | "UK";
  ttsRate?: number;
  isNextAvailable?: boolean;
  isProlongedProcessing?: boolean;
  uploadProgress?: number;
}

/**
 * Renders a circular progress SVG ring with high contrast and smooth dashoffset.
 */
const CircularGauge: React.FC<{
  value: number;
  colorClass: string;
  trailColorClass?: string;
  size?: number;
}> = ({
  value,
  colorClass,
  trailColorClass = "text-slate-100",
  size = 68,
}) => {
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedValue = Math.min(100, Math.max(0, value));
  const offset = circumference - (clampedValue / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className={trailColorClass}
          fill="transparent"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={`${colorClass} transition-all duration-700 ease-out`}
          fill="transparent"
        />
      </svg>
      <span className="absolute font-black text-sm sm:text-base text-slate-900 dark:text-slate-100">
        {Math.round(clampedValue)}%
      </span>
    </div>
  );
};

export const PronunciationReportCard: React.FC<PronunciationReportCardProps> = ({
  phase,
  submission,
  targetText,
  scripted = true,
  quotaNotice = null,
  referenceAudioUrl,
  userAudioUrl,
  qualityWarning,
  recordingSeconds = 0,
  canvasRef,
  onStartRecording,
  onStopRecording,
  onCancelRecording,
  onRetryRecord,
  onRetrySubmit,
  isPreviewReady = false,
  onSelectWord,
  onPlaySample,
  ttsAccent = "US",
  ttsRate = 1.0,
  isProlongedProcessing = false,
  uploadProgress = 0,
}) => {
  const [selectedWordIndex, setSelectedWordIndex] = useState<number | null>(null);
  const [feedbackExpanded, setFeedbackExpanded] = useState(false);

  // Comparative Dual Audio Player State
  const [isComparing, setIsComparing] = useState(false);
  const [comparingTrack, setComparingTrack] = useState<"native" | "learner" | null>(null);

  // Native Track State
  const nativeAudioRef = useRef<HTMLAudioElement | null>(null);
  const [nativeSrc, setNativeSrc] = useState<string | null>(null);
  const [isPlayingNative, setIsPlayingNative] = useState(false);
  const [nativeCurrentTime, setNativeCurrentTime] = useState(0);
  // Kept with the accent and clip it was read from, so a switch never shows the old length.
  const [nativeClip, setNativeClip] = useState({ key: "", seconds: 0 });
  const nativeTrackKey = `${ttsAccent}|${referenceAudioUrl ?? ""}`;
  const nativeDuration = nativeClip.key === nativeTrackKey ? nativeClip.seconds : 0;
  const [isLoadingNative, setIsLoadingNative] = useState(false);

  // Learner Track State
  const learnerAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlayingLearner, setIsPlayingLearner] = useState(false);
  const [learnerCurrentTime, setLearnerCurrentTime] = useState(0);
  const [learnerDuration, setLearnerDuration] = useState(0);

  const activeLearnerSrc = userAudioUrl || submission?.audioUrl || null;

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      if (nativeSrc && nativeSrc.startsWith("blob:")) {
        URL.revokeObjectURL(nativeSrc);
      }
    };
  }, [nativeSrc]);

  // Key focus words in the sentence for prep preview
  const keyWords = useMemo(() => {
    if (!targetText) return [];
    const tokens = targetText
      .split(/\s+/)
      .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
      .filter((w) => w.length >= 4);
    return Array.from(new Set(tokens)).slice(0, 5);
  }, [targetText]);

  // Which accent/clip the cached reference track belongs to.
  const nativeTrackKeyRef = useRef<string | null>(null);

  // The approved clip's length shows before the first play. A sample that is
  // spoken on demand is not requested just to measure it.
  useEffect(() => {
    if (!referenceAudioUrl) return;
    const probe = new Audio();
    probe.preload = "metadata";
    probe.onloadedmetadata = () => setNativeClip({ key: nativeTrackKey, seconds: probe.duration });
    probe.src = referenceAudioUrl;
    return () => {
      probe.onloadedmetadata = null;
    };
  }, [referenceAudioUrl, nativeTrackKey]);

  // Fetch or generate native TTS audio
  const getOrFetchNativeAudio = useCallback(async (): Promise<HTMLAudioElement | null> => {
    const trackKey = nativeTrackKey;
    if (nativeAudioRef.current && nativeSrc && nativeTrackKeyRef.current === trackKey) {
      return nativeAudioRef.current;
    }
    nativeAudioRef.current?.pause();
    nativeTrackKeyRef.current = trackKey;
    if (referenceAudioUrl) {
      const audio = new Audio(referenceAudioUrl);
      audio.playbackRate = Number(ttsRate);
      audio.onloadedmetadata = () => setNativeClip({ key: trackKey, seconds: audio.duration });
      audio.ontimeupdate = () => setNativeCurrentTime(audio.currentTime);
      nativeAudioRef.current = audio;
      setNativeSrc(referenceAudioUrl);
      return audio;
    }
    try {
      setIsLoadingNative(true);
      const blob = await speakingService.generateTts(targetText, ttsAccent, ttsRate);
      const objectUrl = URL.createObjectURL(blob);
      setNativeSrc(objectUrl);
      setIsLoadingNative(false);

      const audio = new Audio(objectUrl);
      nativeAudioRef.current = audio;

      audio.onloadedmetadata = () => {
        setNativeClip({ key: trackKey, seconds: audio.duration });
      };
      audio.ontimeupdate = () => {
        setNativeCurrentTime(audio.currentTime);
      };

      return audio;
    } catch (err) {
      console.error("Failed to load native reference audio:", err);
      setIsLoadingNative(false);
      return null;
    }
  }, [targetText, ttsAccent, ttsRate, nativeSrc, referenceAudioUrl, nativeTrackKey]);

  // Handle single track playback for Native audio
  const handleTogglePlayNative = async () => {
    if (isComparing) {
      stopComparativePlayback();
    }
    const audio = await getOrFetchNativeAudio();
    if (!audio) return;

    if (isPlayingNative) {
      audio.pause();
      setIsPlayingNative(false);
    } else {
      if (learnerAudioRef.current) {
        learnerAudioRef.current.pause();
        setIsPlayingLearner(false);
      }
      audio.onended = () => {
        setIsPlayingNative(false);
        setNativeCurrentTime(0);
      };
      audio.play().then(() => setIsPlayingNative(true)).catch(() => setIsPlayingNative(false));
    }
  };

  // Handle single track playback for Learner audio
  const handleTogglePlayLearner = () => {
    if (isComparing) {
      stopComparativePlayback();
    }
    const audio = learnerAudioRef.current;
    if (!audio) return;

    if (isPlayingLearner) {
      audio.pause();
      setIsPlayingLearner(false);
    } else {
      if (nativeAudioRef.current) {
        nativeAudioRef.current.pause();
        setIsPlayingNative(false);
      }
      audio.onended = () => {
        setIsPlayingLearner(false);
        setLearnerCurrentTime(0);
      };
      audio.play().then(() => setIsPlayingLearner(true)).catch(() => setIsPlayingLearner(false));
    }
  };

  // Sequential Comparative Playback: Native Audio -> Learner Audio
  const handleToggleComparativePlayback = async () => {
    if (isComparing) {
      stopComparativePlayback();
      return;
    }

    const nativeAudio = await getOrFetchNativeAudio();
    const learnerAudio = learnerAudioRef.current;

    if (!nativeAudio) return;

    setIsComparing(true);
    setComparingTrack("native");
    setIsPlayingNative(true);
    setIsPlayingLearner(false);

    nativeAudio.currentTime = 0;
    nativeAudio.onended = () => {
      setIsPlayingNative(false);
      setNativeCurrentTime(0);

      if (learnerAudio && activeLearnerSrc) {
        setComparingTrack("learner");
        setIsPlayingLearner(true);
        learnerAudio.currentTime = 0;
        learnerAudio.onended = () => {
          setIsPlayingLearner(false);
          setLearnerCurrentTime(0);
          setComparingTrack(null);
          setIsComparing(false);
        };
        learnerAudio.play().catch(() => {
          setIsPlayingLearner(false);
          setIsComparing(false);
          setComparingTrack(null);
        });
      } else {
        setIsComparing(false);
        setComparingTrack(null);
      }
    };

    nativeAudio.play().catch(() => {
      setIsComparing(false);
      setIsPlayingNative(false);
      setComparingTrack(null);
    });
  };

  const stopComparativePlayback = () => {
    if (nativeAudioRef.current) {
      nativeAudioRef.current.pause();
      setIsPlayingNative(false);
    }
    if (learnerAudioRef.current) {
      learnerAudioRef.current.pause();
      setIsPlayingLearner(false);
    }
    setIsComparing(false);
    setComparingTrack(null);
  };

  // Computed results in COMPLETED phase
  const feedback = submission?.aiFeedback;
  const overallScore = submission?.overallScore;
  const isNoSpeech =
    submission?.lastErrorCode === "NO_SPEECH" ||
    feedback?.isSilentOrNoSpeech === true;
  const displayScore = overallScore ?? 0;

  // Truthful scores from provider
  const accuracy = feedback?.accuracyScore;
  const fluency = feedback?.fluencyScore;
  const completeness = feedback?.completenessScore;
  // Free answers since 2026-11-13 carry a content grade next to pronunciation.
  const contentGraded =
    !scripted && feedback?.contentStatus === "GRADED" && Number.isFinite(feedback?.contentScore);
  const wordsList: WordAssessmentItem[] = feedback?.words || [];

  const accuracyTier = getAccuracyTier(accuracy);
  const feedbackView = selectSpeakingFeedback({
    scripted,
    feedbackStatus: submission?.feedbackStatus,
    feedback: feedback?.feedback,
    suggestions: feedback?.suggestions,
  });

  // Selected word diagnostics
  const selectedWordItem =
    selectedWordIndex !== null && wordsList[selectedWordIndex]
      ? wordsList[selectedWordIndex]
      : null;

  return (
    <div className="lg:h-full flex-1 flex flex-col justify-between space-y-3.5 rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs animate-in fade-in duration-300 lg:min-h-0 lg:overflow-y-auto">
      {/* Hidden audio element for learner recording */}
      {activeLearnerSrc && (
        <audio
          ref={learnerAudioRef}
          src={activeLearnerSrc}
          onTimeUpdate={() => {
            if (learnerAudioRef.current) {
              setLearnerCurrentTime(learnerAudioRef.current.currentTime);
            }
          }}
          onLoadedMetadata={() => {
            if (learnerAudioRef.current) {
              setLearnerDuration(learnerAudioRef.current.duration || 0);
            }
          }}
          className="hidden"
        />
      )}

      {/* 1. Header Studio Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5 shrink-0">
        <span className="text-xs sm:text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
          <Headphones size={16} className="text-amber-600 dark:text-amber-400" />
          <span>Phòng thu âm &amp; Đánh giá phát âm</span>
        </span>

        {phase === "COMPLETED" ? (
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 shadow-2xs">
            <CheckCircle2 size={13} aria-hidden="true" /> Đã hoàn thành
          </span>
        ) : phase === "RECORDING" ? (
          <span className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-black border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 shadow-2xs">
            <span className="size-2 rounded-full bg-rose-500 animate-ping" />
            <span>Đang thu âm</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shadow-2xs">
            Sẵn sàng
          </span>
        )}
      </div>

      {phase === "COMPLETED" &&
        (submission?.feedbackStatus === "PENDING" ||
          submission?.feedbackStatus === "PROCESSING") && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-300">
            Điểm đã sẵn sàng. Nhận xét chi tiết đang được hoàn thiện ở nền.
          </div>
        )}

      {/* 2. DYNAMIC COMMAND DECK (Clean, accessible BreadTrans controls) */}
      {phase === "READY" && !isPreviewReady && (
        <div className="bg-slate-50/80 dark:bg-slate-850 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center gap-3 shrink-0 shadow-2xs">
          <button
            type="button"
            onClick={onStartRecording}
            className="size-14 sm:size-16 rounded-full bg-amber-500 hover:bg-amber-600 text-white flex items-center justify-center shadow-sm hover:shadow active:scale-95 transition-all cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
            title="Bắt đầu thu âm (Phím Space / R)"
            aria-label="Bắt đầu thu âm"
          >
            <Mic size={28} />
          </button>
          <div className="text-center space-y-1">
            <p className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
              Nhấn vào Micro hoặc bấm phím <kbd className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs font-black text-slate-800 dark:text-slate-200 shadow-2xs">Space</kbd> để bắt đầu {scripted ? "đọc" : "trả lời"}
            </p>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Chuẩn hóa 16kHz mono WAV • Tự động chấm điểm và đánh giá ngay khi dừng
            </p>
          </div>
        </div>
      )}

      {phase === "RECORDING" && (
        <div className="bg-rose-50/60 dark:bg-rose-950/30 p-4 sm:p-5 rounded-2xl border border-rose-200 dark:border-rose-900/60 flex flex-col items-center justify-center gap-3 shrink-0 shadow-2xs animate-in fade-in">
          {/* Timer pill */}
          <div className="flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-slate-900 text-white font-mono font-bold text-xs shadow-xs">
            <span className="size-2 rounded-full bg-rose-500 animate-ping" />
            <span>{formatSpeakingTime(recordingSeconds)}</span>
            <span className="text-slate-600 dark:text-slate-400">/ 00:45</span>
          </div>

          {/* Live Audio Visualizer Canvas */}
          <div className="w-full max-w-sm h-12 flex items-center justify-center bg-slate-900 rounded-xl p-1 shadow-inner">
            <canvas
              ref={canvasRef}
              width={280}
              height={40}
              className="w-full h-full"
            />
          </div>

          {/* Action buttons: Stop + Cancel */}
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onStopRecording}
              className="size-14 sm:size-16 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-sm hover:shadow active:scale-95 transition-all cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 animate-pulse"
              title="Dừng ghi âm & chấm điểm (Space / R)"
              aria-label="Dừng ghi âm & chấm điểm"
            >
              <StopCircle size={28} />
            </button>

            {onCancelRecording && (
              <button
                type="button"
                onClick={onCancelRecording}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-300 bg-card dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-slate-200 dark:border-slate-700 hover:border-rose-200 dark:hover:border-rose-800 transition-all cursor-pointer shadow-2xs active:scale-95"
                title="Hủy lượt thu âm này"
              >
                <X size={14} className="text-rose-500" />
                <X size={14} strokeWidth={2.5} aria-hidden="true" />
                <span>Hủy</span>
              </button>
            )}
          </div>

          <p className="font-bold text-xs text-rose-700 text-center dark:text-rose-400">
            Đang thu âm {scripted ? "giọng đọc" : "câu trả lời"}... Bấm nút đỏ hoặc phím [Space] để dừng &amp; chấm điểm tức thì
          </p>
        </div>
      )}

      {(phase === "ENCODING" ||
        phase === "VALIDATING_AUDIO" ||
        phase === "REQUESTING_UPLOAD" ||
        phase === "UPLOADING" ||
        phase === "FINALIZING" ||
        phase === "SUBMITTING" ||
        phase === "POLLING") && (
        <div className="bg-amber-50/50 p-5 rounded-2xl border border-amber-200 flex flex-col items-center justify-center gap-3 shrink-0 shadow-2xs animate-in fade-in">
          <div className="relative mx-auto flex size-16 items-center justify-center">
            <div className="absolute inset-0 rounded-full bg-amber-400/20 animate-ping" />
            <div className="relative flex size-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 shadow-xs">
              <Loader2 className="size-7 animate-spin text-amber-700" />
            </div>
          </div>
          <div className="text-center space-y-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-amber-900 text-xs font-black uppercase tracking-wider">
              <Activity size={12} className="animate-pulse" />
              <span>
                {phase === "REQUESTING_UPLOAD"
                  ? "Khởi tạo tải lên an toàn..."
                  : phase === "UPLOADING"
                  ? `Đang tải âm thanh lên... ${uploadProgress ? `${uploadProgress}%` : ""}`
                  : phase === "FINALIZING"
                  ? "Đang xác thực bài nộp..."
                  : phase === "POLLING"
                  ? "Hệ thống đang chấm điểm bài nói..."
                  : "Đang xử lý âm thanh..."}
              </span>
            </span>
            <p className="text-xs text-slate-600 font-medium max-w-sm mx-auto">
              {isProlongedProcessing
                ? "Bài nói vẫn đang được xử lý. Bạn có thể tiếp tục chờ hoặc quay lại xem kết quả sau."
                : phase === "REQUESTING_UPLOAD"
                ? "Đang xin quyền lưu trữ audio an toàn từ máy chủ..."
                : phase === "UPLOADING"
                ? "Âm thanh đang được truyền tải trực tiếp lên bộ nhớ đám mây."
                : phase === "FINALIZING"
                ? "Máy chủ đang kiểm tra tính toàn vẹn và đưa vào hàng đợi chấm điểm."
                : phase === "POLLING"
                ? "AI đang tiến hành phân tích phát âm và chuẩn bị báo cáo..."
                : "Đang chuẩn hóa định dạng 16kHz mono WAV..."}
            </p>
            {isProlongedProcessing && phase === "POLLING" && (
              <button
                type="button"
                onClick={onRetryRecord}
                className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RotateCcw size={14} aria-hidden="true" /> Ghi âm lại
              </button>
            )}
            {phase === "UPLOADING" && uploadProgress > 0 && (
              <div className="w-48 h-1.5 bg-amber-200 rounded-full mx-auto overflow-hidden mt-2">
                <div
                  className="h-full bg-amber-600 transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {phase === "INVALID_AUDIO" && (
        <div className="bg-amber-50/80 p-4 rounded-2xl border border-amber-200 flex items-center justify-between gap-3 shrink-0 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="size-6 text-amber-600 shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-900">Âm thanh chưa đạt chuẩn</p>
              <p className="text-xs text-slate-600">{qualityWarning || "Vui lòng nói to rõ và thu lại."}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetryRecord}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer shadow-2xs shrink-0"
          >
            <RotateCcw size={13} />
            <span>Thu lại</span>
          </button>
        </div>
      )}

      {phase === "FAILED" && quotaNotice && <AiQuotaNotice quota={quotaNotice} keptWork="Bản ghi" />}

      {phase === "FAILED" && !quotaNotice && (
        <div className="bg-rose-50/80 p-4 rounded-2xl border border-rose-200 flex items-center justify-between gap-3 shrink-0 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="size-6 text-rose-600 shrink-0" />
            <div>
              <p className="text-xs font-bold text-rose-900">Đánh giá chưa thành công</p>
              <p className="text-xs text-rose-700">Có lỗi khi chấm bài. Bạn có thể thử lại với bản ghi này.</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onRetrySubmit && activeLearnerSrc && (
              <button
                type="button"
                onClick={onRetrySubmit}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer shadow-2xs"
              >
                <RefreshCw size={13} />
                <span>Thử lại</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRetryRecord}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer shadow-2xs"
            >
              <RotateCcw size={13} />
              <span>Thu mới</span>
            </button>
          </div>
        </div>
      )}

      {phase === "COMPLETED" && (
        <div className="bg-slate-50/80 dark:bg-slate-850 p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 shadow-2xs">
          <div className="flex items-center gap-3.5">
            <div
              className={`flex size-15 sm:size-16 flex-col items-center justify-center rounded-2xl border text-center shadow-inner shrink-0 ${
                isNoSpeech
                  ? "border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  : displayScore >= 8
                  ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                  : displayScore >= 6
                  ? "border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                  : "border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
              }`}
            >
              <span className="text-2xl sm:text-3xl font-black leading-none tracking-tight">
                {isNoSpeech ? "—" : displayScore.toFixed(1)}
              </span>
              <span className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 mt-0.5">
                Điểm / 10
              </span>
            </div>

            {(() => {
              const scoreMeta = getSpeakingScoreLabel(
                displayScore,
                isNoSpeech,
                scripted ? undefined : { contentStatus: feedback?.contentStatus },
              );
              return (
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 truncate">
                      {scoreMeta.title}
                    </h3>
                    {scoreMeta.isStandard && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-black bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 shadow-2xs">
                        <Award size={13} className="text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span>Đạt chuẩn</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 mt-0.5">
                    {scoreMeta.subtitle}
                  </p>
                </div>
              );
            })()}
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/60 text-amber-900 dark:text-amber-300 text-xs sm:text-sm font-extrabold shrink-0 shadow-2xs">
            <Flame size={15} className="text-amber-600 dark:text-amber-400" />
            <span>Luyện phát âm</span>
          </div>
        </div>
      )}

      {phase === "COMPLETED" && !isNoSpeech && speakingQuestNote(overallScore) && (
        <p className="-mt-2 text-sm font-medium leading-relaxed text-slate-600 dark:text-slate-400">
          {speakingQuestNote(overallScore)}
        </p>
      )}

      {/* 3. INTERACTIVE DUAL AUDIO TRACKS & SEQUENTIAL COMPARISON */}
      <div className="rounded-2xl bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 shrink-0">
                <Headphones size={16} />
              </span>
              <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
                Nghe đối chiếu mẫu và bản ghi
              </h4>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 font-medium mt-1">
              Hệ thống sẽ phát audio mẫu trước, sau đó tự động phát bản ghi của bạn.
            </p>
          </div>

          {/* [Nghe lần lượt] button */}
          <button
            type="button"
            onClick={handleToggleComparativePlayback}
            disabled={isLoadingNative}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all active:scale-95 shadow-xs cursor-pointer shrink-0 ${
              isComparing
                ? "bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-500/30 animate-pulse"
                : "bg-slate-900 hover:bg-slate-800 text-white"
            }`}
            title="Hệ thống sẽ phát audio mẫu trước, sau đó phát bản ghi của bạn."
          >
            {isComparing ? (
              <>
                <Pause size={15} />
                <span>Dừng nghe</span>
              </>
            ) : (
              <>
                <Play size={15} className="fill-white" />
                <span>Nghe lần lượt</span>
              </>
            )}
          </button>
        </div>

        {/* Comparison active notification banner */}
        {isComparing && (
          <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm font-bold flex items-center justify-between animate-in fade-in">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-amber-600 animate-ping" />
              <span>
                {comparingTrack === "native"
                  ? "Bước 1/2: Đang phát audio mẫu..."
                  : "Bước 2/2: Đang phát bản ghi của bạn..."}
              </span>
            </span>
            <span className="text-xs text-amber-800 font-extrabold uppercase">Tự động chuyển tiếp</span>
          </div>
        )}

        {/* Dual Tracks List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Track 1: Audio mẫu */}
          <div
            className={`p-3.5 sm:p-4 rounded-xl border transition-all ${
              comparingTrack === "native" || isPlayingNative
                ? "bg-blue-50/80 border-blue-300 ring-2 ring-blue-500/20 shadow-xs"
                : "bg-slate-50/70 border-slate-200/90 hover:bg-slate-50"
            }`}
          >
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2 font-black text-slate-900 dark:text-slate-100 truncate text-xs sm:text-sm">
                <Volume2 size={16} className="text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="truncate">Audio mẫu</span>
                <span className="text-xs px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 font-extrabold uppercase">
                  {ttsAccent}
                </span>
              </div>
              <span className="text-xs sm:text-sm font-mono font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-slate-700 shadow-2xs shrink-0">
                {formatAudioTime(nativeCurrentTime)} / {formatSampleDuration(nativeDuration)}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleTogglePlayNative}
                disabled={isLoadingNative}
                className="size-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer shadow-xs"
                title={isPlayingNative ? "Tạm dừng" : "Nghe mẫu"}
              >
                {isLoadingNative ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : isPlayingNative ? (
                  <Pause size={16} />
                ) : (
                  <Play size={16} className="ml-0.5 fill-white" />
                )}
              </button>

              {/* Truthful Audio Progress Bar */}
              <div className="flex-1 flex items-center h-8 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700 px-3 shadow-2xs">
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all duration-150"
                    style={{
                      width: `${nativeDuration > 0 ? Math.min(100, (nativeCurrentTime / nativeDuration) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Track 2: Bản ghi của bạn */}
          <div
            className={`p-3.5 sm:p-4 rounded-xl border transition-all ${
              comparingTrack === "learner" || isPlayingLearner
                ? "bg-amber-50/80 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 ring-2 ring-amber-500/20 shadow-xs"
                : "bg-slate-50/70 dark:bg-slate-800/60 border-slate-200/90 dark:border-slate-750 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2 font-black text-slate-900 dark:text-slate-100 truncate text-xs sm:text-sm">
                <Mic size={16} className="text-amber-700 dark:text-amber-400 shrink-0" />
                <span className="truncate">Bản ghi của bạn</span>
                <span className="text-xs px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 font-extrabold uppercase">
                  {activeLearnerSrc ? "Ghi âm" : "Chờ thu"}
                </span>
              </div>
              <span className="text-xs sm:text-sm font-mono font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-slate-700 shadow-2xs shrink-0">
                {activeLearnerSrc
                  ? `${formatAudioTime(learnerCurrentTime)} / ${formatAudioTime(learnerDuration)}`
                  : "0:00 / 0:00"}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleTogglePlayLearner}
                className={`size-10 rounded-xl bg-amber-600 hover:bg-amber-700 text-white flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer shadow-xs ${
                  activeLearnerSrc ? "" : "invisible"
                }`}
                title={activeLearnerSrc ? (isPlayingLearner ? "Tạm dừng" : "Nghe lại") : "Chưa có bản ghi"}
              >
                {isPlayingLearner ? <Pause size={16} /> : <Play size={16} className="ml-0.5 fill-white" />}
              </button>

              {/* Truthful Audio Progress Bar */}
              <div className="flex-1 flex items-center h-8 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700 px-3 shadow-2xs">
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-500 rounded-full transition-all duration-150"
                    style={{
                      width: `${learnerDuration > 0 ? Math.min(100, (learnerCurrentTime / learnerDuration) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. 4-DIMENSION METRIC DASHBOARD & RHYTHM GUIDANCE */}
      <div className="space-y-3">
        {/* Row A: 3 Provider-Backed Numeric Dimension Cards */}
        <div className={`grid grid-cols-1 gap-3 ${scripted || contentGraded ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {/* Dimension 1: Độ chính xác (Accuracy) */}
          <div className="rounded-2xl bg-white dark:bg-slate-850 p-4 border border-slate-200/90 dark:border-slate-800 flex flex-col items-center justify-between text-center shadow-xs">
            <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Độ chính xác (Accuracy)
            </span>
            <div className="my-2.5">
              {phase === "COMPLETED" && !isNoSpeech && Number.isFinite(accuracy) ? (
                <CircularGauge value={accuracy!} colorClass={accuracyTier.ring} size={68} />
              ) : (
                <div className="flex size-17 items-center justify-center rounded-full border-2 border-dashed border-slate-300 dark:border-slate-700 text-sm font-black text-slate-600 dark:text-slate-400">
                  &ge; 80%
                </div>
              )}
            </div>
            <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 truncate">
              {phase === "COMPLETED" && !isNoSpeech && Number.isFinite(accuracy)
                ? accuracy! >= 80 ? "Đạt chuẩn" : "Cần rèn luyện"
                : "Mục tiêu chuẩn"}
            </span>
          </div>

          {/* Dimension 2: Độ trôi chảy (Fluency) */}
          <div className="rounded-2xl bg-white dark:bg-slate-850 p-4 border border-slate-200/90 dark:border-slate-800 flex flex-col items-center justify-between text-center shadow-xs">
            <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Độ trôi chảy (Fluency)
            </span>
            <div className="my-2.5">
              {phase === "COMPLETED" && !isNoSpeech && Number.isFinite(fluency) ? (
                <CircularGauge value={fluency!} colorClass="text-blue-500" size={68} />
              ) : (
                <div className="flex size-17 items-center justify-center rounded-full border-2 border-dashed border-slate-300 dark:border-slate-700 text-sm font-black text-slate-600 dark:text-slate-400">
                  Tự nhiên
                </div>
              )}
            </div>
            <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 truncate">
              {phase === "COMPLETED" && !isNoSpeech && Number.isFinite(fluency)
                ? "Nhịp điệu câu"
                : "Mục tiêu lưu loát"}
            </span>
          </div>

          {/* Free answer: content of the answer (owner 2026-11-13) */}
          {contentGraded && (
            <div className="rounded-2xl bg-white dark:bg-slate-850 p-4 border border-slate-200/90 dark:border-slate-800 flex flex-col items-center justify-between text-center shadow-xs">
              <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Nội dung
              </span>
              <div className="my-2.5 flex size-17 flex-col items-center justify-center">
                <span
                  className={`text-3xl font-black tabular-nums leading-none ${
                    feedback!.contentRelevance === "OFF_TOPIC"
                      ? "text-rose-700 dark:text-rose-400"
                      : feedback!.contentRelevance === "PARTIAL"
                        ? "text-amber-700 dark:text-amber-400"
                        : "text-emerald-700 dark:text-emerald-400"
                  }`}
                >
                  {feedback!.contentScore}
                </span>
                <span className="mt-0.5 text-xs font-bold text-slate-600 dark:text-slate-400">/ 10</span>
              </div>
              <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 truncate">
                {contentRelevanceLabel(feedback!.contentRelevance)}
              </span>
            </div>
          )}

          {/* Dimension 3: Độ hoàn thiện (Completeness) */}
          {scripted && (
          <div className="rounded-2xl bg-white dark:bg-slate-850 p-4 border border-slate-200/90 dark:border-slate-800 flex flex-col items-center justify-between text-center shadow-xs">
            <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Độ hoàn thiện (Completeness)
            </span>
            <div className="my-2.5">
              {phase === "COMPLETED" && !isNoSpeech && Number.isFinite(completeness) ? (
                <CircularGauge value={completeness!} colorClass="text-amber-700 dark:text-amber-400" size={68} />
              ) : (
                <div className="flex size-17 items-center justify-center rounded-full border-2 border-dashed border-slate-300 dark:border-slate-700 text-sm font-black text-slate-600 dark:text-slate-400">
                  100%
                </div>
              )}
            </div>
            <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 truncate">
              {phase === "COMPLETED" && !isNoSpeech && Number.isFinite(completeness)
                ? "Đủ các từ trong câu"
                : "Đọc đủ từng từ"}
            </span>
          </div>
          )}
        </div>

        {contentGraded && feedback!.contentComment && (
          <div
            className={`rounded-2xl border p-4 sm:p-4.5 ${
              feedback!.contentRelevance === "OFF_TOPIC"
                ? "border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30"
                : "border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900"
            }`}
          >
            <p className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
              Nhận xét nội dung
              {typeof feedback!.pronunciationScore === "number" && (
                <span className="ml-2 font-semibold text-slate-600 dark:text-slate-400">
                  Phát âm {feedback!.pronunciationScore.toFixed(1)} · Nội dung {feedback!.contentScore}/10
                </span>
              )}
            </p>
            <p className="mt-1.5 text-sm sm:text-base font-medium leading-relaxed text-slate-800 dark:text-slate-200">
              {feedback!.contentComment}
            </p>
            {feedback!.contentErrors && feedback!.contentErrors.length > 0 && (
              <>
                <h3 className="mt-3 text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
                  Lỗi trong câu bạn nói
                </h3>
                <ul className="mt-1 space-y-2">
                  {feedback!.contentErrors.map((error) => (
                    <li key={error.original} className="text-sm sm:text-base text-slate-800 dark:text-slate-200">
                      <span className="line-through decoration-rose-500">{error.original}</span>{" "}
                      → <strong className="text-emerald-800 dark:text-emerald-300">{error.corrected}</strong>
                      <span className="block text-slate-600 dark:text-slate-400">{error.explanation}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}

        {/* Row B: Dedicated Rhythm Guidance Card (Full width, clear legible typography) */}
        {scripted && (
        <div className="bg-amber-50/90 dark:bg-amber-950/40 rounded-2xl border border-amber-200/90 dark:border-amber-900/60 p-4 sm:p-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-xs">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="size-11 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <BookOpen size={20} />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-950 dark:text-amber-300">
                  Gợi ý về nhịp điệu &amp; ngữ điệu
                </span>
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-300">
                  Hướng dẫn phát âm tự nhiên
                </span>
              </div>
              <p className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-200 leading-relaxed">
                {RHYTHM_GUIDANCE_TEXT}
              </p>
            </div>
          </div>

        </div>
        )}
      </div>

      {/* 4b. Written feedback: detailed wording when available, then suggestions */}
      {phase === "COMPLETED" &&
        !isNoSpeech &&
        (feedbackView.paragraph ||
          feedbackView.suggestions.length > 0 ||
          feedbackView.enrichmentFailed) && (
          <div className="space-y-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xs">
            {feedbackView.paragraph && (
              <div>
                <div className="flex items-center gap-2 text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
                  <MessageSquareText size={17} className="text-amber-700 dark:text-amber-400" aria-hidden="true" />
                  <span>{feedbackView.paragraph.title}</span>
                </div>
                <p
                  className={`mt-1.5 text-sm sm:text-base font-medium leading-relaxed text-slate-800 dark:text-slate-200 ${
                    feedbackView.paragraph.collapsible && !feedbackExpanded ? "line-clamp-4" : ""
                  }`}
                >
                  {feedbackView.paragraph.text}
                </p>
                {feedbackView.paragraph.collapsible && (
                  <button
                    type="button"
                    onClick={() => setFeedbackExpanded((open) => !open)}
                    aria-expanded={feedbackExpanded}
                    className="mt-1 text-sm font-bold text-amber-800 hover:underline dark:text-amber-300"
                  >
                    {feedbackExpanded ? "Thu gọn" : "Xem toàn bộ nhận xét"}
                  </button>
                )}
              </div>
            )}
            {feedbackView.enrichmentFailed && !feedbackView.paragraph && (
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Chưa tạo được nhận xét chi tiết lúc này. Điểm và các chỉ số ở trên vẫn là kết quả chấm chính thức.
              </p>
            )}
            {feedbackView.suggestions.length > 0 && (
              <div>
                <div className="flex items-center gap-2 text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
                  <Activity size={16} className="text-amber-700 dark:text-amber-400" aria-hidden="true" />
                  <span>{contentGraded ? "Gợi ý cải thiện" : "Gợi ý cải thiện phát âm"}</span>
                </div>
                <ul className="mt-1.5 space-y-1.5 text-slate-800 dark:text-slate-200 text-sm sm:text-base font-medium pl-5 list-disc leading-relaxed">
                  {feedbackView.suggestions.map((suggestion) => (
                    <li key={suggestion}>{suggestion}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

      {/* 5. BOTTOM DIAGNOSTIC DECK: Word-Level Assessment. A free answer has none: what the system heard is drawn under the question (HeardSentenceCard). */}
      {phase === "COMPLETED" && !isNoSpeech && scripted ? (
        <div className="space-y-3 rounded-2xl bg-slate-50/80 dark:bg-slate-850 p-4 sm:p-5 border border-slate-200/90 dark:border-slate-800 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <span className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Activity size={18} className="text-amber-700 dark:text-amber-400" />
              <span>Đánh giá theo từng từ</span>
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400">
              Nhấp vào từ để xem chi tiết và tra từ điển
            </span>
          </div>

          {/* Word-level diagnostic badges */}
          {wordsList && wordsList.length > 0 ? (
            <div className="flex flex-wrap gap-2 py-1">
              {wordsList.map((item, idx) => {
                const isSelected = selectedWordIndex === idx;
                const isOmitted = item.errorType === "Omission" || item.errorType === "Unspoken";
                const isCorrect = !isOmitted && (item.accuracyScore ?? 0) >= 80 && item.errorType === "None";
                const isMispronounced = !isOmitted && !isCorrect && item.errorType === "Mispronunciation";

                let tokenStyle = "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600";
                if (isCorrect) {
                  tokenStyle = "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/80";
                } else if (isMispronounced) {
                  tokenStyle = "bg-amber-50 dark:bg-amber-950/50 text-amber-950 dark:text-amber-300 border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-950/80";
                } else if (isOmitted) {
                  tokenStyle = "bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800 line-through opacity-80";
                } else {
                  tokenStyle = "bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300 border-red-300 dark:border-red-800 underline decoration-red-400";
                }

                if (isSelected) {
                  tokenStyle += " ring-2 ring-amber-500 shadow-xs";
                }

                return (
                  <button
                    key={`${item.word}-${idx}`}
                    type="button"
                    onClick={() => setSelectedWordIndex(isSelected ? null : idx)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-black border transition-all cursor-pointer active:scale-95 ${tokenStyle}`}
                    title={`Điểm chính xác: ${item.accuracyScore ?? "—"}% • Lỗi: ${item.errorType}`}
                  >
                    <span>{item.word}</span>
                    {Number.isFinite(item.accuracyScore) && (
                      <span className="text-xs font-mono font-black opacity-90">
                        {item.accuracyScore}%
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-slate-600 italic dark:text-slate-400">Chưa có dữ liệu từ ngữ.</p>
          )}

          {/* Word Inspector Card (Activated when learner clicks any word token) */}
          {selectedWordItem && (() => {
            const details = getWordDiagnosticDetails(selectedWordItem);
            return (
              <div className="mt-3 p-4 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/60 shadow-xs space-y-3 animate-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span className="font-black text-lg sm:text-xl text-slate-900 dark:text-slate-100">
                      {selectedWordItem.word}
                    </span>
                    <span
                      className={`px-3 py-1 rounded-lg text-xs sm:text-sm font-black border ${details.statusClass}`}
                    >
                      {details.statusBadge}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {onPlaySample && (
                      <button
                        type="button"
                        onClick={() => onPlaySample(selectedWordItem.word)}
                        className="size-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                        title={`Nghe phát âm chuẩn: ${selectedWordItem.word}`}
                      >
                        <Volume2 size={16} />
                      </button>
                    )}
                    {onSelectWord && (
                      <button
                        type="button"
                        onClick={() => onSelectWord(selectedWordItem.word)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-bold hover:bg-slate-800 transition-colors cursor-pointer shadow-2xs"
                        title="Mở từ điển tra IPA và nghĩa"
                      >
                        <BookOpen size={14} />
                        <span>Tra từ</span>
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-sm sm:text-base text-slate-800 dark:text-slate-200 font-semibold leading-relaxed">
                  {details.explanation}
                </p>

                {selectedWordItem.phonemes && selectedWordItem.phonemes.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400">
                      Điểm từng âm theo thứ tự đọc
                    </p>
                    <ul className="flex flex-wrap gap-1.5">
                      {selectedWordItem.phonemes.map((phoneme, i) => (
                        <li
                          key={`${phoneme.sound}-${i}`}
                          className={`rounded-md px-2 py-1 text-sm font-bold ${getAccuracyTier(phoneme.score).badge}`}
                        >
                          /{phoneme.sound}/ <span className="font-mono">{phoneme.score}%</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })()}

        </div>
      ) : scripted ? (
        /* READY / RECORDING Phase: Key words for pronunciation practice */
        <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-850 p-3 border border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Target size={13} className="text-amber-600 dark:text-amber-400" />
              <span>Trọng tâm phát âm trong câu này</span>
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">Nhấp để nghe âm mẫu</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {keyWords.map((word) => (
              <button
                key={word}
                type="button"
                onClick={() => {
                  if (onPlaySample) onPlaySample(word);
                  if (onSelectWord) onSelectWord(word);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-300 dark:hover:border-amber-500 hover:bg-amber-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 transition-all shadow-2xs cursor-pointer active:scale-95"
                title={`Nghe phát âm từ "${word}"`}
              >
                <Volume2 size={12} className="text-amber-600 dark:text-amber-400" />
                <span>{word}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};
