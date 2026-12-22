"""Imputaciones de todo el equipo con filtros, y consumidas frente a estimadas."""

from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.models import Partida
from app.services.consumption import percentage
from tests.time_fixtures import (
    Catalog,
    Headers,
    set_active,
)


def search(client: TestClient, h: Headers, query: str = ""):
    return client.get(f"/admin/entries?{query}", headers=h)


def summary(response) -> list[tuple]:
    return [
        (e["date"], e["user_nombre"], e["partida_descripcion"], e["hours"], e["status"])
        for e in response.json()["entries"]
    ]


def test_por_defecto_el_mes_en_curso_ordenado_por_fecha_y_usuario(
    client: TestClient, admin_headers: Headers, team: dict
) -> None:
    response = search(client, admin_headers)

    assert response.status_code == 200
    body = response.json()
    assert (body["desde"], body["hasta"]) == ("2026-12-01", "2026-12-31")
    assert (body["count"], body["total"]) == (4, "12.25")
    assert summary(response) == [
        ("2026-12-07", "Ana", "Desarrollo", "2.00", "draft"),
        ("2026-12-14", "Administrador", "Desarrollo", "3.00", "draft"),
        ("2026-12-14", "Ana", "Diseño", "6.50", "submitted"),
        ("2026-12-15", "Ana", "Reuniones", "0.75", "submitted"),
    ]
    first = body["entries"][2]
    assert first["user_email"] == "ana@example.com"
    assert first["cliente_departamento"] == "Cliente A"
    assert first["description"] == "=1+1"
    assert (first["chapter_codigo"], first["chapter_descripcion"]) == ("1", "General")
    assert first["partida_codigo"] == "101"
    assert first["submitted_by_nombre"] == "Ana"
    assert body["entries"][0]["submitted_by_nombre"] is None


def test_horas_por_usuario_con_quien_no_ha_imputado(
    client: TestClient, admin_headers: Headers, team: dict
) -> None:
    for activo in (True, False):
        nombre = "Bea" if activo else "Carlos"
        user = client.post(
            "/users",
            headers=admin_headers,
            json={
                "nombre": nombre,
                "email": f"{nombre}@example.com",
                "password": "clave-larga-1",
            },
        ).json()
        client.patch(
            f"/users/{user['id']}", headers=admin_headers, json={"activo": activo}
        )

    todos = client.get("/admin/hours-by-user", headers=admin_headers).json()
    de_ana = client.get(
        f"/admin/hours-by-user?user_id={team['ana']}&estado=draft",
        headers=admin_headers,
    ).json()

    # Diciembre. Bea sale a cero; Carlos, desactivado y sin horas, no sale.
    assert [
        (u["user_nombre"], u["enviadas"], u["borrador"], u["total"]) for u in todos
    ] == [
        ("Administrador", "0", "3.00", "3.00"),
        ("Ana", "7.25", "2.00", "9.25"),
        ("Bea", "0", "0", "0"),
    ]
    assert [(u["enviadas"], u["borrador"]) for u in de_ana] == [("0", "2.00")]


def test_filtros_combinables(
    client: TestClient, admin_headers: Headers, catalog: Catalog, team: dict
) -> None:
    ana = team["ana"]
    rango = "desde=2026-11-01&hasta=2026-12-31"

    de_ana = search(client, admin_headers, f"{rango}&user_id={ana}")
    proyecto = search(client, admin_headers, f"{rango}&project_id={catalog.web}")
    capitulo = search(client, admin_headers, f"{rango}&chapter_id={catalog.web_obra}")
    partida = search(client, admin_headers, f"{rango}&partida_id={catalog.desarrollo}")
    enviadas = search(client, admin_headers, f"{rango}&estado=submitted")
    borrador_ana = search(client, admin_headers, f"{rango}&estado=draft&user_id={ana}")
    combinado = search(
        client,
        admin_headers,
        f"desde=2026-12-01&hasta=2026-12-14&user_id={ana}"
        f"&project_id={catalog.web}&partida_id={catalog.diseno}&estado=submitted",
    )
    partida_de_otro_proyecto = search(
        client,
        admin_headers,
        f"project_id={catalog.interno}&partida_id={catalog.diseno}",
    )

    assert (de_ana.json()["count"], de_ana.json()["total"]) == (4, "13.25")
    assert proyecto.json()["total"] == "15.50"
    assert capitulo.json()["total"] == "5.00"
    assert partida.json()["total"] == "5.00"
    assert enviadas.json()["total"] == "7.25"
    assert [e["date"] for e in borrador_ana.json()["entries"]] == [
        "2026-11-20",
        "2026-12-07",
    ]
    assert summary(combinado) == [("2026-12-14", "Ana", "Diseño", "6.50", "submitted")]
    assert partida_de_otro_proyecto.json()["count"] == 0


