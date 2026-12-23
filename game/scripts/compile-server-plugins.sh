#!/usr/bin/env bash
# Compile the server's own plugins (game/server/plugins/*.sp), warnings are errors, as setup.sh
# does. The game checks (.github/workflows/game.yml) and the release build (plugin-release.sh) both
# run it, so a plugin that does not compile is seen on the pull request, not in the release.
#
#   game/scripts/compile-server-plugins.sh <spcomp64> <out dir> [<include dir that goes first>]
set -euo pipefail

G="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SPCOMP=${1:?spcomp64} OUT=${2:?out dir} FIRST=${3:-}
SM="$(dirname "$SPCOMP")"
mkdir -p "$OUT"
failed=0
for f in "$G"/server/plugins/*.sp; do
	echo "==> server/plugins/$(basename "$f")"
	"$SPCOMP" "$f" ${FIRST:+-i"$FIRST"} -i"$SM/include" -i"$G/tf/addons/sourcemod/scripting/include" -i"$G/server/plugins/include" \
		-E -O2 -v0 -o"$OUT/$(basename "${f%.sp}").smx" || failed=1
done
exit $failed
