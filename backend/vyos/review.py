"""Read hierarchical VyOS text without evaluating any configuration values."""
import re
import shlex
from difflib import unified_diff

from fastapi import HTTPException

SENSITIVE = re.compile(r"password|secret|key|token|community|passphrase|credential|"
                       r"authentication|private|certificate|psk|shared-secret|salt", re.I)
MASK = "••••••"


def masked(parts: list[str]) -> str:
    for i, part in enumerate(parts):
        if SENSITIVE.search(part):
            return " ".join(parts[:i] + [part.split("=")[0], MASK])
    return " ".join(parts)


def leaves(text: str) -> list[list[str]]:
    stack = [[]]
    starts = []
    rows = []
    comment = False
    for raw in text.splitlines():
        line = raw.strip()
        if line.startswith("/*"):
            comment = True
        if comment:
            comment = "*/" not in line
            continue
        if not line or line.startswith(("#", "//")):
            continue
        if line == "}":
            if len(stack) == 1:
                raise ValueError
            if starts.pop() == len(rows):
                rows.append(stack[-1])
            stack.pop()
        elif line.endswith("{"):
            name = shlex.split(line[:-1])
            if not name:
                raise ValueError
            starts.append(len(rows))
            stack.append(stack[-1] + name)
        elif len(stack) > 1:
            rows.append(stack[-1] + shlex.split(line))
        else:
            raise ValueError
    if len(stack) != 1 or not rows or comment:
        raise ValueError
    return rows


def validate_text(text: str) -> list[list[str]]:
    try:
        if "\x00" in text or "\ufffd" in text:
            raise ValueError
        return leaves(text)
    except ValueError:
        raise HTTPException(422, "Incomplete or unsupported configuration format.") from None


def display(text: str) -> str:
    return "\n".join(masked(row) for row in validate_text(text))


def compare(before: str, after: str) -> str:
    return "\n".join(unified_diff(display(before).splitlines(), display(after).splitlines(),
                                  "Before", "After", lineterm=""))


def changes(text: str, commands: list[dict]) -> list[dict]:
    rows = validate_text(text)
    result = []
    for command in commands:
        path = command["path"]
        existing = [row for row in rows if row[:len(path)] == path]
        delete = command["op"] == "delete"
        value = command.get("value")
        target = path + ([value] if value is not None else [])
        multiple = path[-1] in ("name-server", "listen-address", "address", "allowed-ips")
        after = [] if delete else [target]
        if delete and value is not None:
            after = [row for row in existing if row != target]
        if not delete and existing and (multiple or value is None):
            after = existing + ([] if target in existing or value is None else [target])
        kind = ("unchanged" if existing == after else "delete" if delete else
                "modify" if existing else "add")
        result.append({"kind": kind, "path": masked(path),
                       "before": [masked(row) for row in existing],
                       "after": [masked(row) for row in after]})
        rows = [row for row in rows if row[:len(path)] != path] + after
    return result


def validate(commands: list[dict], ssh: bool) -> None:
    if not 1 <= len(commands) <= 500:
        raise HTTPException(422, "Review between 1 and 500 commands at a time.")
    for i, cmd in enumerate(commands, 1):
        path, value = cmd.get("path"), cmd.get("value")
        if (cmd.get("op") not in ("set", "delete") or not path
                or any(not isinstance(p, str) or not re.fullmatch(r"[\w./:-]+", p) for p in path)
                or (value is not None and (not isinstance(value, str) or not value.strip()
                    or not value.isprintable() or (ssh and not re.fullmatch(r"[\w./:-]+", value))))):
            raise HTTPException(422, f"Change {i} is invalid or unsupported by this transport.")
        if path == ["system", "host-name"] and cmd["op"] == "set":
            if not re.fullmatch(r"[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?", value or ""):
                raise HTTPException(422, f"Change {i} has an invalid hostname.")
