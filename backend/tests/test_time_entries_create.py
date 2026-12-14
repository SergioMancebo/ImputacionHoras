"""POST /time-entries: altas y todas sus reglas."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.models import Project, Task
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
    submit_week,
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
    assert (e["project_nombre"], e["task_nombre"]) == ("Web cliente A", "Diseño")
    assert (e["project_activo"], e["task_activo"]) == (True, True)
    assert body["day_total"] == "2.50"
    assert body["jornada_diaria"] == "8.00"
    assert body["supera_jornada"] is False


@pytest.mark.parametrize(
    "hours",
    ["0.10", "0", "-1", "2.3", "0.125", "24.25", "25", "NaN", "Infinity", "abc", 0.1],
)
def test_horas_invalidas_dan_422(
    client: TestClient, employee_headers: Headers, catalog, hours
) -> None:
    response = post(client, employee_headers, entry(catalog, hours=hours))

    assert response.status_code == 422


@pytest.mark.parametrize("hours", ["0.25", "0.5", "7.75", "24", 1, 2.5, "8.00"])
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
    create(client, employee_headers, entry(catalog, hours="4", task="desarrollo"))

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


def test_no_se_imputa_en_el_futuro(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    tomorrow = TODAY + timedelta(days=1)

    response = post(client, employee_headers, entry(catalog, day=tomorrow))

    assert response.status_code == 422
    assert response.json()["detail"] == "No se pueden imputar horas en fechas futuras"
    assert post(client, employee_headers, entry(catalog, day=TODAY)).status_code == 201


def test_semanas_pasadas_abiertas_si_se_pueden_imputar(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    assert (
        post(client, employee_headers, entry(catalog, day=LAST_WEEK)).status_code == 201
    )


def test_semana_enviada_bloquea_el_alta(
    client: TestClient, employee_headers: Headers, catalog, engine: Engine
) -> None:
    submit_week(engine, user_id(client, employee_headers))

    response = post(client, employee_headers, entry(catalog))

    assert response.status_code == 409
    assert response.json()["detail"] == "La semana está enviada: no se puede modificar"
    # Otra semana sin enviar sigue abierta.
    assert (
        post(client, employee_headers, entry(catalog, day=LAST_WEEK)).status_code == 201
    )


def test_tarea_inactiva_bloquea_el_alta(
    client: TestClient, employee_headers: Headers, catalog: Catalog, engine: Engine
) -> None:
    set_active(engine, Task, catalog.diseno, False)

    response = post(client, employee_headers, entry(catalog))

    assert response.status_code == 409
    assert response.json()["detail"] == "La tarea está desactivada"


def test_proyecto_inactivo_bloquea_el_alta(
    client: TestClient, employee_headers: Headers, catalog: Catalog, engine: Engine
) -> None:
    set_active(engine, Project, catalog.web, False)

    response = post(client, employee_headers, entry(catalog, task="desarrollo"))

    assert response.status_code == 409
    assert response.json()["detail"] == "El proyecto está desactivado"


@pytest.mark.parametrize("cambio", [{"project_id": "interno"}, {"task_id": 999}])
def test_tarea_de_otro_proyecto_o_inexistente_da_422(
    client: TestClient, employee_headers: Headers, catalog: Catalog, cambio: dict
) -> None:
    data = entry(catalog)
    for key, value in cambio.items():
        data[key] = getattr(catalog, value) if isinstance(value, str) else value

    response = post(client, employee_headers, data)

    assert response.status_code == 422
    assert response.json()["detail"] == "La tarea no existe o no es de ese proyecto"


def test_descripcion_opcional_y_de_500_caracteres_como_mucho(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    data = entry(catalog)
    del data["description"]
    assert create(client, employee_headers, data)["description"] == ""
    long_ok = entry(catalog, task="desarrollo", description="x" * 500)
    assert post(client, employee_headers, long_ok).status_code == 201
    too_long = entry(catalog, description="x" * 501)
    assert post(client, employee_headers, too_long).status_code == 422


@pytest.mark.parametrize(
    "extra", [{"user_id": 1}, {"id": 5}, {"created_at": "2026-01-01T00:00:00Z"}]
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
