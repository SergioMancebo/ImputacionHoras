"""Catálogo de tres niveles: Proyecto > Capítulo > Partida."""

from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    ForeignKeyConstraint,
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
    """Proyecto. Sus horas estimadas son siempre la suma de las de sus partidas."""

    __tablename__ = "projects"
    __table_args__ = (
        # Sin nombres repetidos, ignorando mayúsculas.
        Index("uq_projects_nombre_lower", text("lower(nombre)"), unique=True),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(120))
    cliente_departamento: Mapped[str] = mapped_column(String(120))
    activo: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())

    chapters: Mapped[list["Chapter"]] = relationship(
        back_populates="project", order_by="Chapter.id"
    )


class Chapter(Base):
    """Capítulo de un proyecto. El código no se repite dentro del proyecto."""

    __tablename__ = "chapters"
    __table_args__ = (
        UniqueConstraint("project_id", "codigo"),
        # Permite que partidas exija que el capítulo sea del mismo proyecto.
        UniqueConstraint("id", "project_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"))
    codigo: Mapped[str] = mapped_column(String(20))
    descripcion: Mapped[str] = mapped_column(String(200))
    activo: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())

    project: Mapped[Project] = relationship(back_populates="chapters")
    partidas: Mapped[list["Partida"]] = relationship(
        back_populates="chapter", order_by="Partida.id"
    )


class Partida(Base):
    """Partida de un capítulo: es donde se imputan las horas. El código no se
    repite en todo el proyecto; la descripción sí puede repetirse."""

    __tablename__ = "partidas"
    __table_args__ = (
        CheckConstraint("horas_estimadas >= 0", name="horas_estimadas_no_negativas"),
        UniqueConstraint("project_id", "codigo"),
        # Permite que time_entries exija que la partida sea del proyecto indicado.
        UniqueConstraint("id", "project_id"),
        # El capítulo tiene que ser del mismo proyecto que la partida.
        ForeignKeyConstraint(
            ["chapter_id", "project_id"],
            ["chapters.id", "chapters.project_id"],
            name="fk_partidas_chapter_project",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"))
    chapter_id: Mapped[int] = mapped_column(index=True)
    codigo: Mapped[str] = mapped_column(String(20))
    descripcion: Mapped[str] = mapped_column(String(200))
    # Vacío = sin estimación.
    horas_estimadas: Mapped[Decimal | None] = mapped_column(Numeric(6, 2))
    activo: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())

    chapter: Mapped[Chapter] = relationship(back_populates="partidas")
