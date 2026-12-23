#!/bin/bash
# Neutral Legends and special robots are under no team on the scoreboard (titantf/titan#1745), on a real TF2 server with
# bots. .github/workflows/neutral-board.yml runs it as root on a throwaway GitHub-hosted runner, never on a live server.
#
#   neutral-board.sh <out dir>
#
# neutral-board-test.sp runs titan-legends/neutral-board.sp itself. SourceTV is on, so the server packs and sends the
# player lists as it does for a player: a list with a dead entry (#1079) stops the server here. What a player's own game
# shows is not tested: no game client runs.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
FIFO=/run/board-console LOG=/var/log/srcds.log
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
keep() { smlog >"$OUT/sourcemod.log"; cp $LOG "$OUT/console.log" 2>/dev/null || true; cat $SM/logs/errors_*.log >"$OUT/errors.log" 2>/dev/null || true; chmod -R a+rX "$OUT"; }
die() { echo "FAILED: $*"; smlog | tail -n 40; tail -n 40 "$LOG" 2>/dev/null || true; keep; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

say "the test plugin" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm
bash "$ROOT/game/scripts/vendor.sh" fetch compiler /tmp/sm
/tmp/sm/addons/sourcemod/scripting/spcomp64 "$ROOT/game/tests/neutral-board-test.sp" -i/tmp/sm/addons/sourcemod/scripting/include -i"$SCRIPTING" -i"$SCRIPTING/include" -o/tmp/neutral-board-test.smx || die "the test plugin does not compile"

tf2_server
for a in metamod sourcemod; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/neutral-board-test.smx $SM/plugins/
cp "$ROOT/game/tf/addons/sourcemod/gamedata/tf2.titan.txt" $SM/gamedata/
mkdir -p $SM/logs; chown -R tf2:tf2 $TF/addons

say "a server with 10 bots and SourceTV"
printf 'hostname "neutral board"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_idledealmethod 0\ntf_bot_quota 0\nmp_autoteambalance 1\nmp_teams_unbalance_limit 1\nmp_waitingforplayers_cancel 1\ntv_enable 1\ntv_maxclients 0\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
chown tf2:tf2 $TF/cfg/server.cfg
: >$LOG; mkfifo $FIFO; exec 9<>$FIFO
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
cd $SRV
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -port 27015 +ip 0.0.0.0 +sv_lan 1 +tv_enable 1 +maxplayers 32 +map koth_harvest_final" /dev/null <$FIFO >>$LOG 2>&1 &
wait_for 240 'BOARD loaded' 1 || die "the plugin did not load"
smlog | grep -q 'are under no team on the scoreboard, and in no team' || die "the lists cannot be changed: gamedata"
sleep 15
send 'tf_bot_add 5 red noquota'; send 'tf_bot_add 5 blue noquota'
sleep 10
send 'tv_record board'

BAD=0
check() { # what, regex, how many
	if (($(smlog | grep -cE "$2" || true) >= ${3:-1})); then echo "ok: $1" | tee -a "$OUT/checks.txt"; else
		echo "FAIL: $1" | tee -a "$OUT/checks.txt"; BAD=$((BAD + 1)); fi
}
lists() { # what
	local n; n=$(smlog | grep -cE 'BOARD lists' || true)
	send "board_lists"; wait_for 10 'BOARD lists' $((n + 1)) || die "no answer"
	local line; line=$(smlog | grep -E 'BOARD lists' | tail -n 1)
	echo "${line##*BOARD }"
	if [[ $line == *"lists ok"*"bot $2" ]]; then echo "ok: $1" | tee -a "$OUT/checks.txt"; else echo "FAIL: $1" | tee -a "$OUT/checks.txt"; BAD=$((BAD + 1)); fi
}
round() { # number
	say "robot $1"
	send 'tf_bot_add 1 heavyweapons red expert TitanRobot0'
	sleep 1; lists "robot $1: on no list while it comes" in
	for _ in 1 2 3 4 5 6; do # it may wait for a respawn wave
		sleep 5; send board_out; sleep 2
		smlog | grep -cE 'Neutral on the scoreboard' >/tmp/out || true
		(($(cat /tmp/out) >= $1)) && break
	done
	wait_for 60 'BOARD switches 40' "$1" || die "robot $1 did not change sides 40 times"
}
round 1
check "one log line: scoreboard team 0, the lists as the players" 'Neutral on the scoreboard: .*TitanRobot0: real team (RED|BLU), scoreboard team 0 \(none\), players without it RED [0-9]+ BLU [0-9]+, team lists RED [0-9]+ BLU [0-9]+$'
check "40 changes of side: never on the scoreboard's teams, always in the fight" 'BOARD switches 40, checks 41, wrong 0, inside the game.s thinking [1-9][0-9]+, wrong 0, alive 1'
send board_kill; sleep 4
lists "after its death and its leaving" gone
round 2
lists "a second robot" in
check "and its 40 changes of side" 'BOARD switches 40, checks 41, wrong 0, inside the game.s thinking [1-9][0-9]+, wrong 0, alive 1' 2
send 'sm plugins reload neutral-board-test'
wait_for 20 'BOARD loaded' 2 || die "the plugin did not come back"
sleep 2; lists "after a reload of the plugin with the robot in" in
send 'sm_kick TitanRobot0'; sleep 3
lists "kicked while it is off the lists" gone
send 'tf_bot_kick all'; sleep 3
lists "everyone left" gone
send 'tv_stoprecord'; sleep 2
send 'changelevel koth_harvest_final'; sleep 25
pgrep -x srcds_linux >/dev/null || die "the server stopped"
echo "ok: the server ran to the end, SourceTV on" | tee -a "$OUT/checks.txt"
if cat $SM/logs/errors_*.log 2>/dev/null | grep -qE 'neutral-board'; then echo "FAIL: plugin errors" | tee -a "$OUT/checks.txt"; BAD=$((BAD + 1)); cut -c1-200 $SM/logs/errors_*.log | head -n 20; fi
smlog | grep -E 'BOARD (switches|lists)|Neutral on the' | sed 's/^[^]]*\] //' || true
keep
{
	echo "**Neutral robots on the scoreboard** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r')): $( ((BAD)) && echo "$BAD wrong" || echo passed)"
	echo
	sed 's/^/- /' "$OUT/checks.txt"
} >>"$GITHUB_STEP_SUMMARY"
send quit
((BAD == 0)) || { echo "FAILED: $BAD checks"; exit 1; }
say "PASSED"
