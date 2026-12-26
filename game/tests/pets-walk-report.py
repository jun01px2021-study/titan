"""Counts the trials of pets-walk.sh (titantf/titan#1378) into a table, and says what is not right with the code now.

pets-walk-report.py <trials.txt>
"""
import math
import re
import sys
from collections import defaultdict

WALKERS = ("small", "middle", "big")
MOTIONS = ("none", "hop", "bob", "roll", "hover", "drive", "glide", "waddle")  # motion.sp
SIZES = ("small", "normal", "big")
LEGS_LEAST = 0.03  # of the model's size: how far two of its bones move apart or together, at least


def part(count, trials):
    return f"{count} ({100 * count / trials:.0f} %)" if count else "0"


def values(text):
    line, _, name = text.partition(" name=")
    found = dict(p.split("=", 1) for p in line.split())
    for key, value in found.items():
        if re.fullmatch(r"-?[\d.]+", value):
            found[key] = float(value)
        elif value in ("N", "Na", "NaN"):  # the server cuts it to the width of the number
            found[key] = math.nan
    return {**found, "name": name}


def read(path):
    trials, legs, calm, absent, wrong, flown, where = [], [], [], set(), [], [], ""
    for line in open(path, encoding="utf-8", errors="replace"):
        line = line.rstrip("\n")
        if line.startswith("PW map "):
            where = line[7:]
        elif line.startswith("PW trial "):
            trials.append({**values(line[9:]), "map": where})
        elif line.startswith("PW leg "):
            legs.append({**values(line[7:]), "map": where})
        elif line.startswith("PW calm build="):
            calm.append({**values(line[8:]), "map": where})
        elif line.startswith("PW FAIL"):
            if "does not have pet" in line:  # its model is not in the game: our own download has it
                absent.add(float(line.split()[-1]))
            elif "not measured on a flat floor" not in line:  # another map may have it: legs_report
                wrong.append(line[8:])
        elif "changed from walking to flying" in line:
            flown.append(line)
    return trials, legs, calm, absent, wrong, flown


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


def unseen(pet):
    """The server knows only the bones with a hitbox: with one to three of them it cannot see the wings or legs."""
    return pet["seen"] < 4 and pet["cycle"] >= 1


def still(pet):
    """What is wrong with how this pet looks while it goes over a flat floor (#2011); "" when nothing is."""
    motion = MOTIONS[int(pet["motion"])]
    tilt = max(pet["pitch"], pet["roll"])
    by_code = {
        "hop": tilt >= 5 and pet["height"] >= 4,
        "bob": tilt >= 3,
        "roll": pet["rolled"] >= 90,
        "hover": tilt >= 4,
        "drive": tilt >= 0.8,
        "waddle": pet["steps"] >= 3 and pet["roll"] >= 10,  # up and down with each step; a lean into a turn only tilts
    }.get(motion, False)
    found = []
    if math.isnan(pet["bones"]):
        if not by_code:  # One that hops or rolls by code may have no bones the server can see.
            found.append("its bones gave no number")
    elif not by_code and not unseen(pet) and pet["bones"] < LEGS_LEAST * pet["big"]:
        found.append("nothing moves" if motion in ("none", "glide") else f"does not {motion}")
    if 0 <= pet["pose"] < 0.9:
        found.append("no run pose")
    if pet["pace"] > 0:
        fits = pet["fits"]
        if abs(pet["rate"] - fits) > 0.25:
            found.append(f"legs at {pet['rate']:.1f} of their pace, {fits:.1f} fits")
    if not pet["rests"] and not pet["roams"]:
        found.append("does not rest at its owner")
    return ", ".join(found)


def legs_report(legs, absent, wrong):
    print("\n**Every pet over a flat floor: do its legs, wheels or wings move (#2011)?**\n")
    print("| Code | Map, size | Pets | Of them walking | Right | Wrong |\n|---|---|---|---|---|---|")
    groups = defaultdict(list)
    for pet in legs:
        groups[(pet["build"], pet["map"], SIZES[int(pet["size"])])].append(pet)
    count = int(max((p["type"] for p in legs), default=0))
    for (build, where, size), some in sorted(groups.items()):
        bad = [p for p in some if still(p)]
        print(f"| {build} | {where}, {size} | {len(some)} | {sum(p['walked'] > 0.5 for p in some)} | {len(some) - len(bad)} | {len(bad)} |")
        if build == "now":
            wrong += [f"{where}, {size}: pet {p['type']:.0f} {p['name']}: {still(p)}" for p in bad]
    never = sorted(set(range(1, count + 1)) - absent - {p["type"] for p in legs if p["build"] == "now"})
    wrong += [f"pet {number} did not get to go over a flat floor on any map" for number in never]
    wrong += [f"the test server does not have the model of pet {number:.0f}" for number in sorted(absent)]
    if count < 100:
        wrong.append(f"only {count} pets went over a flat floor")
    for build in sorted({p["build"] for p in legs}):
        bad = defaultdict(set)
        for p in legs:
            if p["build"] == build and still(p):
                bad[(p["type"], p["name"])].add(still(p))
        print(f"\n<details><summary>{len(bad)} pets that looked wrong, {build}</summary>\n")
        for (number, name), what in sorted(bad.items()):
            print(f"- {number:.0f} {name}: {'; '.join(sorted(what))}")
        print("\n</details>")


