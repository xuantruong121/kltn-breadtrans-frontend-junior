"use client";

import { PlanLockedScreen } from "@/components/practice/PlanLockedScreen";
import { LevelLockedScreen } from "@/components/practice/LevelLockDialog";
import { dependsOnLevel } from "@/lib/learning-path/levelLock";
import { classifyPracticeLoadError } from "@/lib/practice/practiceLoadErrorLogic";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import {
  use,
  useState,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type MouseEvent,
} from "react";
import { motion } from "framer-motion";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Lightbulb,
  Loader2,
  Lock,
  Play,
  Square,
  X,
} from "lucide-react";
import { quizService, AnswerDto } from "@/lib/api/services/quiz.service";
import { useAuthStore } from "@/stores/authStore";
import { AuthGateModal } from "@/components/auth/AuthGateModal";
import { ListeningComprehensionWorkspace } from "@/components/listening/ListeningComprehensionWorkspace";
import { PracticeLoadingScreen } from "@/components/practice/PracticeLoadingScreen";
import { PracticeExitConfirmDialog } from "@/components/practice/PracticeExitConfirmDialog";
import { PracticeHeader } from "@/components/practice/PracticeHeader";
import { usePracticeExitGuard } from "@/hooks/usePracticeExitGuard";
import { WordDictionaryPopup } from "@/components/speaking/WordDictionaryPopup";
import {
  isPremiumReadingForbiddenError,
  isPremiumListeningForbiddenError,
} from "@/modules/subscription/planLogic";
import toast from "react-hot-toast";
import {
  READING_AUTO_ADVANCE_MS,
  getUnansweredQuestionIndexes,
  readingPassageChanged,
  readingStepAfterAnswer,
} from "@/lib/reading/readingQuizUtils";
import { createReadingAttemptId } from "@/lib/reading/readingAttempt";
import { extractReadingDictionaryWord } from "@/lib/reading/readingDictionary";
import {
  buildReadingDraftKey,
  clearReadingDraft,
  loadReadingDraft,
  resolveReadingAttemptId,
  saveReadingDraft,
} from "@/lib/reading/readingDraft";
import { calculateProgressiveDictationFeedback } from "@/components/listening/listeningDictationUtils";
import { getApiErrorMessage } from "@/lib/utils/apiError";
import { quizDisplayTitle } from "@/lib/catalog/displayTitles";
import { optionGridClass } from "@/lib/practice/optionLayout";

export type QuizRouteContext = "listening" | "reading" | "exams";

