#!/bin/bash
# The Acrylic Swords of titan.tf on a real TF2 server (titantf/titan#1650): a Demoman (a bot) who picked the level 1 or
# the level 5 sword has it after a resupply and after a death, with its fire and its hand size, and it hits.
# .github/workflows/acrylic-swords.yml runs it as root on a throwaway GitHub-hosted runner, never on a live server.
#
#   acrylic-swords.sh <out dir>     gets the plugin's log lines
#
# acrylic-swords-test.sp is the live plugin with the site's answer from acrylic-swords.json. The fire is drawn by each
# player's own game from the weapon's attribute, so this shows only that the attribute is there.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
FIFO=/run/swords-console LOG=/var/log/srcds.log
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
die() { echo "FAILED: $*"; cp $SM/logs/*.log "$LOG" "$OUT/" 2>/dev/null || true; smlog | tail -n 40; tail -n 40 "$LOG" 2>/dev/null || true; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

say "the test plugin" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm
bash "$ROOT/game/scripts/vendor.sh" fetch sourcemod /tmp/sm
for p in game/tests/acrylic-swords-test game/server/plugins/tf2attributes; do
	(cd /tmp && /tmp/sm/addons/sourcemod/scripting/spcomp64 "$ROOT/$p.sp" -i"$SCRIPTING" -i/tmp/sm/addons/sourcemod/scripting/include -i"$SCRIPTING/include" -o"/tmp/$(basename $p).smx") || die "$p does not compile"
done

# The loadout asks titan-api, so the server does not start the plugin without it. It has no key here and calls nobody.
SPCOMP=/tmp/sm/addons/sourcemod/scripting/spcomp64 SM_INCLUDE=/tmp/sm/addons/sourcemod/scripting/include \
	bash "$ROOT/game/scripts/compile.sh" --out /tmp titan-api.sp >/tmp/compile.log 2>&1 || { tail -n 40 /tmp/compile.log; die "titan-api does not compile"; }

tf2_server
for a in metamod sourcemod ripext; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/{titan-api,acrylic-swords-test,tf2attributes}.smx $SM/plugins/
cp -r "$ROOT"/game/tf/addons/sourcemod/{gamedata,translations} $SM/
# tf_econ_data, the release the servers have (game/server/setup-addons.sh); its gamedata is the repo's
curl -fsSL --retry 3 -o $SM/plugins/tf_econ_data.smx https://github.com/nosoop/SM-TFEconData/releases/download/0.19.1.10/tf_econ_data.smx
sha256sum -c <<<"80fc257d32165fd14fa71cb8616a66dcf2e233a0ee0155e78bc36be85180ca67  $SM/plugins/tf_econ_data.smx" || die "another tf_econ_data"
mkdir -p $SM/logs $SM/data $TF/cfg/sourcemod
cp "$ROOT/game/tests/acrylic-swords.json" $SM/data/
chown -R tf2:tf2 $TF/addons $TF/cfg

say "a server with a Demoman and a Scout"
printf 'hostname "swords"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_autoteambalance 0\nmp_teams_unbalance_limit 0\nmp_waitingforplayers_time 1\ntf_bot_quota 0\nsv_cheats 1\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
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
wait_for 240 'Sword test: ready' 1 || die "the plugin did not start"
sleep 15
send 'tf_bot_reevaluate_class_in_spawnroom 0'; send 'tf_bot_keep_class_after_death 1'
send 'tf_bot_add 1 demoman red noquota'; send 'tf_bot_add 1 scout blue noquota'
sleep 5
send 'mp_waitingforplayers_cancel 1'
sleep 15
send 'nb_stop 1'; sleep 2

ok() { echo "ok: $1" | tee -a "$OUT/checks.txt"; }
expect() { # what, console command, regex: a new line in the plugin log
	local before; before=$(smlog | grep -cE "$3" || true)
	send "$2"
	wait_for 12 "$3" $((before + 1)) || die "$1"
	ok "$1"
}
state() { expect "$1" sword_state "Sword test: state: $2, alive 1"; }
sword() { # level, hand size
	say "the level $1 sword"
	expect "level $1: the server gives it" "sword_pick $1" "Loadout weapon: gave .* \"Acrylic Sword \(Lvl $1\)\" \(item 132, 1 attributes, durability 0/0\) in slot 2"
	send sword_out; sleep 2
	state "level $1: in the hands, with fire, hands at $2" "tf_weapon_sword 132, from the loadout 1, in the hands 1, fire 1, hands $2"
	local hit='Sword test: hit with tf_weapon_sword for [1-9]' before try
	before=$(smlog | grep -cE "$hit" || true)
	for try in 1 2 3; do # a bot can slide out of reach of one swing
		send sword_swing
		wait_for 6 "$hit" $((before + 1)) && break
	done
	(($(smlog | grep -cE "$hit" || true) > before)) || die "level $1: it hits"
	ok "level $1: it hits (try $try)"
	sleep 3
	send sword_die; sleep 4
	send sword_out; sleep 2
	state "level $1: the same after a death" "tf_weapon_sword 132, from the loadout 1, in the hands 1, fire 1, hands $2"
}

say "without a sword"
state "without one: the Bottle" 'tf_weapon_bottle [0-9]+, from the loadout 0, in the hands [01], fire 0, hands 1\.00'
sword 1 '1\.00'
sword 5 '3\.00'
smlog | grep -E 'Sword test: |Loadout weapon' | cut -c1-250 >"$OUT/log.txt" || true
cat "$OUT/log.txt"
# titan-api says once that it has no key here, which is on purpose; the two header lines come with any error
cat $SM/logs/errors_*.log 2>/dev/null | grep -vE 'api\.cfg missing|error session started|Info \(map|Error log file session closed' | cut -c1-200 | tee "$OUT/errors.txt" | head -n 20 || true
[[ ! -s $OUT/errors.txt ]] || die "the plugin had errors"
