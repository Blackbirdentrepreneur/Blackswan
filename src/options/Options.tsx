import { useEffect, useRef, useState, type ReactNode } from "react";
import { AI_SITES } from "../content/ai-sites";
import { docxToText } from "../manuscript/docx";
import { addManuscript, ManuscriptLimitError, removeManuscript, renameManuscript } from "../manuscript/store";
import { FREE_MANUSCRIPT_LIMIT, siteOf } from "../shared/settings";
import { KEYS, set, type PolicyAlert } from "../shared/storage";
import type { DetectorGroup, ManuscriptRecord, Mode, Settings, Stats } from "../shared/types";
import { formatDate, Mark, MODE_HELP, MODE_OPTIONS, Segmented, Setting, Switch, useSettings, useStored, useTheme } from "../ui/components";
import { VerdictDetails } from "../ui/Verdict";
import { buildDiagnosticReport } from "../shared/diagnostics";

type Section = "welcome" | "protection" | "manuscripts" | "words" | "sites" | "blocking" | "policies" | "alerts" | "appearance" | "plan" | "privacy";

const NAV: { id: Section; label: string; pro?: boolean }[] = [
  { id: "protection", label: "Protection" },
  { id: "manuscripts", label: "Manuscripts" },
  { id: "words", label: "Private words", pro: true },
  { id: "sites", label: "Site rules" },
  { id: "blocking", label: "Hidden AI scripts" },
  { id: "policies", label: "Policy verdicts" },
  { id: "alerts", label: "Policy alerts", pro: true },
  { id: "appearance", label: "Appearance" },
  { id: "plan", label: "Plan" },
  { id: "privacy", label: "Privacy" },
];