function useHydration() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export default function TakeQuizPage(props: {
  params: Promise<{ id: string }>;
  routeContext?: QuizRouteContext;
}) {
  const params = use(props.params);
  const routeContext = props.routeContext ?? "listening";
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const quizId = parseInt(params.id);

  const hasMounted = useHydration();
  const { user } = useAuthStore();
  const [authModalDismissed, setAuthModalDismissed] = useState(false);
  const showAuthModal = hasMounted && !user && !authModalDismissed;

  const [answers, setAnswers] = useState<Record<number, string>>({});
  const readingAttemptIdRef = useRef<string | null>(null);
  const readingDraftScopeRef = useRef<string | null>(null);
  const skipNextDraftSaveRef = useRef(false);
  const [currentStep, setCurrentStep] = useState(0);
  // Reading: picking an answer opens the next question after a short pause.
  const readingAdvanceTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (readingAdvanceTimerRef.current !== null) window.clearTimeout(readingAdvanceTimerRef.current);
    },
    [],
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [dictationResults, setDictationResults] = useState<
    Record<number, { isChecked: boolean; isCorrect: boolean; diff: any[] }>
  >({});
  const [failedImageKeys, setFailedImageKeys] = useState<Set<string>>(
    new Set(),
  );
  const [showTipsModal, setShowTipsModal] = useState(false);
  const [mobileTab, setMobileTab] = useState<"passage" | "questions">(
    "passage",
  );
  // The question last drawn, and how many times the passage has changed since.
  const [seenStep, setSeenStep] = useState(0);
  const [passageTurns, setPassageTurns] = useState(0);
  // A new passage starts at its top; the page may be scrolled down at the answers.
  useEffect(() => {
    if (passageTurns > 0 && window.matchMedia("(max-width: 1023px)").matches) window.scrollTo({ top: 0 });
  }, [passageTurns]);
  const [passageFontSize, setPassageFontSize] = useState<"base" | "lg" | "xl">(
    "base",
  );
  const [showReadingTranslation, setShowReadingTranslation] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [selectedWordForLookup, setSelectedWordForLookup] = useState<
    string | null
  >(null);

  const {
    data: quiz,
    isLoading,
    error: quizError,
  } = useQuery({
    queryKey: ["quiz", quizId],
    queryFn: () => quizService.getQuizById(quizId),
    enabled: hasMounted && !!user && !Number.isNaN(quizId),
  });

  const submitMutation = useMutation({
    mutationFn: (payload: { answers: AnswerDto[]; clientAttemptId?: string }) =>
      quizService.submitQuiz(
        quizId,
        payload.answers,
        undefined,
        payload.clientAttemptId,
      ),
    onSuccess: (data) => {
      setSubmitError(null);
      if (quiz?.type === "BILINGUAL_READING" && user?.id) {
        clearReadingDraft(user.id, quizId);
      }
      // Invalidate gamification and profile cache to update Daily Quests instantly
      queryClient.invalidateQueries({ queryKey: ["myQuests"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["daily-quests"] });
      queryClient.invalidateQueries({ queryKey: ["user-stats", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["listeningPractices"] });
      queryClient.invalidateQueries({ queryKey: ["listening-practices"] });
      queryClient.invalidateQueries({ predicate: (q) => dependsOnLevel(q.queryKey) });

      // Redirect to analytics page
      const submissionRoute =
        routeContext === "reading"
          ? `/reading/submissions/${data.id}`
          : routeContext === "exams"
            ? `/exams/submissions/${data.id}`
            : `/listening/submissions/${data.id}`;
      router.push(submissionRoute);
    },
    onError: (error: any) => {
      const message = getApiErrorMessage(
        error,
        "Không thể nộp bài lúc này. Vui lòng thử lại.",
      );
      setSubmitError(message);
      toast.error(message);
    },
  });

  const loadedQuizType = quiz?.type;
  const isReading = loadedQuizType === "BILINGUAL_READING";
  const loadedQuizQuestions = quiz?.questions;
  const readingDraftKey =
    isReading && user?.id ? buildReadingDraftKey(user.id, quizId) : null;

  useEffect(() => {
    if (!hasMounted) return;
    if (!isReading || !user?.id) {
      readingDraftScopeRef.current = null;
      readingAttemptIdRef.current = null;
      return;
    }
    if (
      !quiz ||
      !readingDraftKey ||
      readingDraftScopeRef.current === readingDraftKey
    ) {
      return;
    }

    readingDraftScopeRef.current = readingDraftKey;
    const draft = loadReadingDraft({
      userId: user.id,
      quizId,
      questions: loadedQuizQuestions ?? [],
    });
    skipNextDraftSaveRef.current = true;
    setAnswers(draft?.answers ?? {});
    readingAttemptIdRef.current = resolveReadingAttemptId(draft);
  }, [
    hasMounted,
    isReading,
    user?.id,
    quiz,
    quizId,
    readingDraftKey,
    loadedQuizQuestions,
  ]);

  useEffect(() => {
    if (
      !hasMounted ||
      !isReading ||
      !user?.id ||
      !readingDraftKey ||
      readingDraftScopeRef.current !== readingDraftKey ||
      !readingAttemptIdRef.current
    ) {
      return;
    }
    if (skipNextDraftSaveRef.current) {
      skipNextDraftSaveRef.current = false;
      return;
    }

    saveReadingDraft({
      version: 1,
      userId: user.id,
      quizId,
      clientAttemptId: readingAttemptIdRef.current,
      answers,
      savedAt: new Date().toISOString(),
    });
  }, [answers, hasMounted, isReading, user?.id, quizId, readingDraftKey]);
  const isListening = quiz?.type === "LISTENING_PRACTICE";
  const reviewQuestionIds = useMemo(() => {
    if (searchParams.get("review") !== "wrong") return [];
    return (searchParams.get("questionIds") || "")
      .split(",")
      .map((value) => Number(value))
      .filter(
        (value, index, values) =>
          Number.isInteger(value) &&
          value > 0 &&
          values.indexOf(value) === index,
      );
  }, [searchParams]);
  const isWrongAnswerReview = isListening && reviewQuestionIds.length > 0;
  const backHref =
    (isListening
      ? "/listening"
      : isReading
        ? "/reading"
        : routeContext === "exams"
          ? "/exams"
          : "/listening");
  const currentQuizRoute =
    routeContext === "reading"
      ? `/reading/${quizId}`
      : routeContext === "exams"
        ? `/exams/${quizId}`
        : `/listening/${quizId}`;

  const [minLaunchReady, setMinLaunchReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setMinLaunchReady(true), 350);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hides the translation when the learner moves to another step
    setShowReadingTranslation(false);
  }, [currentStep, quizId]);

  // Single ownership: TakeQuizPage owns exit guard only when NOT listening
  const shouldConfirmExit = !submitMutation.isSuccess;
  const { confirmExit, exitDialogProps } = usePracticeExitGuard({
    shouldConfirmExit,
    defaultFallbackUrl: backHref,
    // Nothing to lose before the exercise loads, and a lock screen's links must work.
    enabled: !isListening && hasMounted && !!user && Boolean(quiz),
  });
  const handleExitRequest = (event?: MouseEvent) => {
    event?.preventDefault();
    event?.stopPropagation();
    confirmExit(backHref);
  };

  if (hasMounted && !user) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
        <Loader2 className="animate-spin text-blue-600 mb-4" size={36} />
        <p className="text-sm font-bold text-slate-600">
          Đang chuyển hướng đăng nhập...
        </p>
        <AuthGateModal
          isOpen={showAuthModal}
          onClose={() => {
            setAuthModalDismissed(true);
            router.push("/listening");
          }}
          targetLabel="bài luyện tập này"
          targetRoute={currentQuizRoute}
          onOpenLogin={() => router.push("/login")}
          onOpenRegister={() => router.push("/register")}
        />
      </div>
    );
  }

  const isReadingForbidden = isPremiumReadingForbiddenError(quizError);
  const isListeningForbidden = isPremiumListeningForbiddenError(quizError);

  if (isReadingForbidden || isListeningForbidden) {
    const skillLabel = isListeningForbidden
      ? "bài luyện nghe"
      : "bài luyện đọc";
    const backRoute = isListeningForbidden ? "/listening" : "/reading";

    return (
      <div className="min-h-dvh flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 text-center">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/80 rounded-2xl p-6 sm:p-8 shadow-lg text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center mx-auto text-amber-700 dark:text-amber-400">
            <Lock className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300">
              Plus
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-2">
              Nội dung dành cho PLUS
            </h2>
            <p className="text-sm sm:text-sm text-slate-600 dark:text-slate-400 mt-2">
              {`Nội dung ${skillLabel} này thuộc gói Plus. Nâng cấp gói để mở khóa toàn bộ bài luyện và nội dung nâng cao.`}
            </p>
          </div>
          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => router.push(backRoute)}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold transition cursor-pointer"
            >
              Quay lại danh sách
            </button>
            <button
              type="button"
              onClick={() => router.push("/plans?highlight=plus")}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm shadow-sm transition cursor-pointer"
            >
              Xem gói Plus
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isLoading || !hasMounted) {
    return (
      <div className="flex items-center justify-center h-full min-h-[50vh] py-12">
        <PracticeLoadingScreen
          skill={isReading ? "reading" : undefined}
          className="max-w-4xl"
        />
      </div>
    );
  }

  if (!quiz) {
    const loadError = classifyPracticeLoadError(quizError);
    if (loadError?.kind === "LEVEL_LOCKED")
      return (
        <LevelLockedScreen
          lock={loadError}
          backHref={props.routeContext === "reading" ? "/reading" : "/listening"}
        />
      );
    if (loadError?.kind === "LOCKED")
      return (
        <PlanLockedScreen
          plan={loadError.requiredPlan}
          backHref={props.routeContext === "reading" ? "/reading" : "/listening"}
        />
      );
    return (
      <div className="flex flex-col items-center p-12 text-center">
        <p className="text-base font-bold text-slate-800 dark:text-slate-200">
          {loadError?.kind === "AUTH"
            ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để mở bài luyện."
            : loadError?.kind === "FAILED"
              ? "Chưa tải được bài luyện. Vui lòng tải lại trang."
              : "Không tìm thấy bài tập"}
        </p>
        {loadError?.kind === "AUTH" && (
          <button
            type="button"
            onClick={() => router.push("/login")}
            className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-amber-500 px-5 text-sm font-extrabold text-white hover:bg-amber-600 cursor-pointer"
          >
            Đăng nhập lại
          </button>
        )}
      </div>
    );
  }

  // Delegate LISTENING_PRACTICE exclusively to ListeningComprehensionWorkspace.
  // The selected exercise opens directly in its usable workspace; no redundant
  // preparation/start screen is shown for normal Listening practice.
  if (quiz.type === "LISTENING_PRACTICE") {
    return (
      <ListeningComprehensionWorkspace
        quiz={quiz}
        reviewOnly={isWrongAnswerReview}
        reviewQuestionIds={reviewQuestionIds}
      />
    );
  }

  const questions = quiz.questions || [];
  const currentQuestion = questions[currentStep];
  // Every way of changing the question (auto-advance, arrows, number buttons,
  // jump to an unanswered one) ends here: when there is something new to read,
  // a phone shows the passage first. Set during render, so no frame shows the
  // new answers without their text.
  if (seenStep !== currentStep) {
    setSeenStep(currentStep);
    if (isReading && readingPassageChanged(questions, seenStep, currentStep)) {
      setMobileTab("passage");
      setPassageTurns((n) => n + 1);
    }
  }
  const rawPassage =
    currentQuestion?.content?.passage ||
    questions.find((q: any) => q.content?.passage)?.content?.passage ||
    "";
  const activePassage = rawPassage
    .replace(
      /^(ARTICLE|PASSAGE|EMAIL|MEMO|LETTER|NOTICE|ADVERTISEMENT|CONVERSATION):\s*/i,
      "",
    )
    .trim();
  const readingTranslation =
    typeof currentQuestion?.content?.translation === "string"
      ? currentQuestion.content.translation.trim()
      : "";

  // Reading and generic quiz routes share the same 350ms launch gate.
  if (!minLaunchReady || (!currentQuestion && questions.length > 0)) {
    return (
      <div className="flex items-center justify-center h-full min-h-[50vh] py-12">
        <PracticeLoadingScreen
          skill={isReading ? "reading" : undefined}
          className="max-w-4xl"
        />
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="mx-auto max-w-2xl py-20 text-center">
        <p className="text-base font-bold text-slate-700 dark:text-slate-300">
          Bài tập này chưa có câu hỏi nào.
        </p>
        <button
          type="button"
          onClick={() => confirmExit(backHref)}
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-extrabold text-white hover:bg-blue-700 cursor-pointer"
        >
          Quay lại danh sách
        </button>
      </div>
    );
  }
  const skillLabel = quiz.bilingualContent?.skillLabel || "TOEIC";
  const sectionLabel = currentQuestion?.content?.section;

  const handleNext = () => {
    if (currentStep < questions.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      if (isReading) {
        const unansweredIndexes = getUnansweredQuestionIndexes(
          questions,
          answers,
        );
        if (unansweredIndexes.length > 0) {
          const questionNumbers = unansweredIndexes.map((index) => index + 1);
          const message = `Bạn còn ${unansweredIndexes.length} câu chưa trả lời: ${questionNumbers.join(", ")}.`;
          setSubmitError(message);
          toast.error(message);
          const firstUnanswered = unansweredIndexes[0];
          setCurrentStep(firstUnanswered);
          setMobileTab("questions");
          requestAnimationFrame(() => {
            document
              .querySelector<HTMLButtonElement>(
                `[data-reading-question-index="${firstUnanswered}"]`,
              )
              ?.focus();
          });
          return;
        }
      }

      const payload: AnswerDto[] = isReading
        ? questions.map((question: any) => ({
            questionId: question.id,
            answer: answers[question.id],
          }))
        : Object.keys(answers).map((qId) => ({
            questionId: parseInt(qId),
            answer: answers[parseInt(qId)],
          }));
      const clientAttemptId = isReading
        ? (readingAttemptIdRef.current ?? createReadingAttemptId())
        : undefined;
      readingAttemptIdRef.current =
        clientAttemptId ?? readingAttemptIdRef.current;
      submitMutation.mutate({ answers: payload, clientAttemptId });
    }
  };

  const handleReadingDictionaryLookup = () => {
    const selection = window.getSelection()?.toString() ?? "";
    const word = extractReadingDictionaryWord(selection);
    if (!word) {
      toast("Bôi đen một từ tiếng Anh, rồi chọn Tra từ.");
      return;
    }
    setSelectedWordForLookup((current) => (current === word ? current : word));
  };

  const playAudio = (text: string, rate: number = 1) => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();

      if (isPlaying && playbackRate === rate) {
        setIsPlaying(false);
        return;
      }

      setPlaybackRate(rate);
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.rate = rate;

      utterance.onstart = () => setIsPlaying(true);
      utterance.onend = () => setIsPlaying(false);
      utterance.onerror = () => setIsPlaying(false);

      window.speechSynthesis.speak(utterance);
    }
  };

  const WORD_TO_NUMBER: Record<string, string> = {
    zero: "0",
    one: "1",
    two: "2",
    three: "3",
    four: "4",
    five: "5",
    six: "6",
    seven: "7",
    eight: "8",
    nine: "9",
    ten: "10",
    eleven: "11",
    twelve: "12",
    thirteen: "13",
    fourteen: "14",
    fifteen: "15",
    sixteen: "16",
    seventeen: "17",
    eighteen: "18",
    nineteen: "19",
    twenty: "20",
    thirty: "30",
    forty: "40",
    fifty: "50",
    sixty: "60",
  };

  const normalizeStr = (str: string) => {
    const cleaned = str
      .toLowerCase()
      .replace(/[.,!?]/g, "")
      .replace(/-/g, " ")
      .trim();
    return cleaned
      .split(/\s+/)
      .map((w) => WORD_TO_NUMBER[w] || w)
      .join(" ");
  };

  const handleCheckDictation = () => {
    const userAnswer = answers[currentQuestion.id] || "";
    const correctAnswer =
      currentQuestion.content?.correctAnswer ||
      currentQuestion.content?.correct ||
      "";

    // Clean strings for comparison
    const userWords = normalizeStr(userAnswer).split(/\s+/).filter(Boolean);
    const correctWords = normalizeStr(correctAnswer)
      .split(/\s+/)
      .filter(Boolean);

    let isCorrect = true;
    const diff = userWords.map((word, idx) => {
      const correctWord = correctWords[idx];
      if (word !== correctWord) {
        isCorrect = false;
        return { word, status: "wrong" };
      }
      return { word, status: "correct" };
    });

    if (userWords.length !== correctWords.length) {
      isCorrect = false;
    }

    setDictationResults({
      ...dictationResults,
      [currentQuestion.id]: { isChecked: true, isCorrect, diff },
    });
  };

  const isLastStep = currentStep === questions.length - 1;

  if (questions.length === 0) {
    return (
      <div className="text-center p-12 dark:text-slate-400">
        Đề thi này chưa có câu hỏi nào.
      </div>
    );
  }

  return (
    <div className="w-full min-h-dvh flex flex-col bg-slate-50 dark:bg-slate-950 font-sans">
      <PracticeHeader
        title={quizDisplayTitle(quiz.id, quiz.title)}
        category={isReading ? "Đọc hiểu" : skillLabel}
        positionText={`Câu ${currentStep + 1}/${questions.length}`}
        onExit={handleExitRequest}
        exitLabel={isReading ? "Thoát bài đọc" : "Thoát"}
        statusContent={
          <div className="hidden sm:flex items-center gap-2 bg-slate-800 border border-slate-700 px-3 py-1 rounded-lg shrink-0">
            <div className="w-16 bg-slate-700 h-1.5 rounded-full overflow-hidden">
              <motion.div
                className="bg-sky-400 h-full"
                initial={{ width: 0 }}
                animate={{
                  width: `${((currentStep + 1) / questions.length) * 100}%`,
                }}
              />
            </div>
            <span className="text-xs font-bold text-sky-300">
              {currentStep + 1}/{questions.length}
            </span>
          </div>
        }
        additionalActions={
          <button
            type="button"
            onClick={() => setShowTipsModal(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700 text-xs font-semibold hover:text-white transition-colors cursor-pointer"
            title={isReading ? "Xem mẹo đọc hiểu" : "Xem phím tắt & mẹo"}
            aria-label={isReading ? "Xem mẹo đọc hiểu" : "Xem phím tắt & mẹo"}
          >
            <Lightbulb
              size={14}
              className="text-amber-400 shrink-0"
              aria-hidden="true"
            />
            <span className="hidden md:inline">
              {isReading ? "Mẹo đọc hiểu" : "Mẹo làm bài"}
            </span>
          </button>
        }
      />

      <div
        className={`mx-auto w-full space-y-5 pb-20 px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 flex-1 ${
          isReading ? "max-w-[1560px] lg:pb-6" : "max-w-7xl"
        }`}
      >
        {isReading ? (
          <>
            {/* Mobile Segmented Tab Switcher (Visible only on < lg) */}
            <div className="lg:hidden flex items-center bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setMobileTab("passage")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                  mobileTab === "passage"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs font-black"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <FileText size={15} />
                <span>Đoạn văn bài đọc</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("questions")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                  mobileTab === "questions"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs font-black"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <CheckCircle2 size={15} />
                <span>
                  Câu hỏi ({currentStep + 1}/{questions.length})
                </span>
              </button>
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
              >
                {submitError}
              </div>
            )}

            {/* READING SPLIT-SCREEN WORKSPACE: 2 COLUMNS (Left: Dominant Passage ~65%, Right: Compact Question & Answers ~35%) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT PANE: READING PASSAGE CARD (EXPANDED TO DOMINATE) */}
              <div
                className={`col-span-12 lg:col-span-7 xl:col-span-8 ${
                  mobileTab === "questions" ? "hidden lg:block" : "block"
                }`}
              >
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-sm flex flex-col lg:sticky lg:top-20 max-h-[calc(100vh-180px)] min-h-[560px] lg:max-h-[calc(100dvh-6.5rem)] lg:min-h-[min(560px,calc(100dvh-6.5rem))]">
                  {/* Passage Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="size-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center border border-emerald-200 dark:border-emerald-900/60 shrink-0">
                        <BookOpen size={16} aria-hidden="true" />
                      </div>
                      <div>
                        <h2 className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                          Đoạn văn bài đọc
                        </h2>
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Đối chiếu nội dung để chọn đáp án chính xác
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleReadingDictionaryLookup}
                      className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-2 text-xs font-bold text-sky-700 transition-colors hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 sm:px-3 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-300 dark:hover:bg-sky-950/50"
                      title="Bôi đen một từ tiếng Anh rồi tra từ"
                      aria-label="Tra từ đang được bôi đen trong đoạn văn"
                    >
                      <BookOpen size={15} aria-hidden="true" />
                      <span className="hidden sm:inline">Tra từ</span>
                    </button>

                    {readingTranslation && (
                      <button
                        type="button"
                        onClick={() =>
                          setShowReadingTranslation((visible) => !visible)
                        }
                        className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs font-bold text-emerald-700 transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 sm:px-3 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
                        aria-expanded={showReadingTranslation}
                      >
                        {showReadingTranslation
                          ? "Ẩn bản dịch"
                          : "Xem bản dịch"}
                      </button>
                    )}

                    {/* Reading Font Size Adjuster */}
                    <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-600 dark:text-slate-300">
                      <button
                        type="button"
                        onClick={() => setPassageFontSize("base")}
                        className={`px-2 py-0.5 rounded-lg transition-colors cursor-pointer ${
                          passageFontSize === "base"
                            ? "bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-400 shadow-2xs font-black"
                            : "hover:text-slate-900 dark:hover:text-slate-100"
                        }`}
                        title="Cỡ chữ vừa"
                      >
                        A
                      </button>
                      <button
                        type="button"
                        onClick={() => setPassageFontSize("lg")}
                        className={`px-2 py-0.5 rounded-lg transition-colors cursor-pointer text-sm ${
                          passageFontSize === "lg"
                            ? "bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-400 shadow-2xs font-black"
                            : "hover:text-slate-900 dark:hover:text-slate-100"
                        }`}
                        title="Cỡ chữ lớn"
                      >
                        A+
                      </button>
                      <button
                        type="button"
                        onClick={() => setPassageFontSize("xl")}
                        className={`px-2 py-0.5 rounded-lg transition-colors cursor-pointer text-base ${
                          passageFontSize === "xl"
                            ? "bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-400 shadow-2xs font-black"
                            : "hover:text-slate-900 dark:hover:text-slate-100"
                        }`}
                        title="Cỡ chữ rất lớn"
                      >
                        A++
                      </button>
                    </div>
                  </div>

                  {/* Illustration Image if provided */}
                  {currentQuestion.content?.imageUrl &&
                    !failedImageKeys.has(
                      `${currentQuestion.id}:${currentQuestion.content.imageUrl}`,
                    ) && (
                      <div className="mb-4 shrink-0 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2 shadow-2xs">
                        <img
                          src={currentQuestion.content.imageUrl}
                          alt={
                            currentQuestion.content.imageAlt ||
                            "Hình minh họa ngữ cảnh bài đọc"
                          }
                          loading="eager"
                          className="max-h-[220px] w-full object-contain rounded-xl"
                          onError={() =>
                            setFailedImageKeys((prev) =>
                              new Set(prev).add(
                                `${currentQuestion.id}:${currentQuestion.content.imageUrl}`,
                              ),
                            )
                          }
                        />
                      </div>
                    )}

                  {/* Scrollable Passage Text with Pro Max Typography */}
                  {/* Keyed on the passage, so a new one is read from its first line. */}
                  <div key={activePassage} className="overflow-y-auto flex-1 pr-3 space-y-4">
                    <div
                      className={`font-medium tracking-[0.01em] text-slate-900 dark:text-slate-100 whitespace-pre-line ${
                        passageFontSize === "base"
                          ? "text-[23px] sm:text-[26px] leading-[1.8] sm:leading-[2.5rem]"
                          : passageFontSize === "lg"
                            ? "text-[27px] sm:text-[30px] leading-[1.8] sm:leading-[2.85rem]"
                            : "text-[31px] sm:text-[35px] leading-[1.8] sm:leading-[3.25rem]"
                      }`}
                    >
                      {activePassage ||
                        "Không tìm thấy nội dung bài đọc cho câu hỏi này."}
                    </div>
                    {showReadingTranslation && readingTranslation && (
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm leading-relaxed text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-100">
                        <p className="mb-1 text-sm font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                          Bản dịch hỗ trợ
                        </p>
                        <p className="whitespace-pre-line">
                          {readingTranslation}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Mobile Navigation CTA to Switch to Questions */}
                  <div className="lg:hidden pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 shrink-0">
                    <button
                      type="button"
                      onClick={() => setMobileTab("questions")}
                      className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-sm shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Chuyển sang trả lời câu hỏi</span>
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </div>

              {/* RIGHT PANE: UNIFIED COMPACT QUESTION & OPTIONS CARD */}
              <div
                className={`col-span-12 lg:col-span-5 xl:col-span-4 ${
                  mobileTab === "passage" ? "hidden lg:block" : "block"
                }`}
              >
                <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col justify-between lg:sticky lg:top-20 max-h-[calc(100vh-180px)] min-h-[560px] lg:max-h-[calc(100dvh-6.5rem)] lg:min-h-[min(560px,calc(100dvh-6.5rem))]">
                  {/* TOP: Question Status Bar & Compact Question Numbers Matrix */}
                  <div className="space-y-2.5 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                          {sectionLabel ||
                            `Câu ${currentStep + 1} / ${questions.length}`}
                        </span>
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
                          • {Object.keys(answers).length}/{questions.length} đã
                          làm
                        </span>
                      </div>
                      <span className="text-xs font-extrabold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                        Chọn 1 đáp án
                      </span>
                    </div>

                    {/* Compact Question Matrix Pills */}
                    <div className="flex flex-wrap gap-1.5">
                      {questions.map((q: any, idx: number) => {
                        const isCurrent = idx === currentStep;
                        const isAnswered = !!answers[q.id];
                        return (
                          <button
                            key={q.id || idx}
                            type="button"
                            data-reading-question-index={idx}
                            onClick={() => {
                              setCurrentStep(idx);
                              setMobileTab("questions");
                            }}
                            className={`size-7 rounded-lg font-bold text-xs transition-all flex items-center justify-center cursor-pointer border ${
                              isCurrent
                                ? "bg-amber-500 text-white border-amber-600 shadow-2xs font-black ring-2 ring-amber-400/30"
                                : isAnswered
                                  ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800 font-bold"
                                  : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                            }`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* MIDDLE: Active Question Title & Compact Stacked Options */}
                  <div className="@container py-3 flex-1 overflow-y-auto pr-1 space-y-3">
                    <h3 className="text-sm sm:text-base font-extrabold leading-snug text-slate-900 dark:text-slate-100">
                      {currentQuestion.content?.text ||
                        "Đọc bài và chọn đáp án chính xác:"}
                    </h3>

                    {/* Choices: two columns when every option is short (lib/practice/optionLayout). */}
                    <div className={`${optionGridClass(currentQuestion.content?.options || [])} gap-2 pt-0.5`}>
                      {(
                        currentQuestion.content?.options || ["A", "B", "C", "D"]
                      ).map((opt: string, i: number) => {
                        const letter = String.fromCharCode(65 + i);
                        const isSelected = answers[currentQuestion.id] === opt;
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() => {
                              setAnswers({
                                ...answers,
                                [currentQuestion.id]: opt,
                              });
                              setSubmitError(null);
                              // Move on by itself (owner 2026-11-24); the last
                              // question stays so "Nộp bài" can be pressed.
                              const next = readingStepAfterAnswer(currentStep, questions.length);
                              if (readingAdvanceTimerRef.current !== null) {
                                window.clearTimeout(readingAdvanceTimerRef.current);
                                readingAdvanceTimerRef.current = null;
                              }
                              if (next !== null) {
                                const from = currentStep;
                                readingAdvanceTimerRef.current = window.setTimeout(() => {
                                  readingAdvanceTimerRef.current = null;
                                  // Only if the learner did not move meanwhile.
                                  setCurrentStep((step) => (step === from ? next : step));
                                }, READING_AUTO_ADVANCE_MS);
                              }
                            }}
                            className={`w-full py-2.5 px-3.5 sm:py-3 sm:px-4 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                              isSelected
                                ? "border-amber-500 bg-amber-50/80 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100 font-semibold shadow-2xs"
                                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-700 dark:text-slate-200 hover:border-amber-300 dark:hover:border-amber-600 hover:bg-slate-50/60 dark:hover:bg-slate-800/60"
                            }`}
                          >
                            <span
                              className={`size-7 rounded-lg font-black text-xs sm:text-sm flex items-center justify-center shrink-0 border transition-colors mt-0.5 ${
                                isSelected
                                  ? "bg-amber-500 text-white border-amber-600"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                              }`}
                            >
                              {letter}
                            </span>
                            <span className="text-sm sm:text-[15px] font-semibold leading-relaxed break-words">
                              {opt}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* BOTTOM: Compact Navigation Bar & Subtle Reward Text */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 shrink-0">
                    <div className="flex items-center justify-between gap-2 min-h-[38px]">
                      <button
                        type="button"
                        onClick={() => {
                          if (currentStep > 0) setCurrentStep(currentStep - 1);
                        }}
                        className={`px-3.5 py-2 rounded-xl font-bold text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer flex items-center gap-1 ${currentStep === 0 ? "invisible" : ""}`}
                      >
                        <ChevronLeft size={14} />
                        <span>Câu trước</span>
                      </button>

                      {answers[currentQuestion?.id] ? (
                        <motion.button
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          whileHover={{ scale: 1.01 }}
                          whileTap={{ scale: 0.99 }}
                          onClick={handleNext}
                          disabled={submitMutation.isPending}
                          className={`flex items-center gap-1.5 text-white text-xs sm:text-sm font-black px-4 py-2 rounded-xl shadow-xs cursor-pointer ${
                            isLastStep
                              ? "bg-emerald-600 hover:bg-emerald-700"
                              : "bg-amber-500 hover:bg-amber-600"
                          }`}
                        >
                          {submitMutation.isPending ? (
                            <Loader2 className="animate-spin" size={15} />
                          ) : isLastStep ? (
                            <>
                              Nộp bài{" "}
                              <CheckCircle2 size={15} strokeWidth={2.5} />
                            </>
                          ) : (
                            <>
                              Câu tiếp theo{" "}
                              <ChevronRight size={15} strokeWidth={2.5} />
                            </>
                          )}
                        </motion.button>
                      ) : (
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 italic pr-1">
                          Chọn 1 đáp án để tiếp tục
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          /* GENERIC NON-READING QUIZ LAYOUT (Listening, Writing, Generic) */
          <div className="grid grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: ACTIVE EXERCISE AREA */}
            <div className="col-span-12 lg:col-span-8 space-y-6">
              {/* Question Card */}
              <motion.div
                key={currentQuestion.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white dark:bg-slate-900 p-5 sm:p-8 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm"
              >
                {/* Render Audio */}
                {currentQuestion.content?.audioUrl ? (
                  <div className="mb-6 flex justify-center bg-slate-50 dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <audio
                      controls
                      src={currentQuestion.content.audioUrl}
                      className="w-full max-w-md rounded-full"
                    />
                  </div>
                ) : currentQuestion.content?.audioText ? (
                  <div className="bg-sky-50/60 dark:bg-sky-950/40 mb-8 flex flex-col items-center gap-4 p-8 rounded-2xl border border-sky-100 dark:border-sky-900/50 relative overflow-hidden">
                    <button
                      onClick={() =>
                        playAudio(
                          currentQuestion.content.audioText,
                          playbackRate,
                        )
                      }
                      className={`flex items-center justify-center w-24 h-24 rounded-full transition-all shadow-md active:scale-95 border-4 cursor-pointer ${
                        isPlaying
                          ? "bg-rose-500 text-white border-rose-600 animate-pulse shadow-rose-500/30"
                          : "bg-sky-400 text-white border-sky-300 hover:scale-105 shadow-sky-500/30"
                      }`}
                      title="Nghe phát âm"
                    >
                      {isPlaying ? (
                        <Square size={36} fill="currentColor" />
                      ) : (
                        <Play
                          size={36}
                          fill="currentColor"
                          className="ml-1.5"
                        />
                      )}
                    </button>

                    <div className="flex items-center gap-2 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 shadow-xs">
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-400 px-1">
                        Tốc độ:
                      </span>
                      {[0.8, 1, 1.2].map((rate) => (
                        <button
                          key={rate}
                          onClick={() => {
                            setPlaybackRate(rate);
                            if (isPlaying) {
                              playAudio(
                                currentQuestion.content.audioText,
                                rate,
                              );
                            }
                          }}
                          className={`px-3 py-1 rounded-full font-black text-xs transition-colors cursor-pointer ${
                            playbackRate === rate
                              ? "bg-sky-600 text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
                          }`}
                        >
                          {rate}x
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* Question Illustration / Visual Context */}
                {currentQuestion.content?.imageUrl &&
                  !failedImageKeys.has(
                    `${currentQuestion.id}:${currentQuestion.content.imageUrl}`,
                  ) && (
                    <div className="mb-6 flex justify-center overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2 shadow-2xs">
                      <img
                        src={currentQuestion.content.imageUrl}
                        alt={
                          currentQuestion.content.imageAlt ||
                          "Hình minh họa câu hỏi"
                        }
                        loading="eager"
                        decoding="async"
                        onError={() =>
                          setFailedImageKeys((prev) =>
                            new Set(prev).add(
                              `${currentQuestion.id}:${currentQuestion.content.imageUrl}`,
                            ),
                          )
                        }
                        className="max-h-[380px] w-full object-contain rounded-xl"
                      />
                    </div>
                  )}

                {sectionLabel && (
                  <div className="mb-4 flex justify-center">
                    <span className="rounded-full bg-amber-50 dark:bg-amber-950/50 px-3 py-1 text-xs font-black text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900/50">
                      {sectionLabel}
                    </span>
                  </div>
                )}
                <h3 className="text-2xl font-extrabold leading-snug text-slate-900 dark:text-slate-100 mb-7 text-center break-words max-w-3xl mx-auto px-2 sm:text-3xl">
                  {currentQuestion.content?.text ||
                    "Nghe đoạn âm thanh và điền câu trả lời vào bên dưới:"}
                </h3>

                {currentQuestion.type === "WRITING" ? (
                  <textarea
                    value={answers[currentQuestion.id] || ""}
                    onChange={(e) =>
                      setAnswers({
                        ...answers,
                        [currentQuestion.id]: e.target.value,
                      })
                    }
                    placeholder="Nhập câu trả lời của bạn vào đây..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 rounded-2xl p-6 text-lg font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-junior-blue transition-colors min-h-[160px]"
                  />
                ) : quiz.type === "LISTENING_PRACTICE" ? (
                  <div className="flex flex-col gap-4">
                    <textarea
                      value={answers[currentQuestion.id] || ""}
                      onChange={(e) => {
                        setAnswers({
                          ...answers,
                          [currentQuestion.id]: e.target.value,
                        });
                        if (dictationResults[currentQuestion.id]?.isChecked) {
                          setDictationResults((prev) => ({
                            ...prev,
                            [currentQuestion.id]: {
                              ...prev[currentQuestion.id],
                              isChecked: false,
                            },
                          }));
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Control") {
                          e.preventDefault();
                          if (currentQuestion.content?.audioText) {
                            playAudio(
                              currentQuestion.content.audioText,
                              playbackRate,
                            );
                          } else if (currentQuestion.content?.audioUrl) {
                            const audioEl = document.querySelector("audio");
                            if (audioEl) {
                              audioEl.currentTime = 0;
                              audioEl.play();
                            }
                          }
                        } else if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          if (
                            !dictationResults[currentQuestion.id]?.isChecked
                          ) {
                            handleCheckDictation();
                          } else {
                            handleNext();
                          }
                        }
                      }}
                      placeholder="Nhập những gì bạn vừa nghe được vào đây..."
                      className={`w-full bg-slate-50 dark:bg-slate-850 border-2 rounded-2xl p-6 text-lg font-medium outline-none transition-colors min-h-[160px] ${
                        dictationResults[currentQuestion.id]?.isChecked
                          ? dictationResults[currentQuestion.id].isCorrect
                            ? "border-emerald-400 dark:border-emerald-600 text-emerald-800 dark:text-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/30"
                            : "border-rose-300 dark:border-rose-900/60 text-slate-800 dark:text-slate-100 bg-rose-50/30 dark:bg-rose-950/30"
                          : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100 focus:border-amber-500 focus:bg-white dark:focus:bg-slate-800"
                      }`}
                    />

                    {dictationResults[currentQuestion.id]?.isChecked && (
                      <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700">
                        {!dictationResults[currentQuestion.id].isCorrect ? (
                          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-rose-200 dark:border-rose-900/50 shadow-2xs">
                            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400 font-bold mb-3 text-base">
                              <span>Có chỗ chưa chính xác, hãy thử lại!</span>
                            </div>
                            {(() => {
                              const userAnswer =
                                answers[currentQuestion.id] || "";
                              const correctAnswer =
                                currentQuestion.content?.correctAnswer ||
                                currentQuestion.content?.correct ||
                                "";
                              const feedback = calculateProgressiveDictationFeedback(
                                correctAnswer,
                                userAnswer,
                              );
                              const hint = feedback.hint;

                              return (
                                <>
                                  <div
                                    className="text-base md:text-lg font-semibold leading-relaxed tracking-normal break-words text-slate-900 dark:text-slate-100"
                                    data-testid="dictation-progressive-sentence"
                                  >
                                    {feedback.verifiedPrefix && (
                                      <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                                        {feedback.verifiedPrefix}
                                      </span>
                                    )}
                                    {feedback.verifiedPrefix && feedback.nextWordMask && " "}
                                    {feedback.nextWordMask && (
                                      <span
                                        className="font-mono tracking-wider font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-700 inline-block shadow-2xs"
                                        aria-label={`Từ tiếp theo gồm ${feedback.nextWordMask.replace(/[^A-Za-z*]/g, "").length} chữ cái`}
                                        data-testid="dictation-next-word-mask"
                                      >
                                        {feedback.nextWordMask}
                                      </span>
                                    )}
                                    {feedback.remainingMasks && feedback.remainingMasks.length > 0 && (
                                      <span
                                        className="font-mono tracking-wider text-slate-600 dark:text-slate-400 font-medium"
                                        data-testid="dictation-remaining-masks"
                                      >
                                        {" " + feedback.remainingMasks.join(" ")}
                                      </span>
                                    )}
                                  </div>

                                  {!feedback.isCorrect && (
                                    <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                                      <span className="inline-block size-2 rounded-full bg-amber-500" />
                                      <span>Hãy nghe lại vị trí tiếp theo và thử lại.</span>
                                    </div>
                                  )}

                                  {hint && (
                                    <div className="mt-3 rounded-xl border border-blue-200/90 bg-blue-50/80 p-3 text-xs font-medium text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
                                      <div className="flex items-start gap-2">
                                        <span className="font-extrabold uppercase tracking-wider text-xs px-1.5 py-0.5 rounded bg-blue-200/80 text-blue-900 dark:bg-blue-900/80 dark:text-blue-200 shrink-0">
                                          Gợi ý
                                        </span>
                                        <span>{hint}</span>
                                      </div>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        ) : (
                          <div className="text-lg font-medium leading-relaxed">
                            <span className="text-emerald-700 dark:text-emerald-400 block mb-2 text-sm font-black uppercase">
                              Hoàn hảo! Bạn chép đúng 100%:
                            </span>
                            <span className="text-slate-800 dark:text-slate-100 font-bold block mb-1 break-words">
                              {currentQuestion.content?.correctAnswer}
                            </span>
                            {currentQuestion.content?.translation && (
                              <span className="text-slate-600 dark:text-slate-400 block text-sm italic break-words">
                                {currentQuestion.content.translation}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="@container">
                  <div className={`${optionGridClass(currentQuestion.content?.options || [])} gap-4`}>
                    {(
                      currentQuestion.content?.options || ["A", "B", "C", "D"]
                    ).map((opt: string, i: number) => (
                      <button
                        key={i}
                        onClick={() =>
                          setAnswers({ ...answers, [currentQuestion.id]: opt })
                        }
                        className={`min-h-[72px] p-5 rounded-2xl border-2 text-base sm:text-lg font-semibold text-left leading-relaxed transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 ${
                          answers[currentQuestion.id] === opt
                            ? "border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 shadow-2xs"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-700 dark:text-slate-200 hover:border-amber-300 dark:hover:border-amber-600"
                        }`}
                      >
                        <span className="break-words">{opt}</span>
                      </button>
                    ))}
                  </div>
                  </div>
                )}
              </motion.div>

              {/* Action Buttons Bar */}
              <div className="flex items-center justify-between gap-4">
                <button
                  onClick={() => {
                    if (currentStep > 0) setCurrentStep(currentStep - 1);
                  }}
                  className={`px-6 py-3.5 rounded-2xl font-bold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer ${currentStep === 0 ? "invisible" : ""}`}
                >
                  ← Câu trước
                </button>

                {quiz.type === "LISTENING_PRACTICE" &&
                (!dictationResults[currentQuestion.id]?.isChecked ||
                  !dictationResults[currentQuestion.id]?.isCorrect) ? (
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleCheckDictation}
                    className="flex items-center gap-2 text-white text-base font-black px-7 py-3 rounded-2xl shadow-sm bg-amber-500 hover:bg-amber-600 cursor-pointer"
                  >
                    {dictationResults[currentQuestion.id]?.isChecked
                      ? "Kiểm tra lại"
                      : "Kiểm tra đáp án"}
                  </motion.button>
                ) : (
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleNext}
                    disabled={submitMutation.isPending}
                    className={`flex items-center gap-2 text-white text-base font-black px-7 py-3 rounded-2xl shadow-sm cursor-pointer ${
                      isLastStep
                        ? "bg-emerald-600 hover:bg-emerald-700"
                        : "bg-amber-600 hover:bg-amber-700"
                    }`}
                  >
                    {submitMutation.isPending ? (
                      <Loader2 className="animate-spin" size={20} />
                    ) : isLastStep ? (
                      <>
                        Nộp bài <CheckCircle2 size={20} strokeWidth={2.5} />
                      </>
                    ) : (
                      <>
                        Câu tiếp theo{" "}
                        <ChevronRight size={20} strokeWidth={2.5} />
                      </>
                    )}
                  </motion.button>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: QUESTION NAVIGATOR & SIDEBAR WIDGETS */}
            <div className="col-span-12 lg:col-span-4 space-y-6">
              {/* Question Matrix Card */}
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-slate-800 dark:text-slate-100 text-base">
                    Danh Sách Câu Hỏi
                  </h3>
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
                    {Object.keys(answers).length}/{questions.length} Đã làm
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-2.5">
                  {questions.map((q: any, idx: number) => {
                    const isCurrent = idx === currentStep;
                    const isAnswered = !!answers[q.id];
                    const isPassed = dictationResults[q.id]?.isCorrect;

                    return (
                      <button
                        key={q.id || idx}
                        onClick={() => setCurrentStep(idx)}
                        className={`h-10 rounded-xl font-extrabold text-sm transition-all flex items-center justify-center cursor-pointer border ${
                          isCurrent
                            ? "bg-amber-500 text-white border-amber-600 shadow-2xs"
                            : isPassed
                              ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
                              : isAnswered
                                ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                                : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Reading & Quiz Tips Modal */}
        {showTipsModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-card space-y-5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="size-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center border border-amber-200 dark:border-amber-900/60">
                    <Lightbulb size={20} />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                      {isReading
                        ? "Mẹo Đọc Hiểu Hiệu Quả"
                        : "Phím Tắt & Mẹo Làm Bài"}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      Chiến thuật nâng cao tốc độ & độ chính xác
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTipsModal(false)}
                  className="size-8 rounded-full flex items-center justify-center text-slate-600 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer dark:text-slate-400"
                  aria-label="Đóng cửa sổ mẹo"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-3">
                {isReading ? (
                  <>
                    <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 flex items-start gap-3">
                      <span className="size-6 rounded-full bg-amber-500 text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <div>
                        <strong className="block text-xs font-black text-amber-950 dark:text-amber-200 mb-0.5">
                          Đọc câu hỏi trước khi đọc đoạn văn
                        </strong>
                        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 leading-relaxed">
                          Giúp bạn nắm rõ mục tiêu thông tin cần quét
                          (skimming/scanning), tránh đọc lan man mất thời gian.
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50 flex items-start gap-3">
                      <span className="size-6 rounded-full bg-emerald-700 text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <div>
                        <strong className="block text-xs font-black text-emerald-950 dark:text-emerald-200 mb-0.5">
                          Khoanh vùng từ khóa (Keywords & Paraphrasing)
                        </strong>
                        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 leading-relaxed">
                          Chú ý các từ đồng nghĩa và cách diễn đạt tương đương
                          trong bài đọc thay vì chỉ tìm chính xác chữ cái trong
                          câu hỏi.
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-900/50 flex items-start gap-3">
                      <span className="size-6 rounded-full bg-sky-600 text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <div>
                        <strong className="block text-xs font-black text-sky-950 dark:text-sky-200 mb-0.5">
                          Phương pháp loại trừ đáp án
                        </strong>
                        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 leading-relaxed">
                          Loại bỏ ngay các phương án mâu thuẫn trực tiếp với bài
                          đọc, thông tin không được đề cập (Not Given) hoặc mang
                          tính quy chụp tuyệt đối (always, never).
                        </p>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        Nghe lại audio:
                      </span>
                      <kbd className="bg-white dark:bg-slate-700 px-2 py-1 rounded font-mono border border-slate-200 dark:border-slate-600 font-bold">
                        Ctrl
                      </kbd>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                      <span className="font-bold text-slate-700 dark:text-slate-300">
                        Kiểm tra / Sang câu tiếp:
                      </span>
                      <kbd className="bg-white dark:bg-slate-700 px-2 py-1 rounded font-mono border border-slate-200 dark:border-slate-600 font-bold">
                        Enter
                      </kbd>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowTipsModal(false)}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-xs shadow-2xs transition-colors cursor-pointer"
                >
                  Đã hiểu, tiếp tục làm bài
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {selectedWordForLookup && (
          <WordDictionaryPopup
            word={selectedWordForLookup}
            onClose={() => setSelectedWordForLookup(null)}
          />
        )}

        {/* Shared Exit Confirmation Modal */}
        <PracticeExitConfirmDialog {...exitDialogProps} />
      </div>
    </div>
  );
}
