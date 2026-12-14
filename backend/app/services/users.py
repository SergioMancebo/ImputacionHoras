"""Lógica de negocio de usuarios, separada de la API para poder probarla."""

import logging

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import User, UserRole
from app.schemas.users import UserCreate, UserUpdate
from app.security import hash_password, verify_password

log = logging.getLogger(__name__)


class UserError(Exception):
    """Error de negocio con un mensaje para mostrar al usuario."""


class EmailInUseError(UserError):
    def __init__(self) -> None:
        super().__init__("Ya existe un usuario con ese email")


class SelfLockoutError(UserError):
    pass


class InactiveUserError(UserError):
    def __init__(self) -> None:
        super().__init__("Usuario desactivado")


def normalize_email(email: str) -> str:
    return email.strip().lower()


def get_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == normalize_email(email)))


def list_users(db: Session) -> list[User]:
    return list(db.scalars(select(User).order_by(func.lower(User.nombre), User.id)))


def create_user(db: Session, data: UserCreate) -> User:
    if get_by_email(db, data.email):
        raise EmailInUseError()
    user = User(
        nombre=data.nombre,
        email=normalize_email(data.email),
        password_hash=hash_password(data.password),
        rol=data.rol,
        jornada_diaria=data.jornada_diaria,
        activo=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def update_user(db: Session, user: User, data: UserUpdate, actor: User) -> User:
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    if user.id == actor.id:
        if changes.get("activo") is False:
            raise SelfLockoutError("No puedes desactivar tu propio usuario")
        if changes.get("rol", UserRole.ADMIN) != UserRole.ADMIN:
            raise SelfLockoutError("No puedes quitarte el rol de administrador")
    if "email" in changes:
        email = normalize_email(changes.pop("email"))
        other = get_by_email(db, email)
        if other is not None and other.id != user.id:
            raise EmailInUseError()
        user.email = email
    if "password" in changes:
        user.password_hash = hash_password(changes.pop("password"))
    for field, value in changes.items():
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return user


def authenticate(db: Session, email: str, password: str) -> User | None:
    """Devuelve el usuario si email y contraseña son correctos.

    Lanza InactiveUserError si son correctos pero el usuario está desactivado.
    """
    user = get_by_email(db, email)
    if not verify_password(password, user.password_hash if user else None):
        return None
    if not user.activo:
        raise InactiveUserError()
    return user


def ensure_first_admin(db: Session, email: str, password: str, nombre: str) -> bool:
    """Crea el primer admin si no hay ninguno. Devuelve True si lo ha creado."""
    if db.scalar(select(User.id).where(User.rol == UserRole.ADMIN).limit(1)):
        return False
    if not email or not password:
        log.warning("No hay ningún admin y faltan ADMIN_EMAIL o ADMIN_PASSWORD")
        return False
    if get_by_email(db, email):
        log.error("No se crea el admin: %s ya existe como empleado", email)
        return False
    db.add(
        User(
            nombre=nombre,
            email=normalize_email(email),
            password_hash=hash_password(password),
            rol=UserRole.ADMIN,
        )
    )
    db.commit()
    log.info("Primer admin creado: %s", normalize_email(email))
    return True
