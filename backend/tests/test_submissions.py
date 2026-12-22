"""Envío de imputaciones sueltas (su dueño o el admin) y devolución a borrador."""

import threading
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from app.models import Partida, User
from app.schemas.time_entries import EntryIn
from app.services import submissions
from app.services import time_entries as entries_service
from tests.time_fixtures import (
    MONDAY,
    SUNDAY,
    TUESDAY,
    Catalog,
    Headers,
    create,
    entry,
    reopen,
    set_active,
    submit,
    user_id,
)


def submit_as_admin(client: TestClient, h: Headers, *ids: int):
    return client.post("/admin/entries/submit", headers=h, json={"ids": list(ids)})


def statuses(client: TestClient, h: Headers) -> dict[int, str]:
    week = client.get(f"/weeks/{MONDAY}", headers=h).json()
    return {e["id"]: e["status"] for e in week["entries"]}


def test_se_envia_solo_lo_seleccionado(
    client: TestClient, employee_headers: Headers, catalog: Catalog
) -> None:
    a = create(client, employee_headers, entry(catalog, hours="2"))["id"]
    b = create(client, employee_headers, entry(catalog, hours="1.5"))["id"]
    c = create(client, employee_headers, entry(catalog, day=SUNDAY, hours="4"))["id"]

    response = submit(client, employee_headers, a, c)

    assert response.status_code == 200, response.text
    body = response.json()
    assert (body["ids"], body["status"], body["hours"]) == ([a, c], "submitted", "6.00")
    assert body["submitted_at"] is not None
    assert statuses(client, employee_headers) == {
        a: "submitted",
        b: "draft",
        c: "submitted",
    }


def test_un_id_repetido_cuenta_una_vez(
    client: TestClient, employee_headers: Headers, catalog: Catalog
) -> None:
    a = create(client, employee_headers, entry(catalog, hours="2"))["id"]

    assert submit(client, employee_headers, a, a).json()["hours"] == "2.00"


def test_se_envia_aunque_la_partida_se_haya_desactivado(
    client: TestClient, employee_headers: Headers, catalog: Catalog, engine: Engine
) -> None:
    a = create(client, employee_headers, entry(catalog))["id"]
    set_active(engine, Partida, catalog.diseno, False)

    assert submit(client, employee_headers, a).status_code == 200


def test_todo_o_nada(
    client: TestClient,
    admin_headers: Headers,
    employee_headers: Headers,
    catalog: Catalog,
) -> None:
    a = create(client, employee_headers, entry(catalog))["id"]
    enviada = create(client, employee_headers, entry(catalog))["id"]
    ajena = create(client, admin_headers, entry(catalog))["id"]
    submit(client, employee_headers, enviada)

    con_enviada = submit(client, employee_headers, a, enviada)
    con_ajena = submit(client, employee_headers, a, ajena)
    inexistente = submit(client, employee_headers, a, 9999)

    assert con_enviada.status_code == 409
    assert con_enviada.json()["detail"] == (
        "Alguna de las imputaciones ya está enviada"
    )
    assert [con_ajena.status_code, inexistente.status_code] == [404, 404]
    assert statuses(client, employee_headers)[a] == "draft"
    assert statuses(client, admin_headers)[ajena] == "draft"


@pytest.mark.parametrize("data", [{"ids": []}, {}, {"ids": ["x"]}])
def test_hay_que_indicar_las_imputaciones(
    client: TestClient, employee_headers: Headers, data: dict
) -> None:
    response = client.post("/time-entries/submit", headers=employee_headers, json=data)

    assert response.status_code == 422


def test_el_admin_envia_las_de_varios_en_su_nombre(
    client: TestClient,
    admin_headers: Headers,
    employee_headers: Headers,
    catalog: Catalog,
) -> None:
    ana = create(client, employee_headers, entry(catalog))["id"]
    propia = create(client, admin_headers, entry(catalog))["id"]
    admin = user_id(client, admin_headers)

    response = submit_as_admin(client, admin_headers, ana, propia)

    assert response.status_code == 200, response.text
    assert statuses(client, employee_headers) == {ana: "submitted"}
    listed = client.get("/admin/entries", headers=admin_headers).json()["entries"]
    assert {(e["submitted_by_id"], e["submitted_by_nombre"]) for e in listed} == {
        (admin, "Administrador")
    }


