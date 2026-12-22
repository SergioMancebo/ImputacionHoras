"""API del catálogo Proyecto > Capítulo > Partida."""

from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from app.models import Partida
from app.services.catalog import estimated_total
from app.services.codes import code_key

Headers = dict[str, str]


def _post(client: TestClient, h: Headers, path: str, data: dict) -> dict:
    response = client.post(path, headers=h, json=data)
    assert response.status_code == 201, response.text
    return response.json()


def _project(client: TestClient, h: Headers, nombre: str = "Web cliente A") -> dict:
    data = {"nombre": nombre, "cliente_departamento": "Cliente A"}
    return _post(client, h, "/projects", data)


def _chapter(client: TestClient, h: Headers, project_id: int, codigo="1") -> dict:
    """Crea el capítulo y lo devuelve."""
    data = {"codigo": codigo, "descripcion": f"Capítulo {codigo}"}
    project = _post(client, h, f"/projects/{project_id}/chapters", data)
    return next(c for c in project["chapters"] if c["codigo"] == codigo)


def _partida(
    client: TestClient, h: Headers, chapter_id: int, codigo: str, horas=None
) -> dict:
    """Crea la partida y devuelve el proyecto entero."""
    data = {"codigo": codigo, "descripcion": f"Partida {codigo}"}
    if horas is not None:
        data["horas_estimadas"] = horas
    return _post(client, h, f"/chapters/{chapter_id}/partidas", data)


def _partida_id(project: dict, codigo: str) -> int:
    return next(
        p["id"]
        for c in project["chapters"]
        for p in c["partidas"]
        if p["codigo"] == codigo
    )


def _patch(client: TestClient, h: Headers, path: str, data: dict) -> dict:
    response = client.patch(path, headers=h, json=data)
    assert response.status_code == 200, response.text
    return response.json()


def test_total_estimado_es_la_suma_de_las_partidas() -> None:
    partidas = [
        Partida(horas_estimadas=Decimal("40.25")),
        Partida(horas_estimadas=None),
        Partida(horas_estimadas=Decimal("0.5")),
    ]
    assert estimated_total(partidas) == Decimal("40.75")
    assert estimated_total([]) == Decimal("0")


def test_orden_natural_de_los_codigos() -> None:
    codes = ["10", "B-2", "2", "1001", "00", "101", "B-10", "1"]
    assert sorted(codes, key=code_key) == [
        "00",
        "1",
        "2",
        "10",
        "101",
        "1001",
        "B-2",
        "B-10",
    ]


def test_admin_crea_proyecto_vacio_con_total_cero(
    client: TestClient, admin_headers: Headers
) -> None:
    project = _project(client, admin_headers)

    assert project["nombre"] == "Web cliente A"
    assert project["activo"] is True
    assert project["chapters"] == []
    assert project["horas_estimadas_total"] == "0.00"


def test_capitulos_y_partidas_ordenados_por_codigo(
    client: TestClient, admin_headers: Headers
) -> None:
    p = _project(client, admin_headers)
    diez = _chapter(client, admin_headers, p["id"], "10")
    dos = _chapter(client, admin_headers, p["id"], "2")
    _partida(client, admin_headers, diez["id"], "1001")
    _partida(client, admin_headers, dos["id"], "210")
    p = _partida(client, admin_headers, dos["id"], "29", "1,5")

    assert [c["codigo"] for c in p["chapters"]] == ["2", "10"]
    primero = p["chapters"][0]
    assert [(x["codigo"], x["horas_estimadas"]) for x in primero["partidas"]] == [
        ("29", "1.50"),
        ("210", None),
    ]
    assert primero["horas_estimadas_total"] == "1.50"


def test_el_total_se_recalcula_al_editar_y_desactivar(
    client: TestClient, admin_headers: Headers
) -> None:
    h = admin_headers
    p = _project(client, h)
    uno = _chapter(client, h, p["id"], "1")
    dos = _chapter(client, h, p["id"], "2")
    _partida(client, h, uno["id"], "101", "40")
    _partida(client, h, uno["id"], "102", "20")
    p = _partida(client, h, dos["id"], "201", "120.5")

    def totals(project: dict) -> tuple[str, str]:
        return project["horas_estimadas_total"], project["horas_estimadas_activas"]

    assert totals(p) == ("180.50", "180.50")
    url = f"/partidas/{_partida_id(p, '101')}"
    assert totals(_patch(client, h, url, {"horas_estimadas": "30"})) == (
        "170.50",
        "170.50",
    )
    # Lo desactivado sigue contando en el total, no en el de activas.
    assert totals(_patch(client, h, url, {"activo": False})) == ("170.50", "140.50")
    capitulo = _patch(client, h, f"/chapters/{dos['id']}", {"activo": False})
    assert totals(capitulo) == ("170.50", "20.00")
    # Quitar la estimación.
    sin = _patch(client, h, url, {"horas_estimadas": None})
    assert totals(sin) == ("140.50", "20.00")


