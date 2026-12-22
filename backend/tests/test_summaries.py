"""Resúmenes del usuario: semana por proyecto y tarea, y mes natural."""

from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.models import Partida
from app.services.errors import InvalidEntryError
from app.services.summaries import parse_month
from tests.time_fixtures import (
    LAST_WEEK,
    MONDAY,
    TUESDAY,
    Catalog,
    Headers,
    create,
    entry,
    set_active,
    submit,
)

# Semana que cruza de mes: lunes 30/11/2026 a domingo 06/12/2026.
CROSS = date(2026, 11, 30)


def week(client: TestClient, h: Headers, monday=MONDAY):
    return client.get(f"/summaries/week/{monday}", headers=h)


def month(client: TestClient, h: Headers, value: str):
    return client.get(f"/summaries/month/{value}", headers=h)


def test_resumen_semanal_por_proyecto_capitulo_y_partida(
    client: TestClient, employee_headers: Headers, catalog: Catalog
) -> None:
    create(client, employee_headers, entry(catalog, hours="2.5"))
    create(client, employee_headers, entry(catalog, day=TUESDAY, hours="1.25"))
    create(client, employee_headers, entry(catalog, hours="4", partida="desarrollo"))
    create(client, employee_headers, entry(catalog, hours="0.75", partida="reuniones"))
    create(client, employee_headers, entry(catalog, day=LAST_WEEK, hours="8"))

    response = week(client, employee_headers)

    assert response.status_code == 200
    body = response.json()
    assert body["week_start"] == "2026-12-14"
    assert body["week_end"] == "2026-12-20"
    assert body["estado"] == "draft"
    assert (body["total"], body["objetivo"]) == ("8.50", "40.00")
    resumen = [
        (
            p["project_nombre"],
            p["hours"],
            c["chapter_codigo"],
            c["hours"],
            [(t["partida_codigo"], t["partida_descripcion"], t["hours"])],
        )
        for p in body["projects"]
        for c in p["chapters"]
        for t in c["partidas"]
    ]
    assert resumen == [
        ("Interno", "0.75", "1", "0.75", [("101", "Reuniones", "0.75")]),
        ("Web cliente A", "7.75", "1", "3.75", [("101", "Diseño", "3.75")]),
        ("Web cliente A", "7.75", "2", "4.00", [("201", "Desarrollo", "4.00")]),
    ]


def test_resumen_semanal_separa_lo_enviado_y_marca_lo_inactivo(
    client: TestClient, engine: Engine, employee_headers: Headers, catalog: Catalog
) -> None:
    uno = create(client, employee_headers, entry(catalog, hours="2"))
    dos = create(client, employee_headers, entry(catalog, hours="1.5"))
    set_active(engine, Partida, catalog.diseno, False)
    submit(client, employee_headers, uno["id"])

    body = week(client, employee_headers).json()

    assert body["estado"] == "partial"
    assert (body["total"], body["total_enviado"], body["total_borrador"]) == (
        "3.50",
        "2.00",
        "1.50",
    )
    capitulo = body["projects"][0]["chapters"][0]
    for nivel in (body["projects"][0], capitulo, capitulo["partidas"][0]):
        assert (nivel["hours"], nivel["enviadas"], nivel["borrador"]) == (
            "3.50",
            "2.00",
            "1.50",
        )
    assert capitulo["partidas"][0]["partida_activo"] is False

    submit(client, employee_headers, dos["id"])
    assert week(client, employee_headers).json()["estado"] == "submitted"


def test_resumen_semanal_vacio_y_errores(
    client: TestClient, employee_headers: Headers
) -> None:
    body = week(client, employee_headers).json()

    assert (body["total"], body["projects"]) == ("0.00", [])
    assert week(client, employee_headers, TUESDAY).status_code == 422
    assert week(client, {}).status_code == 401


