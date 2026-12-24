#!/bin/bash
# Shows on a real TF2 server that every weapon hurts both forts of the Defend the Fort contract (titantf/titan#1742), that
# a team cannot hurt its own fort and that nothing hurts one in setup. .github/workflows/fort-damage.yml runs it as root on
# a throwaway GitHub-hosted runner, never on a live server.
#
#   fort-damage.sh <out dir>     gets the plugin's log lines
#
# Nine bots a team, one of each class, stand at the other team's fort three at a time and use the stock weapon of each slot
# in turn (fort-damage-test.sp); then an arrow, a crossbow bolt, a Dragon's Fury ball and a Bison ring fly at each fort. What a player sees (the damage number, the hit sound) needs a client and is not tested here.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
FIFO=/run/fort-console LOG=/var/log/srcds.log
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
die() { echo "FAILED: $*"; cp $SM/logs/L*.log "$LOG" "$OUT/" 2>/dev/null || true; smlog | tail -n 40; tail -n 40 "$LOG" 2>/dev/null || true; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

say "the test plugin" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm
bash "$ROOT/game/scripts/vendor.sh" fetch sourcemod /tmp/sm
(cd /tmp && /tmp/sm/addons/sourcemod/scripting/spcomp64 "$ROOT/game/tests/fort-damage-test.sp" -i"$SCRIPTING" -i/tmp/sm/addons/sourcemod/scripting/include -i"$SCRIPTING/include" -o/tmp/fort-damage-test.smx) || die "the test does not compile"

tf2_server
for a in metamod sourcemod; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/fort-damage-test.smx $SM/plugins/
mkdir -p $SM/logs; chown -R tf2:tf2 $TF/addons

say "a server with a bot of each class on both teams"
printf 'hostname "forts"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_autoteambalance 0\nmp_teams_unbalance_limit 0\nmp_waitingforplayers_time 1\ntf_bot_quota 0\nsv_cheats 1\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
chown tf2:tf2 $TF/cfg/server.cfg
mkfifo $FIFO; exec 9<>$FIFO
send() { echo "$1" >&9; }
wait_for() { # seconds, regex in the plugin log
	local end=$((SECONDS + $1))
	while ((SECONDS < end)); do
		smlog | grep -qE "$2" && return 0
		pgrep -x srcds_linux >/dev/null || die "the server stopped"
		sleep 1
	done
	return 1
}
: >$LOG
cd $SRV
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map koth_viaduct" /dev/null <$FIFO >>$LOG 2>&1 &
sleep 5
wait_for 240 'Fort test: ready' || die "the map did not start"
sleep 5
send 'tf_bot_reevaluate_class_in_spawnroom 0'; send 'tf_bot_keep_class_after_death 1' # cheats must be on first
for team in red blue; do
	for class in scout soldier pyro demoman heavyweapons engineer medic sniper spy; do send "tf_bot_add 1 $class $team noquota"; done
done
sleep 5
send 'mp_waitingforplayers_cancel 1'
sleep 15
send 'fort_test'
wait_for 130 'Fort test: (done|no place)' || die "the test did not end"
smlog | grep -E 'Fort test|Team contract fort' | tee "$OUT/fort.txt"

say "every weapon on both forts"
for team in 2 3; do
	line=$(smlog | grep "team $team's fort ends with" || true)
	for weapon in scattergun rocketlauncher flamethrower grenadelauncher minigun shotgun_primary syringegun_medic sniperrifle revolver \
		pistol shotgun_soldier shotgun_pyro pipebomblauncher shotgun_hwg smg bat shovel fireaxe bottle fists wrench bonesaw club knife; do
		if grep -qE "tf_weapon_$weapon [1-9]" <<<"$line"; then echo "ok: team $team's fort, $weapon"; else echo "NO DAMAGE: team $team's fort, $weapon"; fi
	done
	for shot in arrow healing_bolt balloffire energy_ring; do
		if grep -qE "tf_projectile_$shot [1-9]" <<<"$line"; then echo "ok: team $team's fort, $shot"; else echo "NO DAMAGE: team $team's fort, $shot"; fi
	done
	grep -qE 'hits without damage: [1-9][0-9]* by its own team, [1-9][0-9]* in setup' <<<"$line" || { echo "NO refused hits on team $team's fort"; }
done | tee "$OUT/weapons.txt"
BAD=$(grep -c '^NO' "$OUT/weapons.txt" || true)
{ echo "Both forts, every weapon: $(grep -c '^ok' "$OUT/weapons.txt") ok, $BAD without damage"; echo; echo '```'; cat "$OUT/fort.txt" "$OUT/weapons.txt"; echo '```'; } >>"${GITHUB_STEP_SUMMARY:-/dev/null}"
[[ $BAD == 0 ]] || die "$BAD weapons or checks failed"
