import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { listExams, assignTA } from "../api/exams";
import { getApiErrorMessage } from "../api/client";
import type { Exam } from "../api/types";
import LoadingSpinner from "../components/LoadingSpinner";
import ErrorMessage from "../components/ErrorMessage";
import StatusBadge from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import {
  ArrowRight,
  CheckCircle2,
  FilePlus2,
  FolderOpen,
  ListChecks,
  Plus,
  Upload,
  UserPlus,
  X,
} from "lucide-react";

interface AssignPanelState {
  email: string;
  isSubmitting: boolean;
  error: string | null;
  successMessage: string | null;
}

const emptyAssignState: AssignPanelState = {
  email: "",
  isSubmitting: false,
  error: null,
  successMessage: null,
};

export default function DashboardPage() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { roleHint } = useAuth();

  // Which exam card currently has its "Assign TA" panel open, and that
  // panel's own form state -- keyed by exam id so switching between
  // cards doesn't lose anything, but only one is shown open at a time.
  const [openAssignExamId, setOpenAssignExamId] = useState<number | null>(null);
  const [assignState, setAssignState] = useState<Record<number, AssignPanelState>>({});

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    listExams()
      .then((data) => !cancelled && setExams(data))
      .catch((err) => !cancelled && setError(getApiErrorMessage(err)))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  function toggleAssignPanel(examId: number) {
    setOpenAssignExamId((current) => (current === examId ? null : examId));
    setAssignState((prev) => (prev[examId] ? prev : { ...prev, [examId]: emptyAssignState }));
  }

  function updateAssignDraft(examId: number, email: string) {
    setAssignState((prev) => ({ ...prev, [examId]: { ...prev[examId], email } }));
  }

  async function handleAssign(e: FormEvent, examId: number) {
    e.preventDefault();
    const draft = assignState[examId] ?? emptyAssignState;
    if (!draft.email.trim()) return;

    setAssignState((prev) => ({
      ...prev,
      [examId]: { ...draft, isSubmitting: true, error: null, successMessage: null },
    }));
    try {
      const result = await assignTA(examId, draft.email.trim());
      setAssignState((prev) => ({
        ...prev,
        [examId]: { email: "", isSubmitting: false, error: null, successMessage: result.detail },
      }));
    } catch (err) {
      setAssignState((prev) => ({
        ...prev,
        [examId]: { ...draft, isSubmitting: false, error: getApiErrorMessage(err), successMessage: null },
      }));
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Exams</h1>
          <p className="page-subtitle">Every exam you can create, upload to, or review.</p>
        </div>
        {roleHint === "instructor" && (
          <Link to="/exams/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            Create Exam
          </Link>
        )}
      </div>

      {isLoading && <LoadingSpinner label="Loading exams..." />}
      {error && <ErrorMessage message={error} />}

      {!isLoading && !error && exams.length === 0 && (
        <div className="card card-pad flex flex-col items-center gap-3 py-14 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
            <FolderOpen className="h-5 w-5" />
          </span>
          <p className="text-sm font-medium text-slate-700">No exams yet</p>
          <p className="max-w-xs text-sm text-slate-500">
            {roleHint === "instructor"
              ? "Create your first exam to start uploading answer papers."
              : "Ask your instructor to assign you to one."}
          </p>
          {roleHint === "instructor" && (
            <Link to="/exams/new" className="btn-primary mt-1">
              <FilePlus2 className="h-4 w-4" />
              Create Exam
            </Link>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {exams.map((exam) => {
          const isAssignOpen = openAssignExamId === exam.id;
          const draft = assignState[exam.id] ?? emptyAssignState;

          return (
            <div key={exam.id} className="card card-pad flex flex-col transition-shadow duration-150 hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold leading-snug text-slate-900">{exam.title}</h2>
                <StatusBadge value={exam.status} />
              </div>
              <p className="mt-2 text-sm text-slate-500">
                {exam.questions.length} question{exam.questions.length === 1 ? "" : "s"}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-sm">
                <Link
                  to={`/upload?examId=${exam.id}`}
                  className="inline-flex items-center gap-1.5 font-medium text-indigo-600 hover:text-indigo-800"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload
                </Link>
                <Link
                  to={`/review?examId=${exam.id}`}
                  className="inline-flex items-center gap-1.5 font-medium text-indigo-600 hover:text-indigo-800"
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  Review
                </Link>
                <Link
                  to={`/results?examId=${exam.id}`}
                  className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-slate-700"
                >
                  Results
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                {roleHint === "instructor" && (
                  <button
                    onClick={() => toggleAssignPanel(exam.id)}
                    className="ml-auto inline-flex items-center gap-1.5 font-medium text-slate-500 hover:text-slate-700"
                  >
                    {isAssignOpen ? <X className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
                    {isAssignOpen ? "Close" : "Assign TA"}
                  </button>
                )}
              </div>

              {isAssignOpen && (
                <form
                  onSubmit={(e) => handleAssign(e, exam.id)}
                  className="mt-4 space-y-2.5 rounded-lg bg-slate-50 p-3"
                >
                  <label className="text-xs font-medium text-slate-600">
                    TA's registered email
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={draft.email}
                      onChange={(e) => updateAssignDraft(exam.id, e.target.value)}
                      placeholder="ta@example.com"
                      className="input flex-1 text-sm"
                    />
                    <button type="submit" disabled={draft.isSubmitting} className="btn-secondary">
                      {draft.isSubmitting ? "..." : "Assign"}
                    </button>
                  </div>
                  <p className="text-xs text-slate-400">
                    They need to already have a TA account -- have them register first if they
                    don't.
                  </p>
                  {draft.error && <ErrorMessage message={draft.error} />}
                  {draft.successMessage && (
                    <div className="flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0" />
                      {draft.successMessage}
                    </div>
                  )}
                </form>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
