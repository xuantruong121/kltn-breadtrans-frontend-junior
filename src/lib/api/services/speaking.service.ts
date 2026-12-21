import type { PracticeLevel } from "@/lib/learning-path/practiceLevel";
import type { SetTrack } from "@/lib/speaking/trackChips";
import axiosClient from "../axiosClient";

export interface SpeakingExercise {
  id: number;
  title: string;
  targetText?: string;
  taskType?:
    | "READ_ALOUD"
    | "DESCRIBE_PICTURE"
    | "RESPOND_TO_QUESTION"
    | "RESPOND_USING_INFORMATION"
    | "EXPRESS_OPINION"
    | "PRONUNCIATION_DRILL"
    | null;
  imageUrl?: string;
  audioUrl?: string;
  /** Server timing contract (ETS format for TOEIC exam tasks). */
  timing?: { readingSeconds: number; prepSeconds: number; responseSeconds: number };
  /** British English twin of the reference clip, when one exists. */
  audioUrlUk?: string | null;
  difficulty: string;
  order?: number | null;
  translation?: string;
  description?: string;
  isCompleted?: boolean;
  /** Sent with an unlocked item; learners only get published ones, an admin also drafts. */
  publicationStatus?: "DRAFT" | "PUBLISHED";
  isPremiumContent?: boolean;
  /** The level this item sits at, as access decides it. */
  practiceLevel?: PracticeLevel | null;
  /** The learner's open level is below this item's. */
  isLevelLocked?: boolean;
  isLocked?: boolean;
  /** Lowest plan that opens this item: FREE, PLUS or PRO. */
  requiredPlan?: string;
  practiceSet?: SpeakingPracticeSetSummary;
  stimulusId?: number | null;
  stimulus?: {
    id: number;
    kind: "INFORMATION" | "IMAGE";
    title?: string | null;
    content?: string | null;
    imageUrl?: string | null;
  } | null;
}

export interface SpeakingPracticeSetSummary {
  key: string;
  title: string;
  description: string;
  /** The set's Lĩnh vực: active tracks only, in the admins' order (Phân loại folded into it). */
  tracks?: SetTrack[];
  exerciseCount: number;
  completedCount: number;
  exerciseIds: number[];
  difficultyLabel: string;
  position: number;
  isCompleted: boolean;
}

export type SpeakingExamParentContext = {
  attemptId: number;
  componentId: number;
};

function withExamParentContext(
  path: string,
  context?: SpeakingExamParentContext,
) {
  if (!context) return path;
  return `${path}?parentAttemptId=${context.attemptId}&parentComponentId=${context.componentId}`;
}

export interface SubmitSpeakingResponse {
  submissionId: number;
  status: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
  feedbackStatus?: "NOT_REQUESTED" | "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
  pollUrl: string;
  acceptedAt: string;
}

export interface WordAssessmentItem {
  word: string;
  accuracyScore?: number | null;
  errorType:
    | "None"
    | "Mispronunciation"
    | "Omission"
    | "Insertion"
    | "Unspoken";
  isCorrect: boolean;
  /** IPA of the sounds scored low in a wrong word; read-aloud results since 2026-12-18. */
  weakPhonemes?: string[];
  /** Every sound of a word under the pass mark, in reading order. */
  phonemes?: Array<{ sound: string; score: number }>;
}

/** One mistake of a free answer: the words said, the fix and why. */
export interface ContentError {
  original: string;
  corrected: string;
  explanation: string;
}

export interface PronunciationAssessmentData {
  overallScore?: number | null;
  clarity: string;
  feedback: string;
  problematicWords: string[];
  suggestions: string[];
  fluencyScore?: number;
  accuracyScore?: number;
  completenessScore?: number;
  words?: WordAssessmentItem[];
  isSilentOrNoSpeech?: boolean;
  transcript?: string;
  errorCode?: string;
  /** Free answers (owner 2026-11-13): the total is the mean of pronunciation and content. */
  pronunciationScore?: number;
  contentStatus?: "GRADED" | "UNAVAILABLE";
  contentScore?: number;
  contentRelevance?: "ON_TASK" | "PARTIAL" | "OFF_TOPIC";
  contentComment?: string;
  /** Grammar of the main sentence; CLEAR_ERRORS caps the content score at 6 (2026-12-07). */
  contentGrammar?: "OK" | "MINOR_ERRORS" | "CLEAR_ERRORS";
  /** The answer rewritten as correct English; absent when no change is needed. */
  correctedSentence?: string;
  /** At most three mistakes of the sentences said; answers graded since 2026-12-18. */
  contentErrors?: ContentError[];
}

export interface SpeakingSubmissionDetail {
  id: number;
  exerciseId: number;
  userId: number;
  status: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
  feedbackStatus?: "NOT_REQUESTED" | "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
  feedbackError?: string | null;
  rewardStatus?: "NOT_REQUESTED" | "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
  overallScore?: number | null;
  transcript?: string | null;
  aiFeedback?: PronunciationAssessmentData | null;
  durationMs?: number | null;
  audioQuality?: {
    durationMs: number;
    sampleRate: number;
    channels: number;
    bitsPerSample: number;
    rmsDb: number;
    peakDb: number;
    clippingRatio: number;
    isSilent: boolean;
    /** Voice and quietest-frame levels in dBFS; missing on rows saved before 2026-12-21. */
    speechDb?: number;
    noiseDb?: number;
    snrDb?: number;
  } | null;
  audioUrl?: string | null;
  submittedAt: string;
  processedAt?: string | null;
  lastErrorCode?: string | null;
  exercise?: SpeakingExercise;
}

