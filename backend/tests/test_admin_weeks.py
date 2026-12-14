"""Semanas de todo el equipo para el admin: pendientes, enviadas y envío en
nombre de otro usuario."""

import threading
import time
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from app.models import User
from app.services import time_entries as entries_service
from app.services import weeks as service
from tests.conftest import login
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
    set_active,
    user_id,
)

NEXT_WEEK = MONDAY + timedelta(days=7)


def weeks(client: TestClient, h: Headers, query: str = ""):
    return client.get(f"/admin/weeks?{query}", headers=h)


def submit_for(client: TestClient, h: Headers, uid: int, monday=MONDAY):
    return client.post(f"/admin/weeks/{uid}/{monday}/submit", headers=h)


def luis(client: TestClient, admin: Headers) -> Headers:
    response = client.post(
        "/users",
        headers=admin,
        json={"nombre": "Luis", "email": "luis@example.com", "password": "luis-pass-1"},
    )
    assert response.status_code == 201, response.text
    return login(client, "luis@example.com", "luis-pass-1")


def test_pendientes_de_un_usuario_en_las_ultimas_8_semanas(
    client: TestClient,
    admin_headers: Headers,
    employee_headers: Headers,
    catalog: Catalog,
) -> None:
    create(client, employee_headers, entry(catalog, hours="6.5"))
    create(client, employee_headers, entry(catalog, day=TUESDAY, hours="1.25"))
    ana = user_id(client, employee_headers)

    response = weeks(client, admin_headers, f"estado=draft&user_id={ana}")

    assert response.status_code == 200
    rows = response.json()
    expected = [MONDAY - timedelta(weeks=i) for i in range(8)]
    assert [r["week_start"] for r in rows] == [m.isoformat() for m in expected]
    assert {r["estado"] for r in rows} == {"draft"}
    assert (rows[0]["total"], rows[0]["objetivo"]) == ("7.75", "40.00")
    assert rows[1]["total"] == "0.00"  # las semanas a 0 h también salen
    assert rows[0]["submitted_by_nombre"] is None


def test_pendientes_de_todo_el_equipo_activo(
    client: TestClient,
    engine: Engine,
    admin_headers: Headers,
    employee_headers: Headers,
) -> None:
    luis_headers = luis(client, admin_headers)
    luis_id = user_id(client, luis_headers)
    set_active(engine, User, luis_id, False)

    todos = weeks(client, admin_headers, f"estado=draft&semana={TODAY}").json()
    solo_luis = weeks(
        client, admin_headers, f"estado=draft&user_id={luis_id}&semana={TODAY}"
    )

    # El admin también imputa, así que también tiene semanas pendientes.
    assert sorted(r["user_nombre"] for r in todos) == ["Administrador", "Ana"]
    # Un usuario desactivado solo sale si se filtra por él.
    assert [(r["user_nombre"], r["user_activo"]) for r in solo_luis.json()] == [
        ("Luis", False)
    ]


def test_todas_mezcla_enviadas_y_pendientes(
    client: TestClient, admin_headers: Headers, employee_headers: Headers
) -> None:
    ana = user_id(client, employee_headers)
    client.post(f"/weeks/{LAST_WEEK}/submit", headers=employee_headers)

    rows = weeks(client, admin_headers, f"user_id={ana}&desde={LAST_WEEK}").json()
    enviadas = weeks(client, admin_headers, f"estado=submitted&user_id={ana}").json()

    assert [(r["week_start"], r["estado"]) for r in rows] == [
        (MONDAY.isoformat(), "draft"),
        (LAST_WEEK.isoformat(), "submitted"),
    ]
    assert rows[1]["submitted_by_nombre"] == "Ana"
    assert [r["week_start"] for r in enviadas] == [LAST_WEEK.isoformat()]


def test_rango_sin_semanas_futuras_y_acotado(
    client: TestClient, admin_headers: Headers, employee_headers: Headers
) -> None:
    ana = user_id(client, employee_headers)
    base = f"estado=draft&user_id={ana}"

    hasta_futuro = weeks(
        client, admin_headers, f"{base}&desde={LAST_WEEK}&hasta={NEXT_WEEK}"
    )
    solo_futuro = weeks(client, admin_headers, f"{base}&desde={NEXT_WEEK}")
    al_reves = weeks(client, admin_headers, f"{base}&desde={MONDAY}&hasta={LAST_WEEK}")
    enorme = weeks(client, admin_headers, f"{base}&desde=2025-01-01")
    estado_raro = weeks(client, admin_headers, "estado=pendiente")

    assert [r["week_start"] for r in hasta_futuro.json()] == [
        MONDAY.isoformat(),
        LAST_WEEK.isoformat(),
    ]
    assert solo_futuro.json() == []
    assert al_reves.status_code == 422
    assert enorme.status_code == 422
    assert enorme.json()["detail"] == "El rango no puede pasar de 53 semanas"
    assert estado_raro.status_code == 422


