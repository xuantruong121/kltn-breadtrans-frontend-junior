"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import toast from "react-hot-toast";

import axiosClient from "@/lib/api/axiosClient";
import { getApiErrorMessage } from "@/lib/utils/apiError";
import ImageUploadField from "./ImageUploadField";
import { BTN_AI, BTN_SECONDARY } from "./cmsButtons";
import {
  aiShortfallNotice,
  draftAvoidList,
  replaceDraftItem,
  writingDraftQuestion,
  writingDraftReady,
  writingTaskLabel,
  WRITING_KIND_LABEL,
  type WritingDraftKind,
  type WritingDraftTask,
} from "./skillCmsStatus";
import { practiceLevelLabel, type PracticeLevel } from "@/lib/learning-path/practiceLevel";

type Draft = { title: string; description: string; tasks: WritingDraftTask[]; dropped: number };

/**
 * "Soạn bằng AI" for a Writing exercise (owner 2026-11-19): the AI drafts
 * tasks of the exercise's form, the backend drops any that fail its checks, and
 * nothing is saved until the admin picks the tasks to keep. A picture task
 * then gets a photo found for it, which the admin can change before saving.
 */
export function WritingAiDraftPanel({
  quizId,
  topic,
  brief,
  level,
  kind,
  initialCount,
  autoStart,
  onUseDescription,
  onClose,
  onSaved,
  onCancelEmpty,
}: {
  quizId: number;
  topic: string;
  /** The admin's own description: the situation the tasks play out (owner 2026-11-25). */
  brief?: string;
  level: string;
  kind: WritingDraftKind;
  initialCount: number;
  autoStart: boolean;
  onUseDescription?: (description: string) => void;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  /** Closed with nothing added from this panel (owner 2026-11-25: the empty bài stayed). */
  onCancelEmpty?: () => void;
}) {
  const [count, setCount] = useState(Math.min(10, Math.max(1, initialCount)));
  const [busy, setBusy] = useState<"draft" | "save" | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [picked, setPicked] = useState<boolean[]>([]);
  // How many tasks the last request asked for: the AI may send fewer (QA 2026-11-22).
  const [requested, setRequested] = useState(0);
  const started = useRef(false);
  // Any task saved from this panel, even in a run that stopped part-way.
  const savedAny = useRef(false);
  const cancel = () => {
    onClose();
    if (!savedAny.current) onCancelEmpty?.();
  };

  // Photos are found one task at a time: parallel searches draw a 429.
  const [finding, setFinding] = useState<WritingDraftTask | null>(null);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const patchTask = (task: WritingDraftTask, patch: Partial<WritingDraftTask>) =>
    setDraft((current) =>
      current ? { ...current, tasks: current.tasks.map((item) => (item === task ? { ...item, ...patch } : item)) } : current,
    );

  const findImage = async (task: WritingDraftTask) => {
    if (!task.imageBrief || !open.current) return;
    setFinding(task);
    try {
      const data = (await axiosClient.post("/admin/writing/ai/task-image", {
        brief: task.imageBrief,
        keywords: task.keywords,
        exclude: task.imageAssetIds,
      })) as unknown as { url: string; check: string; credit?: string; assetId?: string };
      patchTask(task, {
        imageUrl: data.url,
        imageCheck: data.check,
        imageCredit: data.credit,
        imageAssetIds: [...(task.imageAssetIds ?? []), ...(data.assetId ? [data.assetId] : [])],
      });
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Chưa tìm được ảnh cho một câu."));
    } finally {
      setFinding(null);
    }
  };

  const findImages = async (tasks: WritingDraftTask[]) => {
    for (const task of tasks) await findImage(task);
  };

  const requestDraft = async () => {
    setBusy("draft");
    try {
      const data = (await axiosClient.post("/admin/writing/ai/full-draft", {
        topic,
        brief: brief?.trim() || undefined,
        level,
        kind,
        count,
      })) as unknown as Draft;
      setDraft(data);
      setRequested(count);
      setPicked(data.tasks.map(() => true));
      if (kind === "PICTURE") void findImages(data.tasks);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "AI chưa soạn được bài lúc này."));
    } finally {
      setBusy(null);
    }
  };

  // "Tạo câu khác" (owner 2026-11-25): the index of the task being rewritten.
  const [replacing, setReplacing] = useState<number | null>(null);
  const replaceTask = async (index: number) => {
    if (!draft || replacing !== null || busy) return;
    setReplacing(index);
    try {
      const data = (await axiosClient.post("/admin/writing/ai/full-draft", {
        topic,
        brief: brief?.trim() || undefined,
        level,
        kind,
        count: 1,
        // Every task in the draft, picked or not, is one the AI must not repeat.
        avoid: draftAvoidList(draft.tasks.map((task) => task.prompt)),
      })) as unknown as Draft;
      const [task] = data?.tasks ?? [];
      if (!task) {
        toast.error("AI chưa tạo được câu mới. Thử lại sau.");
        return;
      }
      setDraft((current) => (current ? { ...current, tasks: replaceDraftItem(current.tasks, index, task) } : current));
      setPicked((current) => current.map((value, at) => (at === index ? true : value)));
      toast.success(`Đã thay câu ${index + 1}.`);
      if (kind === "PICTURE") void findImage(task);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "AI chưa tạo được câu mới. Thử lại sau."));
    } finally {
      setReplacing(null);
    }
  };

  useEffect(() => {
    if (!autoStart || started.current) return;
    started.current = true;
    void requestDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once when opened from "Tạo bằng AI"
  }, [autoStart]);

  const selected = draft ? draft.tasks.filter((_, index) => picked[index]) : [];
  const chosen = selected.filter((task) => writingDraftReady(task, kind));
  const locked = busy !== null || finding !== null;
  const shortfall = draft ? aiShortfallNotice(draft.tasks.length, requested) : null;

  const save = async () => {
    if (!chosen.length) return;
    setBusy("save");
    let saved = 0;
    try {
      // One by one, so the questions keep the draft's order.
      for (const task of chosen) {
        await axiosClient.post(`/admin/skill-content/writing/${quizId}/questions`, writingDraftQuestion(task, level));
        saved += 1;
        savedAny.current = true;
      }
      toast.success(`Đã thêm ${saved} câu vào bài.`);
      await onSaved();
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, `Đã thêm ${saved} câu; câu tiếp theo chưa lưu được.`));
      if (saved) await onSaved();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="writing-ai-draft-title"
        className="flex max-h-[90dvh] w-full max-w-3xl flex-col rounded-xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
          <div>
            <h2 id="writing-ai-draft-title" className="text-lg font-semibold text-slate-950">
              Soạn bài {WRITING_KIND_LABEL[kind]} bằng AI
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Chủ đề: <span className="font-semibold text-slate-800">{topic}</span> · Trình độ {practiceLevelLabel(level as PracticeLevel)}
            </p>
          </div>
          <button type="button" onClick={cancel} aria-label="Đóng" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-3 border-b border-slate-200 px-5 py-3">
          <label className="text-sm font-semibold text-slate-800">
            Số câu (tối đa 10)
            <input
              type="number"
              min={1}
              max={10}
              value={count}
              onChange={(event) => setCount(Math.min(10, Math.max(1, Number(event.target.value) || 1)))}
              className="ml-2 w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
            />
          </label>
          <button type="button" onClick={() => void requestDraft()} disabled={locked} className={BTN_AI}>
            {busy === "draft" && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
            {draft ? "Soạn lại" : "Soạn"}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {busy === "draft" && !draft ? (
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 size={16} className="animate-spin" aria-hidden="true" /> AI đang soạn…
            </p>
          ) : !draft ? (
            <p className="text-sm text-slate-600">Bấm Soạn để AI tạo các câu nháp.</p>
          ) : (
            <div className="space-y-4">
              {draft.description && (
                <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                  <p>{draft.description}</p>
                  {onUseDescription && (
                    <button
                      type="button"
                      onClick={() => {
                        onUseDescription(draft.description);
                        toast.success("Đã điền mô tả, chưa lưu. Bấm Lưu để giữ lại.");
                      }}
                      className="mt-1 font-semibold text-blue-700 hover:underline"
                    >
                      Dùng làm mô tả bài
                    </button>
                  )}
                </div>
              )}
              {shortfall ? (
                <p className="text-sm font-medium text-amber-800">
                  {shortfall}
                  {draft.dropped > 0 ? ` Hệ thống đã bỏ ${draft.dropped} câu không đạt kiểm tra.` : ""}
                </p>
              ) : (
                draft.dropped > 0 && (
                  <p className="text-sm text-amber-800">AI trả thêm {draft.dropped} câu không đạt kiểm tra; hệ thống đã bỏ.</p>
                )
              )}
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {draft.tasks.map((task, index) => (
                  <li key={index} className="hover:bg-slate-50">
                    <div className="flex items-start gap-2 pr-3">
                    <label className="flex min-w-0 flex-1 cursor-pointer gap-3 p-3">
                      <input
                        type="checkbox"
                        checked={picked[index] ?? false}
                        onChange={(event) =>
                          setPicked((current) => current.map((value, i) => (i === index ? event.target.checked : value)))
                        }
                        className="mt-1 size-4 accent-blue-600"
                      />
                      <span className="min-w-0 space-y-1 text-sm">
                        <span className="block font-semibold text-slate-900">{task.prompt}</span>
                        {task.acceptedAnswers?.length ? (
                          <span className="block text-slate-700" lang="en">
                            Đáp án: {task.acceptedAnswers.join(" · ")}
                          </span>
                        ) : null}
                        {task.hints?.length ? (
                          <span className="block text-slate-600">
                            Gợi ý: {task.hints.map((hint) => `${hint.vi} = ${hint.en}`).join(", ")}
                          </span>
                        ) : null}
                        {task.grammarTip && <span className="block text-slate-600">Ngữ pháp: {task.grammarTip}</span>}
                        {task.keywords?.length ? (
                          <span className="block text-slate-700">Từ gợi ý: {task.keywords.join(" / ")}</span>
                        ) : null}
                        {kind === "EMAIL" && (
                          <span className="block text-slate-600">
                            {writingTaskLabel(task.taskType)}
                            {task.wordRange ? ` · ${task.wordRange[0]}–${task.wordRange[1]} từ` : ""}
                          </span>
                        )}
                        {task.explanation && <span className="block text-slate-600">{task.explanation}</span>}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => void replaceTask(index)}
                      disabled={replacing !== null || locked}
                      className="mt-3 inline-flex flex-none items-center gap-1 text-xs font-semibold text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {replacing === index && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}
                      {replacing === index ? "Đang tạo…" : "Tạo câu khác"}
                    </button>
                    </div>
                    {kind === "PICTURE" && (
                      <div className="space-y-2 px-3 pb-3 pl-10">
                        {finding === task ? (
                          <p className="flex items-center gap-2 text-sm text-slate-600">
                            <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Đang tìm ảnh…
                          </p>
                        ) : (
                          <>
                            <ImageUploadField
                              compact
                              label={`Ảnh câu ${index + 1}`}
                              value={task.imageUrl ?? ""}
                              onChange={(url) => patchTask(task, { imageUrl: url, imageCheck: undefined, imageCredit: undefined })}
                              helperText={task.imageBrief ?? ""}
                              disabled={locked}
                            />
                            {task.imageCheck && task.imageCheck !== "PASS" && (
                              <p className="text-sm font-medium text-amber-800">AI chưa chắc ảnh khớp đề, hãy xem kỹ.</p>
                            )}
                            <button
                              type="button"
                              onClick={() => void findImage(task)}
                              disabled={locked}
                              className={BTN_SECONDARY}
                            >
                              {task.imageUrl ? "Tìm ảnh khác" : "Tìm ảnh"}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
          <button type="button" onClick={cancel} disabled={busy === "save"} className={BTN_SECONDARY}>
            Hủy
          </button>
          {/* No faded button before there is something to add (anti-slop rule). */}
          {draft &&
            (chosen.length ? (
              <button type="button" onClick={() => void save()} disabled={locked || replacing !== null} className={BTN_AI}>
                {busy === "save" && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                Thêm {chosen.length} câu đã chọn
              </button>
            ) : (
              <span className="self-center text-sm text-slate-600">
                {selected.length ? "Câu đã chọn chưa có ảnh." : "Chọn ít nhất 1 câu để thêm."}
              </span>
            ))}
        </div>
      </div>
    </div>
  );
}
