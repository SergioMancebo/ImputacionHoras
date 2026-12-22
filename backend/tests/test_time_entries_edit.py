"""PUT y DELETE /time-entries/{id}."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.models import Chapter, Partida, Project
from tests.time_fixtures import (
    LAST_WEEK,
    SUNDAY,
    TUESDAY,
    Catalog,
    Headers,
    create,
    entry,
    set_active,
    submit,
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


@pytest.mark.parametrize("day", [LAST_WEEK, SUNDAY])
def test_mover_a_otra_semana_o_al_futuro(
    client: TestClient, employee_headers: Headers, catalog, day
) -> None:
    e = create(client, employee_headers, entry(catalog))

    response = put(client, employee_headers, e["id"], entry(catalog, day=day))

    assert response.status_code == 200
    assert response.json()["entry"]["date"] == day.isoformat()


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


@pytest.mark.parametrize("desactivar", ["partida", "capitulo", "proyecto"])
def test_registro_previo_en_catalogo_desactivado_se_edita_y_se_borra(
    client: TestClient,
    employee_headers: Headers,
    catalog: Catalog,
    engine: Engine,
    desactivar: str,
) -> None:
    e1 = create(client, employee_headers, entry(catalog, hours="2"))
    e2 = create(client, employee_headers, entry(catalog, hours="1"))
    model, item = {
        "partida": (Partida, catalog.diseno),
        "capitulo": (Chapter, catalog.web_general),
        "proyecto": (Project, catalog.web),
    }[desactivar]
    set_active(engine, model, item, False)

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
    assert body["partida_activo"] is (desactivar != "partida")
    assert body["chapter_activo"] is (desactivar != "capitulo")
    assert body["project_activo"] is (desactivar != "proyecto")
    assert deleted.status_code == 204


def test_no_se_cambia_a_otra_partida_inactiva(
    client: TestClient, employee_headers: Headers, catalog: Catalog, engine: Engine
) -> None:
    e = create(client, employee_headers, entry(catalog))
    set_active(engine, Partida, catalog.desarrollo, False)

    response = put(
        client, employee_headers, e["id"], entry(catalog, partida="desarrollo")
    )

    assert response.status_code == 409
    assert response.json()["detail"] == "La partida está desactivada"


def test_desde_una_partida_inactiva_se_puede_pasar_a_una_activa(
    client: TestClient, employee_headers: Headers, catalog: Catalog, engine: Engine
) -> None:
    e = create(client, employee_headers, entry(catalog))
    set_active(engine, Partida, catalog.diseno, False)

    response = put(
        client, employee_headers, e["id"], entry(catalog, partida="reuniones")
    )

    assert response.status_code == 200
    # El proyecto sigue al de la partida nueva.
    assert response.json()["entry"]["project_nombre"] == "Interno"


def test_enviada_no_se_edita_ni_se_borra_pero_las_demas_si(
    client: TestClient, employee_headers: Headers, catalog
) -> None:
    enviada = create(client, employee_headers, entry(catalog))
    borrador = create(client, employee_headers, entry(catalog))
    submit(client, employee_headers, enviada["id"])

    edited = put(client, employee_headers, enviada["id"], entry(catalog, hours="1"))
    deleted = client.delete(f"/time-entries/{enviada['id']}", headers=employee_headers)
    otra = put(client, employee_headers, borrador["id"], entry(catalog, hours="1"))

    assert [edited.status_code, deleted.status_code] == [409, 409]
    assert deleted.json()["detail"] == (
        "La imputación está enviada: no se puede modificar"
    )
    assert otra.status_code == 200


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
