"""Exportación de imputaciones a CSV y XLSX, con las mismas columnas.

- CSV para Excel en español: UTF-8 con BOM, separador «;», fechas DD/MM/AAAA y
  horas con coma decimal ("7,50").
- XLSX: fechas como fecha real y horas como número con formato 0,00.
- Contra la inyección de fórmulas: en CSV, los textos que empiezan por
  = + - @ (o tabulador / retorno) llevan delante un apóstrofo; en XLSX se
  guardan siempre como texto, nunca como fórmula. Los códigos también son
  texto, para no perder los ceros de «00».
"""

import csv
import io
from datetime import date

from openpyxl import Workbook
from openpyxl.styles import Font

from app.models import EntryStatus
from app.schemas.admin import AdminEntryOut

HEADERS = [
    "Fecha",
    "Usuario",
    "Email",
    "Proyecto",
    "Cliente/Departamento",
    "Código capítulo",
    "Capítulo",
    "Código partida",
    "Partida",
    "Horas",
    "Descripción",
    "Estado",
]
HOURS_COLUMN = HEADERS.index("Horas") + 1
ESTADO_TEXT = {
    EntryStatus.SUBMITTED.value: "Enviada",
    EntryStatus.DRAFT.value: "Borrador",
}
_FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def safe_text(value: str) -> str:
    """Neutraliza un texto que una hoja de cálculo leería como fórmula."""
    return "'" + value if value.startswith(_FORMULA_START) else value


def _texts(e: AdminEntryOut) -> list[str]:
    return [
        e.user_nombre,
        e.user_email,
        e.project_nombre,
        e.cliente_departamento,
        e.chapter_codigo,
        e.chapter_descripcion,
        e.partida_codigo,
        e.partida_descripcion,
    ]


def to_csv(entries: list[AdminEntryOut]) -> bytes:
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";", lineterminator="\r\n")
    writer.writerow(HEADERS)
    for e in entries:
        writer.writerow(
            [
                e.date.strftime("%d/%m/%Y"),
                *(safe_text(t) for t in _texts(e)),
                f"{e.hours:.2f}".replace(".", ","),
                safe_text(e.description),
                ESTADO_TEXT[e.status],
            ]
        )
    return buffer.getvalue().encode("utf-8-sig")


def to_xlsx(entries: list[AdminEntryOut]) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Imputaciones"
    sheet.append(HEADERS)
    for cell in sheet[1]:
        cell.font = Font(bold=True)
    for row, e in enumerate(entries, start=2):
        values = [e.date, *_texts(e), e.hours, e.description, ESTADO_TEXT[e.status]]
        for col, value in enumerate(values, start=1):
            cell = sheet.cell(row=row, column=col, value=value)
            if isinstance(value, str):
                cell.data_type = "s"  # texto siempre, aunque empiece por «=»
        sheet.cell(row=row, column=1).number_format = "DD/MM/YYYY"
        sheet.cell(row=row, column=HOURS_COLUMN).number_format = "0.00"
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    widths = [12, 22, 28, 26, 22, 16, 32, 15, 40, 8, 40, 12]
    for cell, width in zip(sheet[1], widths, strict=True):
        sheet.column_dimensions[cell.column_letter].width = width
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def filename(desde: date, hasta: date, extension: str) -> str:
    return f"imputaciones_{desde.isoformat()}_{hasta.isoformat()}.{extension}"