function useHash(): [Section, (s: Section) => void] {
  const read = () => (location.hash.slice(1) || "protection") as Section;
  const [s, setS] = useState<Section>(read());
  useEffect(() => {
    const on = () => setS(read());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return [s, (next) => (location.hash = next)];
}

function Page({ title, intro, children, kicker = "Settings" }: { title: string; intro?: ReactNode; children: ReactNode; kicker?: string }) {
  return (
    <div className="stack" style={{ gap: 18 }}>
      <div>
        <div className="kicker" style={{ marginBottom: 6 }}>{kicker}</div>
        <h1 style={{ fontSize: 34 }}>{title}</h1>
        {intro && <p className="muted" style={{ marginTop: 6, maxWidth: 620 }}>{intro}</p>}
      </div>
      {children}
    </div>
  );
}

function ProGate({ settings, children, text }: { settings: Settings; children: ReactNode; text?: string }) {
  if (settings.pro) return <>{children}</>;
  return (
    <div className="card tinted row between">
      <p className="small">{text ?? "This is a Shield Pro feature."} Sanity Pro includes Shield Pro.</p>
      <a className="btn btn-primary btn-sm" href="#plan">
        See plans
      </a>
    </div>
  );
}

// ---------------------------------------------------------------- sections

function Welcome() {
  return (
    <Page kicker="Welcome" title="Welcome to Sanity Shield" intro="Shield stops what you type from reaching AI without your say-so.">
      <div className="card hdr stack" style={{ border: 0, padding: 22 }}>
        <p>
          <strong>On AI chat sites</strong> it warns before personal data, card numbers, passwords, API keys or your manuscript are pasted or sent.
        </p>
        <p>
          <strong>On every other site</strong> it blocks known AI chat widgets and session recorders, and shows you what each site's policy says
          about AI, quoting the exact clause.
        </p>
        <p>
          <strong>Nothing you type ever leaves this device.</strong> Every check runs here. The code is open source so anyone can confirm it.
        </p>
        <div className="row">
          <a className="btn btn-primary" href="#manuscripts">
            Protect a manuscript
          </a>
          <a className="btn btn-outline" href="#protection">
            Choose how Shield responds
          </a>
        </div>
      </div>
    </Page>
  );
}

function Protection({ s, update }: { s: Settings; update: (p: Partial<Settings>) => Promise<void> }) {
  const group = (g: DetectorGroup, v: boolean) => update({ groups: { ...s.groups, [g]: v } });
  return (
    <Page title="Protection" intro={`Shield watches these AI sites: ${AI_SITES.map((a) => a.name).join(", ")}.`}>
      <section className="card stack">
        <h2>When Shield finds something</h2>
        <Segmented label="Default mode" value={s.mode} options={MODE_OPTIONS} onChange={(m) => update({ mode: m })} />
        <p className="small muted">{MODE_HELP[s.mode]}</p>
      </section>
      <section className="card">
        <h2 style={{ marginBottom: 10 }}>What Shield looks for</h2>
        <Setting label="Personal data" help="Email addresses, phone numbers and postal addresses.">
          <Switch label="Personal data" checked={s.groups.personal} onChange={(v) => group("personal", v)} />
        </Setting>
        <Setting label="Financial data" help="Card numbers (checked with the Luhn checksum) and IBANs (checked with mod-97).">
          <Switch label="Financial data" checked={s.groups.financial} onChange={(v) => group("financial", v)} />
        </Setting>
        <Setting label="Passwords and API keys" help="Known key formats such as OpenAI, AWS, GitHub and Stripe, plus passwords after a label like “password:”.">
          <Switch label="Passwords and API keys" checked={s.groups.secrets} onChange={(v) => group("secrets", v)} />
        </Setting>
        <Setting label="Random-looking strings" help="Also flag long random strings that might be secrets. These show as “maybe”, because commit hashes and IDs can look the same.">
          <Switch label="Random-looking strings" checked={s.entropyCheck} disabled={!s.groups.secrets} onChange={(v) => update({ entropyCheck: v })} />
        </Setting>
        <Setting
          label="Files you upload"
          help="Documents, spreadsheets, slides, PDFs, text and code files you attach on an AI site are read on this device and checked for everything above before the site gets them. Images and scanned PDFs can't be read."
        >
          <Switch label="Files you upload" checked={s.checkUploads} onChange={(v) => update({ checkUploads: v })} />
        </Setting>
        <Setting label="Manuscript text" help="Passages from manuscripts you've registered.">
          <Switch label="Manuscript text" checked={s.groups.manuscripts} onChange={(v) => group("manuscripts", v)} />
        </Setting>
      </section>
      <section className="card">
        <h2 style={{ marginBottom: 10 }}>Manuscript catches</h2>
        <Setting label="What Redact removes" help="The whole excerpt, or only the passages that match your manuscript.">
          <Segmented
            label="Manuscript redaction"
            value={s.manuscriptRedact}
            options={[
              { value: "whole", label: "Whole excerpt" },
              { value: "passages", label: "Matching passages" },
            ]}
            onChange={(v) => update({ manuscriptRedact: v })}
          />
        </Setting>
        <Setting label="Redact manuscripts without asking" help="Off by default: manuscript catches warn (or block) even in Redact mode, so you always decide.">
          <Switch label="Redact manuscripts without asking" checked={s.manuscriptAutoRedact} onChange={(v) => update({ manuscriptAutoRedact: v })} />
        </Setting>
      </section>
    </Page>
  );
}

function Manuscripts({ s }: { s: Settings }) {
  const list = useStored<ManuscriptRecord[]>(KEYS.manuscripts, []);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const atLimit = !s.pro && list.length >= FREE_MANUSCRIPT_LIMIT;

  const onFile = async (f: File) => {
    setError("");
    try {
      const t = f.name.toLowerCase().endsWith(".docx") ? await docxToText(await f.arrayBuffer()) : await f.text();
      setText(t);
      setFileName(f.name);
      if (!name) setName(f.name.replace(/\.(docx|txt)$/i, ""));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const save = async () => {
    setError("");
    setProgress(0);
    try {
      await addManuscript(name, text, (done, total) => setProgress(total ? done / total : 1));
      // The text is dropped here: only the fingerprints were stored.
      setText("");
      setName("");
      setFileName("");
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      setError(e instanceof ManuscriptLimitError ? e.message : (e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <Page
      title="Manuscripts"
      intro="Register a manuscript once, and Shield flags you when you paste chunks of it into an AI site. Shield stores fingerprints of the text (hashes of every 8-word passage), never the text itself."
    >
      <section className="card stack">
        <h2>Add a manuscript</h2>
        {atLimit ? (
          <ProGate settings={s} text="Shield Free protects 1 manuscript. Shield Pro protects as many as you like.">{null}</ProGate>
        ) : (
          <>
            <input type="text" placeholder="Title, e.g. Luminary" value={name} onChange={(e) => setName(e.target.value)} aria-label="Manuscript title" />
            <textarea
              placeholder="Paste the full text here, or upload a .docx or .txt file below."
              value={fileName ? `${fileName}: ${words.toLocaleString()} words loaded` : text}
              readOnly={!!fileName}
              onChange={(e) => setText(e.target.value)}
              aria-label="Manuscript text"
            />
            <div className="row between wrap">
              <div className="row">
                <input ref={fileRef} type="file" accept=".docx,.txt,text/plain" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} />
                {fileName && (
                  <button className="btn btn-link small" onClick={() => { setFileName(""); setText(""); if (fileRef.current) fileRef.current.value = ""; }}>
                    Clear
                  </button>
                )}
              </div>
              <button className="btn btn-primary" disabled={words < 8 || progress !== null} onClick={() => void save()}>
                {progress !== null ? "Fingerprinting…" : "Protect this manuscript"}
              </button>
            </div>
            {progress !== null && (
              <div className="progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                <div style={{ width: `${progress * 100}%` }} />
              </div>
            )}
            {error && <p className="small" style={{ color: "var(--red-ink)", fontWeight: 800 }}>{error}</p>}
            <p className="small muted">All processing happens on this device. The text is discarded as soon as the fingerprints are made.</p>
          </>
        )}
      </section>

      <section className="card stack">
        <div className="row between">
          <h2>Protected</h2>
          <span className="small muted">{s.pro ? "Unlimited on Pro" : `${Math.min(list.length, FREE_MANUSCRIPT_LIMIT)} of ${FREE_MANUSCRIPT_LIMIT} on Free`}</span>
        </div>
        {list.length === 0 ? (
          <p className="empty">No manuscripts yet.</p>
        ) : (
          <ul className="list">
            {list.map((m, i) => (
              <li key={m.id}>
                <div className="grow">
                  <input
                    type="text"
                    defaultValue={m.name}
                    aria-label="Manuscript title"
                    onBlur={(e) => e.target.value !== m.name && void renameManuscript(m.id, e.target.value)}
                    style={{ background: "transparent", border: 0, padding: 0, fontWeight: 600 }}
                  />
                  <div className="small muted">
                    {m.wordCount.toLocaleString()} words · added {formatDate(m.createdAt)}
                    {!s.pro && i >= FREE_MANUSCRIPT_LIMIT && " · paused on Free"}
                  </div>
                </div>
                <button className="btn btn-ghost btn-sm btn-danger" onClick={() => confirm(`Stop protecting “${m.name}”? Its fingerprints will be deleted.`) && void removeManuscript(m.id)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="small muted">
        Limits: a reworded passage won't match, and short quotes under about 8 words won't match. Shield needs 3 or more matching passages to flag a
        paste. Hashes can't be turned back into the book.
      </p>
    </Page>
  );
}

function Words({ s, update }: { s: Settings; update: (p: Partial<Settings>) => Promise<void> }) {
  const [draft, setDraft] = useState(s.customWords.join("\n"));
  return (
    <Page title="Private words" intro="Character names, unpublished titles, invented places: anything you'd rather not hand to an AI.">
      <ProGate settings={s}>
        <section className="card stack">
          <Setting label="Check for private words">
            <Switch label="Check for private words" checked={s.groups.custom} onChange={(v) => update({ groups: { ...s.groups, custom: v } })} />
          </Setting>
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={"One per line\nMara Quill\nCorran Point"} aria-label="Private words" />
          <div className="row between">
            <span className="small muted">Matches whole words, ignoring case. Stored only on this device.</span>
            <button className="btn btn-primary" onClick={() => void update({ customWords: [...new Set(draft.split("\n").map((w) => w.trim()).filter(Boolean))] })}>
              Save words
            </button>
          </div>
        </section>
      </ProGate>
    </Page>
  );
}

function Sites({ s, update }: { s: Settings; update: (p: Partial<Settings>) => Promise<void> }) {
  const [host, setHost] = useState("");
  const [mode, setMode] = useState<Mode>("block");
  const [extra, setExtra] = useState("");
  const groups: { id: DetectorGroup; label: string }[] = [
    { id: "personal", label: "Personal" },
    { id: "financial", label: "Financial" },
    { id: "secrets", label: "Keys" },
    { id: "manuscripts", label: "Manuscripts" },
    { id: "custom", label: "Words" },
  ];
  const ruleSites = [...new Set([...Object.keys(s.siteRules), ...Object.keys(s.siteModes)])].sort();
  const toggleSkip = (site: string, g: DetectorGroup) => {
    const r = s.siteRules[site] ?? {};
    const skip = new Set(r.skipGroups ?? []);
    skip.has(g) ? skip.delete(g) : skip.add(g);
    void update({ siteRules: { ...s.siteRules, [site]: { ...r, skipGroups: [...skip] } } });
  };
  return (
    <Page title="Site rules" intro="Use a different mode on one site, and (on Pro) choose exactly what Shield checks there.">
      <section className="card stack">
        <h2>Mode per site</h2>
        <div className="row wrap">
          <input type="text" placeholder="chatgpt.com" value={host} onChange={(e) => setHost(e.target.value)} style={{ maxWidth: 220 }} aria-label="Site" />
          <Segmented label="Mode" value={mode} options={MODE_OPTIONS} onChange={setMode} />
          <button className="btn btn-outline" disabled={!host.trim()} onClick={() => { void update({ siteModes: { ...s.siteModes, [siteOf(host.trim())]: mode } }); setHost(""); }}>
            Add
          </button>
        </div>
        {ruleSites.length === 0 ? (
          <p className="empty">No site rules yet. Every site uses your default mode ({s.mode}).</p>
        ) : (
          <ul className="list">
            {ruleSites.map((site) => (
              <li key={site} style={{ display: "block" }}>
                <div className="row between">
                  <strong>{site}</strong>
                  <div className="row">
                    <Segmented
                      label={`Mode on ${site}`}
                      value={(s.siteModes[site] ?? "default") as Mode | "default"}
                      options={[{ value: "default" as const, label: "Default" }, ...MODE_OPTIONS]}
                      onChange={(m) => {
                        const next = { ...s.siteModes };
                        if (m === "default") delete next[site];
                        else next[site] = m;
                        void update({ siteModes: next });
                      }}
                    />
                    <button
                      className="btn btn-ghost btn-sm"
                      aria-label={`Remove rules for ${site}`}
                      onClick={() => {
                        const m = { ...s.siteModes };
                        const r = { ...s.siteRules };
                        delete m[site];
                        delete r[site];
                        void update({ siteModes: m, siteRules: r });
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
                {s.pro && (
                  <div className="row wrap small" style={{ marginTop: 8, gap: 12 }}>
                    <span className="muted">Check:</span>
                    {groups.map((g) => (
                      <label key={g.id} className="row" style={{ gap: 4 }}>
                        <input type="checkbox" checked={!(s.siteRules[site]?.skipGroups ?? []).includes(g.id)} onChange={() => toggleSkip(site, g.id)} />
                        {g.label}
                      </label>
                    ))}
                    <label className="row" style={{ gap: 4 }}>
                      <input
                        type="checkbox"
                        checked={!!s.siteRules[site]?.off}
                        onChange={(e) => void update({ siteRules: { ...s.siteRules, [site]: { ...(s.siteRules[site] ?? {}), off: e.target.checked } } })}
                      />
                      Turn Shield off here
                    </label>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="card stack">
        <div className="row between">
          <h2>Protect another AI site</h2>
          <span className="pill pro">Pro</span>
        </div>
        <ProGate settings={s}>
          <div className="row">
            <input type="text" placeholder="chat.mistral.ai" value={extra} onChange={(e) => setExtra(e.target.value)} aria-label="AI site" />
            <button className="btn btn-outline" disabled={!extra.trim()} onClick={() => { void update({ extraAiSites: [...new Set([...s.extraAiSites, siteOf(extra.trim())])] }); setExtra(""); }}>
              Add
            </button>
          </div>
          {s.extraAiSites.length > 0 && (
            <ul className="list">
              {s.extraAiSites.map((x) => (
                <li key={x}>
                  {x}
                  <button className="btn btn-ghost btn-sm" onClick={() => void update({ extraAiSites: s.extraAiSites.filter((y) => y !== x) })}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </ProGate>
      </section>
    </Page>
  );
}

function Blocking({ s, update }: { s: Settings; update: (p: Partial<Settings>) => Promise<void> }) {
  const entries = Object.entries(s.allowedServices);
  return (
    <Page
      title="Hidden AI scripts"
      intro="Many ordinary sites load AI chat widgets and session-recording scripts that can read what you type before you press submit. Shield stops known ones from loading."
    >
      <section className="card">
        <Setting label="Block known AI chat and recording services" help="Uses Chrome's built-in blocking rules, so Shield never sees the blocked requests.">
          <Switch label="Block known AI chat and recording services" checked={s.scriptBlocking} onChange={(v) => update({ scriptBlocking: v })} />
        </Setting>
      </section>
      <section className="card stack">
        <h2>Allowed on these sites</h2>
        <p className="small muted">Need a site's support chat? Allow it from the Shield button on that site. It stays blocked everywhere else.</p>
        {entries.length === 0 ? (
          <p className="empty">Nothing allowed yet.</p>
        ) : (
          <ul className="list">
            {entries.map(([site, ids]) => (
              <li key={site}>
                <span>
                  <strong>{site}</strong> <span className="muted small">{ids.includes("*") ? "everything" : ids.join(", ")}</span>
                </span>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    const next = { ...s.allowedServices };
                    delete next[site];
                    void update({ allowedServices: next });
                  }}
                >
                  Block again
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <OtherExtensions />
    </Page>
  );
}

function OtherExtensions() {
  const [list, setList] = useState<chrome.management.ExtensionInfo[] | null>(null);
  const [denied, setDenied] = useState(false);
  const check = async () => {
    const ok = await chrome.permissions.request({ permissions: ["management"] });
    if (!ok) return setDenied(true);
    const all = await chrome.management.getAll();
    setList(
      all.filter(
        (e) =>
          e.enabled &&
          e.id !== chrome.runtime.id &&
          e.type === "extension" &&
          (e.hostPermissions ?? []).some((h) => h === "<all_urls>" || h.startsWith("*://*/") || h.startsWith("https://*/") || h.startsWith("http://*/")),
      ),
    );
  };
  return (
    <section className="card stack">
      <h2>Other extensions</h2>
      <p className="small muted">
        Shield can't stop another installed extension from reading the page. It can show you which ones are able to read every site, so you can decide.
      </p>
      {list === null ? (
        <div>
          <button className="btn btn-outline" onClick={() => void check()}>
            Check my extensions
          </button>
          {denied && <p className="small muted" style={{ marginTop: 6 }}>Shield needs your OK to list extensions. Nothing was checked.</p>}
        </div>
      ) : list.length === 0 ? (
        <p className="empty">No other extensions can read every site.</p>
      ) : (
        <ul className="list">
          {list.map((e) => (
            <li key={e.id}>
              <span>
                <strong>{e.name}</strong> <span className="small muted">can read and change every site you visit</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Policies({ s, update }: { s: Settings; update: (p: Partial<Settings>) => Promise<void> }) {
  return (
    <Page
      title="Policy verdicts"
      intro="Shield reads each site's terms and privacy policy to tell you whether it may use or share your data for AI. Every flag quotes the exact clause."
    >
      <section className="card">
        <Setting label="Show policy verdicts" help="Sanity reviews the 200 to 300 most-used sites by hand. Shield downloads that list whole, so nobody learns which sites you visit.">
          <Switch label="Show policy verdicts" checked={s.policyVerdicts} onChange={(v) => update({ policyVerdicts: v })} />
        </Setting>
        <Setting label="Auto-check other sites" help="For sites not on the reviewed list, Shield opens the site's own policy pages from your browser (without your cookies) and checks them on this device. Marked “Auto-checked”.">
          <Switch label="Auto-check other sites" checked={s.autoScan} disabled={!s.policyVerdicts} onChange={(v) => update({ autoScan: v })} />
        </Setting>
        <Setting
          label="Read policies that need the browser"
          help="Some policies only appear after the page's scripts run. When Shield can't read one in the background, it opens it in a tab next to yours for a few seconds, reads it on this device, closes it and tells you what it found. The site sees an ordinary visit to its policy page."
        >
          <Switch label="Read policies that need the browser" checked={s.openPolicyTabs} disabled={!s.policyVerdicts || !s.autoScan} onChange={(v) => update({ openPolicyTabs: v })} />
        </Setting>
        <Setting label="Show the bar after a policy check" help="A small bar slides in once Shield has read a site's policy, with the key answers and a Details button. It shows once per site, and again only if the policy changes.">
          <Segmented
            label="Show the bar after a policy check"
            value={s.pageBar}
            options={[
              { value: "concerns", label: "When it trains or shares" },
              { value: "always", label: "Every site" },
              { value: "never", label: "Never" },
            ]}
            onChange={(v) => update({ pageBar: v })}
          />
        </Setting>
        <Setting label="Says vs does notice" help="Tell me once per site when a policy doesn't mention AI but the page loads an AI chat widget.">
          <Switch label="Says vs does notice" checked={s.saysVsDoesNotice} disabled={!s.policyVerdicts} onChange={(v) => update({ saysVsDoesNotice: v })} />
        </Setting>
      </section>
      <p className="notice-legal">Verdicts report what a policy says. They aren't legal advice, and Shield never calls a site “safe”: silence isn't a guarantee.</p>
    </Page>
  );
}

function Alerts({ s, update }: { s: Settings; update: (p: Partial<Settings>) => Promise<void> }) {
  const alerts = useStored<PolicyAlert[]>(KEYS.alerts, []);
  const visited = useStored<Record<string, string>>(KEYS.visited, {});
  useEffect(() => {
    if (alerts.some((a) => !a.seen)) void set(KEYS.alerts, alerts.map((a) => ({ ...a, seen: true })));
  }, [alerts]);
  return (
    <Page title="Policy alerts" intro="When a reviewed site you've visited changes its policy, Shield tells you and shows the new clauses.">
      <ProGate settings={s}>
        <section className="card">
          <Setting label="Alert me about policy changes" help={`Shield keeps the list of reviewed sites you've visited on this device only (${Object.keys(visited).length} so far). It never leaves.`}>
            <Switch label="Alert me about policy changes" checked={s.changeAlerts} onChange={(v) => update({ changeAlerts: v })} />
          </Setting>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button className="btn btn-link small" onClick={() => confirm("Forget the list of sites you've visited?") && void set(KEYS.visited, {})}>
              Forget visited sites
            </button>
          </div>
        </section>
        {alerts.length === 0 ? (
          <p className="empty">No policy changes yet.</p>
        ) : (
          alerts.map((a) => (
            <section key={a.site + a.changedAt} className="card stack">
              <div className="row between">
                <h2>{a.name ?? a.site}</h2>
                <span className="small muted">Changed {formatDate(a.changedAt)}</span>
              </div>
              <VerdictDetails verdict={{ site: a.site, reviewed: true, checkedAt: a.changedAt, changedAt: a.changedAt, policies: [], flags: a.flags.map((f) => ({ ...f, isNew: true })) }} />
            </section>
          ))
        )}
      </ProGate>
    </Page>
  );
}

function Appearance({ s, update }: { s: Settings; update: (p: Partial<Settings>) => Promise<void> }) {
  return (
    <Page title="Appearance" intro="Shield follows your computer's light or dark mode unless you choose one here. In dark mode, the header and the page bar turn white so they stand out.">
      <section className="card">
        <Setting label="Theme">
          <Segmented
            label="Theme"
            value={s.theme}
            options={[
              { value: "auto", label: "Match system" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
            onChange={(v) => update({ theme: v })}
          />
        </Setting>
      </section>
    </Page>
  );
}

function Plan({ s, update }: { s: Settings; update: (p: Partial<Settings>) => Promise<void> }) {
  const stats = useStored<Stats>(KEYS.stats, { months: {} });
  const rows: [string, string, string][] = [
    ["Personal, financial, password and API key checks on AI sites", "Yes", "Yes"],
    ["Warn, block and redact modes", "Yes", "Yes"],
    ["Hidden AI script blocking and per-site report", "Yes", "Yes"],
    ["Policy verdicts, auto-check and says-vs-does warnings", "Yes", "Yes"],
    ["Protected manuscripts", "1", "Unlimited"],
    ["Private word lists", "No", "Yes"],
    ["Custom per-site rules", "No", "Yes"],
    ["Policy change alerts for visited sites", "No", "Yes"],
    ["Monthly stats", "No", "Yes"],
  ];
  const months = Object.entries(stats.months).sort().reverse().slice(0, 6);
  return (
    <Page title="Plan" intro="Shield has its own Free and Pro plans. Sanity Pro includes Shield Pro.">
      <section className="card">
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th style={{ padding: "6px 0" }}>Feature</th>
              <th>Free</th>
              <th>Pro</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([f, a, b]) => (
              <tr key={f} style={{ borderTop: "1px solid var(--line-soft)" }}>
                <td style={{ padding: "8px 12px 8px 0" }}>{f}</td>
                <td>{a}</td>
                <td>{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <Setting label="Shield Pro" help="Pro is a local switch for now, while accounts and licensing are built. The licence check will only ever send a licence token, never anything typed.">
          <Switch label="Shield Pro" checked={s.pro} onChange={(v) => update({ pro: v })} />
        </Setting>
        <Setting label="Link your Sanity account" help="Sanity Pro subscribers will unlock Shield Pro by signing in with Sanity.">
          <button className="btn btn-outline btn-sm" disabled>
            Coming soon
          </button>
        </Setting>
      </section>
      {s.pro && (
        <section className="card stack">
          <h2>Shield caught</h2>
          {months.length === 0 ? (
            <p className="empty">Nothing yet this month.</p>
          ) : (
            <ul className="list">
              {months.map(([m, c]) => {
                const total = Object.values(c).reduce((x, y) => x + (y ?? 0), 0);
                return (
                  <li key={m}>
                    <span>{new Date(m + "-01T12:00:00").toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>
                    <span>
                      <strong>{total}</strong> {total === 1 ? "leak" : "leaks"}{" "}
                      <span className="small muted">
                        {Object.entries(c)
                          .map(([g, n]) => `${g} ${n}`)
                          .join(" · ")}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="small muted">Counted on this device only. Shield sends no usage stats.</p>
        </section>
      )}
    </Page>
  );
}

function Diagnostics() {
  const [report, setReport] = useState("");
  const [copied, setCopied] = useState(false);
  const show = async () => setReport(await buildDiagnosticReport());
  const copy = async () => {
    const text = report || (await buildDiagnosticReport());
    setReport(text);
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };
  return (
    <section className="card stack">
      <div className="row between wrap">
        <div>
          <h2>Diagnostic report</h2>
          <p className="small muted">For bug reports. You see exactly what's in it before you share it. Shield never sends it anywhere.</p>
        </div>
        <div className="row">
          {!report && (
            <button className="btn btn-outline btn-sm" onClick={() => void show()}>
              Show report
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={() => void copy()}>
            {copied ? "Copied" : "Copy diagnostic report"}
          </button>
        </div>
      </div>
      {report && <textarea readOnly value={report} className="mono" style={{ minHeight: 260, fontSize: 12 }} aria-label="Diagnostic report" />}
    </section>
  );
}

function Privacy() {
  const updated = useStored<string | undefined>(KEYS.listsUpdatedAt, undefined);
  const [busy, setBusy] = useState(false);
  return (
    <Page title="Privacy" intro="Shield's promise: nothing you type ever leaves your device. Here is everything it does on the network.">
      <section className="card stack">
        <p>
          <strong>Typing side: no network at all.</strong> The scripts that read text fields make zero requests. Every check (patterns, checksums,
          manuscript hashes) runs on this device.
        </p>
        <p>
          <strong>Three downloads, made by the background worker:</strong> the reviewed policy list, the AI-script blocklist (both downloaded whole,
          so Sanity never learns which sites you visit) and, once accounts exist, a Pro licence check that sends only a licence token.
        </p>
        <p>
          <strong>Auto-check:</strong> for sites not on the reviewed list, Shield opens that site's own policy pages, without your cookies. You're
          already on that site, so this tells it nothing new.
        </p>
        <p>
          <strong>No telemetry.</strong> No usage stats, no AI anywhere. Monthly stats are counted on this device.
        </p>
        <p className="small muted">
          Shield can't stop another installed extension from reading a page, and it can't follow text once a site's server has it.
        </p>
      </section>
      <section className="card row between">
        <span className="small muted">Lists last checked {updated ? formatDate(updated) : "never"}.</span>
        <button
          className="btn btn-outline btn-sm"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void chrome.runtime.sendMessage({ type: "listsRefresh" }).finally(() => setBusy(false));
          }}
        >
          {busy ? "Checking…" : "Check for new lists"}
        </button>
      </section>
          <Diagnostics />
    </Page>
  );
}

// ---------------------------------------------------------------- shell

export function Options() {
  const [s, update] = useSettings();
  useTheme(s?.theme);
  const [section] = useHash();
  const alerts = useStored<PolicyAlert[]>(KEYS.alerts, []);
  const unseen = alerts.filter((a) => !a.seen).length;
  if (!s) return null;
  const body: Record<Section, ReactNode> = {
    welcome: <Welcome />,
    protection: <Protection s={s} update={update} />,
    manuscripts: <Manuscripts s={s} />,
    words: <Words s={s} update={update} />,
    sites: <Sites s={s} update={update} />,
    blocking: <Blocking s={s} update={update} />,
    policies: <Policies s={s} update={update} />,
    alerts: <Alerts s={s} update={update} />,
    appearance: <Appearance s={s} update={update} />,
    plan: <Plan s={s} update={update} />,
    privacy: <Privacy />,
  };
  return (
    <div className="shell">
      <nav aria-label="Settings sections" className="hdr side">
        <a href="#welcome" className="row brand">
          <Mark size={30} inv />
          <span>Sanity Shield</span>
          {s.pro && <span className="pill pro">Pro</span>}
        </a>
        {NAV.map((n) => (
          <a key={n.id} href={`#${n.id}`} className="nav-item" aria-current={section === n.id ? "page" : undefined}>
            {n.label}
            {n.id === "alerts" && unseen > 0 ? <span className="pill pro">{unseen}</span> : n.pro && !s.pro ? <span className="nav-pro">Pro</span> : null}
          </a>
        ))}
        <p className="muted small side-foot">
          Nothing you type ever leaves this device.
          <br />
          Version {chrome.runtime.getManifest().version}
        </p>
      </nav>
      <main className="shell-main">{body[section] ?? body.protection}</main>
    </div>
  );
}
