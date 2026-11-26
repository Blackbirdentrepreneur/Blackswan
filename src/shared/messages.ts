// Messages between content scripts, extension pages and the background worker.
// Content scripts never send typed text in any message: only counts, site names and policy links.
import type { DetectorGroup, PageReport, PolicyFlag, SiteVerdict } from "./types";

export type Message =
  | { type: "caught"; groups: DetectorGroup[] } // a catch happened: count it in local stats
  | { type: "pageReport"; report: PageReport } // page-watch: services seen on this tab
  | { type: "policyLinks"; site: string; links: string[] } // page-watch: footer policy links for auto-scan
  | { type: "getVerdict"; site: string }
  | { type: "getTabState"; tabId: number }
  | { type: "rescan"; site: string }
  // page-watch on a policy page: clauses flagged from the policy as drawn in the browser (public text, never typed text)
  | { type: "renderedPolicy"; site: string; url: string; title?: string; flags: PolicyFlag[]; textLength: number; english: boolean }
  | { type: "listsRefresh" }
  | { type: "reportError"; where: string; message: string } // for the diagnostic report; never page text
  | { type: "openDetails" } // page bar "Details"
  | { type: "muteBar"; site: string } // page bar "Don't show this for this site"
  | { type: "settingsChanged" };

export interface TabState {
  report?: PageReport;
  verdict?: SiteVerdict;
  scanning?: boolean;
  /** The site the swan was shown for in this tab, so it shows once per site you open, not on every page. */
  peek?: string;
  /** Says-vs-does: the policy doesn't mention AI but the page loads an AI chat widget. */
  mismatch?: { services: string[] };
}

export function send<T = unknown>(msg: Message): Promise<T> {
  return chrome.runtime.sendMessage(msg) as Promise<T>;
}
