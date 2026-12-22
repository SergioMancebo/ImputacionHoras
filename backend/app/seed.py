"""Datos de prueba deterministas e idempotentes: `python -m app.seed`.

Crea lo que falte y no toca lo que ya existe, así que se puede lanzar varias veces.
Todo es inventado, también el Excel de `seed_data/` con la obra de ejemplo; la
contraseña de los empleados sale de SEED_PASSWORD. La estructura de una obra real
se carga aparte con `python -m app.import_estructura` y nunca va en git.
"""

import sys
from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_engine
from app.import_estructura import SEED_FILE, import_structure, read_structure
from app.models import Chapter, Partida, Project, User, UserRole
from app.security import hash_password
from app.services.users import get_by_email

OBRA = ("Obra de ejemplo", "Promotora de ejemplo")

# Proyectos sin estructura de obra: sus partidas van en «00 · General».
PROJECTS: list[tuple[str, str, list[tuple[str, str]]]] = [
    ("Web cliente A", "Cliente A", [("Diseño", "40"), ("Desarrollo", "120")]),
    (
        "App móvil cliente B",
        "Cliente B",
        [("Análisis", "20"), ("Desarrollo", "80"), ("Pruebas", "30")],
    ),
    ("Interno", "Dirección", [("Reuniones", "50"), ("Formación", "30")]),
]

EMPLOYEES: list[tuple[str, str]] = [
    ("Ana García", "ana@example.com"),
    ("Luis Pérez", "luis@example.com"),
]


@dataclass
class SeedResult:
    projects: int = 0
    chapters: int = 0
    partidas: int = 0
    users: int = 0


def _project(db: Session, nombre: str, cliente: str) -> tuple[Project, bool]:
    """El proyecto con ese nombre y si se acaba de crear."""
    project = db.scalar(select(Project).where(Project.nombre == nombre))
    if project is not None:
        return project, False
    project = Project(nombre=nombre, cliente_departamento=cliente)
    db.add(project)
    db.flush()
    return project, True


def _seed_general(
    db: Session, project: Project, partidas: list[tuple[str, str]], result: SeedResult
) -> None:
    """Capítulo «00 · General» con partidas 01, 02… (los mismos códigos que da la
    migración a las tareas antiguas)."""
    chapter = db.scalar(
        select(Chapter).where(Chapter.project_id == project.id, Chapter.codigo == "00")
    )
    if chapter is None:
        chapter = Chapter(project_id=project.id, codigo="00", descripcion="General")
        db.add(chapter)
        db.flush()
        result.chapters += 1
    existing = set(
        db.scalars(select(Partida.codigo).where(Partida.project_id == project.id))
    )
    for number, (descripcion, horas) in enumerate(partidas, start=1):
        codigo = f"{number:02d}"
        if codigo not in existing:
            db.add(
                Partida(
                    project_id=project.id,
                    chapter_id=chapter.id,
                    codigo=codigo,
                    descripcion=descripcion,
                    horas_estimadas=Decimal(horas),
                )
            )
            result.partidas += 1


def _seed_obra(db: Session, result: SeedResult) -> None:
    """Solo al crear el proyecto, para no pisar lo que se edite después."""
    project, created = _project(db, *OBRA)
    if created:
        imported = import_structure(db, project, read_structure(SEED_FILE))
        result.projects += 1
        result.chapters += imported.capitulos_nuevos
        result.partidas += imported.partidas_nuevas


def seed(db: Session, password: str) -> SeedResult:
    result = SeedResult()
    for nombre, cliente, partidas in PROJECTS:
        project, created = _project(db, nombre, cliente)
        result.projects += created
        _seed_general(db, project, partidas, result)
    _seed_obra(db, result)
    for nombre, email in EMPLOYEES:
        if get_by_email(db, email) is None:
            db.add(
                User(
                    nombre=nombre,
                    email=email,
                    password_hash=hash_password(password),
                    rol=UserRole.EMPLOYEE,
                )
            )
            result.users += 1
    db.commit()
    return result


def main() -> None:
    password = get_settings().seed_password
    if len(password) < 8:
        sys.exit("Define SEED_PASSWORD (mínimo 8 caracteres) en .env")
    with Session(get_engine()) as db:
        r = seed(db, password)
    print(
        f"Seed: {r.projects} proyectos, {r.chapters} capítulos, "
        f"{r.partidas} partidas y {r.users} usuarios nuevos"
    )


if __name__ == "__main__":
    main()
