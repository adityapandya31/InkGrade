import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { listExams } from "../api/exams";
import { getResults } from "../api/review";
import { getApiErrorMessage, resolveImageUrl } from "../api/client";
import type { Exam, ResultItem } from "../api/types";
import LoadingSpinner from "../components/LoadingSpinner";
import ErrorMessage from "../components/ErrorMessage";
import StatusBadge from "../components/StatusBadge";
import { Archive, Search } from "lucide-react";

export default function ResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [exams, setExams] = useState<Exam[]>([]);
  const [examId, setExamId] = useState<number | null>(
    searchParams.get("examId") ? Number(searchParams.get("examId")) : null
  );
  const [results, setResults] = useState<ResultItem[]>([]);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    getResults(examId)
      .then((data) => !cancelled && setResults(data))
      .catch((err) => !cancelled && setError(getApiErrorMessage(err)))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [examId]);

  const filtered = useMemo(
    () => results.filter((r) => r.student_identifier.toLowerCase().includes(search.trim().toLowerCase())),
    [results, search]
  );

  return (
    <div>
      <div className="mb-6">
        <h1 className="page-title">Results History</h1>
        <p className="page-subtitle">Already-reviewed papers, searchable and filterable by exam.</p>
      </div>

      <div className="mb-6 flex flex-wrap gap-4">
        <div className="w-56">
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
        <div className="w-56">
          <label className="field-label">Search by student ID</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. 2021045"
              className="input pl-9"
            />
          </div>
        </div>
      </div>

      {isLoading && <LoadingSpinner label="Loading results..." />}
      {error && <ErrorMessage message={error} />}

      {!isLoading && !error && (
        <div className="table-shell">
          <table className="min-w-full text-sm">
            <thead>
              <tr>
                <th className="table-head-cell">Student</th>
                <th className="table-head-cell">Q#</th>
                <th className="table-head-cell">Image</th>
                <th className="table-head-cell">AI marks</th>
                <th className="table-head-cell">Final marks</th>
                <th className="table-head-cell">Action</th>
                <th className="table-head-cell">Comment</th>
                <th className="table-head-cell">Reviewed</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const imageUrl = resolveImageUrl(r.crop_image_path);
                return (
                  <tr key={r.segment_id} className="table-row">
                    <td className="table-cell font-medium text-slate-900">{r.student_identifier}</td>
                    <td className="table-cell">{r.question_number}</td>
                    <td className="table-cell">
                      {imageUrl ? (
                        <a href={imageUrl} target="_blank" rel="noreferrer">
                          <img
                            src={imageUrl}
                            alt="answer"
                            className="h-10 w-10 rounded-md border border-slate-200 object-cover transition-transform duration-150 hover:scale-150"
                          />
                        </a>
                      ) : (
                        <span className="text-xs text-slate-300">-</span>
                      )}
                    </td>
                    <td className="table-cell text-slate-500">
                      {r.ai_awarded_points} / {r.max_points}
                    </td>
                    <td className="table-cell font-medium text-slate-900">
                      {r.final_points} / {r.max_points}
                    </td>
                    <td className="table-cell">
                      <StatusBadge value={r.action} />
                    </td>
                    <td className="max-w-[16rem] truncate px-4 py-3 text-xs text-slate-500" title={r.comment ?? ""}>
                      {r.comment || <span className="text-slate-300">-</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {new Date(r.reviewed_at).toLocaleString()}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-14">
                    <div className="flex flex-col items-center gap-2 text-center">
                      <Archive className="h-6 w-6 text-slate-300" />
                      <span className="text-sm text-slate-400">No results yet.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
