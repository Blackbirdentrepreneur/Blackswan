"""File storage for the list pipeline.

server/state/   page snapshots (cleaned policy text, hashes, ETags). Not committed: re-creatable by crawling.
server/review/  one JSON file per site with every flagged clause and its review decision. Committed, so
                anyone can see which clauses a human approved and when.
"""

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

SERVER = Path(__file__).resolve().parents[1]
STATE = SERVER / "state"
REVIEW = SERVER / "review"
OUT = SERVER / "out"
SITES = SERVER / "sites.json"


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def load_sites(only_approved=True):
    sites = json.loads(SITES.read_text())["sites"]
    return [s for s in sites if s.get("approved")] if only_approved else sites


def clause_id(category: str, quote: str) -> str:
    return hashlib.sha1(f"{category}|{quote}".encode()).hexdigest()[:16]


def _snap_path(site: str, url: str) -> Path:
    return STATE / "snapshots" / site / (hashlib.sha1(url.encode()).hexdigest()[:12] + ".json")


def load_snapshot(site: str, url: str):
    p = _snap_path(site, url)
    return json.loads(p.read_text()) if p.exists() else None


def save_snapshot(site: str, url: str, snap: dict) -> None:
    p = _snap_path(site, url)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(snap, ensure_ascii=False, indent=1))


def load_review(site: str) -> dict:
    p = REVIEW / f"{site}.json"
    return json.loads(p.read_text()) if p.exists() else {"site": site, "clauses": []}


def save_review(site: str, data: dict) -> None:
    REVIEW.mkdir(parents=True, exist_ok=True)
    (REVIEW / f"{site}.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def all_reviews():
    if not REVIEW.exists():
        return []
    return [json.loads(p.read_text()) for p in sorted(REVIEW.glob("*.json"))]
