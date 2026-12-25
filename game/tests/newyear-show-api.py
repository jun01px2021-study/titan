#!/usr/bin/env python3
"""The website's answers for game/tests/newyear-show.sh (titantf/titan#1684): a local stand-in, not the API.

newyear-show-api.py <port> <dir>

Its clock is the real one plus the seconds in <dir>/offset, the same as the game server's (sm_time_adjustment). While
<dir>/hold exists every answer waits, so that both clocks move between two answers.

The players are Person 1 to 9, SteamID64 7656119800000000<n>. Each holds as many contracts as the game takes (96), and
the New Year show contract stands late in that list, at SHOW_AT; the numbers in <dir>/without do not have it. A point the
game sends is kept, as the website does, and goes to <dir>/counted.log: "<person> <points> <when it happened>".
Every request goes to <dir>/requests.log. It listens on 127.0.0.1 only.
"""
import json
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

DIR = Path(sys.argv[2])
STEAM = "7656119800000000"
HELD = 96
SHOW_AT = 80
SHOW = "newyear_show"
points = {}
lock = threading.Lock()


def now():
    return int(time.time()) + int((DIR / "offset").read_text(encoding="utf-8"))


def row_id(person, at):
    return f"{person:08x}{at:016x}"


def contracts(person):
    without = (DIR / "without").read_text(encoding="utf-8").split()
    out = []
    for at in range(HELD):
        show = at == SHOW_AT and str(person) not in without
        out.append({
            "id": row_id(person, at), "module": SHOW if show else "kill",
            "name": "Midnight Somewhere" if show else f"Contract {at:02d}",
            "setId": f"{1 if show else 2:024x}", "setName": "New Year" if show else "Others", "categoryId": f"{3:024x}",
            "goal": 1 if show else 100000, "progress": points.get((person, at), 0), "pinned": False, "filter": {"v": 1},
        })
    return {"items": out}


def flat(value, path, out):
    """As the website flattens a section: text values, and the length of a list. A rule stays in the live section."""
    if isinstance(value, dict):
        for key, inner in value.items():
            if key != "filter":
                flat(inner, f"{path}.{key}", out)
    elif isinstance(value, list):
        out[f"{path}.length"] = str(len(value))
        for at, inner in enumerate(value):
            flat(inner, f"{path}.{at}", out)
    else:
        out[path] = str(int(value)) if isinstance(value, bool) else str(value)
    return out


def snapshot(person):
    section = contracts(person)
    return {
        "flat": {"challenges": flat(section, "challenges", {})},
        "sections": {"challenges": section},
        "revs": {"challenges": f"r{sum(points.values())}"},
    }


def count(event, hot):
    """Keeps the points of one counters.delta event; the game gets the new values back as `hot`."""
    steam = str(event.get("steamId") or "")
    if event.get("type") != "counters.delta" or not steam.startswith(STEAM):
        return
    person = int(steam[len(STEAM):])
    for counter in event["payload"]["counters"]:
        kind, _, row = str(counter["key"]).partition(":")
        if kind != "challenge":
            continue
        at = int(row[8:], 16)
        with lock:
            points[(person, at)] = points.get((person, at), 0) + int(counter["delta"])
            hot.setdefault(steam, {})[f"challenges.items.{at}.progress"] = str(points[(person, at)])
            with open(DIR / "counted.log", "a", encoding="utf-8") as log:
                log.write(f"{person} {counter['delta']} {event['occurredAt']}\n")


class Api(BaseHTTPRequestHandler):
    def answer(self, status, body, note="", headers=()):
        with open(DIR / "requests.log", "a", encoding="utf-8") as log:
            log.write(f"{self.command} {self.path.split('?')[0]} {status} {note}\n")
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(data)

    def wait(self):
        while (DIR / "hold").exists():
            time.sleep(0.05)

    def do_GET(self):
        self.wait()
        path = self.path.split("?")[0]
        parts = path.strip("/").split("/")
        if path == "/ping":
            self.answer(200, {"serverTime": now()})
        elif path == "/bootstrap":
            self.answer(200, {"api": {"events": {}, "tuning": {}}, "flat": {}, "sections": {}, "serverTime": now()})
        elif len(parts) == 3 and parts[0] == "players" and parts[1].startswith(STEAM) and parts[2] == "snapshot":
            body = snapshot(int(parts[1][len(STEAM):]))
            self.answer(200, body, headers=[("ETag", f'"{body["revs"]["challenges"]}"')])
        else:
            self.answer(404, {"error": "not in this test"})

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        self.wait()
        if self.path.split("?")[0] != "/events:batch":
            self.answer(404, {"error": "not in this test"})
            return
        events, hot = json.loads(body).get("events", []), {}
        for event in events:
            count(event, hot)
        self.answer(200, {
            "serverTime": now(), "notices": [], "hot": hot, "revs": {}, "config": {},
            "results": [{"id": event.get("id"), "status": "applied"} for event in events],
        }, " ".join(str(event.get("type")) for event in events))

    def log_message(self, format, *args):
        pass


ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), Api).serve_forever()
