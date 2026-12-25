#!/bin/bash
# Extra health for everyone on the normal x1000 maps, tried on a real TF2 server (titantf/titan#1924): 18 bots fight with
# the weapon list of those maps, once for each value of tf2x1000_basehealth. The table says how fast they die.
# .github/workflows/x1000-health.yml runs it as root on a throwaway GitHub-hosted runner, never on a live server.
#
#   x1000-health.sh "<values, 0 first>" <seconds for each> <out dir>
#
# The limits of it: bots carry the stock weapons only, they aim as Expert bots do and nobody uses !rtd or a grappling hook.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
VALUES=$1 EACH=$2 OUT=$3
[[ $VALUES =~ ^0(\ [0-9]{1,6})+$ && $EACH =~ ^[0-9]{2,4}$ ]] || { echo "values such as \"0 500 1000\", and seconds"; exit 2; }
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
FIFO=/run/health-console LOG=/var/log/srcds.log MAP=koth_viaduct # TF2 has a nav mesh for it, and bots cannot walk without one
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
keep() { smlog >"$OUT/sourcemod.log"; cp $LOG "$OUT/console.log" 2>/dev/null || true; cat $SM/logs/errors_*.log >"$OUT/errors.log" 2>/dev/null || true; chmod -R a+rX "$OUT"; }
die() { echo "FAILED: $*"; smlog | tail -n 40; tail -n 40 "$LOG" 2>/dev/null || true; keep; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

say "the plugins" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm /tmp/plugins
bash "$ROOT/game/scripts/vendor.sh" fetch compiler /tmp/sm
S=/tmp/sm/addons/sourcemod/scripting
for p in server/plugins/{tf2x1000,tf2attributes} tests/x1000-health-test; do
	(cd /tmp && $S/spcomp64 "$ROOT/game/$p.sp" -i"$S/include" -i"$ROOT/game/tf/addons/sourcemod/scripting/include" -i"$ROOT/game/server/plugins/include" \
		-E -O2 -v0 -o"/tmp/plugins/$(basename $p).smx") || die "$p does not compile"
done

tf2_server
for a in metamod sourcemod ripext tf2items; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
mkdir -p $SM/logs $SM/data $SM/plugins/disabled
cp /tmp/plugins/{tf2attributes,x1000-health-test}.smx $SM/plugins/
cp /tmp/plugins/tf2x1000.smx $SM/plugins/disabled/
cp -r "$ROOT"/game/tf/addons/sourcemod/{gamedata,translations} $SM/
cp "$ROOT"/game/tf/addons/sourcemod/configs/x1000.*.txt $SM/configs/
chown -R tf2:tf2 $TF/addons

say "the server"
# The last lines are those of game/custom/hub/map-cfg/load_base.cfg. The bots keep their class, so every value has the same teams.
cat >$TF/cfg/server.cfg <<'CFG'
hostname "x1000 health"
sv_lan 1
mp_timelimit 0
mp_winlimit 0
mp_maxrounds 0
sv_hibernate_when_empty 0
tf_allow_server_hibernation 0
mp_idledealmethod 0
mp_autoteambalance 0
mp_teams_unbalance_limit 0
mp_waitingforplayers_cancel 1
mp_disable_respawn_times 1
tf_bot_quota 0
tf_bot_keep_class_after_death 1
tf_bot_reevaluate_class_in_spawnroom 0
log on
sv_logecho 1
sm plugins load disabled/tf2x1000
tf2x1000_includebots 1
tf2x1000_list "pvp"
tf2x1000_enabled 1
CFG
chown tf2:tf2 $TF/cfg/server.cfg
: >$LOG; mkfifo $FIFO; exec 9<>$FIFO
send() { echo "$1" >&9; }
wait_for() { # seconds, regex
	local end=$((SECONDS + $1))
	while ((SECONDS < end)); do
		smlog | grep -E "$2" >/dev/null && return 0
		pgrep -x srcds_linux >/dev/null || die "the server stopped"
		sleep 1
	done
	return 1
}
cd $SRV
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -nohltv -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map $MAP" /dev/null <$FIFO >>$LOG 2>&1 &
for _ in {1..30}; do pgrep -x srcds_linux >/dev/null && break; sleep 1; done
wait_for 300 'XH loaded' || die "the test plugin did not load"
wait_for 60 'x1000 list "pvp" loaded: [1-9]' || die "the list of the normal x1000 maps is not on"
sleep 10
for team in red blue; do
	for class in scout soldier pyro demoman heavyweapons engineer medic sniper spy; do send "tf_bot_add 1 $class $team expert noquota"; done
done
for _ in {1..90}; do grep -q 'World triggered "Round_Start"' $LOG && break; sleep 1; done
grep -q 'World triggered "Round_Start"' $LOG || die "no round started"
sleep 20 # they walk to the point

phase() { # name, value, seconds
	say "tf2x1000_basehealth $2, $3 seconds"
	send "tf2x1000_basehealth $2"; sleep 1; send "xh_phase $1"
	for ((i = 0; i < $3; i += 5)); do sleep 5; pgrep -x srcds_linux >/dev/null || die "the server stopped"; done
	send xh_done; sleep 1
	smlog | grep 'XH done' | tail -n 1
}
for v in $VALUES; do phase "$v" "$v" "$EACH"; done
phase 0-again 0 15
grep -E 'XH done' <(smlog) >/dev/null || die "nothing was measured"

smlog >/tmp/health.log
python3 "$ROOT/game/tests/x1000-health.py" /tmp/health.log "$OUT/checks.txt" >"$OUT/table.md" || die "x1000-health.py stopped"
if cat $SM/logs/errors_*.log 2>/dev/null | grep -E 'tf2x1000|tf2attributes|x1000-health' >/tmp/plugin-errors.txt; then echo "FAIL: plugin errors" >>"$OUT/checks.txt"; cut -c1-200 /tmp/plugin-errors.txt | head -n 20; else echo "ok: no plugin errors" >>"$OUT/checks.txt"; fi
keep
BAD=$(grep -c '^FAIL' "$OUT/checks.txt" || true)
{
	echo "**Extra health on x1000** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r'), $MAP, 18 bots with stock weapons, $EACH seconds each): $( ((BAD)) && echo "$BAD wrong" || echo passed)"
	echo
	sed 's/^/- /' "$OUT/checks.txt"
	echo
	cat "$OUT/table.md"
} | tee -a "$GITHUB_STEP_SUMMARY"
send quit
((BAD == 0)) || { echo "FAILED: $BAD checks"; exit 1; }
say "PASSED"
