#!/usr/bin/env python3
"""Crawl the reviewed sites' policies and queue flagged clauses for review.

Reuses Sanity's crawler pieces: fetch_page.fetch_conditional (robots.txt, 3 s per domain,
honest User-Agent, ETag / Last-Modified) and clean_page (chrome stripping, content hash).

For each approved site in sites.json and each of its policy URLs:
  304 or same hash -> unchanged; only checkedAt moves.
  new hash         -> save the snapshot, run the keyword rules (data/policy-rules.json),
                      and merge the flagged clauses into review/<site>.json:
                        - a clause seen before keeps its decision (approved / rejected)
                        - a new clause is 'pending' until someone reviews it
                        - a clause no longer in the policy is marked gone
                      changedAt is set when a policy that had a baseline changes.

Nothing is published here. Run review.py, then publish.py.

Usage:
    python3 crawl.py                 # every approved site
    python3 crawl.py --site grammarly.com
    python3 crawl.py --dry-run       # list what would be fetched
    python3 crawl.py --full          # ignore saved copies (after a crawler fix)
"""

import argparse
import sys
from datetime import datetime, timedelta, timezone

from black_swan import clean_page, fetch_page, rules
from black_swan.store import clause_id, load_review, load_sites, load_snapshot, now, save_review, save_snapshot

FULL_FETCH_EVERY = timedelta(days=7)  # same safety net as Sanity's monitor_fetch.py
CANDIDATES_PER_CATEGORY = 10  # reviewers see more candidates than auto-scan shows


def _parse(ts):
    return datetime.fromisoformat(ts) if ts else None


def crawl_site(site: dict, dry_run=False, full=False) -> dict:
    name = site["site"]
    review = load_review(name)
    review["name"] = site.get("name", name)
    stamp = now()
    changed_any, baseline_any, problems = False, False, []
    current = []  # flagged clauses across this site's pages, this run

    for pol in site.get("policies", []):
        url = pol["url"]
        snap = load_snapshot(name, url)
        full_due = full or not snap or not snap.get("last_full_fetch_at") or datetime.now(timezone.utc) - _parse(snap["last_full_fetch_at"]) >= FULL_FETCH_EVERY
        if dry_run:
            print(f"  would fetch ({'full' if full_due else 'conditional'}) {url}")
            continue
        res = fetch_page.fetch_conditional(url, None if full_due else snap.get("etag"), None if full_due else snap.get("last_modified"))
        if res.status == 304 and snap:
            page = {"text": snap["text"], "links": snap["links"], "lang": snap.get("lang", "")}
        elif res.status == 200 and res.body:
            page = rules.policy_text(res.body, url)
            digest = clean_page.content_hash(page["text"])
            if len(page["text"]) < 400:
                problems.append(f"{url}: very little text (page may be drawn by JavaScript)")
            if not snap:
                baseline_any = True
            elif snap.get("hash") != digest:
                changed_any = True
            save_snapshot(name, url, {
                "url": url, "fetched_at": stamp, "hash": digest, "etag": res.etag, "last_modified": res.last_modified,
                "last_full_fetch_at": stamp if full_due else snap.get("last_full_fetch_at"),
                "text": page["text"], "links": page["links"], "lang": page["lang"],
            })
        else:
            problems.append(f"{url}: {res.status or res.note}")
            if not snap:
                continue
            page = {"text": snap["text"], "links": snap["links"], "lang": snap.get("lang", "")}
        if page.get("lang") and not page["lang"].startswith("en"):
            problems.append(f"{url}: not in English ({page['lang']}); v1 checks English only")
            continue
        for f in rules.analyze(page, url, CANDIDATES_PER_CATEGORY):
            current.append(f)

    if dry_run:
        return {}

    by_id = {c["id"]: c for c in review["clauses"]}
    # A reviewer may have moved a clause to another category; it's still the same clause.
    by_quote = {(c["url"], c["quote"]): c for c in review["clauses"]}
    seen = set()
    for f in current:
        cid = clause_id(f["category"], f["quote"])
        known = by_id.get(cid) or by_quote.get((f["url"], f["quote"]))
        if known:
            cid = known["id"]
        seen.add(cid)
        if cid in by_id:
            c = by_id[cid]
            c.pop("gone", None)
            c["url"], c["link"] = f["url"], f.get("link")
        else:
            review["clauses"].append({"id": cid, **f, "status": "pending", "firstSeen": stamp})
    for c in review["clauses"]:
        if c["id"] not in seen:
            c["gone"] = True

    review["checkedAt"] = stamp
    review["policies"] = [{"kind": p["kind"], "url": p["url"]} for p in site.get("policies", [])]
    if changed_any:
        review["changedAt"] = stamp
    elif baseline_any and "changedAt" not in review:
        review["changedAt"] = stamp  # first time we saw this policy
    if baseline_any and "baselineAt" not in review:
        review["baselineAt"] = stamp
    review["problems"] = problems
    save_review(name, review)
    pending = sum(1 for c in review["clauses"] if c["status"] == "pending" and not c.get("gone"))
    return {"changed": changed_any, "pending": pending, "problems": problems}


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--site")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--full", action="store_true", help="fetch every page in full, ignoring saved copies")
    args = ap.parse_args()
    sites = load_sites()
    if args.site:
        sites = [s for s in sites if s["site"] == args.site]
        if not sites:
            sys.exit(f"{args.site} is not an approved site in sites.json")
    if not sites:
        sys.exit("No approved sites. Set approved: true in sites.json after checking each site's policy URLs.")
    for s in sites:
        print(f"{s['site']}")
        r = crawl_site(s, args.dry_run, args.full)
        if r:
            print(f"  {'CHANGED' if r['changed'] else 'unchanged'}; {r['pending']} clause(s) waiting for review")
            for p in r["problems"]:
                print(f"  ! {p}")


if __name__ == "__main__":
    main()