def test_la_lista_es_solo_para_el_admin(
    client: TestClient, employee_headers: Headers
) -> None:
    assert weeks(client, employee_headers).status_code == 403
    assert weeks(client, {}).status_code == 401


def test_el_admin_envia_la_semana_de_otro_y_queda_bloqueada(
    client: TestClient,
    admin_headers: Headers,
    employee_headers: Headers,
    catalog: Catalog,
) -> None:
    previa = create(client, employee_headers, entry(catalog, hours="6.5"))
    ana, admin = user_id(client, employee_headers), user_id(client, admin_headers)

    response = submit_for(client, admin_headers, ana)

    assert response.status_code == 200, response.text
    body = response.json()
    assert (body["user_id"], body["estado"], body["submitted_by_id"]) == (
        ana,
        "submitted",
        admin,
    )
    week = client.get(f"/weeks/{MONDAY}", headers=employee_headers).json()
    assert week["estado"] == "submitted"
    # El empleado ya no puede tocarla.
    alta = post(client, employee_headers, entry(catalog, day=TUESDAY))
    edicion = client.put(
        f"/time-entries/{previa['id']}", headers=employee_headers, json=entry(catalog)
    )
    borrado = client.delete(f"/time-entries/{previa['id']}", headers=employee_headers)
    assert [alta.status_code, edicion.status_code, borrado.status_code] == [409] * 3
    # En la lista consta que la envió el admin, y se puede devolver a borrador.
    row = weeks(client, admin_headers, f"user_id={ana}&semana={MONDAY}").json()[0]
    assert (row["estado"], row["submitted_by_nombre"]) == ("submitted", "Administrador")
    reopen = client.post(f"/admin/weeks/{ana}/{MONDAY}/reopen", headers=admin_headers)
    assert reopen.status_code == 200
    assert (
        post(client, employee_headers, entry(catalog, day=TUESDAY)).status_code == 201
    )


def test_envio_del_admin_errores(
    client: TestClient,
    engine: Engine,
    admin_headers: Headers,
    employee_headers: Headers,
) -> None:
    ana = user_id(client, employee_headers)

    assert submit_for(client, admin_headers, ana, NEXT_WEEK).status_code == 422
    assert submit_for(client, admin_headers, ana, TUESDAY).status_code == 422
    assert submit_for(client, admin_headers, 9999).status_code == 404
    assert submit_for(client, employee_headers, ana).status_code == 403
    assert submit_for(client, admin_headers, ana).status_code == 200
    twice = submit_for(client, admin_headers, ana)
    assert (twice.status_code, twice.json()["detail"]) == (
        409,
        "La semana ya está enviada",
    )
    # Las semanas de un usuario desactivado se pueden cerrar.
    set_active(engine, User, ana, False)
    assert submit_for(client, admin_headers, ana, LAST_WEEK).status_code == 200


def test_el_envio_del_admin_espera_al_bloqueo_del_dueño(
    engine: Engine,
    catalog: Catalog,
    client: TestClient,
    admin_headers: Headers,
    employee_headers: Headers,
) -> None:
    """Como el envío propio: un alta de Ana en curso hace esperar al admin."""
    with Session(engine) as db1, Session(engine) as db2:
        ana_1 = db1.scalar(select(User).where(User.email == "ana@example.com"))
        admin = db2.scalar(select(User).where(User.rol == "admin"))

        entries_service.lock_user(db1, ana_1.id)  # un alta de Ana está a mitad
        worker = threading.Thread(
            target=service.submit_week_for, args=(db2, admin, ana_1.id, MONDAY, TODAY)
        )
        worker.start()
        time.sleep(0.5)
        assert worker.is_alive(), "el envío del admin debería esperar"
        db1.commit()
        worker.join(timeout=10)
        assert not worker.is_alive()

    week = client.get(f"/weeks/{MONDAY}", headers=employee_headers).json()
    assert week["estado"] == "submitted"