export interface SpeakingSubmissionSummary {
  id: number;
  exerciseId: number;
  status: "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";
  overallScore?: number | null;
  transcript?: string | null;
  durationMs?: number | null;
  submittedAt: string;
  processedAt?: string | null;
  lastErrorCode?: string | null;
  exerciseTitle?: string;
  targetText?: string;
}

export interface SpeakingCapabilities {
  uploadMode: "presigned" | "proxy";
  maxSizeBytes: number;
  maxDurationMs: number;
  minDurationMs: number;
  allowedContentTypes: string[];
}

export interface UploadIntentResponse {
  uploadIntentId: string;
  uploadUrl: string;
  signedHeaders: Record<string, string>;
  objectKey: string;
  expiresAt: string;
  maxSizeBytes: number;
  isAlreadyFinalized: boolean;
  submissionId?: number;
  pollUrl?: string;
}

export const speakingService = {
  getCapabilities: async (): Promise<SpeakingCapabilities> => {
    try {
      return await axiosClient.get("/speaking/capabilities");
    } catch {
      // Fallback defaults
      return {
        uploadMode: "presigned",
        maxSizeBytes: 10 * 1024 * 1024,
        maxDurationMs: 45000,
        minDurationMs: 300,
        allowedContentTypes: ["audio/wav", "audio/x-wav"],
      };
    }
  },

  createUploadIntent: async (
    exerciseId: number,
    data: {
      contentType: string;
      sizeBytes: number;
      durationMs: number;
      idempotencyKey: string;
    },
    traceId?: string,
    parentContext?: SpeakingExamParentContext,
  ): Promise<UploadIntentResponse> => {
    return await axiosClient.post(
      withExamParentContext(
        `/speaking/exercises/${exerciseId}/upload-intents`,
        parentContext,
      ),
      data,
      {
        headers: traceId ? { "x-trace-id": traceId } : undefined,
      },
    );
  },

  uploadAudioDirectToR2: async (
    uploadUrl: string,
    blob: Blob,
    signedHeaders: Record<string, string> = { "Content-Type": "audio/wav" },
    onProgress?: (percent: number) => void,
    abortSignal?: AbortSignal,
  ): Promise<void> => {
    return new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", uploadUrl, true);

      for (const [header, val] of Object.entries(signedHeaders)) {
        xhr.setRequestHeader(header, val);
      }

      if (onProgress && xhr.upload) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percent = Math.round((event.loaded / event.total) * 100);
            onProgress(percent);
          }
        };
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          reject(
            new Error(
              `Storage upload failed with status ${xhr.status}: ${xhr.statusText}`,
            ),
          );
        }
      };

      xhr.onerror = () => {
        reject(new Error("Network error during direct storage upload"));
      };

      xhr.ontimeout = () => {
        reject(new Error("Storage upload timed out"));
      };

      xhr.onabort = () => {
        reject(new Error("Upload aborted by user"));
      };

      if (abortSignal) {
        abortSignal.addEventListener("abort", () => {
          xhr.abort();
        });
      }

      xhr.send(blob);
    });
  },

  finalizeUpload: async (
    uploadIntentId: string,
    traceId?: string,
  ): Promise<SubmitSpeakingResponse> => {
    return await axiosClient.post(
      `/speaking/upload-intents/${uploadIntentId}/finalize`,
      {},
      {
        headers: traceId ? { "x-trace-id": traceId } : undefined,
      },
    );
  },

  getExercises: async (): Promise<SpeakingExercise[]> => {
    return await axiosClient.get("/speaking/exercises");
  },

  getExerciseById: async (
    id: number,
    parentContext?: SpeakingExamParentContext,
  ): Promise<SpeakingExercise> => {
    return await axiosClient.get(
      withExamParentContext(`/speaking/exercises/${id}`, parentContext),
    );
  },

  /**
   * @deprecated Phase 2 legacy multipart route. Use direct-to-R2 uploadIntent + finalizeUpload.
   */
  submitAudio: async (
    id: number,
    audioBlob: Blob,
    idempotencyKey?: string,
    traceId?: string,
    parentContext?: SpeakingExamParentContext,
  ): Promise<SubmitSpeakingResponse> => {
    const formData = new FormData();
    formData.append("audio", audioBlob, "recording.wav");

    const key =
      idempotencyKey ||
      `spk-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    const effectiveTraceId =
      traceId ||
      `spk-trace-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    return await axiosClient.post(
      withExamParentContext(`/speaking/exercises/${id}/submit`, parentContext),
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
          "Idempotency-Key": key,
          "x-trace-id": effectiveTraceId,
        },
      },
    );
  },

  getSubmission: async (
    submissionId: number,
  ): Promise<SpeakingSubmissionDetail> => {
    return await axiosClient.get(`/speaking/submissions/${submissionId}`);
  },

  getAudioSignedUrl: async (
    submissionId: number,
  ): Promise<{ audioUrl: string }> => {
    return await axiosClient.get(`/speaking/submissions/${submissionId}/audio`);
  },

  getMySubmissions: async (): Promise<SpeakingSubmissionSummary[]> => {
    return await axiosClient.get("/speaking/submissions/my");
  },

  /** IPA per lower-case word, between slashes. A word without one is simply absent. */
  getWordIpa: async (words: string[]): Promise<Record<string, string>> => {
    const result = (await axiosClient.post("/speaking/word-ipa", {
      words,
    })) as unknown as { ipa?: Record<string, string> };
    return result?.ipa ?? {};
  },

  generateTts: async (
    text: string,
    accent: "US" | "UK",
    rate: number,
  ): Promise<Blob> => {
    const response = await axiosClient.post(
      "/speaking/tts",
      { text, accent, rate },
      { responseType: "blob" },
    );
    return response as unknown as Blob;
  },
};
