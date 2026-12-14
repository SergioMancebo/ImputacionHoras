"""Dependencias de FastAPI para autenticación y permisos por rol."""

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import User, UserRole
from app.security import decode_access_token

_bearer = HTTPBearer(auto_error=False)

_NO_AUTH = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="No autenticado",
    headers={"WWW-Authenticate": "Bearer"},
)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    """Usuario del token. Se relee de la BD: un cambio de rol o una baja
    se aplican en la siguiente petición."""
    if credentials is None:
        raise _NO_AUTH
    user_id = decode_access_token(credentials.credentials, get_settings().jwt_secret)
    user = db.get(User, user_id) if user_id is not None else None
    if user is None or not user.activo:
        raise _NO_AUTH
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.rol != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo un administrador puede hacer esto",
        )
    return user
