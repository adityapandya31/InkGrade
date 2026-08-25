"""
App entrypoint.

Run with:  uvicorn app.main:app --reload
Docs at:   http://127.0.0.1:8000/docs
"""
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import Base, engine
from app.routers import auth, exams, papers, review

# `create_all` is fine for local dev (it creates tables that don't exist
# yet and never touches ones that do). It is NOT a migration tool -- once
# this schema needs to evolve in production, that's Alembic's job, not
# create_all's. Left as a clear seam for "add Alembic here later".
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="InkGrade API",
    description="Human-in-the-loop exam grading pipeline.",
    version="0.1.0",
)

# Lets the frontend (running on a different origin, e.g. localhost:5173
# during development) call this API from the browser. Doesn't change any
# endpoint's behavior or response shape -- browsers block cross-origin
# requests by default regardless of what the server returns, so this is
# purely about letting the request through at all. Wide open (allow_origins
# ["*"]) is fine for local development; a real deployment would restrict
# this to the frontend's actual domain.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(exams.router)
app.include_router(papers.router)
app.include_router(review.router)

# Serves uploaded answer crops as fetchable image URLs. crop_image_path
# in API responses (e.g. "./uploads/1/abc123.jpg") is a path on this
# server's disk, not a URL -- a browser can't render that directly. This
# mount is what turns it into one: a file saved at
# "{UPLOAD_DIR}/1/abc123.jpg" becomes reachable at "/files/1/abc123.jpg".
# No existing endpoint's response shape changes; this only adds a new,
# separate way to fetch the bytes those paths point to.
os.makedirs(settings.upload_dir, exist_ok=True)
app.mount("/files", StaticFiles(directory=settings.upload_dir), name="files")


@app.get("/health", tags=["health"])
def health_check():
    return {"status": "ok"}

