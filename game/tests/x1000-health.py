#!/usr/bin/env python3
"""Makes the table of game/tests/x1000-health.sh out of the lines of x1000-health-test.sp (titantf/titan#1924).

  x1000-health.py <plugin log> <checks file>

The checks file gets "ok: ..." and "FAIL: ..." lines. Only the health itself is right or wrong; how fast people die is
for people to judge.
"""
import re
import sys
from collections import Counter
from statistics import median

CLASSES = {1: "Scout", 2: "Sniper", 3: "Soldier", 4: "Demoman", 5: "Medic", 6: "Heavy", 7: "Pyro", 8: "Spy", 9: "Engineer"}
BACKSTAB = 2
FEWEST = 30  # kills a phase needs before its numbers say anything


def fields(line):
    return dict(re.findall(r"(\w+)=(\S+)", line))


def read(path):
    phases = []
    now = None
    for line in open(path, encoding="utf-8", errors="replace"):
        found = re.search(r"XH (phase|spawn|death|done)\b ?(.*)", line)
        if not found:
            continue
        kind, rest = found.groups()
        if kind == "phase":
            now = {"name": rest.strip(), "spawns": [], "deaths": [], "seconds": 0}
            phases.append(now)
        elif now is None:
            continue
        elif kind == "done":
            now["seconds"] = int(fields(rest)["seconds"])
            now = None
        else:
            now["spawns" if kind == "spawn" else "deaths"].append(fields(rest))
    return phases


def health(phase):
    """The usual full health of each class, and whether a bot that nobody hit yet had it."""
    full, filled = {}, {}
    for number, name in CLASSES.items():
        mine = [(int(s["max"]), int(s["health"])) for s in phase["spawns"] if int(s["class"]) == number and s["hurt"] == "0"]
        if mine:
            full[name] = Counter(m for m, _ in mine).most_common(1)[0][0]
            filled[name] = all(h >= m for m, h in mine)
    return full, filled


def main():
    phases = read(sys.argv[1])
    checks = open(sys.argv[2], "a", encoding="utf-8")

    def check(good, text):
        checks.write(("ok: " if good else "FAIL: ") + text + "\n")

    first, _ = health(phases[0])
    check(len(first) == len(CLASSES), f"health was read for {len(first)} of {len(CLASSES)} classes with the setting at 0")
    for phase in phases[1:]:
        base = int(phase["name"].split("-")[0])
        full, filled = health(phase)
        wrong = [f"{c} {full[c]}, not {first[c] + base}" for c in full if c in first and full[c] != first[c] + base]
        check(len(full) == len(CLASSES) and not wrong,
              f"{phase['name']}: {len(full)} classes have their own health and {base} more" + (": " + "; ".join(wrong) if wrong else ""))
        empty = [c for c in filled if not filled[c]]
        check(not empty, f"{phase['name']}: everybody spawns with all of it" + (": not " + ", ".join(empty) if empty else ""))

    print("| Extra health | Scout / Soldier / Heavy | Kills a minute | Killed by one hit | Hits to kill, median | First hit to death, median | 9 of 10 fights end in | Life, median | Backstabs, one hit |")
    print("| --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    played = [p for p in phases if "-" not in p["name"]]
    for phase in played:
        full, _ = health(phase)
        deaths = [d for d in phase["deaths"] if int(d["hits"]) > 0]
        check(len(deaths) >= FEWEST, f"{phase['name']}: {len(deaths)} kills in {phase['seconds']} seconds")
        if not deaths:
            continue
        hits = [int(d["hits"]) for d in deaths]
        fight = sorted(float(d["fight"]) for d in deaths)
        stabs = [d for d in deaths if int(d["custom"]) == BACKSTAB]
        print(f"| {phase['name']} | {full.get('Scout')} / {full.get('Soldier')} / {full.get('Heavy')} "
              f"| {len(deaths) * 60 / max(phase['seconds'], 1):.1f} | {100 * hits.count(1) / len(hits):.0f} % | {median(hits):g} "
              f"| {median(fight):.1f} s | {fight[int(len(fight) * 0.9)]:.1f} s | {median(float(d['life']) for d in deaths):.0f} s "
              f"| {sum(int(d['hits']) == 1 for d in stabs)} of {len(stabs)} |")
    print()
    print("What killed most, with the share of one-hit kills:")
    print()
    for phase in played:
        weapons = Counter(d["weapon"] for d in phase["deaths"])
        ones = Counter(d["weapon"] for d in phase["deaths"] if d["hits"] == "1")
        print(f"- {phase['name']}: " + ", ".join(f"{w} {n} ({100 * ones[w] // n} %)" for w, n in weapons.most_common(8)))


main()
