#!/usr/bin/env python3
"""Check every policy address in sites.json before a site is approved for crawling.

Fetches each policy URL once (same polite fetcher as crawl.py: robots.txt, 3 s per domain, honest
User-Agent) and prints whether it loads and looks like a policy. Nothing is saved except, with
--approve, the approved flag in sites.json.

Usage:
    python3 check_sites.py                  # check every site
    python3 check_sites.py --site twitch.tv
    python3 check_sites.py --approve        # approve each site whose policies all load (and un-approve ones that stopped)
"""

import argparse
import json

from black_swan import fetch_page, rules
from black_swan.store import SITES


def check(url: str) -> tuple[bool, str]:
    res = fetch_page.fetch_conditional(url)
    if res.status != 200 or not res.body:
        return False, res.note or f"HTTP {res.status}"
    page = rules.policy_text(res.body, url)
    words = len(page["text"].split())
    letters = sum(ch.isalpha() or ch.isspace() for ch in page["text"])
    if page["text"] and letters / len(page["text"]) < 0.85:
        return False, "the page came back unreadable (scrambled characters)"
    if words < 150:
        return False, f"only {words} words: may need a browser to load, or the address moved"
    return True, f"{words} words"


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--site")
    ap.add_argument("--approve", action="store_true", help="set approved: true where every policy loads")
    args = ap.parse_args()
    data = json.loads(SITES.read_text())
    approved, needs_work = [], []
    for s in data["sites"]:
        if args.site and s["site"] != args.site:
            continue
        print(f"\n{s['name']} ({s['site']})")
        if not s.get("policies"):
            print("  ✗ no policy addresses yet: add them to sites.json")
            needs_work.append(s["site"])
            continue
        ok_all = True
        for p in s["policies"]:
            ok, note = check(p["url"])
            ok_all &= ok
            print(f"  {'✓' if ok else '✗'} {p['kind']:<10} {p['url']}  ({note})")
        if ok_all and args.approve:
            s["approved"] = True
            approved.append(s["site"])
        elif not ok_all:
            needs_work.append(s["site"])
            if args.approve and s.get("approved"):
                # It stopped loading: crawling it would keep stale clauses alive.
                s["approved"] = False
                print("  → no longer approved")
    if args.approve:
        SITES.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
        print(f"\nApproved for crawling: {len(approved)} site(s).")
    if needs_work:
        print("Fix these addresses in sites.json (or leave them unapproved): " + ", ".join(needs_work))


if __name__ == "__main__":
    main()
