#!/bin/bash
# The solid part of every supply drop, chest, vault, faucet, container and gem follows its model (titantf/titan#925): the live
# plugin puts each on a real TF2 server, supply-shape.py compares where players and shots stop with the model itself, and
# a bot walks into the props, shoots and breaks them. .github/workflows/supply-shape.yml runs it as root on a throwaway
# GitHub-hosted runner, never on a live server.
#
#   supply-shape.sh <out dir>     gets the pictures (model with the boxes over it), the table and the logs
#
# No player's game takes part. What such a game needs to stop at the boxes too is checked on the server only: they are
# sent to players, with a model and as solid.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
FIFO=/run/shape-console LOG=/var/log/srcds.log
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
die() { echo "FAILED: $*"; cp $SM/logs/*.log "$LOG" "$OUT/" 2>/dev/null || true; smlog | tail -n 40; cat $SM/logs/errors_*.log 2>/dev/null | tail -n 20 || true; tail -n 40 "$LOG" 2>/dev/null || true; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

say "the test plugin" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm
bash "$ROOT/game/scripts/vendor.sh" fetch sourcemod /tmp/sm
(cd /tmp && /tmp/sm/addons/sourcemod/scripting/spcomp64 "$ROOT/game/tests/supply-shape-test.sp" -i"$SCRIPTING" -i"$ROOT/game/tests" -i/tmp/sm/addons/sourcemod/scripting/include -i"$SCRIPTING/include" -o/tmp/supply-shape-test.smx) || die "the test plugin does not compile"
# titan-supply asks titan-api, so the server does not start it without. It has no key here and calls nobody.
SPCOMP=/tmp/sm/addons/sourcemod/scripting/spcomp64 SM_INCLUDE=/tmp/sm/addons/sourcemod/scripting/include \
	bash "$ROOT/game/scripts/compile.sh" --out /tmp titan-api.sp >/tmp/compile.log 2>&1 || { tail -n 40 /tmp/compile.log; die "titan-api does not compile"; }

tf2_server python3-numpy python3-pil
for a in metamod sourcemod ripext; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/{titan-api,supply-shape-test}.smx $SM/plugins/
cp -r "$ROOT"/game/tf/addons/sourcemod/{gamedata,translations} $SM/
mkdir -p $SM/logs $SM/data $TF/cfg/sourcemod
chown -R tf2:tf2 $TF/addons $TF/cfg

say "a server with a Soldier"
printf 'hostname "shape"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_autoteambalance 0\nmp_teams_unbalance_limit 0\nmp_waitingforplayers_time 1\ntf_bot_quota 0\ntf_weapon_criticals 0\ntf_weapon_criticals_melee 0\nsv_cheats 1\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
chown tf2:tf2 $TF/cfg/server.cfg
mkfifo $FIFO; exec 9<>$FIFO
send() { echo "$1" >&9; }
wait_for() { # seconds, regex in the plugin log, how many
	local end=$((SECONDS + $1))
	while ((SECONDS < end)); do
		(($(smlog | grep -cE "$2" || true) >= $3)) && return 0
		pgrep -x srcds_linux >/dev/null || die "the server stopped"
		sleep 1
	done
	return 1
}
: >$LOG
cd $SRV
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map koth_viaduct" /dev/null <$FIFO >>$LOG 2>&1 &
for _ in {1..30}; do pgrep -x srcds_linux >/dev/null && break; sleep 1; done # it takes a moment to start
wait_for 240 'Shape test: ready' 1 || die "the plugin did not start"
sleep 15
send 'tf_bot_reevaluate_class_in_spawnroom 0'; send 'tf_bot_keep_class_after_death 1'
send 'tf_bot_add 1 soldier red noquota'
sleep 5
send 'mp_waitingforplayers_cancel 1'
sleep 15
send 'nb_stop 1'; sleep 2

BAD=0
check() { # what, seconds, console command, regex: a new line in the plugin log
	local before; before=$(smlog | grep -cE "$4" || true)
	send "$3"
	if wait_for "$2" "$4" $((before + 1)); then
		echo "ok: $1" | tee -a "$OUT/checks.txt"
	else
		echo "WRONG: $1" | tee -a "$OUT/checks.txt"
		BAD=1
	fi
}
prop() { # kind, season or tier: it stands on the ground, upright, and a player's game knows every box
	check "$1 $2: lands with its boxes, sent to players" 15 "shape_prop $1 $2" "Shape test: $1-$2 landed: [1-9][0-9]* boxes, 0 a player's game would miss, floor -?[0-4]\.[0-9] below its foot, tilt -?[0-3] -?[0-3], .* loot starts 2[345] above"
}
walk() { check "$1: a bot that walks into it stops at the boxes, without jitter" 15 shape_walk "Shape test: $1: the bot stops [0-9.]+ from its middle, -?[0-4]\.[0-9] from the boxes, and moves 0\.[0-9]+ a tick"; }
blast() { check "$1: 30 explosions around it hurt it once each" 15 shape_blast "Shape test: $1: 0 of 30 explosions"; }
fire() { # prop, slot, name, most damage a hit
	check "$1: $3 hurts it, and the health bar is told" 15 "shape_fire $2" "Shape test: $1: weapon $2 took [1-9][0-9]* health in [1-9][0-9]* hits, at most $4 at once"
}
broken() { check "$1: breaks, spills its loot and leaves nothing solid" 15 shape_break "Shape test: $1 broken: 0 entities of it left, [1-9][0-9]* more pickups"; }

for season in christmas none aprilfools birthday halloween; do
	say "$season"
	prop drop $season
	walk drop-$season
	blast drop-$season
	if [[ $season == christmas || $season == halloween ]]; then
		fire drop-$season 0 'a rocket' '([1-9][0-9]?|1[01][0-9])'
		fire drop-$season 1 'a shotgun' '[1-9][0-9]?'
		fire drop-$season 2 'a shovel' '[1-9][0-9]?'
	fi
	broken drop-$season
	prop chest $season
	walk chest-$season
	[[ $season == none ]] || check "$season: a gem is taken from 8 units around it" 10 "shape_gem $season" "Shape test: gem $season is taken from 8 units"
done
say "vault, faucets and containers"
prop vault 0; walk vault-0; blast vault-0; fire vault-0 0 'a rocket' '([1-9][0-9]?|1[01][0-9])'; broken vault-0
for tier in 0 1 2 3 4 5 6 7; do prop faucet $tier; walk faucet-$tier; done
for container in bag box; do prop $container 0; walk $container-0; done
for season in christmas halloween birthday; do prop drop $season; prop chest $season; done # another turn, most likely
send shape_clear

smlog | grep -E 'Shape test: ' | grep -v ': walks at ' | cut -c1-300 >"$OUT/log.txt" || true
cat "$OUT/log.txt"
# where the bot went, for a walk that did not end at the boxes
for prop in $(sed -nE 's/^WRONG: ([a-z0-9-]+): a bot that walks.*/\1/p' "$OUT/checks.txt" | head -n 4); do smlog | grep -F "Shape test: $prop: walks at " | cut -c1-300 || true; done
cp $SM/data/supply-shape.txt "$OUT/"
say "against the models"
python3 "$ROOT/game/tests/supply-shape.py" $TF "$OUT/supply-shape.txt" "$OUT" || BAD=1
{ cat "$OUT/table.md"; echo; grep WRONG "$OUT/checks.txt" || echo "All $(wc -l <"$OUT/checks.txt") checks with the bot passed."; } >>"$GITHUB_STEP_SUMMARY" || true
# titan-api says once that it has no key here, which is on purpose; the header lines come with any error
cat $SM/logs/errors_*.log 2>/dev/null | grep -vE 'api\.cfg missing|error session started|Info \(map|Error log file session closed' | cut -c1-240 | tee "$OUT/errors.txt" | head -n 30 || true
[[ ! -s $OUT/errors.txt ]] || die "the plugin had errors"
((BAD == 0)) || die "not every check passed, see WRONG above"
