#!/bin/bash
# Neutral robots hunt players of both teams and leave the objective alone (titantf/titan#1960), with the real
# titan-legends on a real TF2 server with 20 bots. .github/workflows/neutral-hunt.yml runs it as root on a throwaway
# GitHub-hosted runner, never on a live server.
#
#   neutral-hunt.sh <out dir>
#
# Every visit runs twice: with titan_legends_hunt 1, and with 0, so that nothing hunts (TF2's own bot brain, as
# before #1960). So the numbers show what the hunt changes, the server's processor time included.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
FIFO=/run/hunt-console LOG=/var/log/srcds.log
FIRST=koth_viaduct # TF2 has a nav mesh for it; koth_harvest_final has none, so no robot comes there
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
keep() { smlog >"$OUT/sourcemod.log"; cp $LOG "$OUT/console.log" 2>/dev/null || true; cat $SM/logs/errors_*.log >"$OUT/errors.log" 2>/dev/null || true; chmod -R a+rX "$OUT"; }
die() { echo "FAILED: $*"; smlog | tail -n 40; tail -n 40 "$LOG" 2>/dev/null || true; keep; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

say "the plugins" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm /tmp/hunt
bash "$ROOT/game/scripts/vendor.sh" fetch compiler /tmp/sm
export SPCOMP=/tmp/sm/addons/sourcemod/scripting/spcomp64 SM_INCLUDE=/tmp/sm/addons/sourcemod/scripting/include
plugins() { # out dir, plugins
	bash "$ROOT/game/scripts/compile.sh" --out "$@" >/tmp/compile.log 2>&1 || { tail -n 60 /tmp/compile.log; die "the plugins do not compile"; }
}
build() { (cd /tmp && $SPCOMP "$1" -i"$SCRIPTING" -i$SM_INCLUDE -i"$SCRIPTING/include" -o"/tmp/hunt/$(basename "$1" .sp).smx") || die "$(basename "$1") does not compile"; }
plugins /tmp/hunt titan-api.sp titan-legends.sp
build "$ROOT/game/server/plugins/tf2attributes.sp"
build "$ROOT/game/tests/neutral-hunt-test.sp"

tf2_server
for a in metamod sourcemod ripext; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/hunt/{titan-api,titan-legends,tf2attributes,neutral-hunt-test}.smx $SM/plugins/
cp -r "$ROOT"/game/tf/addons/sourcemod/{gamedata,translations} $SM/
mkdir -p $SM/logs $SM/data; chown -R tf2:tf2 $TF/addons

say "a server with 20 bots"
printf 'hostname "neutral hunt"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_idledealmethod 0\ntf_bot_quota 0\nmp_autoteambalance 0\nmp_teams_unbalance_limit 0\nmp_waitingforplayers_cancel 1\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
chown tf2:tf2 $TF/cfg/server.cfg
: >$LOG; mkfifo $FIFO; exec 9<>$FIFO
send() { echo "$1" >&9; }
MARK=0
mark() { MARK=$(smlog | wc -l); }
new() { smlog | tail -n +$((MARK + 1)); } # the plugin log since mark
wait_new() { # seconds, regex
	local end=$((SECONDS + $1))
	while ((SECONDS < end)); do
		new | grep -E "$2" >/dev/null && return 0
		pgrep -x srcds_linux >/dev/null || die "the server stopped"
		sleep 1
	done
	return 1
}
BAD=0
ok() { echo "ok: $1" | tee -a "$OUT/checks.txt"; }
fail() { echo "FAIL: $1" | tee -a "$OUT/checks.txt"; BAD=$((BAD + 1)); }
used() { awk '{ print $14 + $15 }' "/proc/$(pgrep -x srcds_linux)/stat"; } # processor time, in 1/100 s
NEAR=0 STILL=0 RED=0 BLU=0 CPU=0 FULL=0
visit() { # name, seconds, classes: brings the robots and adds up what they did
	local try
	for try in {1..12}; do # no robot comes while the round is not running
		mark; send "ht_visit $2 $3"
		wait_new 30 'HT (out|refused)' || die "$1: no robot came and no reason is in the log"
		new | grep 'HT out' >/dev/null && break
		echo "$1, try $try: $(new | grep -m 1 -oE 'HT refused.*')"
		new | grep 'no nav mesh' >/dev/null && die "$1: a map without a nav mesh"
		sleep 10
		new | grep 'HT out' >/dev/null && break # another robot of the same visit
	done
	new | grep 'HT out' >/dev/null || die "$1: no robot came"
	sleep 10
	local cpu=$(used) at=$SECONDS
	sleep $(($2 - 25))
	CPU=$(( ($(used) - cpu) * 10 / (SECONDS - at) )) # tenths of a percent of one core
	wait_new 90 'HT done' || die "$1: the robots did not leave"
	new | grep -oE 'HT (robot|done).*' | tee "$OUT/$1.txt"
	read -r FULL NEAR STILL RED BLU < <(sed -nE 's/^HT robot class [0-9] ([a-z]+): seconds [0-9]+, by [a-z ]+ ([0-9.]+), still [a-z ]+ ([0-9.]+), .* RED ([0-9]+) BLU ([0-9]+),.*/\1 \2 \3 \4 \5/p' "$OUT/$1.txt" \
		| awk '{ f += $1 == "full"; n += $2; s += $3; r += $4; b += $5 } END { printf "%d %.0f %.0f %d %d\n", f, n, s, r, b }')
	echo "| $1 | $NEAR s | $STILL s | $RED / $BLU | $((CPU / 10)).$((CPU % 10)) % | $(sed -nE 's/.*frames, (.*)/\1/p' "$OUT/$1.txt") |" >>"$OUT/table.txt"
	sleep 5
}
hunt() { send "titan_legends_hunt $1"; sleep 1; } # 1 on, 0 TF2's own brain
bots() { send 'tf_bot_add 10 red noquota'; send 'tf_bot_add 10 blue noquota'; sleep 25; }

running() { # bots start the first round some seconds after they come
	for _ in {1..90}; do grep -q 'World triggered "Round_Start"' $LOG && return 0; sleep 1; done
	die "no round started"
}

cd $SRV
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -nohltv -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map $FIRST" /dev/null <$FIFO >>$LOG 2>&1 &
for _ in {1..30}; do pgrep -x srcds_linux >/dev/null && break; sleep 1; done
wait_new 300 'HT loaded' || die "the test plugin did not load"
sleep 15; bots; running; hunt 1

say "one robot, a full visit, on a capture point map"
visit one-hunt 150 6
new | grep -oE 'Neutral hunt: .*' | tee "$OUT/one-robot-log.txt" || true
((FULL == 1)) && ok "it stays the whole visit" || fail "it stays the whole visit"
((NEAR <= 8)) && ok "it leaves the point alone: $NEAR s by it with nobody in sight" || fail "it stood by the point for $NEAR s with nobody in sight"
((RED > 0 && BLU > 0)) && ok "it hurt players of both teams: RED $RED, BLU $BLU" || fail "it hurt RED $RED, BLU $BLU"
grep -E 'targets RED [1-9][0-9]* BLU [1-9]' "$OUT/one-robot-log.txt" >/dev/null && ok "its log has targets of both teams" || fail "its log has targets of both teams"
say "eight robots of the other classes"
visit eight-hunt 90 "1 2 3 4 5 7 8 9"
((FULL == 8)) && ok "all eight stay the whole visit" || fail "only $FULL of 8 stayed the whole visit"
((NEAR <= 40)) && ok "eight robots: $NEAR s by the point with nobody in sight" || fail "eight robots stood by the point for $NEAR s with nobody in sight"
((STILL <= 72)) && ok "eight robots: $STILL s of 720 standing still with nobody in sight" || fail "eight robots stood still for $STILL s with nobody in sight"
((RED > 0 && BLU > 0)) && ok "they hurt both teams: RED $RED, BLU $BLU" || fail "they hurt RED $RED, BLU $BLU"
AFTER=$CPU

say "the same with TF2's own bot brain, as before"
hunt 0
visit one-brain 150 6
visit eight-brain 90 "1 2 3 4 5 7 8 9"
((AFTER <= CPU + 100)) && ok "server time for eight robots, in tenths of a percent of a core: $AFTER now, $CPU before" || fail "the hunt takes much more server time: $AFTER now, $CPU before (tenths of a percent)"

say "a payload map"
hunt 1
mark; send 'changelevel pl_badwater'; sleep 45
pgrep -x srcds_linux >/dev/null || die "the server stopped"
send 'tf_bot_kick all'; sleep 3; bots; sleep 60; hunt 1 # the setup time
visit payload-hunt 60 "3 6 7 1"
((RED > 0 && BLU > 0)) && ok "payload: they hurt both teams: RED $RED, BLU $BLU" || fail "payload: they hurt RED $RED, BLU $BLU"
((NEAR <= 20)) && ok "payload: $NEAR s by the cart or a point with nobody in sight" || fail "payload: $NEAR s by the cart or a point with nobody in sight"

if cat $SM/logs/errors_*.log 2>/dev/null | grep -qE 'titan-legends|neutral-hunt'; then fail "plugin errors"; cut -c1-200 $SM/logs/errors_*.log | head -n 20; else ok "no plugin errors"; fi
keep
{
	echo "**Neutral robots hunt players** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r')): $( ((BAD)) && echo "$BAD wrong" || echo passed)"
	echo
	sed 's/^/- /' "$OUT/checks.txt"
	echo
	echo "| Visit | By an objective, nobody in sight | Still, nobody in sight | Damage RED / BLU | Server, of one core | Late frames |"
	echo "| --- | --- | --- | --- | --- | --- |"
	cat "$OUT/table.txt"
	echo
	echo '```'; cat "$OUT/one-robot-log.txt"; echo '```'
} | tee -a "$GITHUB_STEP_SUMMARY"
send quit
((BAD == 0)) || { echo "FAILED: $BAD checks"; exit 1; }
say "PASSED"
