"""Apply ordered SQLite migrations to new and existing installations."""
import sqlite3
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path

from core.config import settings

MIGRATIONS = (
    (Path(__file__).parent / "schema_v1.sql").read_text().strip(),
)


@contextmanager
def connect(timeout: float = 5) -> Iterator[sqlite3.Connection]:
    path = Path(settings.history_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path, timeout=timeout)) as db, db:
        version = db.execute("PRAGMA user_version").fetchone()[0]
        if version > len(MIGRATIONS):
            raise sqlite3.DatabaseError("Application database requires a newer version")
        if version < len(MIGRATIONS):
            db.execute("BEGIN IMMEDIATE")
            version = db.execute("PRAGMA user_version").fetchone()[0]
            if version > len(MIGRATIONS):
                raise sqlite3.DatabaseError("Application database requires a newer version")
            for number, script in enumerate(MIGRATIONS[version:], start=version + 1):
                statement = ""
                for line in script.splitlines(keepends=True):
                    statement += line
                    if sqlite3.complete_statement(statement):
                        db.execute(statement)
                        statement = ""
                if statement.strip():
                    raise sqlite3.DatabaseError("Incomplete migration")
                db.execute(f"PRAGMA user_version = {number}")
            db.commit()
        yield db
