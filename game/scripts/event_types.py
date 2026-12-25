#!/usr/bin/env python3
"""The event types this commit's plugins send to the site, for event-types.json of a plugin release (titantf/titan#2033).

    python3 game/scripts/event_types.py <file to write>

plugin-release.sh writes it next to the plugins and manifest.json names it with its sha256. game/server/plugin_events.py
reads it: a server takes a release only when the live site knows every type in it. Only what the plugins use counts, so
an event that is in the contract but in no plugin yet holds nothing back.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PLUGINS = ("game/tf/addons/sourcemod/scripting", "game/server/plugins")
# made from the contract (packages/game-contract/scripts/gen-sp.ts)
EVENTS = "game/tf/addons/sourcemod/scripting/include/titan/events"
SKIP = {"tests", "legacy"}
DEFINE_RE = re.compile(r'^#define (TITAN_EV_[A-Z0-9_]+) "([^"]+)"$', re.M)
# a text in quotes stays (it can have // in it), a comment goes
COMMENT_RE = re.compile(r'("(?:\\.|[^"\\\n])*")|//[^\n]*|/\*.*?\*/', re.S)
NAME_RE = re.compile(r"\bTITAN_EV_[A-Z0-9_]+\b")
TEXT_RE = re.compile(r'"([a-z][A-Za-z0-9.-]*)"')


def read(path):
    with open(path, encoding="utf-8", errors="replace") as f:
        return f.read()


def defined(root=ROOT):
    """{constant: event type} of every event in the contract."""
    folder, found = os.path.join(root, EVENTS), {}
    for name in sorted(os.listdir(folder)):
        for const, value in DEFINE_RE.findall(read(os.path.join(folder, name))):
            if not const.endswith("_CLASS"):
                found[const] = value
    return found


def used(root=ROOT):
    """The event types that a plugin names, by constant or as a text ("items.equip")."""
    consts, types = defined(root), set()
    values = set(consts.values())
    generated = os.path.normpath(os.path.join(root, EVENTS))
    for top in PLUGINS:
        for folder, dirs, files in os.walk(os.path.join(root, top)):
            dirs[:] = [d for d in dirs if d not in SKIP and os.path.normpath(os.path.join(folder, d)) != generated]
            for name in files:
                if name.endswith((".sp", ".inc")):
                    code = COMMENT_RE.sub(lambda m: m[1] or " ", read(os.path.join(folder, name)))
                    types |= {consts[c] for c in NAME_RE.findall(code) if c in consts}
                    types |= values.intersection(TEXT_RE.findall(code))
    return sorted(types)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    found = used()
    if not found:
        sys.exit("no event types found in the plugins")
    with open(sys.argv[1], "w", encoding="utf-8") as out:
        json.dump(found, out, indent=0)
    print(f"{len(found)} event types in {sys.argv[1]}")
