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
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class EntryStatus(StrEnum):
    DRAFT = "draft"
    SUBMITTED = "submitted"


class TimeEntry(Base):
    """Imputación de horas de un usuario a una partida en una fecha.

    Puede haber varias de la misma partida, usuario y día (p. ej. con notas
    distintas). Cada una se envía y se bloquea por separado.
    """

    __tablename__ = "time_entries"
    __table_args__ = (
        # La partida tiene que pertenecer al proyecto indicado.
        ForeignKeyConstraint(
            ["partida_id", "project_id"],
            ["partidas.id", "partidas.project_id"],
            name="fk_time_entries_partida_project",
        ),
        CheckConstraint("hours > 0 AND hours <= 24", name="horas_en_rango"),
        CheckConstraint("status IN ('draft', 'submitted')", name="status_valido"),
        # Un borrador no tiene datos de envío.
        CheckConstraint(
            "status = 'submitted' OR "
            "(submitted_at IS NULL AND submitted_by_id IS NULL)",
            name="borrador_sin_envio",
        ),
        Index("ix_time_entries_user_id_date", "user_id", "date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"))
    partida_id: Mapped[int] = mapped_column(index=True)
    date: Mapped[date] = mapped_column(Date)
    hours: Mapped[Decimal] = mapped_column(Numeric(4, 2))
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    status: Mapped[str] = mapped_column(
        String(20), default=EntryStatus.DRAFT, server_default=EntryStatus.DRAFT.value
    )
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Quién la envió: su dueño o un admin en su nombre. Vacío en borrador.
    submitted_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