def test_paginacion_con_totales_de_todo_el_filtro(
    client: TestClient, admin_headers: Headers, team: dict
) -> None:
    page1 = search(client, admin_headers, "limit=3")
    page2 = search(client, admin_headers, "limit=3&offset=3")

    assert [len(page1.json()["entries"]), len(page2.json()["entries"])] == [3, 1]
    assert page2.json()["count"] == 4 and page2.json()["total"] == "12.25"
    ids = [e["id"] for p in (page1, page2) for e in p.json()["entries"]]
    assert ids == [e["id"] for e in search(client, admin_headers).json()["entries"]]
    assert search(client, admin_headers, "limit=0").status_code == 422
    assert search(client, admin_headers, "limit=501").status_code == 422


def test_errores_y_permisos(
    client: TestClient, admin_headers: Headers, employee_headers: Headers
) -> None:
    al_reves = search(client, admin_headers, "desde=2026-12-10&hasta=2026-12-01")

    assert al_reves.status_code == 422
    assert al_reves.json()["detail"] == "La fecha «desde» es posterior a «hasta»"
    assert search(client, admin_headers, "estado=otro").status_code == 422
    assert search(client, employee_headers).status_code == 403
    for path in ("consumption", "hours-by-user"):
        response = client.get(f"/admin/{path}", headers=employee_headers)
        assert response.status_code == 403


def consumption(client: TestClient, h: Headers, query: str = "") -> list[dict]:
    response = client.get(f"/admin/consumption?{query}", headers=h)
    assert response.status_code == 200, response.text
    return response.json()


def figures(item: dict) -> tuple:
    return (
        item["estimadas"],
        item["consumidas"],
        item["consumidas_filtro"],
        item["restante"],
        item["porcentaje"],
    )


def test_consumidas_frente_a_estimadas(
    client: TestClient, admin_headers: Headers, team: dict
) -> None:
    """Consumidas: histórico. Consumidas en el filtro: el rango (por defecto,
    diciembre). Interno no tiene estimación: sin porcentaje."""
    projects = consumption(client, admin_headers)

    assert [p["project_nombre"] for p in projects] == ["Interno", "Web cliente A"]
    interno, web = projects
    assert figures(interno) == ("0.00", "0.75", "0.75", "-0.75", None)
    assert figures(web) == ("30.00", "15.50", "11.50", "14.50", "51.7")
    assert [(c["chapter_codigo"], *figures(c)) for c in web["chapters"]] == [
        ("1", "10.00", "10.50", "6.50", "-0.50", "105.0"),
        ("2", "20.00", "5.00", "5.00", "15.00", "25.0"),
    ]
    diseno = web["chapters"][0]["partidas"][0]
    assert (diseno["partida_codigo"], diseno["partida_descripcion"]) == (
        "101",
        "Diseño",
    )
    assert figures(diseno) == ("10.00", "10.50", "6.50", "-0.50", "105.0")


def test_consumidas_con_filtros_y_partidas_inactivas(
    client: TestClient,
    engine: Engine,
    admin_headers: Headers,
    catalog: Catalog,
    team: dict,
) -> None:
    set_active(engine, Partida, catalog.diseno, False)

    de_ana = consumption(client, admin_headers, f"user_id={team['ana']}")
    una_partida = consumption(client, admin_headers, f"partida_id={catalog.diseno}")

    web = next(p for p in de_ana if p["project_nombre"] == "Web cliente A")
    assert web["consumidas"] == "15.50"  # el histórico no depende del filtro
    assert web["consumidas_filtro"] == "8.50"
    assert [p["project_nombre"] for p in una_partida] == ["Web cliente A"]
    [capitulo] = una_partida[0]["chapters"]
    assert [
        (p["partida_descripcion"], p["partida_activo"]) for p in capitulo["partidas"]
    ] == [("Diseño", False)]
    assert una_partida[0]["estimadas"] == "10.00"

    un_capitulo = consumption(client, admin_headers, f"chapter_id={catalog.web_obra}")
    assert [p["project_nombre"] for p in un_capitulo] == ["Web cliente A"]
    assert [c["chapter_codigo"] for c in un_capitulo[0]["chapters"]] == ["2"]
    assert un_capitulo[0]["consumidas"] == "5.00"


def test_porcentaje() -> None:
    assert percentage(Decimal("5"), Decimal("20")) == Decimal("25.0")
    assert percentage(Decimal("1"), Decimal("3")) == Decimal("33.3")
    assert percentage(Decimal("5"), Decimal("0")) is None
