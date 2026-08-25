"""
Password hashing and JWT token helpers.

Two separate concerns, both small enough to keep in one file:
  1. Hashing passwords with bcrypt (never store plaintext, ever).
  2. Issuing and decoding short-lived JWTs for stateless auth -- no
     server-side session store needed, which keeps the API horizontally
     scalable.

Note the JWT payload only carries the user's id (`sub`). Role is
deliberately NOT baked into the token -- see app/dependencies.py for why.

Password hashing calls the `bcrypt` library directly rather than going
through `passlib`. passlib 1.7.4 (the last release) detects the
installed bcrypt version by reading `bcrypt.__about__.__version__` --
an attribute bcrypt removed in 4.1.0. When that detection fails,
passlib's bcrypt backend misbehaves and can raise "password cannot be
longer than 72 bytes" even for short passwords, since the failure is in
passlib's internal handling, not the actual password length. passlib is
effectively unmaintained, so calling bcrypt directly avoids relying on
a compatibility shim that's broken for any bcrypt>=4.1 install.
"""
from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
from jose import jwt, JWTError

from app.config import settings

# bcrypt's algorithm has a genuine, hard 72-byte input limit (not a bug --
# an actual property of the Blowfish cipher it's built on). Truncating
# ourselves, consistently in both hash and verify, means a password
# longer than that degrades gracefully instead of throwing an error the
# person registering can't do anything about.
_BCRYPT_MAX_BYTES = 72


def hash_password(plain_password: str) -> str:
    password_bytes = plain_password.encode("utf-8")[:_BCRYPT_MAX_BYTES]
    hashed = bcrypt.hashpw(password_bytes, bcrypt.gensalt())
    return hashed.decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    password_bytes = plain_password.encode("utf-8")[:_BCRYPT_MAX_BYTES]
    return bcrypt.checkpw(password_bytes, hashed_password.encode("utf-8"))


def create_access_token(subject: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=settings.access_token_expire_minutes
    )
    payload = {"sub": subject, "exp": expire}
    return jwt.encode(payload, settings.secret_key, algorithm=settings.algorithm)


def decode_access_token(token: str) -> Optional[str]:
    """Returns the subject (user id, as a string) if the token is valid, else None."""
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        return payload.get("sub")
    except JWTError:
        return None
