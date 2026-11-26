// In-page UI for content scripts: the Warn dialog, the small badge, and the page bar.
// Rendered in a closed shadow root so page scripts can't read what it shows or restyle it.
// Plain DOM (no React) keeps the content scripts small. Styling follows the Black Swan theme (src/ui/tokens.ts):
// a dark card with a hairline ring and a deep shadow, so it stands out on light and dark sites alike.
import { CHIPS_ON_INV, FONT_STACK, MONO_STACK, resolveTheme, SWAN_SVG, THEME, type ThemeSetting } from "../../ui/tokens";

const CSS = `
:host { all: initial; }
.root { ${THEME} ${CHIPS_ON_INV} font-family: ${FONT_STACK}; color: var(--ink); -webkit-font-smoothing: antialiased; color-scheme: dark; }
.card {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; width: 384px; max-width: calc(100vw - 40px); box-sizing: border-box;
  background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--float-shadow);
  padding: 16px; animation: rise .22s cubic-bezier(.23,1,.32,1); font-size: 14px; line-height: 1.45; font-weight: 400;
}
@keyframes rise { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) { .card, .badge, .bar { animation: none } }
.head { display: flex; gap: 10px; align-items: center; margin-bottom: 4px; }
.swan { flex: none; }
h2 { font-family: inherit; font-weight: 600; font-size: 16px; letter-spacing: -0.01em; margin: 0; line-height: 1.25; color: var(--ink); }
p { margin: 6px 0 0; color: var(--muted); font-weight: 400; }
ul { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 6px; max-height: 180px; overflow: auto; }
li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 11px; border-radius: 10px; background: var(--fill); border: 1px solid var(--line-soft); font-size: 13px; }
li .what { font-weight: 500; color: var(--ink); }
li .val { color: var(--muted); font-family: ${MONO_STACK}; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 55%; }
li.low .what::after { content: " · maybe"; font-weight: 400; color: var(--muted); }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; justify-content: flex-end; align-items: center; }
button { font: inherit; font-size: 13.5px; font-weight: 500; border-radius: 10px; min-height: 36px; padding: 0 14px; cursor: pointer; border: 0; transition: background-color 150ms, color 150ms; }
button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.primary { background: var(--primary); color: var(--primary-ink); }
.primary:hover { background: #e4e4e7; }
.outline { background: transparent; color: var(--ink); border: 1px solid var(--input); }
.outline:hover { background: var(--fill-2); }
.ghost { background: transparent; color: var(--muted); }
.ghost:hover { color: var(--ink); background: var(--fill-2); }
.foot { margin-top: 10px; font-size: 12px; color: var(--muted); }
.badge, .bar { background: var(--inv-bg); color: var(--inv-ink); box-shadow: var(--float-shadow); }
.badge {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; display: flex; gap: 8px; align-items: center;
  border-radius: 999px; padding: 8px 16px 8px 9px; font-size: 13px; font-weight: 500; animation: rise .2s ease-out; max-width: calc(100vw - 40px);
}
.bar {
  position: fixed; right: 20px; top: 20px; z-index: 2147483647; width: 400px; max-width: calc(100vw - 40px); box-sizing: border-box;
  border-radius: var(--radius); border-top: 2px solid var(--yellow); padding: 12px 12px 14px 14px; display: grid; gap: 10px; animation: rise .22s cubic-bezier(.23,1,.32,1); font-size: 14px;
}
.bar .top { display: flex; align-items: center; gap: 10px; }
.bar .title { flex: 1; font-size: 14.5px; font-weight: 600; }
.bar .details { background: none; color: var(--inv-accent); min-height: 30px; padding: 0 6px; font-size: 13.5px; }
.bar .details:hover { text-decoration: underline; text-underline-offset: 3px; }
.bar .close { width: 28px; min-height: 28px; padding: 0; border-radius: 8px; background: var(--inv-fill); display: flex; align-items: center; justify-content: center; }
.bar .close svg { stroke: var(--inv-muted); }
.bar .close:hover svg { stroke: var(--inv-ink); }
.bar .text { color: var(--inv-muted); font-size: 13.5px; line-height: 1.45; margin: 0; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { font-size: 12px; font-weight: 500; border-radius: 999px; padding: 3px 10px; border: 1px solid transparent; }
.chip.red { background: var(--chip-red-bg); color: var(--chip-red-ink); border-color: var(--chip-red-line); }
.chip.green { background: var(--chip-green-bg); color: var(--chip-green-ink); border-color: var(--chip-green-line); }
.chip.cream { background: var(--chip-cream-bg); color: var(--chip-cream-ink); border-color: var(--chip-cream-line); }
.chip.grey { background: var(--inv-fill); color: var(--inv-muted); border-color: var(--inv-line); }
.mute { justify-self: start; background: none; color: var(--inv-muted); font-size: 12px; min-height: 22px; padding: 0; }
.mute:hover { color: var(--inv-ink); text-decoration: underline; }
`;

const CLOSE_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"></path></svg>`;

let host: HTMLElement | null = null;
let shadow: ShadowRoot | null = null;
let themeSetting: ThemeSetting = "auto";

