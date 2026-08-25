"""
Auth dependencies: "who is making this request" and "are they allowed to
do this."

We deliberately look the user up in the DB on every request (instead of
trusting a role claim embedded in the JWT). It costs one indexed query,
but it means a role change or account deactivation takes effect
immediately instead of only after the user's existing token expires --
worth it for a system that gates access to student grades.
"""
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, UserRole
from app.security import decode_access_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/login")


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    user_id = decode_access_token(token)
    if user_id is None:
        raise credentials_error

    user = db.get(User, int(user_id))
    if user is None:
        raise credentials_error

    return user


def require_role(*allowed_roles: UserRole):
    """
    Dependency factory for role-gating an endpoint, e.g.:

        @router.post("/exams")
        def create_exam(..., user: User = Depends(require_role(UserRole.INSTRUCTOR))):
            ...

    Returns a dependency (not a decorator) so it composes naturally with
    FastAPI's existing Depends() mechanism, and so the same check can be
    reused with different role sets across routers.
    """

    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"This action requires one of: {[r.value for r in allowed_roles]}",
            )
        return current_user

    return role_checker