def test_editar_codigo_y_descripcion(
    client: TestClient, admin_headers: Headers
) -> None:
    h = admin_headers
    p = _project(client, h)
    c = _chapter(client, h, p["id"])
    p = _partida(client, h, c["id"], "101", "3")

    _patch(client, h, f"/chapters/{c['id']}", {"codigo": "5", "descripcion": " Obra "})
    p = _patch(
        client,
        h,
        f"/partidas/{_partida_id(p, '101')}",
        {"codigo": "dev-1", "descripcion": "Desarrollo"},
    )

    [chapter] = p["chapters"]
    assert (chapter["codigo"], chapter["descripcion"]) == ("5", "Obra")
    [partida] = chapter["partidas"]
    assert (partida["codigo"], partida["descripcion"]) == ("DEV-1", "Desarrollo")
    assert partida["horas_estimadas"] == "3.00"


def test_codigos_repetidos_dan_409(client: TestClient, admin_headers: Headers) -> None:
    h = admin_headers
    web, otro = _project(client, h, "Web"), _project(client, h, "Otro")
    uno = _chapter(client, h, web["id"], "1")
    dos = _chapter(client, h, web["id"], "2")
    ajeno = _chapter(client, h, otro["id"], "1")  # en otro proyecto, sí
    _partida(client, h, uno["id"], "A1")
    p = _partida(client, h, uno["id"], "102")
    _partida(client, h, ajeno["id"], "A1")

    data = {"codigo": "1", "descripcion": "X"}
    capitulo = client.post(f"/projects/{web['id']}/chapters", headers=h, json=data)
    # El código de partida es único en todo el proyecto, no solo en su capítulo.
    data = {"codigo": "a1", "descripcion": "X"}
    partida = client.post(f"/chapters/{dos['id']}/partidas", headers=h, json=data)
    editar_capitulo = client.patch(
        f"/chapters/{dos['id']}", headers=h, json={"codigo": "1"}
    )
    editar_partida = client.patch(
        f"/partidas/{_partida_id(p, '102')}", headers=h, json={"codigo": "A1"}
    )
    mismo = client.patch(f"/chapters/{uno['id']}", headers=h, json={"codigo": "1"})

    assert capitulo.status_code == 409
    assert capitulo.json()["detail"] == (
        "Ese proyecto ya tiene un capítulo con el código 1"
    )
    assert partida.status_code == 409
    assert partida.json()["detail"] == (
        "Ese proyecto ya tiene una partida con el código A1"
    )
    assert [editar_capitulo.status_code, editar_partida.status_code] == [409, 409]
    assert mismo.status_code == 200


def test_nombre_de_proyecto_repetido_da_409(
    client: TestClient, admin_headers: Headers
) -> None:
    _project(client, admin_headers, "Web")
    otro = _project(client, admin_headers, "Otro")
    data = {"nombre": "  WEB ", "cliente_departamento": "X"}

    alta = client.post("/projects", headers=admin_headers, json=data)
    cambio = client.patch(
        f"/projects/{otro['id']}", headers=admin_headers, json={"nombre": "web"}
    )

    assert [alta.status_code, cambio.status_code] == [409, 409]
    assert alta.json()["detail"] == "Ya existe un proyecto con ese nombre"


