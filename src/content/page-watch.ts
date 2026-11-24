// Runs on every site (top frame only). Two jobs, neither of which touches what the user types:
//  1. Layer 2 report: which known AI chat and session-replay services this page loads.
//  2. Layer 3 auto-scan: find the page's own policy links (Privacy, Terms) for the background to check.
// No network requests here. The background worker does the policy fetches.
import { lookupSite, ownerDomain, siteOf } from "../shared/settings";
import { KEYS, getBlocklist, getSettings } from "../shared/storage";
import type { Blocklist, PageReport, Settings } from "../shared/types";
import { showNotice } from "./ui/overlay";

const site = siteOf(location.hostname);
let settings: Settings | null = null;
let blocklist: Blocklist | undefined;
const seenUrls = new Set<string>();
let lastSent = "";

function hostMatches(urlHost: string, domains: string[]): boolean {
  return domains.some((d) => urlHost === d || urlHost.endsWith("." + d));
}

function isAllowed(serviceId: string): boolean {
  const allowed = settings ? lookupSite(settings.allowedServices, site) : undefined;
  return !!allowed && (allowed.includes("*") || allowed.includes(serviceId));
}

function collectUrls(): void {
  document.querySelectorAll<HTMLScriptElement | HTMLIFrameElement>("script[src], iframe[src]").forEach((el) => seenUrls.add(el.src));
  document.querySelectorAll<HTMLLinkElement>("link[rel=preload][href], link[rel=modulepreload][href], link[rel=preconnect][href]").forEach((el) => seenUrls.add(el.href));
  for (const e of performance.getEntriesByType("resource") as PerformanceResourceTiming[]) seenUrls.add(e.name);
}

function buildReport(): PageReport {
  const services: PageReport["services"] = [];
  if (!blocklist) return { site, services };
  const hosts = new Set<string>();
  for (const u of seenUrls) {
    try {
      hosts.add(new URL(u, location.href).hostname.toLowerCase());
    } catch {
      /* ignore */
    }
  }
  for (const svc of blocklist.services) {
    // A service hosted on this same site (e.g. a company's own chat domain) isn't a third party.
    if (hostMatches(location.hostname, svc.domains)) continue;
    if ([...hosts].some((h) => hostMatches(h, svc.domains))) {
      services.push({ id: svc.id, name: svc.name, category: svc.category, blocked: !!settings?.scriptBlocking && !isAllowed(svc.id) });
    }
  }
  return { site, services };
}

let reportTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleReport(): void {
  clearTimeout(reportTimer);
  reportTimer = setTimeout(() => {
    collectUrls();
    const report = buildReport();
    const key = JSON.stringify(report);
    if (key === lastSent) return;
    lastSent = key;
    chrome.runtime.sendMessage({ type: "pageReport", report }).catch(() => {});
  }, 400);
}

// Policy links: words in the link text or URL, in English (v1 checks English policies only).
const POLICY_TEXT = /\b(privacy|terms|conditions|legal|data (?:policy|protection)|cookie policy|user agreement)\b/i;
const POLICY_HREF = /(privacy|terms|tos\b|legal|conditions|data-policy|user-agreement)/i;

function sameOwner(url: URL): boolean {
  return ownerDomain(url.hostname) === ownerDomain(site);
}

function findPolicyLinks(): string[] {
  const out = new Map<string, number>();
  const anchors = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")];
  anchors.forEach((a, i) => {
    let url: URL;
    try {
      url = new URL(a.href, location.href);
    } catch {
      return;
    }
    if (!/^https?:$/.test(url.protocol) || !sameOwner(url)) return;
    const text = (a.textContent ?? "").trim().slice(0, 80);
    if (!POLICY_TEXT.test(text) && !POLICY_HREF.test(url.pathname)) return;
    if (/cookie/i.test(text) && !/privacy/i.test(text)) return; // cookie banners' "settings" links
    url.hash = "";
    // Prefer links in footers (where policies live) and near the end of the page.
    const inFooter = a.closest("footer, [role=contentinfo], [class*=footer i], [id*=footer i]") ? 1000 : 0;
    const score = inFooter + i + (/privacy/i.test(text + url.pathname) ? 500 : 0) + (/terms/i.test(text + url.pathname) ? 400 : 0);
    out.set(url.href, Math.max(out.get(url.href) ?? 0, score));
  });
  return [...out.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([u]) => u);
}

function sendPolicyLinks(): void {
  if (!settings?.policyVerdicts || !settings.autoScan) return;
  chrome.runtime.sendMessage({ type: "policyLinks", site, links: findPolicyLinks() }).catch(() => {});
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "saysVsDoes") {
    showNotice(
      "Says one thing, does another",
      `${site}'s policy doesn't mention AI, but this page loads ${msg.services.join(" and ")}, an AI chat widget that can read what you type.` +
        (msg.blocked ? " Shield blocked it." : ""),
    );
  }
  if (msg?.type === "rescanPolicyLinks") sendPolicyLinks();
});

async function start(): Promise<void> {
  [settings, blocklist] = await Promise.all([getSettings(), getBlocklist()]);
  scheduleReport();
  new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.addedNodes) {
        if (n instanceof HTMLScriptElement || n instanceof HTMLIFrameElement || (n instanceof Element && n.querySelector("script[src], iframe[src]"))) {
          scheduleReport();
          return;
        }
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === "complete") setTimeout(sendPolicyLinks, 1500);
  else addEventListener("load", () => setTimeout(sendPolicyLinks, 1500), { once: true });
  // Late-loading widgets often arrive a few seconds after load.
  setTimeout(scheduleReport, 4000);
}

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== "local") return;
  if (KEYS.settings in changes || KEYS.blocklist in changes) {
    [settings, blocklist] = await Promise.all([getSettings(), getBlocklist()]);
    lastSent = "";
    scheduleReport();
  }
});

void start();
