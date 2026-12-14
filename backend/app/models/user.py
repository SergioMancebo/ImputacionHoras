from decimal import Decimal
from enum import StrEnum

from sqlalchemy import Boolean, CheckConstraint, Numeric, String, true
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class UserRole(StrEnum):
    ADMIN = "admin"
    EMPLOYEE = "employee"


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("rol IN ('admin', 'employee')", name="rol_valido"),
        CheckConstraint(
            "jornada_diaria > 0 AND jornada_diaria <= 24", name="jornada_valida"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    rol: Mapped[str] = mapped_column(
        String(20), default=UserRole.EMPLOYEE, server_default=UserRole.EMPLOYEE.value
    )
    jornada_diaria: Mapped[Decimal] = mapped_column(
        Numeric(4, 2), default=Decimal("8.00"), server_default="8.00"
    )
    activo: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
