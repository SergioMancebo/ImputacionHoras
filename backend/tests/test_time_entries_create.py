"""POST /time-entries: altas y todas sus reglas."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.models import Chapter, Partida, Project
from tests.time_fixtures import (
    LAST_WEEK,
    MONDAY,
    TODAY,
    Catalog,
    Headers,
    create,
    entry,
    post,
    set_active,
    submit,
    user_id,
)


def test_alta_valida(client: TestClient, employee_headers: Headers, catalog) -> None:
    response = post(
        client, employee_headers, entry(catalog, hours="2.5", description="  Maqueta ")
    )

    assert response.status_code == 201
    body = response.json()
    e = body["entry"]
    assert (e["date"], e["hours"], e["description"]) == (
        MONDAY.isoformat(),
        "2.50",
        "Maqueta",
    )
    assert (e["project_nombre"], e["chapter_codigo"], e["chapter_descripcion"]) == (
        "Web cliente A",
        "1",
        "General",
    )
    assert (e["partida_codigo"], e["partida_descripcion"]) == ("101", "Diseño")
    assert (e["status"], e["submitted_at"]) == ("draft", None)
    assert e["project_activo"] and e["chapter_activo"] and e["partida_activo"]
    assert body["day_total"] == "2.50"
    assert body["jornada_diaria"] == "8.00"
    assert body["supera_jornada"] is False


@pytest.mark.parametrize(
    "hours",
    ["0.10", "0", "-1", "2.3", "0.125", "24.25", "25", "NaN", "Infinity", "abc", 0.1]
    + ["2,3", "0,10", "24,25", "1.5,0", "1,,5", "1.000,5", ",", "", None],
)
def test_horas_invalidas_dan_422(
    client: TestClient, employee_headers: Headers, catalog, hours
) -> None:
    response = post(client, employee_headers, entry(catalog, hours=hours))

    assert response.status_code == 422


@pytest.mark.parametrize(
    "hours", ["0.25", "0.5", "7.75", "24", 1, 2.5, "8.00", "2,5", " 7,75 ", "3,"]
)
def test_horas_validas(
    client: TestClient, employee_headers: Headers, catalog, hours
) -> None:
    assert (
        post(client, employee_headers, entry(catalog, hours=hours)).status_code == 201
    )


def test_tope_de_24_h_por_dia(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    create(client, employee_headers, entry(catalog, hours="20"))
    create(client, employee_headers, entry(catalog, hours="4", partida="desarrollo"))

    response = post(client, employee_headers, entry(catalog, hours="0.25"))

    assert response.status_code == 409
    assert response.json()["detail"] == "Con estas horas el día pasaría de 24 h"


def test_12_mas_12_25_en_un_dia_falla(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    create(client, employee_headers, entry(catalog, hours="12"))

    response = post(client, employee_headers, entry(catalog, hours="12.25"))

    assert response.status_code == 409


def test_el_tope_es_por_dia_y_por_usuario(
    client: TestClient,
    admin_headers: Headers,
    employee_headers: Headers,
    catalog,
) -> None:
    create(client, employee_headers, entry(catalog, hours="24"))

    # Otro día del mismo usuario y el mismo día de otro usuario: sí.
    tuesday = MONDAY + timedelta(days=1)
    assert (
        post(client, employee_headers, entry(catalog, day=tuesday)).status_code == 201
    )
    assert post(client, admin_headers, entry(catalog, hours="24")).status_code == 201


def test_aviso_si_supera_la_jornada(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    create(client, employee_headers, entry(catalog, hours="8"))

    body = post(client, employee_headers, entry(catalog, hours="1")).json()

    assert body["day_total"] == "9.00"
    assert body["supera_jornada"] is True


@pytest.mark.parametrize("days", [1, 4, 400])
def test_se_puede_imputar_en_el_futuro(
    client: TestClient, employee_headers: Headers, catalog, days: int
) -> None:
    day = TODAY + timedelta(days=days)

    response = post(client, employee_headers, entry(catalog, day=day))

    assert response.status_code == 201
    assert response.json()["entry"]["date"] == day.isoformat()


def test_la_coma_y_el_punto_guardan_lo_mismo(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    coma = create(client, employee_headers, entry(catalog, hours="1,75"))
    punto = create(client, employee_headers, entry(catalog, hours="1.75"))

    assert coma["hours"] == punto["hours"] == "1.75"


def test_varias_entradas_de_la_misma_partida_y_dia_se_suman(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    create(client, employee_headers, entry(catalog, hours="2", description="Mañana"))

    body = post(
        client, employee_headers, entry(catalog, hours="1.5", description="Tarde")
    ).json()

    assert body["day_total"] == "3.50"
    week = client.get(f"/weeks/{MONDAY}", headers=employee_headers).json()
    assert [e["description"] for e in week["entries"]] == ["Mañana", "Tarde"]
    assert week["total"] == "3.50"


def test_semanas_pasadas_abiertas_si_se_pueden_imputar(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    assert (
        post(client, employee_headers, entry(catalog, day=LAST_WEEK)).status_code == 201
    )


def test_con_otra_enviada_el_mismo_dia_se_sigue_imputando(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    enviada = create(client, employee_headers, entry(catalog))
    submit(client, employee_headers, enviada["id"])

    nueva = post(client, employee_headers, entry(catalog))

    assert nueva.status_code == 201
    assert nueva.json()["entry"]["status"] == "draft"


@pytest.mark.parametrize(
    ("model", "item", "detail"),
    [
        (Partida, "diseno", "La partida está desactivada"),
        (Chapter, "web_general", "El capítulo está desactivado"),
        (Project, "web", "El proyecto está desactivado"),
    ],
)
def test_lo_inactivo_bloquea_el_alta_en_los_tres_niveles(
    client: TestClient,
    employee_headers: Headers,
    catalog: Catalog,
    engine: Engine,
    model,
    item: str,
    detail: str,
) -> None:
    set_active(engine, model, getattr(catalog, item), False)

    response = post(client, employee_headers, entry(catalog))

    assert response.status_code == 409
    assert response.json()["detail"] == detail


def test_partida_inexistente_da_422(
    client: TestClient, employee_headers: Headers, catalog: Catalog
) -> None:
    response = post(client, employee_headers, {**entry(catalog), "partida_id": 999})

    assert response.status_code == 422
    assert response.json()["detail"] == "La partida no existe"


def test_descripcion_opcional_y_de_500_caracteres_como_mucho(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    data = entry(catalog)
    del data["description"]
    assert create(client, employee_headers, data)["description"] == ""
    long_ok = entry(catalog, partida="desarrollo", description="x" * 500)
    assert post(client, employee_headers, long_ok).status_code == 201
    too_long = entry(catalog, description="x" * 501)
    assert post(client, employee_headers, too_long).status_code == 422


@pytest.mark.parametrize(
    "extra",
    [
        {"user_id": 1},
        {"project_id": 1},
        {"status": "submitted"},
        {"created_at": "2026-01-01T00:00:00Z"},
    ],
)
def test_no_se_aceptan_campos_extra(
    client: TestClient, employee_headers: Headers, catalog, extra: dict
) -> None:
    response = post(client, employee_headers, {**entry(catalog), **extra})

    assert response.status_code == 422


def test_el_admin_tambien_imputa(
    client: TestClient, admin_headers: Headers, catalog
) -> None:
    assert post(client, admin_headers, entry(catalog)).status_code == 201


def test_sin_sesion_o_usuario_desactivado_da_401(
    client: TestClient,
    admin_headers: Headers,
    employee_headers: Headers,
    catalog,
) -> None:
    assert client.post("/time-entries", json=entry(catalog)).status_code == 401
    ana = user_id(client, employee_headers)
    client.patch(f"/users/{ana}", headers=admin_headers, json={"activo": False})

    assert post(client, employee_headers, entry(catalog)).status_code == 401
