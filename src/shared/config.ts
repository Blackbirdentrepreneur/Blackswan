// Where the background worker downloads Black Swan's lists. These are the only network requests
// Black Swan makes, apart from fetching a site's own policy pages for auto-scan.
// Static JSON on Cloudflare, published by server/publish.py. The domain is a placeholder until it's set up.
export const LIST_BASE_URL = "https://lists.sanityquery.com/blackswan/v1";

export const LIST_FILES = {
  verdicts: `${LIST_BASE_URL}/verdicts.json`,
  blocklist: `${LIST_BASE_URL}/blocklist.json`,
} as const;

/** Membership prices, shown in settings. Payments aren't wired up yet: see src/background/licence.ts. */
export const PRICE_YEARLY = "$12 a year";
export const PRICE_MONTHLY = "$1.49 a month";

export const LIST_REFRESH_MINUTES = 24 * 60;
export const AUTO_VERDICT_TTL_DAYS = 7;
export const MAX_POLICY_PAGES = 4;
export const MAX_POLICY_BYTES = 3_000_000;
