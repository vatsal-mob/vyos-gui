"""One durable confirmation per router. VyOS owns the actual rollback timer."""
import time

from fastapi import HTTPException

from core import snapshots

MINUTES = 3
MARGIN = 15


def active(router: str) -> dict | None:
    with snapshots.database() as db:
        row = db.execute(
            "SELECT c.*,s.operator,s.state FROM confirmations c "
            "JOIN snapshots s ON s.id=c.version WHERE c.router=?", (router,)
        ).fetchone()
        return dict(row) if row else None


def require_idle(router: str) -> None:
    if active(router):
        raise HTTPException(409, "Resolve the outstanding timed change first.")


def reserve(router: str, version: int, operator: str) -> None:
    # Persist before sending the write, even when its acknowledgement may be lost.
    deadline = int(time.time()) + MINUTES * 60
    with snapshots.database() as db:
        db.execute("INSERT INTO confirmations(router,version,deadline) VALUES (?,?,?)",
                   (router, version, deadline))
        db.execute("UPDATE snapshots SET state='applying' WHERE id=?", (version,))
    snapshots.event(version, operator, "applying")


def transition(row: dict, state: str, *, finish: bool = False, digest: str = "") -> None:
    with snapshots.database() as db:
        if finish:
            db.execute("DELETE FROM confirmations WHERE version=?", (row["version"],))
        elif digest:
            db.execute("UPDATE confirmations SET digest=? WHERE version=?", (digest, row["version"]))
            row["digest"] = digest
        db.execute("UPDATE snapshots SET state=? WHERE id=?", (state, row["version"]))
    row["state"] = state
    snapshots.event(row["version"], row["operator"], state)


def status(row: dict) -> dict:
    return {"snapshot": row["version"], "state": row["state"],
            "remaining": max(0, row["deadline"] - int(time.time())),
            "margin": MARGIN}
