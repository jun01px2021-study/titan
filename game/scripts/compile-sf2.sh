#!/usr/bin/env bash
# Build Slender Fortress (titantf/titan#43) with the pinned SourceMod 1.12 compiler. fetch-sf2.sh gets its source
# from titan's fork at the commit in game/server/plugins/slender/fork.env (#1737). Used by
# game/server/setup-addons.sh on the server, plugin-release.sh and CI (.github/workflows/game.yml).
#
#   game/scripts/compile-sf2.sh <spcomp64> <out.smx>
#
# Include order: SF2's own includes (sf2, morecolors), then the extension includes it is built against, kept in
# this repo (cbasenpc, collisionhook), then SourceMod's, then the repo's (tf2items, tf2attributes) and the server
# plugins' (nativevotes). Mostly third-party code: its compiler warnings are printed, not made errors
# (titan's own plugins build with -E).
set -euo pipefail

G="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SPCOMP=${1:?spcomp64 path}
OUT=${2:?output .smx}
KEPT=$G/server/plugins/slender/include
SRC=$G/server/plugins/slender/source
INC="$(dirname "$SPCOMP")/include"

[[ -x $SPCOMP ]] || { echo "compile-sf2.sh: spcomp not found: $SPCOMP" >&2; exit 2; }
bash "$G/scripts/fetch-sf2.sh"
mkdir -p "$(dirname "$OUT")"
OUT="$(cd "$(dirname "$OUT")" && pwd)/$(basename "$OUT")"
# Run from the source dir so `#include "sf2/..."` resolves next to sf2.sp.
(cd "$SRC" && "$SPCOMP" sf2.sp -i"$SRC/include" -i"$KEPT" -i"$INC" \
	-i"$G/tf/addons/sourcemod/scripting/include" -i"$G/server/plugins/include" -O2 -v0 -o"$OUT")
[[ -s $OUT ]] || { echo "compile-sf2.sh: no output" >&2; exit 1; }
echo "compile-sf2.sh: $OUT"
