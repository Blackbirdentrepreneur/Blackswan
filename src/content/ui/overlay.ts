// In-page UI for content scripts: the Warn dialog, the small badge, and the says-vs-does notice.
// Rendered in a closed shadow root so page scripts can't read what it shows or restyle it.
// Plain DOM (no React) keeps the content scripts small.
import { TOKENS_CSS } from "../../ui/tokens";

const CSS = `
:host { all: initial; }
.root { ${TOKENS_CSS} font-family: var(--font-sans); color: hsl(var(--foreground)); letter-spacing: -0.01em; }
.card {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; width: 380px; max-width: calc(100vw - 40px);
  background: hsl(var(--card)); border: 1px solid hsl(var(--border) / .8); border-radius: calc(var(--radius) + 4px);
  box-shadow: 0 18px 48px -12px hsl(22 24% 11% / .28), 0 2px 6px hsl(22 24% 11% / .08);
  padding: 18px 18px 16px; animation: rise .18s cubic-bezier(.2,.8,.2,1);
  font-size: 14px; line-height: 1.45;
}
@keyframes rise { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) { .card, .badge { animation: none } }
.head { display: flex; gap: 10px; align-items: center; margin-bottom: 6px; }
.mark { width: 26px; height: 26px; flex: none; }
h2 { font-family: var(--font-serif); font-weight: 500; font-size: 19px; letter-spacing: -0.02em; margin: 0; line-height: 1.2; }
p { margin: 6px 0 0; color: hsl(var(--muted-foreground)); }
ul { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 6px; max-height: 180px; overflow: auto; }
li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 10px; border-radius: calc(var(--radius) - 2px);
  background: hsl(var(--secondary)); font-size: 13px; }
li .what { font-weight: 600; }
li .val { color: hsl(var(--muted-foreground)); font-family: ui-monospace, "IBM Plex Mono", Menlo, monospace; font-size: 12px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 55%; }
li.low .what::after { content: " · maybe"; font-weight: 400; color: hsl(var(--muted-foreground)); }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; justify-content: flex-end; }
button { font: inherit; font-size: 13.5px; font-weight: 500; border-radius: calc(var(--radius) - 2px); padding: 8px 14px;
  cursor: pointer; border: 1px solid transparent; transition: background-color .15s, border-color .15s; }
button:focus-visible { outline: 2px solid hsl(var(--ring)); outline-offset: 2px; }
.primary { background: hsl(var(--primary)); color: hsl(var(--primary-foreground)); }
.primary:hover { background: hsl(var(--primary) / .9); }
.outline { background: hsl(var(--background)); border-color: hsl(var(--input)); color: hsl(var(--foreground)); }
.outline:hover { background: hsl(var(--accent)); }
.ghost { background: transparent; color: hsl(var(--muted-foreground)); }
.ghost:hover { background: hsl(var(--accent)); color: hsl(var(--foreground)); }
.foot { margin-top: 10px; font-size: 12px; color: hsl(var(--muted-foreground)); }
.badge {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; display: flex; gap: 8px; align-items: center;
  background: hsl(var(--foreground)); color: hsl(var(--background)); border-radius: 999px; padding: 8px 14px 8px 10px;
  font-size: 13px; box-shadow: 0 10px 30px -8px hsl(22 24% 11% / .35); animation: rise .18s ease-out; max-width: calc(100vw - 40px);
}
.badge .mark { width: 18px; height: 18px; }
.notice { width: 360px; }
.notice .close { position: absolute; top: 10px; right: 10px; padding: 4px 8px; }
`;

const MARK_SVG = `<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="5.2" rx="9" ry="2.6" fill="none" stroke="hsl(45 95% 55%)" stroke-width="2.4"/><path d="M16 9.5 6.5 13v6.2c0 5.4 4 9.1 9.5 10.8 5.5-1.7 9.5-5.4 9.5-10.8V13z" fill="currentColor"/></svg>`;

let host: HTMLElement | null = null;
let shadow: ShadowRoot | null = null;

function root(): ShadowRoot {
  if (shadow && host?.isConnected) return shadow;
  host = document.createElement("sanity-shield-ui");
  shadow = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = CSS;
  const wrap = document.createElement("div");
  wrap.className = "root";
  shadow.append(style, wrap);
  (document.body ?? document.documentElement).appendChild(host);
  return shadow;
}

function container(): HTMLElement {
  return root().querySelector(".root") as HTMLElement;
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
    head.innerHTML = MARK_SVG;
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

/** Small dark pill that explains what Shield just did, then fades. */
export function showBadge(text: string, ms = 4500): void {
  const c = container();
  c.querySelector(".badge")?.remove();
  const b = el("div", "badge");
  b.setAttribute("role", "status");
  b.innerHTML = MARK_SVG;
  b.append(el("span", undefined, text));
  c.append(b);
  clearTimeout(badgeTimer);
  badgeTimer = setTimeout(() => b.remove(), ms);
}

/** Dismissible notice (says-vs-does). */
export function showNotice(title: string, body: string, onOpenDetails?: () => void): void {
  const card = el("div", "card notice");
  card.setAttribute("role", "status");
  const head = el("div", "head");
  head.innerHTML = MARK_SVG;
  head.append(el("h2", undefined, title));
  const close = el("button", "ghost close", "✕");
  close.setAttribute("aria-label", "Dismiss");
  close.addEventListener("click", () => card.remove());
  card.append(close, head, el("p", undefined, body));
  const actions = el("div", "actions");
  const ok = el("button", "outline", "Got it");
  ok.addEventListener("click", () => card.remove());
  actions.append(ok);
  if (onOpenDetails) {
    const more = el("button", "primary", "See details");
    more.addEventListener("click", () => {
      card.remove();
      onOpenDetails();
    });
    actions.append(more);
  }
  card.append(actions);
  container().append(card);
  setTimeout(() => card.remove(), 20000);
}
