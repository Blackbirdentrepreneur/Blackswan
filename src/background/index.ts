// Background service worker. Network traffic is limited to:
//   1. the verdict list and the blocklist (downloaded whole, daily),
//   2. the Pro licence check (stubbed: Pro is a local toggle for now),
//   3. auto-scan fetches of a site's own policy pages.
// It never receives typed text: content scripts only send counts, site names and policy links.
import { aiMatchPatterns } from "../content/ai-sites";
import { levelsOf, policySilentOnAi } from "../policy/analyze";
import { answers, hasConcern, siteName } from "../policy/summary";
import type { Message, TabState } from "../shared/messages";
import { lookupSite, siteOf } from "../shared/settings";
import { KEYS, get, getBlocklist, getSettings, getStats, getVerdictList, removeRetiredData, set, type PolicyAlert } from "../shared/storage";
import type { PageReport, Settings, SiteVerdict, VerdictList } from "../shared/types";
import { LIST_REFRESH_MINUTES } from "../shared/config";
import { autoScan, forgetAutoVerdict, getAutoVerdicts, isFresh, mergeRendered } from "./autoscan";
import { forgetAttempt, isReadingTab, needsTabRead, readingTabDone, readPoliciesInTabs } from "./policytab";
import { applyRules } from "./blocking";
import { ensureLists, refreshLists } from "./lists";
import { recordError } from "../shared/diagnostics";

self.addEventListener("error", (e) => void recordError("background", (e as ErrorEvent).error ?? (e as ErrorEvent).message));
self.addEventListener("unhandledrejection", (e) => void recordError("background", (e as PromiseRejectionEvent).reason));

// ------------------------------------------------------------ per-tab state (survives worker restarts)

async function tabState(tabId: number): Promise<TabState> {
  const r = await chrome.storage.session.get(`tab:${tabId}`);
  return (r[`tab:${tabId}`] as TabState) ?? {};
}

async function saveTabState(tabId: number, st: TabState): Promise<void> {
  await chrome.storage.session.set({ [`tab:${tabId}`]: st });
}

chrome.tabs.onRemoved.addListener((tabId) => void chrome.storage.session.remove(`tab:${tabId}`));

// ------------------------------------------------------------ verdicts

export async function verdictFor(site: string): Promise<SiteVerdict | undefined> {
  const list = await getVerdictList();
  const reviewed = list ? lookupSite(list.sites, site) : undefined;
  if (reviewed) return { ...reviewed, reviewed: true };
  return lookupSite(await getAutoVerdicts(), site);
}

async function updateBadge(tabId: number, st: TabState): Promise<void> {
  const blocked = st.report?.services.filter((s) => s.blocked).length ?? 0;
  const text = st.mismatch ? "!" : blocked ? String(blocked) : "";
  await chrome.action.setBadgeBackgroundColor({ tabId, color: st.mismatch ? "#B8860B" : "#943B1F" }).catch(() => {});
  await chrome.action.setBadgeText({ tabId, text }).catch(() => {});
  const levels = levelsOf(st.verdict);
  const title = ["Black Swan", blocked ? `${blocked} AI/recording service${blocked > 1 ? "s" : ""} blocked` : "", st.verdict && levels[0] !== "unknown" ? `Policy: ${levels[0].replace("_", " ")}` : ""]
    .filter(Boolean)
    .join(" · ");
  await chrome.action.setTitle({ tabId, title }).catch(() => {});
}

async function evaluateTab(tabId: number, st: TabState, settings: Settings, allowBar = true): Promise<TabState> {
  const chats = st.report?.services.filter((s) => s.category === "ai_chat") ?? [];
  let barShown = false;
  if (settings.policyVerdicts && chats.length && policySilentOnAi(st.verdict)) {
    st.mismatch = { services: chats.map((s) => s.name) };
    const site = st.report!.site;
    const shown = (await get<Record<string, boolean>>(KEYS.noticesShown)) ?? {};
    if (allowBar && settings.saysVsDoesNotice && !shown[site]) {
      shown[site] = true;
      barShown = true;
      await set(KEYS.noticesShown, shown);
      chrome.tabs.sendMessage(tabId, { type: "saysVsDoes", services: st.mismatch.services, blocked: chats.every((c) => c.blocked) }).catch(() => {});
    }
  } else delete st.mismatch;
  await saveTabState(tabId, st);
  await updateBadge(tabId, st);
  if (allowBar && !barShown && !st.scanning) await maybeShowBar(tabId, st, settings);
  return st;
}

