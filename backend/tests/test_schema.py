"""Модели должны точно совпадать с таблицами из database/zabonlab.sql."""

import pytest
from sqlalchemy import inspect
from sqlalchemy.dialects import mysql

from app.db import engine
from app.models import Base


@pytest.mark.parametrize("table", sorted(Base.metadata.tables))
def test_model_matches_database(table: str) -> None:
    dialect = mysql.dialect()
    model = Base.metadata.tables[table]
    inspector = inspect(engine)

    def describe(type_: object) -> str:
        text = type_.compile(dialect=dialect)  # type: ignore[attr-defined]
        return text.split(" COLLATE")[0].split(" CHARACTER SET")[0].replace("BOOL", "TINYINT(1)")

    real = {c["name"]: (describe(c["type"]), c["nullable"]) for c in inspector.get_columns(table)}
    ours = {c.name: (describe(c.type), c.nullable) for c in model.columns}
    assert ours == real
    assert [c.name for c in model.primary_key] == inspector.get_pk_constraint(table)["constrained_columns"]
    real_fk = {
        (f["constrained_columns"][0], f["referred_table"], f["options"].get("ondelete"))
        for f in inspector.get_foreign_keys(table)
    }
    our_fk = {(f.parent.name, f.column.table.name, f.ondelete) for f in model.foreign_keys}
    assert our_fk == real_fk
