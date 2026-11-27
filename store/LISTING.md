# Chrome Web Store listing: Black Swan

Copy each field into the developer dashboard. Images are in `store/images/`. The package is `store/black-swan-0.4.2.zip`, which git ignores.

## Package

- Upload: `store/black-swan-0.4.2.zip`, built from the current source.
- Store icon: the 128×128 icon inside the package, also `dist/icons/icon-128.png`.

## Store listing tab

**Name:** Black Swan

**Summary** (the manifest description, 101 of 132 characters allowed):
Stops what you type from reaching AI without your say-so. Every check runs on your device.

**Category:** Privacy & Security

**Language:** English

**Description:**

```
Black Swan keeps your private information away from AI, and every check runs on your own device.

BEFORE YOU SEND
On AI chat sites such as ChatGPT, Claude, Gemini, Copilot, Grok, Perplexity, Meta AI and DeepSeek, Black Swan checks what you're about to send. When it finds a card number, a bank account (IBAN), an email address, a phone number, an API key or one of your own private words, it stops the send and shows you what it found. You can redact it, cancel, or send anyway.

FILES TOO
When you attach a document to an AI chat, Black Swan reads its text on your device before the site receives it.

YOUR PRIVATE WORDS
Add the things you'd never want an AI to see, such as client names, project code names or a family member's name. A phrase is caught even when its words are in a different order.

DOES THIS SITE USE AI?
Turn it on for all sites and a small swan reads each site's privacy policy and terms. It shows a green check when it finds no AI use, or a red cross when it finds that your data may train AI or be shared with AI services, with the exact clause quoted. It also tells you when a page loads an AI chat widget that can read what you type.

HIDDEN AI SCRIPTS
Black Swan can block known AI chat widgets and scripts from loading on the sites you visit.

PRIVATE BY DESIGN
• Nothing you type ever leaves your device. The scripts that check your text make no network requests.
• No analytics, no telemetry, no advertising, and no AI.
• Open source under the AGPL-3.0, so you can check every claim: https://github.com/Blackbirdentrepreneur/Sanity-Shield

Black Swan is a Blackbird project: https://black-bird.cc
Policy verdicts report what a policy says. They aren't legal advice.
```

**Screenshots** (1280×800, in this order):
1. `1-card-number.png`
2. `2-uploads.png`
3. `3-swan.png`
4. `4-private-words.png`
5. `5-policies.png`

**Small promo tile** (440×280): `promo-small-440x280.png`
**Marquee promo tile** (1400×560, optional): `promo-marquee-1400x560.png`

**Official URL:** none (this needs black-bird.cc verified in Google Search Console, so skip it for now)
**Homepage URL:** https://black-bird.cc
**Support URL:** https://github.com/Blackbirdentrepreneur/Sanity-Shield/issues

## Privacy tab

**Single purpose:**

```
Black Swan protects the user's private information from AI services. It checks text and files on AI chat sites before they are sent, and it tells the user whether a site's policies allow their data to be used for AI.
```

**Permission justifications:**

| Permission | Justification |
|---|---|
| storage | Saves the user's settings, private words, per-site choices and cached policy verdicts on the device. |
| unlimitedStorage | The cached policy verdicts and the downloaded lists of AI scripts and reviewed sites can grow beyond the default storage quota. Everything stays on the device. |
| declarativeNetRequest | Blocks known AI chat widgets and AI scripts from loading on the sites the user visits, when the user turns on Hidden AI scripts. |
| alarms | Refreshes the AI-script blocklist and the reviewed policy list about once a day. |
| notifications | Tells the user when a policy verdict changes for a site they use (policy change alerts). |
| scripting | Adds Black Swan's checks to sites the user opts into: extra AI sites they add in Settings, and every site once they turn that on. |
| activeTab | Lets the popup show which site the user is on when they click the Black Swan button. |
| Host permissions (AI chat sites and lists.black-bird.cc) | On the listed AI chat sites, Black Swan checks text and files before they're sent. lists.black-bird.cc is where it downloads its AI-script blocklist and reviewed policy list. |
| Optional host permission (all sites) | Requested only when the user clicks "Turn on for all sites". Black Swan then reads each site's privacy policy and terms and shows whether they allow AI use, and reports AI widgets on the page. The checks run locally; page content is never sent to Blackbird or anyone else. |
| management (optional) | Requested only when the user asks for it in Settings. Lists the user's other installed extensions so they can see which ones are able to read the pages they visit. The list stays on the device. |

**Remote code:** No, I am not using remote code. All JavaScript ships in the package. The downloaded lists are JSON data, never code.

**Data usage:** tick none of the data types. Black Swan reads page content and typed text only to check them on the device, and it never sends them to the developer or anyone else. Google counts data as collected only when it leaves the device.

Tick all three certifications:
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** https://black-bird.cc/black-swan/privacy/

## Distribution tab

- **Payments:** Free of charge. Membership isn't live yet. When it is, update this and the "in-app purchases" setting.
- **Visibility:** Unlisted. Only people with the link can install it, which suits testers.
- **Regions:** All regions.

## Before you submit

- [ ] Push Blackbird so the privacy page is live, then open https://black-bird.cc/black-swan/privacy/
- [ ] Forward hello@black-bird.cc to an inbox you read. The listing and the privacy page both point to it.
- [ ] In Account settings, set the publisher name to Blackbird and verify the contact email.
- [ ] Black Swan only asks for the AI chat sites at install; access to every site is optional, which usually means a quicker review.
