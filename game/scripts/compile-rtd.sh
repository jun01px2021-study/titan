#!/usr/bin/env bash
# Build Roll the Dice (RTD, titantf/titan#1813) with the pinned SourceMod 1.12 compiler. fetch-rtd.sh gets upstream's
# source at the commit in game/server/plugins/rtd/fork.env and puts titan's patches on it. Used by
# game/server/setup-addons.sh on the server, plugin-release.sh and CI (.github/workflows/game.yml).
#
#   game/scripts/compile-rtd.sh <spcomp64> <out.smx>
#
# Include order: RTD's own include (rtd2), the optional plugins it knows (updater, friendly, friendlysimple), kept in
# this repo, then SourceMod's, then the repo's (tf2attributes). Third-party code: its compiler warnings are printed,
# not made errors (titan's own plugins build with -E).
set -euo pipefail

G="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SPCOMP=${1:?spcomp64 path}
OUT=${2:?output .smx}
KEPT=$G/server/plugins/rtd/include
SRC=$(dirname "$G")/build/game/rtd/scripting
INC="$(dirname "$SPCOMP")/include"

[[ -x $SPCOMP ]] || { echo "compile-rtd.sh: spcomp not found: $SPCOMP" >&2; exit 2; }
# rtd.sp takes these with #tryinclude: without one it still builds, but loses convars or the friendly check.
for i in updater friendly friendlysimple; do
	[[ -s $KEPT/$i.inc ]] || { echo "compile-rtd.sh: no $KEPT/$i.inc" >&2; exit 2; }
done
bash "$G/scripts/fetch-rtd.sh"
mkdir -p "$(dirname "$OUT")"
OUT="$(cd "$(dirname "$OUT")" && pwd)/$(basename "$OUT")"
# Run from the source dir so `#include "rtd/..."` resolves next to rtd.sp.
(cd "$SRC" && "$SPCOMP" rtd.sp -i"$SRC/include" -i"$KEPT" -i"$INC" \
	-i"$G/tf/addons/sourcemod/scripting/include" -O2 -v0 -o"$OUT")
[[ -s $OUT ]] || { echo "compile-rtd.sh: no output" >&2; exit 1; }
echo "compile-rtd.sh: $OUT"
