# App Store listing: Black Swan for Safari (Mac)

Mac first. The Xcode project also has an iPhone and iPad app, which needs its own screenshots and testing on a device, so leave it for a later version.

## Before you start

1. **Join the Apple Developer Program** at https://developer.apple.com/programs/enroll/ ($99 a year).
   - Enrolling as an **individual** is quickest, but the App Store will show your legal name as the seller.
   - To show **Blackbird** instead, you need to enrol as an organisation. That needs a registered company and a free D-U-N-S number, and it takes longer.
2. **Test the Mac build in Safari first**, using the steps in the README.

## Xcode

1. Open `safari/Black Swan/Black Swan.xcodeproj`.
2. For both **macOS** targets (the app and the extension), go to Signing & Capabilities: choose your **Team** and keep "Automatically manage signing" ticked.
3. Choose the **Black Swan (macOS)** scheme and set the destination to **Any Mac**.
4. Choose Product → **Archive**. When it finishes, the Organizer opens.
5. Click **Distribute App**, then **App Store Connect**, then **Upload**.

Each new upload needs a higher build number. Change it under the app target → General → Build. The version number (0.4.2) follows the extension.

## App Store Connect

Go to https://appstoreconnect.apple.com, then Apps → **+ New App**.

- **Platforms:** macOS
- **Name:** Black Swan. If the name is taken, use "Black Swan: AI Privacy Guard".
- **Primary language:** English (U.S.)
- **Bundle ID:** cc.black-bird.blackswan. It appears in the list once Xcode has signed with your team.
- **SKU:** blackswan-mac

### App information

- **Subtitle** (30 characters): Keep private data away from AI
- **Category:** Productivity, with Utilities as the secondary category
- **Content rights:** No third-party content
- **Age rating:** answer "None" to every question, which gives 4+

### Pricing and availability

Free, in all countries.

### App privacy

- **Privacy policy URL:** https://black-bird.cc/black-swan/privacy/
- **Data collection:** choose "No, we do not collect data from this app", which shows as **Data Not Collected**. Apple only counts data that leaves the device. Black Swan reads pages and text on the device and never sends them anywhere.

### Version page (0.4.2)

**Screenshots** (Mac, 1280×800): upload `store/images/1-card-number.png` through `5-policies.png`.

**Promotional text** (170 characters):
```
Black Swan stops card numbers, bank details and your private words from reaching AI chats, and tells you when a site's policy lets your data train AI.
```

**Description:**
```
Black Swan keeps your private information away from AI. Every check runs on your Mac.

BEFORE YOU SEND
On AI chat sites, Black Swan checks what you're about to send. When it finds a card number, a bank account (IBAN), an email address, a phone number, an API key or one of your own private words, it stops the send and shows you what it found. You can redact it, cancel, or send anyway.

FILES TOO
When you attach a document to an AI chat, Black Swan reads its text on your Mac before the site receives it.

YOUR PRIVATE WORDS
Add the things you'd never want an AI to see, such as client names, project code names or a family member's name. A phrase is caught even when its words are in a different order.

DOES THIS SITE USE AI?
Turn it on for all sites and a small swan reads each site's privacy policy and terms. It shows a green check when it finds no AI use, or a red cross when it finds that your data may train AI or be shared with AI services, with the exact clause quoted. It also tells you when a page loads an AI chat widget that can read what you type.

HIDDEN AI SCRIPTS
Black Swan can block known AI chat widgets and scripts from loading on the sites you visit.

PRIVATE BY DESIGN
• Nothing you type ever leaves your Mac.
• No analytics, no telemetry, no advertising and no AI.
• Open source under the AGPL-3.0, so you can check every claim.

After installing, open Black Swan once, then turn it on in Safari → Settings → Extensions.

Policy verdicts report what a policy says. They aren't legal advice.
```

**Keywords** (100 characters). Apple rejects other companies' names here, so there are none:
```
AI,privacy,redact,personal data,leak,policy,chatbot,security,PII,blocker,terms,protect,private
```

- **Support URL:** https://github.com/Blackbirdentrepreneur/Sanity-Shield/issues
- **Marketing URL:** https://black-bird.cc
- **Copyright:** 2026 Alan Isaac Dominguez Serrano. Use Blackbird instead if you enrol as an organisation.
- **Build:** choose the build you uploaded from Xcode. It can take 10–30 minutes to appear after upload.

**App Review information.** Sign-in required: no. Notes:
```
Black Swan is a Safari web extension. To test: open the app, then turn on Black Swan in Safari Settings → Extensions. Open chatgpt.com, allow Black Swan there when Safari asks, type the test card number 4111 1111 1111 1111 and press send: Black Swan stops the send and shows a dialog. To check other sites, click the Black Swan button on any site and choose "Turn on for all sites"; a small swan then appears in the top right and reports what the site's privacy policy says about AI. All checks run on the device; the extension sends nothing typed or browsed anywhere.
```

Then click **Add for Review** and **Submit**. A first review usually takes a day or two.
