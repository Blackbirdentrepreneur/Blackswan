import { describe, expect, test } from "bun:test";
import { htmlToText, unwrapShadowTemplates } from "../src/policy/analyze";
import { isPolicyPage, looksLikePolicyLink } from "../src/policy/links";

const L = (text: string, url: string) => looksLikePolicyLink(text, new URL(url));

describe("policy links", () => {
  test("finds real policy links", () => {
    expect(L("Privacy Policy", "https://www.reddit.com/policies/privacy-policy")).toBe(true);
    expect(L("User Agreement", "https://redditinc.com/policies/user-agreement")).toBe(true);
    expect(L("Terms", "https://example.com/terms")).toBe(true);
    expect(L("Legal", "https://example.com/legal/")).toBe(true);
    expect(L("Privacy", "https://example.com/p/123")).toBe(true);
    expect(L("Your Privacy Choices", "https://example.com/privacy-choices")).toBe(true);
  });
  test("ignores posts and communities that merely contain the words", () => {
    expect(L("r/LegalAdviceUK", "https://www.reddit.com/r/LegalAdviceUK/")).toBe(false);
    expect(L("Gas man fiddled with our gas and we've not had to pay", "https://www.reddit.com/r/LegalAdviceUK/comments/1y43i95/gas_man/")).toBe(false);
    expect(L("Legal advice about my landlord's terms", "https://example.com/forum/legal-terms-question")).toBe(false);
    expect(L("Cookie settings", "https://example.com/privacy/cookies")).toBe(false);
  });
  test("recognises a policy page", () => {
    expect(isPolicyPage(new URL("https://www.reddit.com/policies/privacy-policy"), "Reddit Privacy Policy")).toBe(true);
    expect(isPolicyPage(new URL("https://www.reddit.com/r/LegalAdviceUK/"), "Legal Advice UK")).toBe(false);
  });
});

describe("declarative shadow DOM", () => {
  test("keeps content inside shadowroot templates, drops ordinary templates", () => {
    const html = `<html lang="en"><body><main><policy-page><template shadowrootmode="open"><section>
      <p>We may use the content you post on our platform to train our artificial intelligence models and improve our services.</p>
      <template><p>HIDDEN template text</p></template>
      </section></template></policy-page>
      <p>${"This policy explains what information we collect about you and how we use it. ".repeat(8)}</p></main></body></html>`;
    const t = htmlToText(html, "https://x.test/privacy").text;
    expect(t).toContain("to train our artificial intelligence models");
    expect(t).not.toContain("HIDDEN");
  });
  test("nesting", () => {
    expect(unwrapShadowTemplates('a<template shadowrootmode="open">b<template>c<template>d</template>e</template>f</template>g').replace(/\s+/g, "")).toBe("abfg");
  });
});
