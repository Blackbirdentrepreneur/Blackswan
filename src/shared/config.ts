// Where the background worker downloads Black Swan's lists. These are the only network requests
// Black Swan makes, apart from fetching a site's own policy pages for auto-scan.
// Static JSON on Cloudflare, published by server/publish.py. The domain is a placeholder until it's set up.
export const LIST_BASE_URL = "https://lists.black-bird.cc/blackswan/v1";

export const LIST_FILES = {
  verdicts: `${LIST_BASE_URL}/verdicts.json`,
  blocklist: `${LIST_BASE_URL}/blocklist.json`,
} as const;

/**
 * Membership (the human-reviewed policy list and policy change alerts) is switched off for now: Black Swan
 * is entirely free. Turning it back on needs a payment service (and, on the Mac App Store, Apple's
 * In-App Purchase). While false, no membership page, prices, test switch or "Members" labels are shown,
 * and nothing is treated as a member, whatever is stored.
 */
export const MEMBERSHIP_ENABLED = false;

/** Membership prices, shown in settings when membership is on. Payments aren't wired up yet: see src/background/licence.ts. */
export const PRICE_YEARLY = "$12 a year";
export const PRICE_MONTHLY = "$1.49 a month";

export const LIST_REFRESH_MINUTES = 24 * 60;
export const AUTO_VERDICT_TTL_DAYS = 7;
export const MAX_POLICY_PAGES = 4;
export const MAX_POLICY_BYTES = 3_000_000;
