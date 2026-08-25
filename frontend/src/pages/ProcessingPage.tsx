import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { processExam } from "../api/review";
import { getApiErrorMessage } from "../api/client";
import type { ProcessExamResult } from "../api/types";
import ErrorMessage from "../components/ErrorMessage";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Loader2,
  Sparkles,
  Upload,
} from "lucide-react";
import type { ComponentType } from "react";

type Stage = "idle" | "running" | "done" | "error";

/**
 * The backend's POST /process is synchronous: it runs OCR then grading
 * and returns only once everything's finished, with no intermediate
 * progress events. So "OCR" and "AI Grading" can't be shown as truly
 * separate live stages without a backend change (e.g. polling a
 * per-segment status field) that wasn't part of what was agreed to
 * touch. This is the honest version of that: Upload is already done by
 * the time you reach this page, "OCR + AI Grading" shows as one
 * combined in-progress stage while the request is in flight, and
 * Completed shows the real summary once the response comes back.
 */
export default function ProcessingPage() {
  const { examId } = useParams<{ examId: string }>();
  const [stage, setStage] = useState<Stage>("idle");
  const [result, setResult] = useState<ProcessExamResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runProcessing() {
    if (!examId) return;
    setStage("running");
    setError(null);
    try {
      const data = await processExam(Number(examId));
      setResult(data);
      setStage("done");
    } catch (err) {
      setError(getApiErrorMessage(err));
      setStage("error");
    }
  }

  const steps: { key: string; label: string; done: boolean; active: boolean; icon: ComponentType<{ className?: string }> }[] = [
    { key: "upload", label: "Upload", done: true, active: false, icon: Upload },
    {
      key: "processing",
      label: "OCR + AI Grading",
      done: stage === "done",
      active: stage === "running",
      icon: Sparkles,
    },
    { key: "completed", label: "Completed", done: stage === "done", active: false, icon: Check },
  ];

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-6">
        <h1 className="page-title">Processing</h1>
        <p className="page-subtitle">Run OCR transcription and AI grading on uploaded answers.</p>
      </div>

      <div className="card card-pad mb-6 flex items-center justify-between">
        {steps.map((step, i) => {
          const Icon = step.icon;
          return (
            <div key={step.key} className="flex flex-1 items-center">
              <div className="flex flex-col items-center gap-1.5">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-300 ${
                    step.done
                      ? "bg-emerald-500 text-white"
                      : step.active
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {step.done ? (
                    <Check className="h-4 w-4" />
                  ) : step.active ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                </div>
                <span
                  className={`text-center text-xs ${
                    step.done || step.active ? "font-medium text-slate-700" : "text-slate-400"
                  }`}
                >
                  {step.label}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div
                  className={`mx-2 h-0.5 flex-1 transition-colors duration-300 ${
                    step.done ? "bg-emerald-500" : "bg-slate-200"
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {stage === "idle" && (
        <button onClick={runProcessing} className="btn-primary">
          <Sparkles className="h-4 w-4" />
          Run OCR + AI Grading
        </button>
      )}

      {stage === "running" && (
        <div className="card card-pad flex items-start gap-3">
          <Loader2 className="mt-0.5 h-4 w-4 flex-shrink-0 animate-spin text-indigo-600" />
          <p className="text-sm text-slate-600">
            Running OCR and AI grading now -- this can take a little while depending on how many
            answers were uploaded. Don't close this tab.
          </p>
        </div>
      )}

      {error && <ErrorMessage message={error} />}

      {result && (
        <div className="card card-pad space-y-4">
          <h2 className="flex items-center gap-1.5 font-semibold text-slate-900">
            <Check className="h-4 w-4 text-emerald-600" />
            Done
          </h2>
          <dl className="grid grid-cols-3 gap-3">
            <div className="rounded-lg bg-slate-50 p-3">
              <dt className="eyebrow">Processed</dt>
              <dd className="mt-1 text-lg font-semibold text-slate-900">{result.segments_processed}</dd>
            </div>
            <div className="rounded-lg bg-emerald-50 p-3">
              <dt className="eyebrow text-emerald-600">Graded</dt>
              <dd className="mt-1 text-lg font-semibold text-emerald-700">{result.graded}</dd>
            </div>
            <div className="rounded-lg bg-amber-50 p-3">
              <dt className="eyebrow text-amber-600">Needs review</dt>
              <dd className="mt-1 text-lg font-semibold text-amber-700">{result.needs_manual_review}</dd>
            </div>
          </dl>
          {result.errors.length > 0 && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-rose-700">
                <AlertCircle className="h-3.5 w-3.5" />
                Errors
              </p>
              <ul className="list-inside list-disc text-xs text-rose-600">
                {result.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          )}
          <Link
            to={`/review?examId=${examId}`}
            className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-800"
          >
            Go to Review
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
