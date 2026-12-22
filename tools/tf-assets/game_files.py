"""Which files of the TF2 dedicated server the item data needs, and in which
VPK archives they are, so the job downloads only those (tf2-data.yml).

  python -I tools/tf-assets/game_files.py first            the first download list
  python -I tools/tf-assets/game_files.py rest <tf folder>  the archives that hold the rest
"""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# python -I leaves the script's own folder off sys.path; the readers live next to it.
sys.path.insert(0, HERE)

from trade_goods import ENGLISH, ITEMS_GAME  # noqa: E402
from vpk import Vpk  # noqa: E402

PROTO_DEFS = "scripts/protodefs/proto_defs.vpd"
PROTO_NAMES = "resource/tf_proto_obj_defs_english.txt"
NEEDED = (ITEMS_GAME, ENGLISH, PROTO_DEFS, PROTO_NAMES)
MISC = "tf2_misc_dir.vpk"
IN_DIRECTORY = 0x7FFF


def rest(game):
    """The archives holding the needed files there is no loose copy of."""
    index = Vpk([os.path.join(game, MISC)]).index
    archives = set()
    for path in NEEDED:
        if os.path.exists(os.path.join(game, *path.split("/"))):
            continue
        entry = index.get(path)
        if entry is None:
            raise FileNotFoundError(f"{path} is neither loose nor in {MISC}")
        archive, length = entry[2], entry[4]
        if length and archive != IN_DIRECTORY:
            archives.add(archive)
    return [f"tf2_misc_{archive:03d}.vpk" for archive in sorted(archives)]


def main(argv):
    if argv == ["first"]:
        names = ["steam.inf", MISC, *NEEDED]
    elif len(argv) == 2 and argv[0] == "rest":
        names = rest(argv[1])
    else:
        print(__doc__, file=sys.stderr)
        return 2
    print("".join(f"tf/{name}\n" for name in names), end="")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
