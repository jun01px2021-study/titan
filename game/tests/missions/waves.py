#!/usr/bin/env python3
"""Some waves of one mission, with few and with many defenders (titantf/titan#2084). mission-waves.sh runs it.

  waves.py jobs <mission.pop> <map> <waves> <defenders> <folder>   the jobs for run.py, on stdout
  waves.py report <mission.pop> <results folder>                   the table, on stdout; exit 1 when a wave did not end

Every number of defenders plays the waves twice. "beaten": support robots die after 20 seconds, as when defenders
shoot them. "kept": nobody kills support robots, so what is left of the robot limit has to be enough for every group.
"""
import glob
import json
import os
import re
import sys

KEPT = "Kept support"  # mission-waves.sp
TOKEN = re.compile(r'//[^\n]*|"[^"\n]*"|[{}]|[^\s{}"]+')


def tree(text):
    """The popfile as [key, value or list, where its block ends], in file order."""
    tokens = [m for m in TOKEN.finditer(text) if not m.group().startswith("//")]
    at = 0

    def block():
        nonlocal at
        out = []
        while at < len(tokens) and tokens[at].group() != "}":
            key = tokens[at].group().strip('"')
            at += 1
            if at < len(tokens) and tokens[at].group() == "{":
                at += 1
                inner = block()
                out.append((key, inner, tokens[at].start() if at < len(tokens) else len(text)))
            elif at < len(tokens):
                out.append((key, tokens[at].group().strip('"'), 0))
            at += 1
        return out

    return block()


def named(block, key):
    return [x for x in block if x[0].lower() == key.lower()]


def number(block, key):
    got = named(block, key)
    return int(got[0][1]) if got and str(got[0][1]).isdigit() else 0


def waves(text):
    schedule = next(x[1] for x in tree(text) if isinstance(x[1], list))
    return [[s[1] for s in named(w[1], "WaveSpawn")] for w in named(schedule, "Wave")]


def support(spawn):
    got = named(spawn, "Support")
    return bool(got) and got[0][1] != "0"


def bots(block):
    for key, inner, end in block:
        if isinstance(inner, list):
            if key.lower() == "tfbot":
                yield end
            else:
                yield from bots(inner)


def kept(text):
    """The mission with every support robot called KEPT. Nothing else changes."""
    ends = [e for w in waves(text) for s in w if support(s) for e in bots(s)]
    for end in sorted(ends, reverse=True):
        text = f'{text[:end]}Name "{KEPT}"\n{text[end:]}'
    return text


def needed(wave):
    """Robots that a wave has to send before it can end."""
    return sum(number(s, "TotalCount") for s in wave if not support(s))


def read(path):
    with open(path, encoding="utf-8", errors="surrogateescape", newline="") as f:
        return f.read()


def jobs(pop, where, listed, defenders, folder):
    mission, copy = os.path.basename(pop)[:-4], os.path.join(folder, "kept.pop")
    with open(copy, "w", encoding="utf-8", errors="surrogateescape", newline="") as f:
        f.write(kept(read(pop)))
    base = {"map": where, "mission": mission, "waves": [int(x) for x in listed.split(",")], "wall": 50}
    print(json.dumps([dict(base, defenders=int(n), **{"as": f"{n}-defenders-{how}"}, pop=copy if how == "kept" else os.path.abspath(pop))
                      for how in ("kept", "beaten") for n in defenders.split(",")]))


def report(pop, folder):
    plan, bad, last, why = waves(read(pop)), 0, {}, {}
    for path in sorted(glob.glob(os.path.join(folder, "*.json"))):  # the second try comes after the first
        r = json.loads(read(path))
        why[r["as"]] = r["why"]
        asked = last.setdefault(r["as"], {})
        for w in r["waves"]:
            if isinstance(w, dict):
                asked[w["wave"]] = dict(w, tries=r["attempt"])
    print("| Defenders | Support robots | Wave | Result | Robots sent | Robots needed | Limit | Most alive | Longest wait | Seconds |\n|---|---|---|---|---|---|---|---|---|---|")
    listed = [int(x) for x in os.environ["WAVES"].split(",")]
    for name in sorted(last, key=lambda x: (int(x.split("-")[0]), x)):
        n, _, how = name.split("-")
        for wave in listed:
            w = last[name].get(wave, {"state": "not played"})
            need = needed(plan[wave - 1])
            ok = w["state"] == "OK" and w.get("sent", 0) >= need
            bad += not ok
            print(f"| {n} | {how} | {wave} | {w['state'] if ok else '**' + w['state'] + '**'}{' (second try)' if w.get('tries') == 2 else ''} | {w.get('sent', '-')} | {need} | {w.get('limit', '-')} | "
                  f"{w.get('peak', '-')} | {w.get('gap', '-')} | {w.get('seconds', '-')} |")
    print("\n" + "\n".join(f"- {k}: {v}" for k, v in why.items() if v))
    print(f"\n{bad} waves did not end" if bad else "\nEvery wave sent all its robots and ended")
    sys.exit(bad > 0 or not last)


if __name__ == "__main__":
    {"jobs": jobs, "report": report}[sys.argv[1]](*sys.argv[2:])
