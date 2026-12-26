#!/bin/bash
# Some waves of MvM missions with few and with many defenders, on real TF2 servers with the real titan-mvm
# (titantf/titan#2084): every robot has to come and every wave has to end. .github/workflows/mission-waves.yml runs it as
# root on a throwaway GitHub-hosted runner, never on a live server. How the waves are played: waves.py and mission-waves.sp.
#
#   PLAYS="mvm_skullcove:mvm_skullcove_int_ultimate:112,119" DEFENDERS=2,6,10 mission-waves.sh <out folder>
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
[[ $PLAYS =~ ^([a-z0-9_]+:[a-z0-9_]+:[0-9]+(,[0-9]+)*( |$))+$ && $DEFENDERS =~ ^[0-9]+(,[0-9]+)*$ ]] || { echo "a wrong map, mission, wave or number"; exit 2; }
OUT=$1
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../../.." && pwd)
POPS=$REPO/game/custom/mvm/population-community
ROOT=/srv/test
say() { echo; echo "=== $*"; }
die() { echo "FAILED: $*"; exit 1; }
. "$HERE/../tf2-server.sh"
mkdir -p $ROOT/{maps/tf/maps,plugins,w} "$OUT"
for x in $PLAYS; do m=${x#*:}; [[ -f $POPS/${m%:*}.pop ]] || die "no ${m%:*} in population-community"; done

say "titan-mvm" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm
bash "$REPO/game/scripts/vendor.sh" fetch compiler /tmp/sm
SMSP=/tmp/sm/addons/sourcemod/scripting SCRIPTING=$REPO/game/tf/addons/sourcemod/scripting
SPCOMP=$SMSP/spcomp64 SM_INCLUDE=$SMSP/include bash "$REPO/game/scripts/compile.sh" --out /tmp/plugins titan-api.sp titan-mvm.sp >/tmp/compile.log 2>&1 \
	|| { tail -n 60 /tmp/compile.log; die "titan-mvm does not compile"; }
(cd /tmp && $SMSP/spcomp64 "$REPO/game/server/plugins/tf2attributes.sp" -i"$SCRIPTING" -i$SMSP/include -i"$SCRIPTING/include" -o/tmp/plugins/tf2attributes.smx) || die "tf2attributes does not compile"
(cd "$HERE" && $SMSP/spcomp64 mission-test.sp -i$SMSP/include -o$ROOT/plugins/mission-test.smx) || die "mission-test does not compile"

tf2_server
for a in metamod sourcemod ripext; do bash "$REPO/game/scripts/vendor.sh" fetch $a $TF; done
SM=$TF/addons/sourcemod
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/plugins/{titan-api,tf2attributes}.smx $SM/plugins/
cp /tmp/plugins/titan-mvm.smx $ROOT/plugins/
cp -r "$REPO"/game/tf/addons/sourcemod/{gamedata,translations} $SM/
# tf_econ_data, the release the servers have (game/server/setup-addons.sh); its gamedata is the repo's
curl -fsSL --retry 3 -o $SM/plugins/tf_econ_data.smx https://github.com/nosoop/SM-TFEconData/releases/download/0.19.1.10/tf_econ_data.smx
sha256sum -c <<<"80fc257d32165fd14fa71cb8616a66dcf2e233a0ee0155e78bc36be85180ca67  $SM/plugins/tf_econ_data.smx" || die "another tf_econ_data"
mkdir -p $SM/logs $SM/data $TF/scripts/population
cp "$POPS"/*.pop $TF/scripts/population/ # some missions take robots from another file
ln -s $SRV $ROOT/base
printf 'tf_mvm_defenders_team_size 10\ntf_mvm_max_connected_players 10\n' >$TF/cfg/titan-mvm.cfg # as on the live servers
python3 "$HERE/waves.py" jobs "$PLAYS" "$DEFENDERS" "$POPS" $ROOT >$ROOT/jobs.json
chown -R tf2:tf2 $ROOT $TF/addons $TF/cfg $TF/scripts

say "play"
FASTDL=https://fastdl.titan.tf/tf python3 "$HERE/run.py" $ROOT $ROOT/jobs.json 4 1.8 tf2
cp $ROOT/results/* "$OUT/"
zcat "$OUT"/*.log.gz | grep -E "MvM scale wave [0-9]+ (start|end)" | cut -c1-330 | head -n 60 || true

BAD=0
python3 "$HERE/waves.py" report "$PLAYS" "$DEFENDERS" "$POPS" "$OUT" >"$OUT/table.md" || BAD=1
{ echo "**Chosen waves with $DEFENDERS defenders** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r'))"; echo; cat "$OUT/table.md"; } | tee -a "$GITHUB_STEP_SUMMARY"
exit $BAD