/**
 * The page bar: once Black Swan has a verdict for the site, slide in the key answers.
 * By default only when the policy says it trains on or shares your data. Once per site,
 * and again only when the flagged clauses change.
 */
async function maybeShowBar(tabId: number, st: TabState, settings: Settings): Promise<void> {
  const v = st.verdict;
  const site = st.report?.site ?? v?.site;
  if (!v || !site || v.problem || !settings.policyVerdicts || settings.pageBar === "never") return;
  if (settings.pageBar === "concerns" && !hasConcern(v)) return;
  const muted = (await get<Record<string, boolean>>(KEYS.barMuted)) ?? {};
  if (muted[site]) return;
  const key = v.flags.map((f) => f.category + ":" + f.quote.length).join("|") || "none";
  const shown = (await get<Record<string, string>>(KEYS.barShown)) ?? {};
  if (shown[site] === key) return;
  shown[site] = key;
  await set(KEYS.barShown, shown);
  chrome.tabs.sendMessage(tabId, { type: "policyBar", site, name: siteName(v, site), chips: answers(v) }).catch(() => {});
}

// ------------------------------------------------------------ Pro: visited list + policy change alerts

async function recordVisit(site: string, settings: Settings): Promise<void> {
  if (!settings.pro || !settings.changeAlerts) return;
  const list = await getVerdictList();
  if (!list) return;
  const key = Object.keys(list.sites).find((k) => site === k || site.endsWith("." + k));
  if (!key) return;
  const visited = (await get<Record<string, string>>(KEYS.visited)) ?? {};
  if (!(key in visited)) {
    visited[key] = list.sites[key].changedAt ?? list.sites[key].checkedAt;
    await set(KEYS.visited, visited);
  }
}

export async function checkPolicyChanges(next: VerdictList): Promise<PolicyAlert[]> {
  const settings = await getSettings();
  if (!settings.pro || !settings.changeAlerts) return [];
  const visited = (await get<Record<string, string>>(KEYS.visited)) ?? {};
  const alerts = (await get<PolicyAlert[]>(KEYS.alerts)) ?? [];
  const fresh: PolicyAlert[] = [];
  for (const [site, seen] of Object.entries(visited)) {
    const v = next.sites[site];
    const changed = v?.changedAt;
    if (!v || !changed || changed <= seen) continue;
    fresh.push({ site, name: v.name, changedAt: changed, flags: v.flags.filter((f) => f.isNew), seen: false });
    visited[site] = changed;
  }
  if (fresh.length) {
    await set(KEYS.visited, visited);
    await set(KEYS.alerts, [...fresh, ...alerts].slice(0, 100));
    for (const a of fresh) {
      chrome.notifications
        .create(`policy:${a.site}:${a.changedAt}`, {
          type: "basic",
          iconUrl: chrome.runtime.getURL("icons/icon-128.png"),
          title: `${a.name ?? a.site} changed its policy`,
          message: a.flags.length ? `New AI clause: “${a.flags[0].quote.slice(0, 140)}”` : "Open Black Swan to see what changed.",
          priority: 1,
        })
        .catch(() => {});
    }
  }
  return fresh;
}

chrome.notifications?.onClicked.addListener((id) => {
  if (id.startsWith("policy:")) void chrome.tabs.create({ url: chrome.runtime.getURL("options.html#alerts") });
});

// ------------------------------------------------------------ licence (stub)

/**
 * Pro licence check. For now Pro is a local toggle in settings. When accounts exist this will call
 * the Black Swan licence endpoint with only a licence token (never anything typed) and cache the answer.
 */
async function checkLicence(): Promise<boolean> {
  return (await getSettings()).pro;
}

// ------------------------------------------------------------ Pro: extra AI sites get the guard too

