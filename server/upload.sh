#!/bin/sh
# Upload the published lists to Cloudflare R2. Run after publish.py.
# One-time setup is in README.md ("Hosting the lists"). Needs Node (for npx) and `npx wrangler login`.
set -e
cd "$(dirname "$0")"
BUCKET="${BLACKSWAN_BUCKET:-blackswan-lists}"
PREFIX="blackswan/v1"
for f in verdicts.json blocklist.json; do
  [ -f "out/$f" ] || { echo "out/$f is missing: run python3 publish.py first"; exit 1; }
  npx wrangler r2 object put "$BUCKET/$PREFIX/$f" --file "out/$f" --remote \
    --content-type "application/json" --cache-control "public, max-age=3600"
done
echo "Uploaded. Check: curl -s https://\${BLACKSWAN_LISTS_HOST:-lists.sanityquery.com}/$PREFIX/blocklist.json | head -c 200"
