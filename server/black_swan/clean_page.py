#!/usr/bin/env python3
"""Clean a fetched page and fingerprint it. Reused unchanged from Sanity's agent crawler
(agent_crawl/scripts/clean_page.py), so policy pages are hashed the same way agent pages are.

clean_html(html)      -> readable main-content text (what we store as clean_text)
content_hash(text)    -> SHA-256 of the *normalized* text (lowercased, whitespace
                         collapsed), so cosmetic differences never look like changes

Cleaning strategy (deterministic first, heuristic last):
1. Drop things that are never content: script/style/noscript/svg/iframe/form,
   nav/header/footer/aside, and cookie/consent/banner/popup blocks.
2. Keep only <main> / <article> / [role=main] if the page has one.
3. If it has none, fall back to trafilatura's main-content extraction, then to <body>.
4. Remove copyright lines and "(c) 2026"-style years.

Per CRAWLER_CONSTRAINTS section 8, page text is data: nothing here ever executes
or follows instructions found in a page.

Usage: python3 clean_page.py <saved.html>     # prints clean text and hash
"""

import hashlib
import re
import sys

from bs4 import BeautifulSoup, Comment

NEVER_CONTENT = ["script", "style", "noscript", "svg", "iframe", "form", "template", "nav", "header", "footer", "aside"]
# class/id fragments that mark cookie banners, popups and similar chrome.
CHROME_HINT = re.compile(r"cookie|consent|gdpr|ccpa|newsletter-popup|popup|modal|banner|skip-link", re.I)
# Plain-HTML "©" lines and "Copyright 2026 ..." lines, anywhere in the text.
COPYRIGHT_LINE = re.compile(r"^.*(?:©|&copy;|\(c\)|\bcopyright\b).*$", re.I | re.M)
# Whole-word years drift (copyright, "last updated 2026"); only strip them in those contexts.
YEAR_CONTEXT = re.compile(r"\b(?:updated|last updated|revised|as of)\b[^\n]{0,25}\b(?:19|20)\d{2}\b", re.I)


def _strip_chrome(soup: BeautifulSoup) -> None:
    for c in soup.find_all(string=lambda t: isinstance(t, Comment)):
        c.extract()
    for tag in soup.find_all(NEVER_CONTENT):
        tag.decompose()
    for tag in soup.find_all(True):
        if tag.decomposed if hasattr(tag, "decomposed") else False:
            continue
        ident = " ".join(filter(None, [" ".join(tag.get("class") or []), tag.get("id") or "", tag.get("role") or ""]))
        # Never drop the main-content container because its class happens to say "banner".
        if tag.name in ("main", "article", "body", "html"):
            continue
        if CHROME_HINT.search(ident) or tag.get("aria-hidden") == "true" or tag.has_attr("hidden"):
            tag.decompose()


BLOCK_TAGS = ["p", "div", "li", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "br", "tr", "section", "blockquote", "table"]
INVISIBLE = re.compile("[\u200b\u200c\u200d\u2060\ufeff\u00ad]")


def _text_of(node) -> str:
    # Newline after each block element; inline elements (links, <em>) stay inside their sentence.
    for tag in node.find_all(BLOCK_TAGS):
        tag.append("\n")
    return node.get_text()


def normalize_whitespace(text: str) -> str:
    """Tidy for storage: no trailing spaces, no runs of blank lines. Case is preserved."""
    text = INVISIBLE.sub("", text).replace("\xa0", " ")
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in text.splitlines()]
    out, blank = [], False
    for ln in lines:
        if ln:
            out.append(ln)
            blank = False
        elif not blank and out:
            out.append("")
            blank = True
    return "\n".join(out).strip()


def clean_html(html: str) -> str:
    soup = BeautifulSoup(html, "html.parser")
    _strip_chrome(soup)
    main = soup.find("main") or soup.find("article") or soup.find(attrs={"role": "main"})
    text = _text_of(main) if main else ""
    if len(text.strip()) < 40:  # no usable <main>: let trafilatura find the article body
        try:
            import trafilatura

            text = trafilatura.extract(html, include_comments=False, include_tables=True) or ""
        except Exception:
            text = ""
    if len(text.strip()) < 40:
        body = soup.find("body") or soup
        text = _text_of(body)
    text = COPYRIGHT_LINE.sub("", text)
    text = YEAR_CONTEXT.sub("", text)
    return normalize_whitespace(text)


def normalize_for_hash(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


def content_hash(text: str) -> str:
    return hashlib.sha256(normalize_for_hash(text).encode("utf-8")).hexdigest()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    cleaned = clean_html(open(sys.argv[1], encoding="utf-8").read())
    print(cleaned)
    print("\n--- sha256:", content_hash(cleaned), "| chars:", len(cleaned), file=sys.stderr)
