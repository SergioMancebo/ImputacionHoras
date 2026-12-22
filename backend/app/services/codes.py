"""Códigos de capítulos y partidas: orden natural y texto para mostrar."""

import re


def code_key(codigo: str) -> list[tuple[int, int, str]]:
    """Clave de orden natural: "2" va antes que "10" y "101" antes que "1001"."""
    return [
        (0, int(part), "") if part.isdigit() else (1, 0, part)
        for part in re.findall(r"\d+|\D+", codigo)
    ]
