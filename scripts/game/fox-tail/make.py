#!/usr/bin/env python3
"""The Titan fox tail (titantf/titan #368): mesh, bones, weights, texture and game files, from nothing.

    python3 scripts/game/fox-tail/make.py <folder>

writes models/titan/fox_tail/fox_tail.mdl, .vvd and .dx90.vtx, and materials/models/titan/fox_tail/fox_tail.vmt
and .vtf into <folder>. It makes the model files itself, so no compiler is needed: only Python 3.10 or newer and
numpy. Python 3.14 needs numpy 2.3 or newer: with an older one it paints a wrong texture on Linux, without an error.

The tail is drawn in the space of the hip bone: x to the wearer's left, y down, z back, in inches.
As a wearable it hangs on that one bone, so what is drawn here is what every class gets.

Original art by Titan's Designer. The files never go into git: a content-* release puts them on the FastDL
(.github/workflows/fastdl-content.yml), and game/server/fox-tail-files.txt has their hashes. A game keeps a file
it has, so a changed model or texture needs a new folder name.
"""

import os
import sys

from model import MODEL, model_files
from paint import VMT, paint, vtf


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    files = {f"models/{MODEL}{end}": data for end, data in model_files().items()}
    files |= {f"materials/models/{MODEL}.vmt": VMT.encode(), f"materials/models/{MODEL}.vtf": vtf(paint())}
    for path, data in files.items():
        full = os.path.join(sys.argv[1], path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "wb") as f:
            f.write(data)
        print(f"{path}: {len(data)} bytes")


if __name__ == "__main__":
    main()
