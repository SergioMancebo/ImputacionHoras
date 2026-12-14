"""API del catálogo de proyectos y tareas."""

from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from app.models import Task
from app.services.catalog import estimated_totals

Headers = dict[str, str]


def _project(client: TestClient, h: Headers, nombre: str = "Web cliente A") -> dict:
    response = client.post(
        "/projects",
        headers=h,
        json={"nombre": nombre, "cliente_departamento": "Cliente A"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _task(client: TestClient, h: Headers, project_id: int, nombre: str, horas) -> dict:
    response = client.post(
        f"/projects/{project_id}/tasks",
        headers=h,
        json={"nombre": nombre, "horas_estimadas": horas},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _task_id(project: dict, nombre: str) -> int:
    return next(t["id"] for t in project["tasks"] if t["nombre"] == nombre)


def test_total_estimado_es_la_suma_de_las_tareas() -> None:
    tasks = [
        Task(horas_estimadas=Decimal("40.25"), activo=True),
        Task(horas_estimadas=Decimal("120"), activo=False),
        Task(horas_estimadas=Decimal("0.5"), activo=True),
    ]
    assert estimated_totals(tasks) == (Decimal("160.75"), Decimal("40.75"))
    assert estimated_totals([]) == (Decimal("0"), Decimal("0"))


def test_admin_crea_proyecto_sin_tareas_con_total_cero(
    client: TestClient, admin_headers: Headers
) -> None:
    project = _project(client, admin_headers)

    assert project["nombre"] == "Web cliente A"
    assert project["activo"] is True
    assert project["tasks"] == []
    assert project["horas_estimadas_total"] == "0.00"


def test_el_total_se_recalcula_al_crear_editar_y_desactivar_tareas(
    client: TestClient, admin_headers: Headers
) -> None:
    p = _project(client, admin_headers)
    _task(client, admin_headers, p["id"], "Diseño", "40")
    p = _task(client, admin_headers, p["id"], "Desarrollo", "120.5")
    assert (p["horas_estimadas_total"], p["horas_estimadas_activas"]) == (
        "160.50",
        "160.50",
    )

    diseno = _task_id(p, "Diseño")
    p = client.patch(
        f"/tasks/{diseno}", headers=admin_headers, json={"horas_estimadas": "30"}
    ).json()
    assert p["horas_estimadas_total"] == "150.50"

    p = client.patch(
        f"/tasks/{diseno}", headers=admin_headers, json={"activo": False}
    ).json()
    # Una tarea desactivada sigue contando en el total, no en el de activas.
    assert (p["horas_estimadas_total"], p["horas_estimadas_activas"]) == (
        "150.50",
        "120.50",
    )


def test_el_total_no_se_puede_editar_a_mano(
    client: TestClient, admin_headers: Headers
) -> None:
    p = _project(client, admin_headers)

    response = client.patch(
        f"/projects/{p['id']}",
        headers=admin_headers,
        json={"horas_estimadas_total": "999"},
    )

    assert response.status_code == 422


def test_las_tareas_pertenecen_solo_a_su_proyecto(
    client: TestClient, admin_headers: Headers
) -> None:
    web = _project(client, admin_headers, "Web")
    app_movil = _project(client, admin_headers, "App")
    web = _task(client, admin_headers, web["id"], "Desarrollo", "10")
    app_movil = _task(client, admin_headers, app_movil["id"], "Desarrollo", "20")

    projects = {
        p["nombre"]: p for p in client.get("/projects", headers=admin_headers).json()
    }
    assert [t["project_id"] for t in projects["Web"]["tasks"]] == [web["id"]]
    assert [t["project_id"] for t in projects["App"]["tasks"]] == [app_movil["id"]]
    assert projects["Web"]["horas_estimadas_total"] == "10.00"
    assert projects["App"]["horas_estimadas_total"] == "20.00"


def test_una_tarea_no_se_puede_mover_a_otro_proyecto(
    client: TestClient, admin_headers: Headers
) -> None:
    web = _project(client, admin_headers, "Web")
    otro = _project(client, admin_headers, "Otro")
    web = _task(client, admin_headers, web["id"], "Diseño", "10")
    tarea = web["tasks"][0]["id"]

    response = client.patch(
        f"/tasks/{tarea}", headers=admin_headers, json={"project_id": otro["id"]}
    )

    assert response.status_code == 422
    projects = {
        p["nombre"]: p for p in client.get("/projects", headers=admin_headers).json()
    }
    assert [t["id"] for t in projects["Web"]["tasks"]] == [tarea]
    assert projects["Otro"]["tasks"] == []


def test_admin_edita_y_desactiva_un_proyecto(
    client: TestClient, admin_headers: Headers
) -> None:
    p = _project(client, admin_headers)

    response = client.patch(
        f"/projects/{p['id']}",
        headers=admin_headers,
        json={
            "nombre": "Web A (v2)",
            "cliente_departamento": "Cliente A2",
            "activo": False,
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert (body["nombre"], body["cliente_departamento"], body["activo"]) == (
        "Web A (v2)",
        "Cliente A2",
        False,
    )


def test_nombres_repetidos_dan_409(client: TestClient, admin_headers: Headers) -> None:
    web = _project(client, admin_headers, "Web")
    otro = _project(client, admin_headers, "Otro")
    _task(client, admin_headers, web["id"], "Diseño", "1")

    dup_project = client.post(
        "/projects",
        headers=admin_headers,
        json={"nombre": "  WEB ", "cliente_departamento": "X"},
    )
    rename = client.patch(
        f"/projects/{otro['id']}", headers=admin_headers, json={"nombre": "web"}
    )
    dup_task = client.post(
        f"/projects/{web['id']}/tasks", headers=admin_headers, json={"nombre": "diseño"}
    )
    # La misma tarea en otro proyecto sí se permite: las tareas son de cada proyecto.
    other_project_task = client.post(
        f"/projects/{otro['id']}/tasks",
        headers=admin_headers,
        json={"nombre": "Diseño"},
    )

    assert dup_project.status_code == 409
    assert dup_project.json()["detail"] == "Ya existe un proyecto con ese nombre"
    assert rename.status_code == 409
    assert dup_task.status_code == 409
    assert other_project_task.status_code == 201


@pytest.mark.parametrize("horas", ["-1", "10000", "1.234", "NaN", "abc"])
def test_horas_estimadas_invalidas_dan_422(
    client: TestClient, admin_headers: Headers, horas: str
) -> None:
    p = _project(client, admin_headers)

    response = client.post(
        f"/projects/{p['id']}/tasks",
        headers=admin_headers,
        json={"nombre": "Diseño", "horas_estimadas": horas},
    )

    assert response.status_code == 422


@pytest.mark.parametrize(
    "data",
    [
        {"nombre": "   ", "cliente_departamento": "X"},
        {"nombre": "Web", "cliente_departamento": ""},
        {"nombre": "x" * 121, "cliente_departamento": "X"},
    ],
)
def test_nombres_vacios_o_largos_dan_422(
    client: TestClient, admin_headers: Headers, data: dict
) -> None:
    assert client.post("/projects", headers=admin_headers, json=data).status_code == 422


def test_recursos_inexistentes_dan_404(
    client: TestClient, admin_headers: Headers
) -> None:
    assert (
        client.patch("/projects/999", headers=admin_headers, json={}).status_code == 404
    )
    assert (
        client.post(
            "/projects/999/tasks", headers=admin_headers, json={"nombre": "X"}
        ).status_code
        == 404
    )
    assert client.patch("/tasks/999", headers=admin_headers, json={}).status_code == 404


def test_catalogo_activo_solo_muestra_lo_que_se_puede_imputar(
    client: TestClient, admin_headers: Headers, employee_headers: Headers
) -> None:
    web = _project(client, admin_headers, "Web")
    _task(client, admin_headers, web["id"], "Diseño", "1")
    web = _task(client, admin_headers, web["id"], "Desarrollo", "1")
    client.patch(
        f"/tasks/{_task_id(web, 'Diseño')}",
        headers=admin_headers,
        json={"activo": False},
    )
    viejo = _project(client, admin_headers, "Viejo")
    _task(client, admin_headers, viejo["id"], "Algo", "1")
    client.patch(
        f"/projects/{viejo['id']}", headers=admin_headers, json={"activo": False}
    )

    response = client.get("/catalog", headers=employee_headers)

    assert response.status_code == 200
    assert response.json() == [
        {
            "id": web["id"],
            "nombre": "Web",
            "cliente_departamento": "Cliente A",
            "tasks": [{"id": _task_id(web, "Desarrollo"), "nombre": "Desarrollo"}],
        }
    ]


@pytest.mark.parametrize(
    ("metodo", "ruta"),
    [
        ("get", "/projects"),
        ("post", "/projects"),
        ("patch", "/projects/1"),
        ("post", "/projects/1/tasks"),
        ("patch", "/tasks/1"),
    ],
)
def test_empleado_no_gestiona_el_catalogo(
    client: TestClient, employee_headers: Headers, metodo: str, ruta: str
) -> None:
    response = client.request(metodo, ruta, headers=employee_headers, json={})

    assert response.status_code == 403


def test_sin_sesion_no_hay_catalogo(client: TestClient) -> None:
    assert client.get("/catalog").status_code == 401
    assert client.get("/projects").status_code == 401
