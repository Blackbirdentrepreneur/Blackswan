"""Keyword rules for policy verdicts: the Python side of data/policy-rules.json.

The extension's auto-scan (src/policy/analyze.ts) applies the same JSON file, and both are tested
against tests/fixtures/policy-cases.json, so a reviewed verdict and an auto-checked one agree.
No AI anywhere: just regular expressions.
"""

import json
import re
from pathlib import Path

from bs4 import BeautifulSoup, Comment

from . import clean_page

ROOT = Path(__file__).resolve().parents[2]
RULES_PATH = ROOT / "data" / "policy-rules.json"
MAX_PER_CATEGORY = 3
LINK_MARK = re.compile(r"⟦(\d+)⟧")


def _expand(pattern: str, macros: dict) -> str:
    for _ in range(3):
        if not re.search(r"\{[A-Z]+\}", pattern):
            break
        pattern = re.sub(r"\{([A-Z]+)\}", lambda m: macros.get(m.group(1), m.group(0)), pattern)
    return pattern


def load_rules(path: Path = RULES_PATH):
    raw = json.loads(path.read_text())
    macros = raw["macros"]
    return [
        {
            "id": c["id"],
            "all": [[re.compile(_expand(p, macros), re.I) for p in group] for group in c["all"]],
            "none": [re.compile(_expand(p, macros), re.I) for p in c["none"]],
        }
        for c in raw["categories"]
    ]


RULES = load_rules()


def classify_sentence(sentence: str, rules=RULES):
    for c in rules:
        if all(any(r.search(sentence) for r in group) for group in c["all"]) and not any(r.search(sentence) for r in c["none"]):
            return c["id"]
    return None


def policy_text(html: str, base_url: str):
    """Readable text with links kept as ⟦n⟧ markers (same idea as htmlToText in the extension).

    Uses clean_page's chrome stripping (nav, footer, cookie banners) from Sanity's crawler.
    """
    from urllib.parse import urljoin

    soup = BeautifulSoup(html, "html.parser")
    lang = (soup.html.get("lang") if soup.html else None) or ""
    title = soup.title.get_text(strip=True) if soup.title else ""
    # Keep content carried in declarative shadow DOM (web components), as the extension does.
    shadow = [t for t in soup.find_all("template") if t.has_attr("shadowrootmode") or t.has_attr("shadowroot")]
    if shadow:
        for t in shadow:
            t.unwrap()
        soup = BeautifulSoup(str(soup), "html.parser")  # re-parse: get_text() skips unwrapped nodes otherwise
    clean_page._strip_chrome(soup)
    main = soup.find("main") or soup.find("article") or soup.find(attrs={"role": "main"}) or soup.find("body") or soup
    links = []
    for a in main.find_all("a", href=True):
        href = a["href"]
        if href.startswith("#"):
            continue
        absolute = urljoin(base_url, href)
        if not absolute.startswith(("http://", "https://")):
            continue
        links.append(absolute)
        a.append(f"⟦{len(links) - 1}⟧")
    text = clean_page.normalize_whitespace(clean_page._text_of(main))
    return {"text": text, "links": links, "lang": lang.lower(), "title": title}


_SPLIT = re.compile(r"(?<=[.!?;])\s+(?=[\"“(]?[A-Z0-9])")


def sentences(text: str):
    out = []
    for block in re.split(r"\n+", text):
        for part in _SPLIT.split(block):
            s = part.strip()
            if len(s) >= 25:
                out.append(s)
    return out


def analyze(page: dict, url: str, max_per_category: int = MAX_PER_CATEGORY):
    flags, count = [], {}
    for s in sentences(page["text"]):
        plain = re.sub(r"\s+", " ", LINK_MARK.sub("", s)).strip()
        cat = classify_sentence(plain)
        if not cat or count.get(cat, 0) >= max_per_category or any(f["quote"] == plain for f in flags):
            continue
        count[cat] = count.get(cat, 0) + 1
        flag = {"category": cat, "quote": plain, "url": url}
        idx = [int(m.group(1)) for m in LINK_MARK.finditer(s)]
        if cat == "opt_out" and idx:
            flag["link"] = page["links"][idx[0]]
        flags.append(flag)
    return flags


def plain_text(page: dict) -> str:
    """Policy text without link markers, used to check that every published quote really appears."""
    return re.sub(r"\s+", " ", LINK_MARK.sub("", page["text"]))
