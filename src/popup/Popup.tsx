import { useEffect, useState } from "react";
import { siteForHost } from "../content/ai-sites";
import type { TabState } from "../shared/messages";
import { lookupSite, modeFor, siteOf } from "../shared/settings";
import { KEYS } from "../shared/storage";
import type { Mode, Stats } from "../shared/types";
import { Mark, MODE_OPTIONS, Segmented, Switch, useSettings, useStored } from "../ui/components";
import { LevelPills, VerdictDetails } from "../ui/Verdict";

function openOptions(hash = "") {
  void chrome.tabs.create({ url: chrome.runtime.getURL(`options.html${hash}`) });
  window.close();
}

export function Popup() {
  const [settings, update] = useSettings();
  const [tab, setTab] = useState<chrome.tabs.Tab | null>(null);
  const [state, setState] = useState<TabState>({});
  const stats = useStored<Stats>(KEYS.stats, { months: {} });

  useEffect(() => {
    // ?tabId= lets tests (and a pinned popup window) show a specific tab.
    const forced = Number(new URLSearchParams(location.search).get("tabId"));
    if (forced) void chrome.tabs.get(forced).then(setTab, () => setTab(null));
    else void chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => setTab(t ?? null));
  }, []);

  useEffect(() => {
    if (tab?.id === undefined) return;
    const load = () => chrome.runtime.sendMessage({ type: "getTabState", tabId: tab.id }).then((s: TabState) => setState(s ?? {}));
    void load();
    const onChange = (_: unknown, area: string) => area === "session" && void load();
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, [tab?.id]);

  if (!settings || !tab) return <div style={{ padding: 20 }} />;

  let url: URL | null = null;
  try {
    url = tab.url ? new URL(tab.url) : null;
  } catch {
    url = null;
  }
  const web = !!url && /^https?:$/.test(url.protocol);
  const site = url ? siteOf(url.hostname) : "";
  const ai = url ? siteForHost(url.hostname, url.pathname) ?? (settings.extraAiSites.some((s) => site === s || site.endsWith("." + s)) ? { name: site } : undefined) : undefined;
  const siteMode = lookupSite(settings.siteModes, site);
  const allowed = lookupSite(settings.allowedServices, site) ?? [];
  const month = new Date().toISOString().slice(0, 7);
  const caught = Object.values(stats.months[month] ?? {}).reduce((a, b) => a + (b ?? 0), 0);

  const setSiteMode = (m: Mode | "default") => {
    const next = { ...settings.siteModes };
    if (m === "default") delete next[site];
    else next[site] = m;
    void update({ siteModes: next });
  };

  const toggleAllow = (id: string, allow: boolean) => {
    const cur = new Set(settings.allowedServices[site] ?? []);
    if (allow) cur.add(id);
    else {
      cur.delete(id);
      cur.delete("*");
    }
    const next = { ...settings.allowedServices, [site]: [...cur] };
    if (!cur.size) delete next[site];
    void update({ allowedServices: next });
    if (tab.id !== undefined) setTimeout(() => void chrome.tabs.reload(tab.id!), 150);
  };

  const services = state.report?.services ?? [];

  return (
    <div style={{ width: 380, padding: 14 }} className="stack">
      <header className="row between">
        <div className="row" style={{ gap: 8 }}>
          <Mark />
          <h2 style={{ fontSize: 19 }}>Sanity Shield</h2>
          <span className={`pill ${settings.pro ? "pro" : ""}`}>{settings.pro ? "Pro" : "Free"}</span>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => openOptions()} aria-label="Settings">
          Settings
        </button>
      </header>

      {!web && <div className="card muted small">Shield works on websites. Open a site to see its report.</div>}

      {web && ai && (
        <section className="card tinted" aria-label="AI site protection">
          <div className="card-title">
            <h3>{ai.name} is protected</h3>
            <span className="pill rust">AI site</span>
          </div>
          <p className="small muted" style={{ marginBottom: 10 }}>
            Shield checks what you paste and send here, on this device. Nothing you type leaves it.
          </p>
          <div className="row between">
            <Segmented
              label="Mode on this site"
              value={(siteMode ?? "default") as Mode | "default"}
              options={[{ value: "default" as const, label: `Default (${settings.mode})` }, ...MODE_OPTIONS]}
              onChange={setSiteMode}
            />
          </div>
        </section>
      )}

      {web && state.mismatch && (
        <section className="card warn" role="status">
          <h3 style={{ marginBottom: 4 }}>Says one thing, does another</h3>
          <p className="small">
            This site's policy doesn't mention AI, but it loads {state.mismatch.services.join(" and ")}, an AI chat widget that can read what you
            type{services.filter((s) => s.category === "ai_chat").every((s) => s.blocked) ? ". Shield blocked it." : "."}
          </p>
        </section>
      )}

      {web && settings.policyVerdicts && (
        <section className="card" aria-label="Policy verdict">
          <div className="card-title">
            <h3>What {site} says about AI</h3>
          </div>
          {state.scanning ? (
            <p className="empty">Reading this site's policy…</p>
          ) : (
            <div className="stack" style={{ gap: 10 }}>
              {state.verdict && <LevelPills verdict={state.verdict} />}
              <VerdictDetails
                verdict={state.verdict}
                onRescan={() => {
                  setState({ ...state, scanning: true });
                  void chrome.runtime.sendMessage({ type: "rescan", site });
                }}
              />
            </div>
          )}
        </section>
      )}

      {web && (
        <section className="card" aria-label="What's watching you">
          <div className="card-title">
            <h3>What's watching you</h3>
            {settings.scriptBlocking ? <span className="pill olive">Blocking on</span> : <span className="pill">Blocking off</span>}
          </div>
          {services.length === 0 ? (
            <p className="empty">No known AI chat or session-recording scripts on this page.</p>
          ) : (
            <ul className="list">
              {services.map((s) => {
                const isAllowed = allowed.includes("*") || allowed.includes(s.id);
                return (
                  <li key={s.id}>
                    <div className="grow">
                      <div style={{ fontWeight: 600 }}>{s.name}</div>
                      <div className="small muted">
                        {s.category === "ai_chat" ? "AI chat widget: can read what you type in it" : "Session recording: can capture keystrokes before you submit"}
                      </div>
                    </div>
                    <div className="row" style={{ gap: 8 }}>
                      <span className="small muted">{isAllowed || !settings.scriptBlocking ? "Allowed" : "Blocked"}</span>
                      {settings.scriptBlocking && <Switch label={`Allow ${s.name} on ${site}`} checked={isAllowed} onChange={(v) => toggleAllow(s.id, v)} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {settings.scriptBlocking && services.length > 0 && <p className="small muted" style={{ marginTop: 8 }}>Switch one on to let it load on {site}. The page reloads.</p>}
        </section>
      )}

      <section className="row between small">
        {settings.pro ? (
          <span>
            This month Shield caught <strong>{caught}</strong> {caught === 1 ? "leak" : "leaks"}.
          </span>
        ) : (
          <span className="muted">Mode here: {modeFor(settings, site)} · Pro adds private words, alerts and unlimited manuscripts</span>
        )}
        <button className="btn btn-link" onClick={() => openOptions("#manuscripts")}>
          Manuscripts
        </button>
      </section>
    </div>
  );
}
