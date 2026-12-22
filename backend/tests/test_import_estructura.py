"""Importación de capítulos y partidas desde Excel, con un xlsx pequeño de
fixture y con el de ejemplo del seed."""

from decimal import Decimal
from pathlib import Path

import pytest
from openpyxl import Workbook
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from app.import_estructura import (
    SEED_FILE,
    SIN_DESCRIPCION,
    StructureError,
    main,
    read_structure,
)
from app.models import Chapter, Partida, Project

# La partida 9001 cuelga del capítulo 30 porque va debajo de él.
ROWS = [
    (1, "PREPARACIÓN"),
    (101, "Replanteo "),
    (102, " Solera"),
    (30, "VARIOS"),
    (9001, "Anexo A"),
    (3101, "Solera"),
    (3102, 0),
]


@pytest.fixture
def xlsx(tmp_path: Path):
    def write(rows: list[tuple], name: str = "estructura.xlsx") -> Path:
        workbook = Workbook()
        for row in rows:
            workbook.active.append(row)
        path = tmp_path / name
        workbook.save(path)
        return path

    return write


def _tree(engine: Engine, nombre: str) -> dict[str, list[tuple[str, str]]]:
    with Session(engine) as db:
        project = db.scalar(select(Project).where(Project.nombre == nombre))
        return {
            f"{c.codigo} {c.descripcion}": [
                (p.codigo, p.descripcion) for p in c.partidas
            ]
            for c in project.chapters
        }


def test_cada_partida_es_del_ultimo_capitulo_de_encima(engine: Engine, xlsx) -> None:
    main([str(xlsx(ROWS)), "--proyecto", "Obra", "--cliente", "Cliente"])

    assert _tree(engine, "Obra") == {
        "1 PREPARACIÓN": [("101", "Replanteo"), ("102", "Solera")],
        "30 VARIOS": [
            ("9001", "Anexo A"),
            ("3101", "Solera"),
            ("3102", SIN_DESCRIPCION),
        ],
    }


def test_repetir_la_importacion_no_cambia_nada(engine: Engine, xlsx, capsys) -> None:
    args = [str(xlsx(ROWS)), "--proyecto", "Obra", "--cliente", "Cliente"]
    main(args)
    assert "capítulos 2 nuevos" in capsys.readouterr().out
    antes = _tree(engine, "Obra")

    main(args)

    assert capsys.readouterr().out == (
        "«Obra»: capítulos 0 nuevos y 0 actualizados; "
        "partidas 0 nuevas y 0 actualizadas\n"
    )
    assert _tree(engine, "Obra") == antes


def test_actualiza_por_codigo_sin_tocar_lo_demas(engine: Engine, xlsx, capsys) -> None:
    main([str(xlsx(ROWS)), "--proyecto", "Obra", "--cliente", "Cliente"])
    with Session(engine) as db:
        solera = db.scalar(select(Partida).where(Partida.codigo == "102"))
        solera.horas_estimadas, solera.activo = Decimal("12.5"), False
        # Alguien le pone nombre a la que venía sin descripción.
        sin_nombre = db.scalar(select(Partida).where(Partida.codigo == "3102"))
        sin_nombre.descripcion = "Remates"
        ids = {p.codigo: p.id for p in db.scalars(select(Partida))}
        db.commit()
    capsys.readouterr()

    # 101 ya no está, 102 cambia de texto, 9001 cambia de capítulo y 103 es nueva.
    nuevas = [
        (1, "PREPARACIÓN Y ACCESOS"),
        (102, "Solera armada"),
        (103, "Zanjas"),
        (9001, "Anexo A"),
        (30, "VARIOS"),
        (3102, None),
    ]
    main([str(xlsx(nuevas)), "--proyecto", "obra"])

    assert "capítulos 0 nuevos y 1 actualizados" in (out := capsys.readouterr().out)
    assert "partidas 1 nuevas y 2 actualizadas" in out
    tree = _tree(engine, "Obra")
    assert dict(tree["1 PREPARACIÓN Y ACCESOS"]) == {
        "101": "Replanteo",
        "102": "Solera armada",
        "103": "Zanjas",
        "9001": "Anexo A",
    }
    assert dict(tree["30 VARIOS"]) == {"3101": "Solera", "3102": "Remates"}
    with Session(engine) as db:
        solera = db.scalar(select(Partida).where(Partida.codigo == "102"))
        assert (solera.horas_estimadas, solera.activo) == (Decimal("12.50"), False)
        despues = {p.codigo: p.id for p in db.scalars(select(Partida))}
        assert ids.items() <= despues.items()  # mismos ids: no se recrea nada


def test_el_mismo_excel_sirve_para_varios_proyectos(engine: Engine, xlsx) -> None:
    path = str(xlsx(ROWS))
    main([path, "--proyecto", "Obra 1", "--cliente", "A"])
    main([path, "--proyecto", "Obra 2", "--cliente", "B"])

    assert _tree(engine, "Obra 1") == _tree(engine, "Obra 2")


def test_admite_cabecera_filas_vacias_y_codigos_como_texto(xlsx) -> None:
    rows = [("Código", "Descripción"), ("1", "UNO"), (None, None), (101.0, "Diez")]

    [chapter] = read_structure(xlsx(rows))

    assert (chapter.codigo, chapter.descripcion) == ("1", "UNO")
    assert chapter.partidas == [("101", "Diez")]


@pytest.mark.parametrize(
    ("rows", "message"),
    [
        ([(101, "Sin capítulo")], "la partida 101 no tiene capítulo"),
        ([(1, "A"), (101, "B"), (101, "C")], "Fila 3: el código 101 está repetido"),
        ([(1, "A"), ("X1", "B")], "Fila 2: el código «X1» no es un entero"),
        ([(1, "A"), (101, "x" * 201)], "pasa de 200 caracteres"),
        ([], "no tiene ningún capítulo"),
    ],
)
def test_un_excel_mal_hecho_no_guarda_nada(
    engine: Engine, xlsx, rows: list[tuple], message: str
) -> None:
    path = xlsx(rows)
    with pytest.raises(StructureError, match=message):
        read_structure(path)
    with pytest.raises(SystemExit, match=message):
        main([str(path), "--proyecto", "Obra", "--cliente", "Cliente"])
    with Session(engine) as db:
        assert db.scalar(select(func.count()).select_from(Project)) == 0


def test_errores_de_uso(engine: Engine, xlsx) -> None:
    with pytest.raises(SystemExit, match="No existe el proyecto «Obra»"):
        main([str(xlsx(ROWS)), "--proyecto", "Obra"])
    with pytest.raises(SystemExit, match="No encuentro el archivo"):
        main(["no-existe.xlsx", "--proyecto", "Obra"])
    with Session(engine) as db:
        assert db.scalar(select(func.count()).select_from(Chapter)) == 0


def test_el_excel_del_seed_es_el_de_ejemplo() -> None:
    """El repo es público: aquí solo puede ir una estructura inventada."""
    assert [f.name for f in SEED_FILE.parent.iterdir()] == ["estructura-ejemplo.xlsx"]
    chapters = read_structure(SEED_FILE)

    assert [(c.codigo, c.descripcion, len(c.partidas)) for c in chapters] == [
        ("1", "Movimiento de tierras", 2),
        ("2", "Albañilería", 2),
        ("3", "Pintura", 1),
    ]
