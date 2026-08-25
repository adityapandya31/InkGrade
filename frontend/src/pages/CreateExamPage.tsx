import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { createExam } from "../api/exams";
import { getApiErrorMessage } from "../api/client";
import ErrorMessage from "../components/ErrorMessage";
import type { QuestionInput } from "../api/types";
import { ClipboardList, Plus, Trash2 } from "lucide-react";

const emptyQuestion = (number: number): QuestionInput => ({
  number,
  max_points: 10,
  rubric_criteria: "",
});

export default function CreateExamPage() {
  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState<QuestionInput[]>([emptyQuestion(1)]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  function updateQuestion(index: number, patch: Partial<QuestionInput>) {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  }

  function addQuestion() {
    const nextNumber = questions.length > 0 ? Math.max(...questions.map((q) => q.number)) + 1 : 1;
    setQuestions((prev) => [...prev, emptyQuestion(nextNumber)]);
  }

  function removeQuestion(index: number) {
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Give the exam a title.");
      return;
    }
    if (questions.length === 0) {
      setError("Add at least one question.");
      return;
    }
    for (const q of questions) {
      if (!q.rubric_criteria.trim()) {
        setError(`Question ${q.number} needs rubric criteria.`);
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const exam = await createExam(title.trim(), questions);
      navigate(`/upload?examId=${exam.id}`);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6">
        <h1 className="page-title">Create Exam</h1>
        <p className="page-subtitle">Define the rubric each question will be graded against.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="card card-pad">
          <label className="field-label">Exam title</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Midterm -- Thermodynamics"
            className="input"
          />
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="eyebrow">Questions</h2>
            <button type="button" onClick={addQuestion} className="btn-secondary">
              <Plus className="h-4 w-4" />
              Add question
            </button>
          </div>

          {questions.map((q, index) => (
            <div key={index} className="card card-pad space-y-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <ClipboardList className="h-4 w-4 text-indigo-600" />
                  Question {q.number}
                </span>
                {questions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeQuestion(index)}
                    className="flex items-center gap-1 text-xs font-medium text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="field-label">Question number</label>
                  <input
                    type="number"
                    min={1}
                    value={q.number}
                    onChange={(e) => updateQuestion(index, { number: Number(e.target.value) })}
                    className="input"
                  />
                </div>
                <div>
                  <label className="field-label">Max points</label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={q.max_points}
                    onChange={(e) => updateQuestion(index, { max_points: Number(e.target.value) })}
                    className="input"
                  />
                </div>
              </div>
              <div>
                <label className="field-label">Rubric criteria</label>
                <textarea
                  value={q.rubric_criteria}
                  onChange={(e) => updateQuestion(index, { rubric_criteria: e.target.value })}
                  rows={2}
                  placeholder="e.g. 5 pts correct formula, 3 pts substitution, 2 pts final answer"
                  className="input"
                />
              </div>
            </div>
          ))}
        </div>

        {error && <ErrorMessage message={error} />}

        <button type="submit" disabled={isSubmitting} className="btn-primary">
          {isSubmitting ? "Creating..." : "Create Exam"}
        </button>
      </form>
    </div>
  );
}
