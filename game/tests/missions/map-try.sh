#!/bin/bash
# Plays the missions of the maps that map-scan.py found ready, before anybody adds them (titantf/titan#703): run.py with
# TF2's own server and the plugin mission-test.sp. .github/workflows/map-scan.yml runs it as root on a throwaway
# GitHub-hosted runner, never on a live server.
#
#   map-try.sh <scan folder> <part> <parts> <out folder>
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
SCAN=$1 PART=$2 PARTS=$3 OUT=$4
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=/srv/test
say() { echo; echo "=== $*"; }
die() { echo "FAILED: $*"; exit 1; }
. "$HERE/../tf2-server.sh"

mkdir -p $ROOT/{maps/tf,plugins,w} "$OUT"
python3 "$HERE/map-try.py" "$SCAN" "$PART" "$PARTS" >$ROOT/jobs.json
[[ $(<$ROOT/jobs.json) != "[]" ]] || { echo "nothing to play in this part"; exit 0; }
tf2_server
tf2_sourcemod "$HERE/../../.." "$HERE/mission-test.sp" $ROOT/plugins/mission-test.smx
ln -s $SRV $ROOT/base
cp -r "$SCAN"/ready/. $ROOT/maps/tf/
printf 'tf_mvm_defenders_team_size 6\ntf_mvm_max_connected_players 10\n' >$TF/cfg/titan-mvm.cfg
chown -R tf2:tf2 $ROOT $TF/addons $TF/cfg

say "play"
free -m; df -h /
python3 "$HERE/run.py" $ROOT $ROOT/jobs.json 4 5 tf2
cp $ROOT/results/* "$OUT/"
python3 - "$OUT" >>"$GITHUB_STEP_SUMMARY" <<'P'
import glob, json, sys
last = {}
for path in sorted(glob.glob(sys.argv[1] + "/*.json")):
    with open(path, encoding="utf-8") as f:
        r = json.load(f)
    last[r["mission"]] = r
print("| Mission | Result | Waves | Minutes | Why |\n|---|---|---|---|---|")
for r in last.values():
    print(f"| `{r['mission']}` | {r['status']} | {r.get('won')}/{r.get('total')} | {r['minutes']} | {r['why']} |")
P
