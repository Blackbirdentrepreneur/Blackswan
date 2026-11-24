// Policy analysis with keyword rules only (no AI). Shared rules live in data/policy-rules.json
// and the server crawler applies the same file, so auto-scan and the reviewed list agree.
// Runs in the background worker, which has no DOM, so HTML is handled with plain string rules.
import rulesJson from "../../data/policy-rules.json";
import { decodeXmlEntities } from "../manuscript/docx";
import type { PolicyCategory, PolicyFlag, SiteVerdict } from "../shared/types";

interface RawRules {
  macros: Record<string, string>;
  categories: { id: PolicyCategory; all: string[][]; none: string[] }[];
}

interface CompiledCategory {
  id: PolicyCategory;
  all: RegExp[][];
  none: RegExp[];
}

function expand(pattern: string, macros: Record<string, string>): string {
  let out = pattern;
  for (let i = 0; i < 3 && /\{[A-Z]+\}/.test(out); i++) out = out.replace(/\{([A-Z]+)\}/g, (_, k: string) => macros[k] ?? `{${k}}`);
  return out;
}

export function compileRules(raw: RawRules = rulesJson as unknown as RawRules): CompiledCategory[] {
  return raw.categories.map((c) => ({
    id: c.id,
    all: c.all.map((g) => g.map((p) => new RegExp(expand(p, raw.macros), "i"))),
    none: c.none.map((p) => new RegExp(expand(p, raw.macros), "i")),
  }));
}

const RULES = compileRules();

export function classifySentence(sentence: string, rules = RULES): PolicyCategory | null {
  for (const c of rules) {
    if (c.all.every((group) => group.some((re) => re.test(sentence))) && !c.none.some((re) => re.test(sentence))) return c.id;
  }
  return null;
}

const LINK_MARK = /⟦(\d+)⟧/g;

/**
 * Web components often carry their content in declarative shadow DOM (<template shadowrootmode="open">).
 * Keep what's inside those templates; drop ordinary <template> blocks, which are never shown. Handles nesting.
 */
export function unwrapShadowTemplates(html: string): string {
  const re = /<template\b[^>]*>|<\/template\s*>/gi;
  let out = "";
  let last = 0;
  const stack: { shadow: boolean; start: number }[] = [];
  let dropFrom = -1; // index in html where an ordinary template being dropped began
  for (const m of html.matchAll(re)) {
    const tag = m[0];
    const at = m.index!;
    if (tag[1] !== "/") {
      const shadow = /\bshadowroot(?:mode)?=/i.test(tag);
      if (dropFrom < 0) out += html.slice(last, at);
      if (!shadow && dropFrom < 0) dropFrom = at;
      stack.push({ shadow, start: at });
    } else {
      const open = stack.pop();
      if (dropFrom < 0) out += html.slice(last, at);
      if (open && !open.shadow && open.start === dropFrom) dropFrom = -1;
    }
    out += " ";
    last = at + tag.length;
  }
  if (dropFrom < 0) out += html.slice(last);
  return out;
}

export interface PageText {
  text: string;
  links: string[];
  lang?: string;
  title?: string;
}

/**
 * HTML -> readable text. Drops scripts, styles, nav, header, footer and forms; block elements become
 * line breaks; links are kept as ⟦n⟧ markers so a flagged clause can carry its opt-out link.
 */
export function htmlToText(html: string, baseUrl: string): PageText {
  const lang = html.match(/<html[^>]*\blang=["']?([a-zA-Z-]+)/i)?.[1]?.toLowerCase();
  const title = decodeXmlEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "") || undefined;
  let h = html
    .replace(/<!--[\s\S]*?-->/g, " ");
  h = unwrapShadowTemplates(h).replace(/<(script|style|noscript|svg|template|iframe|nav|header|footer|form|button|select)\b[\s\S]*?<\/\1\s*>/gi, " ");
  const main = h.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? h.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1];
  if (main && main.replace(/<[^>]+>/g, "").trim().length > 400) h = main;
  const links: string[] = [];
  h = h.replace(/<a\b[^>]*\bhref=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, inner: string) => {
    let abs = href;
    try {
      abs = new URL(decodeXmlEntities(href), baseUrl).href;
    } catch {
      return inner;
    }
    if (!/^https?:/.test(abs)) return inner;
    links.push(abs);
    return `${inner}⟦${links.length - 1}⟧`;
  });
  h = h
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|tr|td|th|section|blockquote|table|dd|dt|dl)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decodeXmlEntities(h.replace(/&nbsp;/g, " "))
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text, links, lang, title };
}

