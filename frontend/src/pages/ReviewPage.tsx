import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { listExams } from "../api/exams";
import { getReviewQueue, submitReview } from "../api/review";
import { getApiErrorMessage, resolveImageUrl } from "../api/client";
import type { Exam, ReviewQueueItem } from "../api/types";
import LoadingSpinner from "../components/LoadingSpinner";
import ErrorMessage from "../components/ErrorMessage";
import {
  AlertTriangle,
  Check,
  ImageOff,
  ListChecks,
  MessageSquare,
  PencilLine,
  ScrollText,
  Sparkles,
} from "lucide-react";

interface Draft {
  points: string;
  comment: string;
}

export default function ReviewPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [exams, setExams] = useState<Exam[]>([]);
  const [examId, setExamId] = useState<number | null>(
    searchParams.get("examId") ? Number(searchParams.get("examId")) : null
  );
  const [queue, setQueue] = useState<ReviewQueueItem[]>([]);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<number | null>(null);

  useEffect(() => {
    listExams().then((data) => {
      setExams(data);
      setExamId((current) => {
        const next = current ?? data[0]?.id ?? null;
        if (next !== null) setSearchParams({ examId: String(next) });
        return next;
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!examId) return;
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    getReviewQueue(examId)
      .then((data) => {
        if (cancelled) return;
        setQueue(data);
        const initial: Record<number, Draft> = {};
        data.forEach((item) => {
          initial[item.ai_grade_id] = { points: String(item.awarded_points), comment: "" };
        });
        setDrafts(initial);
      })
      .catch((err) => !cancelled && setError(getApiErrorMessage(err)))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [examId]);

  function updateDraft(aiGradeId: number, patch: Partial<Draft>) {
    setDrafts((prev) => ({ ...prev, [aiGradeId]: { ...prev[aiGradeId], ...patch } }));
  }

  async function handleDecision(item: ReviewQueueItem, action: "approved" | "overridden") {
    if (!examId) return;
    const draft = drafts[item.ai_grade_id];
    const finalPoints = action === "approved" ? item.awarded_points : Number(draft?.points ?? item.awarded_points);

    if (Number.isNaN(finalPoints)) {
      setError("Enter a valid number of points.");
      return;
    }

    setSubmittingId(item.ai_grade_id);
    setError(null);
    try {
      await submitReview(examId, item.ai_grade_id, {
        final_points: finalPoints,
        action,
        comment: draft?.comment || null,
      });
      setQueue((prev) => prev.filter((q) => q.ai_grade_id !== item.ai_grade_id));
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="page-title">Review Dashboard</h1>
        <p className="page-subtitle">Approve or override each AI-proposed grade.</p>
      </div>

      <div className="mb-6 max-w-xs">
        <label className="field-label">Exam</label>
        <select
          value={examId ?? ""}
          onChange={(e) => {
            const id = Number(e.target.value);
            setExamId(id);
            setSearchParams({ examId: String(id) });
          }}
          className="input"
        >
          {exams.map((exam) => (
            <option key={exam.id} value={exam.id}>
              {exam.title}
            </option>
          ))}
        </select>
      </div>

      {isLoading && <LoadingSpinner label="Loading review queue..." />}
      {error && <ErrorMessage message={error} />}

      {!isLoading && queue.length === 0 && !error && (
        <div className="card card-pad flex flex-col items-center gap-3 py-14 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <ListChecks className="h-5 w-5" />
          </span>
          <p className="text-sm font-medium text-slate-700">Nothing waiting for review</p>
          <p className="max-w-xs text-sm text-slate-500">
            Run processing on the Processing page first, then come back here.
          </p>
        </div>
      )}

      <div className="space-y-4">
        {queue.map((item) => {
          const imageUrl = resolveImageUrl(item.crop_image_path);
          const draft = drafts[item.ai_grade_id] ?? { points: String(item.awarded_points), comment: "" };
          const isSubmitting = submittingId === item.ai_grade_id;

          return (
            <div key={item.ai_grade_id} className="card card-pad grid gap-5 sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-400">
                  Student <span className="font-medium text-slate-700">{item.student_identifier}</span>
                  {" · "}Question {item.question_number} (max {item.max_points})
                </p>
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt={`Answer from ${item.student_identifier}`}
                    className="mt-2 max-h-64 w-full rounded-lg border border-slate-200 object-contain"
                  />
                ) : (
                  <div className="mt-2 flex h-40 flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-400">
                    <ImageOff className="h-5 w-5" />
                    No image
                  </div>
                )}
                <p className="mt-3 flex items-center gap-1.5 eyebrow">
                  <ScrollText className="h-3.5 w-3.5" />
                  OCR text
                </p>
                <p className="mt-1 max-h-24 overflow-y-auto rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
                  {item.transcribed_text || "(empty)"}
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <p className="eyebrow flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" />
                    AI marks
                  </p>
                  <p className="text-xl font-semibold text-indigo-700">
                    {item.awarded_points} <span className="text-sm font-normal text-slate-400">/ {item.max_points}</span>
                  </p>
                  {item.plagiarism_flag && (
                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                      <AlertTriangle className="h-3 w-3" />
                      Plagiarism flagged
                    </span>
                  )}
                </div>
                <div>
                  <p className="eyebrow">AI feedback</p>
                  <p className="mt-1 text-sm text-slate-600">{item.justification}</p>
                </div>
                <div>
                  <label className="field-label">Override points</label>
                  <input
                    type="number"
                    step="0.5"
                    value={draft.points}
                    onChange={(e) => updateDraft(item.ai_grade_id, { points: e.target.value })}
                    className="input w-28"
                  />
                </div>
                <div>
                  <label className="field-label flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5" />
                    Comment (optional)
                  </label>
                  <textarea
                    value={draft.comment}
                    onChange={(e) => updateDraft(item.ai_grade_id, { comment: e.target.value })}
                    rows={2}
                    className="input"
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => handleDecision(item, "approved")}
                    disabled={isSubmitting}
                    className="btn bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800"
                  >
                    <Check className="h-4 w-4" />
                    {isSubmitting ? "..." : "Approve"}
                  </button>
                  <button
                    onClick={() => handleDecision(item, "overridden")}
                    disabled={isSubmitting}
                    className="btn border border-amber-400 text-amber-700 hover:bg-amber-50"
                  >
                    <PencilLine className="h-4 w-4" />
                    {isSubmitting ? "..." : "Override"}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
