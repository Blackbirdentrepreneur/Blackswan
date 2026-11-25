# Sanity Shield

A browser extension that stops what you type from reaching AI without your say-so.

- **AI chat sites** (ChatGPT, Gemini, Claude, Copilot, Perplexity, Meta AI, DeepSeek, Grok): warns, blocks or redacts personal data, card numbers, IBANs, passwords, API keys and manuscript text on paste and on send, and checks files before they're uploaded (Word, Excel, PowerPoint, OpenDocument, PDF, RTF, text and code files), all on the device.
- **Every other site**: blocks known AI chat widgets and session-recording scripts that can read keystrokes before you submit, and shows a "what's watching you" report.
- **Site policies**: shows what a site's terms and privacy policy say about AI, quoting the exact clause, with a link to its AI opt-out when there is one.

**Golden rule: nothing a user types ever leaves their device.** Every check on typed text runs locally, in content scripts that make no network requests. The build fails if those scripts contain any network API (see `scripts/build.ts`).

Shield is a standalone product marketed under [Sanity](https://sanityquery.com). It has Free and Pro tiers; Sanity Pro includes Shield Pro.

## Try it in Chrome

```sh
bun install
bun run build
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the `dist/` folder.
`bun run dev` rebuilds on every change; click the reload icon on the extension card to pick it up.

## Commands

| Command | What it does |
| --- | --- |
| `bun run build` | Build the extension into `dist/` (not minified, so anyone can read it) |
| `bun run dev` | Build and rebuild on change |
| `bun test` | Unit tests: detectors, checksums, manuscript fingerprints, .docx reading, policy rules |
| `bun run test:e2e` | Loads `dist/` in Chromium and drives fake AI and shop pages (offline). Needs `npx playwright install chromium` once |
| `bun run typecheck` | TypeScript check |
| `bun run zip` | Build and zip `dist/` for the Chrome Web Store |
| `cd server && python3 -m pytest tests` | List-server tests |

## How it's built

```
src/
  content/ai-guard.ts      Layer 1. Runs on AI sites. Paste/send interception, Warn dialog, Block badge, Redact.
  content/ai-sites.ts      The AI sites and their composer/send selectors. Fix a site here when it redesigns.
  content/page-watch.ts    Runs on every site: finds AI/recording scripts on the page and the site's policy links.
  detect/                  Rules for emails, phones, addresses, cards (Luhn), IBANs (mod-97), keys, entropy, private words.
  manuscript/              8-word chunk fingerprints (SHA-256, truncated, salted per install) and a .docx reader.
  files/                   Reads files before upload, on the device: zip-based Office/OpenDocument, PDF text, RTF, plain text.
  policy/analyze.ts        Policy keyword rules (shared with the server via data/policy-rules.json).
  background/              Daily list downloads, declarativeNetRequest rules, auto-scan fetches, Pro alerts, local stats.
  popup/, options/         React UI in the sanityquery.com style (tokens in src/ui/).
data/
  policy-rules.json        Keyword rules used by both the extension and the crawler.
  blocklist.json           AI chat and session-replay services (bundled starter list).
  verdicts.json            Reviewed verdicts (empty until the first publish).
server/                    Crawler, review CLI and publisher for the reviewed list. See server/README.md.
```

Network traffic, all from the background worker: the verdict list and blocklist (downloaded whole, daily, from `LIST_BASE_URL` in `src/shared/config.ts`), a Pro licence check (stubbed: Pro is a local toggle for now), and auto-scan fetches of the current site's own policy pages, without cookies. When a policy only appears after its page's scripts run, Shield first reads the text the page carries as data, and as a backup opens the policy in a background tab for a few seconds, reads it and closes it (`src/background/policytab.ts`, can be turned off in settings).

## Not in v1

Company dashboards and fleet policies; Firefox and Edge; AI-based policy reading; text after it reaches a site's server; non-English policies; stopping other extensions (Shield only lists the ones that can read every site); reading images or scanned PDFs (no OCR), and redacting inside a file (Shield asks instead).

## Safari

Port with Apple's converter once Chrome is stable:

```sh
xcrun safari-web-extension-converter dist --app-name "Sanity Shield" --bundle-identifier com.sanityquery.shield
```

This needs the Apple Developer Program. Safari supports `declarativeNetRequest` and `storage.session`; check `chrome.scripting.registerContentScripts` (Pro extra sites) and the optional `management` permission, which Safari does not offer.

## Fonts

sanityquery.com loads Fraunces and Source Sans 3 from Google Fonts. The extension can't (that would be a network request), so it uses them only if installed and otherwise falls back to Georgia and the system font. To ship them, add the OFL font files to `src/assets/fonts/` and point `src/ui/fonts.css` at them.

## Licence

MIT. See [LICENSE](LICENSE).
