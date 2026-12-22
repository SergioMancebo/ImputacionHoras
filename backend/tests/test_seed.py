from decimal import Decimal

from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from app.models import Chapter, Partida, Project, User
from app.security import verify_password
from app.seed import OBRA, SeedResult, seed


def _counts(db: Session) -> tuple[int, int, int, int]:
    return tuple(
        db.scalar(select(func.count()).select_from(m))
        for m in (Project, Chapter, Partida, User)
    )


def test_seed_crea_catalogo_y_empleados(engine: Engine) -> None:
    with Session(engine) as db:
        result = seed(db, "seed-pass-1")

        # 3 proyectos con «00 · General» y la obra del Excel (3 y 5).
        assert _counts(db) == (4, 6, 12, 2)
        assert (result.projects, result.chapters) == (4, 6)
        assert (result.partidas, result.users) == (12, 2)
        ana = db.scalar(select(User).where(User.email == "ana@example.com"))
        assert ana.rol == "employee"
        assert verify_password("seed-pass-1", ana.password_hash)
        web = db.scalar(select(Project).where(Project.nombre == "Web cliente A"))
        [general] = web.chapters
        assert (general.codigo, general.descripcion) == ("00", "General")
        assert [
            (p.codigo, p.descripcion, p.horas_estimadas) for p in general.partidas
        ] == [
            ("01", "Diseño", Decimal("40.00")),
            ("02", "Desarrollo", Decimal("120.00")),
        ]


def test_seed_es_idempotente(engine: Engine) -> None:
    with Session(engine) as db:
        seed(db, "seed-pass-1")
        again = seed(db, "seed-pass-1")

        assert again == SeedResult()
        assert _counts(db) == (4, 6, 12, 2)


def test_seed_no_pisa_cambios_hechos_despues(engine: Engine) -> None:
    with Session(engine) as db:
        seed(db, "seed-pass-1")
        ana = db.scalar(select(User).where(User.email == "ana@example.com"))
        ana.jornada_diaria = Decimal("6.00")
        obra = db.scalar(select(Project).where(Project.nombre == OBRA[0]))
        obra.chapters[0].descripcion = "Editado"
        db.commit()

        seed(db, "otra-pass-2")
        db.refresh(ana)
        db.refresh(obra)

        assert obra.chapters[0].descripcion == "Editado"
        assert ana.jornada_diaria == Decimal("6.00")
        assert verify_password("seed-pass-1", ana.password_hash)
