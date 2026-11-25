# Sanity Shield privacy policy

_Draft for review. Last updated 24 November 2026._

Sanity Shield is built so that you don't have to trust us: the code is public and every claim below can be checked in it.

## What you type

Nothing you type ever leaves your device. Shield reads text you paste or send on AI chat sites only to check it, on your computer, using fixed patterns and checksums. The scripts that do this (`src/content/`) make no network requests, and the build refuses to produce them if they contain any network call. Shield never puts typed text in a message, a log or storage.

## Files you upload

When you attach a file on an AI site (by choosing it, dropping it or pasting it), Shield reads its text on your device and checks it with the same rules before the site gets it. The file is never uploaded anywhere by Shield, and its text isn't kept after the check. Images and scanned PDFs can't be read, so Shield can't check them.

## Manuscripts

When you protect a manuscript, Shield splits it into overlapping 8-word passages and stores a short hash of each, mixed with a random value made for your install. The text itself is discarded as soon as the hashes are made. Hashes can't be turned back into the book, and they match nothing outside your browser.

## What Shield stores on your device

Your settings, manuscript hashes, private words (Pro), sites where you allowed a widget, cached policy verdicts, monthly catch counts (Pro), and, if you use policy change alerts (Pro), the list of reviewed sites you've visited. All of it is in your browser's extension storage and never leaves it. Removing the extension deletes it.

## What Shield downloads

The background part of Shield makes only these requests:

1. **The reviewed policy list** and **the AI-script blocklist**, about once a day. Each is downloaded whole, with no cookies, so Sanity's server never learns which sites you visit.
2. **A Pro licence check**, once accounts exist. It sends only a licence token, never anything you typed or browsed.
3. **Auto-check of a site's policy.** For a site that isn't on the reviewed list, Shield opens that site's own privacy and terms pages from your browser, without your cookies, and checks them on your device. You're already on that site, so this tells it nothing new. Some policies only appear after the page's scripts run; for those, Shield first reads the text the page carries for its scripts, and if that isn't enough it opens the policy in a tab next to yours for a few seconds, reads it on your device and closes it. That is an ordinary visit to the site's policy page, the same as clicking its Privacy link. You can turn this off in Settings → Policy verdicts.

## What Shield doesn't do

No analytics, no telemetry, no advertising, no AI. If anonymous usage stats are ever added, they will be off unless you turn them on.

## Limits

Shield can only act before text leaves your browser. It can't follow text once a site's server has it, and it can't stop another installed extension from reading a page (it can show you which ones are able to).

## Accounts

Shield Free and Shield Pro will each have a Shield account, separate from Sanity. Sanity Pro subscribers unlock Shield Pro by linking their Sanity login. The account is never connected to anything you type.

## Contact

hello@sanityquery.com
