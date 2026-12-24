"""Counts the trials of pets-walk.sh (titantf/titan#1378) into a table, and says what is not right with the code now.

pets-walk-report.py <trials.txt>
"""
import re
import sys
from collections import defaultdict

WALKERS = ("small", "middle", "big")


def part(count, trials):
    return f"{count} ({100 * count / trials:.0f} %)" if count else "0"


def read(path):
    trials, wrong, flown, where = [], [], [], ""
    for line in open(path, encoding="utf-8", errors="replace"):
        line = line.rstrip("\n")
        if line.startswith("PW map "):
            where = line[7:]
        elif line.startswith("PW trial "):
            head, _, name = line[9:].partition(" name=")
            trial = dict(p.split("=", 1) for p in head.split())
            for key, value in trial.items():
                if re.fullmatch(r"-?[\d.]+", value):
                    trial[key] = float(value)
            trials.append({**trial, "map": where, "name": name})
        elif line.startswith("PW FAIL"):
            wrong.append(line[8:])
        elif "changed from walking to flying" in line:
            flown.append(line)
    return trials, wrong, flown


def row(title, some):
    n = len(some)
    moving = sum(t["moving"] for t in some) or 1
    times = sorted(t["time"] for t in some)
    return "| " + " | ".join([
        title, str(n),
        part(sum(t["how"] != "there" for t in some), n),
        part(sum(t["flew"] > 0 for t in some), n),
        part(sum(t["puts"] > 0 for t in some), n),
        part(sum(t["stops"] > 0 for t in some), n),
        part(sum(t["sunk"] > 3 for t in some), n),
        f"{100 * sum(t['aside'] for t in some) / moving:.1f} %",
        f"{max(t['highest'] for t in some):.0f}",
        f"{max(t['rise'] for t in some):.0f}",
        f"{times[n // 2]:.1f} s",
    ]) + " |"


def main():
    trials, wrong, flown = read(sys.argv[1])
    print("**Pets on stairs, and when their owner jumps** (trials with the thing in each column)\n")
    print("| Code, way | Trials | Not there | Flew | Put there | Stopped | In the floor | Sideways | Highest over the floor | Up while its owner was | Time |")
    print("|---|---|---|---|---|---|---|---|---|---|---|")
    groups = defaultdict(list)
    for t in trials:
        groups[(t["build"], t["what"])].append(t)
    for (build, what), some in sorted(groups.items()):
        print(row(f"{build}, {what}", some))
    now = [t for t in trials if t["build"] == "now"]
    walk = [t for t in now if t["pet"] in WALKERS]
    ways = [t for t in walk if not t["what"].startswith("jump")]
    jumps = [t for t in now if t["what"].startswith("jump")]

    def least(title, some, bad, share):
        """More than this share of the trials went wrong in this way."""
        count = sum(map(bad, some))
        if count > share * len(some):
            wrong.append(f"{title}: {count} of {len(some)}, at most {share * 100:.0f} %")

    least("a pet that walks flew", [t for t in walk], lambda t: t["flew"] > 0, 0)
    least("not at its owner in time", ways, lambda t: t["how"] != "there", 0.02)
    least("put next to its owner on a way", ways, lambda t: t["puts"] > 0, 0.03)
    least("stopped on a way", ways, lambda t: t["stops"] > 0, 0.03)
    least("in the floor", ways, lambda t: t["sunk"] > 3, 0.02)
    least("sideways", ways, lambda t: t["aside"] > 0.1 * max(t["moving"], 1), 0.05)
    least("up in the air with its owner", jumps, lambda t: t["rise"] > 90, 0)
    least("not at its owner after a jump", jumps, lambda t: t["how"] != "there", 0.03)
    kinds = {t["what"].split("-")[0] for t in ways}
    if len(ways) < 200 or len(jumps) < 60 or not {"stairs", "ramp"} <= kinds:
        wrong.append(f"too little was tested: {len(ways)} ways, {len(jumps)} jumps, {', '.join(sorted(kinds))}")
    names = sorted({t["name"] for t in now})
    print(f"\n{len(now)} trials with the code now, with {len(names)} pets: {', '.join(names)}.\n")
    for line in wrong:
        print(f"- WRONG: {line}")
    for build in sorted({t["build"] for t in trials}):
        bad = [t for t in trials if t["build"] == build and (t["how"] != "there" or t["flew"] * (t["pet"] != "other") or t["puts"] or t["stops"])]
        print(f"\n<details><summary>{len(bad)} trials to look at, {build}</summary>\n")
        for t in bad[:40]:
            print(f"- {t['map']} {t['what']} {t['way']:.0f}, {t['name']} ({t['pet']}): {t['how']} after {t['time']:.1f} s, "
                  f"flew {t['flew']:.0f} ticks, put {t['puts']:.0f}, stopped {t['stops']:.0f} (longest {t['longest']:.1f} s), "
                  f"{t['highest']:.0f} over the floor, owner {t['peak']:.0f} up for {t['air']:.1f} s")
        print("\n</details>")
    if flown:
        print("\n```\n" + "\n".join(flown[:20]) + "\n```")
    if not wrong:
        print("\nAll right.")
    return 1 if wrong else 0


sys.exit(main())
