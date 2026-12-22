"""Carga los capítulos y partidas de un proyecto desde un Excel. Idempotente.

    python -m app.import_estructura estructura.xlsx --proyecto "Mi obra"
    python -m app.import_estructura estructura.xlsx --proyecto "Nueva" --cliente "X"

El Excel lleva en su primera hoja dos columnas, con o sin cabecera: código (entero)
y descripción. Un código de 1 o 2 cifras es un capítulo; uno de 3 o más, una
partida del último capítulo que aparece encima (no se deduce del código).

- Se crea lo que falta y se actualiza lo que cambia, buscando por código.
- Lo que está en el proyecto y no en el Excel no se toca: ni se borra ni se
  desactiva. Tampoco se tocan las horas estimadas ni el estado activo/inactivo.
- Una fila sin descripción (vacía o con el 0 que deja una fórmula de Excel sin
  resultado) se crea como «(sin descripción)», y nunca pisa una ya escrita.
- Si algo del Excel no vale, no se guarda nada.
"""

import argparse
import sys
from dataclasses import dataclass, field
from pathlib import Path

from openpyxl import load_workbook
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_engine
from app.models import Chapter, Partida, Project

SEED_FILE = Path(__file__).parent / "seed_data" / "estructura-ejemplo.xlsx"
SIN_DESCRIPCION = "(sin descripción)"
MAX_CHAPTER_CODE = 99
MAX_DESCRIPTION = 200


class StructureError(Exception):
    """El Excel o los parámetros no valen; el mensaje es para el usuario."""


@dataclass
class ChapterRow:
    codigo: str
    descripcion: str | None
    partidas: list[tuple[str, str | None]] = field(default_factory=list)


@dataclass
class ImportResult:
    capitulos_nuevos: int = 0
    capitulos_actualizados: int = 0
    partidas_nuevas: int = 0
    partidas_actualizadas: int = 0


def _code(value: object, row: int) -> int:
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    if isinstance(value, str) and value.strip().isdigit():
        value = int(value)
    if not isinstance(value, int) or isinstance(value, bool) or value < 0:
        raise StructureError(f"Fila {row}: el código «{value}» no es un entero")
    return value


def _description(value: object, row: int) -> str | None:
    text = "" if value in (None, 0) else str(value).strip()
    if len(text) > MAX_DESCRIPTION:
        raise StructureError(
            f"Fila {row}: la descripción pasa de {MAX_DESCRIPTION} caracteres"
        )
    return text or None


def _is_header(values: tuple, row: int) -> bool:
    """Solo la primera fila puede ser cabecera: dos textos («Código», …)."""
    code = values[0]
    return row == 1 and isinstance(code, str) and not code.strip().isdigit()


def read_structure(path: Path) -> list[ChapterRow]:
    """Lee la primera hoja del Excel y comprueba que la estructura vale."""
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        rows = list(workbook.worksheets[0].iter_rows(max_col=2, values_only=True))
    finally:
        workbook.close()

    chapters: list[ChapterRow] = []
    seen: set[int] = set()
    for number, values in enumerate(rows, start=1):
        values = (*values, None, None)[:2]
        if values[0] in (None, "") and values[1] in (None, ""):
            continue
        if _is_header(values, number):
            continue
        code = _code(values[0], number)
        description = _description(values[1], number)
        if code in seen:
            raise StructureError(f"Fila {number}: el código {code} está repetido")
        seen.add(code)
        if code <= MAX_CHAPTER_CODE:
            chapters.append(ChapterRow(str(code), description))
        elif not chapters:
            raise StructureError(f"Fila {number}: la partida {code} no tiene capítulo")
        else:
            chapters[-1].partidas.append((str(code), description))
    if not chapters:
        raise StructureError("El Excel no tiene ningún capítulo")
    return chapters


def _update(item: Chapter | Partida, changes: dict) -> bool:
    """Aplica solo lo que cambia. Devuelve si ha cambiado algo."""
    changed = False
    for name, value in changes.items():
        if getattr(item, name) != value:
            setattr(item, name, value)
            changed = True
    return changed


def import_structure(
    db: Session, project: Project, rows: list[ChapterRow]
) -> ImportResult:
    """Crea o actualiza por código. No hace commit: lo decide quien llama."""
    result = ImportResult()
    chapters = {
        c.codigo: c
        for c in db.scalars(select(Chapter).where(Chapter.project_id == project.id))
    }
    partidas = {
        p.codigo: p
        for p in db.scalars(select(Partida).where(Partida.project_id == project.id))
    }
    for row in rows:
        chapter = chapters.get(row.codigo)
        if chapter is None:
            chapter = Chapter(
                project_id=project.id,
                codigo=row.codigo,
                descripcion=row.descripcion or SIN_DESCRIPCION,
            )
            db.add(chapter)
            db.flush()
            result.capitulos_nuevos += 1
        elif row.descripcion and _update(chapter, {"descripcion": row.descripcion}):
            result.capitulos_actualizados += 1
        for codigo, descripcion in row.partidas:
            partida = partidas.get(codigo)
            if partida is None:
                db.add(
                    Partida(
                        project_id=project.id,
                        chapter_id=chapter.id,
                        codigo=codigo,
                        descripcion=descripcion or SIN_DESCRIPCION,
                    )
                )
                result.partidas_nuevas += 1
                continue
            changes: dict = {"chapter_id": chapter.id}
            if descripcion:
                changes["descripcion"] = descripcion
            if _update(partida, changes):
                result.partidas_actualizadas += 1
    db.flush()
    return result


def find_or_create_project(db: Session, nombre: str, cliente: str | None) -> Project:
    project = db.scalar(
        select(Project).where(func.lower(Project.nombre) == nombre.strip().lower())
    )
    if project is not None:
        return project
    if not cliente:
        raise StructureError(
            f"No existe el proyecto «{nombre}». Para crearlo, añade "
            '--cliente "Cliente o departamento"'
        )
    project = Project(nombre=nombre.strip(), cliente_departamento=cliente.strip())
    db.add(project)
    db.flush()
    return project


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        description="Importa capítulos y partidas de un Excel a un proyecto."
    )
    parser.add_argument("xlsx", type=Path, help="Excel con código y descripción")
    parser.add_argument("--proyecto", required=True, help="nombre del proyecto")
    parser.add_argument(
        "--cliente", help="cliente o departamento, solo para crear el proyecto"
    )
    args = parser.parse_args(argv)
    if not args.xlsx.is_file():
        sys.exit(f"No encuentro el archivo {args.xlsx}")
    try:
        rows = read_structure(args.xlsx)
        with Session(get_engine()) as db:
            project = find_or_create_project(db, args.proyecto, args.cliente)
            r = import_structure(db, project, rows)
            name = project.nombre
            db.commit()
    except StructureError as exc:
        sys.exit(str(exc))
    print(
        f"«{name}»: capítulos {r.capitulos_nuevos} nuevos y "
        f"{r.capitulos_actualizados} actualizados; partidas {r.partidas_nuevas} "
        f"nuevas y {r.partidas_actualizadas} actualizadas"
    )


if __name__ == "__main__":
    main()
