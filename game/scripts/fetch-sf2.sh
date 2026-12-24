#!/usr/bin/env bash
# Fetch the Slender Fortress source (titantf/titan#1737) at the commit pinned in
# game/server/plugins/slender/fork.env into game/server/plugins/slender/source (not in git).
#
#   game/scripts/fetch-sf2.sh
#
# compile-sf2.sh runs it before each build; the game tests and the launcher pack build need it too. A source that
# is there, whole and at the pinned commit is kept, so a second run needs no network. The commit id is the check:
# git hashes everything it receives, so another source cannot come in under the same id.
set -euo pipefail

G="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIR=$G/server/plugins/slender
SRC=$DIR/source
FOLDER=addons/sourcemod/scripting

say() { echo "fetch-sf2.sh: $*"; }
die() { say "$*" >&2; exit 1; }
pin() { sed -n "s/^$1=//p" "$DIR/fork.env" | tr -d '\r'; }

REPO=$(pin SF2_REPO)
COMMIT=$(pin SF2_COMMIT)
[[ $REPO =~ ^https://github\.com/titantf/[A-Za-z0-9._-]+$ ]] || die "bad SF2_REPO in fork.env"
[[ $COMMIT =~ ^[0-9a-f]{40}$ ]] || die "bad SF2_COMMIT in fork.env: it takes a full commit id"

if [[ -f $SRC/.commit && $(<"$SRC/.commit") == "$COMMIT" ]] && (cd "$SRC" && sha256sum -c --status .sha256 2>/dev/null); then
	say "source is at $COMMIT"
	exit 0
fi

# Run from a git hook, these would point the commands below at titan's own repository.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
export GIT_TERMINAL_PROMPT=0
TMP=$(mktemp -d)
NEW=$DIR/source.new
trap 'rm -rf "$TMP" "$NEW"' EXIT

git init -q "$TMP"
for try in 1 2 3; do
	git -C "$TMP" -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=30 fetch -q --depth 1 "$REPO" "$COMMIT" && break
	(( try < 3 )) || die "could not fetch $COMMIT from $REPO"
	sleep 5
done
[[ $(git -C "$TMP" rev-parse FETCH_HEAD) == "$COMMIT" ]] || die "$REPO sent another commit than $COMMIT"

rm -rf "$NEW"
mkdir -p "$NEW"
# The files as the fork stores them, whatever line endings this machine's git prefers.
git -C "$TMP" -c core.autocrlf=false -c core.eol=lf archive --format=tar FETCH_HEAD "$FOLDER" \
	| tar -x -C "$NEW" --strip-components=3
[[ -s $NEW/sf2.sp && -s $NEW/include/sf2.inc ]] || die "$COMMIT has no $FOLDER/sf2.sp"
(cd "$NEW" && find . -type f ! -name .sha256 -print0 | sort -z | xargs -0 sha256sum > "$TMP/sums")
mv "$TMP/sums" "$NEW/.sha256"
echo "$COMMIT" > "$NEW/.commit"
rm -rf "$SRC"
mv "$NEW" "$SRC"
say "fetched $COMMIT"
