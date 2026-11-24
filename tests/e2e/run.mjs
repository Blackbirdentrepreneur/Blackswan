// End-to-end check: loads dist/ into Chromium and drives fake AI and shop pages.
// All network is answered locally by Playwright routes, so this runs offline.
// Run: bun run test:e2e   (needs `npx playwright install chromium` once)
import { chromium } from "playwright";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dist = join(root, "dist");
const shots = join(root, "tests/e2e/screenshots");
mkdirSync(shots, { recursive: true });

let failures = 0;
const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push(`  ✓ ${name}`);
  } catch (e) {
    failures++;
    results.push(`  ✗ ${name}\n      ${String(e.message ?? e).split("\n")[0]}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const CHAT_PAGE = `<!doctype html><html><head><title>ChatGPT</title></head><body>
<main><div id="log"></div>
<form id="f" onsubmit="return false"><textarea id="prompt-textarea" rows="4" cols="60"></textarea>
<button data-testid="send-button" type="button" id="send">Send</button></form></main>
<script>
  window.sent = [];
  const ta = document.getElementById('prompt-textarea');
  function send(){ if(!ta.value.trim()) return; window.sent.push(ta.value); ta.value=''; }
  document.getElementById('send').addEventListener('click', send);
  ta.addEventListener('keydown', e => { if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); send(); } });
</script></body></html>`;

// A rich-text composer (contenteditable), like Claude's and Gemini's.
const RICH_PAGE = `<!doctype html><html><body>
<div class="ProseMirror" contenteditable="true" style="border:1px solid #999;min-height:60px;width:500px"></div>
<button aria-label="Send message" id="send">Send</button>
<script>
  window.sent = [];
  const ed = document.querySelector('.ProseMirror');
  function send(){ const t = ed.innerText.trim(); if(!t) return; window.sent.push(t); ed.innerHTML=''; }
  document.getElementById('send').addEventListener('click', send);
  ed.addEventListener('keydown', e => { if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); send(); } });
