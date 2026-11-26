import json
from pathlib import Path

import pytest

import crawl
import publish
from black_swan import fetch_page, rules, store

ROOT = Path(__file__).resolve().parents[2]
CASES = json.loads((ROOT / "tests" / "fixtures" / "policy-cases.json").read_text())["cases"]


@pytest.mark.parametrize("sentence,want", CASES)
def test_rules_match_the_extension(sentence, want):
    assert rules.classify_sentence(sentence) == want


POLICY_V1 = """<html lang="en"><head><title>Privacy</title></head><body><nav>Menu AI features</nav><main>
<h1>Privacy Policy</h1>
<p>This privacy policy explains how we collect, use and share information about you when you use our writing tools and website.</p>
<p>We use machine learning to suggest edits to the documents you write in the editor.</p>
<p>We share your email address with our payment processor so we can bill you for your plan each month.</p>
<p>We keep your information while your account is open and for a reasonable time afterwards to meet legal obligations.</p>
</main><footer>(c) 2026</footer></body></html>"""

POLICY_V2 = POLICY_V1.replace(
    "</main>",
    '<p>We may use the documents you write to train our generative AI models. You can opt out of AI training in <a href="/settings/ai">your settings</a> at any time.</p></main>',
)


class FakeResult:
    def __init__(self, body):
        self.status, self.body, self.etag, self.last_modified, self.note = 200, body, None, None, None


@pytest.fixture
def sandbox(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "STATE", tmp_path / "state")
    monkeypatch.setattr(store, "REVIEW", tmp_path / "review")
    monkeypatch.setattr(store, "OUT", tmp_path / "out")
    monkeypatch.setattr(publish, "OUT", tmp_path / "out")
    sites = tmp_path / "sites.json"
    sites.write_text(json.dumps({"sites": [{"site": "writer.test", "name": "Writer", "approved": True, "policies": [{"kind": "privacy", "url": "https://writer.test/privacy"}]}]}))
    monkeypatch.setattr(store, "SITES", sites)
    return tmp_path


def test_pipeline_crawl_review_publish(sandbox, monkeypatch):
    page = {"html": POLICY_V1}
    monkeypatch.setattr(fetch_page, "fetch_conditional", lambda url, etag=None, lm=None: FakeResult(page["html"]))
    site = store.load_sites()[0]

    # 1. baseline crawl: one ai_features clause, pending -> site not published yet
    crawl.crawl_site(site)
    rev = store.load_review("writer.test")
    assert [c["category"] for c in rev["clauses"]] == ["ai_features"]
    verdicts, skipped, _ = publish.build()
    assert verdicts["sites"] == {} and skipped

    # 2. approve -> published, quote verified against the snapshot, not marked new
    for c in rev["clauses"]:
        c["status"] = "approved"
    store.save_review("writer.test", rev)
    verdicts, _, dropped = publish.build()
    v = verdicts["sites"]["writer.test"]
    assert not dropped and v["reviewed"] and v["flags"][0]["quote"].startswith("We use machine learning")
    assert "isNew" not in v["flags"][0]

    # 3. policy changes: new training + opt-out clauses arrive pending; old decision kept
    page["html"] = POLICY_V2
    r = crawl.crawl_site(site)
    assert r["changed"] and r["pending"] == 2
    rev = store.load_review("writer.test")
    for c in rev["clauses"]:
        if c["status"] == "pending":
            c["status"] = "approved"
    store.save_review("writer.test", rev)
    verdicts, _, dropped = publish.build()
    v = verdicts["sites"]["writer.test"]
    cats = {f["category"]: f for f in v["flags"]}
    assert set(cats) == {"ai_features", "trains_ai", "opt_out"}
    assert cats["trains_ai"].get("isNew") and not cats["ai_features"].get("isNew")
    assert v["optOutUrl"] == "https://writer.test/settings/ai"
    assert v["changedAt"] > v.get("baselineAt", "")

    # 4. a tampered quote is dropped by the quote check
    rev = store.load_review("writer.test")
    rev["clauses"][0]["quote"] = "We sell everything to AI companies."
    store.save_review("writer.test", rev)
    _, _, dropped = publish.build()
    assert dropped


