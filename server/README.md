# Black Swan list server

Builds the two files the extension downloads whole each day:

- `verdicts.json`: human-reviewed policy verdicts for the top 200–300 sites
- `blocklist.json`: AI chat and session-replay services (from `../data/blocklist.json`)

It reuses Sanity's crawler: `black_swan/fetch_page.py` and `black_swan/clean_page.py` are copies of
`sanity-query/agent_crawl/scripts/` (robots.txt, 3 s per domain, honest User-Agent, ETag / Last-Modified,
weekly full fetch, content hashing). The keyword rules are the same file the extension uses
(`../data/policy-rules.json`), so reviewed and auto-checked verdicts agree.

## Weekly routine

```sh
pip install -r requirements.txt
python3 crawl.py                    # fetch policies, flag clauses, queue new ones as pending
python3 review.py --list            # what's waiting
python3 review.py --reviewer Buddy  # approve / reject each flagged clause
python3 publish.py                  # write out/verdicts.json and out/blocklist.json
# upload out/*.json to the Cloudflare path in src/shared/config.ts (LIST_BASE_URL)
```

- A site is crawled only when `approved: true` in `sites.json`. New domains start as link-only, same as Sanity's crawler rules.
- A clause is published only after a person approves it, and only if its exact words still appear in the latest snapshot.
- A site with any clause still pending isn't published, so it can't show up as "No AI mention found" by mistake.
- When a policy changes, only the new clauses go back to pending. Earlier decisions are kept. New approved clauses are marked `isNew`, which drives members' policy change alerts.

`review/` (decisions, committed) is the record of what a person approved and when. `state/` (snapshots) and `out/` are not committed.

## Supabase

This version keeps its state in files, so anyone can rerun the pipeline from the open-source repo. To run it next to Sanity's monitor instead, the same steps map onto `monitored_pages` / `page_snapshots`-style tables (`blackswan_policy_pages`, `blackswan_policy_snapshots`, `blackswan_clauses`). Write that migration for Buddy to apply; don't push it.