/** Content scripts call this with the user's theme setting. */
export function setTheme(t: ThemeSetting | undefined): void {
  themeSetting = t ?? "auto";
  const c = shadow?.querySelector(".root") as HTMLElement | null;
  if (c) c.dataset.theme = resolveTheme(themeSetting);
}

function root(): ShadowRoot {
  if (shadow && host?.isConnected) return shadow;
  host = document.createElement("black-swan-ui");
  shadow = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = CSS;
  const wrap = document.createElement("div");
  wrap.className = "root";
  wrap.dataset.theme = resolveTheme(themeSetting);
  shadow.append(style, wrap);
  (document.body ?? document.documentElement).appendChild(host);
  return shadow;
}

function container(): HTMLElement {
  const c = root().querySelector(".root") as HTMLElement;
  c.dataset.theme = resolveTheme(themeSetting);
  return c;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export interface DialogItem {
  what: string;
  value: string;
  low?: boolean;
}

export interface DialogAction<T extends string> {
  id: T;
  label: string;
  style: "primary" | "outline" | "ghost";
}

let closeCurrent: (() => void) | null = null;

/** Show the Warn dialog and resolve with the chosen action id (Escape = the cancel id). */
export function showDialog<T extends string>(opts: {
  title: string;
  body: string;
  items: DialogItem[];
  actions: DialogAction<T>[];
  cancelId: T;
  focusId?: T;
  foot?: string;
}): Promise<T> {
  closeCurrent?.();
  return new Promise((resolve) => {
    const card = el("div", "card");
    card.setAttribute("role", "alertdialog");
    card.setAttribute("aria-modal", "false");
    card.setAttribute("aria-label", opts.title);
    const head = el("div", "head");
    head.innerHTML = SWAN_SVG(26);
    head.append(el("h2", undefined, opts.title));
    card.append(head, el("p", undefined, opts.body));
    if (opts.items.length) {
      const ul = el("ul");
      for (const it of opts.items.slice(0, 20)) {
        const li = el("li", it.low ? "low" : undefined);
        li.append(el("span", "what", it.what), el("span", "val", it.value));
        ul.append(li);
      }
      if (opts.items.length > 20) ul.append(el("li", undefined, `…and ${opts.items.length - 20} more`));
      card.append(ul);
    }
    const actions = el("div", "actions");
    let focusBtn: HTMLButtonElement | null = null;
    const finish = (id: T) => {
      document.removeEventListener("keydown", onKey, true);
      card.remove();
      closeCurrent = null;
      resolve(id);
    };
    for (const a of opts.actions) {
      const b = el("button", a.style, a.label);
      b.type = "button";
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        finish(a.id);
      });
      if (a.id === (opts.focusId ?? opts.cancelId)) focusBtn = b;
      actions.append(b);
    }
    card.append(actions);
    if (opts.foot) card.append(el("div", "foot", opts.foot));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        finish(opts.cancelId);
      }
    };
    document.addEventListener("keydown", onKey, true);
    closeCurrent = () => finish(opts.cancelId);
    container().append(card);
    setTimeout(() => (focusBtn as HTMLButtonElement | null)?.focus(), 0);
  });
}

let badgeTimer: ReturnType<typeof setTimeout> | undefined;

/** Small pill that explains what Black Swan just did, then fades. */
export function showBadge(text: string, ms = 4500): void {
  const c = container();
  c.querySelector(".badge")?.remove();
  const b = el("div", "badge");
  b.setAttribute("role", "status");
  b.innerHTML = SWAN_SVG(18);
  b.append(el("span", undefined, text));
  c.append(b);
  clearTimeout(badgeTimer);
  badgeTimer = setTimeout(() => b.remove(), ms);
}

export interface BarChip {
  label: string;
  tone: "red" | "green" | "cream" | "grey";
}

/** The page bar: slides in at the top right after a policy check. */
export function showBar(opts: { title: string; chips?: BarChip[]; text?: string; onDetails?: () => void; onMute?: () => void; muteLabel?: string; ms?: number }): void {
  const c = container();
  c.querySelector(".bar")?.remove();
  const bar = el("div", "bar");
  bar.setAttribute("role", "status");
  const top = el("div", "top");
  top.innerHTML = SWAN_SVG(22);
  top.append(el("span", "title", opts.title));
  if (opts.onDetails) {
    const d = el("button", "details", "Details");
    d.type = "button";
    d.addEventListener("click", () => {
      bar.remove();
      opts.onDetails!();
    });
    top.append(d);
  }
  const close = el("button", "close");
  close.type = "button";
  close.setAttribute("aria-label", "Dismiss");
  close.innerHTML = CLOSE_SVG;
  close.addEventListener("click", () => bar.remove());
  top.append(close);
  bar.append(top);
  if (opts.text) bar.append(el("p", "text", opts.text));
  if (opts.chips?.length) {
    const row = el("div", "chips");
    for (const ch of opts.chips) row.append(el("span", `chip ${ch.tone}`, ch.label));
    bar.append(row);
  }
  if (opts.onMute) {
    const m = el("button", "mute", opts.muteLabel ?? "Don't show this for this site");
    m.type = "button";
    m.addEventListener("click", () => {
      bar.remove();
      opts.onMute!();
    });
    bar.append(m);
  }
  c.append(bar);
  setTimeout(() => bar.remove(), opts.ms ?? 15000);
}
