#!/bin/bash
# Shows on a real TF2 server that every Death Ragdoll look leaves exactly one body on every kind of robot
# (titantf/titan#1654). .github/workflows/ragdolls.yml runs it as root on a throwaway GitHub-hosted runner, never on a
# live server.
#
#   ragdolls.sh <out dir>     gets every line of `sm_ragdoll_check`
#
# ragdolls-test.sp runs titan-cosmetics/ragdolls.sp on bots dressed as small robots, giants, a Sentry Buster and a boss:
# each kind dies with all looks, by its own slot, by a killer's and without damage. The first pass puts the old fault back
# (the mark that hides the dead player's own model taken off): the check must see two bodies then. In the third pass half
# of the bots are players with body physics off, who may not be sent a whole body (titan-cosmetics/bodies_hidden.sp,
# titantf/titan#1946). The last pass is as on a Machine Attacks map, where no whole body may be left
# (titan-cosmetics/bodies_off.sp, titantf/titan#1453).
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
FIFO=/run/ragdoll-console LOG=/var/log/srcds.log
say() { echo; echo "=== $*"; }
die() { echo "FAILED: $*"; tail -n 80 "$LOG" 2>/dev/null || true; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
mkdir -p "$OUT"

say "the test plugin, with the old fault and without" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm /tmp/fault/titan-cosmetics
bash "$ROOT/game/scripts/vendor.sh" fetch sourcemod /tmp/sm
sed 's/^\tTitan_StyleRagdoll(ragdoll, look);$/&\n\tSetEntProp(victim, Prop_Send, "m_nRenderFX", 0);/' "$SCRIPTING/titan-cosmetics/ragdolls.sp" >/tmp/fault/titan-cosmetics/ragdolls.sp
! cmp -s /tmp/fault/titan-cosmetics/ragdolls.sp "$SCRIPTING/titan-cosmetics/ragdolls.sp" || die "the old fault did not go in"
build() { # name, first include dir
	(cd /tmp && /tmp/sm/addons/sourcemod/scripting/spcomp64 "$ROOT/game/tests/ragdolls-test.sp" -i"$2" -i"$SCRIPTING" -i/tmp/sm/addons/sourcemod/scripting/include -i"$SCRIPTING/include" -o"/tmp/$1.smx") || die "$1 does not compile"
}
build fault /tmp/fault; build fixed "$SCRIPTING"

tf2_server
SM=$TF/addons/sourcemod
for a in metamod sourcemod; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/fault.smx $SM/plugins/ragdolls-test.smx
mkdir -p $SM/logs; chown -R tf2:tf2 $TF/addons

say "a Mann vs. Machine server with 18 bots"
printf 'hostname "ragdolls"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\ntf_bot_quota 0\nsv_cheats 1\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
chown tf2:tf2 $TF/cfg/server.cfg
mkfifo $FIFO; : >$LOG; exec 9<>$FIFO
send() { echo "$1" >&9; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
wait_for() { # seconds, regex in the plugin log, how many
	local end=$((SECONDS + $1))
	while ((SECONDS < end)); do
		(($(smlog | grep -cE "$2" || true) >= $3)) && return 0
		pgrep -x srcds_linux >/dev/null || die "the server stopped"
		sleep 2
	done
	return 1
}
cd $SRV
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -nohltv -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map mvm_decoy" /dev/null <$FIFO >>$LOG 2>&1 &
for _ in $(seq 120); do grep -aq 'Log file started\|started map' $LOG && break; sleep 2; done
sleep 15
send 'tf_bot_add 1 heavyweapons red noquota'; send 'tf_bot_add 17 noquota'
sleep 10
send status; sleep 2

pass() { # name, passes done before
	say "$1: 30 rounds"
	local before; before=$(smlog | wc -l)
	send ragdoll_test
	wait_for 120 'Ragdoll test: done' "$2" || die "$1: the rounds did not end"
	sleep 2
	smlog | tail -n +$((before + 1)) | sed -n 's/^.*\(Death Ragdoll check: .* on .*\)$/\1/p' | grep -vE ' on player (scout|soldier|pyro|demo|engineer|medic|sniper|spy) ' >"$OUT/$1.txt" # other bots of the game
	sed 's/.* on //; s/ (.*): / | /' "$OUT/$1.txt" | sort | uniq -c
	smlog | tail -n +$((before + 1)) | grep -oE 'Whole bodies: .*' >"$OUT/$1-whole.txt" || true
	smlog | tail -n +$((before + 1)) | grep -oE 'Bodies hidden: .*' >"$OUT/$1-sent.txt" || true
}
send ragdoll_parts
wait_for 20 'Ragdoll parts: end' 1 || die "the parts of the models were not read"
smlog | grep -oE 'Ragdoll (parts|file): .*' | tee "$OUT/parts.txt"
! grep -q ': 0 solids' "$OUT/parts.txt" || die "a robot's model has no parts"
pass fault 1
TWICE=$(grep -c ': 2 bodies' "$OUT/fault.txt" || true)
((TWICE > 0)) || die "with the old fault the check still counts one body"
cp /tmp/fixed.smx $SM/plugins/ragdolls-test.smx; chown tf2:tf2 $SM/plugins/ragdolls-test.smx
send 'sm plugins reload ragdolls-test'; sleep 3
pass fixed 2
send ragdoll_bodies_hidden; sleep 1
pass hidden 3
send ragdoll_bodies_off; sleep 1
pass off 4
cat $SM/logs/errors_*.log 2>/dev/null | cut -c1-200 | head -n 20 || true

DEATHS=$(grep -c . "$OUT/fixed.txt" || true)
ONE=$(grep -c ': 1 body, ' "$OUT/fixed.txt" || true)
MISSING=$(grep -c 'look missing' "$OUT/fixed.txt" || true)
KINDS=$(sed 's/.* on //; s/ (.*//' "$OUT/fixed.txt" | sort -u | wc -l)
LOOKS=$(sed 's/^.*check: //; s/ (.*//' "$OUT/fixed.txt" | sort -u | wc -l) # look and kind together
NORMAL=$(sed -n 's/^.*check: \(.*\) (own slot): .*normal death.*/\1/p' "$OUT/fixed.txt" | sort -u)
echo "$DEATHS deaths, $ONE with one body, $MISSING without their look; $KINDS kinds, $LOOKS of $((KINDS * 10)) kinds with looks"
echo "normal death on purpose:"; echo "$NORMAL"
((KINDS >= 17)) || die "only $KINDS kinds of robot died"
((LOOKS == KINDS * 10)) || die "not every look was tried on every kind"
((ONE == DEATHS)) || die "$((DEATHS - ONE)) deaths without exactly one body"
((MISSING == 0)) || die "$MISSING deaths without their look"
echo "whole bodies, normal:"; sort "$OUT/fixed-whole.txt" | uniq -c
echo "whole bodies, turned off:"; sort "$OUT/off-whole.txt" | uniq -c
SEEN=$(grep -vc ', 0 after' "$OUT/fixed-whole.txt" || true)
LEFT=$(grep -vc ', 0 after' "$OUT/off-whole.txt" || true)
ATONCE=$(grep -c ': 0 at the deaths, 0 after' "$OUT/off-whole.txt" || true) # the 20 rounds with damage
((SEEN >= 20)) || die "the count of whole bodies sees none when they are on"
((LEFT == 0 && ATONCE >= 15)) || die "bodies turned off: $LEFT rounds left whole ones, only $ATONCE had none at once"

echo "who was sent a whole body, with body physics off for half of them:"; cat "$OUT/hidden-sent.txt"
ROUNDS=$(grep -cE 'physics off [1-9][0-9]* asked .*others [1-9][0-9]* asked [1-9][0-9]* sent' "$OUT/hidden-sent.txt" || true) # the rounds that prove it
BAD=$(grep -vcE ': 0 forced; physics off [0-9]+ asked 0 sent; ' "$OUT/hidden-sent.txt" || true)
((ROUNDS >= 20)) || die "body physics off: only $ROUNDS rounds in which the game asked for both halves"
((BAD == 0)) || die "body physics off: $BAD rounds sent a whole body, or would without asking"

say "PASSED"
cat >>"$GITHUB_STEP_SUMMARY" <<END
**Every Death Ragdoll look leaves one body on every kind of robot** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r'))

| Check | Result |
|---|---|
| Deaths | $DEATHS, $ONE with exactly one body |
| Kinds of robot, each with all 10 looks | $KINDS |
| With the old fault put back | $TWICE deaths with two bodies |
| Body physics off for half of the players | none sent to them in $ROUNDS rounds, the others got theirs |
| Bodies turned off (Machine Attacks) | no whole body left, $ATONCE rounds with none in the frame of the deaths |

Robots that keep their normal death, because their model cannot do the look:

$(sed 's/^/- /' <<<"$NORMAL")
END
send quit