def test_el_admin_devuelve_a_borrador_solo_las_indicadas(
    client: TestClient,
    admin_headers: Headers,
    employee_headers: Headers,
    catalog: Catalog,
) -> None:
    a = create(client, employee_headers, entry(catalog))["id"]
    b = create(client, employee_headers, entry(catalog, day=TUESDAY))["id"]
    submit(client, employee_headers, a, b)

    response = reopen(client, admin_headers, a)

    assert response.status_code == 200, response.text
    assert (response.json()["status"], response.json()["submitted_at"]) == (
        "draft",
        None,
    )
    assert statuses(client, employee_headers) == {a: "draft", b: "submitted"}
    # La devuelta vuelve a admitir cambios y otro envío; la otra sigue bloqueada.
    url = "/time-entries"
    data = entry(catalog, hours="1")
    edit_a = client.put(f"{url}/{a}", headers=employee_headers, json=data)
    edit_b = client.put(f"{url}/{b}", headers=employee_headers, json=data)
    assert [edit_a.status_code, edit_b.status_code] == [200, 409]
    assert submit(client, employee_headers, a).status_code == 200


def test_devolver_es_todo_o_nada(
    client: TestClient,
    admin_headers: Headers,
    employee_headers: Headers,
    catalog: Catalog,
) -> None:
    enviada = create(client, employee_headers, entry(catalog))["id"]
    borrador = create(client, employee_headers, entry(catalog))["id"]
    submit(client, employee_headers, enviada)

    mezcla = reopen(client, admin_headers, enviada, borrador)

    assert mezcla.status_code == 409
    assert mezcla.json()["detail"] == "Alguna de las imputaciones no está enviada"
    assert reopen(client, admin_headers, enviada, 9999).status_code == 404
    assert statuses(client, employee_headers)[enviada] == "submitted"


def test_permisos(
    client: TestClient, employee_headers: Headers, catalog: Catalog
) -> None:
    a = create(client, employee_headers, entry(catalog))["id"]

    assert submit(client, {}, a).status_code == 401
    assert submit_as_admin(client, employee_headers, a).status_code == 403
    submit(client, employee_headers, a)
    assert reopen(client, employee_headers, a).status_code == 403
    assert reopen(client, {}, a).status_code == 401
    assert statuses(client, employee_headers) == {a: "submitted"}


def test_una_edicion_no_se_cuela_mientras_se_envia(
    engine: Engine, catalog: Catalog, client: TestClient, employee_headers: Headers
) -> None:
    """Enviar bloquea la fila del usuario como las escrituras: una edición que
    llega a la vez espera y, cuando entra, ya ve la imputación enviada."""
    entry_id = create(client, employee_headers, entry(catalog, hours="2"))["id"]
    with Session(engine) as db1, Session(engine) as db2:
        ana_1 = db1.scalar(select(User).where(User.email == "ana@example.com"))
        ana_2 = db2.scalar(select(User).where(User.email == "ana@example.com"))
        errors: list[Exception] = []

        entries_service.lock_user(db1, ana_1.id)  # el envío está a mitad

        def edit() -> None:
            data = EntryIn(**entry(catalog, hours="9"))
            try:
                entries_service.update_entry(db2, ana_2, entry_id, data)
            except entries_service.EntryError as exc:
                errors.append(exc)

        worker = threading.Thread(target=edit)
        worker.start()
        time.sleep(0.5)
        assert worker.is_alive(), "la edición debería estar esperando al envío"

        submissions.submit_entries(db1, ana_1, [entry_id])  # hace commit
        worker.join(timeout=10)

        assert not worker.is_alive()
        assert [type(e) for e in errors] == [entries_service.ConflictError]
    week = client.get(f"/weeks/{MONDAY}", headers=employee_headers).json()
    assert [(e["hours"], e["status"]) for e in week["entries"]] == [
        ("2.00", "submitted")
    ]


def test_dos_envios_a_la_vez_solo_vale_uno(
    engine: Engine, catalog: Catalog, client: TestClient, employee_headers: Headers
) -> None:
    entry_id = create(client, employee_headers, entry(catalog))["id"]
    with Session(engine) as db1, Session(engine) as db2:
        ana_1 = db1.scalar(select(User).where(User.email == "ana@example.com"))
        ana_2 = db2.scalar(select(User).where(User.email == "ana@example.com"))
        errors: list[Exception] = []
        entries_service.lock_user(db1, ana_1.id)

        def second() -> None:
            try:
                submissions.submit_entries(db2, ana_2, [entry_id])
            except entries_service.EntryError as exc:
                errors.append(exc)

        worker = threading.Thread(target=second)
        worker.start()
        time.sleep(0.5)
        assert worker.is_alive()
        submissions.submit_entries(db1, ana_1, [entry_id])
        worker.join(timeout=10)

        assert [type(e) for e in errors] == [entries_service.ConflictError]
