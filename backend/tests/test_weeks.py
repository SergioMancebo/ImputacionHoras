"""GET /weeks/{lunes}, fechas locales y concurrencia del tope diario."""

import threading
import time
from datetime import date, datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from app.clock import today_local, week_days, week_start
from app.config import get_settings
from app.models import User
from app.schemas.time_entries import EntryIn
from app.services import time_entries as service
from tests.time_fixtures import (
    LAST_WEEK,
    MONDAY,
    SUNDAY,
    TODAY,
    TUESDAY,
    Catalog,
    Headers,
    create,
    entry,
    submit,
)


def test_semana_vacia_tiene_los_7_dias_a_cero_y_esta_en_borrador(
    client: TestClient, employee_headers: Headers
) -> None:
    response = client.get(f"/weeks/{MONDAY}", headers=employee_headers)

    assert response.status_code == 200
    body = response.json()
    assert body["estado"] == "draft"
    assert body["hoy"] == TODAY.isoformat()
    assert body["jornada_diaria"] == "8.00"
    assert [d["date"] for d in body["days"]] == [
        d.isoformat() for d in week_days(MONDAY)
    ]
    assert {d["total"] for d in body["days"]} == {"0.00"}
    assert body["total"] == "0.00"
    assert body["entries"] == []


def test_semana_con_imputaciones_y_totales(
    client: TestClient, admin_headers: Headers, employee_headers: Headers, catalog
) -> None:
    create(client, employee_headers, entry(catalog, hours="2.5"))
    create(client, employee_headers, entry(catalog, hours="3", partida="desarrollo"))
    create(client, employee_headers, entry(catalog, hours="2.5", partida="reuniones"))
    create(client, employee_headers, entry(catalog, day=TUESDAY, hours="9"))
    # Fuera de la semana o de otro usuario: no cuentan.
    create(client, employee_headers, entry(catalog, day=MONDAY - timedelta(days=1)))
    create(client, admin_headers, entry(catalog, hours="5"))

    body = client.get(f"/weeks/{MONDAY}", headers=employee_headers).json()

    days = {d["date"]: d for d in body["days"]}
    assert days[MONDAY.isoformat()]["total"] == "8.00"
    assert days[MONDAY.isoformat()]["supera_jornada"] is False
    assert days[TUESDAY.isoformat()]["total"] == "9.00"
    assert days[TUESDAY.isoformat()]["supera_jornada"] is True
    assert days[SUNDAY.isoformat()]["total"] == "0.00"
    assert body["total"] == "17.00"
    assert len(body["entries"]) == 4
    first = body["entries"][0]
    assert (first["project_nombre"], first["partida_codigo"], first["hours"]) == (
        "Web cliente A",
        "101",
        "2.50",
    )


def test_el_estado_de_la_semana_sale_de_sus_imputaciones(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    def estado(monday: date = MONDAY) -> str:
        return client.get(f"/weeks/{monday}", headers=employee_headers).json()["estado"]

    lunes = create(client, employee_headers, entry(catalog))
    martes = create(client, employee_headers, entry(catalog, day=TUESDAY))
    create(client, employee_headers, entry(catalog, day=LAST_WEEK))
    assert estado() == "draft"

    submit(client, employee_headers, lunes["id"])
    assert estado() == "partial"

    submit(client, employee_headers, martes["id"])
    assert estado() == "submitted"
    assert estado(LAST_WEEK) == "draft"


@pytest.mark.parametrize("param", [TUESDAY.isoformat(), "2026-13-01", "lunes"])
def test_la_semana_se_pide_por_su_lunes(
    client: TestClient, employee_headers: Headers, param: str
) -> None:
    assert client.get(f"/weeks/{param}", headers=employee_headers).status_code == 422


def test_semana_sin_sesion_da_401(client: TestClient) -> None:
    assert client.get(f"/weeks/{MONDAY}").status_code == 401


def test_semanas_iso() -> None:
    assert week_start(date(2026, 12, 20)) == date(2026, 12, 14)  # domingo
    assert week_start(date(2026, 12, 14)) == date(2026, 12, 14)  # lunes
    assert week_start(date(2027, 1, 1)) == date(2026, 12, 28)  # cruza de año
    assert len(week_days(MONDAY)) == 7


def test_hoy_es_el_dia_en_la_zona_de_la_empresa() -> None:
    tz = ZoneInfo(get_settings().app_timezone)
    assert get_settings().app_timezone == "Europe/Madrid"
    assert today_local() == datetime.now(tz).date()


def test_dos_altas_a_la_vez_no_se_pasan_del_tope(
    engine: Engine, catalog: Catalog, client: TestClient, employee_headers: Headers
) -> None:
    """La primera escritura bloquea al usuario: la segunda espera y, al ver ya
    las 20 h de la primera, se rechaza."""
    with Session(engine) as db1, Session(engine) as db2:
        ana_1 = db1.scalar(select(User).where(User.email == "ana@example.com"))
        ana_2 = db2.scalar(select(User).where(User.email == "ana@example.com"))
        data = entry(catalog, hours="20")
        errors: list[Exception] = []

        service.lock_user(db1, ana_1.id)  # la petición 1 está a mitad

        def second_request() -> None:
            try:
                service.create_entry(db2, ana_2, EntryIn(**data))
            except service.EntryError as exc:
                errors.append(exc)

        worker = threading.Thread(target=second_request)
        worker.start()
        time.sleep(0.5)
        assert worker.is_alive(), "la segunda petición debería estar esperando"

        service.create_entry(db1, ana_1, EntryIn(**data))  # hace commit
        worker.join(timeout=10)

        assert not worker.is_alive()
        assert [type(e) for e in errors] == [service.ConflictError]
        week = service.get_week(db1, ana_1, MONDAY, TODAY)
        assert week.total == Decimal("20.00")