@pytest.mark.parametrize(
    "data",
    [
        {"codigo": "", "descripcion": "X"},
        {"codigo": "1 2", "descripcion": "X"},
        {"codigo": "=1", "descripcion": "X"},
        {"codigo": "1" * 21, "descripcion": "X"},
        {"codigo": "1", "descripcion": "  "},
        {"codigo": "1", "descripcion": "x" * 201},
        {"descripcion": "X"},
    ],
)
def test_codigo_o_descripcion_invalidos_dan_422(
    client: TestClient, admin_headers: Headers, data: dict
) -> None:
    p = _project(client, admin_headers)
    c = _chapter(client, admin_headers, p["id"], "9")
    paths = [f"/projects/{p['id']}/chapters", f"/chapters/{c['id']}/partidas"]

    for path in paths:
        response = client.post(path, headers=admin_headers, json=data)
        assert response.status_code == 422, path


@pytest.mark.parametrize("horas", ["-1", "10000", "1.234", "NaN", "abc"])
def test_horas_estimadas_invalidas_dan_422(
    client: TestClient, admin_headers: Headers, horas: str
) -> None:
    c = _chapter(client, admin_headers, _project(client, admin_headers)["id"])
    data = {"codigo": "101", "descripcion": "X", "horas_estimadas": horas}

    response = client.post(
        f"/chapters/{c['id']}/partidas", headers=admin_headers, json=data
    )

    assert response.status_code == 422


def test_no_se_mueve_de_sitio_ni_se_edita_el_total(
    client: TestClient, admin_headers: Headers
) -> None:
    p = _project(client, admin_headers)
    c = _chapter(client, admin_headers, p["id"])
    p = _partida(client, admin_headers, c["id"], "101")

    for path, data in [
        (f"/projects/{p['id']}", {"horas_estimadas_total": "999"}),
        (f"/chapters/{c['id']}", {"project_id": 1}),
        (f"/partidas/{_partida_id(p, '101')}", {"chapter_id": 1}),
    ]:
        response = client.patch(path, headers=admin_headers, json=data)
        assert response.status_code == 422, path


def test_admin_edita_y_desactiva_un_proyecto(
    client: TestClient, admin_headers: Headers
) -> None:
    p = _project(client, admin_headers)
    data = {"nombre": "Web v2", "cliente_departamento": "A2", "activo": False}

    body = _patch(client, admin_headers, f"/projects/{p['id']}", data)

    assert {key: body[key] for key in data} == data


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
    new = {"codigo": "1", "descripcion": "X"}
    for method, path, data in [
        ("PATCH", "/projects/999", {}),
        ("POST", "/projects/999/chapters", new),
        ("PATCH", "/chapters/999", {}),
        ("POST", "/chapters/999/partidas", new),
        ("PATCH", "/partidas/999", {}),
    ]:
        response = client.request(method, path, headers=admin_headers, json=data)
        assert response.status_code == 404, path


def test_catalogo_activo_solo_muestra_lo_que_se_puede_imputar(
    client: TestClient, admin_headers: Headers, employee_headers: Headers
) -> None:
    h = admin_headers
    web = _project(client, h, "Web")
    uno, dos = (_chapter(client, h, web["id"], c) for c in ("1", "2"))
    _chapter(client, h, web["id"], "3")  # sin partidas: no se ofrece
    _partida(client, h, uno["id"], "101")
    _partida(client, h, dos["id"], "201")
    web = _partida(client, h, uno["id"], "102")
    _patch(client, h, f"/partidas/{_partida_id(web, '101')}", {"activo": False})
    _patch(client, h, f"/chapters/{dos['id']}", {"activo": False})
    viejo = _project(client, h, "Viejo")
    _partida(client, h, _chapter(client, h, viejo["id"])["id"], "101")
    _patch(client, h, f"/projects/{viejo['id']}", {"activo": False})
    _project(client, h, "Vacío")

    response = client.get("/catalog", headers=employee_headers)

    assert response.status_code == 200
    partida = {
        "id": _partida_id(web, "102"),
        "codigo": "102",
        "descripcion": "Partida 102",
    }
    chapter = {"id": uno["id"], "codigo": "1", "descripcion": "Capítulo 1"}
    assert response.json() == [
        {
            "id": web["id"],
            "nombre": "Web",
            "cliente_departamento": "Cliente A",
            "chapters": [{**chapter, "partidas": [partida]}],
        }
    ]


@pytest.mark.parametrize(
    ("metodo", "ruta"),
    [
        ("get", "/projects"),
        ("post", "/projects"),
        ("patch", "/projects/1"),
        ("post", "/projects/1/chapters"),
        ("patch", "/chapters/1"),
        ("post", "/chapters/1/partidas"),
        ("patch", "/partidas/1"),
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
