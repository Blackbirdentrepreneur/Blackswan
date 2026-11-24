// Where the background worker downloads Shield's lists. These are the only network requests
// Shield makes, apart from fetching a site's own policy pages for auto-scan.
// Static JSON on Cloudflare, published by server/publish.py. The domain is a placeholder until it's set up.
export const LIST_BASE_URL = "https://lists.sanityquery.com/shield/v1";

export const LIST_FILES = {
  verdicts: `${LIST_BASE_URL}/verdicts.json`,
  blocklist: `${LIST_BASE_URL}/blocklist.json`,
} as const;

export const LIST_REFRESH_MINUTES = 24 * 60;
export const AUTO_VERDICT_TTL_DAYS = 7;
export const MAX_POLICY_PAGES = 3;
export const MAX_POLICY_BYTES = 3_000_000;
