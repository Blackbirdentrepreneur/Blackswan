// Layer 1: runs on AI chat sites. Checks text on paste and on send, entirely on this device.
// This script makes no network requests and never puts typed text in a message.
import { groupsOf, LABEL, maskValue, redact, scanText } from "../detect";
import { activeCustomWords, effectiveRule, groupEnabled, modeFor, siteOf } from "../shared/settings";
import { KEYS, getSettings } from "../shared/storage";
import type { Finding, Mode, Settings } from "../shared/types";
import { readFileText } from "../files/extract";
import { EDITABLE, GENERIC_SEND, siteForHost, type AiSite } from "./ai-sites";
import { sendSafe } from "./runtime";
import { setTheme, showBadge, showDialog, type DialogItem } from "./ui/overlay";

type Kind = "paste" | "send";

let settings: Settings | null = null;
let bypassPaste = false;
let bypassSend = false;
let busy = false;
const approved = { path: location.pathname, values: new Set<string>() };

const host = location.hostname;
const site = siteOf(host);

function aiSite(): AiSite | undefined {
  return siteForHost(host, location.pathname);
}

function active(): boolean {
  if (!settings) return false;
  const known = aiSite() || settings.extraAiSites.some((s) => site === s || site.endsWith("." + s));
  return Boolean(known) && !effectiveRule(settings, site).off;
}

async function loadState(): Promise<void> {
  settings = await getSettings();
  setTheme(settings.theme);
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (KEYS.settings in changes) {
    void loadState();
  }
});

/** Approvals last for the current conversation (URL path) only. */
function approvals() {
  if (approved.path !== location.pathname) {
    approved.path = location.pathname;
    approved.values.clear();
  }
  return approved;
}

function quickScan(text: string): Finding[] {
  const s = settings!;
  const groups = {
    personal: groupEnabled(s, "personal", site),
    financial: groupEnabled(s, "financial", site),
    secrets: groupEnabled(s, "secrets", site),
    custom: groupEnabled(s, "custom", site),
  };
  const a = approvals();
  return scanText(text, { groups, entropyCheck: s.entropyCheck, customWords: activeCustomWords(s) }).filter((f) => !a.values.has(f.value));
}

// ---------------------------------------------------------------- editor helpers

function editableFrom(target: EventTarget | null): HTMLElement | null {
  const node = target instanceof Node ? (target instanceof HTMLElement ? target : target.parentElement) : null;
  const hit = node?.closest?.(EDITABLE) as HTMLElement | null;
  if (!hit) return null;
  if (hit.isContentEditable) {
    // Use the outermost editable element (the editor root), not an inner paragraph.
    let rootEl: HTMLElement = hit;
    while (rootEl.parentElement?.isContentEditable) rootEl = rootEl.parentElement;
    return rootEl;
  }
  return hit;
}

function isField(el: HTMLElement): el is HTMLTextAreaElement | HTMLInputElement {
  return el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement;
}

function readText(el: HTMLElement): string {
  return isField(el) ? el.value : el.innerText;
}

function findComposer(): HTMLElement | null {
  const active = editableFrom(document.activeElement);
  if (active) return active;
  for (const sel of aiSite()?.composer ?? []) {
    const el = document.querySelector<HTMLElement>(sel);
    if (el) return el;
  }
  return null;
}

function findSendButton(): HTMLElement | null {
  for (const sel of [...(aiSite()?.send ?? []), ...GENERIC_SEND]) {
    let els: HTMLElement[] = [];
    try {
      els = [...document.querySelectorAll<HTMLElement>(sel)];
    } catch {
      continue; // a selector the browser doesn't support
    }
    const el = els.find((b) => b.offsetParent !== null && !(b as HTMLButtonElement).disabled && b.getAttribute("aria-disabled") !== "true");
    if (el) return el;
  }
  return null;
}

type Saved = { el: HTMLElement; start?: number; end?: number; range?: Range };

function saveSelection(el: HTMLElement): Saved {
  if (isField(el)) return { el, start: el.selectionStart ?? el.value.length, end: el.selectionEnd ?? el.value.length };
  const sel = getSelection();
  const range = sel && sel.rangeCount && el.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : undefined;
  return { el, range };
}

function restoreSelection(s: Saved): void {
  s.el.focus();
  if (isField(s.el)) s.el.setSelectionRange(s.start ?? 0, s.end ?? 0);
  else if (s.range) {
    const sel = getSelection();
    sel?.removeAllRanges();
    sel?.addRange(s.range);
  }
}

