#!/usr/bin/env python3
"""Compliant single-page fetcher, reused from Sanity's agent crawler (agent_crawl/scripts/fetch_page.py).

Black Swan changes: the User-Agent names Black Swan's own bot. Everything else is unchanged and
follows the same politeness rules as Sanity's crawler (CRAWLER_CONSTRAINTS.md):
- identifies itself with the SanityQueryBot User-Agent (never a fake browser UA)
- checks robots.txt before the first fetch to a domain
- 1 request / 3s per domain, one at a time
- 429/503 -> wait 60s, retry once, then give up on that domain for this run
- 401/403 -> stop that domain for this run, don't try to get around it

Usage:
    python3 fetch_page.py <url>            # fetch a page (robots-checked)
    python3 fetch_page.py <url> --robots   # just print the robots.txt verdict for <url>
"""

import ipaddress
import os
import socket
import ssl
import sys
import time
import urllib.error
import urllib.parse
import gzip
import urllib.request
import zlib
import urllib.robotparser
from urllib.parse import urlparse

import certifi

# Contact comes from the environment (CRAWLER_CONTACT_EMAIL) so it can change
# without a code edit; the fallback is only for the old one-off scripts.
USER_AGENT = (
    "BlackSwanBot/1.0 (+https://sanityquery.com; contact: "
    + os.environ.get("CRAWLER_CONTACT_EMAIL", "agents@sanityquery.com")
    + ")"
)
MIN_DELAY_SECONDS = 3
_last_fetch_at = {}  # domain -> monotonic time of last request
_robots_cache = {}  # domain -> RobotFileParser, or None if unreadable (constraints section 2)
_blocked_domains = set()  # domains we stopped fetching for this run (401/403/repeat 429/503)
_SSL_CONTEXT = ssl.create_default_context(cafile=certifi.where())


def _host_key(host: str) -> str:
    """Host compared case-insensitively and without a leading www., so www/non-www are 'the same site'."""
    host = (host or "").lower().split(":")[0]
    return host[4:] if host.startswith("www.") else host


def is_public_host(host: str) -> bool:
    """False for hosts that resolve to loopback/private/link-local/reserved addresses (SSRF guard)."""
    try:
        infos = socket.getaddrinfo(host, None)
    except OSError:
        return False
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast or ip.is_unspecified:
            return False
    return True


