#!/usr/bin/env python3
"""Console feed (titantf/titan#1748): sends this game server's console lines to titan.tf, for the live console.

    console-feed.py            follow the titan-tf2 journal (the titan-console-feed service runs this as root)

It reads the journal next to the game server and only calls out (POST /server/console with this server's API key),
so no port is opened and the game server never waits for it. When the server prints more than RATE lines a second,
the extra ones are left out and counted. When the API is away, up to WAITING lines wait and the oldest go first.
This machine's own secrets are taken out here already; the API cleans every line again before it keeps it.
"""
import json, os, re, selectors, subprocess, sys, time, urllib.request, uuid
from collections import deque

ENV = "/etc/titan/server.env"
SECRETS = "/srv/titan/secrets"
TOKEN = os.path.join(SECRETS, "api-token")
RATE, BURST = 50.0, 200.0               # lines a second, and how many may come at once
WAITING = 2000                          # lines kept while the API is away
BATCH, BATCH_BYTES = 200, 48_000        # the limits of packages/game-contract server-console.ts, and of its body
LINE_MAX = 1000                         # characters as JavaScript counts them (UTF-16)
GAP, FULL = 1.0, 150                    # at most one post a second; this many waiting lines do not wait for more
ALIVE = 15.0                            # an empty post this often says that the feed works
PAUSE_MAX = 60.0                        # longest wait after failures
TIMEOUT = 10
SECRET_MIN = 6                          # shorter values are words that turn up in normal lines
REFUSED = (400, 413, 422)               # the same batch would be refused again


def cut(text):
    raw = text.encode("utf-16-le", "ignore")
    return text if len(raw) <= LINE_MAX * 2 else raw[:LINE_MAX * 2].decode("utf-16-le", "ignore")


def own_secrets(folder=SECRETS):
    """The values in this machine's secret files, longest first."""
    found = set()
    try:
        files = [e.path for e in os.scandir(folder) if e.is_file()]
    except OSError:
        return []
    for path in files:
        try:
            with open(path, errors="replace") as f:
                lines = f.read(8192).splitlines()
        except OSError:
            continue
        for line in lines:
            name, equals, value = line.partition("=")
            found.update(part.strip().strip("\"'") for part in ((line, value) if equals else (name,)))
    return sorted((v for v in found if len(v) >= SECRET_MIN), key=len, reverse=True)


class Feed:
    """Pure: add() each line, take() a batch when one is due, then sent() or failed()."""

    def __init__(self, secrets=()):
        self.secrets = list(secrets)
        self.lines = deque()
        self.dropped = 0
        self.tokens, self.filled_at = BURST, None
        self.batch = None                # what is being sent; the same one again after a failure
        self.next_at = 0.0
        self.last_post = float("-inf")
        self.failures = 0

    def add(self, text, at_ms, now):
        text = text.replace("\x00", "").rstrip()
        if not text.strip():
            return
        if self.filled_at is not None:
            self.tokens = min(BURST, self.tokens + (now - self.filled_at) * RATE)
        self.filled_at = now
        if self.tokens < 1:
            self.dropped += 1
            return
        self.tokens -= 1
        for secret in self.secrets:
            text = text.replace(secret, "[removed]")
        if len(self.lines) >= WAITING:
            self.lines.popleft()
            self.dropped += 1
        self.lines.append({"s": cut(text), "t": at_ms})

    def _due(self, now):
        if self.failures:
            return now >= self.next_at
        if now - self.last_post < GAP:
            return False
        if self.lines or self.dropped:
            return now >= self.next_at or len(self.lines) >= FULL
        return now - self.last_post >= ALIVE

    def take(self, now):
        if not self._due(now):
            return None
        if self.batch is None:
            lines, size = [], 0
            while self.lines and len(lines) < BATCH:
                size += len(json.dumps(self.lines[0])) + 2
                if lines and size > BATCH_BYTES:
                    break
                lines.append(self.lines.popleft())
            self.batch = {"batchId": str(uuid.uuid4()), "dropped": self.dropped, "lines": lines}
            self.dropped = 0
        self.last_post = now
        return self.batch

    def sent(self, next_ms, now):
        self.batch, self.failures = None, 0
        self.next_at = now + min(max(next_ms / 1000.0, GAP), ALIVE)

    def failed(self, now, refused=False):
        """Try the same batch again, later each time. A refused one is left out."""
        if refused and self.batch:
            self.dropped += self.batch["dropped"] + len(self.batch["lines"])
            self.batch = None
        self.failures += 1
        self.next_at = now + min(PAUSE_MAX, 2.0 ** min(self.failures, 10))


