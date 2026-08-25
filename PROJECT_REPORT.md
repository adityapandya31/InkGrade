# InkGrade — Project Report

## Problem statement

Grading handwritten exams is slow, inconsistent, and prone to
fatigue-induced bias. InkGrade is a human-in-the-loop grading pipeline:
an instructor uploads a rubric and scanned answers, an OCR model
transcribes the handwriting, an agentic LLM pipeline proposes a
rubric-based score with a written justification, and a TA reviews each
AI grade before it's final — approving it as-is or overriding it.

## What was built

A working, tested, end-to-end pipeline covering every stage of that
workflow:

| Stage | What it does | Status |
|---|---|---|
| Auth & RBAC | Register/login, instructor vs. TA roles, two-layer access control (role + per-exam ownership/assignment) | Built & tested |
| Exam & rubric management | Instructors create exams with per-question point values and rubric text | Built & tested |
| Answer upload | Per-question answer images uploaded via a filename convention | Built & tested |
| OCR transcription | Qwen2-VL-2B reads handwritten answers | Built & validated (10.7% CER on real samples) |
| Agentic grading | LangGraph pipeline scores against the rubric with a self-validating retry loop | Built & tested |
| TA review | Approve or override each AI grade; original AI proposal is never overwritten | Built & tested |

Every stage above has been exercised end to end through the live API,
not just individually — upload → OCR → grade → review, confirmed
working against real handwriting and a real LLM call.

## Architecture

```
Instructor uploads (scan + rubric)
        |
        v
OCR / VLM extraction (Qwen2-VL, local, free)
        |
        v
Agentic grading pipeline (Gemini + LangGraph, free tier)
        |
        v
TA review dashboard (via Swagger UI)
        |
        v
Grades finalized
```

**Stack:** FastAPI + SQLAlchemy + SQLite (Postgres-ready via one env
var) for the backend; Qwen2-VL via Hugging Face Transformers for OCR;
Google Gemini (free tier) + LangGraph for the grading agent.

## Key design decisions

- **AIGrade and TAReview are separate database tables**, not one
  mutable "grade" column — the model's original proposal is never
  overwritten by a human decision. This preserves an audit trail and
  makes it possible to later evaluate how accurate the AI grading
  actually was, by comparing its output against what TAs kept vs.
  changed.
- **RBAC is two layers**: role-based endpoint gating, plus a per-row
  ownership/assignment check — an instructor can only see their own
  exams; a TA only sees exams they're assigned to.
- **The grading agent validates its own output** before it's trusted:
  a LangGraph retry loop checks that awarded points don't exceed the
  rubric's maximum, that per-criterion points sum to the stated total,
  and that a justification is present — retrying with the specific
  error fed back into the prompt, up to twice, before flagging a
  segment for manual review rather than writing an inconsistent score.
- **Everything runs on free infrastructure.** OCR runs locally
  (Qwen2-VL, open weights, no API cost). Grading uses the Gemini API
  free tier (no credit card, no billing account). No paid service is
  required to build, run, or demo this project.

## Deliberate scope cuts, and why they were reasonable

Given time constraints, several pieces were simplified rather than
built in full:

- **No Celery/Redis job queue** — OCR and grading run synchronously in
  the request. Fine for a class project's data volume; swapping this
  for a background task later is a contained change.
- **No computer-vision auto-segmentation** — rather than detecting
  question boundaries in a full scanned page (a separate, hard ML
  problem), instructors upload one pre-cropped image per question,
  named by convention. This still exercises the real OCR + grading
  pipeline end to end.
- **No plagiarism detection** — the schema has fields for it
  (`similarity_group_id`), but the embedding/similarity batch job
  itself wasn't built. Documented as future work.
- **No standalone frontend dashboard** — the review workflow is
  exposed as API endpoints, tested and driven through Swagger's
  auto-generated `/docs` UI rather than a separate React app.

Each of these trades a low-value-per-hour engineering task for time
spent validating that the actual hard part — OCR accuracy and LLM
grading quality — works. That felt like the right trade given the
timeline; see "Future work" below for what a fuller build would add.

## Test results

- **OCR accuracy**: 10.7% average character error rate on real
  handwriting samples. Manual review of the errors showed most were
  whitespace/formatting artifacts (newline placement, LaTeX notation
  differences) rather than actual content errors — the model correctly
  read the substance of the handwriting.
- **Grading agent validation logic**: 11/11 unit tests passing,
  covering the retry/scoring-sanity-check rules (missing justification,
  points that don't sum, exceeding the rubric max, negative points,
  retry-count bookkeeping). These run with no API key or network
  access, since they test pure logic separated from the LLM call.
- **End-to-end pipeline**: manually verified working — exam creation,
  per-question upload, OCR + Gemini grading via `/process`, and
  approve/override via `/review` all tested through the live API.

## Future work

1. Real computer-vision segmentation of full scanned pages
2. Celery + Redis for async processing at scale
3. Plagiarism detection (embedding-based similarity across answers to
   the same question)
4. A dedicated review dashboard UI — cropped image next to AI grade,
   keyboard shortcuts for rapid approve/override
5. Alembic migrations for schema evolution without data loss
