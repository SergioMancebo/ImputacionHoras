"""Horas en las peticiones: Decimal en todo el camino, con «,» o «.» decimal."""

from decimal import Decimal
from typing import Annotated

from pydantic import BeforeValidator, Field


def decimal_comma(value: object) -> object:
    """«2,5» → «2.5». Lo que no sea un número lo rechaza después Decimal."""
    return value.strip().replace(",", ".") if isinstance(value, str) else value


# Enteros o cuartos de hora (,25 ,50 ,75), de 0,25 a 24.
Horas = Annotated[
    Decimal,
    BeforeValidator(decimal_comma),
    Field(
        ge=Decimal("0.25"),
        le=Decimal("24"),
        multiple_of=Decimal("0.25"),
        max_digits=4,
        decimal_places=2,
        allow_inf_nan=False,
    ),
]
# NUMERIC(6,2): de 0 a 9999.99 h, con dos decimales como mucho.
HorasEstimadas = Annotated[
    Decimal,
    BeforeValidator(decimal_comma),
    Field(ge=0, max_digits=6, decimal_places=2, allow_inf_nan=False),
]
