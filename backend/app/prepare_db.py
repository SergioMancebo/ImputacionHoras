"""Deja lista la BD de DATABASE_URL: la crea si falta y aplica las migraciones.

python -m app.prepare_db           # crear + migrar
python -m app.prepare_db --reset   # borrar y empezar de cero (solo *_test o *_e2e)
"""

import argparse

from app.config import get_settings
from app.db_admin import drop_database, ensure_database_exists, migrate


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reset", action="store_true", help="borrar la BD antes")
    args = parser.parse_args(argv)

    url = get_settings().database_url
    if args.reset:
        drop_database(url)
    ensure_database_exists(url)
    migrate(url)
    print("BD lista")


if __name__ == "__main__":
    main()