def test_shadow_dom_policy_is_read():
    html = """<html lang="en"><body><main><policy-page><template shadowrootmode="open">
    <p>We may use the content you post on our platform to train our artificial intelligence models.</p>
    </template></policy-page></main></body></html>"""
    page = rules.policy_text(html, "https://x.test/privacy")
    assert [f["category"] for f in rules.analyze(page, "https://x.test/privacy")] == ["trains_ai"]


def test_policy_carried_in_page_data_is_read():
    prose = "We may use the content you post on our services to train our artificial intelligence models and to improve our features."
    data = {"props": {"pageProps": {"body": f'<p>{prose}</p><p>You can opt out of AI training in <a href="/settings/ai">settings</a> at any time you like.</p>'}}}
    html = f'<html lang="en"><body><div id="__next"></div><script id="__NEXT_DATA__" type="application/json">{json.dumps(data)}</script></body></html>'
    page = rules.policy_text(html, "https://x.test/privacy")
    assert prose in page["text"]
    cats = [f["category"] for f in rules.analyze(page, "https://x.test/privacy")]
    assert cats == ["trains_ai", "opt_out"]
    assert page["links"] == ["https://x.test/settings/ai"]


def test_compressed_pages_are_read():
    """Twitch sent gzip unasked; the crawler must undo it instead of reading bytes as text."""
    import gzip as gz

    from black_swan import fetch_page

    class Resp:
        def __init__(self, raw, enc):
            self.raw, self.headers = raw, {"Content-Encoding": enc}

        def read(self):
            return self.raw

    text = "We may use your content to train our AI models."
    assert fetch_page._read(Resp(gz.compress(text.encode()), "gzip")) == text
    assert fetch_page._read(Resp(gz.compress(text.encode()), "")) == text  # gzip without the header
    assert fetch_page._read(Resp(text.encode(), "")) == text


def test_wrapped_lines_join_into_one_sentence():
    text = "Sources for us, as necessary to provide certain functions, such as storage, content delivery,\nfoundation model training and optimization, analytics, customer and technical support.\nContact us."
    assert rules.sentences(text)[0] == "Sources for us, as necessary to provide certain functions, such as storage, content delivery, foundation model training and optimization, analytics, customer and technical support."
    # Short list items stay apart.
    items = "Don't do these things:\nphishing\ncreating fake accounts or content\nmisleading others into thinking that generative AI content was created by a human"
    assert "phishing" not in rules.sentences(items)[-1]


def test_publish_skips_unapproved_sites_and_thin_no_ai_verdicts(sandbox, monkeypatch):
    """Twitch (no longer approved) and iCloud (a 234-word hub page) must not show "No AI mention found"."""
    page = {"html": POLICY_V1}
    monkeypatch.setattr(fetch_page, "fetch_conditional", lambda url, etag=None, lm=None: FakeResult(page["html"]))
    site = store.load_sites()[0]
    crawl.crawl_site(site)
    rev = store.load_review("writer.test")
    for c in rev["clauses"]:
        c["status"] = "rejected"  # no AI clauses left
    store.save_review("writer.test", rev)
    verdicts, skipped, _ = publish.build()
    assert "writer.test" not in verdicts["sites"] and any("too little" in s for s in skipped)

    monkeypatch.setattr(publish, "MIN_WORDS_FOR_NONE", 10)
    assert "writer.test" in publish.build()[0]["sites"]

    cfg = json.loads(store.SITES.read_text())
    cfg["sites"][0]["approved"] = False
    store.SITES.write_text(json.dumps(cfg))
    verdicts, skipped, _ = publish.build()
    assert "writer.test" not in verdicts["sites"] and any("not approved" in s for s in skipped)
