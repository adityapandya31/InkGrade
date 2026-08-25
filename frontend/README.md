# InkGrade frontend

React + TypeScript + Vite + Tailwind CSS. Talks to the existing
FastAPI backend exactly as it is, plus two small additive endpoints
added specifically to support this frontend (see "Backend changes
made for this frontend" below).

## Setup

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Opens at `http://localhost:5173`. Make sure the backend is running
first (see the root README) — `.env`'s `VITE_API_BASE_URL` needs to
point at it (defaults to `http://127.0.0.1:8000`, correct if you're
running the backend locally with default settings).

## Design system

A restrained "professional SaaS dashboard" look (slate neutrals +
indigo primary + semantic emerald/amber/rose/sky for pipeline states),
not a marketing-page treatment -- this is an internal grading tool, so
functionality stayed the priority. Reusable classes live in
`src/index.css` (`.card`, `.btn-primary`, `.input`, `.table-shell`,
etc.) so every page shares the same spacing/typography rather than
re-deriving it. Icons are `lucide-react`. The one deliberate "signature"
element is the colored-dot status pill (`StatusBadge.tsx`), reused
everywhere something's pipeline state is shown -- exam cards, the
Processing page's stepper, and every status column -- since that
motif is literally what this app is about: tracking where something is
in a multi-stage AI pipeline.

**A disclosure worth being upfront about:** this couldn't be built with
`npm install` actually run and verified in the environment I built it
in (no network access there). I did structurally verify every import
path resolves to a real file, and ran a partial TypeScript check against
stubbed-in package types to catch logic errors, but a real
`npm run dev` / `npm run build` hasn't happened yet on my end. Same
situation as the OCR/grading Python scripts earlier in this project —
there's a real chance something surfaces on first run. If it does, send
me the error.

## Backend changes made for this frontend

Per your instruction not to modify existing APIs, everything below is
**purely additive** — no existing endpoint's inputs, outputs, or
behavior changed:

- **CORS enabled** (`app/main.py`) — necessary for any browser-based
  frontend on a different port to call the API at all; doesn't touch
  any endpoint's contract.
- **Static file serving mounted at `/files`** (`app/main.py`) — turns
  `crop_image_path` values (server disk paths) into fetchable image
  URLs. Without this, the Review Dashboard and Results History pages
  could not display images at all — no frontend code can work around
  a browser's inability to fetch another machine's filesystem path.
- **New endpoint `GET /exams/{exam_id}/results`** (`app/routers/review.py`)
  — lists already-reviewed segments. `GET /review` deliberately excludes
  these (it's the pending queue), so without this there was no way to
  read a finished grade back out at all, and Results History had no
  data source.
- **`comment` field added to `TAReview`** (`app/models.py`,
  `app/schemas.py`) — nullable, so it doesn't affect any existing row
  or behavior. Added to support "Add comments" in the Review Dashboard
  requirement, which the API had no field for at all beforehand.

## Design decisions worth knowing about

- **JWT stored in localStorage**, not an httpOnly cookie. `/auth/login`
  returns the token in a JSON body, not a `Set-Cookie` header, so the
  frontend has to hold onto it itself — there's no cookie for the
  browser to manage automatically. localStorage is readable by any JS
  on the page (a real XSS exposure); an httpOnly cookie would be more
  secure but requires backend changes to `/auth/login` that were out of
  scope here.
- **"Log in as Instructor/TA" is a UI-only hint, not real auth.** The
  backend has no `/auth/me` endpoint and `/auth/login`'s response
  contains only a token — no role. The dropdown at login only decides
  which nav links/buttons are shown; actual permission checks always
  happen server-side via the existing RBAC. Picking the wrong one just
  means an action fails with a clear 403 message instead of hiding
  correctly — it never bypasses real security.
- **The Processing page can't show truly separate "OCR" vs "AI Grading"
  live stages.** `POST /process` is synchronous — it runs both and
  returns once, with no progress events in between. The page is honest
  about this: Upload shows as already done, "OCR + AI Grading" shows as
  one combined in-progress stage while the request is in flight, and
  Completed shows the real summary once it returns.
- **No Register page.** Only Login was in the requested page list;
  register a user via the backend's `/docs` page for now, same as
  during backend testing.
- **Filename convention surfaced in the UI.** The Upload page shows the
  required `{student_id}_q{question_number}.jpg` naming pattern inline,
  since the backend enforces it and returns a 400 with an explanation
  if it's violated — shown via the same error-handling path as every
  other API failure.

## Folder structure

```
src/
  api/          One file per backend resource (auth, exams, papers,
                review) + client.ts (axios instance, interceptors,
                image URL resolver) + types.ts (mirrors the backend's
                Pydantic schemas field-for-field)
  context/      AuthContext -- token storage, login/logout
  components/   Shared UI: Layout, Navbar, ProtectedRoute, spinners,
                error banners, status badges
  pages/        One file per page from the requirements
```
