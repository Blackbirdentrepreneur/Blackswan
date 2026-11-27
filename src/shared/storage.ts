// Thin wrappers over chrome.storage.local. Everything Black Swan keeps lives here, on this device.
import { withDefaults } from "./settings";
import type { Blocklist, Settings, SiteVerdict, Stats, VerdictList } from "./types";

export const KEYS = {
  settings: "settings",
  verdicts: "verdictList", // VerdictList (reviewed list, downloaded whole)
  blocklist: "blocklist", // Blocklist
  autoVerdicts: "autoVerdicts", // Record<site, SiteVerdict>
  visited: "visitedSites", // Record<site, string> site -> changedAt seen (Pro change alerts)
  alerts: "policyAlerts", // PolicyAlert[]
  stats: "stats",
  noticesShown: "noticesShown", // Record<site, true> says-vs-does notice shown once
  listsUpdatedAt: "listsUpdatedAt",
  barShown: "pageBarShown", // Record<site, signature of the verdict the bar was shown for>
  barMuted: "pageBarMuted", // Record<site, true>
  humanKey: "humanKey", // HumanKey: the Touch ID passkey's public key (Chrome)
} as const;

export interface PolicyAlert {
  site: string;
  name?: string;
  changedAt: string;
  flags: SiteVerdict["flags"];
  seen: boolean;
}

export async function get<T>(key: string): Promise<T | undefined> {
  const r = await chrome.storage.local.get(key);
  return r[key] as T | undefined;
}

export async function set(key: string, value: unknown): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}

export async function getSettings(): Promise<Settings> {
  return withDefaults(await get<Partial<Settings>>(KEYS.settings));
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  await set(KEYS.settings, next);
  return next;
}

export async function getVerdictList(): Promise<VerdictList | undefined> {
  return get<VerdictList>(KEYS.verdicts);
}

export async function getBlocklist(): Promise<Blocklist | undefined> {
  return get<Blocklist>(KEYS.blocklist);
}

export async function getStats(): Promise<Stats> {
  return (await get<Stats>(KEYS.stats)) ?? { months: {} };
}

/** Removes data kept by features taken out of Black Swan (protected manuscripts: names and passage hashes). */
export async function removeRetiredData(): Promise<void> {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((k) => k === "manuscripts" || k === "hashSalt" || k.startsWith("mshash:"));
  if (keys.length) await chrome.storage.local.remove(keys);
}
