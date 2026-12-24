"""Reads `perf script -F tid,time,ip,sym` and says what the server does during its busiest seconds (upgrade-lists.sh).

Two tables: the functions the time is spent in, and the functions that are on the stack in that time. Samples with
GrantOrRemoveAllUpgrades on the stack count when there are any; else those of the ten busiest tenths of a second.
"""

import re
import sys
from collections import Counter

HEAD = re.compile(r"^\s*(\d+)\s+([\d.]+):")
FRAME = re.compile(r"^\s+[0-9a-f]+\s+(.+?)\s*$")
REFUND = "GrantOrRemoveAllUpgrades"


def samples(lines):
    tid, time, stack = None, 0.0, []
    for line in lines:
        head = HEAD.match(line)
        if head:
            if stack:
                yield tid, time, stack
            tid, time, stack = head[1], float(head[2]), []
            continue
        frame = FRAME.match(line)
        if frame:
            stack.append(frame[1].split("(")[0][:90])
    if stack:
        yield tid, time, stack


def main():
    every = list(samples(sys.stdin))
    main_tid = Counter(s[0] for s in every).most_common(1)
    chosen = [s for s in every if any(REFUND in f for f in s[2])]
    how = "with a refund on the stack"
    if not chosen and main_tid:
        mine = [s for s in every if s[0] == main_tid[0][0]]
        busy = {t for t, _ in Counter(int(s[1] * 10) for s in mine).most_common(10)}
        chosen = [s for s in mine if int(s[1] * 10) in busy]
        how = "in the busiest second"
    print(f"{len(every)} samples, {len(chosen)} {how}")
    if not chosen:
        return
    print("\nThe time is spent in:")
    for name, n in Counter(s[2][0] for s in chosen).most_common(40):
        print(f"{n * 100 / len(chosen):6.1f}%  {name}")
    print("\nOn the stack:")
    for name, n in Counter(f for s in chosen for f in set(s[2])).most_common(70):
        print(f"{n * 100 / len(chosen):6.1f}%  {name}")


main()
