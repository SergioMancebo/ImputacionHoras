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
from app.models import Chapter, Partida, Project

TODAY = date(2026, 12, 16)
MONDAY = date(2026, 12, 14)
TUESDAY = MONDAY + timedelta(days=1)
SUNDAY = MONDAY + timedelta(days=6)
LAST_WEEK = MONDAY - timedelta(days=7)

Headers = dict[str, str]


@dataclass
class Catalog:
    web: int
    web_general: int
    web_obra: int
    diseno: int
    desarrollo: int
    interno: int
    interno_general: int
    reuniones: int


@pytest.fixture(autouse=True)
def fixed_today() -> Iterator[None]:
    app.dependency_overrides[today_local] = lambda: TODAY
    yield
    app.dependency_overrides.pop(today_local, None)


def _chapter(db: Session, project: Project, codigo: str, descripcion: str) -> Chapter:
    chapter = Chapter(project_id=project.id, codigo=codigo, descripcion=descripcion)
    db.add(chapter)
    db.flush()
    return chapter


def _partida(db: Session, chapter: Chapter, codigo: str, descripcion: str) -> int:
    partida = Partida(
        project_id=chapter.project_id,
        chapter_id=chapter.id,
        codigo=codigo,
        descripcion=descripcion,
    )
    db.add(partida)
    db.flush()
    return partida.id


@pytest.fixture
def catalog(engine: Engine) -> Catalog:
    """Web cliente A: 1 General (101 Diseño) y 2 Obra (201 Desarrollo).
    Interno: 1 General (101 Reuniones)."""
    with Session(engine) as db:
        web = Project(nombre="Web cliente A", cliente_departamento="Cliente A")
        interno = Project(nombre="Interno", cliente_departamento="Dirección")
        db.add_all([web, interno])
        db.flush()
        web_general = _chapter(db, web, "1", "General")
        web_obra = _chapter(db, web, "2", "Obra")
        interno_general = _chapter(db, interno, "1", "General")
        result = Catalog(
            web=web.id,
            web_general=web_general.id,
            web_obra=web_obra.id,
            diseno=_partida(db, web_general, "101", "Diseño"),
            desarrollo=_partida(db, web_obra, "201", "Desarrollo"),
            interno=interno.id,
            interno_general=interno_general.id,
            reuniones=_partida(db, interno_general, "101", "Reuniones"),
        )
        db.commit()
        return result


def entry(
    catalog: Catalog,
    day: date = MONDAY,
    hours="2.5",
    partida: str = "diseno",
    description: str = "",
) -> dict:
    return {
        "date": day.isoformat(),
        "partida_id": getattr(catalog, partida),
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


def submit(client: TestClient, h: Headers, *ids: int):
    return client.post("/time-entries/submit", headers=h, json={"ids": list(ids)})


def reopen(client: TestClient, h: Headers, *ids: int):
    return client.post("/admin/entries/reopen", headers=h, json={"ids": list(ids)})


def user_id(client: TestClient, h: Headers) -> int:
    return client.get("/auth/me", headers=h).json()["id"]
