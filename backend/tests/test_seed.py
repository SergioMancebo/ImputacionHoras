from decimal import Decimal

from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from app.models import Project, Task, User
from app.security import verify_password
from app.seed import seed


def _counts(db: Session) -> tuple[int, int, int]:
    return tuple(
        db.scalar(select(func.count()).select_from(m)) for m in (Project, Task, User)
    )


def test_seed_crea_proyectos_tareas_y_empleados(engine: Engine) -> None:
    with Session(engine) as db:
        result = seed(db, "seed-pass-1")

        assert (result.projects, result.tasks, result.users) == (3, 7, 2)
        assert _counts(db) == (3, 7, 2)
        ana = db.scalar(select(User).where(User.email == "ana@example.com"))
        assert ana.rol == "employee"
        assert verify_password("seed-pass-1", ana.password_hash)
        web = db.scalar(select(Project).where(Project.nombre == "Web cliente A"))
        assert sum(t.horas_estimadas for t in web.tasks) == Decimal("160.00")


def test_seed_es_idempotente(engine: Engine) -> None:
    with Session(engine) as db:
        seed(db, "seed-pass-1")
        again = seed(db, "seed-pass-1")

        assert (again.projects, again.tasks, again.users) == (0, 0, 0)
        assert _counts(db) == (3, 7, 2)


def test_seed_no_pisa_cambios_hechos_despues(engine: Engine) -> None:
    with Session(engine) as db:
        seed(db, "seed-pass-1")
        ana = db.scalar(select(User).where(User.email == "ana@example.com"))
        ana.jornada_diaria = Decimal("6.00")
        db.commit()

        seed(db, "otra-pass-2")
        db.refresh(ana)

        assert ana.jornada_diaria == Decimal("6.00")
        assert verify_password("seed-pass-1", ana.password_hash)
