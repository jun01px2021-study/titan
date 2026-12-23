#!/bin/bash
# Plays the custom taunts on a real TF2 server with bots (titantf/titan#1696): who may start one, how the player looks to
# the others while it runs, and that everything is put back after it. .github/workflows/custom-taunts.yml runs it as root
# on a throwaway GitHub-hosted runner, never on a live server.
#
#   custom-taunts.sh <out dir>     gets the plugin's log lines and the poses seen
#
# The model comes from the FastDL through game/server/setup-taunts.sh, as on a live server. custom-taunts-test.sp runs the
# plugin's own files, custom-taunts-store-test.sp is the shop. A server has no picture: the poses are read from the hit
# boxes, so this shows which way the body moves, not how the dance looks in the game.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
FIFO=/run/taunt-console LOG=/var/log/srcds.log
say() { echo; echo "=== $*"; }
die() { echo "FAILED: $*"; smlog | tail -n 40; tail -n 40 "$LOG" 2>/dev/null || true; exit 1; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

say "the test plugins" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm
bash "$ROOT/game/scripts/vendor.sh" fetch sourcemod /tmp/sm
for p in custom-taunts-test custom-taunts-store-test; do
	(cd /tmp && /tmp/sm/addons/sourcemod/scripting/spcomp64 "$ROOT/game/tests/$p.sp" -i"$SCRIPTING" -i/tmp/sm/addons/sourcemod/scripting/include -i"$SCRIPTING/include" -o"/tmp/$p.smx") || die "$p does not compile"
done

tf2_server
for a in metamod sourcemod; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/custom-taunts-test.smx /tmp/custom-taunts-store-test.smx $SM/plugins/
cp "$ROOT/game/tf/addons/sourcemod/gamedata/tf2.titan.txt" $SM/gamedata/
mkdir -p $SM/logs $TF/cfg/sourcemod; chown -R tf2:tf2 $TF/addons $TF/cfg # SourceMod's own plugins write their settings to cfg

say "the models, as setup.sh installs them"
gold_blob() { git hash-object --no-filters "$1"; }
tf2_install() { as_tf2 install -C -m 644 "$@"; }
G=$ROOT/game
: >$LOG
. "$ROOT/game/server/setup-taunts.sh"
MODELS=$(grep -vc '^#' "$ROOT/game/server/taunt-files.txt")
[[ $taunt_ok == "$MODELS" ]] || die "only $taunt_ok of $MODELS models installed"

say "a server with a Scout and a Soldier"
printf 'hostname "taunts"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\ntf_bot_quota 0\ntf_bot_reevaluate_class_in_spawnroom 0\ntf_bot_keep_class_after_death 1\nsv_cheats 1\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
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
cd $SRV
# SourceTV is on: SourceMod tells a plugin that a condition ended only while the players' state is sent to a client, and
# bots are none. Without it no dance would end here.
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +tv_enable 1 +map mvm_decoy" /dev/null <$FIFO >>$LOG 2>&1 &
wait_for 240 "custom taunts: $MODELS of $MODELS ready, 0 in the shop" 1 || die "the status line did not come"
smlog | grep -oE 'custom taunts: [0-9].*'
send 'tf_bot_add 1 scout red noquota'; send 'tf_bot_add 1 soldier red noquota'
sleep 10
send 'nb_stop 1'; sleep 2

DONE=0
ok() { DONE=$((DONE + 1)); echo "ok: $1" | tee -a "$OUT/checks.txt"; }
expect() { # what, console command, regex: a new line in the plugin log
	local before; before=$(smlog | grep -cE "$3" || true)
	send "$2"
	wait_for 6 "$3" $((before + 1)) || die "$1"
	ok "$1"
}
state() { expect "$1" "taunt_state scout" "Taunt test: state: $2"; }
MODEL=$(sed -n 's/^[^#].*\t\(.*floss_scout_v2.mdl\)$/\1/p' "$ROOT/game/server/taunt-files.txt")
BEFORE='taunting 0, dancing 0, model "", class bodies 0, weapon drawn 1'
DURING="taunting 1, dancing 1, model \"$MODEL\", class bodies 1, weapon drawn 0"
look() { # name
	local before; before=$(smlog | grep -c "Taunt test: looked at $1" || true)
	send "taunt_look scout $1"
	wait_for 20 "Taunt test: looked at $1" $((before + 1)) || die "no poses of $1"
}

say "the taunt"
state "before: the Scout looks as always" "$BEFORE"
look standing
expect "a Scout dances while the shop does not sell it" "taunt_try scout sm_floss" 'custom taunts: played: .* floss \(not in the shop yet\)'
sleep 1
state "during: the taunt's model, one body of the class, no weapon" "$DURING"
look floss
sleep 9
state "13 seconds later: still dancing" "$DURING"
send "taunt_end scout"; sleep 1
state "after: everything is put back" "$BEFORE"
sleep 3
send "taunt_stock scout"; sleep 1
state "the game's own Kazotsky Kick stays as it is" 'taunting 1, dancing 0, model "", class bodies 0, weapon drawn'
look kazotsky
send "taunt_end scout"; sleep 3

say "who may start it"
expect "a Soldier can't" "taunt_try soldier sm_floss" 'custom taunts: refused: .* floss \(other class\)'
send "store_sells 1"; sleep 1
expect "sold and not owned: no" "taunt_try scout sm_floss" 'custom taunts: refused: .* floss \(not owned\)'
smlog | grep -q "You don't own the Floss taunt. It costs \$149.99" || die "the price is not in the answer"
state "a refused taunt changes nothing" "$BEFORE"
send "store_sells 0"; sleep 3 # the spam protection (sm_taunt_primary 2) drops a taunt command for up to 3 s after the last
expect "out of the shop again and not owned: still no" "taunt_try scout sm_floss" 'custom taunts: refused: .* floss \(not owned\)'
send "store_sells 1"; send "taunt_own 1"; sleep 3
expect "owned: yes" "taunt_try scout sm_floss" 'custom taunts: played: .* floss \(owned\)'
sleep 1
state "during, owned" "$DURING"
expect "a normal copy has no effect" "taunt_effects scout" 'Taunt test: effects: 0 '
send "taunt_end scout"; sleep 3
EFFECT=utaunt_winterwisp_purple_parent
send "taunt_effect $EFFECT"; sleep 1
expect "an Unusual copy: the log line names its effect" "taunt_try scout sm_floss" "custom taunts: played: .* floss \(owned, Unusual effect $EFFECT\)"
sleep 1
expect "its effect plays on the dancer" "taunt_effects scout" "Taunt test: effects: 1 $EFFECT\."
state "during, with the effect" "$DURING"
send "taunt_end scout"; sleep 1
expect "the effect ends with the dance" "taunt_effects scout" 'Taunt test: effects: 0 '
sleep 3
expect "an Unusual copy again" "taunt_try scout sm_floss" "custom taunts: played: .* floss \(owned, Unusual effect $EFFECT\)"
send "taunt_effect"
send "taunt_kill scout"; sleep 2
state "a death ends it, and the next life looks as always" "$BEFORE"
expect "no effect stays behind after a death" "taunt_effects scout" 'Taunt test: effects: 0 '
sleep 3
expect "again after the death" "taunt_try scout sm_floss" 'custom taunts: played: .* floss \(owned\)'
sleep 1
send "sm plugins unload custom-taunts-test"; sleep 2
send "sm plugins load custom-taunts-test"; sleep 2
state "the plugin stops during a dance: everything is put back" "$BEFORE"

say "the poses"
smlog | sed -n 's/^.*Taunt look: //p' >"$OUT/poses.txt"
poses() { awk -v n="$1" '$1 == n { p[$2] = p[$2] $3 } END { for (i in p) if (!(p[i] in s)) { s[p[i]] = 1; c++ } print c + 0 }' "$OUT/poses.txt"; }
echo "different poses in 24 looks: standing $(poses standing), Floss $(poses floss), Kazotsky Kick $(poses kazotsky)"
for i in 0 2 4 6; do echo "Floss, look $i:"; awk -v i=$i '$1 == "floss" && $2 == i { print "  " $3 }' "$OUT/poses.txt"; done
smlog | grep -E 'custom taunts: |Taunt test: (state|told|effect)' | cut -c1-250 >"$OUT/log.txt" || true
cat $SM/logs/errors_*.log 2>/dev/null | cut -c1-200 | tee "$OUT/errors.txt" | head -n 20 || true
[[ ! -s $OUT/errors.txt ]] || die "the plugin had errors"

say "PASSED"
cat >>"$GITHUB_STEP_SUMMARY" <<END
**The custom taunts work on a real server** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r')): $DONE checks

$(sed 's/^ok: /- /' "$OUT/checks.txt")

Different poses in 24 looks at the hit boxes: standing $(poses standing), Floss $(poses floss), Kazotsky Kick $(poses kazotsky).
END
send quit