</script></body></html>`;

const shopPage = (policyHref) => `<!doctype html><html lang="en"><head><title>Shop</title>
<script src="https://widget.intercom.io/widget/abc123"></script></head>
<body><h1>A shop</h1><p>Welcome.</p><footer><a href="${policyHref}">Privacy Policy</a> · <a href="/terms">Terms of Service</a></footer></body></html>`;

const POLICY_TRAINS = `<!doctype html><html lang="en"><head><title>Privacy Policy</title></head><body><main>
<h1>Privacy Policy</h1>
<p>This privacy policy explains how we collect, use, and share information about you when you use our website and services, and the choices that you have.</p>
<p>We may use the content you post, such as reviews and messages, to train our artificial intelligence models and improve our services for all of our customers.</p>
<p>You can opt out of AI training at any time in your <a href="/account/ai">account settings</a>, and we will stop using your new content for that purpose.</p>
<p>We share your shipping address with delivery partners so that they can bring your order to you, and with our payment processor to bill you.</p>
<p>We keep your information for as long as your account is open and for a reasonable time afterwards to meet our legal obligations and resolve any disputes.</p>
</main></body></html>`;

const POLICY_SILENT = `<!doctype html><html lang="en"><head><title>Privacy</title></head><body><main>
<h1>Privacy</h1>
<p>This privacy policy explains how we collect, use, and share information about you when you use our website and services, and the choices that you have about it.</p>
<p>We share your shipping address with delivery partners so that they can bring your order to you, and with our payment processor so that we can bill you for it.</p>
<p>We keep your information for as long as your account is open and for a reasonable time afterwards to meet our legal obligations and resolve any disputes.</p>
<p>You can ask us for a copy of your information, ask us to correct it, or ask us to delete it by writing to our support team from the email on your account.</p>
</main></body></html>`;

// A policy that only exists after JavaScript runs (like many single-page apps).
const JS_POLICY = `<!doctype html><html lang="en"><head><title>Privacy Policy</title></head><body><div id="app"></div>
<script>setTimeout(() => { document.getElementById('app').innerHTML = ${JSON.stringify(POLICY_TRAINS.replace(/^[\s\S]*<main>|<\/main>[\s\S]*$/g, ""))}; }, 300);</script></body></html>`;

const MANUSCRIPT =
  "The lighthouse at Corran Point had not been lit in forty years, but on the night Mara arrived it burned like a second moon. " +
  "She stood on the ferry rail with her brother and counted the beats of the lamp, one, two, three, as if it were a heart. " +
  "Nobody in the village would say who had climbed the stairs, and nobody would say who had paid for the oil.";

const userData = mkdtempSync(join(tmpdir(), "shield-e2e-"));
const context = await chromium.launchPersistentContext(userData, {
  headless: true,
  channel: "chromium",
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  viewport: { width: 1200, height: 800 },
});

const intercomHits = [];
await context.route("**/*", async (route) => {
  const url = new URL(route.request().url());
  if (!url.protocol.startsWith("http")) return route.continue();
  if (url.hostname === "chatgpt.com") return route.fulfill({ contentType: "text/html", body: CHAT_PAGE });
  if (url.hostname === "claude.ai") return route.fulfill({ contentType: "text/html", body: RICH_PAGE });
  if (url.hostname.endsWith("intercom.io")) {
    intercomHits.push(url.href);
    return route.fulfill({ contentType: "application/javascript", body: "window.__intercom = true;" });
  }
  if (url.hostname === "shop-c.test") {
    if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: shopPage("/legal/privacy").replace(/<script src[^>]*><\/script>/, "") + '<a href="/r/LegalAdviceUK/comments/1/gas">Legal advice thread about gas</a>' });
    if (url.pathname === "/legal/privacy") return route.fulfill({ contentType: "text/html", body: JS_POLICY });
    return route.fulfill({ status: 404, body: "" });
  }
  if (url.hostname === "shop-a.test" || url.hostname === "shop-b.test") {
    if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: shopPage("/privacy") });
    if (url.pathname === "/privacy") return route.fulfill({ contentType: "text/html", body: url.hostname === "shop-a.test" ? POLICY_TRAINS : POLICY_SILENT });
    if (url.pathname === "/terms") return route.fulfill({ status: 404, body: "" });
  }
  return route.abort();
});

let [sw] = context.serviceWorkers();
if (!sw) sw = await context.waitForEvent("serviceworker");
const extId = new URL(sw.url()).host;
await new Promise((r) => setTimeout(r, 1500)); // let onInstalled finish

const setSettings = (patch) =>
  sw.evaluate(async (p) => {
    const cur = (await chrome.storage.local.get("settings")).settings ?? {};
    await chrome.storage.local.set({ settings: { ...cur, ...p } });
  }, patch);

// ------------------------------------------------------------------ Layer 1
const chat = await context.newPage();
await chat.goto("https://chatgpt.com/c/1");
await chat.waitForTimeout(500);
const sent = () => chat.evaluate(() => window.sent.slice());
const composer = () => chat.locator("#prompt-textarea").inputValue();
const dialogOpen = () => chat.evaluate(() => !!document.querySelector("sanity-shield-ui"));
const paste = (text) =>
  chat.evaluate((t) => {
    const ta = document.getElementById("prompt-textarea");
    ta.focus();
    const dt = new DataTransfer();
    dt.setData("text/plain", t);
    ta.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, text);

await check("clean text sends normally", async () => {
  await chat.locator("#prompt-textarea").fill("hello there, how are you?");
  await chat.keyboard.press("Enter");
  await chat.waitForTimeout(200);
  assert((await sent()).join() === "hello there, how are you?", `sent=${JSON.stringify(await sent())}`);
});

await check("warn: a card number stops the send and Cancel keeps the text", async () => {
  await chat.locator("#prompt-textarea").fill("my card is 4111 1111 1111 1111 thanks");
  await chat.keyboard.press("Enter");
  await chat.waitForTimeout(300);
  assert((await sent()).length === 1, "should not have sent");
  assert(await dialogOpen(), "dialog should be open");
  await chat.screenshot({ path: join(shots, "warn-dialog.png") });
  await chat.keyboard.press("Escape");
  await chat.waitForTimeout(100);
  assert((await composer()) === "my card is 4111 1111 1111 1111 thanks", "composer kept");
  assert((await sent()).length === 1, "still not sent");
});

await check("warn: Redact swaps the card for [CARD] and sends", async () => {
  await chat.locator("#prompt-textarea").focus();
  await chat.keyboard.press("Enter");
  await chat.waitForTimeout(300);
  await chat.keyboard.press("Shift+Tab"); // Cancel -> Redact
  await chat.keyboard.press("Enter");
  await chat.waitForTimeout(400);
  const s = await sent();
  assert(s[1] === "my card is [CARD] thanks", `sent=${JSON.stringify(s)}`);
});

await check("warn: clicking the send button is checked too, and Send anyway sends as typed", async () => {
  await chat.locator("#prompt-textarea").fill("reach me at jane@example.com");
  await chat.click("#send");
  await chat.waitForTimeout(300);
  assert((await sent()).length === 2, "click should be stopped");
  await chat.keyboard.press("Shift+Tab");
  await chat.keyboard.press("Shift+Tab"); // -> Send anyway
  await chat.keyboard.press("Enter");
  await chat.waitForTimeout(300);
  const s = await sent();
  assert(s[2] === "reach me at jane@example.com", `sent=${JSON.stringify(s)}`);
});

await check("warn: paste of an API key is held; Paste anyway inserts it", async () => {
  await chat.locator("#prompt-textarea").fill("");
  await paste("debug this: sk-proj-abcdefghijklmnopqrstuvwxyz0123456789ABCD");
  await chat.waitForTimeout(300);
  assert((await composer()) === "", "paste should be held");
  await chat.keyboard.press("Shift+Tab");
  await chat.keyboard.press("Shift+Tab");
  await chat.keyboard.press("Enter");
  await chat.waitForTimeout(300);
  assert((await composer()).includes("sk-proj-"), `composer=${await composer()}`);
  await chat.locator("#prompt-textarea").fill("");
});

await check("block: send stops silently with a badge, no dialog", async () => {
  await setSettings({ mode: "block" });
  await chat.waitForTimeout(300);
  await chat.locator("#prompt-textarea").fill("IBAN GB82 WEST 1234 5698 7654 32");
  await chat.keyboard.press("Enter");
  await chat.waitForTimeout(300);
  assert((await sent()).length === 3, "should not send");
  assert((await composer()).startsWith("IBAN"), "composer kept");
  await chat.screenshot({ path: join(shots, "block-badge.png") });
  await chat.locator("#prompt-textarea").fill("");
});

await check("redact: paste is cleaned automatically", async () => {
  await setSettings({ mode: "redact" });
  await chat.waitForTimeout(300);
  await paste("call me on +1 415-555-0132 tomorrow");
  await chat.waitForTimeout(300);
  assert((await composer()) === "call me on [PHONE] tomorrow", `composer=${await composer()}`);
  await chat.locator("#prompt-textarea").fill("");
});

await check("manuscript: registered in settings, pasted passage triggers warn even in redact mode", async () => {
  const opts = await context.newPage();
  await opts.goto(`chrome-extension://${extId}/options.html#manuscripts`);
  await opts.getByLabel("Manuscript title").first().fill("Luminary");
  await opts.locator("textarea").fill(MANUSCRIPT);
  await opts.getByRole("button", { name: "Protect this manuscript" }).click();
  await opts.getByText("words · added").waitFor({ timeout: 5000 });
  await opts.screenshot({ path: join(shots, "options-manuscripts.png"), fullPage: true });
  const stored = await sw.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    return JSON.stringify(all);
  });
  assert(!stored.includes("Corran Point"), "manuscript text must not be stored");
  await opts.close();
  await chat.bringToFront();
  await chat.waitForTimeout(400);
  await paste("Can you tighten this? The lighthouse at Corran Point had not been lit in forty years, but on the night Mara arrived it burned like a second moon.");
  await chat.waitForTimeout(500);
  assert(await dialogOpen(), "manuscript dialog should open (redact mode falls back to warn)");
  await chat.screenshot({ path: join(shots, "manuscript-dialog.png") });
  // actions: Paste anyway, Remove matching passages, Remove whole excerpt, Cancel. Default style "whole" is the outline button next to Cancel.
  await chat.keyboard.press("Shift+Tab");
  await chat.keyboard.press("Enter");
  await chat.waitForTimeout(300);
  const v = await composer();
  assert(v.startsWith("Can you tighten this?") && v.includes("[MANUSCRIPT: Luminary]") && !v.includes("Corran"), `composer=${v}`);
  await chat.locator("#prompt-textarea").fill("");
  await setSettings({ mode: "warn" });
});

