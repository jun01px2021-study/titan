#!/usr/bin/env python3
"""map-try.py <scan folder> <part> <parts>: the jobs for run.py from the missions that map-scan.py found ready (#703).

Every map stays in one part. The parts get about the same number of waves.
"""
import json
import os
import sys


def main(folder, part, parts):
    with open(os.path.join(folder, "scan.json"), encoding="utf-8") as f:
        rows = [r for r in json.load(f) if r.get("ready") and not r["rotation"]]
    maps = {}
    for r in rows:
        names = {m["as"]: m["waves"] for m in r["missions"].values() if m["own"] and not m["lacks"]}
        maps.setdefault(r["map"].lower(), {}).update(names)
    load = [0] * int(parts)
    jobs = []
    for name, missions in sorted(maps.items(), key=lambda x: (-sum(x[1].values()), x[0])):
        at = load.index(min(load))
        load[at] += sum(missions.values())
        if at == int(part):
            jobs += [{"map": name, "mission": m} for m in sorted(missions)]
    json.dump(jobs, sys.stdout)


if __name__ == "__main__":
    main(*sys.argv[1:])