/** Insert text at the cursor the way typing would, so the site's editor (React, ProseMirror, Lexical) sees it. */
function insertText(el: HTMLElement, text: string): void {
  if (!isField(el) && text.includes("\n")) {
    // Rich editors keep line breaks from a paste event but not from insertText.
    const dt = new DataTransfer();
    dt.setData("text/plain", text);
    bypassPaste = true;
    const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    bypassPaste = false;
    if (ev.defaultPrevented) return;
  }
  if (!document.execCommand("insertText", false, text) && isField(el)) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    const v = el.value;
    const s = el.selectionStart ?? v.length;
    const e = el.selectionEnd ?? v.length;
    setter?.call(el, v.slice(0, s) + text + v.slice(e));
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

function replaceAll(el: HTMLElement, text: string): void {
  el.focus();
  if (isField(el)) el.select();
  else getSelection()?.selectAllChildren(el);
  if (text === "") document.execCommand("delete");
  else insertText(el, text);
}

function triggerSend(el: HTMLElement, button: HTMLElement | null): void {
  bypassSend = true;
  const b = button && button.isConnected ? button : findSendButton();
  if (b) b.click();
  else {
    el.focus();
    for (const type of ["keydown", "keypress", "keyup"]) {
      el.dispatchEvent(new KeyboardEvent(type, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    }
  }
  queueMicrotask(() => (bypassSend = false));
}

// ---------------------------------------------------------------- decisions

function describe(findings: Finding[]): { title: string; body: string; items: DialogItem[] } {
  const items: DialogItem[] = findings.map((f) => ({ what: f.detail && f.type === "api_key" ? f.detail : LABEL[f.type], value: maskValue(f), low: f.confidence === "low" }));
  const title = findings.length === 1 ? `This includes a ${LABEL[findings[0].type].toLowerCase()}` : "This includes private information";
  const body = `${site} is an AI site. Once it's sent, Black Swan can't take it back.`;
  return { title, body, items };
}

function summary(findings: Finding[]): string {
  const labels = [...new Set(findings.map((f) => LABEL[f.type].toLowerCase()))];
  return labels.length > 2 ? `${labels.slice(0, 2).join(", ")} and more` : labels.join(" and ");
}

async function decide(kind: Kind, text: string, findings: Finding[], saved: Saved, button: HTMLElement | null): Promise<void> {
  const s = settings!;
  const mode: Mode = modeFor(s, site);
  void sendSafe({ type: "caught", groups: groupsOf(findings) });

  const apply = (text2: string) => {
    restoreSelection(saved);
    if (kind === "paste") insertText(saved.el, text2);
    else {
      replaceAll(saved.el, text2);
      if (text2.trim()) setTimeout(() => triggerSend(saved.el, button), 60);
    }
  };

  if (mode === "block") {
    showBadge(`Black Swan stopped this ${kind}: ${summary(findings)}.`);
    return;
  }
  if (mode === "redact") {
    apply(redact(text, findings));
    showBadge(`Black Swan replaced ${summary(findings)} before ${kind === "paste" ? "pasting" : "sending"}.`);
    return;
  }

  const { title, body, items } = describe(findings);
  type Choice = "cancel" | "redact" | "anyway";
  const actions: { id: Choice; label: string; style: "primary" | "outline" | "ghost" }[] = [
    { id: "anyway", label: kind === "paste" ? "Paste anyway" : "Send anyway", style: "ghost" },
    { id: "redact", label: "Redact", style: "outline" },
    { id: "cancel", label: "Cancel", style: "primary" },
  ];

  const choice = await showDialog<Choice>({
    title,
    body,
    items,
    actions,
    cancelId: "cancel",
    foot: findings.some((f) => f.confidence === "low") ? "“Maybe” items are guesses from patterns. Check before redacting." : undefined,
  });
  if (choice === "cancel") {
    restoreSelection(saved);
    return;
  }
  if (choice === "anyway") {
    if (!(await confirmedByPerson(kind === "paste" ? "paste" : "send"))) {
      restoreSelection(saved);
      showBadge(`Not ${kind === "paste" ? "pasted" : "sent"}: Touch ID wasn't confirmed.`);
      return;
    }
    const a = approvals();
    for (const f of findings) a.values.add(f.value);
    if (kind === "paste") {
      restoreSelection(saved);
      insertText(saved.el, text);
    } else {
      restoreSelection(saved);
      triggerSend(saved.el, button);
    }
    return;
  }
  apply(redact(text, findings));
}

/**
 * With "Ask for Touch ID" on, "… anyway" needs a person: the worker asks for Touch ID and answers yes or no.
 * Only the reason travels in the message, never the text.
 */
async function confirmedByPerson(reason: "send" | "paste" | "upload"): Promise<boolean> {
  if (!settings?.humanCheck) return true;
  const r = await sendSafe<{ ok: boolean }>({ type: "humanCheck", reason });
  return r?.ok === true;
}

/**
 * Shared flow for paste and send. The scan is synchronous, so preventDefault is called
 * before the site sees the event.
 */
function intercept(e: Event, kind: Kind, el: HTMLElement, text: string, button: HTMLElement | null): void {
  if (!text.trim()) return;
  if (busy) {
    // A check is already open (e.g. the Warn dialog). Don't let a second Enter slip past it.
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  const findings = quickScan(text).sort((a, b) => a.start - b.start);
  if (!findings.length) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const saved = saveSelection(el);
  busy = true;
  (async () => {
    await decide(kind, text, findings, saved, button);
  })()
    .catch((err) => {
      console.warn("[Black Swan]", err);
      void sendSafe({ type: "reportError", where: "ai-guard", message: String((err as Error)?.message ?? err).slice(0, 200) });
    })
    .finally(() => (busy = false));
}

// ---------------------------------------------------------------- listeners (capture phase, registered at document_start)

window.addEventListener(
  "paste",
  (e) => {
    if (bypassPaste || !active()) return;
    const cd = (e as ClipboardEvent).clipboardData;
    // Pasted files (a copied document or spreadsheet) are checked like uploads.
    if (cd?.files?.length && settings!.checkUploads) return interceptFiles(e, [...cd.files], "paste");
    const el = editableFrom(e.target);
    const text = cd?.getData("text/plain") ?? "";
    if (el) intercept(e, "paste", el, text, null);
  },
  true,
);

window.addEventListener(
  "keydown",
  (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.altKey || e.isComposing || e.keyCode === 229) return;
    if (bypassSend) return;
    if (!active()) return;
    const el = editableFrom(e.target);
    if (!el) return;
    intercept(e, "send", el, readText(el), null);
  },
  true,
);

function onSendClick(e: Event): void {
  if (bypassSend || !active()) return;
  const target = e.target instanceof Element ? e.target : null;
  const selectors = [...(aiSite()?.send ?? []), ...GENERIC_SEND];
  const button = target && (selectors.map((s) => { try { return target.closest<HTMLElement>(s); } catch { return null; } }).find(Boolean) ?? null);
  if (!button) return;
  const el = findComposer();
  if (!el) return;
  intercept(e, "send", el, readText(el), button);
}
window.addEventListener("click", onSendClick, true);

window.addEventListener(
  "submit",
  (e) => {
    if (bypassSend || !active()) return;
    const form = e.target as HTMLFormElement;
    const el = form.querySelector<HTMLElement>(EDITABLE);
    if (el) intercept(e, "send", el, readText(el), null);
  },
  true,
);

// ---------------------------------------------------------------- file uploads
// Files chosen with the site's file picker, dropped onto the page, or pasted are read here, on this
// device, and checked with the same rules as typed text before the site sees them.

let bypassFiles = false;
const approvedFiles = new Set<string>();
const fileKey = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

interface FileCheck {
  file: File;
  findings: Finding[];
  unread?: string;
}

async function checkFile(file: File): Promise<FileCheck> {
  const r = await readFileText(file);
  if (!r.ok) {
    const why = r.reason === "too_big" ? "it's too large to read" : r.reason === "no_text" ? "it has no readable text (a scan or images)" : r.reason === "unreadable" ? "it couldn't be opened" : "";
    return { file, findings: [], unread: why || undefined };
  }
  return { file, findings: quickScan(r.text) };
}

function fileItems(checks: FileCheck[]): DialogItem[] {
  const many = checks.filter((c) => c.findings.length).length > 1;
  const items: DialogItem[] = [];
  for (const c of checks) {
    const prefix = many ? `${c.file.name}: ` : "";
    // One line per kind of data, with a count, so a spreadsheet of 500 emails stays readable.
    const byType = new Map<string, Finding[]>();
    for (const f of c.findings) byType.set(f.type, [...(byType.get(f.type) ?? []), f]);
    for (const [, list] of byType) {
      const f = list[0];
      const label = f.detail && f.type === "api_key" ? f.detail : LABEL[f.type];
      items.push({ what: prefix + label + (list.length > 1 ? ` ×${list.length}` : ""), value: maskValue(f), low: f.confidence === "low" });
    }
  }
  return items;
}

function interceptFiles(e: Event, files: File[], how: "picker" | "drop" | "paste", resume?: () => void, onCancel?: () => void): void {
  const pending = files.filter((f) => !approvedFiles.has(fileKey(f)));
  if (!pending.length) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const target = (e.composedPath()[0] as HTMLElement) ?? (e.target as HTMLElement);
  const point = e instanceof DragEvent ? { clientX: e.clientX, clientY: e.clientY } : {};
  const proceed = () => {
    for (const f of files) approvedFiles.add(fileKey(f));
    bypassFiles = true;
    try {
      if (resume) resume();
      else {
        const dt = new DataTransfer();
        for (const f of files) dt.items.add(f);
        if (how === "drop") target.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true, composed: true, ...point }));
        else {
          bypassPaste = true;
          target.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
          bypassPaste = false;
        }
      }
    } finally {
      bypassFiles = false;
    }
  };
  const cancel = () => {
    if (how === "picker" && target instanceof HTMLInputElement) target.value = "";
    onCancel?.();
  };
  (async () => {
    const checks = await Promise.all(pending.map(checkFile));
    const flagged = checks.filter((c) => c.findings.length);
    const unread = checks.filter((c) => c.unread && /\.(pdf|docx?|xlsx?|pptx?|txt|csv|rtf|odt)$/i.test(c.file.name));
    if (!flagged.length) {
      proceed();
      if (unread.length) showBadge(`Black Swan couldn't check ${unread[0].file.name}: ${unread[0].unread}.`, 6000);
      return;
    }
    const all = flagged.flatMap((c) => c.findings);
    void sendSafe({ type: "caught", groups: groupsOf(all) });
    const names = flagged.map((c) => c.file.name);
    const fileLabel = names.length === 1 ? names[0] : `${names.length} files`;
    // Files can't be redacted in place, so Redact mode asks instead.
    if (modeFor(settings!, site) === "block") {
      cancel();
      showBadge(`Black Swan stopped this upload: ${fileLabel} includes ${summary(all)}.`, 6000);
      return;
    }
    const choice = await showDialog<"cancel" | "anyway">({
      title: `${fileLabel} includes private information`,
      body: `${site} is an AI site. Once a file is uploaded, Black Swan can't take it back.`,
      items: fileItems(flagged),
      actions: [
        { id: "anyway", label: "Upload anyway", style: "ghost" },
        { id: "cancel", label: "Don't upload", style: "primary" },
      ],
      cancelId: "cancel",
      foot: modeFor(settings!, site) === "redact" ? "Black Swan can't redact inside a file, so it asks instead." : undefined,
    });
    if (choice === "anyway" && (await confirmedByPerson("upload"))) proceed();
    else {
      cancel();
      if (choice === "anyway") showBadge("Not uploaded: Touch ID wasn't confirmed.");
    }
  })().catch((err) => {
    console.warn("[Black Swan]", err);
    void sendSafe({ type: "reportError", where: "upload-check", message: String((err as Error)?.message ?? err).slice(0, 200) });
    proceed(); // never lose the user's file because a check failed
  });
}