async function syncExtraSites(settings: Settings): Promise<void> {
  const id = "ai-guard-extra";
  const known = new Set(aiMatchPatterns());
  const matches = settings.pro
    ? settings.extraAiSites.flatMap((s) => [`https://${s}/*`, `https://*.${s}/*`]).filter((m) => !known.has(m))
    : [];
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [id, id + "-bridge"] }).catch(() => []);
  if (existing.length) await chrome.scripting.unregisterContentScripts({ ids: existing.map((x) => x.id) }).catch(() => {});
  if (matches.length) {
    await chrome.scripting
      .registerContentScripts([
        { id: id + "-bridge", matches, js: ["content/picker-bridge.js"], runAt: "document_start", allFrames: false, persistAcrossSessions: true, world: "MAIN" },
        { id, matches, js: ["content/ai-guard.js"], runAt: "document_start", allFrames: false, persistAcrossSessions: true },
      ])
      .catch((e) => console.warn("[Black Swan] could not register extra AI sites", e));
  }
}

// ------------------------------------------------------------ stats (this device only)

async function countCatch(groups: string[]): Promise<void> {
  const stats = await getStats();
  const month = new Date().toISOString().slice(0, 7);
  const m = (stats.months[month] ??= {});
  for (const g of groups) m[g as keyof typeof m] = (m[g as keyof typeof m] ?? 0) + 1;
  // Keep 13 months.
  stats.months = Object.fromEntries(Object.entries(stats.months).sort().slice(-13));
  await set(KEYS.stats, stats);
}

// ------------------------------------------------------------ lifecycle

async function refreshAll(): Promise<void> {
  const { next } = await refreshLists();
  const settings = await getSettings();
  await applyRules(await getBlocklist(), settings);
  if (next) await checkPolicyChanges(next);
  await checkLicence();
}

async function setup(): Promise<void> {
  await ensureLists();
  const settings = await getSettings();
  await set(KEYS.settings, settings); // writes defaults on first run
  await applyRules(await getBlocklist(), settings);
  await syncExtraSites(settings);
  chrome.alarms.create("refresh-lists", { periodInMinutes: LIST_REFRESH_MINUTES, delayInMinutes: 1 });
}

chrome.runtime.onInstalled.addListener((details) => {
  // Protected manuscripts were removed in 0.3.0: delete their names and hashes from earlier installs.
  if (details.reason === "update") void removeRetiredData();
  void setup().then(() => refreshAll());
  if (details.reason === "install") void chrome.tabs.create({ url: chrome.runtime.getURL("options.html#welcome") });
});
chrome.runtime.onStartup.addListener(() => void setup());
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === "refresh-lists") void refreshAll();
});

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== "local") return;
  if (KEYS.settings in changes || KEYS.blocklist in changes) {
    const settings = await getSettings();
    await applyRules(await getBlocklist(), settings);
    if (KEYS.settings in changes) await syncExtraSites(settings);
  }
});

// ------------------------------------------------------------ backup: read the policy in a background tab

async function readInTab(site: string, originTabId: number, verdict: SiteVerdict): Promise<void> {
  const st0 = await tabState(originTabId);
  await saveTabState(originTabId, { ...st0, scanning: true });
  const ok = await readPoliciesInTabs(site, originTabId, verdict).catch(() => false);
  const settings = await getSettings();
  const st = await tabState(originTabId);
  st.scanning = false;
  st.verdict = await verdictFor(site);
  await evaluateTab(originTabId, st, settings);
}

// ------------------------------------------------------------ messages

