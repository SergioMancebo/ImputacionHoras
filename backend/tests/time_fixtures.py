"""Datos comunes de las pruebas de imputaciones.

"Hoy" es siempre el miércoles 16/12/2026; su semana empieza el lunes 14/12.
"""

from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.clock import today_local
from app.main import app
from app.models import Project, Task, WeeklySubmission, WeekStatus

TODAY = date(2026, 12, 16)
MONDAY = date(2026, 12, 14)
TUESDAY = MONDAY + timedelta(days=1)
SUNDAY = MONDAY + timedelta(days=6)
LAST_WEEK = MONDAY - timedelta(days=7)

Headers = dict[str, str]


@dataclass
class Catalog:
    web: int
    diseno: int
    desarrollo: int
    interno: int
    reuniones: int


@pytest.fixture(autouse=True)
def fixed_today() -> Iterator[None]:
    app.dependency_overrides[today_local] = lambda: TODAY
    yield
    app.dependency_overrides.pop(today_local, None)


@pytest.fixture
def catalog(engine: Engine) -> Catalog:
    with Session(engine) as db:
        web = Project(nombre="Web cliente A", cliente_departamento="Cliente A")
        interno = Project(nombre="Interno", cliente_departamento="Dirección")
        db.add_all([web, interno])
        db.flush()
        diseno = Task(project_id=web.id, nombre="Diseño")
        desarrollo = Task(project_id=web.id, nombre="Desarrollo")
        reuniones = Task(project_id=interno.id, nombre="Reuniones")
        db.add_all([diseno, desarrollo, reuniones])
        db.commit()
        return Catalog(web.id, diseno.id, desarrollo.id, interno.id, reuniones.id)


def entry(
    catalog: Catalog,
    day: date = MONDAY,
    hours="2.5",
    task: str = "diseno",
    description: str = "",
) -> dict:
    task_id = getattr(catalog, task)
    project_id = catalog.interno if task == "reuniones" else catalog.web
    return {
        "date": day.isoformat(),
        "project_id": project_id,
        "task_id": task_id,
        "hours": hours,
        "description": description,
    }


def post(client: TestClient, h: Headers, data: dict):
    return client.post("/time-entries", headers=h, json=data)


def create(client: TestClient, h: Headers, data: dict) -> dict:
    response = post(client, h, data)
    assert response.status_code == 201, response.text
    return response.json()["entry"]


def set_active(engine: Engine, model, obj_id: int, activo: bool) -> None:
    with Session(engine) as db:
        db.get(model, obj_id).activo = activo
        db.commit()


def submit_week(engine: Engine, user_id: int, monday: date = MONDAY) -> None:
    """Marca la semana como enviada (el endpoint para enviar llega en la Fase 4)."""
    with Session(engine) as db:
        db.add(
            WeeklySubmission(
                user_id=user_id, week_start_date=monday, estado=WeekStatus.SUBMITTED
            )
        )
        db.commit()


def user_id(client: TestClient, h: Headers) -> int:
    return client.get("/auth/me", headers=h).json()["id"]
