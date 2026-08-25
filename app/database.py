"""
Database engine and session management.

`get_db` is a FastAPI dependency: FastAPI calls it per-request, the
generator yields a session for the endpoint to use, and the `finally`
block guarantees the session is closed afterward -- even if the endpoint
raises an exception. This "yield dependency" pattern is FastAPI's
standard way to manage per-request resources.
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase

from app.config import settings

# `check_same_thread` only matters for SQLite (it otherwise forbids
# sharing a connection across threads, which FastAPI's thread pool does).
# Postgres doesn't use this argument at all.
connect_args = (
    {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
)

engine = create_engine(settings.database_url, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Base class every ORM model inherits from."""

    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