async function handle(msg: Message, sender: chrome.runtime.MessageSender): Promise<unknown> {
  const tabId = sender.tab?.id;
  switch (msg.type) {
    case "caught":
      await countCatch(msg.groups);
      return true;

    case "pageReport": {
      if (tabId === undefined || sender.frameId !== 0) return false;
      if (isReadingTab(tabId)) return false; // a tab Black Swan opened to read a policy
      const settings = await getSettings();
      const report: PageReport = { ...msg.report, site: siteOf(sender.tab?.url ?? msg.report.site) };
      const st = await tabState(tabId);
      st.report = report;
      if (settings.policyVerdicts) st.verdict = await verdictFor(report.site);
      await recordVisit(report.site, settings);
      await evaluateTab(tabId, st, settings);
      return true;
    }

    case "policyLinks": {
      if (tabId === undefined || sender.frameId !== 0 || isReadingTab(tabId)) return false;
      const settings = await getSettings();
      if (!settings.policyVerdicts) return false;
      const site = siteOf(sender.tab?.url ?? msg.site);
      const list = await getVerdictList();
      if (list && lookupSite(list.sites, site)) return true; // reviewed list wins
      const cached = lookupSite(await getAutoVerdicts(), site);
      let verdict = cached;
      if (!isFresh(cached) && settings.autoScan) {
        const st = await tabState(tabId);
        await saveTabState(tabId, { ...st, scanning: true });
        verdict = await autoScan(site, msg.links);
      }
      const st = await tabState(tabId);
      st.scanning = false;
      st.verdict = verdict;
      await evaluateTab(tabId, st, settings);
      // Backup: the policy couldn't be read in the background, so read it in a background tab.
      if (settings.autoScan && settings.openPolicyTabs && needsTabRead(verdict)) void readInTab(site, tabId, verdict!);
      return true;
    }

    case "getTabState": {
      // Re-read the verdict: it may have been filled in since (e.g. from a rendered policy page).
      const st = await tabState(msg.tabId);
      if (st.report && !st.scanning) {
        const settings = await getSettings();
        if (settings.policyVerdicts) st.verdict = await verdictFor(st.report.site);
        return evaluateTab(msg.tabId, st, settings, false);
      }
      return st;
    }

    case "renderedPolicy": {
      if (tabId === undefined || sender.frameId !== 0) return false;
      const settings = await getSettings();
      if (!settings.policyVerdicts || !settings.autoScan) return false;
      const site = siteOf(sender.tab?.url ?? msg.site);
      const list = await getVerdictList();
      if (list && lookupSite(list.sites, site)) return true; // reviewed list wins
      // Only accept clauses from the page the tab is actually on.
      if ((sender.tab?.url ?? "").split("#")[0] !== msg.url) return false;
      await mergeRendered(site, msg);
      if (isReadingTab(tabId)) {
        readingTabDone(tabId, msg.textLength >= 400);
        return true;
      }
      const st = await tabState(tabId);
      st.verdict = await verdictFor(site);
      await evaluateTab(tabId, st, settings);
      return true;
    }

    case "getVerdict":
      return verdictFor(msg.site);

    case "rescan": {
      await forgetAutoVerdict(msg.site);
      await forgetAttempt(msg.site);
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tabs[0]?.id !== undefined) chrome.tabs.sendMessage(tabs[0].id, { type: "rescanPolicyLinks" }).catch(() => {});
      return true;
    }

    case "openDetails": {
      // The page bar's Details button: open the toolbar popup if Chrome allows it, else the same view in a small window.
      if (tabId === undefined) return false;
      try {
        await chrome.action.openPopup({ windowId: sender.tab?.windowId });
        return true;
      } catch {
        await chrome.windows.create({ url: chrome.runtime.getURL(`popup.html?tabId=${tabId}`), type: "popup", width: 416, height: 640, focused: true });
        return true;
      }
    }

    case "muteBar": {
      const muted = (await get<Record<string, boolean>>(KEYS.barMuted)) ?? {};
      muted[msg.site] = true;
      await set(KEYS.barMuted, muted);
      return true;
    }

    case "reportError":
      await recordError(msg.where.slice(0, 40), msg.message);
      return true;

    case "listsRefresh":
      await refreshAll();
      return true;

    case "settingsChanged":
      return true;
  }
}

chrome.runtime.onMessage.addListener((msg: Message, sender, sendResponse) => {
  // Only this extension's own scripts and pages may talk to the worker.
  if (sender.id !== chrome.runtime.id) return false;
  handle(msg, sender).then(sendResponse, (e) => {
    console.warn("[Black Swan]", e);
    void recordError(`background:${(msg as Message)?.type ?? "?"}`, e);
    sendResponse(undefined);
  });
  return true;
});
