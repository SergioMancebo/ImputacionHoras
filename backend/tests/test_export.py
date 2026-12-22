"""Exportación CSV y XLSX: columnas, formato, fórmulas neutralizadas y los
mismos registros que la pantalla con los mismos filtros."""

import csv
import io
from datetime import datetime

from fastapi.testclient import TestClient
from openpyxl import load_workbook

from app.services.export import HEADERS, safe_text
from tests.time_fixtures import Catalog, Headers

QUERY = "desde=2026-11-01&hasta=2026-12-31"


def download(client: TestClient, h: Headers, fmt: str, query: str = QUERY):
    return client.get(f"/admin/entries/export.{fmt}?{query}", headers=h)


def csv_rows(content: bytes) -> list[list[str]]:
    assert content.startswith(b"\xef\xbb\xbf"), "falta el BOM de UTF-8"
    return list(csv.reader(io.StringIO(content.decode("utf-8-sig")), delimiter=";"))


def test_csv_para_excel_en_español(
    client: TestClient,
    admin_headers: Headers,
    team: dict,
) -> None:
    response = download(client, admin_headers, "csv")

    assert response.status_code == 200
    assert response.headers["content-type"] == "text/csv; charset=utf-8"
    assert response.headers["content-disposition"] == (
        'attachment; filename="imputaciones_2026-11-01_2026-12-31.csv"'
    )
    rows = csv_rows(response.content)
    assert rows[0] == HEADERS
    assert rows[1] == [
        "20/11/2026",
        "Ana",
        "ana@example.com",
        "Web cliente A",
        "Cliente A",
        "1",
        "General",
        "101",
        "Diseño",
        "4,00",
        "nov",
        "Borrador",
    ]
    assert len(rows) == 6
    formula = next(r for r in rows if r[1] == "Ana" and r[9] == "6,50")
    assert formula[10] == "'=1+1"  # la fórmula llega como texto
    assert formula[11] == "Enviada"


def test_xlsx_con_fechas_y_horas_reales(
    client: TestClient,
    admin_headers: Headers,
    team: dict,
) -> None:
    response = download(client, admin_headers, "xlsx")

    assert response.status_code == 200
    assert response.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    assert (
        "imputaciones_2026-11-01_2026-12-31.xlsx"
        in (response.headers["content-disposition"])
    )
    sheet = load_workbook(io.BytesIO(response.content)).active
    assert sheet.title == "Imputaciones"
    rows = list(sheet.iter_rows(values_only=True))
    assert list(rows[0]) == HEADERS
    assert len(rows) == 6
    date_cell, hours_cell = sheet["A2"], sheet["J2"]
    assert date_cell.value == datetime(2026, 11, 20)
    assert date_cell.number_format == "DD/MM/YYYY"
    # Los códigos son texto, no números.
    assert (sheet["F2"].value, sheet["H2"].value) == ("1", "101")
    assert hours_cell.value == 4 and hours_cell.number_format == "0.00"
    formula = next(row for row in sheet.iter_rows(min_row=2) if row[10].value == "=1+1")
    assert formula[10].data_type == "s"  # texto, no fórmula
    assert formula[11].value == "Enviada"


def test_la_exportacion_respeta_los_filtros_de_la_pantalla(
    client: TestClient,
    admin_headers: Headers,
    catalog: Catalog,
    team: dict,
) -> None:
    for query in [
        QUERY,
        f"{QUERY}&user_id={team['ana']}&estado=draft",
        f"project_id={catalog.web}",
        f"desde=2026-12-14&hasta=2026-12-14&partida_id={catalog.desarrollo}",
        f"{QUERY}&estado=submitted",
    ]:
        screen = client.get(f"/admin/entries?{query}&limit=500", headers=admin_headers)
        entries = screen.json()["entries"]
        expected = [
            [e["date"], e["user_email"], e["partida_codigo"], e["hours"]]
            for e in entries
        ]

        rows = csv_rows(download(client, admin_headers, "csv", query).content)[1:]
        sheet = load_workbook(
            io.BytesIO(download(client, admin_headers, "xlsx", query).content)
        ).active
        xlsx = list(sheet.iter_rows(min_row=2, values_only=True))

        as_csv = [
            [
                datetime.strptime(r[0], "%d/%m/%Y").date().isoformat(),
                r[2],
                r[7],
                r[9].replace(",", "."),
            ]
            for r in rows
        ]
        as_xlsx = [[r[0].date().isoformat(), r[2], r[7], f"{r[9]:.2f}"] for r in xlsx]
        assert as_csv == expected, query
        assert as_xlsx == expected, query


def test_exportacion_solo_admin_y_formatos_conocidos(
    client: TestClient, admin_headers: Headers, employee_headers: Headers
) -> None:
    assert download(client, employee_headers, "csv").status_code == 403
    assert download(client, {}, "xlsx").status_code == 401
    assert download(client, admin_headers, "pdf").status_code == 404
    vacio = csv_rows(download(client, admin_headers, "csv").content)
    assert vacio == [HEADERS]


def test_safe_text() -> None:
    for dangerous in ["=SUM(A1)", "+34", "-1", "@cmd", "\tx", "\rx"]:
        assert safe_text(dangerous) == "'" + dangerous
    assert safe_text("Reunión = 1 h") == "Reunión = 1 h"
    assert safe_text("") == ""
