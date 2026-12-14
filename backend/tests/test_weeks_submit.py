"""Enviar la semana (su dueño) y devolverla a borrador (el admin)."""

import threading
import time
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from app.models import User
from app.schemas.time_entries import EntryIn
from app.services import time_entries as entries_service
from app.services import weeks as service
from tests.time_fixtures import (
    LAST_WEEK,
    MONDAY,
    TODAY,
    TUESDAY,
    Catalog,
    Headers,
    create,
    entry,
    post,
    user_id,
)


def submit(client: TestClient, h: Headers, monday=MONDAY):
    return client.post(f"/weeks/{monday}/submit", headers=h)


def reopen(client: TestClient, h: Headers, uid: int, monday=MONDAY):
    return client.post(f"/admin/weeks/{uid}/{monday}/reopen", headers=h)


def estado(client: TestClient, h: Headers, monday=MONDAY) -> str:
    return client.get(f"/weeks/{monday}", headers=h).json()["estado"]


def test_enviar_la_semana_en_curso(
    client: TestClient, employee_headers: Headers, catalog: Catalog
) -> None:
    create(client, employee_headers, entry(catalog))

    response = submit(client, employee_headers)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["estado"] == "submitted"
    assert body["week_start"] == MONDAY.isoformat()
    assert body["submitted_at"] is not None
    assert body["submitted_by_id"] == user_id(client, employee_headers)
    week = client.get(f"/weeks/{MONDAY}", headers=employee_headers).json()
    assert week["estado"] == "submitted"
    assert week["submitted_at"] is not None


def test_se_puede_enviar_una_semana_vacia_o_pasada(
    client: TestClient, employee_headers: Headers
) -> None:
    assert submit(client, employee_headers, LAST_WEEK).status_code == 200
    assert estado(client, employee_headers, LAST_WEEK) == "submitted"


def test_no_se_envia_una_semana_futura(
    client: TestClient, employee_headers: Headers
) -> None:
    response = submit(client, employee_headers, MONDAY + timedelta(days=7))

    assert response.status_code == 422
    assert response.json()["detail"] == "No se puede enviar una semana futura"


def test_la_semana_se_envia_por_su_lunes(
    client: TestClient, employee_headers: Headers
) -> None:
    assert submit(client, employee_headers, TUESDAY).status_code == 422
    assert submit(client, employee_headers, "no-es-fecha").status_code == 422


def test_enviar_dos_veces_da_409(client: TestClient, employee_headers: Headers) -> None:
    submit(client, employee_headers)

    response = submit(client, employee_headers)

    assert response.status_code == 409
    assert response.json()["detail"] == "La semana ya está enviada"


def test_enviar_sin_sesion_da_401(client: TestClient) -> None:
    assert submit(client, {}).status_code == 401


def test_cada_uno_envia_solo_su_semana(
    client: TestClient, admin_headers: Headers, employee_headers: Headers
) -> None:
    submit(client, admin_headers)

    assert estado(client, admin_headers) == "submitted"
    assert estado(client, employee_headers) == "draft"


def test_semana_enviada_bloquea_altas_ediciones_y_borrados(
    client: TestClient, employee_headers: Headers, catalog: Catalog
) -> None:
    previa = create(client, employee_headers, entry(catalog))
    submit(client, employee_headers)

    alta = post(client, employee_headers, entry(catalog, day=TUESDAY))
    edicion = client.put(
        f"/time-entries/{previa['id']}",
        headers=employee_headers,
        json=entry(catalog, hours="1"),
    )
    borrado = client.delete(f"/time-entries/{previa['id']}", headers=employee_headers)

    assert [alta.status_code, edicion.status_code, borrado.status_code] == [409] * 3
    assert alta.json()["detail"] == "La semana está enviada: no se puede modificar"
    # Las semanas abiertas siguen admitiendo imputaciones.
    abierta = post(client, employee_headers, entry(catalog, day=LAST_WEEK))
    assert abierta.status_code == 201


def test_el_admin_devuelve_a_borrador_y_se_desbloquea(
    client: TestClient,
    admin_headers: Headers,
    employee_headers: Headers,
    catalog: Catalog,
) -> None:
    previa = create(client, employee_headers, entry(catalog))
    submit(client, employee_headers)

    response = reopen(client, admin_headers, user_id(client, employee_headers))

    assert response.status_code == 200, response.text
    assert response.json()["estado"] == "draft"
    assert response.json()["submitted_at"] is None
    assert response.json()["submitted_by_id"] is None
    week = client.get(f"/weeks/{MONDAY}", headers=employee_headers).json()
    assert (week["estado"], week["submitted_at"]) == ("draft", None)
    # Vuelve a admitir altas, ediciones, borrados y un nuevo envío.
    alta = post(client, employee_headers, entry(catalog, day=TUESDAY))
    assert alta.status_code == 201
    edited = client.put(
        f"/time-entries/{previa['id']}",
        headers=employee_headers,
        json=entry(catalog, hours="1"),
    )
    assert edited.status_code == 200
    deleted = client.delete(f"/time-entries/{previa['id']}", headers=employee_headers)
    assert deleted.status_code == 204
    assert submit(client, employee_headers).status_code == 200


def test_solo_el_admin_devuelve_a_borrador(
    client: TestClient, employee_headers: Headers
) -> None:
    submit(client, employee_headers)
    uid = user_id(client, employee_headers)

    assert reopen(client, employee_headers, uid).status_code == 403
    assert reopen(client, {}, uid).status_code == 401
    assert estado(client, employee_headers) == "submitted"