class _SafeRedirects(urllib.request.HTTPRedirectHandler):
    """Follow a redirect only if it stays on the same site (www-insensitive), uses http(s),
    lands on a public IP, is not a blocked domain, and robots.txt allows the new path.
    Anything else is refused: urllib then raises the 3xx as an HTTPError and the caller
    records it as a failed check instead of fetching an unvetted URL."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        old, new = urlparse(req.full_url), urlparse(urllib.parse.urljoin(req.full_url, newurl))
        if new.scheme not in ("http", "https") or _host_key(new.netloc) != _host_key(old.netloc):
            return None
        if new.netloc in _blocked_domains or not is_public_host(new.hostname or ""):
            return None
        if not robots_allows(new.geturl()):
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_OPENER = urllib.request.build_opener(urllib.request.HTTPSHandler(context=_SSL_CONTEXT), _SafeRedirects())


class _RobotsRedirects(urllib.request.HTTPRedirectHandler):
    """robots.txt may redirect to another host (privacy.microsoft.com -> www.microsoft.com):
    RFC 9309 says to follow up to five redirects. Only to public http(s) hosts."""

    max_redirections = 5

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new = urlparse(urllib.parse.urljoin(req.full_url, newurl))
        if new.scheme not in ("http", "https") or not is_public_host(new.hostname or ""):
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_ROBOTS_OPENER = urllib.request.build_opener(urllib.request.HTTPSHandler(context=_SSL_CONTEXT), _RobotsRedirects())

ACCEPT_ENCODING = "gzip, deflate"


def _read(resp) -> str:
    """The body as text. Some servers compress even unasked (Twitch did), so undo gzip/deflate."""
    raw = resp.read()
    enc = (resp.headers.get("Content-Encoding") or "").lower()
    if enc == "gzip" or raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    elif enc == "deflate":
        try:
            raw = zlib.decompress(raw)
        except zlib.error:
            raw = zlib.decompress(raw, -zlib.MAX_WBITS)
    elif enc == "br":
        raise ValueError("compressed with brotli, which this crawler can't read")
    return raw.decode("utf-8", errors="replace")


def _domain(url: str) -> str:
    return urlparse(url).netloc


def _wait_for_slot(domain: str) -> None:
    last = _last_fetch_at.get(domain)
    if last is not None:
        elapsed = time.monotonic() - last
        if elapsed < MIN_DELAY_SECONDS:
            time.sleep(MIN_DELAY_SECONDS - elapsed)


def robots_allows(url: str) -> bool:
    """Per-run cached robots.txt check (constraints section 2: once per domain per run)."""
    domain = _domain(url)
    if domain not in _robots_cache:
        _robots_cache[domain] = _load_robots(url)
    verdict = _robots_cache[domain]
    if isinstance(verdict, bool):
        return verdict  # unreadable/404/403 verdict decided at load time
    return verdict.can_fetch(USER_AGENT, url)


def _load_robots(url: str):
    domain = _domain(url)
    robots_url = f"{urlparse(url).scheme}://{domain}/robots.txt"
    rp = urllib.robotparser.RobotFileParser()
    rp.set_url(robots_url)
    try:
        req = urllib.request.Request(robots_url, headers={"User-Agent": USER_AGENT, "Accept-Encoding": ACCEPT_ENCODING})
        _wait_for_slot(domain)
        with _ROBOTS_OPENER.open(req, timeout=15) as resp:
            body = _read(resp)
        _last_fetch_at[domain] = time.monotonic()
        rp.parse(body.splitlines())
    except urllib.error.HTTPError as e:
        if e.code == 404:
            # No robots.txt -> nothing disallowed.
            return True
        print(f"robots.txt fetch failed ({e.code}) for {domain}; treating conservatively.", file=sys.stderr)
        return False
    except Exception as e:
        print(f"robots.txt unreadable for {domain} ({e}); fetching only what's needed.", file=sys.stderr)
        return True  # caller still fetches only the pages it actually needs, per constraints §2
    return rp


def fetch(url: str, retried: bool = False) -> str:
    domain = _domain(url)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept-Encoding": ACCEPT_ENCODING})
    _wait_for_slot(domain)
    try:
        with _OPENER.open(req, timeout=20) as resp:
            html = _read(resp)
        _last_fetch_at[domain] = time.monotonic()
        return html
    except urllib.error.HTTPError as e:
        _last_fetch_at[domain] = time.monotonic()
        if e.code in (429, 503) and not retried:
            print(f"{e.code} from {domain}; waiting 60s and retrying once.", file=sys.stderr)
            time.sleep(60)
            return fetch(url, retried=True)
        if e.code in (401, 403):
            print(f"{e.code} from {domain}; stopping this domain for this run, not retrying.", file=sys.stderr)
            raise
        raise


class FetchResult:
    """Outcome of one conditional fetch. status 0 = no HTTP response (network error / skipped)."""

    def __init__(self, status, body=None, etag=None, last_modified=None, note=None):
        self.status, self.body, self.etag, self.last_modified, self.note = status, body, etag, last_modified, note


def fetch_conditional(url: str, etag=None, last_modified=None, _retried: bool = False) -> FetchResult:
    """One polite GET that never raises. Honors constraints sections 1-3:
    - robots.txt first (cached per run); disallowed -> status 0, note 'robots_disallowed'
    - 3s/domain pacing, honest User-Agent
    - If-None-Match / If-Modified-Since from the stored validators; a 304 means unchanged
    - 429/503 -> wait 60s, retry once, then block the domain for the rest of the run
    - 401/403 -> block the domain for the rest of the run, no workarounds
    """
    domain = _domain(url)
    if domain in _blocked_domains:
        return FetchResult(0, note="domain_blocked_this_run")
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not is_public_host(parsed.hostname or ""):
        return FetchResult(0, note="unsafe_url")
    if not robots_allows(url):
        return FetchResult(0, note="robots_disallowed")

    headers = {"User-Agent": USER_AGENT, "Accept-Encoding": ACCEPT_ENCODING}
    if etag:
        headers["If-None-Match"] = etag
    if last_modified:
        headers["If-Modified-Since"] = last_modified
    req = urllib.request.Request(url, headers=headers)
    _wait_for_slot(domain)
    try:
        with _OPENER.open(req, timeout=20) as resp:
            try:
                body = _read(resp)
            except (ValueError, OSError, zlib.error) as e:
                _last_fetch_at[domain] = time.monotonic()
                return FetchResult(0, note=f"unreadable: {e}")
            _last_fetch_at[domain] = time.monotonic()
            return FetchResult(resp.status, body, resp.headers.get("ETag"), resp.headers.get("Last-Modified"))
    except urllib.error.HTTPError as e:
        _last_fetch_at[domain] = time.monotonic()
        if e.code == 304:
            return FetchResult(304)
        if e.code in (429, 503):
            if not _retried:
                print(f"{e.code} from {domain}; waiting 60s and retrying once.", file=sys.stderr)
                time.sleep(60)
                return fetch_conditional(url, etag, last_modified, _retried=True)
            _blocked_domains.add(domain)
            return FetchResult(e.code, note="rate_limited_domain_blocked")
        if e.code in (401, 403):
            _blocked_domains.add(domain)
            return FetchResult(e.code, note="refused_domain_blocked")
        if 300 <= e.code < 400 and e.headers.get("Location"):
            # A redirect to another site, or to a path robots.txt disallows: not followed, but say where.
            target = urllib.parse.urljoin(url, e.headers["Location"])
            return FetchResult(e.code, note=f"moved to {target}: update sites.json if that's the policy")
        return FetchResult(e.code)
    except Exception as e:  # timeouts, DNS, TLS: a failed check, not a crash
        _last_fetch_at[domain] = time.monotonic()
        return FetchResult(0, note=f"network_error: {type(e).__name__}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    target = sys.argv[1]
    if len(sys.argv) > 2 and sys.argv[2] == "--robots":
        allowed = robots_allows(target)
        print("ALLOWED" if allowed else "DISALLOWED")
        sys.exit(0 if allowed else 2)

    if not robots_allows(target):
        print(f"DISALLOWED by robots.txt: {target}", file=sys.stderr)
        sys.exit(2)
    print(fetch(target))
