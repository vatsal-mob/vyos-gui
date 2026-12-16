"""Rebuild the offline IEEE prefix index from Debian's ieee-data package."""
import csv
import gzip
import json
from pathlib import Path

prefixes = {}
for name in ("oui", "mam", "oui36"):
    path = Path("/usr/share/ieee-data") / f"{name}.csv"
    with path.open(encoding="utf-8-sig") as source:
        for row in csv.DictReader(source):
            prefixes[row["Assignment"]] = row["Organization Name"]
target = Path(__file__).resolve().parents[1] / "backend/core/vendors.json.gz"
content = json.dumps(prefixes, ensure_ascii=False, sort_keys=True).encode()
target.write_bytes(gzip.compress(content, mtime=0))