def test_devolver_una_semana_no_enviada_da_409(
    client: TestClient, admin_headers: Headers, employee_headers: Headers
) -> None:
    uid = user_id(client, employee_headers)

    sin_fila = reopen(client, admin_headers, uid)
    submit(client, employee_headers)
    reopen(client, admin_headers, uid)
    ya_devuelta = reopen(client, admin_headers, uid)

    assert sin_fila.status_code == 409
    assert sin_fila.json()["detail"] == "La semana no está enviada"
    assert ya_devuelta.status_code == 409


def test_devolver_de_un_usuario_que_no_existe_da_404(
    client: TestClient, admin_headers: Headers
) -> None:
    assert reopen(client, admin_headers, 9999).status_code == 404


def test_devolver_pide_el_lunes(
    client: TestClient, admin_headers: Headers, employee_headers: Headers
) -> None:
    uid = user_id(client, employee_headers)
    assert reopen(client, admin_headers, uid, TUESDAY).status_code == 422


def test_lista_de_semanas_enviadas_con_filtros_y_horas(
    client: TestClient,
    admin_headers: Headers,
    employee_headers: Headers,
    catalog: Catalog,
) -> None:
    create(client, employee_headers, entry(catalog, hours="6.5"))
    create(client, employee_headers, entry(catalog, day=TUESDAY, hours="1.25"))
    create(client, employee_headers, entry(catalog, day=LAST_WEEK, hours="8"))
    create(client, admin_headers, entry(catalog, hours="3"))
    submit(client, employee_headers)
    submit(client, employee_headers, LAST_WEEK)
    submit(client, admin_headers)
    ana, admin = user_id(client, employee_headers), user_id(client, admin_headers)

    url = "/admin/weeks?estado=submitted"
    todas = client.get(url, headers=admin_headers)
    de_ana = client.get(f"{url}&user_id={ana}", headers=admin_headers)
    # Cualquier día de la semana vale para filtrar.
    de_la_semana = client.get(f"{url}&semana={TODAY}", headers=admin_headers)

    assert todas.status_code == 200
    resumen = [(w["user_id"], w["week_start"], w["total"]) for w in todas.json()]
    assert resumen == [
        (admin, MONDAY.isoformat(), "3.00"),
        (ana, MONDAY.isoformat(), "7.75"),
        (ana, LAST_WEEK.isoformat(), "8.00"),
    ]
    assert todas.json()[1]["user_email"] == "ana@example.com"
    assert todas.json()[1]["submitted_at"] is not None
    assert [w["week_start"] for w in de_ana.json()] == [
        MONDAY.isoformat(),
        LAST_WEEK.isoformat(),
    ]
    assert {w["user_id"] for w in de_la_semana.json()} == {admin, ana}
    assert len(de_la_semana.json()) == 2


def test_la_lista_no_incluye_las_devueltas_y_es_solo_para_admin(
    client: TestClient, admin_headers: Headers, employee_headers: Headers
) -> None:
    submit(client, employee_headers)
    reopen(client, admin_headers, user_id(client, employee_headers))

    url = "/admin/weeks?estado=submitted"
    assert client.get(url, headers=admin_headers).json() == []
    assert client.get(url, headers=employee_headers).status_code == 403


def test_un_alta_no_se_cuela_mientras_se_envia(
    engine: Engine, catalog: Catalog, client: TestClient, employee_headers: Headers
) -> None:
    """Enviar bloquea la fila del usuario como las escrituras: un alta que llega a
    la vez espera y, cuando entra, ya ve la semana enviada."""
    with Session(engine) as db1, Session(engine) as db2:
        ana_1 = db1.scalar(select(User).where(User.email == "ana@example.com"))
        ana_2 = db2.scalar(select(User).where(User.email == "ana@example.com"))
        errors: list[Exception] = []

        entries_service.lock_user(db1, ana_1.id)  # el envío está a mitad

        def alta() -> None:
            try:
                entries_service.create_entry(
                    db2, ana_2, EntryIn(**entry(catalog)), TODAY
                )
            except entries_service.EntryError as exc:
                errors.append(exc)

        worker = threading.Thread(target=alta)
        worker.start()
        time.sleep(0.5)
        assert worker.is_alive(), "el alta debería estar esperando al envío"

        service.submit_week(db1, ana_1, MONDAY, TODAY)  # hace commit
        worker.join(timeout=10)

        assert not worker.is_alive()
        assert [type(e) for e in errors] == [entries_service.ConflictError]
    week = client.get(f"/weeks/{MONDAY}", headers=employee_headers).json()
    assert week["entries"] == []


def test_el_envio_espera_a_un_alta_en_curso(
    engine: Engine, catalog: Catalog, client: TestClient, employee_headers: Headers
) -> None:
    with Session(engine) as db1, Session(engine) as db2:
        ana_1 = db1.scalar(select(User).where(User.email == "ana@example.com"))
        ana_2 = db2.scalar(select(User).where(User.email == "ana@example.com"))

        entries_service.lock_user(db1, ana_1.id)  # un alta está a mitad
        worker = threading.Thread(
            target=service.submit_week, args=(db2, ana_2, MONDAY, TODAY)
        )
        worker.start()
        time.sleep(0.5)
        assert worker.is_alive(), "el envío debería esperar al alta"

        entries_service.create_entry(db1, ana_1, EntryIn(**entry(catalog)), TODAY)
        worker.join(timeout=10)
        assert not worker.is_alive()

    week = client.get(f"/weeks/{MONDAY}", headers=employee_headers).json()
    assert week["estado"] == "submitted"
    assert len(week["entries"]) == 1
