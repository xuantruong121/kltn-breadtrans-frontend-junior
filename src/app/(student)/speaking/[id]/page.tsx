"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/authStore";
import { useSocket } from "@/lib/providers/SocketProvider";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  ChevronDown,
  Gauge,
  HelpCircle,
  Loader2,
  Mic,
  RotateCcw,
  Square,
  Star,
  StickyNote,
  StopCircle,
  Target,
  Quote,
  Volume2,
  VolumeX,
  X,
  Info,
} from "lucide-react";
import {
  speakingService,
  SpeakingSubmissionDetail,
  SpeakingSubmissionSummary,
  WordAssessmentItem,
} from "@/lib/api/services/speaking.service";
import {
  SpeakingAttemptPhase,
  generateSpeakingIdempotencyKey,
  encodeWAV,
  validateWavBinary,
  formatSpeakingTime,
  shouldHandleSpeakingShortcut,
  getNextExerciseId,
  getPreviousExerciseId,
  weakWordsOf,
} from "@/lib/speaking/speakingPracticeLogic";
import { getSpeakingFailureMessage } from "@/lib/speaking/speakingRecoveryLogic";
import { speakingPollStep } from "@/lib/speaking/speakingPollLogic";
import { resampleTo16kHz } from "@/lib/speaking/resampleAudio";
import { SPEAKING_MIC_CONSTRAINTS } from "@/lib/speaking/micConstraints";
import {
  assessRecording,
  BLOCKED_TEXT,
  chunkLevelDb,
  LIVE_HINT_TEXT,
  liveHint as pickLiveHint,
  measureSamples,
  NOTE_TEXT,
  savedRecordingNotes,
  type LiveHint,
} from "@/lib/speaking/recordingQuality";
import {
  createWorkletFlushController,
  isAudioWorkletSupported,
  validateChunkSequence,
  mergeAudioChunks,
  type WorkletFlushController,
} from "@/lib/speaking/speakingAudioWorkletLogic";
import { WordDictionaryPopup } from "@/components/speaking/WordDictionaryPopup";
import { PronunciationReportCard } from "@/components/speaking/PronunciationReportCard";
import { HeardSentenceCard } from "@/components/speaking/HeardSentenceCard";
import { AttemptComparisonPanel } from "@/components/speaking/AttemptComparisonPanel";
import { wordsForIpa } from "@/lib/speaking/heardSentence";
import { PracticeLoadingScreen } from "@/components/practice/PracticeLoadingScreen";
import { PracticeExitConfirmDialog } from "@/components/practice/PracticeExitConfirmDialog";
import { PracticeHeader } from "@/components/practice/PracticeHeader";
import { PracticeShell } from "@/components/practice/PracticeShell";
import {
  findPreviousCompletedAttempt,
  resolveSpeakingMode,
} from "@/lib/speaking/speakingExperienceLogic";
import { trackLine } from "@/lib/speaking/trackChips";
import { usePracticeExitGuard } from "@/hooks/usePracticeExitGuard";
import { ReportIssueButton } from "@/components/issue-report";
import { classifyPracticeLoadError } from "@/lib/practice/practiceLoadErrorLogic";
import toast from "react-hot-toast";
import { getApiErrorMessage } from "@/lib/utils/apiError";
import { PlanLockedScreen } from "@/components/practice/PlanLockedScreen";
import { LevelLockedScreen } from "@/components/practice/LevelLockDialog";
import { dependsOnLevel } from "@/lib/learning-path/levelLock";
import { speakingSetDisplayTitle, withoutLevelTag } from "@/lib/catalog/displayTitles";
import { aiQuotaExhausted, type AiQuotaExhausted } from "@/modules/subscription/aiQuota";
import {
  IS_WORD_REGEX,
  normalizeWordForMatching,
  WORD_TOKEN_REGEX,
} from "@/lib/speaking/speakingWordMatching";

/**
 * Resamples raw audio data to exactly 16,000 Hz using native OfflineAudioContext.
 * Throws if resampling fails so caller can safely reject and never produce fake 16kHz headers.
 */
const TTS_SPEED_OPTIONS = [
  {
    value: 0.5,
    label: "0.5x",
    title: "0.5x - Rất chậm: Nghe rõ từng từ & phát âm",
  },
  {
    value: 0.75,
    label: "0.75x",
    title: "0.75x - Chậm: Luyện nối âm & ngữ điệu câu",
  },
  {
    value: 1.0,
    label: "1.0x",
    title: "1.0x - Chuẩn: Tốc độ đàm thoại & chuẩn thi TOEIC",
  },
  {
    value: 1.25,
    label: "1.25x",
    title: "1.25x - Nhanh: Thử thách phản xạ nghe",
  },
  { value: 1.5, label: "1.5x", title: "1.5x - Rất nhanh: Tốc độ nâng cao" },
] as const;

