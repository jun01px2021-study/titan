#!/usr/bin/env bash
# Release build of titan's plugins for plugin-pull.py --target github (titantf/titan#60). Run by
# .github/workflows/plugin-release.yml through titantf/.github sourcemod-plugin.yml
# (its `build` command), or by hand. Into $DIST/addons/sourcemod/plugins:
#   - every plugin of game/plugins.txt, each standalone, warnings are errors
#     (compile.sh), stamped with $VERSION and the commit;
#   - the server's own plugins (game/server/plugins/*.sp), as setup.sh builds them.
# The compiler is the one pinned in game/vendor/lock.json (artifact `compiler`).
#
#   DIST=<dir> VERSION=<major.minor.patch.n> game/scripts/plugin-release.sh
set -euo pipefail

G="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="$(dirname "$G")"
: "${DIST:?set DIST}" "${VERSION:?set VERSION}"
COMMIT="${GITHUB_SHA:-$(git -C "$ROOT" rev-parse HEAD)}"
SM="$ROOT/.sm/addons/sourcemod/scripting"

[[ -x $SM/spcomp64 ]] || "$G/scripts/vendor.sh" fetch compiler "$ROOT/.sm"
OUT="$DIST/addons/sourcemod/plugins"
mkdir -p "$OUT"
SPCOMP="$SM/spcomp64" SM_INCLUDE="$SM/include" bash "$G/scripts/compile.sh" \
	--each-standalone --out "$OUT" --version "$VERSION" --commit "$COMMIT"
# The server's own titan-* plugins carry the build number too (titantf/titan#952): the same
# include/titan/version.inc that compile.sh --version writes, first in their include path.
VINC=$(mktemp -d)
mkdir -p "$VINC/titan"
printf '#if defined _titan_version_included\n #endinput\n#endif\n#define _titan_version_included\n#define TITAN_VERSION "%s"\n#define TITAN_COMMIT "%s"\n' \
	"$VERSION" "$COMMIT" > "$VINC/titan/version.inc"
for f in "$G"/server/plugins/*.sp; do
	echo "==> server/plugins/$(basename "$f")"
	"$SM/spcomp64" "$f" -i"$VINC" -i"$SM/include" -i"$G/tf/addons/sourcemod/scripting/include" -i"$G/server/plugins/include" \
		-E -O2 -v0 -o"$OUT/$(basename "${f%.sp}").smx"
done
rm -rf "$VINC"
# The release notes and manifest.json name the compiler version.
if [[ -n ${GITHUB_ENV:-} ]]; then
	echo "SM_VERSION=$(jq -r .artifacts.compiler.version "$G/vendor/lock.json")" >> "$GITHUB_ENV"
fi
