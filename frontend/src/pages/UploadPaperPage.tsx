import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { listExams } from "../api/exams";
import { listPapers, uploadAnswerCrops } from "../api/papers";
import { getApiErrorMessage } from "../api/client";
import type { Exam, Paper } from "../api/types";
import LoadingSpinner from "../components/LoadingSpinner";
import ErrorMessage from "../components/ErrorMessage";
import StatusBadge from "../components/StatusBadge";
import { ArrowRight, CheckCircle2, FileImage, Info, UploadCloud, Users } from "lucide-react";

export default function UploadPaperPage() {
  const [searchParams] = useSearchParams();
  const [exams, setExams] = useState<Exam[]>([]);
  const [examId, setExamId] = useState<number | null>(
    searchParams.get("examId") ? Number(searchParams.get("examId")) : null
  );
  const [files, setFiles] = useState<File[]>([]);
  const [isLoadingExams, setIsLoadingExams] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [successCount, setSuccessCount] = useState<number | null>(null);
  const navigate = useNavigate();

  // Papers already on file for the selected exam -- so "did my upload
  // actually work" has a real answer instead of just trusting the
  // upload response, and so you can see who's missing before running
  // processing.
  const [papers, setPapers] = useState<Paper[]>([]);
  const [isLoadingPapers, setIsLoadingPapers] = useState(false);
  const [papersError, setPapersError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listExams()
      .then((data) => {
        if (cancelled) return;
        setExams(data);
        setExamId((current) => current ?? data[0]?.id ?? null);
      })
      .catch((err) => !cancelled && setError(getApiErrorMessage(err)))
      .finally(() => !cancelled && setIsLoadingExams(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshPapers = useCallback((id: number) => {
    setIsLoadingPapers(true);
    setPapersError(null);
    listPapers(id)
      .then(setPapers)
      .catch((err) => setPapersError(getApiErrorMessage(err)))
      .finally(() => setIsLoadingPapers(false));
  }, []);

  useEffect(() => {
    if (examId) refreshPapers(examId);
  }, [examId, refreshPapers]);

  async function handleUpload() {
    if (!examId) {
      setError("Choose an exam first.");
      return;
    }
    if (files.length === 0) {
      setError("Choose at least one image.");
      return;
    }

    setError(null);
    setSuccessCount(null);
    setIsUploading(true);
    setProgress(0);

    try {
      const segments = await uploadAnswerCrops(examId, files, setProgress);
      setSuccessCount(segments.length);
      setFiles([]);
      refreshPapers(examId);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-6">
        <h1 className="page-title">Upload Paper</h1>
        <p className="page-subtitle">Add pre-cropped, per-question answer images.</p>
      </div>

      {isLoadingExams ? (
        <LoadingSpinner label="Loading exams..." />
      ) : exams.length === 0 ? (
        <div className="card card-pad text-sm text-slate-500">No exams yet -- create one first.</div>
      ) : (
        <div className="space-y-6">
          <div className="card card-pad space-y-5">
            <div>
              <label className="field-label">Exam</label>
              <select
                value={examId ?? ""}
                onChange={(e) => setExamId(Number(e.target.value))}
                className="input"
              >
                {exams.map((exam) => (
                  <option key={exam.id} value={exam.id}>
                    {exam.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Answer image(s)</label>
              <label
                htmlFor="file-input"
                className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center transition-colors duration-150 hover:border-indigo-400 hover:bg-indigo-50/40"
              >
                <UploadCloud className="h-6 w-6 text-slate-400" />
                <span className="text-sm font-medium text-slate-600">
                  Click to choose image{files.length !== 1 ? "s" : ""}
                </span>
                <span className="text-xs text-slate-400">or drag and drop</span>
              </label>
              <input
                id="file-input"
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                className="hidden"
              />

              <p className="field-hint flex items-start gap-1.5">
                <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                Name each file "student_id_q question_number.jpg", e.g. 2021045_q1.jpg -- that's
                how the backend knows which student and question it belongs to.
              </p>

              {files.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {files.map((f) => (
                    <li
                      key={f.name}
                      className="flex items-center gap-2 rounded-md bg-slate-50 px-3 py-1.5 text-xs text-slate-600"
                    >
                      <FileImage className="h-3.5 w-3.5 flex-shrink-0 text-slate-400" />
                      {f.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {isUploading && (
              <div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-500">Uploading... {progress}%</p>
              </div>
            )}

            {error && <ErrorMessage message={error} />}

            {successCount !== null && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                Uploaded {successCount} answer image{successCount === 1 ? "" : "s"}.
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button onClick={handleUpload} disabled={isUploading} className="btn-primary">
                <UploadCloud className="h-4 w-4" />
                {isUploading ? "Uploading..." : "Upload"}
              </button>
              {examId && (
                <button
                  onClick={() => navigate(`/exams/${examId}/processing`)}
                  className="btn-secondary"
                >
                  Go to Processing
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {examId && (
            <div className="card card-pad">
              <h2 className="eyebrow mb-3 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                Papers on file for this exam
              </h2>

              {isLoadingPapers && <LoadingSpinner label="Loading papers..." />}
              {papersError && <ErrorMessage message={papersError} />}

              {!isLoadingPapers && !papersError && papers.length === 0 && (
                <p className="text-sm text-slate-400">No papers uploaded yet.</p>
              )}

              {!isLoadingPapers && papers.length > 0 && (
                <ul className="divide-y divide-slate-100">
                  {papers.map((paper) => (
                    <li key={paper.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="font-medium text-slate-700">{paper.student_identifier}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-slate-400">
                          {new Date(paper.created_at).toLocaleDateString()}
                        </span>
                        <StatusBadge value={paper.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