/** Split into sentences, keeping each sentence's exact text. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const block of text.split(/\n+/)) {
    const parts = block.split(/(?<=[.!?;])\s+(?=["“(]?[A-Z0-9])/);
    for (const p of parts) {
      const s = p.trim();
      if (s.length >= 25) out.push(s);
    }
  }
  return out;
}

const COMMON_EN = /\b(the|and|of|to|we|you|your|information|data|our|with|for|that|this|may)\b/gi;

/** Rough English check: enough common English words per 100 words. */
export function looksEnglish(text: string, lang?: string): boolean {
  if (lang && !lang.startsWith("en")) return false;
  const words = text.split(/\s+/).slice(0, 2000);
  if (words.length < 50) return true;
  const hits = (words.join(" ").match(COMMON_EN) ?? []).length;
  return hits / words.length > 0.08;
}

/** Link that opens the policy and scrolls to the clause (browser text fragments). */
export function clauseLink(url: string, quote: string): string {
  const words = quote.replace(/\s+/g, " ").trim().split(" ");
  const enc = (s: string) => encodeURIComponent(s).replace(/-/g, "%2D");
  const base = url.split("#")[0];
  if (words.length <= 8) return `${base}#:~:text=${enc(words.join(" "))}`;
  return `${base}#:~:text=${enc(words.slice(0, 5).join(" "))},${enc(words.slice(-4).join(" "))}`;
}

const MAX_PER_CATEGORY = 3;

export function analyzePolicy(page: PageText, url: string): PolicyFlag[] {
  const flags: PolicyFlag[] = [];
  const count: Partial<Record<PolicyCategory, number>> = {};
  for (const s of sentences(page.text)) {
    const plain = s.replace(LINK_MARK, "").replace(/\s+/g, " ").trim();
    const cat = classifySentence(plain);
    if (!cat) continue;
    if ((count[cat] ?? 0) >= MAX_PER_CATEGORY) continue;
    if (flags.some((f) => f.quote === plain)) continue;
    count[cat] = (count[cat] ?? 0) + 1;
    const linkIdx = [...s.matchAll(LINK_MARK)].map((m) => +m[1]);
    const flag: PolicyFlag = { category: cat, quote: plain, url };
    if (cat === "opt_out" && linkIdx.length) flag.link = page.links[linkIdx[0]];
    flags.push(flag);
  }
  return flags;
}

export type Level = "trains_ai" | "shares_ai" | "ai_features" | "mentions_ai" | "none" | "unknown";

export const LEVEL_TEXT: Record<Level, string> = {
  trains_ai: "Says it may train AI on your content",
  shares_ai: "Says it may share with AI companies",
  ai_features: "Uses AI features",
  mentions_ai: "Mentions AI",
  none: "No AI mention found",
  unknown: "Not checked",
};

const ORDER: Level[] = ["trains_ai", "shares_ai", "ai_features", "mentions_ai"];

/** Every level present, most serious first. "none" when the policy was read and nothing matched. */
export function levelsOf(v: SiteVerdict | undefined): Level[] {
  if (!v || v.problem) return ["unknown"];
  const present = ORDER.filter((l) => v.flags.some((f) => f.category === l));
  return present.length ? present : ["none"];
}

/** Says vs does: the policy is silent on AI (or only mentions it), yet the page loads an AI chat widget. */
export function policySilentOnAi(v: SiteVerdict | undefined): boolean {
  if (!v || v.problem) return false;
  return !v.flags.some((f) => f.category === "trains_ai" || f.category === "shares_ai" || f.category === "ai_features");
}
