# InkGrade

InkGrade is a human-in-the-loop exam grading pipeline. Instructors upload handwritten answer images, an OCR model transcribes them, an AI agent proposes a rubric-based grade with justification, and a TA reviews every grade before it's final — approving or overriding it.

## Features implemented

- **Auth & roles** — JWT login/register, with Instructor and TA roles
- **Exam & rubric creation** — define questions with max points and rubric criteria
- **TA assignment** — instructors assign TAs to specific exams
- **Answer upload** — per-question handwritten answer images
- **OCR transcription** — Qwen2-VL reads handwriting locally (validated at ~10.7% character error rate on real samples)
- **AI grading** — a LangGraph agent scores each answer against its rubric, with a self-checking retry loop that catches invalid scores before they reach a reviewer
- **TA review** — approve or override each AI grade, with an optional comment
- **Results history** — see past reviews, searchable by student ID and filterable by exam
- **React frontend** — covers the full flow above, no need to use the API docs directly

## Tech stack

**Backend:** FastAPI, SQLAlchemy, SQLite (Postgres-ready), JWT auth (`python-jose`), `bcrypt`
**OCR:** PyTorch + Hugging Face Transformers, running Qwen2-VL-2B-Instruct locally
**AI grading:** LangGraph + Google Gemini API (free tier)
**Frontend:** React, TypeScript, Vite, Tailwind CSS, React Router, Axios

## How it works
Upload answer image (per question)
│
▼
OCR transcribes the handwriting (Qwen2-VL, local)
│
▼
AI agent grades against the rubric (LangGraph + Gemini)
│
▼
TA reviews: approve or override
│
▼
Result saved to history

Answer images are uploaded one per question, named `{student_id}_q{question_number}.jpg` (e.g. `2021045_q1.jpg`) — that's how the backend knows which student and question each image belongs to.

## Setup

You'll need Python 3.10+ and Node.js. Everything below runs in one Python virtual environment plus one frontend install.

```bash
# Backend + OCR + grading agent, all in one venv
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

pip install -r requirements.txt
pip install -r ocr_prototype/requirements.txt
pip install -r grading_agent/requirements.txt

cp .env.example .env
```

```bash
# Frontend
cd frontend
npm install
cp .env.example .env
cd ..
```

## Environment variables

**Backend (`.env`)**

| Variable | Required | Notes |
|---|---|---|
| `SECRET_KEY` | Yes | Used to sign JWTs. Generate one with `openssl rand -hex 32` |
| `GOOGLE_API_KEY` | Yes | Free Gemini API key from [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) — no card needed |
| `DATABASE_URL` | No | Defaults to a local SQLite file |
| `UPLOAD_DIR` | No | Defaults to `./uploads` |

**Frontend (`frontend/.env`)**

| Variable | Required | Notes |
|---|---|---|
| `VITE_API_BASE_URL` | No | Defaults to `http://127.0.0.1:8000` |

Never commit your `.env` files — both are already covered by `.gitignore`.

## Running it

```bash
# Terminal 1 — backend
uvicorn app.main:app --reload
# → http://127.0.0.1:8000  (interactive docs at /docs)

# Terminal 2 — frontend
cd frontend
npm run dev
# → http://localhost:5173
```

## Usage flow

1. **Register** an account (Instructor or TA), then **log in**
2. **Create an exam** with one or more questions, each with a rubric
3. **Upload** answer images, named per the `student_q#.jpg` convention
4. Click **Process** — this runs OCR and AI grading on everything uploaded
5. Open **Review** — see the AI's transcription, grade, and reasoning next to each answer
6. **Approve** or **override** each grade, optionally with a comment
7. Check **Results** to see the final record, searchable and filterable

## Main API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Create an account |
| POST | `/auth/login` | Log in, get a JWT |
| POST | `/exams` | Create an exam with questions |
| GET | `/exams` | List exams you have access to |
| POST | `/exams/{id}/assignments` | Assign a TA to an exam |
| POST | `/exams/{id}/papers` | Upload answer images |
| GET | `/exams/{id}/papers` | List papers on file |
| POST | `/exams/{id}/process` | Run OCR + AI grading |
| GET | `/exams/{id}/review` | List grades awaiting review |
| POST | `/exams/{id}/review/{grade_id}` | Approve or override a grade |
| GET | `/exams/{id}/results` | List already-reviewed grades |

Full interactive docs are available at `/docs` once the backend is running.

## Limitations & future work

- **No automatic answer segmentation** — a full scanned page isn't auto-cropped per question; images must be uploaded pre-cropped, one per question
- **No background job queue** — OCR and grading run synchronously when you click Process, so it can take a moment on larger batches
- **No plagiarism detection** — not yet built
- **No database migrations** — schema changes require resetting the local database (no Alembic yet)
- **Local file storage only** — uploaded images and the database aren't in cloud storage

## Project status


The full pipeline — upload, OCR, AI grading, review, results — is built and working end to end, tested manually through the live app. OCR has been validated against real handwriting samples (~10.7% character error rate). The AI grading agent's validation logic has automated test coverage (11 passing unit tests.