export default function SpeakingExerciseDetailPage() {
  const { id } = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const exerciseId = Number(id);
  const practiceSetKey = searchParams.get("set");
  // A string, not the searchParams object: Next hands out a new object on a
  // re-render with the same address, which re-ran the recovery below and put the
  // finished result back after the learner chose to record again.
  const urlSubmissionId = searchParams.get("submissionId");
  const exitHref = "/speaking";
  const queryClient = useQueryClient();

  // Explicit Attempt State Machine
  const [phase, setPhase] = useState<SpeakingAttemptPhase>("READY");
  // Out of AI gradings for today (owner 2026-11-13): a notice, not a red error.
  // Keyed by exercise so it goes away when the learner moves on.
  const [quotaNotice, setQuotaNotice] = useState<{ exerciseId: number; quota: AiQuotaExhausted } | null>(null);
  const [micStatus, setMicStatus] = useState<
    "UNKNOWN" | "READY" | "DENIED" | "MISSING"
  >("UNKNOWN");
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  // Per-task limit from the server timing contract (kept in a ref for the
  // recording timer callback).
  const maxRecordingSecondsRef = useRef(45);

  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [qualityWarning, setQualityWarning] = useState<string | null>(null);
  const [liveHintId, setLiveHintId] = useState<LiveHint | null>(null);
  /** ~100 ms input levels (dBFS) of the recording in progress, newest last. */
  const liveLevelsRef = useRef<number[]>([]);
  const liveCursorRef = useRef(0);
  const [isProlongedProcessing, setIsProlongedProcessing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // In-flight & Idempotency Guards
  const stopInFlightRef = useRef(false);
  const submissionInFlightRef = useRef(false);
  const uploadAbortControllerRef = useRef<AbortController | null>(null);
  const attemptIdempotencyKeyRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  const currentSubmissionIdRef = useRef<number | null>(null);
  const pollingStartTimeRef = useRef<number>(0);
  const scoreVisibilityStartRef = useRef<number | null>(null);
  const { socket } = useSocket();

  // Audio recording hardware nodes
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recordedSamplesRef = useRef<Float32Array[]>([]);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const workletFlushControllerRef = useRef<WorkletFlushController | null>(null);
  const lastChunkSequenceRef = useRef<number | null>(null);
  const inputSampleRateRef = useRef<number>(44100);

  // TTS State
  const [isPlayingTTS, setIsPlayingTTS] = useState(false);
  const [ttsRate, setTtsRate] = useState<number>(1.0);
  const [ttsAccent, setTtsAccent] = useState<"US" | "UK">("US");
  const referenceAudioRef = useRef<HTMLAudioElement | null>(null);

  // Dictionary Popup State
  const [selectedWordForLookup, setSelectedWordForLookup] = useState<
    string | null
  >(null);

  // Submission & Polling State
  const [currentSubmission, setCurrentSubmission] =
    useState<SpeakingSubmissionDetail | null>(null);
  const pollingTimerRef = useRef<NodeJS.Timeout | null>(null);
  // A completed submission can arrive through WebSocket and polling (and can
  // be polled again while post-processing feedback is still pending). Keep
  // the user-facing completion toast idempotent per submission.
  const completionToastShownRef = useRef<Set<number>>(new Set());

  // Utilities State
  const [isBilingual, setIsBilingual] = useState(true);
  const [isSaved, setIsSaved] = useState(() => {
    if (typeof window === "undefined" || !exerciseId) return false;
    try {
      const stored = JSON.parse(
        localStorage.getItem(`breadtrans:speaking-utilities:${exerciseId}`) ??
          "{}",
      );
      return Boolean(stored.isSaved);
    } catch {
      return false;
    }
  });
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showNotesModal, setShowNotesModal] = useState(false);
  const [showTipsDrawer, setShowTipsDrawer] = useState(false);
  const [notes, setNotes] = useState(() => {
    if (typeof window === "undefined" || !exerciseId) return "";
    try {
      const stored = JSON.parse(
        localStorage.getItem(`breadtrans:speaking-utilities:${exerciseId}`) ??
          "{}",
      );
      return typeof stored.notes === "string" ? stored.notes : "";
    } catch {
      return "";
    }
  });
  const [soundMuted, setSoundMuted] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [loadedUtilityId, setLoadedUtilityId] = useState<number | null>(null);

  const shortcutsRef = useRef<HTMLDivElement | null>(null);

  const showToast = (message: string, duration = 3000) => {
    setToastMessage(message);
    window.setTimeout(() => {
      if (isMountedRef.current) setToastMessage(null);
    }, duration);
  };

  // Persistent notes & saved exercise state
  useEffect(() => {
    if (!exerciseId || typeof window === "undefined") return;
    let active = true;

    queueMicrotask(() => {
      if (!active) return;
      try {
        const stored = JSON.parse(
          localStorage.getItem(`breadtrans:speaking-utilities:${exerciseId}`) ??
            "{}",
        );
        setNotes(typeof stored.notes === "string" ? stored.notes : "");
        setIsSaved(Boolean(stored.isSaved));
      } catch {
        setNotes("");
        setIsSaved(false);
      }
      setLoadedUtilityId(exerciseId);
    });

    return () => {
      active = false;
    };
  }, [exerciseId]);

  useEffect(() => {
    if (!exerciseId || loadedUtilityId !== exerciseId) return;

    localStorage.setItem(
      `breadtrans:speaking-utilities:${exerciseId}`,
      JSON.stringify({ notes, isSaved }),
    );
  }, [exerciseId, isSaved, loadedUtilityId, notes]);

  // Dismiss popovers on outside click
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (
        shortcutsRef.current &&
        !shortcutsRef.current.contains(e.target as Node)
      ) {
        setShowShortcuts(false);
      }
    };
    document.addEventListener("mousedown", handleDocumentClick);
    return () => document.removeEventListener("mousedown", handleDocumentClick);
  }, []);

  const {
    data: exercise,
    isLoading,
    error: exerciseError,
    refetch: refetchExercise,
  } = useQuery({
    queryKey: ["speaking-exercise", exerciseId],
    queryFn: () => speakingService.getExerciseById(exerciseId),
    enabled: !!exerciseId,
  });

  const responseSeconds = exercise?.timing?.responseSeconds ?? 45;
  useEffect(() => {
    maxRecordingSecondsRef.current = responseSeconds;
  }, [responseSeconds]);
  // UK plays the British twin when the exercise has one, otherwise the US clip.
  const referenceAudioUrl =
    (ttsAccent === "UK" ? exercise?.audioUrlUk : null) ?? exercise?.audioUrl ?? null;

  const { data: allExercises } = useQuery({
    queryKey: ["speaking-exercises"],
    queryFn: () => speakingService.getExercises(),
    staleTime: 60_000,
  });

  const { data: mySubmissions } = useQuery<SpeakingSubmissionSummary[]>({
    queryKey: ["speaking-submissions-summary"],
    queryFn: speakingService.getMySubmissions,
    staleTime: 30_000,
  });

  const practiceSetExercises = useMemo(() => {
    if (!allExercises || !practiceSetKey) return [];
    return allExercises
      .filter((item) => item.practiceSet?.key === practiceSetKey)
      .sort(
        (a, b) =>
          (a.order ?? a.practiceSet?.position ?? Number.MAX_SAFE_INTEGER) -
            (b.order ?? b.practiceSet?.position ?? Number.MAX_SAFE_INTEGER) ||
          a.id - b.id,
      );
  }, [allExercises, practiceSetKey]);

  const orderedExercises = useMemo(
    () =>
      practiceSetKey && practiceSetExercises.length > 0
        ? practiceSetExercises
        : (allExercises ?? []),
    [allExercises, practiceSetExercises, practiceSetKey],
  );

  const activeCatalogExercise = useMemo(
    () => allExercises?.find((item) => item.id === exerciseId),
    [allExercises, exerciseId],
  );
  const activePracticeSet = activeCatalogExercise?.practiceSet;
  const speakingMode = useMemo(
    () =>
      resolveSpeakingMode(
        exercise ?? activeCatalogExercise ?? { title: "" },
      ),
    [exercise, activeCatalogExercise],
  );
  const currentPracticeSetPosition = activePracticeSet
    ? (exercise?.order ??
      practiceSetExercises.findIndex((item) => item.id === exerciseId) + 1)
    : 0;

  // Same order as "Câu tiếp theo": the practice set, or the catalog.
  const previousExerciseId = useMemo(
    () => getPreviousExerciseId(exerciseId, orderedExercises),
    [exerciseId, orderedExercises],
  );

  const isNextAvailable = useMemo(() => {
    if (!orderedExercises.length || !exerciseId) return false;
    return Boolean(getNextExerciseId(exerciseId, orderedExercises));
  }, [orderedExercises, exerciseId]);

  const [minLaunchReady, setMinLaunchReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setMinLaunchReady(true), 350);
    return () => clearTimeout(timer);
  }, []);

  const isCompleted = phase === "COMPLETED";
  const previousAttempt = useMemo(
    () =>
      findPreviousCompletedAttempt(
        mySubmissions,
        exerciseId,
        currentSubmission?.id,
      ),
    [mySubmissions, exerciseId, currentSubmission?.id],
  );
  // A second try on the same page must be compared with the first one.
  useEffect(() => {
    if (isCompleted && currentSubmission?.id)
      queryClient.invalidateQueries({ queryKey: ["speaking-submissions-summary"] });
  }, [isCompleted, currentSubmission?.id, queryClient]);
  const isScriptedExercise = ["READ_ALOUD", "PRONUNCIATION_DRILL"].includes(
    String(exercise?.taskType ?? "READ_ALOUD"),
  );
  const { data: previousDetail } = useQuery({
    queryKey: ["speaking-submission", previousAttempt?.id],
    queryFn: () => speakingService.getSubmission(previousAttempt!.id),
    // A read-aloud exercise also needs it before the result: the words the
    // learner missed last time stay on the sentence while they try again.
    enabled: (isCompleted || isScriptedExercise) && Boolean(previousAttempt?.id),
  });
  // Words missed in the try before this one, kept when the learner records
  // again (handleRetryRecord clears the graded result) and fetched when a
  // finished exercise is opened afresh.
  const [retryFocus, setRetryFocus] = useState<{ exerciseId: number; words: string[] }>({
    exerciseId: 0,
    words: [],
  });
  const previousWeakWords = useMemo(
    () =>
      isScriptedExercise && previousDetail?.id === previousAttempt?.id
        ? weakWordsOf(previousDetail?.aiFeedback?.words).map((w) => w.word)
        : [],
    [isScriptedExercise, previousDetail, previousAttempt?.id],
  );
  const focusWords = useMemo(() => {
    const retried = retryFocus.exerciseId === exerciseId ? retryFocus.words : [];
    const list = retried.length ? retried : previousWeakWords;
    return [...new Set(list.map((w) => normalizeWordForMatching(w)))].filter(Boolean);
  }, [retryFocus, exerciseId, previousWeakWords]);
  const isPictureTask =
    speakingMode.id === "DESCRIBE" && Boolean(exercise?.imageUrl);
  const resultHasSpeech =
    isCompleted &&
    !currentSubmission?.aiFeedback?.isSilentOrNoSpeech &&
    currentSubmission?.lastErrorCode !== "NO_SPEECH";
  // How many words of the graded read-aloud sentence missed the pass mark: the
  // retry button names them instead of only offering to record again.
  const missedCount =
    isScriptedExercise && resultHasSpeech
      ? weakWordsOf(currentSubmission?.aiFeedback?.words).length
      : 0;
  // IPA appears only once the result does (owner 2026-12-07): it is asked for
  // then, never while the learner is still reading or recording.
  const ipaWords = useMemo(
    () =>
      resultHasSpeech
        ? wordsForIpa(
            isScriptedExercise
              ? [exercise?.targetText]
              : [
                  currentSubmission?.aiFeedback?.transcript,
                  currentSubmission?.aiFeedback?.correctedSentence,
                ],
          )
        : [],
    [
      resultHasSpeech,
      isScriptedExercise,
      exercise?.targetText,
      currentSubmission?.aiFeedback?.transcript,
      currentSubmission?.aiFeedback?.correctedSentence,
    ],
  );
  const { data: wordIpa } = useQuery({
    queryKey: ["speaking-word-ipa", ipaWords.join(",")],
    queryFn: () => speakingService.getWordIpa(ipaWords),
    enabled: ipaWords.length > 0,
    staleTime: Infinity,
    retry: false,
  });
  const shouldConfirmExit = !isCompleted;
  const isStage1 = phase === "READY" || phase === "RECORDING";
  const isAnalyzing =
    phase === "ENCODING" ||
    phase === "VALIDATING_AUDIO" ||
    phase === "REQUESTING_UPLOAD" ||
    phase === "UPLOADING" ||
    phase === "FINALIZING" ||
    phase === "SUBMITTING" ||
    phase === "POLLING";

  /**
   * Immediately stops all microphone tracks, disconnects nodes,
   * closes audio context, and turns off the browser's red recording indicator.
   */
  const releaseMediaStream = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (workletNodeRef.current) {
      try {
        workletNodeRef.current.onprocessorerror = null;
        workletNodeRef.current.port.onmessage = null;
        workletNodeRef.current.disconnect();
      } catch {}
      workletNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach((track) => {
          track.stop();
        });
      } catch {}
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close().catch(() => {});
      } catch {}
      audioContextRef.current = null;
    }
    workletFlushControllerRef.current?.cancel();
    workletFlushControllerRef.current = null;
    lastChunkSequenceRef.current = null;
  }, []);

  const { confirmExit, exitDialogProps } = usePracticeExitGuard({
    shouldConfirmExit,
    defaultFallbackUrl: "/speaking",
    // Nothing to lose before the exercise loads, and a lock screen's links must work.
    enabled: !!exerciseId && Boolean(exercise),
    onConfirmExit: () => {
      releaseMediaStream();
    },
  });

  // Track mounted state and cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (pollingTimerRef.current) clearTimeout(pollingTimerRef.current);
      releaseMediaStream();
      referenceAudioRef.current?.pause();
      referenceAudioRef.current = null;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [audioUrl, releaseMediaStream]);

  /**
   * Live Audio Visualizer using AnalyserNode with speaker isolation.
   * Renders real-time frequency data into canvas while recording.
   */
  const startWaveformVisualizer = useCallback(() => {
    const analyser = analyserRef.current;
    const canvas = canvasRef.current;
    if (!analyser || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const draw = () => {
      if (!isMountedRef.current || phase !== "RECORDING") return;

      animFrameRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);

      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      if (prefersReducedMotion) {
        ctx.fillStyle = "#f59e0b";
        ctx.fillRect(0, height / 2 - 2, width, 4);
        return;
      }

      const barCount = 28;
      const barWidth = (width / barCount) * 0.65;
      const gap = (width / barCount) * 0.35;

      for (let i = 0; i < barCount; i++) {
        const dataIndex = Math.floor((i / barCount) * bufferLength * 0.6);
        const value = dataArray[dataIndex] || 0;
        const percent = value / 255;
        const barHeight = Math.max(4, percent * (height * 0.85));

        const x = i * (barWidth + gap) + gap / 2;
        const y = (height - barHeight) / 2;

        // Gradient from amber-500 to rose-500 for lively visual feedback
        const grad = ctx.createLinearGradient(0, y, 0, y + barHeight);
        grad.addColorStop(0, "#f59e0b");
        grad.addColorStop(1, "#f43f5e");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 3);
        ctx.fill();
      }
    };

    draw();
  }, [phase]);

  /**
   * Starts microphone recording with hardware constraints,
   * ZERO speaker loopback, and mono audio capture.
   */
  const startRecording = useCallback(async () => {
    if (phase !== "READY") return;

    if (!isAudioWorkletSupported()) {
      toast.error(
        "Trình duyệt hiện tại chưa hỗ trợ chế độ ghi âm ổn định. Vui lòng dùng Chrome, Edge, Firefox hoặc Safari phiên bản mới.",
        { duration: 5000 },
      );
      return;
    }

    try {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioBlob(null);
      setAudioUrl(null);
      setQualityWarning(null);
      setRecordingSeconds(0);
      recordedSamplesRef.current = [];
      liveLevelsRef.current = [];
      liveCursorRef.current = 0;
      setLiveHintId(null);
      lastChunkSequenceRef.current = null;
      stopInFlightRef.current = false;
      submissionInFlightRef.current = false;

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: SPEAKING_MIC_CONSTRAINTS,
      });
      setMicStatus("READY");
      mediaStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;
      inputSampleRateRef.current = audioCtx.sampleRate || 44100;

      await audioCtx.audioWorklet.addModule(
        "/worklets/breadtrans-recorder-processor.js",
      );

      const source = audioCtx.createMediaStreamSource(stream);

      // AnalyserNode for visualizer only (NOT connected to destination)
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.8;
      analyserRef.current = analyser;
      source.connect(analyser);

      // AudioWorkletNode for off-main-thread PCM chunk extraction
      const workletNode = new AudioWorkletNode(
        audioCtx,
        "breadtrans-recorder-processor",
      );
      workletNodeRef.current = workletNode;
      const flushController = createWorkletFlushController(workletNode);
      workletFlushControllerRef.current = flushController;

      workletNode.onprocessorerror = () => {
        if (
          !isMountedRef.current ||
          workletNodeRef.current !== workletNode ||
          stopInFlightRef.current
        ) {
          return;
        }

        setQualityWarning(
          "Bộ ghi âm gặp lỗi ngoài dự kiến. Bản ghi chưa được gửi; vui lòng thu lại.",
        );
        stopInFlightRef.current = true;
        submissionInFlightRef.current = false;
        releaseMediaStream();
        stopInFlightRef.current = false;
        setPhase("INVALID_AUDIO");
      };

      workletNode.port.onmessage = (e: MessageEvent) => {
        const data = e.data;
        if (!data) return;

        if (data.type === "audio") {
          const chunk = new Float32Array(data.samples);
          recordedSamplesRef.current.push(chunk);

          const seqResult = validateChunkSequence(
            lastChunkSequenceRef.current,
            data.sequence,
          );
          if (!seqResult.valid) {
            console.warn(
              `[AudioWorklet] Sequence discontinuity detected: expected ${seqResult.expected}, got ${data.sequence} (gap: ${seqResult.gap})`,
            );
          }
          lastChunkSequenceRef.current = data.sequence;
        } else if (data.type === "flushed") {
          flushController.onFlushedMessage();
        }
      };

      // Connect to a Zero-Gain node to strictly avoid microphone audio loopback into speakers!
      const zeroGain = audioCtx.createGain();
      zeroGain.gain.value = 0.0;

      source.connect(workletNode);
      workletNode.connect(zeroGain);
      zeroGain.connect(audioCtx.destination);

      setPhase("RECORDING");
    } catch (err) {
      console.error("Error accessing microphone or loading AudioWorklet:", err);
      releaseMediaStream();
      recordedSamplesRef.current = [];
      stopInFlightRef.current = false;
      toast.error(
        err instanceof DOMException && err.name === "NotFoundError"
          ? "Không tìm thấy micro. Hãy kết nối micro rồi thử lại."
          : "Chưa cấp quyền micro hoặc không thể khởi tạo bộ ghi âm. Hãy kiểm tra quyền micro trong trình duyệt.",
      );
      setMicStatus(
        err instanceof DOMException && err.name === "NotFoundError"
          ? "MISSING"
          : "DENIED",
      );
      setPhase("READY");
    }
  }, [audioUrl, phase, releaseMediaStream]);

  // WebSocket Completion / Failure Listener for real-time reactive feedback
  useEffect(() => {
    if (!socket) return;

    const handleCompleted = async (payload: {
      submissionId: number;
      traceId?: string;
    }) => {
      if (
        currentSubmissionIdRef.current &&
        payload.submissionId === currentSubmissionIdRef.current
      ) {
        if (pollingTimerRef.current) {
          clearTimeout(pollingTimerRef.current);
          pollingTimerRef.current = null;
        }

        try {
          const sub = await speakingService.getSubmission(payload.submissionId);
          if (!isMountedRef.current) return;

          setCurrentSubmission(sub);

          if (sub.status === "COMPLETED") {
            if (scoreVisibilityStartRef.current !== null) {
              console.info("[LATENCY_INSTRUMENTATION]", {
                tag: "speaking_latency_metrics",
                submissionId: payload.submissionId,
                scoreVisibleMs: Date.now() - scoreVisibilityStartRef.current,
              });
              scoreVisibilityStartRef.current = null;
            }
            setPhase("COMPLETED");
            setIsProlongedProcessing(false);
            submissionInFlightRef.current = false;
            stopInFlightRef.current = false;
            if (typeof window !== "undefined") {
              try {
                sessionStorage.removeItem(
                  `breadtrans:speaking:pending:${exerciseId}`,
                );
              } catch {}
            }
            if (!completionToastShownRef.current.has(payload.submissionId)) {
              completionToastShownRef.current.add(payload.submissionId);
              toast.success("Đã hoàn thành đánh giá phát âm!", {
                id: `speaking-completed-${payload.submissionId}`,
              });

              const currentUserId = useAuthStore.getState().user?.id;
              queryClient.invalidateQueries({
                queryKey: ["dashboard-today", currentUserId],
              });
              queryClient.invalidateQueries({
                queryKey: ["user-stats", currentUserId],
              });
              queryClient.invalidateQueries({
                queryKey: ["user-skills-summary", currentUserId],
              });
              queryClient.invalidateQueries({ queryKey: ["myPet"] });
              queryClient.invalidateQueries({ predicate: (q) => dependsOnLevel(q.queryKey) });
            }
          } else if (sub.status === "FAILED") {
            setPhase("FAILED");
            setIsProlongedProcessing(false);
            submissionInFlightRef.current = false;
            stopInFlightRef.current = false;
            if (typeof window !== "undefined") {
              try {
                sessionStorage.removeItem(
                  `breadtrans:speaking:pending:${exerciseId}`,
                );
              } catch {}
            }
            toast.error(getSpeakingFailureMessage(sub.lastErrorCode));
          }
        } catch (fetchErr) {
          console.error("Failed to fetch completed submission:", fetchErr);
        }
      }
    };

    const handleFailed = (payload: { submissionId: number }) => {
      if (
        currentSubmissionIdRef.current &&
        payload.submissionId === currentSubmissionIdRef.current
      ) {
        if (pollingTimerRef.current) {
          clearTimeout(pollingTimerRef.current);
          pollingTimerRef.current = null;
        }

        setPhase("FAILED");
        setIsProlongedProcessing(false);
        submissionInFlightRef.current = false;
        stopInFlightRef.current = false;
        if (typeof window !== "undefined") {
          try {
            sessionStorage.removeItem(
              `breadtrans:speaking:pending:${exerciseId}`,
            );
          } catch {}
        }
        toast.error("Đánh giá phát âm chưa thành công. Bạn vui lòng thử lại.");
      }
    };

    // The score arrives first; the written feedback is enriched afterwards and
    // ends COMPLETED or FAILED. Both refetch, so the pending notice never stays
    // after enrichment has ended (polling is cancelled once the score arrives).
    const handleFeedbackCompleted = async (payload: {
      submissionId: number;
    }) => {
      if (
        currentSubmissionIdRef.current &&
        payload.submissionId === currentSubmissionIdRef.current
      ) {
        try {
          const sub = await speakingService.getSubmission(payload.submissionId);
          if (isMountedRef.current) setCurrentSubmission(sub);
        } catch (fetchErr) {
          console.error("Failed to fetch completed feedback:", fetchErr);
        }
      }
    };

    socket.on("speaking.completed", handleCompleted);
    socket.on("speaking.failed", handleFailed);
    socket.on("speaking.feedback.completed", handleFeedbackCompleted);
    socket.on("speaking.feedback.failed", handleFeedbackCompleted);

    return () => {
      socket.off("speaking.completed", handleCompleted);
      socket.off("speaking.failed", handleFailed);
      socket.off("speaking.feedback.completed", handleFeedbackCompleted);
      socket.off("speaking.feedback.failed", handleFeedbackCompleted);
    };
  }, [socket, queryClient, exerciseId]);

  /**
   * Adaptive HTTP polling fallback:
   * - 2s initial intervals (attempts 1-5)
   * - 3s medium intervals (attempts 6-15)
   * - 4.5s backoff intervals (> 15 attempts)
   * - Does NOT mark FAILED merely because 60s elapsed.
   * - Shows respectful status: "Bài nói vẫn đang được xử lý..." when prolonged.
   */
  const pollSubmissionStatus = useCallback(
    (submissionId: number, attempt: number) => {
      if (!isMountedRef.current) return;
      if (attempt === 0) scoreVisibilityStartRef.current = Date.now();

      // When waiting beyond 30 seconds, activate prolonged processing notice
      if (Date.now() - pollingStartTimeRef.current > 30000) {
        setIsProlongedProcessing(true);
      }

      // Grading retries can run ~21 minutes, so after the fast phase the page
      // keeps checking every 30 s (speakingPollLogic) instead of stopping and
      // leaving "đang chấm" on screen when the realtime event is missed.
      const step = speakingPollStep(attempt, Date.now() - pollingStartTimeRef.current);
      if (step.kind === "stop") return;
      if (step.slowPhaseStarted) {
        submissionInFlightRef.current = false;
        stopInFlightRef.current = false;
        toast(
          "Thời gian chấm điểm kéo dài hơn dự kiến. Trang vẫn tiếp tục kiểm tra kết quả, và kết quả cũng được lưu vào lịch sử bài làm.",
          { icon: <Info size={18} className="text-blue-600" aria-hidden="true" /> },
        );
      }

      pollingTimerRef.current = setTimeout(async () => {
        if (!isMountedRef.current) return;
        // A newer recording replaced this one: its result must not overwrite the page.
        if (currentSubmissionIdRef.current && currentSubmissionIdRef.current !== submissionId) return;

        try {
          const sub = await speakingService.getSubmission(submissionId);
          if (!isMountedRef.current) return;

          setCurrentSubmission(sub);

          if (sub.status === "COMPLETED") {
            if (scoreVisibilityStartRef.current !== null) {
              console.info("[LATENCY_INSTRUMENTATION]", {
                tag: "speaking_latency_metrics",
                submissionId,
                scoreVisibleMs: Date.now() - scoreVisibilityStartRef.current,
              });
              scoreVisibilityStartRef.current = null;
            }
            setPhase("COMPLETED");
            setIsProlongedProcessing(false);
            submissionInFlightRef.current = false;
            stopInFlightRef.current = false;
            if (typeof window !== "undefined") {
              try {
                sessionStorage.removeItem(
                  `breadtrans:speaking:pending:${exerciseId}`,
                );
              } catch {}
            }
            if (!completionToastShownRef.current.has(submissionId)) {
              completionToastShownRef.current.add(submissionId);
              toast.success("Đã hoàn thành đánh giá phát âm!", {
                id: `speaking-completed-${submissionId}`,
              });

              // Authoritative cache invalidation on completed
              const currentUserId = useAuthStore.getState().user?.id;
              queryClient.invalidateQueries({
                queryKey: ["dashboard-today", currentUserId],
              });
              queryClient.invalidateQueries({
                queryKey: ["user-stats", currentUserId],
              });
              queryClient.invalidateQueries({
                queryKey: ["user-skills-summary", currentUserId],
              });
              queryClient.invalidateQueries({ queryKey: ["myPet"] });
              queryClient.invalidateQueries({ predicate: (q) => dependsOnLevel(q.queryKey) });
            }
            if (
              sub.feedbackStatus === "PENDING" ||
              sub.feedbackStatus === "PROCESSING"
            ) {
              pollSubmissionStatus(submissionId, attempt + 1);
            }
          } else if (sub.status === "FAILED") {
            setPhase("FAILED");
            setIsProlongedProcessing(false);
            submissionInFlightRef.current = false;
            stopInFlightRef.current = false;
            if (typeof window !== "undefined") {
              try {
                sessionStorage.removeItem(
                  `breadtrans:speaking:pending:${exerciseId}`,
                );
              } catch {}
            }
            toast.error(getSpeakingFailureMessage(sub.lastErrorCode));
          } else {
            pollSubmissionStatus(submissionId, attempt + 1);
          }
        } catch (err: any) {
          console.error("Polling error:", err);
          if (isMountedRef.current) {
            pollSubmissionStatus(submissionId, attempt + 1);
          }
        }
      }, step.delayMs);
    },
    [
      queryClient,
      exerciseId,
    ],
  );

  /**
   * 3-Tier Durable Recovery:
   * Tier 1: URL param `?submissionId=...`
   * Tier 2: sessionStorage `breadtrans:speaking:pending:${exerciseId}`
   * Tier 3: Query server for latest active pending submission
   */
  useEffect(() => {
    if (!exerciseId) return;

    let active = true;
    const recoverPendingSubmission = async () => {
      let pendingId: number | null = null;

      // Tier 1: URL search param
      if (urlSubmissionId && !isNaN(Number(urlSubmissionId))) {
        pendingId = Number(urlSubmissionId);
      }

      // Tier 2: sessionStorage persistence
      if (!pendingId && typeof window !== "undefined") {
        try {
          const stored = sessionStorage.getItem(
            `breadtrans:speaking:pending:${exerciseId}`,
          );
          if (stored) {
            const parsed = JSON.parse(stored);
            if (
              parsed.submissionId &&
              Date.now() - parsed.submittedAt < 30 * 60 * 1000
            ) {
              pendingId = Number(parsed.submissionId);
            }
          }
        } catch {}
      }

      // Tier 3: Server query
      if (!pendingId) {
        try {
          const mySubs = await speakingService.getMySubmissions();
          const activeSub = mySubs.find(
            (s) =>
              s.exerciseId === exerciseId &&
              (s.status === "PENDING" || s.status === "PROCESSING"),
          );
          if (activeSub) {
            pendingId = activeSub.id;
          }
        } catch {}
      }

      if (!pendingId || !active) return;

      try {
        const sub = await speakingService.getSubmission(pendingId);
        if (!active || !isMountedRef.current) return;

        if (sub.status === "COMPLETED") {
          setCurrentSubmission(sub);
          setPhase("COMPLETED");
          if (typeof window !== "undefined") {
            sessionStorage.removeItem(
              `breadtrans:speaking:pending:${exerciseId}`,
            );
          }
        } else if (sub.status === "FAILED") {
          setCurrentSubmission(sub);
          setPhase("FAILED");
          if (typeof window !== "undefined") {
            sessionStorage.removeItem(
              `breadtrans:speaking:pending:${exerciseId}`,
            );
          }
        } else {
          currentSubmissionIdRef.current = pendingId;
          pollingStartTimeRef.current = new Date(sub.submittedAt).getTime();
          setPhase("POLLING");
          pollSubmissionStatus(pendingId, 0);
        }
      } catch (err) {
        console.warn("Could not recover pending submission:", err);
      }
    };

    recoverPendingSubmission();

    return () => {
      active = false;
    };
  }, [exerciseId, urlSubmissionId, pollSubmissionStatus]);

  /**
   * Submits recorded Blob directly without waiting on async React state.
   * Phase 2: Direct-to-Cloudflare-R2 presigned upload with server-side finalization,
   * with automatic fallback to legacy proxy mode if configured.
   */
  const submitRecordedBlob = useCallback(
    async (blob: Blob, key: string) => {
      if (submissionInFlightRef.current) return;
      submissionInFlightRef.current = true;

      setCurrentSubmission(null);
      setIsProlongedProcessing(false);
      setUploadProgress(0);

      const traceId = `trace-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

      // Upload through the API: the server stores the audio itself, so the
      // browser needs no CORS access to the storage bucket.
      const submitThroughApi = async () => {
        setPhase("SUBMITTING");
        const response = await speakingService.submitAudio(
          exerciseId,
          blob,
          key,
          traceId,
        );

        currentSubmissionIdRef.current = response.submissionId;
        if (typeof window !== "undefined") {
          try {
            sessionStorage.setItem(
              `breadtrans:speaking:pending:${exerciseId}`,
              JSON.stringify({
                submissionId: response.submissionId,
                submittedAt: Date.now(),
              }),
            );
          } catch {}
        }

        pollingStartTimeRef.current = Date.now();
        setPhase("POLLING");
        pollSubmissionStatus(response.submissionId, 0);
      };

      try {
        const capabilities = await speakingService.getCapabilities();

        if (capabilities.uploadMode === "presigned") {
          // ── Step A: Request Secure Upload Intent ───────────────────────────
          setPhase("REQUESTING_UPLOAD");
          const durationMs = Math.max(
            300,
            Math.min(
              maxRecordingSecondsRef.current * 1000 + 1500,
              Math.round(((blob.size - 44) / 32000) * 1000),
            ),
          );

          const intent = await speakingService.createUploadIntent(
            exerciseId,
            {
              contentType: "audio/wav",
              sizeBytes: blob.size,
              durationMs,
              idempotencyKey: key,
            },
            traceId,
          );

          if (intent.isAlreadyFinalized && intent.submissionId) {
            currentSubmissionIdRef.current = intent.submissionId;
            if (typeof window !== "undefined") {
              try {
                sessionStorage.setItem(
                  `breadtrans:speaking:pending:${exerciseId}`,
                  JSON.stringify({
                    submissionId: intent.submissionId,
                    submittedAt: Date.now(),
                  }),
                );
              } catch {}
            }
            pollingStartTimeRef.current = Date.now();
            setPhase("POLLING");
            pollSubmissionStatus(intent.submissionId, 0);
            return;
          }

          // ── Step B: Direct Browser PUT to Cloudflare R2 ────────────────────
          setPhase("UPLOADING");
          setUploadProgress(0);
          const abortController = new AbortController();
          uploadAbortControllerRef.current = abortController;

          try {
            await speakingService.uploadAudioDirectToR2(
              intent.uploadUrl,
              blob,
              intent.signedHeaders,
              (pct) => setUploadProgress(pct),
              abortController.signal,
            );
          } catch (uploadErr: any) {
            if (abortController.signal.aborted) throw uploadErr;
            // A bucket without a CORS rule for this origin refuses the
            // browser PUT. The unused intent simply expires.
            console.warn("Direct storage upload failed, sending through the API:", uploadErr);
            await submitThroughApi();
            return;
          }

          // ── Step C: Authoritative Backend Finalization ─────────────────────
          setPhase("FINALIZING");
          const response = await speakingService.finalizeUpload(
            intent.uploadIntentId,
            traceId,
          );

          currentSubmissionIdRef.current = response.submissionId;
          if (typeof window !== "undefined") {
            try {
              sessionStorage.setItem(
                `breadtrans:speaking:pending:${exerciseId}`,
                JSON.stringify({
                  submissionId: response.submissionId,
                  submittedAt: Date.now(),
                }),
              );
            } catch {}
          }

          pollingStartTimeRef.current = Date.now();
          setPhase("POLLING");
          pollSubmissionStatus(response.submissionId, 0);
        } else {
          // ── Legacy Proxy Fallback ──────────────────────────────────────────
          await submitThroughApi();
        }
      } catch (err: any) {
        if (err?.message?.includes("aborted")) {
          setPhase("READY");
          toast("Đã hủy quá trình tải lên âm thanh.");
          return;
        }

        // The day's AI gradings are used up: an expected answer, shown as a
        // notice in place of the failure card; nothing is logged as an error.
        const quota = aiQuotaExhausted(err);
        if (quota) {
          setQuotaNotice({ exerciseId, quota });
          setPhase("FAILED");
          setIsProlongedProcessing(false);
          return;
        }
        console.error("Submission error:", err);
        setPhase("FAILED");
        setIsProlongedProcessing(false);
        const msg =
          getApiErrorMessage(err, "Có lỗi xảy ra khi gửi bài phát âm. Bạn có thể thử lại với bản ghi này.");
        toast.error(msg);
      } finally {
        submissionInFlightRef.current = false;
        stopInFlightRef.current = false;
        uploadAbortControllerRef.current = null;
      }
    },
    [exerciseId, pollSubmissionStatus],
  );

  /**
   * Stops and validates the local recording, then submits it for grading
   * right away. An invalid recording is refused locally and costs no quota;
   * the learner re-records from the result or the error state.
   */
  const prepareRecording = useCallback(async () => {
    if (stopInFlightRef.current) return;
    stopInFlightRef.current = true;

    // Stop timer immediately
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    setPhase("ENCODING");

    // Graceful flush: reject incomplete recordings instead of silently submitting truncated audio.
    const flushController = workletFlushControllerRef.current;
    const flushed = await (flushController?.flush() ?? Promise.resolve(false));
    if (!flushed) {
      setQualityWarning(
        "Không thể hoàn tất dữ liệu ghi âm. Vui lòng thu lại để đảm bảo bản ghi đầy đủ.",
      );
      releaseMediaStream();
      stopInFlightRef.current = false;
      setPhase("INVALID_AUDIO");
      return;
    }

    const inputSampleRate = inputSampleRateRef.current || 44100;

    // Disconnect and stop media hardware immediately so mic indicator turns OFF
    releaseMediaStream();

    const merged = mergeAudioChunks(recordedSamplesRef.current);

    if (merged.length === 0) {
      setQualityWarning("Bản ghi âm rỗng. Vui lòng nói to rõ và thu lại.");
      setPhase("INVALID_AUDIO");
      stopInFlightRef.current = false;
      return;
    }

    // 1. Resample strictly to 16,000 Hz.
    // If resampling fails, NEVER fallback to encoding raw samples with fake 16kHz header!
    let resampled: Float32Array;
    try {
      resampled = await resampleTo16kHz(merged, inputSampleRate);
    } catch (resampleErr) {
      console.error("OfflineAudioContext resampling failed:", resampleErr);
      setQualityWarning(
        "Không thể chuẩn hóa tần số âm thanh 16kHz. Vui lòng thử lại.",
      );
      setPhase("INVALID_AUDIO");
      stopInFlightRef.current = false;
      return;
    }

    // Too quiet to be heard at all: do not spend a grading on it.
    const verdict = assessRecording(measureSamples(resampled));
    if (verdict.blocked) {
      setQualityWarning(BLOCKED_TEXT[verdict.blocked]);
      setPhase("INVALID_AUDIO");
      stopInFlightRef.current = false;
      return;
    }

    // Sent anyway, but say so now: the note on the result page is easy to miss.
    if (verdict.notes.length > 0) {
      toast(NOTE_TEXT[verdict.notes[0]], { duration: 7000, id: "speaking-recording-note" });
    }

    // 2. Encode into strict 16-bit Mono PCM WAV
    const wavBlob = encodeWAV(resampled, 16000);

    // 3. Pre-upload WAV validation
    setPhase("VALIDATING_AUDIO");
    const arrayBuffer = await wavBlob.arrayBuffer();
    const validation = validateWavBinary(
      arrayBuffer,
      maxRecordingSecondsRef.current * 1000 + 1500,
    );

    if (!validation.ok) {
      setQualityWarning(validation.message);
      setPhase("INVALID_AUDIO");
      stopInFlightRef.current = false;
      return;
    }

    // Store local audio URL for learner review
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const newLocalUrl = URL.createObjectURL(wavBlob);
    setAudioBlob(wavBlob);
    setAudioUrl(newLocalUrl);

    const idempotencyKey = generateSpeakingIdempotencyKey(exerciseId);
    attemptIdempotencyKeyRef.current = idempotencyKey;

    // submitRecordedBlob resets stopInFlightRef when it settles.
    await submitRecordedBlob(wavBlob, idempotencyKey);
  }, [audioUrl, exerciseId, releaseMediaStream, submitRecordedBlob]);

  const submitPreparedRecording = useCallback(async () => {
    if (!audioBlob || !attemptIdempotencyKeyRef.current) return;
    await submitRecordedBlob(audioBlob, attemptIdempotencyKeyRef.current);
  }, [audioBlob, submitRecordedBlob]);

  /**
   * Stops recording and submits it for grading.
   */
  const stopRecording = useCallback(() => {
    if (phase === "RECORDING") {
      prepareRecording();
    }
  }, [prepareRecording, phase]);

  /**
   * Action: Cancel recording and revert to READY state.
   */
  const handleCancelRecording = useCallback(() => {
    if (phase !== "RECORDING") return;

    releaseMediaStream();
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    recordedSamplesRef.current = [];
    setRecordingSeconds(0);
    stopInFlightRef.current = false;
    setPhase("READY");
    toast("Đã hủy lượt thu âm.");
  }, [phase, releaseMediaStream]);

  // Launch live visualizer when entering RECORDING phase
  useEffect(() => {
    if (phase === "RECORDING") {
      startWaveformVisualizer();
    }
  }, [phase, startWaveformVisualizer]);

  // Live level hint while recording: one level per ~100 ms from the new samples.
  useEffect(() => {
    if (phase !== "RECORDING") return;
    const tick = setInterval(() => {
      const { db, next } = chunkLevelDb(recordedSamplesRef.current, liveCursorRef.current);
      liveCursorRef.current = next;
      if (db === null) return;
      const levels = liveLevelsRef.current;
      levels.push(db);
      if (levels.length > 30) levels.shift();
      setLiveHintId(pickLiveHint(levels));
    }, 100);
    return () => clearInterval(tick);
  }, [phase]);

  // Countdown timer during recording (per-task limit, auto-submits on expiry)
  useEffect(() => {
    if (phase === "RECORDING") {
      timerIntervalRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev + 1 >= maxRecordingSecondsRef.current) {
            stopRecording();
            return maxRecordingSecondsRef.current;
          }
          return prev + 1;
        });
      }, 1000);
    } else if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [phase, stopRecording]);

  /**
   * Action 1: "Thử lại" (resets local attempt state back to READY)
   */
  const handleRetryRecord = useCallback(() => {
    if (phase === "COMPLETED") {
      const missed = weakWordsOf(currentSubmission?.aiFeedback?.words).map((w) => w.word);
      if (missed.length) setRetryFocus({ exerciseId, words: missed });
    }
    setQuotaNotice(null);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    if (pollingTimerRef.current) clearTimeout(pollingTimerRef.current);

    setAudioBlob(null);
    setAudioUrl(null);
    setCurrentSubmission(null);
    setQualityWarning(null);
    setRecordingSeconds(0);
    recordedSamplesRef.current = [];
    attemptIdempotencyKeyRef.current = null;
    stopInFlightRef.current = false;
    submissionInFlightRef.current = false;
    // A reload must not resume the attempt the learner chose to leave; it
    // still finishes on the server and appears in the history.
    try {
      sessionStorage.removeItem(`breadtrans:speaking:pending:${exerciseId}`);
    } catch {}

    setPhase("READY");
  }, [audioUrl, exerciseId, phase, currentSubmission]);

  /**
   * Action 2: "Thử lại với bản ghi này" (for FAILED phase, reuses same Idempotency-Key)
   */
  const handleRetrySubmit = useCallback(async () => {
    if (!audioBlob || !attemptIdempotencyKeyRef.current) {
      handleRetryRecord();
      return;
    }
    await submitRecordedBlob(audioBlob, attemptIdempotencyKeyRef.current);
  }, [audioBlob, handleRetryRecord, submitRecordedBlob]);

  /**
   * Action 3: "Tiếp tục →" (uses GET /speaking/exercises API to navigate to next exercise)
   */
  const handleNextExercise = useCallback(async () => {
    try {
      const exercises: Array<{
        id: number;
        order?: number | null;
        practiceSet?: { key?: string; position?: number };
      }> = await speakingService.getExercises();
      const sessionExercises = practiceSetKey
        ? exercises
            .filter((item) => item.practiceSet?.key === practiceSetKey)
            .sort(
              (a, b) =>
                (a.order ?? a.practiceSet?.position ?? Number.MAX_SAFE_INTEGER) -
                  (b.order ?? b.practiceSet?.position ?? Number.MAX_SAFE_INTEGER) ||
                a.id - b.id,
            )
        : exercises;
      const nextId = getNextExerciseId(exerciseId, sessionExercises);
      if (nextId) {
        const params = new URLSearchParams();
        if (practiceSetKey) params.set("set", practiceSetKey);
        const query = params.toString() ? `?${params.toString()}` : "";
        router.push(`/speaking/${nextId}${query}`);
      } else {
        router.push("/speaking");
      }
    } catch (err) {
      console.error("Failed to load next exercise:", err);
      toast.error("Không thể tải bài tập tiếp theo. Đang quay về danh sách.");
      router.push("/speaking");
    }
  }, [exerciseId, practiceSetKey, router]);

  const stopTtsPlayback = useCallback(() => {
    referenceAudioRef.current?.pause();
    referenceAudioRef.current?.load();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlayingTTS(false);
  }, []);

  const openDictionary = useCallback(
    (word: string) => {
      if (isPlayingTTS) stopTtsPlayback();
      setSelectedWordForLookup(word);
    },
    [isPlayingTTS, stopTtsPlayback],
  );

  /** Play only approved exercise media; never synthesize reference audio at runtime. */
  const handleTogglePlayTTS = async () => {
    const source = referenceAudioUrl;
    if (!source) return;

    if (isPlayingTTS) {
      stopTtsPlayback();
      return;
    }

    // The accent can change between plays; reuse the element only for the same clip.
    const cached = referenceAudioRef.current;
    const audio = cached && cached.src === source ? cached : new Audio(source);
    referenceAudioRef.current = audio;
    audio.preload = "auto";
    audio.playbackRate = Number(ttsRate);
    audio.onended = () => setIsPlayingTTS(false);
    audio.onerror = () => {
      setIsPlayingTTS(false);
      toast.error("Chưa có audio mẫu.");
    };
    try {
      await audio.play();
      setIsPlayingTTS(true);
    } catch {
      setIsPlayingTTS(false);
    }
  };

  /**
   * Global Keyboard Shortcuts for Space and R
   * Space: Start / Stop recording (with explicit e.preventDefault() to prevent page scroll)
   */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const tag = activeEl?.tagName || null;
      const isContentEditable = Boolean(
        activeEl?.getAttribute("contenteditable") === "true",
      );
      const isModalOpen =
        showNotesModal ||
        showShortcuts ||
        Boolean(selectedWordForLookup) ||
        Boolean(exitDialogProps?.isOpen);
      const hasModifierKey = e.ctrlKey || e.metaKey || e.altKey || e.shiftKey;

      const shouldHandle = shouldHandleSpeakingShortcut({
        key: e.key,
        activeElementTag: tag,
        isContentEditable,
        isModalOpen,
        hasModifierKey,
      });

      if (!shouldHandle) return;

      // CRITICAL TECHNICAL GUARD: Prevent window jump/scroll when Space is pressed
      if (
        e.key === " " ||
        e.code === "Space" ||
        e.key === "r" ||
        e.key === "R"
      ) {
        e.preventDefault();
      }

      if (phase === "READY" && !audioBlob) {
        startRecording();
      } else if (phase === "RECORDING") {
        stopRecording();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    exitDialogProps?.isOpen,
    audioBlob,
    phase,
    selectedWordForLookup,
    showNotesModal,
    showShortcuts,
    startRecording,
    stopRecording,
  ]);

  const handlePlayIsolatedWordSample = (word: string) => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.rate = Number(ttsRate);
      utterance.lang = ttsAccent === "US" ? "en-US" : "en-GB";
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleDictionaryLookup = () => {
    const selected = window.getSelection()?.toString().trim() ?? "";
    const word = selected
      .replace(/[’‘ʼ]/g, "'")
      .replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, "");

    if (!/^[A-Za-z]+(?:'[A-Za-z]+)?$/.test(word)) {
      showToast("Bôi đen một từ tiếng Anh, rồi chọn Tra từ.");
      return;
    }

    openDictionary(word);
  };

  /**
   * Renders interactive target sentence tokens with clean in-context word-level highlighting.
   * In Stage 1: Renders wide, high-contrast typography sized to keep a sentence on 3-4 lines.
   * In Stage 2: Renders word-level color grading (Emerald ≥80%, Amber 60-79%, Rose <60%, Omission line-through).
   */
  const renderInteractiveTargetWords = (
    text: string,
    wordsAssessment?: WordAssessmentItem[],
    isStage1Mode: boolean = false,
    /** IPA by lower-case word; passed only once the result is shown. */
    ipaMap?: Record<string, string>,
    /** Words missed last time (normalised), marked while the learner tries again. */
    focus?: readonly string[],
  ) => {
    // A picture brief sits beside a large picture: sentence size, no word chips.
    // Words still open the dictionary.
    if (isPictureTask) {
      const parts = text.split(new RegExp(`(${WORD_TOKEN_REGEX.source})`, "u"));
      return (
        <p className="w-full max-w-2xl mx-auto whitespace-pre-line text-center text-lg sm:text-xl font-semibold leading-relaxed text-slate-900 dark:text-slate-100">
          {parts.map((part, index) => {
            if (index % 2 === 0 || !IS_WORD_REGEX.test(part)) return part;
            const tooltip = `Nhấn để tra từ điển & phát âm: "${part}"`;
            return (
              <button
                key={index}
                type="button"
                onClick={() => openDictionary(part)}
                title={tooltip}
                aria-label={tooltip}
                className="cursor-pointer rounded-md transition-colors hover:bg-amber-100 hover:text-amber-900 dark:hover:bg-amber-950/60 dark:hover:text-amber-300"
              >
                {part}
              </button>
            );
          })}
        </p>
      );
    }

    const tokens = text.match(WORD_TOKEN_REGEX) || [text];
    let wordIndex = 0;

    return (
      <div
        className={`flex flex-wrap items-center justify-center font-black tracking-tight select-none text-center ${
          isStage1Mode
            ? "text-2xl sm:text-3xl md:text-4xl 2xl:text-5xl short:text-3xl text-slate-900 dark:text-slate-100 leading-tight py-2 px-2 mx-auto"
            : "text-2xl sm:text-3xl md:text-3xl lg:text-4xl text-slate-900 dark:text-slate-100 leading-snug py-3 px-1 max-w-2xl mx-auto"
        }`}
      >
        {tokens.map((token, index) => {
          const isWord = IS_WORD_REGEX.test(token);
          if (!isWord) {
            return (
              <span
                key={index}
                className={`font-black select-none -ml-1 mr-1.5 self-center ${
                  isStage1Mode ? "text-slate-600 dark:text-slate-400" : "text-slate-600 dark:text-slate-400"
                }`}
              >
                {token}
              </span>
            );
          }

          const cleanLookupWord =
            token.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "") ||
            token;

          let wordStyle = isStage1Mode
            ? "bg-white dark:bg-slate-800 border-2 border-slate-200/90 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-amber-100 dark:hover:bg-amber-950/60 hover:text-amber-900 dark:hover:text-amber-300 hover:scale-105 active:scale-95 hover:border-amber-300 shadow-xs px-3 py-1 sm:px-3.5 sm:py-1.5 m-0.5 sm:m-1 rounded-xl sm:rounded-2xl"
            : "bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-amber-100 dark:hover:bg-amber-950/60 hover:text-amber-800 dark:hover:text-amber-300 hover:scale-105 active:scale-95 hover:border-amber-300 shadow-2xs px-3 py-1 m-1 rounded-2xl";
          let tooltip = `Nhấn để tra từ điển & phát âm: "${cleanLookupWord}"`;
          if (isStage1Mode && focus?.includes(normalizeWordForMatching(token))) {
            wordStyle =
              "bg-amber-100/80 dark:bg-amber-950/50 border-2 border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-200 underline decoration-amber-500 decoration-wavy decoration-2 underline-offset-8 hover:bg-amber-200 shadow-xs px-3 py-1 sm:px-3.5 sm:py-1.5 m-0.5 sm:m-1 rounded-xl sm:rounded-2xl";
            tooltip = `"${cleanLookupWord}": lần trước chưa đạt - nhấn để tra từ điển`;
          }

          if (
            !isStage1Mode &&
            wordsAssessment &&
            Array.isArray(wordsAssessment)
          ) {
            const currentIdx = wordIndex;
            wordIndex++;

            if (currentIdx < wordsAssessment.length) {
              const item = wordsAssessment[currentIdx];
              const cleanTokenNorm = normalizeWordForMatching(token);
              const cleanItemNorm = normalizeWordForMatching(item.word || "");

              const isTokenMismatch = cleanTokenNorm !== cleanItemNorm;
              const isOmitted =
                !isTokenMismatch &&
                (item.errorType === "Omission" ||
                  item.errorType === "Unspoken");
              const isUnassessed =
                isTokenMismatch ||
                (!isOmitted && !Number.isFinite(item.accuracyScore));
              const isCorrect =
                !isTokenMismatch &&
                !isOmitted &&
                !isUnassessed &&
                (item.accuracyScore ?? 0) >= 80 &&
                item.errorType === "None" &&
                item.isCorrect === true;
              const isNeedsImprovement =
                !isTokenMismatch &&
                !isOmitted &&
                !isUnassessed &&
                !isCorrect &&
                (item.accuracyScore ?? 0) >= 60;
              const isPoor =
                !isTokenMismatch &&
                !isOmitted &&
                !isUnassessed &&
                !isCorrect &&
                !isNeedsImprovement;

              if (isOmitted) {
                wordStyle =
                  "bg-rose-50 text-rose-700 border-rose-300 line-through opacity-80 hover:bg-rose-100 px-3 py-1 m-1 rounded-2xl";
                tooltip = `"${cleanLookupWord}": Bỏ sót hoặc chưa đọc - Nhấn để tra từ điển`;
              } else if (isUnassessed) {
                wordStyle =
                  "bg-slate-50 text-slate-600 border-slate-300 underline decoration-slate-400 decoration-dashed decoration-2 underline-offset-8 hover:bg-slate-100 px-3 py-1 m-1 rounded-2xl";
                tooltip = `"${cleanLookupWord}": Chưa có dữ liệu chấm điểm - Nhấn để tra từ điển`;
              } else if (isCorrect) {
                wordStyle =
                  "bg-emerald-50 text-emerald-800 border-emerald-300 underline decoration-emerald-500 decoration-2 underline-offset-8 hover:bg-emerald-100 px-3 py-1 m-1 rounded-2xl";
                tooltip = `"${cleanLookupWord}": Phát âm chuẩn (${item.accuracyScore}%) - Nhấn để tra từ điển`;
              } else if (isNeedsImprovement) {
                wordStyle =
                  "bg-amber-100/80 text-amber-900 border-amber-300 underline decoration-amber-500 decoration-wavy decoration-2 underline-offset-8 hover:bg-amber-200 px-3 py-1 m-1 rounded-2xl";
                tooltip = `"${cleanLookupWord}": Cần chỉnh lại (${Number.isFinite(item.accuracyScore) ? `${item.accuracyScore}%` : "chưa chuẩn"}) - Nhấn để tra từ điển`;
              } else if (isPoor) {
                wordStyle =
                  "bg-rose-50 text-rose-800 border-rose-300 underline decoration-rose-500 decoration-wavy decoration-2 underline-offset-8 hover:bg-rose-100 px-3 py-1 m-1 rounded-2xl";
                tooltip = `"${cleanLookupWord}": Phát âm chưa đạt (${Number.isFinite(item.accuracyScore) ? `${item.accuracyScore}%` : "<60%"}) - Nhấn để tra từ điển`;
              }
            } else {
              wordStyle =
                "bg-slate-50 text-slate-600 border-slate-300 underline decoration-slate-400 decoration-dashed decoration-2 underline-offset-8 hover:bg-slate-100 px-3 py-1 m-1 rounded-2xl";
              tooltip = `"${cleanLookupWord}": Chưa có dữ liệu chấm điểm - Nhấn để tra từ điển`;
            }
          }

          const phonetic = ipaMap?.[normalizeWordForMatching(token)];

          const wordButton = (
            <button
              key={`${token}-${index}`}
              type="button"
              onClick={() => openDictionary(cleanLookupWord)}
              title={tooltip}
              aria-label={tooltip}
              className={`inline-block cursor-pointer transition-all border font-black ${wordStyle}`}
            >
              {token}
            </button>
          );
          // The IPA sits under the word, outside the button, so the word's
          // underline (colour grade) does not run under it.
          return phonetic ? (
            <span
              key={`${token}-${index}`}
              className="inline-flex flex-col items-center"
            >
              {wordButton}
              <span className="-mt-0.5 text-sm font-medium leading-tight text-slate-600 dark:text-slate-400">
                {phonetic}
              </span>
            </span>
          ) : (
            wordButton
          );
        })}
      </div>
    );
  };

  const loadError = classifyPracticeLoadError(exerciseError);
  if (loadError?.kind === "LEVEL_LOCKED")
    return <LevelLockedScreen lock={loadError} backHref={exitHref} />;
  if (loadError?.kind === "LOCKED")
    return <PlanLockedScreen plan={loadError.requiredPlan} backHref={exitHref} sample="SPEAKING" />;

  if (isLoading || !minLaunchReady) {
    return (
      <div className="fixed inset-0 z-[45] w-screen h-[100dvh] flex items-center justify-center bg-white dark:bg-slate-950">
        <PracticeLoadingScreen skill="speaking" className="max-w-4xl" />
      </div>
    );
  }

  if (!exercise) {
    return (
      <div className="fixed inset-0 z-[45] w-screen h-[100dvh] flex flex-col items-center justify-center bg-white dark:bg-slate-950 p-8 text-center">
        <p className="text-base font-bold text-slate-800 dark:text-slate-200">
          {loadError?.kind === "AUTH"
            ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để mở bài luyện."
            : loadError?.kind === "FAILED"
              ? "Chưa tải được bài luyện. Vui lòng thử lại."
              : "Không tìm thấy bài tập phát âm."}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={() => confirmExit(exitHref)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-5 text-sm font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Quay lại danh sách
          </button>
          {loadError?.kind === "AUTH" && (
            <button
              type="button"
              onClick={() => router.push("/login")}
              className="inline-flex min-h-11 items-center rounded-xl bg-amber-500 px-5 text-sm font-extrabold text-white hover:bg-amber-600 cursor-pointer"
            >
              Đăng nhập lại
            </button>
          )}
          {loadError?.kind === "FAILED" && (
            <button
              type="button"
              onClick={() => void refetchExercise()}
              className="inline-flex min-h-11 items-center rounded-xl bg-amber-500 px-5 text-sm font-extrabold text-white hover:bg-amber-600 cursor-pointer"
            >
              Thử lại
            </button>
          )}
        </div>
      </div>
    );
  }

  // The set's Vietnamese title, matching its catalog card.
  const speakingTitle = activePracticeSet
    ? speakingSetDisplayTitle(activePracticeSet.key, activePracticeSet.title)
    : withoutLevelTag(exercise.title);

  return (
    <PracticeShell
      skill="speaking"
      title={speakingTitle}
      stage={phase === "COMPLETED" ? "FEEDBACK" : "PRACTICE"}
      current={currentPracticeSetPosition || undefined}
      total={activePracticeSet?.exerciseCount}
      level={exercise.difficulty}
      mode={speakingMode.label}
      variant="immersive"
    >
      <div className="w-full h-dvh overflow-hidden flex flex-col bg-white dark:bg-slate-950 font-sans">
        <PracticeHeader
          title={speakingTitle}
          category={trackLine(activePracticeSet?.tracks)}
          difficulty={exercise.difficulty}
          positionText={
            activePracticeSet && currentPracticeSetPosition > 0
              ? `Câu ${currentPracticeSetPosition}/${activePracticeSet.exerciseCount}`
              : undefined
          }
          activityLabel="Đánh giá phát âm"
          onExit={() => confirmExit(exitHref)}
          exitLabel="Thoát"
          // Vietnamese translation is coaching; it is off during an exam.
          bilingualEnabled
          isBilingual={isBilingual}
          onToggleBilingual={() => setIsBilingual((v) => !v)}
          notesEnabled
          onOpenNotes={() => setShowNotesModal(true)}
          shortcutsEnabled
          shortcutsContent={
            <ul className="space-y-2 text-xs font-medium text-slate-600 dark:text-slate-400">
              <li className="flex items-center justify-between">
                <span>Bắt đầu / Dừng thu âm:</span>
                <kbd className="rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                  Space
                </kbd>
              </li>
              <li className="flex items-center justify-between">
                <span>Phím thu âm phụ:</span>
                <kbd className="rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                  R
                </kbd>
              </li>
              <li className="flex items-center justify-between">
                <span>Quy trình tự động:</span>
                <span className="text-xs text-amber-700 dark:text-amber-400 font-bold">
                  Dừng &rarr; Nghe lại rồi gửi
                </span>
              </li>
            </ul>
          }
          soundEnabled
          soundMuted={soundMuted}
          onToggleSound={() => setSoundMuted((v) => !v)}
        />

        {/* 2. Main Workspace: Dynamic Two-Stage Morphing Architecture */}
        {isStage1 ? (
          /* STAGE 1: FOCUSED RECORDING MODE (Single Centered Stage, Zero Gutters) */
          <main className="flex-1 w-full flex flex-col justify-between overflow-y-auto bg-slate-50/40 dark:bg-transparent p-3 sm:p-4 lg:p-5 min-h-0">
            <div
              className={`max-w-[100rem] mx-auto w-full flex-1 flex flex-col items-center justify-center gap-3 sm:gap-4 short:gap-2 my-auto ${
                isPictureTask
                  ? "lg:grid lg:grid-cols-[1.25fr_1fr] lg:content-center lg:gap-x-8"
                  : ""
              }`}
            >
              {/* Focal mode badge */}
              <div className="lg:col-span-2 lg:justify-self-center inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-amber-100/90 text-amber-900 text-xs font-black uppercase tracking-wider shadow-2xs">
                <Mic size={13} className="text-amber-700" aria-hidden="true" />
                <span>Dạng bài: {speakingMode.label}</span>
                {practiceSetKey &&
                  currentPracticeSetPosition > 0 &&
                  practiceSetExercises.length > 1 && (
                    <>
                      <span className="text-amber-600/60">·</span>
                      <span className="tabular-nums font-black">
                        {currentPracticeSetPosition}
                        <span className="font-medium text-amber-700/70">
                          /{practiceSetExercises.length}
                        </span>
                      </span>
                    </>
                  )}
              </div>

              {/* Contextual Illustration Image (if available) */}
              {exercise.imageUrl && (
                <div
                  className={`w-full flex items-center justify-center overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-xs shrink-0 ${
                    isPictureTask ? "" : "max-w-xs max-h-[120px]"
                  }`}
                >
                  <img
                    src={exercise.imageUrl}
                    alt="Contextual illustration"
                    className={`w-full object-contain rounded-xl ${
                      isPictureTask
                        ? "h-auto max-h-[40vh] lg:max-h-[65vh]"
                        : "h-full max-h-[110px]"
                    }`}
                  />
                </div>
              )}

              {exercise.taskType === "RESPOND_USING_INFORMATION" &&
                exercise.stimulus?.kind === "INFORMATION" &&
                exercise.stimulus.content && (
                  <aside
                    aria-label="Thông tin dùng chung cho nhiệm vụ"
                    className="w-full max-w-2xl rounded-2xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-left shadow-xs dark:border-blue-900/70 dark:bg-blue-950/30"
                  >
                    <p className="text-sm font-black uppercase tracking-wider text-blue-800 dark:text-blue-200">
                      {exercise.stimulus.title || "Thông tin dùng chung"}
                    </p>
                    <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                      {exercise.stimulus.content}
                    </p>
                  </aside>
                )}

              {/* `contents` keeps the single centred column for every other task. */}
              <div
                className={
                  isPictureTask
                    ? "w-full min-w-0 flex flex-col items-center gap-3 sm:gap-4 short:gap-2"
                    : "contents"
                }
              >
              {/* 1. Practice Sentence Canvas (Widened horizontal stretch, compact vertical padding) */}
              <div className="bg-white dark:bg-slate-900 w-full py-4 px-5 sm:py-5 sm:px-8 lg:px-10 short:py-2 rounded-3xl border-2 border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col items-center justify-center">
                {renderInteractiveTargetWords(
                  exercise.targetText || "",
                  undefined,
                  true,
                  undefined,
                  isScriptedExercise ? focusWords : undefined,
                )}
                {isScriptedExercise && focusWords.length > 0 && (
                  <p className="mt-2 text-center text-sm sm:text-base font-semibold text-amber-900 dark:text-amber-300">
                    Lần trước cần sửa: {focusWords.join(", ")}
                  </p>
                )}

                {/* Optional Bilingual translation box */}
                {isBilingual &&
                  (exercise.translation || exercise.description) && (
                    <div className="mt-2.5 w-full max-w-2xl rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/40 px-3.5 py-2 text-slate-800 dark:text-slate-200 text-center shadow-2xs">
                      <span className="font-black text-amber-950 dark:text-amber-300 block uppercase tracking-wider text-xs">
                        Bản dịch tham khảo
                      </span>
                      <p className="font-semibold text-slate-800 dark:text-slate-200 italic text-sm sm:text-base">
                        "{exercise.translation || exercise.description}"
                      </p>
                    </div>
                  )}

                <p className="mt-2.5 text-sm sm:text-sm text-slate-600 dark:text-slate-400 font-bold flex items-center justify-center gap-2">
                  <BookOpen
                    size={14}
                    className="text-amber-600 dark:text-amber-400"
                  />
                  <span>
                    Nhấp vào từ bất kỳ để tra cứu
                  </span>
                </p>
              </div>

              {/* 2. Sample Audio & Speed Dock (POSITIONED DIRECTLY BENEATH THE SENTENCE) */}
              <div className="w-full max-w-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs rounded-2xl border border-slate-200/90 dark:border-slate-800 p-2 sm:p-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-sm">
                {/* Play / Stop sample + Accent */}
                <div className="flex items-center gap-2">
                  {(() => {
                    const hasReferenceAudio = Boolean(exercise.audioUrl);
                    // Reading tasks play a model reading; question tasks play the
                    // prompt itself (no model answer is provided).
                    const isPromptAudio = !["READ_ALOUD", "PRONUNCIATION_DRILL"].includes(
                      String(exercise.taskType ?? ""),
                    );
                    return (
                      <button
                        type="button"
                        onClick={handleTogglePlayTTS}
                        disabled={!hasReferenceAudio}
                        aria-pressed={isPlayingTTS}
                        aria-label={
                          !hasReferenceAudio
                            ? "Chưa có audio mẫu"
                            : isPlayingTTS
                              ? "Dừng nghe mẫu"
                              : isPromptAudio
                                ? "Nghe câu hỏi"
                                : "Nghe mẫu phát âm"
                        }
                        title={
                          hasReferenceAudio
                            ? "Nghe audio mẫu"
                            : "Chưa có audio mẫu"
                        }
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl font-extrabold text-xs sm:text-sm transition-all shadow-xs ${
                          !hasReferenceAudio
                            ? "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                            : isPlayingTTS
                              ? "bg-rose-600 hover:bg-rose-700 text-white"
                              : "bg-slate-900 hover:bg-slate-800 text-white active:scale-95 cursor-pointer"
                        }`}
                      >
                        {!hasReferenceAudio ? (
                          <>
                            <VolumeX size={15} className="shrink-0" />
                            <span>Chưa có audio mẫu</span>
                          </>
                        ) : isPlayingTTS ? (
                          <>
                            <Square size={13} className="fill-white shrink-0" />
                            <span>Dừng nghe</span>
                          </>
                        ) : (
                          <>
                            <Volume2
                              size={15}
                              className="shrink-0 text-amber-400"
                            />
                            <span>{isPromptAudio ? "Nghe câu hỏi" : "Nghe câu mẫu"}</span>
                          </>
                        )}
                      </button>
                    );
                  })()}

                  {/* Accent selector pills */}
                  <div
                    className={`flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 transition-opacity ${
                      isPlayingTTS ? "cursor-wait" : ""
                    }`}
                    role="group"
                    aria-label="Chọn chất giọng phát âm từ"
                  >
                    {(["US", "UK"] as const).map((accent) => {
                      const selected = ttsAccent === accent;
                      return (
                        <button
                          key={accent}
                          type="button"
                          disabled={isPlayingTTS}
                          onClick={() => setTtsAccent(accent)}
                          aria-pressed={selected}
                          className={`px-2.5 py-1 rounded-lg text-xs sm:text-sm font-black transition-all ${
                            isPlayingTTS
                              ? "cursor-not-allowed"
                              : "cursor-pointer"
                          } ${
                            selected
                              ? "bg-amber-500 text-white shadow-2xs"
                              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                          }`}
                        >
                          {accent === "US" ? "Mỹ (US)" : "Anh (UK)"}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Speed rate controls */}
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300 font-black text-xs sm:text-sm shrink-0">
                    <Gauge
                      size={14}
                      className="text-amber-600 dark:text-amber-400"
                    />
                    <span className="hidden sm:inline">Tốc độ:</span>
                  </div>
                  <div
                    className={`flex items-center gap-1 ${
                      isPlayingTTS ? "cursor-wait" : ""
                    }`}
                    role="group"
                    aria-label="Chọn tốc độ phát âm từ"
                  >
                    {TTS_SPEED_OPTIONS.map((opt) => {
                      const selected = ttsRate === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={isPlayingTTS}
                          onClick={() => setTtsRate(opt.value)}
                          aria-pressed={selected}
                          className={`min-h-8 px-2 py-0.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                            isPlayingTTS
                              ? "cursor-not-allowed"
                              : "cursor-pointer"
                          } ${
                            selected
                              ? "bg-amber-500 text-white font-black shadow-2xs"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 border border-slate-200/80 dark:border-slate-700"
                          }`}
                          title={opt.title}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3. Audio Recording Controls */}
              {phase === "READY" && !audioBlob ? (
                <div className="flex flex-col items-center justify-center gap-2 my-1">
                  <button
                    type="button"
                    onClick={startRecording}
                    className="size-16 sm:size-20 short:size-16 rounded-full bg-amber-500 hover:bg-amber-600 text-white flex items-center justify-center border border-amber-600/20 shadow-sm hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 transition-all cursor-pointer active:scale-95 group"
                    title="Bắt đầu thu âm (Phím Space / R)"
                    aria-label="Bắt đầu thu âm"
                  >
                    <Mic
                      size={30}
                      className="transition-transform group-hover:scale-105"
                    />
                  </button>
                  <div className="text-center space-y-0.5">
                    <p
                      className={`text-xs font-bold ${micStatus === "READY" ? "text-emerald-700 dark:text-emerald-300" : micStatus === "MISSING" || micStatus === "DENIED" ? "text-rose-700 dark:text-rose-300" : "text-slate-600 dark:text-slate-400"}`}
                    >
                      {micStatus === "READY"
                        ? "Micro sẵn sàng"
                        : micStatus === "MISSING"
                          ? "Không tìm thấy micro"
                          : micStatus === "DENIED"
                            ? "Chưa cấp quyền micro"
                            : "Micro sẽ được kiểm tra khi bắt đầu thu âm"}
                    </p>
                    <p className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
                      Nhấn nút Micro hoặc bấm phím{" "}
                      <kbd className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs font-black text-slate-800 dark:text-slate-200 shadow-2xs">
                        Space
                      </kbd>{" "}
                      để nói
                    </p>
                    <p className="text-sm sm:text-sm text-slate-600 dark:text-slate-400 font-semibold">
                      Thời gian trả lời tối đa {responseSeconds} giây. Bấm dừng là bài được chấm ngay.
                    </p>
                  </div>
                </div>
              ) : phase === "READY" && audioBlob ? (
                <div className="w-full max-w-xl rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs dark:border-emerald-900/60 dark:bg-emerald-950/20">
                  <div className="flex items-center gap-2 text-sm font-black text-emerald-900 dark:text-emerald-200">
                    <Volume2 size={17} aria-hidden="true" /> Bản ghi đã sẵn sàng
                  </div>
                  <audio
                    className="mt-3 w-full"
                    controls
                    preload="metadata"
                    src={audioUrl ?? undefined}
                    aria-label="Nghe lại bản ghi của bạn"
                  />
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleRetryRecord}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <RotateCcw size={15} aria-hidden="true" /> Thu lại
                    </button>
                    <button
                      type="button"
                      onClick={() => void submitPreparedRecording()}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-black text-white hover:bg-emerald-800"
                    >
                      <Mic size={15} aria-hidden="true" /> Gửi đánh giá
                    </button>
                  </div>
                  <p className="mt-2 text-center text-sm font-semibold text-emerald-800/80 dark:text-emerald-200/80">
                    Bạn vẫn có thể thu lại trước khi gửi.
                  </p>
                </div>
              ) : (
                <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900/60 p-4 flex flex-col items-center justify-center gap-3 shadow-xs animate-in fade-in my-1">
                  {/* Live countdown timer */}
                  <div className="flex items-center gap-2 px-3.5 py-1 rounded-full bg-slate-900 text-white font-mono font-bold text-xs sm:text-sm shadow-xs">
                    <span className="size-2 rounded-full bg-rose-500 animate-ping" />
                    <span>{formatSpeakingTime(recordingSeconds)}</span>
                    <span className="text-slate-600 dark:text-slate-400">/ 00:45</span>
                  </div>

                  {/* Live audio visualizer canvas */}
                  <div className="w-full h-10 flex items-center justify-center bg-slate-950 rounded-xl p-1 shadow-inner">
                    <canvas
                      ref={canvasRef}
                      width={320}
                      height={36}
                      className="w-full h-full"
                    />
                  </div>

                  <div role="status" aria-live="polite" className="min-h-11 w-full">
                    {liveHintId && (
                      <p className="flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-100 px-3 py-2 text-center text-base font-bold text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
                        <AlertTriangle className="size-5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                        <span>{LIVE_HINT_TEXT[liveHintId]}</span>
                      </p>
                    )}
                  </div>

                  {/* Action buttons */}
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="size-16 sm:size-20 short:size-16 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center border border-rose-700/20 shadow-sm hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 transition-all cursor-pointer active:scale-95 group"
                      title="Dừng ghi âm (Phím Space / R)"
                      aria-label="Dừng ghi âm và chấm điểm"
                    >
                      <StopCircle
                        size={30}
                        className="transition-transform group-hover:scale-105"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={handleCancelRecording}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-slate-200 dark:border-slate-700 hover:border-rose-200 transition-all cursor-pointer shadow-2xs active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                      title="Hủy lượt thu âm này"
                    >
                      <X size={14} className="text-rose-500" />
                      <span>Hủy bỏ</span>
                    </button>
                  </div>

                  <p className="font-bold text-sm sm:text-sm text-rose-700 text-center dark:text-rose-400">
                    Đang thu âm... Bấm nút đỏ hoặc nhấn [Space] để dừng và chấm
                    điểm
                  </p>
                </div>
              )}
              </div>
            </div>

            {/* Collapsible Guidelines Drawer at the bottom */}
            <div className="max-w-5xl xl:max-w-6xl mx-auto w-full mt-3 sm:mt-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-xs shrink-0">
              <button
                type="button"
                onClick={() => setShowTipsDrawer((v) => !v)}
                className="w-full flex items-center justify-between text-sm font-black text-slate-800 dark:text-slate-200 hover:text-slate-900 dark:hover:text-slate-100 transition cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <HelpCircle size={15} className="text-amber-600" />
                  <span>Tiêu chuẩn đánh giá phát âm &amp; Mẹo thu âm</span>
                </span>
                <span className="flex items-center gap-1 text-xs font-bold text-slate-500">
                  {showTipsDrawer ? "Thu gọn" : "Xem hướng dẫn"}
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${
                      showTipsDrawer ? "rotate-180" : ""
                    }`}
                  />
                </span>
              </button>

              {showTipsDrawer && (
                <div className="mt-2.5 border-t border-slate-100 dark:border-slate-800 pt-2.5 space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 animate-in fade-in duration-150">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <p className="font-black text-sm text-slate-900 dark:text-slate-100">
                        1. Độ chính xác
                      </p>
                      <p className="text-sm sm:text-sm text-slate-600 dark:text-slate-400 font-medium mt-1 leading-relaxed">
                        Đọc rõ từng từ, đặc biệt là âm cuối (ending sounds).
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <p className="font-black text-sm text-slate-900 dark:text-slate-100">
                        2. Độ lưu loát
                      </p>
                      <p className="text-sm sm:text-sm text-slate-600 dark:text-slate-400 font-medium mt-1 leading-relaxed">
                        Giữ nhịp điệu tự nhiên, không ngập ngừng quá lâu.
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <p className="font-black text-sm text-slate-900 dark:text-slate-100">
                        3. Độ toàn vẹn
                      </p>
                      <p className="text-sm sm:text-sm text-slate-600 dark:text-slate-400 font-medium mt-1 leading-relaxed">
                        Không bỏ sót từ ngữ nào trong câu văn mẫu.
                      </p>
                    </div>
                  </div>
                  <p className="text-sm sm:text-sm text-slate-600 dark:text-slate-400 font-semibold italic text-center pt-1">
                    Mẹo: Giữ khoảng cách micro 10-15cm và tránh đọc trong phòng
                    có tiếng vang.
                  </p>
                </div>
              )}
            </div>
          </main>
        ) : (
          /* STAGE 2: 1:1 COMPARATIVE ANALYSIS STUDIO (50/50 Split Canvas) */
          <main className="flex-1 w-full grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 overflow-y-auto lg:overflow-hidden min-h-0 transition-all duration-500">
            {/* Left Panel: Target Text & Context Canvas */}
            <section className="w-full lg:h-full p-5 sm:p-6 lg:p-7 flex flex-col justify-between lg:overflow-y-auto bg-white dark:bg-slate-900 lg:min-h-0">
              <div className="flex-1 flex flex-col">
                {/* Instruction Header */}
                <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
                  <div className="space-y-0.5">
                    <p className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100">
                      {!["READ_ALOUD", "PRONUNCIATION_DRILL"].includes(String(exercise.taskType ?? "READ_ALOUD"))
                        ? "Trả lời câu hỏi bên dưới bằng tiếng Anh, nói thành câu đầy đủ:"
                        : phase === "COMPLETED"
                          ? "Kết quả đánh giá phát âm từng từ:"
                          : "Đọc to câu văn bên dưới với phát âm rõ ràng và tự nhiên:"}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400 font-medium">
                      {["READ_ALOUD", "PRONUNCIATION_DRILL"].includes(String(exercise.taskType ?? "READ_ALOUD"))
                        ? "Màu sắc thể hiện mức độ chính xác của từng từ bạn đã phát âm"
                        : "Bài nói tự do: chấm phát âm và nội dung câu trả lời của bạn"}
                    </p>
                  </div>
                  <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold border border-slate-200/80 dark:border-slate-700 shrink-0">
                    <Target
                      size={13}
                      className="text-amber-600 dark:text-amber-400"
                    />
                    <span>Đối chiếu trực quan</span>
                  </div>
                </div>

                {/* Contextual Illustration Image (if available) */}
                {exercise.imageUrl && (
                  <div
                    className={`w-full flex items-center justify-center my-2 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-xs shrink-0 ${
                      isPictureTask ? "" : "max-h-[160px]"
                    }`}
                  >
                    <img
                      src={exercise.imageUrl}
                      alt="Contextual illustration"
                      className={`w-full object-contain rounded-xl ${
                        isPictureTask ? "h-auto max-h-[40vh]" : "h-full max-h-[145px]"
                      }`}
                    />
                  </div>
                )}

                {exercise.taskType === "RESPOND_USING_INFORMATION" &&
                  exercise.stimulus?.kind === "INFORMATION" &&
                  exercise.stimulus.content && (
                    <aside
                      aria-label="Thông tin dùng chung cho nhiệm vụ"
                      className="my-2 rounded-2xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-left shadow-xs dark:border-blue-900/70 dark:bg-blue-950/30"
                    >
                      <p className="text-sm font-black uppercase tracking-wider text-blue-800 dark:text-blue-200">
                        {exercise.stimulus.title || "Thông tin dùng chung"}
                      </p>
                      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                        {exercise.stimulus.content}
                      </p>
                    </aside>
                  )}

                {/* Hero Practice Sentence Canvas with Word-Level Color Grading */}
                <div className="bg-white w-full p-5 sm:p-6 rounded-3xl border-2 border-slate-200/90 shadow-sm my-2 flex flex-col items-center justify-center">
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-black uppercase tracking-wider mb-2.5">
                    <Quote size={14} className="text-amber-700" aria-hidden="true" />
                    <span>Nội dung bài {speakingMode.label}</span>
                  </div>

                  {/* Colours and IPA belong to the target text only for a read-aloud exercise. A free answer's words are what the learner said, drawn in the card below. */}
                  {renderInteractiveTargetWords(
                    exercise.targetText || "",
                    isScriptedExercise && resultHasSpeech
                      ? currentSubmission?.aiFeedback?.words
                      : undefined,
                    false,
                    isScriptedExercise && resultHasSpeech ? wordIpa : undefined,
                  )}

                  {/* In-Context Assessment Legend */}
                  {isScriptedExercise &&
                    resultHasSpeech &&
                    Array.isArray(currentSubmission?.aiFeedback?.words) &&
                    currentSubmission.aiFeedback.words.length > 0 && (
                      <div
                        role="note"
                        aria-label="Chú thích màu sắc phát âm"
                        className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 text-xs sm:text-sm font-extrabold text-slate-700 dark:text-slate-300"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-2.5 rounded-full bg-emerald-500 shadow-2xs" />
                          <span className="underline decoration-emerald-500 decoration-2 underline-offset-4 text-emerald-800 dark:text-emerald-300">
                            Đạt chuẩn (&ge; 80%)
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-2.5 rounded-full bg-amber-500 shadow-2xs" />
                          <span className="underline decoration-amber-500 decoration-wavy underline-offset-4 text-amber-900 dark:text-amber-300">
                            Cần chỉnh lại (60-79%)
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-2.5 rounded-full bg-rose-500 shadow-2xs" />
                          <span className="underline decoration-rose-500 decoration-wavy underline-offset-4 text-rose-800 dark:text-rose-400">
                            Chưa đạt (&lt; 60%)
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-2.5 rounded-full bg-rose-500 shadow-2xs" />
                          <span className="line-through decoration-rose-500 decoration-2 text-rose-700 dark:text-rose-400">
                            Bỏ sót
                          </span>
                        </span>
                      </div>
                    )}

                  {/* Optional Bilingual translation box */}
                  {isBilingual &&
                    (exercise.translation || exercise.description) && (
                      <div className="mt-3.5 w-full max-w-xl rounded-2xl border border-amber-200/90 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/40 p-3.5 text-center shadow-2xs">
                        <span className="font-black text-amber-950 dark:text-amber-300 block mb-1 uppercase tracking-wider text-xs">
                          Bản dịch tham khảo
                        </span>
                        <p className="font-semibold text-slate-800 dark:text-slate-200 italic text-sm sm:text-base">
                          "{exercise.translation || exercise.description}"
                        </p>
                      </div>
                    )}

                  {/* Dictionary hint pill */}
                  <div className="mt-4 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-100/90 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs sm:text-sm font-semibold border border-slate-200/80 dark:border-slate-700 shadow-2xs">
                    <BookOpen
                      size={14}
                      className="text-amber-600 dark:text-amber-400 shrink-0"
                    />
                    <span>
                      Nhấp vào từ bất kỳ để tra nghĩa, phiên âm IPA và nghe cách
                      đọc mẫu
                    </span>
                  </div>
                </div>

                {/* Free answers only: what the system heard, right under the question. */}
                {!isScriptedExercise && resultHasSpeech && (
                  <HeardSentenceCard
                    transcript={currentSubmission?.aiFeedback?.transcript}
                    words={currentSubmission?.aiFeedback?.words}
                    correctedSentence={
                      currentSubmission?.aiFeedback?.correctedSentence
                    }
                    ipa={wordIpa}
                    onPlaySample={handlePlayIsolatedWordSample}
                    onSelectWord={openDictionary}
                  />
                )}
              </div>

              {/* Collapsible Guidelines Drawer */}
              <div className="mt-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setShowTipsDrawer((v) => !v)}
                  className="w-full flex items-center justify-between text-sm font-black text-slate-800 dark:text-slate-200 hover:text-slate-900 dark:hover:text-slate-100 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <HelpCircle
                      size={15}
                      className="text-amber-600 dark:text-amber-400"
                    />
                    <span>Tiêu chuẩn đánh giá phát âm &amp; Mẹo thu âm</span>
                  </span>
                  <span className="flex items-center gap-1 text-xs font-bold text-slate-600 dark:text-slate-400">
                    {showTipsDrawer ? "Thu gọn" : "Xem hướng dẫn"}
                    <ChevronDown
                      size={14}
                      className={`transition-transform duration-200 ${
                        showTipsDrawer ? "rotate-180" : ""
                      }`}
                    />
                  </span>
                </button>

                {showTipsDrawer && (
                  <div className="mt-2.5 border-t border-slate-100 dark:border-slate-800 pt-2.5 space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 animate-in fade-in duration-150">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <p className="font-black text-sm text-slate-900 dark:text-slate-100">
                          1. Độ chính xác
                        </p>
                        <p className="text-sm sm:text-sm text-slate-600 dark:text-slate-400 font-medium mt-1 leading-relaxed">
                          Đọc rõ từng từ, đặc biệt là âm cuối (ending sounds).
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <p className="font-black text-sm text-slate-900 dark:text-slate-100">
                          2. Độ lưu loát
                        </p>
                        <p className="text-sm sm:text-sm text-slate-600 dark:text-slate-400 font-medium mt-1 leading-relaxed">
                          Giữ nhịp điệu tự nhiên, không ngập ngừng quá lâu.
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <p className="font-black text-sm text-slate-900 dark:text-slate-100">
                          3. Độ toàn vẹn
                        </p>
                        <p className="text-sm sm:text-sm text-slate-600 dark:text-slate-400 font-medium mt-1 leading-relaxed">
                          Không bỏ sót từ ngữ nào trong câu văn mẫu.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Right Panel: Unified Assessment Studio */}
            <section className="w-full lg:h-full p-4 sm:p-5 lg:p-6 flex flex-col justify-between lg:overflow-y-auto bg-slate-50/40 lg:min-h-0">
              <PronunciationReportCard
                phase={phase}
                submission={currentSubmission}
                targetText={exercise.targetText || ""}
                scripted={["READ_ALOUD", "PRONUNCIATION_DRILL"].includes(String(exercise.taskType ?? "READ_ALOUD"))}
                userAudioUrl={audioUrl}
                qualityWarning={qualityWarning}
                liveHint={liveHintId ? LIVE_HINT_TEXT[liveHintId] : null}
                recordingSeconds={recordingSeconds}
                maxRecordingSeconds={responseSeconds}
                canvasRef={canvasRef}
                uploadProgress={uploadProgress}
                onStartRecording={startRecording}
                onStopRecording={stopRecording}
                onCancelRecording={handleCancelRecording}
                onRetryRecord={handleRetryRecord}
                onRetrySubmit={handleRetrySubmit}
                quotaNotice={quotaNotice?.exerciseId === exerciseId ? quotaNotice.quota : null}
                isPreviewReady={Boolean(audioBlob)}
                onNextExercise={handleNextExercise}
                onSelectWord={openDictionary}
                onPlaySample={handlePlayIsolatedWordSample}
                ttsAccent={ttsAccent}
                ttsRate={ttsRate}
                referenceAudioUrl={referenceAudioUrl}
                isNextAvailable={isNextAvailable}
                isProlongedProcessing={isProlongedProcessing}
              />
              {phase === "COMPLETED" &&
                previousAttempt &&
                currentSubmission?.overallScore != null && (
                  <AttemptComparisonPanel
                    currentScore={currentSubmission.overallScore}
                    previousScore={previousAttempt.overallScore}
                    current={currentSubmission.aiFeedback}
                    previous={previousDetail?.id === previousAttempt.id ? previousDetail.aiFeedback : undefined}
                    scripted={isScriptedExercise}
                    targetText={exercise.targetText || ""}
                    currentNotes={savedRecordingNotes(currentSubmission.audioQuality)}
                    previousNotes={
                      previousDetail?.id === previousAttempt.id
                        ? savedRecordingNotes(previousDetail.audioQuality)
                        : []
                    }
                    onSelectWord={openDictionary}
                  />
                )}
            </section>
          </main>
        )}

        {/* 3. Full-Width Bottom Action Dock */}
        <footer className="w-full h-[calc(3.5rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 shrink-0 shadow-sm z-30 select-none">
          {/* Left: Quick utilities */}
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            <ReportIssueButton
              labelFromSm
              area="SPEAKING"
              context={{
                route:
                  typeof window !== "undefined"
                    ? window.location.pathname
                    : undefined,
                sourceType: "SPEAKING_EXERCISE",
                sourceId: exercise?.id,
                context: {
                  exerciseTitle: exercise?.title,
                  targetText: exercise?.targetText,
                },
              }}
            />

            {/* Tra từ */}
            <button
              type="button"
              onClick={handleDictionaryLookup}
              aria-label="Tra từ"
              className="hidden min-[360px]:inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 px-3 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Bôi đen một từ tiếng Anh rồi bấm để tra cứu"
            >
              <BookOpen size={15} className="text-sky-600 dark:text-sky-400" />
              <span className="hidden sm:inline">Tra từ</span>
            </button>

            {/* Lưu bài luyện */}
            <button
              type="button"
              onClick={() => {
                setIsSaved((prev) => {
                  const next = !prev;
                  showToast(
                    next
                      ? "Đã lưu bài luyện vào danh sách ôn tập."
                      : "Đã bỏ lưu bài luyện.",
                  );
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold px-3 py-1.5 rounded-xl transition cursor-pointer ${
                isSaved
                  ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                  : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
              title={
                isSaved ? "Bỏ lưu bài tập" : "Lưu bài tập để luyện lại sau"
              }
              aria-label={isSaved ? "Bỏ lưu bài tập" : "Lưu bài tập"}
            >
              <Star
                size={15}
                className={
                  isSaved ? "fill-amber-500 text-amber-700 dark:text-amber-400" : "text-amber-700 dark:text-amber-400"
                }
              />
              <span className="hidden sm:inline">
                {isSaved ? "Đã lưu" : "Lưu bài"}
              </span>
            </button>
          </div>

          {/* Center Toast Feedback Message */}
          {toastMessage && (
            <div className="absolute left-1/2 -translate-x-1/2 bottom-18 z-50 rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-bold shadow-lg animate-in fade-in zoom-in-95 duration-150">
              {toastMessage}
            </div>
          )}

          {/* Right Navigation Dock */}
          {/* Phones (320-412px) hold only icons and short labels here: the full labels ran past the screen (responsive crawl 2026-11-10). */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            {previousExerciseId && (
              <button
                type="button"
                onClick={() => {
                  const params = new URLSearchParams();
                  if (practiceSetKey) params.set("set", practiceSetKey);
                  const query = params.toString() ? `?${params.toString()}` : "";
                  router.push(`/speaking/${previousExerciseId}${query}`);
                }}
                disabled={phase === "RECORDING" || isAnalyzing}
                aria-label="Câu trước"
                className="min-h-11 shrink-0 px-3 sm:px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors text-xs sm:text-sm inline-flex items-center gap-1 disabled:cursor-not-allowed"
              >
                <ArrowLeft size={14} aria-hidden="true" /><span className="hidden sm:inline"> Câu trước</span>
              </button>
            )}
            {/* Below 640px the header's "Thoát" does the same, so this one is hidden. */}
            <button
              type="button"
              onClick={() => confirmExit(exitHref)}
              className="hidden sm:inline-flex px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors text-xs sm:text-sm"
            >
              ← Danh sách bài
            </button>

            {/* Contextual Action Button */}
            {isAnalyzing ? (
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-bold shadow-xs">
                <Loader2 size={16} className="animate-spin text-amber-600" />
                <span>
                  {phase === "REQUESTING_UPLOAD"
                    ? "Khởi tạo tải lên..."
                    : phase === "UPLOADING"
                      ? `Đang tải lên ${uploadProgress}%`
                      : phase === "FINALIZING"
                        ? "Đang xác thực..."
                        : phase === "POLLING"
                          ? "Đang chấm điểm..."
                          : "Đang phân tích..."}
                </span>
              </div>
            ) : phase === "READY" && !audioBlob ? (
              <button
                type="button"
                onClick={() => void startRecording()}
                className="px-4 sm:px-5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold shadow-xs hover:shadow-sm active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5 text-xs sm:text-sm"
              >
                <Mic size={15} aria-hidden="true" />
                <span className="sm:hidden">Thu âm</span>
                <span className="hidden sm:inline">Bắt đầu thu âm</span>
                <kbd className="hidden sm:inline px-1.5 py-0.5 rounded bg-amber-600/60 font-mono text-xs text-white">
                  Space
                </kbd>
              </button>
            ) : phase === "READY" && audioBlob ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRetryRecord}
                  aria-label="Thu lại"
                  className="min-h-11 px-3 sm:px-3.5 py-1.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 transition-all hover:bg-slate-50"
                >
                  <RotateCcw size={14} aria-hidden="true" /><span className="hidden sm:inline">Thu lại</span>
                </button>
                <button
                  type="button"
                  onClick={() => void submitPreparedRecording()}
                  className="px-4 sm:px-5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-xs transition-all cursor-pointer inline-flex items-center gap-1.5 text-xs sm:text-sm"
                >
                  <Mic size={15} aria-hidden="true" /> Gửi đánh giá
                </button>
              </div>
            ) : phase === "RECORDING" ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCancelRecording}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-slate-600 hover:text-rose-600 hover:border-rose-300 font-bold transition-all text-xs sm:text-sm cursor-pointer inline-flex items-center gap-1 active:scale-95"
                  title="Hủy lượt thu âm này"
                  aria-label="Hủy lượt thu âm này"
                >
                  <X size={14} className="text-rose-500" aria-hidden="true" />
                  <span className="hidden sm:inline">Hủy</span>
                </button>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="px-4 sm:px-5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold shadow-xs hover:shadow-sm active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5 text-xs sm:text-sm animate-pulse"
                >
                  <StopCircle size={15} aria-hidden="true" />
                  <span className="sm:hidden">Dừng</span>
                  <span className="hidden sm:inline">Dừng &amp; chấm điểm</span>
                  <kbd className="hidden sm:inline px-1.5 py-0.5 rounded bg-rose-700 font-mono text-xs text-white">
                    Space
                  </kbd>
                </button>
              </div>
            ) : phase === "COMPLETED" ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRetryRecord}
                  aria-label={missedCount > 0 ? `Đọc lại ${missedCount} từ chưa đạt` : "Ghi âm lại"}
                  className="min-h-11 px-3 sm:px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 transition-all shadow-xs hover:shadow-sm active:scale-95 cursor-pointer"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  {missedCount > 0 ? (
                    <>
                      <span className="sm:hidden">Đọc lại {missedCount} từ</span>
                      <span className="hidden sm:inline">Đọc lại {missedCount} từ chưa đạt</span>
                    </>
                  ) : (
                    <span className="hidden sm:inline">Ghi âm lại</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNextExercise}
                  className="px-4 sm:px-5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-xs hover:shadow-sm active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5 text-xs sm:text-sm"
                >
                  <span>
                    {isNextAvailable
                      ? activePracticeSet
                        ? "Câu tiếp theo"
                        : "Tiếp tục bài sau"
                      : "Về danh sách"}
                  </span>
                  <ArrowLeft
                    size={14}
                    className="rotate-180"
                    aria-hidden="true"
                  />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {phase === "FAILED" && audioBlob && quotaNotice?.exerciseId !== exerciseId && (
                  <button
                    type="button"
                    onClick={handleRetrySubmit}
                    className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 transition-all shadow-xs hover:shadow-sm active:scale-95 cursor-pointer"
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    <span className="sm:hidden">Gửi lại</span>
                    <span className="hidden sm:inline">Thử lại với bản ghi này</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRetryRecord}
                  className="px-4 sm:px-5 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-800 text-white font-bold shadow-xs hover:shadow-sm active:scale-95 transition-all cursor-pointer inline-flex items-center gap-1.5 text-xs sm:text-sm"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Thu lại</span>
                </button>
              </div>
            )}
          </div>
        </footer>

        {/* Scratchpad Notes Modal */}
        {showNotesModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl animate-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <StickyNote size={18} className="text-amber-500" />
                  Ghi chú phát âm
                </h3>
                <button
                  type="button"
                  onClick={() => setShowNotesModal(false)}
                  className="text-slate-600 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer dark:text-slate-400"
                >
                  <X size={16} />
                </button>
              </div>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ghi chú các từ cần luyện tập thêm, mẹo phát âm..."
                rows={6}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Ghi chú được lưu tự động trên thiết bị này.
              </p>
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowNotesModal(false)}
                  className="rounded-xl bg-slate-900 dark:bg-slate-800 text-white px-4 py-2 text-xs font-bold hover:bg-slate-800 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Interactive Word Dictionary Popup */}
        {selectedWordForLookup && (
          <WordDictionaryPopup
            word={selectedWordForLookup}
            onClose={() => setSelectedWordForLookup(null)}
            onPracticeWord={(w) => {
              handlePlayIsolatedWordSample(w);
            }}
            playbackRate={ttsRate}
          />
        )}

        {/* Shared Exit Confirmation Modal */}
        <PracticeExitConfirmDialog {...exitDialogProps} />
      </div>
    </PracticeShell>
  );
}
