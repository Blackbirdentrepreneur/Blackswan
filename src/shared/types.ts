// Shared types for every part of Sanity Shield.

export type Mode = "warn" | "block" | "redact";

export type DataType =
  | "email"
  | "phone"
  | "address"
  | "card"
  | "iban"
  | "api_key"
  | "secret"
  | "password"
  | "custom_word"
  | "manuscript";

/** Detector groups, as the user sees them in settings. */
export type DetectorGroup = "personal" | "financial" | "secrets" | "manuscripts" | "custom";

export const GROUP_OF: Record<DataType, DetectorGroup> = {
  email: "personal",
  phone: "personal",
  address: "personal",
  card: "financial",
  iban: "financial",
  api_key: "secrets",
  secret: "secrets",
  password: "secrets",
  custom_word: "custom",
  manuscript: "manuscripts",
};

export interface Finding {
  type: DataType;
  /** Character range in the scanned text. */
  start: number;
  end: number;
  value: string;
  /** "high" = format + checksum or known key prefix; "low" = heuristic (e.g. random-looking string). */
  confidence: "high" | "low";
  /** Extra detail shown to the user, e.g. "OpenAI key" or the manuscript name. */
  detail?: string;
}

export interface SiteRule {
  /** Data groups not checked on this site (Pro custom rule). */
  skipGroups?: DetectorGroup[];
  /** Turn Shield's typing checks off on this site entirely (Pro custom rule). */
  off?: boolean;
}

export interface Settings {
  mode: Mode;
  /** Per-site mode override (Free). Key: hostname without www. */
  siteModes: Record<string, Mode>;
  /** Custom per-site rules (Pro). */
  siteRules: Record<string, SiteRule>;
  /** Extra AI sites to protect besides the launch list (Pro custom rule). */
  extraAiSites: string[];
  groups: Record<DetectorGroup, boolean>;
  /** Flag random-looking strings that might be secrets (lower confidence). */
  entropyCheck: boolean;
  /** Manuscripts: what Redact removes. */
  manuscriptRedact: "whole" | "passages";
  /** Manuscripts default to warn/block. Only auto-redact them when the user turns this on. */
  manuscriptAutoRedact: boolean;
  /** Check files attached on AI sites (documents, spreadsheets, PDFs, text and code files). */
  checkUploads: boolean;
  customWords: string[];
  scriptBlocking: boolean;
  /** Script services the user allowed on a site. Key: site host; value: service ids, or ["*"] for all. */
  allowedServices: Record<string, string[]>;
  policyVerdicts: boolean;
  autoScan: boolean;
  /** Backup for policies that only appear in the browser: read them in a background tab for a few seconds. */
  openPolicyTabs: boolean;
  saysVsDoesNotice: boolean;
  changeAlerts: boolean;
  /** Pro is stubbed with a local toggle until licensing exists. */
  pro: boolean;
  /** Light, dark, or follow the system. */
  theme: "auto" | "light" | "dark";
  /** When the bar slides in after a policy check: only for sites that train on or share your data, always, or never. */
  pageBar: "concerns" | "always" | "never";
}

export interface ManuscriptRecord {
  id: string;
  name: string;
  createdAt: string;
  wordCount: number;
  chunkCount: number;
}

/** Policy verdict levels, most serious first. */
export type PolicyCategory = "trains_ai" | "shares_ai" | "ai_features" | "opt_out" | "mentions_ai";

export interface PolicyFlag {
  category: PolicyCategory;
  /** Exact clause from the policy. A flag is never shown without one. */
  quote: string;
  /** Policy page the quote came from. */
  url: string;
  /** Link found inside the clause (used for opt-out links). */
  link?: string;
  /** True when this clause appeared in the latest policy change. */
  isNew?: boolean;
}

export interface SiteVerdict {
  site: string;
  name?: string;
  reviewed: boolean;
  checkedAt: string;
  /** When the policy text last changed (reviewed list only). */
  changedAt?: string;
  policies: { kind: "privacy" | "terms" | "other"; url: string }[];
  flags: PolicyFlag[];
  optOutUrl?: string;
  /** Why no verdict could be made, if so. */
  problem?: "no_policy_found" | "not_english" | "js_only" | "fetch_failed";
}

export interface VerdictList {
  version: number;
  generatedAt: string;
  sites: Record<string, SiteVerdict>;
}

export type ServiceCategory = "ai_chat" | "session_replay";

export interface BlockedService {
  id: string;
  name: string;
  category: ServiceCategory;
  domains: string[];
}

export interface Blocklist {
  version: number;
  generatedAt: string;
  services: BlockedService[];
}

/** What the page-watch content script saw on one tab. */
export interface PageReport {
  site: string;
  services: { id: string; name: string; category: ServiceCategory; blocked: boolean }[];
}

export interface Stats {
  /** "YYYY-MM" -> counts per data group. Kept on this device only. */
  months: Record<string, Partial<Record<DetectorGroup, number>>>;
}
