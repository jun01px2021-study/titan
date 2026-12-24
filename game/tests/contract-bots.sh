#!/bin/bash
# TF2's bots help with a team contract (titantf/titan#1960), with the real titan-missions on a real TF2 server with 20
# bots. .github/workflows/contract-bots.yml runs it as root on a throwaway GitHub-hosted runner, never on a live server.
#
#   contract-bots.sh <out dir>
#
# The escort runs for RED and for BLU with half of the bots helping, and once with titan_sidequests_bots 0, so that
# nobody helps. So the numbers show what the bots change, the server's processor time included.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
FIFO=/run/bots-console LOG=/var/log/srcds.log
FIRST=koth_viaduct # TF2 has a nav mesh for it, and bots cannot walk without one
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
keep() { smlog >"$OUT/sourcemod.log"; cp $LOG "$OUT/console.log" 2>/dev/null || true; cat $SM/logs/errors_*.log >"$OUT/errors.log" 2>/dev/null || true; chmod -R a+rX "$OUT"; }
die() { echo "FAILED: $*"; smlog | tail -n 40; tail -n 40 "$LOG" 2>/dev/null || true; keep; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

say "the plugins" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm /tmp/bots
bash "$ROOT/game/scripts/vendor.sh" fetch compiler /tmp/sm
export SPCOMP=/tmp/sm/addons/sourcemod/scripting/spcomp64 SM_INCLUDE=/tmp/sm/addons/sourcemod/scripting/include
plugins() { # out dir, plugins
	bash "$ROOT/game/scripts/compile.sh" --out "$@" >/tmp/compile.log 2>&1 || { tail -n 60 /tmp/compile.log; die "the plugins do not compile"; }
}
build() { (cd /tmp && $SPCOMP "$1" -i"$SCRIPTING" -i$SM_INCLUDE -i"$SCRIPTING/include" -o"/tmp/bots/$(basename "$1" .sp).smx") || die "$(basename "$1") does not compile"; }
plugins /tmp/bots titan-api.sp titan-law.sp titan-missions.sp # titan-missions needs titan-law
build "$ROOT/game/server/plugins/tf2attributes.sp"
build "$ROOT/game/tests/contract-bots-test.sp"

tf2_server
for a in metamod sourcemod ripext; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/bots/{titan-api,titan-law,titan-missions,tf2attributes,contract-bots-test}.smx $SM/plugins/
cp -r "$ROOT"/game/tf/addons/sourcemod/{gamedata,translations} $SM/
mkdir -p $SM/logs $SM/data; chown -R tf2:tf2 $TF/addons

say "a server with 20 bots"
printf 'hostname "contract bots"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_idledealmethod 0\ntf_bot_quota 0\nmp_autoteambalance 0\nmp_teams_unbalance_limit 0\nmp_waitingforplayers_cancel 1\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
# The Civilian's own model is not in TF2: any player model does here. The plugin does not overwrite this file.
mkdir -p $TF/cfg/sourcemod
printf 'titan_sidequests_random 0\ntitan_sidequests_escort_seconds 150\ntitan_sidequests_civilian_model "models/player/engineer.mdl"\n' >$TF/cfg/sourcemod/titan-missions.cfg
chown -R tf2:tf2 $TF/cfg/server.cfg $TF/cfg/sourcemod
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
WALKED=0 HURT=0 NEAR=0 CPU=0 POINT=0
escort() { # name, red|blue, percent of the bots that help
	send "titan_sidequests_bots $3"; sleep 1
	mark; send "sm_forcecontract escort $2"
	wait_new 15 'CB start' || die "$1: the escort did not start"
	sleep 5
	local cpu=$(used) at=$SECONDS
	wait_new 170 'CB done' || die "$1: the escort did not end"
	CPU=$(( ($(used) - cpu) * 10 / (SECONDS - at > 0 ? SECONDS - at : 1) )) # tenths of a percent of one core
	new | grep -E 'CB |Contract bots|Team contract escort' | sed -E 's/^L [^[]*//' | tee "$OUT/$1.txt"
	read -r WALKED NEAR HURT RED BLU < <(sed -nE 's/.*CB done: seconds [0-9]+, walked ([0-9]+), teammates near ([0-9]+)[.0-9]*, .* hurt ([0-9]+) by .* point RED ([0-9]+) BLU ([0-9]+) percent.*/\1 \2 \3 \4 \5/p' "$OUT/$1.txt")
	POINT=$((RED < BLU ? RED : BLU))
	echo "| $1 | $(sed -nE 's/.*CB done: seconds ([0-9]+), walked ([0-9]+), teammates near ([0-9.]+), enemy sees it ([0-9]+) percent, (hurt .* bots), point (.*) percent, .*/\1 s | \2 | \3 | \4 % | \5 | \6 %/p' "$OUT/$1.txt") | $((CPU / 10)).$((CPU % 10)) % | $(sed -nE 's/.*CB done.* frames, (.*)/\1/p' "$OUT/$1.txt") |" >>"$OUT/table.txt"
	sleep 5
}
helped() { # name
	grep -E 'Contract bots: .* guards ' "$OUT/$1.txt" >/dev/null && ok "$1: the log says who guards" || fail "$1: the log says who guards"
	grep -E 'Contract bots: .* hunts ' "$OUT/$1.txt" >/dev/null && ok "$1: the log says who hunts" || fail "$1: the log says who hunts"
	((WALKED >= 800)) && ok "$1: bots walk the Civilian: $WALKED units" || fail "$1: the Civilian walked $WALKED units"
	((HURT > 0)) && ok "$1: the other team's bots hurt it: $HURT" || fail "$1: the other team's bots did not hurt it"
	((POINT > 0)) && ok "$1: both teams still go to the point: at least $POINT % of the time" || fail "$1: a team left the point alone"
	grep -E 'Team contract escort won' "$OUT/$1.txt" >/dev/null && fail "$1: bots won it alone" || ok "$1: bots alone win nothing"
}

running() { # bots start the first round some seconds after they come
	for _ in {1..90}; do grep -q 'World triggered "Round_Start"' $LOG && return 0; sleep 1; done
	die "no round started"
}

cd $SRV
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -nohltv -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map $FIRST" /dev/null <$FIFO >>$LOG 2>&1 &
for _ in {1..30}; do pgrep -x srcds_linux >/dev/null && break; sleep 1; done
wait_new 300 'CB loaded' || die "the test plugin did not load"
wait_new 30 'bots can help' || { cat $SM/logs/errors_*.log; die "titan-missions did not load"; }
sleep 15; send 'tf_bot_add 10 red noquota'; send 'tf_bot_add 10 blue noquota'; sleep 25; running

say "half of the bots help"
escort red-half red 50; helped red-half; AFTER=$CPU
escort blue-half blue 50; helped blue-half; AFTER=$((CPU > AFTER ? CPU : AFTER))
cat "$OUT/red-half.txt" "$OUT/blue-half.txt" | grep -E 'called off .*no active player' >/dev/null && ok "a walk that bots finished alone is called off" || fail "no walk was finished, so the bots-only win was not seen"

say "nobody helps, as before"
escort red-none red 0
grep -E 'Contract bots' "$OUT/red-none.txt" >/dev/null && fail "off: a bot helped" || ok "off: no bot helps, the Civilian walked $WALKED units"
((AFTER <= CPU + 100)) && ok "server time, in tenths of a percent of a core: $AFTER with helpers, $CPU without" || fail "the helpers take much more server time: $AFTER, $CPU without (tenths of a percent)"

# This server has no website: that the goal contracts cannot be fetched is no fault here.
if cat $SM/logs/errors_*.log 2>/dev/null | grep -vF 'Goal contract pool unavailable' | grep -E 'titan-missions|contract-bots' >/tmp/plugin-errors.txt; then fail "plugin errors"; cut -c1-200 /tmp/plugin-errors.txt | head -n 20; else ok "no plugin errors"; fi
keep
{
	echo "**Bots in team contracts: escort** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r')): $( ((BAD)) && echo "$BAD wrong" || echo passed)"
	echo
	sed 's/^/- /' "$OUT/checks.txt"
	echo
	echo "| Run | Time | Civilian walked | Teammates near | An enemy sees it | Damage to it | A bot by the point | Server, of one core | Late frames |"
	echo "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"
	cat "$OUT/table.txt"
	echo
	echo '```'; cat "$OUT/red-half.txt"; echo '```'
} | tee -a "$GITHUB_STEP_SUMMARY"
send quit
((BAD == 0)) || { echo "FAILED: $BAD checks"; exit 1; }
say "PASSED"