await check("rich editor: Redact replaces text in a contenteditable composer and sends", async () => {
  const rich = await context.newPage();
  await rich.goto("https://claude.ai/new");
  await rich.waitForTimeout(500);
  await rich.click(".ProseMirror");
  await rich.keyboard.type("my key is AKIAIOSFODNN7EXAMPLE ok");
  await rich.keyboard.press("Enter");
  await rich.waitForTimeout(300);
  assert((await rich.evaluate(() => window.sent.length)) === 0, "should hold");
  await rich.keyboard.press("Shift+Tab");
  await rich.keyboard.press("Enter");
  await rich.waitForTimeout(500);
  const s = await rich.evaluate(() => window.sent);
  assert(s[0] === "my key is [API_KEY] ok", `sent=${JSON.stringify(s)}`);
  await rich.close();
});

// ------------------------------------------------------------------ Layer 2 + 3
const tabStateFor = (url) =>
  sw.evaluate(async (u) => {
    const [t] = await chrome.tabs.query({ url: u });
    if (!t) return null;
    return (await chrome.storage.session.get(`tab:${t.id}`))[`tab:${t.id}`] ?? null;
  }, url);

const shopA = await context.newPage();
intercomHits.length = 0;
await shopA.goto("https://shop-a.test/");
await shopA.waitForTimeout(3500);

await check("layer 2: intercom is blocked by default", async () => {
  const loaded = await shopA.evaluate(() => !!window.__intercom);
  assert(!loaded && intercomHits.length === 0, `loaded=${loaded} hits=${intercomHits.length}`);
});

