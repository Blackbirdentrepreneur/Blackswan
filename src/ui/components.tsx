import { useEffect, useState, type ReactNode } from "react";
import { KEYS, getSettings, updateSettings } from "../shared/storage";
import type { Mode, Settings } from "../shared/types";

export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <ellipse cx="16" cy="5.2" rx="9" ry="2.6" fill="none" stroke="hsl(45 95% 55%)" strokeWidth="2.4" />
      <path d="M16 9.5 6.5 13v6.2c0 5.4 4 9.1 9.5 10.8 5.5-1.7 9.5-5.4 9.5-10.8V13z" fill="currentColor" />
    </svg>
  );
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
  redact: "Found items are swapped for placeholders like [EMAIL] before sending. Manuscript text still asks first unless you allow auto-redact.",
};

export function Setting(props: { label: ReactNode; help?: ReactNode; children: ReactNode; pro?: boolean }) {
  return (
    <div className="setting">
      <div className="grow">
        <div className="label row">
          {props.label}
          {props.pro && <span className="pill pro">Pro</span>}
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
  const update = async (patch: Partial<Settings>) => {
    setS(await updateSettings(patch));
  };
  return [s, update];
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
