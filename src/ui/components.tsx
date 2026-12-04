import { MEMBERSHIP_ENABLED } from "../shared/config";
import { useEffect, useState, type ReactNode } from "react";
import { KEYS, getSettings } from "../shared/storage";
import { hasAllSites, IS_SAFARI, requestAllSites } from "../shared/access";
import type { Mode, Settings } from "../shared/types";
import { SWAN_PATH, WING_PATH } from "./tokens";

/** The Black Swan mark: the swan on its white disc. `inv` is kept for older call sites; the mark is the same everywhere. */
export function Mark({ size = 26 }: { size?: number; inv?: boolean }) {
  return (
    <svg className="shield-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" style={{ width: size, height: size }}>
      <circle cx="16" cy="16" r="16" fill="#fafafa" />
      <path fill="#09090b" d={SWAN_PATH} />
      <path fill="none" stroke="#fafafa" strokeWidth="0.9" strokeLinecap="round" d={WING_PATH} />
    </svg>
  );
}

/** Black Swan has one (dark) theme; this keeps <html data-theme> set for any CSS that reads it. */
export function useTheme(_setting?: "auto" | "light" | "dark"): void {
  useEffect(() => {
    document.documentElement.dataset.theme = "dark";
  }, []);
}

export function Switch(props: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-checked={props.checked}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.checked)}
    />
  );
}

export function Segmented<T extends string>(props: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={o.value} type="button" aria-pressed={props.value === o.value} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const MODE_OPTIONS: { value: Mode; label: string }[] = [
  { value: "warn", label: "Warn" },
  { value: "block", label: "Block" },
  { value: "redact", label: "Redact" },
];

export const MODE_HELP: Record<Mode, string> = {
  warn: "A pop-up shows what was found. You choose Send anyway, Redact, or Cancel.",
  block: "The paste or send is stopped, with a small note explaining why.",
  redact: "Found items are swapped for placeholders like [EMAIL] before sending.",
};

export function Setting(props: { label: ReactNode; help?: ReactNode; children: ReactNode; member?: boolean }) {
  return (
    <div className="setting">
      <div className="grow">
        <div className="label row">
          {props.label}
          {MEMBERSHIP_ENABLED && props.member && <span className="pill pro">Members</span>}
        </div>
        {props.help && <p className="muted small">{props.help}</p>}
      </div>
      <div>{props.children}</div>
    </div>
  );
}

/** Live settings: reads from storage and re-renders on any change (from this page or another). */
export function useSettings(): [Settings | null, (patch: Partial<Settings>) => Promise<void>] {
  const [s, setS] = useState<Settings | null>(null);
  useEffect(() => {
    void getSettings().then(setS);
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === "local" && KEYS.settings in changes) void getSettings().then(setS);
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, []);
  // Saves go through the worker: it asks for Touch ID first when a change lowers protection
  // (and the check is on), and leaves the settings as they were if nobody confirms.
  const update = async (patch: Partial<Settings>) => {
    const r = (await chrome.runtime.sendMessage({ type: "updateSettings", patch }).catch(() => undefined)) as { ok: boolean; settings?: Settings } | undefined;
    setS(r?.settings ?? (await getSettings()));
  };
  return [s, update];
}

/** Whether Black Swan may read every site (null while checking), and a function to ask. Call `ask` from a click. */
export function useAllSites(): [boolean | null, () => Promise<boolean>] {
  const [has, setHas] = useState<boolean | null>(null);
  useEffect(() => {
    const check = () =>
      void hasAllSites().then((v) => {
        setHas(v);
        // Safari can grant access from its own settings without telling the extension: make sure the
        // background is reading all sites when it turns out it may.
        if (v && IS_SAFARI) void chrome.runtime.sendMessage({ type: "syncAccess" }).catch(() => {});
      });
    check();
    chrome.permissions.onAdded.addListener(check);
    chrome.permissions.onRemoved.addListener(check);
    return () => {
      chrome.permissions.onAdded.removeListener(check);
      chrome.permissions.onRemoved.removeListener(check);
    };
  }, []);
  const ask = async () => {
    const ok = await requestAllSites();
    setHas(await hasAllSites());
    return ok;
  };
  return [has, ask];
}

/** The opt-in for every site, with the reason for the browser's warning. */
export function AllSitesCard({ title = "See what this site does with AI" }: { title?: string }) {
  const [has, ask] = useAllSites();
  const [refused, setRefused] = useState(false);
  if (has !== false) return null;
  return (
    <section className="card stack" style={{ gap: 10 }} aria-label="Turn on for all sites">
      <h3>{title}</h3>
      <p className="small muted">
        Black Swan can tell you whether a site's policy lets your data train AI, and which hidden AI widgets a page loads. To do that it needs to read
        the sites you visit, so your browser will warn that it can read every page. Every check runs on this device, and nothing is sent anywhere.
      </p>
      <div>
        <button className="btn btn-primary" onClick={() => void ask().then((ok) => setRefused(!ok))}>
          Turn on for all sites
        </button>
      </div>
      {refused &&
        (IS_SAFARI ? (
          <p className="small muted">
            Safari didn’t turn it on from here. You can do it in Safari instead: <strong>Safari → Settings → Extensions → Black Swan → Edit Websites…</strong>,
            then set <strong>Other Websites</strong> to <strong>Allow</strong>. Black Swan picks it up the next time you open it.
          </p>
        ) : (
          <p className="small muted">Not turned on. You can do it any time from here or in Settings.</p>
        ))}
    </section>
  );
}

/** Any storage key, live. */
export function useStored<T>(key: string, fallback: T): T {
  const [v, setV] = useState<T>(fallback);
  useEffect(() => {
    void chrome.storage.local.get(key).then((r) => setV((r[key] as T) ?? fallback));
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === "local" && key in changes) setV((changes[key].newValue as T) ?? fallback);
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return v;
}

export function formatDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(+d) ? "" : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