await check("layer 2 + 3: tab report lists the widget; auto-scan quotes the training clause", async () => {
  const st = await tabStateFor("https://shop-a.test/");
  assert(st?.report?.services?.[0]?.id === "intercom" && st.report.services[0].blocked, `report=${JSON.stringify(st?.report)}`);
  const cats = (st?.verdict?.flags ?? []).map((f) => f.category);
  assert(cats.includes("trains_ai") && cats.includes("opt_out"), `flags=${JSON.stringify(st?.verdict)}`);
  assert(st.verdict.optOutUrl === "https://shop-a.test/account/ai", `optOut=${st.verdict.optOutUrl}`);
  assert(!st.mismatch, "no says-vs-does when the policy mentions AI");
});

const shopB = await context.newPage();
await shopB.goto("https://shop-b.test/");
await shopB.waitForTimeout(3500);
await check("says vs does: silent policy + AI widget shows a notice once", async () => {
  const st = await tabStateFor("https://shop-b.test/");
  assert(st?.mismatch?.services?.length === 1, `state=${JSON.stringify(st)}`);
  assert(await shopB.evaluate(() => !!document.querySelector("sanity-shield-ui")), "notice should show");
  await shopB.screenshot({ path: join(shots, "says-vs-does.png") });
});

await check("JS-drawn policy: background says js_only, opening the policy page fills the verdict; forum links ignored", async () => {
  const shopC = await context.newPage();
  await shopC.goto("https://shop-c.test/");
  await shopC.waitForTimeout(3500);
  let st = await tabStateFor("https://shop-c.test/");
  assert(st?.verdict?.problem === "js_only", `first=${JSON.stringify(st?.verdict)}`);
  assert(st.verdict.policies.every((p) => !p.url.includes("/r/")), `links=${JSON.stringify(st.verdict.policies)}`);
  const pol = await context.newPage();
  await pol.goto("https://shop-c.test/legal/privacy");
  await pol.waitForTimeout(3500);
  await shopC.bringToFront();
  const v = await sw.evaluate(async () => (await chrome.storage.local.get("autoVerdicts")).autoVerdicts["shop-c.test"]);
  assert(!v.problem && v.flags.some((f) => f.category === "trains_ai"), `after=${JSON.stringify(v)}`);
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ url: "https://shop-c.test/" }))[0]?.id);
  const popupC = await context.newPage();
  await popupC.setViewportSize({ width: 400, height: 640 });
  await popupC.goto(`chrome-extension://${extId}/popup.html?tabId=${tabId}`);
  await popupC.waitForTimeout(500);
  assert(await popupC.getByText("Says it may train AI on your content").first().isVisible(), "popup shows the verdict");
  await popupC.close();
  await pol.close();
  await shopC.close();
});

await check("layer 2: allowing a widget on one site lets it load there", async () => {
  await setSettings({ allowedServices: { "shop-a.test": ["intercom"] } });
  await shopA.waitForTimeout(500);
  intercomHits.length = 0;
  await shopA.reload();
  await shopA.waitForTimeout(800);
  assert(await shopA.evaluate(() => !!window.__intercom), "intercom should load on shop-a");
  intercomHits.length = 0;
  await shopB.reload();
  await shopB.waitForTimeout(800);
  assert(!(await shopB.evaluate(() => !!window.__intercom)), "still blocked on shop-b");
});

// Popup + options screenshots
const popup = await context.newPage();
await popup.setViewportSize({ width: 400, height: 640 });
for (const [name, url] of [["shop-a", "https://shop-a.test/"], ["shop-b", "https://shop-b.test/"], ["chatgpt", "https://chatgpt.com/c/1"]]) {
  const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({ url: u }))[0]?.id, url);
  await popup.goto(`chrome-extension://${extId}/popup.html?tabId=${tabId}`);
  await popup.waitForTimeout(500);
  await popup.screenshot({ path: join(shots, `popup-${name}.png`), fullPage: true });
}
const opts = await context.newPage();
for (const s of ["protection", "policies", "plan"]) {
  await opts.goto(`chrome-extension://${extId}/options.html#${s}`);
  await opts.waitForTimeout(400);
  await opts.screenshot({ path: join(shots, `options-${s}.png`), fullPage: true });
}

await check("no console errors on extension pages", async () => {
  const errs = [];
  const p = await context.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await p.goto(`chrome-extension://${extId}/options.html#sites`);
  await p.waitForTimeout(400);
  await p.goto(`chrome-extension://${extId}/popup.html`);
  await p.waitForTimeout(400);
  assert(errs.length === 0, errs.join(" | "));
});

await context.close();
console.log(results.join("\n"));
console.log(failures ? `\n${failures} failed` : "\nAll e2e checks passed");
process.exit(failures ? 1 : 0);
