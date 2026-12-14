"""Imputaciones de todo el equipo con filtros, y consumidas frente a estimadas."""

from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.models import Task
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
        (e["date"], e["user_nombre"], e["task_nombre"], e["hours"], e["estado"])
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


def test_filtros_combinables(
    client: TestClient, admin_headers: Headers, catalog: Catalog, team: dict
) -> None:
    ana = team["ana"]
    rango = "desde=2026-11-01&hasta=2026-12-31"

    de_ana = search(client, admin_headers, f"{rango}&user_id={ana}")
    proyecto = search(client, admin_headers, f"{rango}&project_id={catalog.web}")
    tarea = search(client, admin_headers, f"{rango}&task_id={catalog.desarrollo}")
    enviadas = search(client, admin_headers, f"{rango}&estado=submitted")
    borrador_ana = search(client, admin_headers, f"{rango}&estado=draft&user_id={ana}")
    combinado = search(
        client,
        admin_headers,
        f"desde=2026-12-01&hasta=2026-12-14&user_id={ana}"
        f"&project_id={catalog.web}&task_id={catalog.diseno}&estado=submitted",
    )
    tarea_de_otro_proyecto = search(
        client, admin_headers, f"project_id={catalog.interno}&task_id={catalog.diseno}"
    )

    assert (de_ana.json()["count"], de_ana.json()["total"]) == (4, "13.25")
    assert proyecto.json()["total"] == "15.50"
    assert tarea.json()["total"] == "5.00"
    assert enviadas.json()["total"] == "7.25"
    assert [e["date"] for e in borrador_ana.json()["entries"]] == [
        "2026-11-20",
        "2026-12-07",
    ]
    assert summary(combinado) == [("2026-12-14", "Ana", "Diseño", "6.50", "submitted")]
    assert tarea_de_otro_proyecto.json()["count"] == 0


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
    assert client.get("/admin/consumption", headers=employee_headers).status_code == 403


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
    assert [(t["task_nombre"], *figures(t)) for t in web["tasks"]] == [
        ("Desarrollo", "20.00", "5.00", "5.00", "15.00", "25.0"),
        ("Diseño", "10.00", "10.50", "6.50", "-0.50", "105.0"),
    ]


def test_consumidas_con_filtros_y_tareas_inactivas(
    client: TestClient,
    engine: Engine,
    admin_headers: Headers,
    catalog: Catalog,
    team: dict,
) -> None:
    set_active(engine, Task, catalog.diseno, False)

    de_ana = consumption(client, admin_headers, f"user_id={team['ana']}")
    una_tarea = consumption(client, admin_headers, f"task_id={catalog.diseno}")

    web = next(p for p in de_ana if p["project_nombre"] == "Web cliente A")
    assert web["consumidas"] == "15.50"  # el histórico no depende del filtro
    assert web["consumidas_filtro"] == "8.50"
    assert [p["project_nombre"] for p in una_tarea] == ["Web cliente A"]
    assert [(t["task_nombre"], t["task_activo"]) for t in una_tarea[0]["tasks"]] == [
        ("Diseño", False)
    ]
    assert una_tarea[0]["estimadas"] == "10.00"


def test_porcentaje() -> None:
    assert percentage(Decimal("5"), Decimal("20")) == Decimal("25.0")
    assert percentage(Decimal("1"), Decimal("3")) == Decimal("33.3")
    assert percentage(Decimal("5"), Decimal("0")) is None
