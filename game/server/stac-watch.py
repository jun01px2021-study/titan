#!/usr/bin/env python3
"""StAC watch (titantf/titan#995): tells staff on Discord when the anti-cheat is really off.

    stac-watch.py            follow the titan-tf2 journal (the titan-stac-watch service runs this as root)

StAC prints "StAC version [x] unloaded" whenever it stops: at a server shutdown, when SourceMod reloads it
at a map change, and when it really goes away (sv_cheats on, sm plugins unload, a crash in the plugin).
Only the last one leaves a server without anti-cheat, so this alerts when
  - StAC unloaded and was not loaded again within GRACE seconds while the server kept running, or
  - titan-lock logged "StAC is not running: loading it again" (StAC was off until titan-lock loaded it),
and once more when StAC is back after an "off" alert. A shutdown or restart of titan-tf2 inside the grace
time is not an alert. Each alert carries the few log lines before the unload, which name the cause.
The webhook URL is the first line of /srv/titan/secrets/staff-webhook (root, 600), as for tf2-update.sh;
no file, no alert. Alerts also go to the journal (titan-stac-watch), so they are never lost.
"""
import json, os, re, socket, subprocess, sys, time, urllib.request
from collections import deque

GRACE = 30.0          # a reload at map change loads StAC again within about 1 s; a restart stops the unit within 15 s
QUIET = 600.0         # at most one alert of a kind per 10 min, so a loop cannot flood the staff channel
WEBHOOK = "/srv/titan/secrets/staff-webhook"
UNLOAD = re.compile(r"StAC version \[[^\]]*\] unloaded")
LOAD = re.compile(r"StAC version \[[^\]]*\] loaded")
RELOADED = "StAC is not running: loading it again"
STOP = re.compile(r"^(Stopping|Stopped) titan TF2|titan-tf2\.service: (Main process exited|Deactivated|Failed)")
NOISE = re.compile(r"umc-|DEBUG|^CPU |^map +:|SoundEmitter|breakpad|interfacemap\.cpp|^\s*$")


class Watch:
    """Pure state machine: feed() each log line, tick() each second; both return alert texts."""

    def __init__(self, host):
        self.host = host
        self.recent = deque(maxlen=8)    # log lines before the unload: the cause
        self.unload_at = None            # time of an unload that may still turn out to be harmless
        self.unload_ctx = []
        self.off = False                 # an "off" alert went out and StAC is not back yet
        self.last = {}

    def _send(self, kind, text, now):
        if now - self.last.get(kind, -QUIET) < QUIET:
            return []
        self.last[kind] = now
        return [text]

    def feed(self, line, now):
        line = line.rstrip("\n")
        out = []
        if UNLOAD.search(line):
            self.unload_at, self.unload_ctx = now, list(self.recent)
        elif LOAD.search(line):
            self.unload_at = None
            if self.off:
                self.off = False
                out += self._send("back", f"**{self.host}**: StAC anti-cheat is loaded again.", now)
        elif STOP.search(line):
            self.unload_at = None        # shutdown or restart: StAC loads with the next start
        elif RELOADED in line:
            ctx = list(self.recent)
            self.unload_at = None
            out += self._send("reloaded", f"**{self.host}**: StAC anti-cheat was OFF while the server ran; "
                              "titan-lock loaded it again. Find out who or what stopped it." + _ctx(ctx), now)
        if not NOISE.search(line):
            self.recent.append(line[-300:])
        return out

    def tick(self, now):
        if self.unload_at is None or now - self.unload_at < GRACE:
            return []
        self.unload_at, self.off = None, True
        return self._send("off", f"**{self.host}**: StAC anti-cheat UNLOADED and not back after {int(GRACE)} s. "
                          "The server is running WITHOUT anti-cheat. Load it: `sm plugins load stac`."
                          + _ctx(self.unload_ctx), now)


def _ctx(lines):
    return ("\nLast log lines:\n```\n" + "\n".join(lines[-6:])[-1200:] + "\n```") if lines else ""


def alert(text):
    print("ALERT: " + text.replace("\n", " | "), flush=True)
    try:
        with open(WEBHOOK) as f:
            url = f.readline().strip()
    except OSError:
        return
    if not url.startswith("https://"):
        print("staff alert failed: webhook is not an https URL", flush=True)
        return
    body = json.dumps({"content": text[:1900], "allowed_mentions": {"parse": []}}).encode()
    req = urllib.request.Request(url, body, {"Content-Type": "application/json", "User-Agent": "titan-stac-watch"})
    try:
        urllib.request.urlopen(req, timeout=15).close()
    except Exception as e:  # noqa: BLE001 - the journal line above keeps the alert
        print(f"staff alert failed: {type(e).__name__}", flush=True)


def main():
    import selectors
    w = Watch(socket.gethostname())
    p = subprocess.Popen(["journalctl", "-u", "titan-tf2", "-f", "-n", "0", "-o", "cat"], stdout=subprocess.PIPE,
                         text=True, errors="replace", bufsize=1)
    sel = selectors.DefaultSelector()
    sel.register(p.stdout, selectors.EVENT_READ)
    while True:
        for _ in sel.select(timeout=1.0):
            line = p.stdout.readline()
            if not line:
                sys.exit("journalctl ended")   # systemd restarts the service
            for t in w.feed(line, time.monotonic()):
                alert(t)
        for t in w.tick(time.monotonic()):
            alert(t)


if __name__ == "__main__":
    main()