// The site's file picker. "input" and "change" can't be cancelled, so Black Swan holds them until the
// check is done, then hands the same files to the site. The picker may sit inside a web component's
// shadow DOM: "input" still reaches the window (it's composed), "change" doesn't, so Black Swan also holds
// "change" on the element itself. (picker-bridge.ts brings pickers that aren't on the page onto it.)
const pendingInputs = new WeakSet<HTMLInputElement>();

function fileInputOf(e: Event): HTMLInputElement | null {
  const t = e.composedPath()[0];
  return t instanceof HTMLInputElement && t.type === "file" ? t : null;
}

function holdChange(e: Event): void {
  const input = fileInputOf(e);
  if (!bypassFiles && input && pendingInputs.has(input)) e.stopImmediatePropagation();
}

function onPickerInput(e: Event): void {
  const input = fileInputOf(e);
  if (bypassFiles || !input || !active() || !settings!.checkUploads) return;
  if (pendingInputs.has(input)) {
    e.stopImmediatePropagation();
    return;
  }
  const files = [...(input.files ?? [])];
  if (!files.length || files.every((f) => approvedFiles.has(fileKey(f)))) return;
  pendingInputs.add(input);
  // Capture listeners on the target run before the site's own listeners on it.
  input.addEventListener("change", holdChange, true);
  console.info(`[Black Swan] checking ${files.length} file(s) before upload`);
  interceptFiles(e, files, "picker", () => {
    pendingInputs.delete(input);
    input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, () => pendingInputs.delete(input));
}

window.addEventListener("input", onPickerInput, true);
// Light-DOM pickers: "change" also passes the window first.
window.addEventListener("change", (e) => {
  const input = fileInputOf(e);
  if (input && pendingInputs.has(input) && !bypassFiles) e.stopImmediatePropagation();
  else if (input && !bypassFiles && active() && settings!.checkUploads && input.files?.length && ![...input.files].every((f) => approvedFiles.has(fileKey(f)))) {
    // A "change" with no "input" before it (some browsers/frameworks): check now.
    onPickerInput(e);
  }
}, true);

window.addEventListener(
  "drop",
  (e) => {
    if (bypassFiles || !active() || !settings!.checkUploads) return;
    const files = [...(e.dataTransfer?.files ?? [])];
    if (files.length) interceptFiles(e, files, "drop");
  },
  true,
);

void loadState();
