# Black Swan privacy policy

_Last updated 27 November 2026._

Black Swan is built so that you don't have to trust us: the code is public and every claim below can be checked in it.

## What you type

Nothing you type ever leaves your device. Black Swan reads text you paste or send on AI chat sites only to check it, on your computer, using fixed patterns and checksums. The scripts that do this (`src/content/`) make no network requests, and the build refuses to produce them if they contain any network call. Black Swan never puts typed text in a message, a log or storage.

## Files you upload

When you attach a file on an AI site (by choosing it, dropping it or pasting it), Black Swan reads its text on your device and checks it with the same rules before the site gets it. The file is never uploaded anywhere by Black Swan, and its text isn't kept after the check. Images and scanned PDFs can't be read, so Black Swan can't check them.

## What Black Swan stores on your device

Your settings, private words, sites where you allowed a widget, cached policy verdicts, monthly catch counts, and, if you're a member using policy change alerts, the list of reviewed sites you've visited. All of it is in your browser's extension storage and never leaves it. Removing the extension deletes it.

## What Black Swan downloads

The background part of Black Swan makes only these requests:

1. **The AI-script blocklist** and, for members, **the reviewed policy list**, about once a day. Each is downloaded whole, with no cookies, so the server never learns which sites you visit. A member's download carries only a licence id, to check membership.
2. **A membership check**, for members, through the payment service. It sends only a licence id, never anything you typed or browsed.
3. **Auto-check of a site's policy**, only if you turn Black Swan on for all sites. For each site you visit (for members, each site that isn't on the reviewed list), Black Swan opens that site's own privacy and terms pages from your browser, without your cookies, and checks them on your device. You're already on that site, so this tells it nothing new. Some policies only appear after the page's scripts run; for those, Black Swan first reads the text the page carries for its scripts, and if that isn't enough it opens the policy in a tab next to yours for a few seconds, reads it on your device and closes it. That is an ordinary visit to the site's policy page, the same as clicking its Privacy link. You can turn this off in Settings → Policy verdicts.

## Access to sites

When installed, Black Swan can only access the AI chat sites it protects. Reading every other site is off until you choose "Turn on for all sites", and you can turn it off again in Settings → Policy verdicts.

## Touch ID check

If you turn on "Ask for Touch ID", Black Swan asks for Touch ID (or your Mac's password) before anything that lowers protection. In Chrome, it creates a passkey that Chrome or iCloud Keychain keeps behind Touch ID, and stores only that passkey's public key on your device. In Safari, the Black Swan Mac app asks macOS directly, and the only thing passed to it is the reason shown in the prompt. Your fingerprint never reaches Black Swan: macOS keeps it.

## What Black Swan doesn't do

No analytics, no telemetry, no advertising, no AI. If anonymous usage stats are ever added, they will be off unless you turn them on.

## Limits

Black Swan can only act before text leaves your browser. It can't follow text once a site's server has it, and it can't stop another installed extension from reading a page (it can show you which ones are able to).

## Membership

Everything that runs on your device is free. Membership pays for the human-reviewed policy list and policy change alerts. Payment is handled by a payment service; Black Swan only learns whether this install's licence is active. Membership is never connected to anything you type or the sites you visit.

## Contact

hello@black-bird.cc
