#!/usr/bin/env python3
"""Site previews of the stock TF2 sounds that shop items play (titantf/titan#1448).

The game plays these from the copy every player already has. The site's play button reads
sound/Titan2.1/Content/Items/<folder>/<name>.mp3 from the FastDL, so each one gets a small mono mp3
there, made from the TF2 dedicated server's tf2_sound_misc VPK.

  python3 stock-sound-previews.py archives <tf/tf2_sound_misc_dir.vpk>     VPK archive numbers needed
  python3 stock-sound-previews.py build <tf/tf2_sound_misc_dir.vpk> <out>  writes <out>/sound/... (ffmpeg)

Run by .github/workflows/stock-sound-previews.yml. The files are Valve's: never in git or a release.
"""

import hashlib
import importlib.util
import os
import subprocess
import sys

# stock path in the VPK: (sha256 of the wav, its path on the FastDL without .mp3)
SOUNDS = {
    "sound/items/tf_music_upgrade_machine.wav": (
        "fc13fde7e4f5a0d9896c3f5dfc4eb4a2f97463c29e41d94fc51c1513d5deec9d",
        "sound/Titan2.1/Content/Items/81/tf_music_upgrade_machine",
    ),
}

spec = importlib.util.spec_from_file_location(
    "golden_models", os.path.join(os.path.dirname(os.path.abspath(__file__)), "golden-models.py")
)
vpk = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vpk)


def entries(path):
    tree = vpk.vpk_tree(path)
    missing = [p for p in SOUNDS if p not in tree]
    if missing:
        sys.exit(f"not in {path}: {', '.join(missing)}")
    return {p: tree[p] for p in SOUNDS}


def build(path, out):
    for stock, entry in entries(path).items():
        sha, name = SOUNDS[stock]
        data = vpk.vpk_read(path, entry)
        got = hashlib.sha256(data).hexdigest()
        if got != sha:
            sys.exit(f"{stock}: sha256 {got}, expected {sha} (a TF2 update? check the item's loop length)")
        dst = os.path.join(out, f"{name}.mp3")
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        cmd = ["ffmpeg", "-v", "error", "-y", "-f", "wav", "-i", "pipe:0", "-map_metadata", "-1"]
        cmd += ["-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "64k", dst]
        subprocess.run(cmd, input=data, check=True)
        print(f"{name}.mp3: {os.path.getsize(dst)} bytes from {len(data)}")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "archives" and len(sys.argv) == 3:
        print(" ".join(sorted({f"{e[0]:03d}" for e in entries(sys.argv[2]).values() if e[0] != 0x7FFF})))
    elif cmd == "build" and len(sys.argv) == 4:
        build(sys.argv[2], sys.argv[3])
    else:
        sys.exit(__doc__)