def test_cada_uno_ve_solo_sus_horas(
    client: TestClient,
    admin_headers: Headers,
    employee_headers: Headers,
    catalog: Catalog,
) -> None:
    create(client, admin_headers, entry(catalog, hours="5"))

    assert week(client, employee_headers).json()["total"] == "0.00"
    assert month(client, employee_headers, "2026-12").json()["total"] == "0.00"
    assert month(client, admin_headers, "2026-12").json()["total"] == "5.00"


def test_mes_con_semana_que_cruza_de_mes(
    client: TestClient, employee_headers: Headers, catalog: Catalog
) -> None:
    """La semana del 30/11 al 06/12 reparte sus horas entre noviembre y diciembre
    según la fecha de cada imputación; enviada o no, todo suma en el mes."""
    create(client, employee_headers, entry(catalog, day=date(2026, 11, 2), hours="1"))
    cross = create(client, employee_headers, entry(catalog, day=CROSS, hours="3"))
    create(client, employee_headers, entry(catalog, day=date(2026, 12, 1), hours="2"))
    domingo = create(
        client,
        employee_headers,
        entry(catalog, day=date(2026, 12, 6), hours="1.5", partida="reuniones"),
    )
    create(client, employee_headers, entry(catalog, hours="6.25"))
    submit(client, employee_headers, cross["id"], domingo["id"])

    nov = month(client, employee_headers, "2026-11").json()
    dic = month(client, employee_headers, "2026-12").json()

    assert (nov["start"], nov["end"]) == ("2026-11-01", "2026-11-30")
    assert (nov["total"], nov["total_enviado"], nov["total_borrador"]) == (
        "4.00",
        "3.00",
        "1.00",
    )
    assert [(w["week_start"], w["estado"], w["hours"]) for w in nov["weeks"]] == [
        ("2026-10-26", "draft", "0.00"),
        ("2026-11-02", "draft", "1.00"),
        ("2026-11-09", "draft", "0.00"),
        ("2026-11-16", "draft", "0.00"),
        ("2026-11-23", "draft", "0.00"),
        ("2026-11-30", "submitted", "3.00"),
    ]
    assert (dic["start"], dic["end"]) == ("2026-12-01", "2026-12-31")
    assert (dic["total"], dic["total_enviado"], dic["total_borrador"]) == (
        "9.75",
        "1.50",
        "8.25",
    )
    # En diciembre, esa semana tiene lo del 1 en borrador y lo del 6 enviado.
    assert dic["weeks"][0]["estado"] == "partial"
    assert [w["week_start"] for w in dic["weeks"]] == [
        "2026-11-30",
        "2026-12-07",
        "2026-12-14",
        "2026-12-21",
        "2026-12-28",
    ]
    assert [(p["project_nombre"], p["hours"]) for p in dic["projects"]] == [
        ("Interno", "1.50"),
        ("Web cliente A", "8.25"),
    ]


def test_mes_con_semana_que_cruza_de_año(
    client: TestClient, employee_headers: Headers, catalog: Catalog
) -> None:
    """Semana del 29/12/2025 al 04/01/2026."""
    create(client, employee_headers, entry(catalog, day=date(2025, 12, 31), hours="2"))
    create(client, employee_headers, entry(catalog, day=date(2026, 1, 2), hours="3.5"))
    create(client, employee_headers, entry(catalog, day=date(2026, 1, 5), hours="1"))

    dic = month(client, employee_headers, "2025-12").json()
    ene = month(client, employee_headers, "2026-01").json()

    assert dic["total"] == "2.00"
    assert ene["total"] == "4.50"
    assert ene["weeks"][0] == {
        "week_start": "2025-12-29",
        "estado": "draft",
        "hours": "3.50",
    }


@pytest.mark.parametrize("value", ["2026-13", "2026-1", "2026-12-01", "abc", "12-2026"])
def test_mes_mal_indicado_da_422(
    client: TestClient, employee_headers: Headers, value: str
) -> None:
    assert month(client, employee_headers, value).status_code == 422


def test_parse_month() -> None:
    assert parse_month("2028-02") == (date(2028, 2, 1), date(2028, 2, 29))
    with pytest.raises(InvalidEntryError):
        parse_month("2028-00")
