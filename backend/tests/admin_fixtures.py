"""Datos de las pruebas del panel del admin."""

from datetime import date
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.models import Task
from tests.time_fixtures import (
    LAST_WEEK,
    MONDAY,
    TUESDAY,
    Catalog,
    Headers,
    create,
    entry,
    user_id,
)

NOVEMBER = date(2026, 11, 20)


@pytest.fixture
def team(
    client: TestClient,
    engine: Engine,
    admin_headers: Headers,
    employee_headers: Headers,
    catalog: Catalog,
) -> dict:
    """Ana y el admin imputan en diciembre (y Ana también en noviembre); la
    semana del 14/12 de Ana está enviada."""
    with Session(engine) as db:
        for task_id, hours in [(catalog.diseno, "10"), (catalog.desarrollo, "20")]:
            db.get(Task, task_id).horas_estimadas = Decimal(hours)
        db.commit()
    ana, admin = employee_headers, admin_headers
    create(client, ana, entry(catalog, day=NOVEMBER, hours="4", description="nov"))
    create(client, ana, entry(catalog, day=LAST_WEEK, hours="2", task="desarrollo"))
    create(client, ana, entry(catalog, hours="6.5", description="=1+1"))
    create(client, ana, entry(catalog, day=TUESDAY, hours="0.75", task="reuniones"))
    create(client, admin, entry(catalog, hours="3", task="desarrollo"))
    client.post(f"/weeks/{MONDAY}/submit", headers=ana)
    return {"ana": user_id(client, ana), "admin": user_id(client, admin)}
