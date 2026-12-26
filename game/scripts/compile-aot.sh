#!/usr/bin/env bash
# Build Attack on Teufort's aot.smx with the pinned SourceMod 1.12 compiler: the source in the release zip of
# game/server/plugins/aot/pin.env with titan's patch on it (titantf/titan#2204). Used by game/server/setup-addons.sh
# on the server and by CI (.github/workflows/game.yml).
#
#   game/scripts/compile-aot.sh <spcomp64> <out.smx> [<the release zip>]
#
# Without a zip it downloads the one in pin.env. Either way the zip has to have the sha256 of pin.env.
set -euo pipefail

G="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SPCOMP=${1:?spcomp64 path}
OUT=${2:?output .smx}
ZIP=${3:-}
DIR=$G/server/plugins/aot
INC="$(dirname "$SPCOMP")/include"
die() { echo "compile-aot.sh: $*" >&2; exit 1; }
pin() { sed -n "s/^$1=//p" "$DIR/pin.env" | tr -d '\r'; }

[[ -x $SPCOMP ]] || die "spcomp not found: $SPCOMP"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
if [[ -z $ZIP ]]; then
	ZIP=$TMP/aot.zip
	curl -fsSL --retry 3 -o "$ZIP" "$(pin AOT_URL)" || die "no download of $(pin AOT_URL)"
fi
echo "$(pin AOT_SHA256)  $ZIP" | sha256sum -c --quiet - || die "$ZIP is not the pinned release"
unzip -qo "$ZIP" 'addons/sourcemod/scripting/*' -d "$TMP/aot"
# The ceiling: never as a part of a git repository above this folder, where git apply would skip the files.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
tr -d '\r' < "$DIR/reach-steps.patch" | (cd "$TMP/aot" && GIT_CEILING_DIRECTORIES=$TMP git -c core.autocrlf=false apply -) \
	|| die "reach-steps.patch does not apply"
grep -q 'StepAotReach();' "$TMP/aot/addons/sourcemod/scripting/aot/red_intel.inc" || die "reach-steps.patch changed nothing"
mkdir -p "$(dirname "$OUT")"
OUT="$(cd "$(dirname "$OUT")" && pwd)/$(basename "$OUT")"
# As AOT's own release does it: from its source folder, SourceMod's includes first.
# sm_version and aot_build name the patch, so that a server shows which build it runs.
SUM=$(tr -d '\r' < "$DIR/reach-steps.patch" | sha256sum)
(cd "$TMP/aot/addons/sourcemod/scripting" && "$SPCOMP" aot.sp -i"$INC" -iinclude -v0 "AOT_BUILD_COMMIT=\"${SUM:0:12}\"" -o"$OUT")
[[ -s $OUT ]] || die "no output"
echo "compile-aot.sh: $OUT, aot_build ${SUM:0:12}"
