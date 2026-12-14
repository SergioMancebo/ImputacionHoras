"""Datos de prueba deterministas e idempotentes: `python -m app.seed`.

Crea lo que falte y no toca lo que ya existe, así que se puede lanzar varias veces.
Los datos son inventados. La contraseña de los empleados sale de SEED_PASSWORD.
"""

import sys
from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_engine
from app.models import Project, Task, User, UserRole
from app.security import hash_password
from app.services.users import get_by_email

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
    tasks: int = 0
    users: int = 0


def seed(db: Session, password: str) -> SeedResult:
    result = SeedResult()
    for nombre, cliente, tasks in PROJECTS:
        project = db.scalar(select(Project).where(Project.nombre == nombre))
        if project is None:
            project = Project(nombre=nombre, cliente_departamento=cliente)
            db.add(project)
            db.flush()
            result.projects += 1
        existing = set(
            db.scalars(select(Task.nombre).where(Task.project_id == project.id))
        )
        for task_name, horas in tasks:
            if task_name not in existing:
                db.add(
                    Task(
                        project_id=project.id,
                        nombre=task_name,
                        horas_estimadas=Decimal(horas),
                    )
                )
                result.tasks += 1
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
    print(f"Seed: {r.projects} proyectos, {r.tasks} tareas, {r.users} usuarios nuevos")


if __name__ == "__main__":
    main()
