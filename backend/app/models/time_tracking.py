from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class WeekStatus(StrEnum):
    DRAFT = "draft"
    SUBMITTED = "submitted"


class WeeklySubmission(Base):
    """Estado de la semana (lunes ISO) de un usuario."""

    __tablename__ = "weekly_submissions"
    __table_args__ = (
        UniqueConstraint("user_id", "week_start_date"),
        CheckConstraint("estado IN ('draft', 'submitted')", name="estado_valido"),
        CheckConstraint(
            "EXTRACT(ISODOW FROM week_start_date) = 1", name="semana_empieza_en_lunes"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    week_start_date: Mapped[date] = mapped_column(Date)
    estado: Mapped[str] = mapped_column(
        String(20), default=WeekStatus.DRAFT, server_default=WeekStatus.DRAFT.value
    )
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Quién la envió: el propio usuario o un admin en su nombre. Vacío en borrador.
    submitted_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))


class TimeEntry(Base):
    """Imputación de horas de un usuario a un proyecto + tarea en una fecha."""

    __tablename__ = "time_entries"
    __table_args__ = (
        # La tarea tiene que pertenecer al proyecto indicado.
        ForeignKeyConstraint(
            ["task_id", "project_id"],
            ["tasks.id", "tasks.project_id"],
            name="fk_time_entries_task_project",
        ),
        CheckConstraint("hours > 0 AND hours <= 24", name="horas_en_rango"),
        Index("ix_time_entries_user_id_date", "user_id", "date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"))
    task_id: Mapped[int] = mapped_column(ForeignKey("tasks.id"), index=True)
    date: Mapped[date] = mapped_column(Date)
    hours: Mapped[Decimal] = mapped_column(Numeric(4, 2))
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
