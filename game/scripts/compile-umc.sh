#!/usr/bin/env bash
# Build Ultimate Mapchooser (game/server/plugins/umc, titantf/titan#827) with the pinned SourceMod 1.12
# compiler. Used by game/server/setup.sh on the server and by CI (.github/workflows/game.yml).
#
#   game/scripts/compile-umc.sh <spcomp64> <out dir> [umc-core umc-nominate ...]
#
# No names: all ten plugins the x1000 Hub loads. umc-core and its modules are built together from one
# source, so the natives they share always match. UMC_DEBUG is 0 in umc/include/umc-core.inc: the old
# archive builds had it on and wrote 5 to 30 MB of DEBUG lines a day. Third-party source as released
# upstream: its compiler warnings are printed, not made errors (titan's own plugins build with -E).
set -euo pipefail

G="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SPCOMP=${1:?spcomp64 path}
OUT=${2:?output dir}
shift 2
SRC=$G/server/plugins/umc
INC="$(dirname "$SPCOMP")/include"
ALL=(umc-core umc-nominate umc-rockthevote umc-endvote umc-endvote-warnings umc-echonextmap
	umc-mapcommands umc-timelimits umc-votecommand umc-adminmenu)
[[ $# -gt 0 ]] && ALL=("$@")

[[ -x $SPCOMP ]] || { echo "compile-umc.sh: spcomp not found: $SPCOMP" >&2; exit 2; }
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
for p in "${ALL[@]}"; do
	[[ -f $SRC/$p.sp ]] || { echo "compile-umc.sh: no source for $p" >&2; exit 2; }
	(cd "$SRC" && "$SPCOMP" "$p.sp" -i"$SRC/include" -i"$INC" -i"$G/tf/addons/sourcemod/scripting/include" -O2 -v0 -o"$OUT/$p.smx")
	[[ -s $OUT/$p.smx ]] || { echo "compile-umc.sh: no output for $p" >&2; exit 1; }
done
echo "compile-umc.sh: ${ALL[*]} -> $OUT"