class Lines:
    """Splits what journalctl writes into whole lines."""

    def __init__(self):
        self.rest = b""

    def feed(self, data):
        *lines, self.rest = (self.rest + data).split(b"\n")
        return lines


def entry(raw):
    """(text, ms since 1970) of one line of `journalctl -o json`; None when it has no text."""
    try:
        row = json.loads(raw)
        message = row.get("MESSAGE")
        if isinstance(message, list):    # bytes that are not plain text
            message = bytes(message).decode("utf-8", "replace")
        return (message, int(row["__REALTIME_TIMESTAMP"]) // 1000) if isinstance(message, str) else None
    except (AttributeError, KeyError, TypeError, ValueError):
        return None


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """The key goes to our API only, never to where an answer points."""

    def redirect_request(self, *args, **kwargs):
        return None


def first_match(path, pattern):
    try:
        with open(path) as f:
            m = re.search(pattern, f.read(), re.M)
    except OSError:
        return ""
    return m.group(1) if m else ""


def address_and_key():
    url = first_match(ENV, r"^TITAN_API_URL=[\"']?(https://[^\s\"']+)")
    return (url.rstrip("/") + "/server/console" if url else ""), first_match(TOKEN, r"^\s*([A-Za-z0-9_-]+)")


def post(url, key, body):
    req = urllib.request.Request(url, json.dumps(body).encode(), {
        "Authorization": "Bearer " + key, "Content-Type": "application/json", "User-Agent": "titan-console-feed"})
    with urllib.request.build_opener(NoRedirect).open(req, timeout=TIMEOUT) as answer:
        return float(json.loads(answer.read(4096))["nextMs"])


def say(text):
    print(text, flush=True)    # never an address, a key or a console line


def send(feed, batch):
    url, key = address_and_key()
    why, refused = "no API address or key", False
    if url and key:
        try:
            next_ms = post(url, key, batch)
            if feed.failures:
                say("sending again")
            feed.sent(next_ms, time.monotonic())
            return
        except Exception as e:  # noqa: BLE001 - said below, then tried again
            code = getattr(e, "code", None)
            why, refused = f"{type(e).__name__} {code or ''}".rstrip(), code in REFUSED
    feed.failed(time.monotonic(), refused)
    if feed.failures == 1:
        say(f"not sent: {why}; trying again until it works")


def main():
    feed, lines = Feed(own_secrets()), Lines()
    journal = subprocess.Popen(["journalctl", "-u", "titan-tf2", "-f", "-n", "0", "-o", "json",
                                "--output-fields=MESSAGE"], stdout=subprocess.PIPE)
    selector = selectors.DefaultSelector()
    selector.register(journal.stdout, selectors.EVENT_READ)
    read_secrets_at = time.monotonic()
    while True:
        for _ in selector.select(timeout=0.5):
            data = os.read(journal.stdout.fileno(), 65536)
            if not data:
                sys.exit("journalctl ended")   # systemd restarts the service
            for raw in lines.feed(data):
                found = entry(raw)
                if found:
                    feed.add(*found, time.monotonic())
        now = time.monotonic()
        if now - read_secrets_at > 300:
            feed.secrets, read_secrets_at = own_secrets(), now
        batch = feed.take(now)
        if batch:
            send(feed, batch)


if __name__ == "__main__":
    main()
