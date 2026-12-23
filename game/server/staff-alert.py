#!/usr/bin/env python3
"""Tell titan staff on Discord about this game server (titantf/titan#1339).

    staff-alert.py KIND MESSAGE < log lines     KIND: stacOff, stacReloaded, stacBack, gamedata

The alert goes to our own API (POST /server/staff-alert) with this server's API key, and the API posts it as the
titan.tf bot, so no Discord secret is needed here. stac-watch.py and tf2-update.sh call this as root.
When the API cannot be reached or did not send it, the staff webhook in /srv/titan/secrets/staff-webhook (root,
600) is used if there is one: an anti-cheat alert must not wait for the website. Exit 1: nobody was told.
"""
import json, os, re, sys, time, urllib.request

ENV = "/etc/titan/server.env"
TOKEN = "/srv/titan/secrets/api-token"
WEBHOOK = "/srv/titan/secrets/staff-webhook"
TRIES, PAUSE, TIMEOUT = 2, 5.0, 10    # tf2-update.sh runs this before the game starts: 25 s at most, then the webhook
LINES, LINE_MAX, MESSAGE_MAX = 12, 300, 500    # the limits of packages/game-contract server-staff-alert.ts


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """The key goes to our API only, never to where an answer points."""

    def redirect_request(self, *args, **kwargs):
        return None


def first_line(path):
    try:
        with open(path) as f:
            return f.readline().strip()
    except OSError:
        return ""


def api_url():
    try:
        with open(ENV) as f:
            m = re.search(r"^TITAN_API_URL=[\"']?(https://[^\s\"']+)", f.read(), re.M)
    except OSError:
        return ""
    return m.group(1).rstrip("/") + "/server/staff-alert" if m else ""


def post(url, body, headers):
    req = urllib.request.Request(url, json.dumps(body).encode(), {
        "Content-Type": "application/json", "User-Agent": "titan-staff-alert", **headers})
    urllib.request.build_opener(NoRedirect).open(req, timeout=TIMEOUT).close()


def say(text):
    print(text, flush=True)    # never an address or a key


def by_api(kind, message, log, at):
    url, token = api_url(), re.sub(r"[^A-Za-z0-9_-]", "", first_line(TOKEN))
    if not (url and token):
        return False
    body = {"at": at, "kind": kind, "log": log, "message": message}
    for n in range(TRIES):
        if n:
            time.sleep(PAUSE)
        try:
            post(url, body, {"Authorization": "Bearer " + token})    # the same "at" again is never posted twice
            return True
        except Exception as e:  # noqa: BLE001 - the webhook is next
            say(f"staff alert by the API failed: {type(e).__name__} {getattr(e, 'code', '')}".rstrip())
    return False


def by_webhook(message, log):
    url = first_line(WEBHOOK)
    if not url.startswith("https://"):
        return False
    lines = "\n".join(log).replace("`", "'")[-1200:]
    text = message + (f"\n```\n{lines}\n```" if lines else "")
    try:
        post(url, {"content": text, "allowed_mentions": {"parse": []}}, {})
        return True
    except Exception as e:  # noqa: BLE001 - said in the journal
        say(f"staff alert by the webhook failed: {type(e).__name__}")
        return False


def send(kind, message, log=()):
    message = message[:MESSAGE_MAX]
    log = [line[-LINE_MAX:] for line in log if line.strip()][-LINES:]
    if by_api(kind, message, log, int(time.time())):
        return "bot"
    return "webhook" if by_webhook(message, log) else None


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    how = send(sys.argv[1], sys.argv[2], sys.stdin.read().splitlines())
    say(f"staff alert sent by the {how}" if how else "staff alert: nobody was told")
    sys.exit(0 if how else 1)


if __name__ == "__main__":
    main()
