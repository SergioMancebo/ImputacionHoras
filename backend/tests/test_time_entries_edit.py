"""PUT y DELETE /time-entries/{id}."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.models import Project, Task
from tests.time_fixtures import (
    LAST_WEEK,
    SUNDAY,
    TODAY,
    TUESDAY,
    Catalog,
    Headers,
    create,
    entry,
    set_active,
    submit_week,
    user_id,
)


def put(client: TestClient, h: Headers, entry_id: int, data: dict):
    return client.put(f"/time-entries/{entry_id}", headers=h, json=data)


def test_editar_horas_y_descripcion(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    e = create(client, employee_headers, entry(catalog, hours="2.5"))

    response = put(
        client, employee_headers, e["id"], entry(catalog, hours="3", description="Ok")
    )

    assert response.status_code == 200
    body = response.json()
    assert (body["entry"]["hours"], body["entry"]["description"]) == ("3.00", "Ok")
    assert body["day_total"] == "3.00"


def test_mover_de_dia_dentro_de_la_semana(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    e = create(client, employee_headers, entry(catalog))

    response = put(client, employee_headers, e["id"], entry(catalog, day=TUESDAY))

    assert response.status_code == 200
    assert response.json()["entry"]["date"] == TUESDAY.isoformat()


def test_no_se_mueve_a_otra_semana(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    e = create(client, employee_headers, entry(catalog))

    response = put(client, employee_headers, e["id"], entry(catalog, day=LAST_WEEK))

    assert response.status_code == 422
    assert response.json()["detail"] == (
        "Solo se puede cambiar el día dentro de la misma semana"
    )


def test_no_se_mueve_al_futuro(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    e = create(client, employee_headers, entry(catalog))

    # El domingo es de la misma semana, pero aún no ha llegado.
    response = put(client, employee_headers, e["id"], entry(catalog, day=SUNDAY))

    assert response.status_code == 422
    assert response.json()["detail"] == "No se pueden imputar horas en fechas futuras"


def test_el_tope_diario_no_cuenta_el_propio_registro(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    e = create(client, employee_headers, entry(catalog, hours="20"))

    assert (
        put(client, employee_headers, e["id"], entry(catalog, hours="24")).status_code
        == 200
    )
    assert (
        put(
            client, employee_headers, e["id"], entry(catalog, hours="24.25")
        ).status_code
        == 422
    )


def test_mover_a_un_dia_lleno_supera_el_tope(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    create(client, employee_headers, entry(catalog, day=TUESDAY, hours="20"))
    e = create(client, employee_headers, entry(catalog, hours="4.25"))

    response = put(
        client, employee_headers, e["id"], entry(catalog, day=TUESDAY, hours="4.25")
    )

    assert response.status_code == 409
    ok = put(client, employee_headers, e["id"], entry(catalog, day=TUESDAY, hours="4"))
    assert ok.status_code == 200


@pytest.mark.parametrize("desactivar", ["tarea", "proyecto"])
def test_registro_previo_en_catalogo_desactivado_se_edita_y_se_borra(
    client: TestClient,
    employee_headers: Headers,
    catalog: Catalog,
    engine: Engine,
    desactivar: str,
) -> None:
    e1 = create(client, employee_headers, entry(catalog, hours="2"))
    e2 = create(client, employee_headers, entry(catalog, hours="1"))
    if desactivar == "tarea":
        set_active(engine, Task, catalog.diseno, False)
    else:
        set_active(engine, Project, catalog.web, False)

    edited = put(
        client,
        employee_headers,
        e1["id"],
        entry(catalog, day=TUESDAY, hours="3", description="Corregido"),
    )
    deleted = client.delete(f"/time-entries/{e2['id']}", headers=employee_headers)

    assert edited.status_code == 200
    body = edited.json()["entry"]
    assert (body["hours"], body["date"]) == ("3.00", TUESDAY.isoformat())
    assert body["task_activo"] is (desactivar != "tarea")
    assert body["project_activo"] is (desactivar != "proyecto")
    assert deleted.status_code == 204


def test_no_se_cambia_a_otra_tarea_inactiva(
    client: TestClient, employee_headers: Headers, catalog: Catalog, engine: Engine
) -> None:
    e = create(client, employee_headers, entry(catalog))
    set_active(engine, Task, catalog.desarrollo, False)

    response = put(client, employee_headers, e["id"], entry(catalog, task="desarrollo"))

    assert response.status_code == 409
    assert response.json()["detail"] == "La tarea está desactivada"


def test_desde_una_tarea_inactiva_se_puede_pasar_a_una_activa(
    client: TestClient, employee_headers: Headers, catalog: Catalog, engine: Engine
) -> None:
    e = create(client, employee_headers, entry(catalog))
    set_active(engine, Task, catalog.diseno, False)

    response = put(client, employee_headers, e["id"], entry(catalog, task="reuniones"))

    assert response.status_code == 200
    assert response.json()["entry"]["project_nombre"] == "Interno"


def test_cambiar_a_un_par_no_vinculado_da_422(
    client: TestClient, employee_headers: Headers, catalog: Catalog
) -> None:
    e = create(client, employee_headers, entry(catalog))
    data = {**entry(catalog), "task_id": catalog.reuniones}

    assert put(client, employee_headers, e["id"], data).status_code == 422


def test_semana_enviada_bloquea_editar_y_borrar(
    client: TestClient, employee_headers: Headers, catalog, engine: Engine
) -> None:
    e = create(client, employee_headers, entry(catalog))
    submit_week(engine, user_id(client, employee_headers))

    edited = put(client, employee_headers, e["id"], entry(catalog, hours="1"))
    deleted = client.delete(f"/time-entries/{e['id']}", headers=employee_headers)

    assert edited.status_code == 409
    assert deleted.status_code == 409
    assert deleted.json()["detail"] == "La semana está enviada: no se puede modificar"


def test_imputaciones_de_otro_usuario_dan_404(
    client: TestClient, admin_headers: Headers, employee_headers: Headers, catalog
) -> None:
    ajena = create(client, admin_headers, entry(catalog))

    edited = put(client, employee_headers, ajena["id"], entry(catalog, hours="1"))
    deleted = client.delete(f"/time-entries/{ajena['id']}", headers=employee_headers)

    assert edited.status_code == 404
    assert deleted.status_code == 404
    assert put(client, employee_headers, 9999, entry(catalog)).status_code == 404


def test_borrar_libera_horas_del_dia(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    e = create(client, employee_headers, entry(catalog, hours="24"))

    assert (
        client.delete(f"/time-entries/{e['id']}", headers=employee_headers).status_code
        == 204
    )
    assert create(client, employee_headers, entry(catalog, hours="24"))


def test_editar_hoy_si_y_manana_no(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    e = create(client, employee_headers, entry(catalog))

    assert (
        put(client, employee_headers, e["id"], entry(catalog, day=TODAY)).status_code
        == 200
    )
    tomorrow = TODAY + timedelta(days=1)
    assert (
        put(client, employee_headers, e["id"], entry(catalog, day=tomorrow)).status_code
        == 422
    )