def paces(trial):
    """What this pet did while its owner stood still that looks as if it paces (#2023); "" when nothing."""
    found = []
    for part, most in (("stop", 1), ("turn", 0), ("into", 1)):
        if trial[part] > most:
            found.append(f"started {trial[part]:.0f} times after '{part}'")
        if trial["back" + part]:
            found.append(f"went back {trial['back' + part]:.0f} times after '{part}'")
    # Owners who stop in their pet, where a wall kept it from stepping aside: then it goes out, and never further in.
    if trial["nearest"] < min(trial["met"], 0) - 8:
        found.append(f"{-trial['nearest']:.0f} units into its owner")
    if trial["away"] - trial["least"] < -8:
        found.append(f"rests {trial['least'] - trial['away']:.0f} units into its owner")
    if trial["puts"]:
        found.append("was put next to its owner")
    if trial["pet"] != "other" and trial["flew"]:
        found.append("flew")
    return ", ".join(found)


def calm_report(calm, legs, ways, wrong):
    print("\n**Does it come to rest in one go (#2023)?** An owner walks, stops, turns and walks into their pet.\n")
    print("| Code, pet, owner | Trials | Right | Started again | Went back | Nearest to where it touches | Rests this far from there |")
    print("|---|---|---|---|---|---|---|")
    groups = defaultdict(list)
    for t in calm:
        groups[(t["build"], t["pet"], t["owner"])].append(t)
    for (build, pet, owner), some in sorted(groups.items()):
        rests = sorted(t["away"] - t["least"] for t in some)
        print(f"| {build}, {pet}, {owner} | {len(some)} | {sum(not paces(t) for t in some)} "
              f"| {sum('started' in paces(t) for t in some)} | {sum('back' in paces(t) for t in some)} "
              f"| {min(t['nearest'] for t in some):.0f} | {rests[0]:.0f} to {rests[-1]:.0f} |")
    now = [t for t in calm if t["build"] == "now"]
    wrong += [f"{t['map']}, {t['pet']} {t['name']}, {t['owner']} owner: {paces(t)}" for t in now if paces(t)]
    for pet in (*WALKERS, "other"):
        if sum(t["pet"] == pet for t in now) < 24:
            wrong.append(f"too few owners walked with a pet of kind {pet}")
    for build in sorted({p["build"] for p in legs}):
        some = [p for p in legs if p["build"] == build]
        bad = [p for p in some if not p["roams"] and (p["starts"] > 1 or p["backs"])]
        print(f"\n{build}: {len(bad)} of {len(some)} pets on the flat floor started again or went back at their owner.")
        if build == "now":
            wrong += [f"{p['map']}, {SIZES[int(p['size'])]}: pet {p['type']:.0f} {p['name']}: {p['starts']:.0f} starts, "
                      f"{p['backs']:.0f} times back" for p in bad]
    came = [t for t in ways if t["how"] == "there"]
    bad = [t for t in came if t["starts"] > 1 or t["backs"]]
    print(f"\nnow: {len(bad)} of {len(came)} pets on stairs, ramps and ledges did.")
    if len(bad) > 0.02 * len(came):
        wrong.append(f"started again or went back at the end of a way: {len(bad)} of {len(came)}, at most 2 %")
    print("\n<details><summary>Owners whose pet paced</summary>\n")
    for t in [t for t in calm if paces(t)][:60]:
        print(f"- {t['build']}, {t['map']}, {t['pet']} {t['name']}, {t['owner']} owner: {paces(t)}")
    print("\n</details>")


def main():
    trials, legs, calm, absent, wrong, flown = read(sys.argv[1])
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
    legs_report(legs, absent, wrong)
    calm_report(calm, legs, ways, wrong)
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
