Copyright (C) 2026 ALAN ISAAC DOMINGUEZ SERRANO

This project is licensed under the
GNU Affero General Public License v3.0.

See the LICENSE file for details.

# Black Swan

**Stops what you type from reaching AI without your say-so.** Every check runs on your device. Nothing you type or upload ever leaves it.

Black Swan is a free, open-source browser extension from [Blackbird](https://black-bird.cc):

- **On AI chat sites** (ChatGPT, Gemini, Claude, Copilot, Perplexity, Meta AI, DeepSeek, Grok) it warns before you paste, send or upload personal data, card numbers, bank details, passwords, API keys or your own private writing. You choose: send anyway, redact, or cancel.
- **On every other site** it blocks known AI chat widgets and session recorders that can read what you type, and shows what's watching you.
- **For every site** it shows what the privacy policy and terms say about AI, quoting the exact clause, with a link to the opt-out when there is one.

No AI, no tracking, no telemetry. Don't take our word for it: the code is all here.

## What Black Swan can't do

Black Swan acts before text leaves your browser. It can't follow text once a site's server has it, can't stop other extensions from reading a page (it can show you which ones can), and can't read images or scanned PDFs. Policy verdicts report what a policy says, not what a company does, and aren't legal advice.

## Free

Black Swan is free and open source: typing, paste and upload checks, script blocking, automatic policy reading, private words, site rules and the Touch ID check. A paid membership (the human-reviewed policy list and policy change alerts) is planned but switched off for now (`MEMBERSHIP_ENABLED` in `src/shared/config.ts`); turning it on needs a payment service and, on the Mac App Store, In-App Purchase. Developers can build Black Swan themselves; the official versions in the Chrome Web Store and Mac App Store are the ones we sign and keep updated.

## Install

Black Swan is in a private beta. To run it from source:

```sh
bun install
bun run build
```

Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the `dist/` folder. After rebuilding, reload the extension and any open tabs.

## Commands

| Command | What it does |
| --- | --- |
| `bun run build` | Build the extension into `dist/` (not minified, so anyone can read it) |
| `bun run dev` | Build and rebuild on change |
| `bun test` | Unit tests: detectors, checksums, file reading, policy rules |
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
  files/                   Reads files before upload, on the device: zip-based Office (.docx reader in docx.ts)/OpenDocument, PDF text, RTF, plain text.
  policy/analyze.ts        Policy keyword rules (shared with the server via data/policy-rules.json).
  background/              Daily list downloads, declarativeNetRequest rules, auto-scan fetches, membership (licence.ts), policy change alerts, local stats.
  popup/, options/         React UI in the Black Swan theme (tokens in src/ui/).
data/
  policy-rules.json        Keyword rules used by both the extension and the crawler.
  blocklist.json           AI chat and session-replay services (bundled starter list).
  verdicts.json            Reviewed verdicts (empty until the first publish).
server/                    Crawler, review CLI and publisher for the reviewed list. See server/README.md.
```

Network traffic, all from the background worker: the blocklist for everyone and the reviewed verdict list for members (downloaded whole, daily, from `LIST_BASE_URL` in `src/shared/config.ts`), a membership check (`src/background/licence.ts`; a local test switch until payments are wired up), and auto-scan fetches of the current site's own policy pages, without cookies. When a policy only appears after its page's scripts run, Black Swan first reads the text the page carries as data, and as a backup opens the policy in a background tab for a few seconds, reads it and closes it (`src/background/policytab.ts`, can be turned off in settings).

## Not in v1

Company dashboards and fleet policies; Firefox and Edge; AI-based policy reading; text after it reaches a site's server; non-English policies; stopping other extensions (Black Swan only lists the ones that can read every site); reading images or scanned PDFs (no OCR), and redacting inside a file (Black Swan asks instead).

## Safari

Needs a Mac with Xcode (the full app) and Bun.

```sh
sh scripts/safari.sh          # builds dist-safari/ and creates the Xcode project in safari/ (run once)
bun run build:safari          # after code changes; then Run again in Xcode
```

The Safari build leaves out what Safari doesn't support: policy change notifications, which stay in the Alerts page, and the "Other extensions" check, which needs the `management` API.

To try it without a paid account, run the "Black Swan (macOS)" scheme in Xcode with signing set to "Sign to Run Locally". Then, in Safari, turn on Settings → Advanced → "Show features for web developers", choose Develop → Developer Settings → "Allow unsigned extensions", and enable Black Swan in Settings → Extensions. Unsigned extensions are switched off again each time Safari quits. Publishing to the App Store needs the Apple Developer Program.

## Fonts

Black Swan uses the system font stack (`ui-sans-serif, system-ui`), so it never loads web fonts: that would be a network request. Theme tokens live in `docs/theme.css` and are mapped in `src/ui/tokens.ts` and `src/ui/app.css`.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). Please report security problems privately: see [SECURITY.md](SECURITY.md).

## Licence

GNU Affero General Public License v3.0 (AGPL-3.0). See [LICENSE](LICENSE). "Blackbird" and "Black Swan" and their logos are not covered by the code licence.
