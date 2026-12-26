#!/usr/bin/env python3
"""What runs inside the longest server frames of game/tests/plugin-cost.sh (titantf/titan#2204).

longframes.py finish <trace> <perf.data or -> <json>    the long frames of a session, and the samples in them
longframes.py report <dir>                              one table of all sessions

perf takes a sample of the game thread 999 times a second, on the same clock as the times of the frames. A frame in which
the thread waits (disk, lock) has fewer samples than milliseconds.
"""
import bisect
import collections
import glob
import json
import os
import re
import subprocess
import sys

LONG = 25.0  # ms: a frame has 15


def spans(trace):
    open_at, found = None, []
    for line in open(trace, errors="replace"):
        part = re.search(r"\s(\d+\.\d+): frame_(in|out):", line)
        if part and part[2] == "in":
            open_at = float(part[1])
        elif part and open_at is not None:
            found.append((open_at, float(part[1])))
            open_at = None
    return found


def samples(data):
    """(time, [function, innermost first]) of each sample."""
    run = subprocess.Popen(["perf", "script", "-i", data, "--no-inline", "-F", "time,ip,sym,dso"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, errors="replace")
    at, stack = None, []
    for line in run.stdout:
        head = re.match(r"\s*(\d+\.\d+):\s*(.*)$", line)
        if head:
            if at is not None:
                yield at, stack
            at, stack, line = float(head[1]), [], head[2]
        part = re.match(r"\s*[0-9a-f]+ (.+) \((.*)\)\s*$", line)
        if part:
            name = re.sub(r"\(.*$", "", part[1].split("+0x")[0]) or part[1]
            library = os.path.basename(part[2]) or "?"
            stack.append(f"{name[:90]} [{library}]" if name != "[unknown]" else f"? [{library}]")
    if at is not None:
        yield at, stack
    run.wait()


def finish(trace, data, out):
    every = spans(trace)
    if not every:
        return
    first = every[0][0]
    longest = [(a, b) for a, b in every if (b - a) * 1000 >= LONG]
    starts = [a for a, _ in longest]
    own = [collections.Counter() for _ in longest]
    whole = [collections.Counter() for _ in longest]
    taken, normal, normal_whole, count = [0] * len(longest), collections.Counter(), collections.Counter(), 0
    if data != "-" and os.path.exists(data):
        for at, stack in samples(data):
            if not stack:
                continue
            i = bisect.bisect_right(starts, at) - 1
            if i >= 0 and at <= longest[i][1]:
                taken[i] += 1
                own[i][stack[0]] += 1
                whole[i].update(set(stack))
            else:
                count += 1
                normal[stack[0]] += 1
                normal_whole.update(set(stack))
    json.dump({"seconds": every[-1][1] - first, "count": count, "own": normal.most_common(400), "whole": normal_whole.most_common(400),
        "frames": [{"at": a - first, "ms": (b - a) * 1000, "samples": n, "own": o.most_common(60), "whole": w.most_common(150)} for (a, b), n, o, w in zip(longest, taken, own, whole)]}, open(out, "w"))


def report(folder):
    runs = {os.path.basename(file)[:-len(".long.json")]: json.load(open(file)) for file in sorted(glob.glob(folder + "/*.long.json"))}
    if not runs:
        return
    minutes = sum(run["seconds"] for run in runs.values()) / 60
    print(f"\n### Frames of {LONG:.0f} ms and more\n\n{sum(len(run['frames']) for run in runs.values())} in {minutes:.1f} minutes, all kinds of sessions. A sample is about 1 ms of the game thread at work; only some sessions have them.\n")
    sampled = [(name, frame) for name, run in runs.items() for frame in run["frames"] if frame["samples"]]
    ordinary = sum(run["count"] for run in runs.values())
    if not sampled:
        print("**No samples: perf does not run here.**\n")
    for key, title in (("own", "itself at work"), ("whole", "itself and everything it calls")):
        total, usual = collections.Counter(), collections.Counter()
        for _, frame in sampled:
            total.update(dict(frame[key]))
        for run in runs.values():
            usual.update(dict(run[key]))
        everything = sum(frame["samples"] for _, frame in sampled)
        if not everything:
            continue
        print(f"\n| function, {title} | % of the long frames | % of the other frames | in how many of the {len(sampled)} |\n| --- | --- | --- | --- |")
        for name, n in total.most_common(25 if key == "own" else 60):
            print(f"| `{name.replace('|', '/')}` | {100 * n / everything:.1f} | {100 * usual[name] / max(1, ordinary):.1f} | {sum(name in dict(frame[key]) for _, frame in sampled)} |")
    print("\n<details><summary>Each of them</summary>\n\n| session | second | ms | samples | most in |\n| --- | --- | --- | --- | --- |")
    for name, run in runs.items():
        for frame in run["frames"][:40]:
            most = ", ".join(f"`{what.replace('|', '/')}` {n}" for what, n in frame["own"][:3])
            print(f"| {name} | {frame['at']:.1f} | {frame['ms']:.1f} | {frame['samples']} | {most} |")
    print("\n</details>")


if __name__ == "__main__":
    {"finish": finish, "report": report}[sys.argv[1]](*sys.argv[2:])
