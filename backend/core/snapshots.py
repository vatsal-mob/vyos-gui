"""Router-scoped, authenticated encrypted snapshots and short-lived proposals."""
import base64
import fcntl
import hashlib
import hmac
import json
import logging
import sqlite3
import time
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from core.config import settings
from core import notifications


def cipher(purpose: str) -> Fernet:
    key = hmac.digest(settings.secret_key.encode(), purpose.encode(), "sha256")
    return Fernet(base64.urlsafe_b64encode(key))


def seal(router: str, command: dict) -> str:
    return cipher("proposal").encrypt(json.dumps([router, command]).encode()).decode()


def unseal(router: str, token: str) -> dict:
    try:
        owner, command = json.loads(cipher("proposal").decrypt(token.encode(), ttl=28800))
        if owner == router:
            return command
    except InvalidToken:
        pass
    raise HTTPException(409, "Expired or mismatched change. Discard and stage it again.")


def revision(router: str, text: str, commands: list | None = None) -> str:
    data = json.dumps([router, text, commands], sort_keys=True).encode()
    return hmac.digest(settings.secret_key.encode(), data, "sha256").hex()


@contextmanager
def exclusive(router: str) -> Iterator[None]:
    path = Path(settings.history_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    suffix = hashlib.sha256(router.encode()).hexdigest()
    with path.with_name(path.name + "." + suffix + ".lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise HTTPException(409, "Router operation in progress. Review again.") from None
        yield


@contextmanager
def database() -> Iterator[sqlite3.Connection]:
    path = Path(settings.history_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("""CREATE TABLE IF NOT EXISTS snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT, router TEXT, created INTEGER,
            kind TEXT, operator TEXT, state TEXT, payload BLOB NOT NULL)""")
        db.execute("CREATE INDEX IF NOT EXISTS by_router ON snapshots(router,kind,id)")
        db.execute("""CREATE TABLE IF NOT EXISTS confirmations (
            router TEXT PRIMARY KEY, version INTEGER UNIQUE NOT NULL,
            deadline INTEGER NOT NULL, digest TEXT NOT NULL DEFAULT '')""")
        yield db


def record(router: str, text: str, kind: str, operator: str, note: str = "") -> int:
    if not text.strip():
        raise HTTPException(502, "Empty configuration. No changes applied.")
    payload = cipher("snapshot").encrypt(json.dumps([router, text, note]).encode())
    state = "pending" if kind in ("commit", "restore") else "captured"
    with database() as db:
        row = db.execute("INSERT INTO snapshots(router,created,kind,operator,state,payload) "
                         "VALUES (?,?,?,?,?,?)", (router, int(time.time()), kind, operator,
                                                 state, payload))
        version = row.lastrowid
        db.execute("""DELETE FROM snapshots WHERE id IN (
            SELECT id FROM snapshots WHERE router=? AND kind IN ('commit','restore')
            ORDER BY id DESC LIMIT -1 OFFSET 30)""", (router,))
        db.execute("""DELETE FROM snapshots WHERE id IN (
            SELECT id FROM snapshots WHERE router=? AND kind='scheduled'
            ORDER BY id DESC LIMIT -1 OFFSET 30)""", (router,))
    event(version, operator, state)
    return version


def event(version: int, operator: str, state: str) -> None:
    logging.getLogger("routers.snapshots").info(
        '{"event":"configuration_version","snapshot":%d,"operator":"%s","state":"%s"}',
        version, operator, state)

    if state not in {"captured", "pending", "applying", "confirming", "confirmed"}:
        try:
            with database() as db:
                row = db.execute("SELECT router FROM snapshots WHERE id=?", (version,)).fetchone()
            if row:
                notifications.configuration(row["router"], version, state)
        except Exception:
            logging.warning("Configuration notification could not be recorded")


def finish(version: int, operator: str, state: str) -> None:
    with database() as db:
        db.execute("UPDATE snapshots SET state=? WHERE id=?", (state, version))
    event(version, operator, state)


def decode(router: str, payload: bytes) -> tuple[str, str]:
    try:
        owner, text, note = json.loads(cipher("snapshot").decrypt(payload))
        if owner == router:
            return text, note
    except InvalidToken:
        pass
    raise HTTPException(409, "Snapshot cannot be decrypted with this installation key.")


def read(router: str, version: int) -> str:
    with database() as db:
        row = db.execute("SELECT payload FROM snapshots WHERE router=? AND id=?",
                         (router, version)).fetchone()
    if not row:
        raise HTTPException(404, "Snapshot not found")
    return decode(router, row["payload"])[0]


def history(router: str) -> list[dict]:
    with database() as db:
        rows = db.execute("SELECT * FROM snapshots WHERE router=? ORDER BY id DESC", (router,))
        result = []
        for row in rows:
            item = dict(row)
            payload = item.pop("payload")
            item.pop("router")
            try:
                item["note"] = decode(router, payload)[1]
            except HTTPException:
                item["state"] = "locked"
            result.append(item)
        return result


def due(router: str) -> bool:
    with database() as db:
        last = db.execute("SELECT max(created) FROM snapshots WHERE router=? AND kind='scheduled'",
                          (router,)).fetchone()[0]
    return not last or time.time() - last >= 86400
