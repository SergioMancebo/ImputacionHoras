from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    Numeric,
    String,
    UniqueConstraint,
    text,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class Project(Base):
    """Proyecto. Sus horas estimadas son siempre la suma de las de sus tareas."""

    __tablename__ = "projects"
    __table_args__ = (
        # Sin nombres repetidos, ignorando mayúsculas.
        Index("uq_projects_nombre_lower", text("lower(nombre)"), unique=True),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(120))
    cliente_departamento: Mapped[str] = mapped_column(String(120))
    activo: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())

    tasks: Mapped[list["Task"]] = relationship(
        back_populates="project", order_by="Task.id"
    )


class Task(Base):
    """Tarea propia de un único proyecto (1 proyecto → N tareas)."""

    __tablename__ = "tasks"
    __table_args__ = (
        CheckConstraint("horas_estimadas >= 0", name="horas_estimadas_no_negativas"),
        # Permite que time_entries exija que la tarea sea del proyecto indicado.
        UniqueConstraint("id", "project_id"),
        # Dentro de un proyecto no se repite el nombre de tarea (sin mayúsculas).
        Index(
            "uq_tasks_project_id_nombre_lower",
            "project_id",
            text("lower(nombre)"),
            unique=True,
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"), index=True)
    nombre: Mapped[str] = mapped_column(String(120))
    horas_estimadas: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), default=Decimal("0.00"), server_default="0.00"
    )
    activo: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())

    project: Mapped[Project] = relationship(back_populates="tasks")
