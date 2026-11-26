#!/usr/bin/env python3
"""Review flagged policy clauses before they are published.

Shows each pending clause with its category and source. For each one:
  a  approve (it will be shown to users, quoted exactly)
  r  reject (keyword false alarm; never shown)
  c  change category, then approve
  s  skip for now
  q  quit (decisions so far are saved)
  Enter  accept the suggested decision, when there is one

Suggestions: review/suggestions/<site>.json can hold a suggested decision per clause id
({"<id>": {"decision": "approve" | "reject", "category": "...", "why": "..."}}), e.g. drafted
by a helper reading the crawl. A person still makes every decision: nothing is approved unseen.

Usage:
    python3 review.py --reviewer Buddy
    python3 review.py --reviewer San --site grammarly.com
    python3 review.py --list          # just count what's pending
"""

import argparse
import os
import sys
import textwrap

import json

from black_swan.store import REVIEW, all_reviews, now, save_review

CATEGORIES = {
    "1": ("trains_ai", "Says it may train AI on your content"),
    "2": ("shares_ai", "Says it may share with AI companies"),
    "3": ("ai_features", "Uses AI features"),
    "4": ("opt_out", "Offers an AI opt-out"),
    "5": ("mentions_ai", "Mentions AI"),
}
LABEL = {k: v for k, v in CATEGORIES.values()}


def suggestions(site):
    p = REVIEW / "suggestions" / f"{site}.json"
    return json.loads(p.read_text()) if p.exists() else {}


def pending(review):
    return [c for c in review["clauses"] if c["status"] == "pending" and not c.get("gone")]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--reviewer", default=os.environ.get("SHIELD_REVIEWER"))
    ap.add_argument("--site")
    ap.add_argument("--list", action="store_true")
    args = ap.parse_args()
    reviews = [r for r in all_reviews() if not args.site or r["site"] == args.site]

    if args.list:
        for r in reviews:
            n = len(pending(r))
            if n:
                print(f"{r['site']}: {n} pending")
        print(f"Total pending: {sum(len(pending(r)) for r in reviews)}")
        return
    if not args.reviewer:
        sys.exit("Say who is reviewing: --reviewer NAME (or set SHIELD_REVIEWER).")

    for r in reviews:
        items = pending(r)
        if not items:
            continue
        print(f"\n=== {r.get('name', r['site'])} ({r['site']}): {len(items)} to review ===")
        hints = suggestions(r["site"])
        for c in items:
            print(f"\n[{LABEL[c['category']]}]  {c['url']}")
            print(textwrap.fill(f"“{c['quote']}”", 100, initial_indent="  ", subsequent_indent="  "))
            if c.get("link"):
                print(f"  link in clause: {c['link']}")
            hint = hints.get(c["id"])
            if hint:
                cat = f" as [{LABEL.get(hint.get('category', c['category']), hint.get('category'))}]" if hint["decision"] == "approve" else ""
                print(f"  Suggested: {hint['decision']}{cat}. {hint.get('why', '')}")
            while True:
                choice = input("  (a)pprove (r)eject (c)hange category (s)kip (q)uit" + (" [Enter: suggestion]" if hint else "") + " > ").strip().lower()
                if choice == "" and hint:
                    if hint["decision"] == "approve" and hint.get("category") in LABEL:
                        c["category"] = hint["category"]
                    choice = "a" if hint["decision"] == "approve" else "r"
                if choice in ("a", "r", "c", "s", "q"):
                    break
            if choice == "q":
                save_review(r["site"], r)
                return
            if choice == "s":
                continue
            if choice == "c":
                for k, (_, label) in CATEGORIES.items():
                    print(f"    {k}. {label}")
                pick = input("    category > ").strip()
                if pick not in CATEGORIES:
                    print("    skipped")
                    continue
                c["category"] = CATEGORIES[pick][0]
                choice = "a"
            c["status"] = "approved" if choice == "a" else "rejected"
            c["reviewedBy"] = args.reviewer
            c["reviewedAt"] = now()
            save_review(r["site"], r)
    print("\nNothing left to review.")


if __name__ == "__main__":
    main()
