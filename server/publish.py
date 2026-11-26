#!/usr/bin/env python3
"""Build the files the extension downloads: out/verdicts.json and out/blocklist.json.

Rules, so the published list can be trusted:
  - Only approved clauses are published. A flag is never published without its exact quote.
  - Every quote must appear word for word in the latest snapshot of its policy page
    (the same quote check Sanity's populate_db/verify.py uses). A quote that doesn't is dropped and reported.
  - A site is published only when none of its clauses are still pending, so a half-reviewed
    site never shows up as "No AI mention found".
  - Only sites still approved in sites.json are published: one that stopped loading (Twitch) has
    nothing current to show.
  - A site with no AI clauses is published only if enough policy text was read to back
    "No AI mention found" (MIN_WORDS_FOR_NONE): a 234-word hub page of links doesn't.
  - isNew marks clauses first seen at the latest policy change (for Pro change alerts).

Upload out/ to the Cloudflare location in src/shared/config.ts (LIST_BASE_URL), e.g.
    npx wrangler r2 object put blackswan-lists/blackswan/v1/verdicts.json --file out/verdicts.json
    npx wrangler r2 object put blackswan-lists/blackswan/v1/blocklist.json --file out/blocklist.json

Usage:
    python3 publish.py
    python3 publish.py --no-verify    # skip the quote check (e.g. on a machine without state/)
"""

import argparse
import json
import re
import shutil
import sys

from black_swan import rules
from black_swan.store import OUT, all_reviews, load_sites, load_snapshot, now

ROOT_DATA = rules.ROOT / "data"


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


MIN_WORDS_FOR_NONE = 1000


def words_read(site: str, policies: list) -> int:
    total = 0
    for p in policies:
        snap = load_snapshot(site, p["url"])
        total += len(snap["text"].split()) if snap else 0
    return total


def build(verify=True):
    sites_cfg = {s["site"]: s for s in load_sites(only_approved=False)}
    out, skipped, dropped = {}, [], []
    for r in all_reviews():
        site = r["site"]
        if not sites_cfg.get(site, {}).get("approved"):
            skipped.append(f"{site}: not approved in sites.json")
            continue
        live = [c for c in r["clauses"] if not c.get("gone")]
        if any(c["status"] == "pending" for c in live):
            skipped.append(f"{site}: {sum(c['status'] == 'pending' for c in live)} clause(s) still pending")
            continue
        if "checkedAt" not in r:
            continue
        flags = []
        for c in live:
            if c["status"] != "approved" or not norm(c.get("quote", "")):
                continue
            if verify:
                snap = load_snapshot(site, c["url"])
                if not snap or norm(c["quote"]) not in rules.plain_text(snap):
                    dropped.append(f"{site}: quote not found on {c['url']}: “{c['quote'][:70]}…”")
                    continue
            flag = {"category": c["category"], "quote": c["quote"], "url": c["url"]}
            if c.get("link"):
                flag["link"] = c["link"]
            # New = arrived with a real policy change, not with the first crawl.
            if r.get("changedAt") and r.get("changedAt") != r.get("baselineAt") and c.get("firstSeen", "") >= r["changedAt"]:
                flag["isNew"] = True
            flags.append(flag)
        if not flags and verify and words_read(site, r.get("policies", [])) < MIN_WORDS_FOR_NONE:
            skipped.append(f"{site}: no AI clauses, but only {words_read(site, r.get('policies', []))} words of policy read: too little to say so")
            continue
        cfg = sites_cfg.get(site, {})
        opt_out = cfg.get("optOutUrl") or next((f["link"] for f in flags if f["category"] == "opt_out" and f.get("link")), None)
        entry = {
            "site": site,
            "name": r.get("name") or cfg.get("name", site),
            "reviewed": True,
            "checkedAt": r["checkedAt"],
            "policies": r.get("policies", []),
            "flags": flags,
        }
        if r.get("changedAt"):
            entry["changedAt"] = r["changedAt"]
        if opt_out:
            entry["optOutUrl"] = opt_out
        out[site] = entry
    return {"version": 1, "generatedAt": now(), "sites": out}, skipped, dropped


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--no-verify", action="store_true")
    args = ap.parse_args()
    verdicts, skipped, dropped = build(verify=not args.no_verify)
    OUT.mkdir(exist_ok=True)
    (OUT / "verdicts.json").write_text(json.dumps(verdicts, ensure_ascii=False, indent=1) + "\n")
    blocklist = json.loads((ROOT_DATA / "blocklist.json").read_text())
    blocklist["generatedAt"] = now()
    blocklist.pop("note", None)
    (OUT / "blocklist.json").write_text(json.dumps(blocklist, indent=1) + "\n")
    print(f"Published {len(verdicts['sites'])} site(s) to {OUT}/verdicts.json and the blocklist to {OUT}/blocklist.json")
    for s in skipped:
        print(f"  skipped {s}")
    for d in dropped:
        print(f"  DROPPED {d}", file=sys.stderr)


if __name__ == "__main__":
    main()
