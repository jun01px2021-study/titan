#!/bin/bash
# TF2's bots help with a team contract (titantf/titan#1960), with the real titan-missions on a real TF2 server with 20
# bots. .github/workflows/contract-bots.yml runs it as root on a throwaway GitHub-hosted runner, never on a live server.
#
#   contract-bots.sh <out dir> <escort|one|two>
#
# The parts do not need each other, so each has its own runner: the escort, and the other kinds in two halves.
#
# The escort runs for RED and for BLU with half of the bots helping, and once with titan_sidequests_bots 0, so that
# nobody helps. So the numbers show what the bots change, the server's processor time included. Then every other PvP kind
# runs once. Those need players on both teams, so titan-missions is built with TITAN_BOTTEST here: a bot whose name starts
# with "Person" counts as one. A kind goes into titan_sidequests_bots_kinds when its run passed.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1 PART=$2
[[ $PART =~ ^(escort|one|two)$ ]] || { echo "which part: escort, one or two"; exit 2; }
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
plugins /tmp/bots titan-api.sp titan-law.sp titan-revives.sp # titan-missions needs titan-law, its Medic titan-revives
plugins /tmp/bots --define TITAN_BOTTEST titan-missions.sp
build "$ROOT/game/server/plugins/tf2attributes.sp"
build "$ROOT/game/tests/contract-bots-test.sp"

tf2_server
for a in metamod sourcemod ripext; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/bots/{titan-api,titan-law,titan-revives,titan-missions,tf2attributes,contract-bots-test}.smx $SM/plugins/
cp -r "$ROOT"/game/tf/addons/sourcemod/{gamedata,translations} $SM/
mkdir -p $SM/logs $SM/data; chown -R tf2:tf2 $TF/addons

say "a server with 20 bots"
printf 'hostname "contract bots"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_idledealmethod 0\ntf_bot_quota 0\nmp_autoteambalance 0\nmp_teams_unbalance_limit 0\nmp_waitingforplayers_cancel 1\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
# The Civilian's own model is not in TF2: any player model does here. The plugin does not overwrite this file.
mkdir -p $TF/cfg/sourcemod
printf 'titan_sidequests_random 0\ntitan_sidequests_escort_seconds 150\ntitan_sidequests_bots_kinds "all"\ntitan_sidequests_civilian_model "models/player/engineer.mdl"\n' >$TF/cfg/sourcemod/titan-missions.cfg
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

# One run of another kind, up to 45 s. The log must say what bots chose, and they must have got there.
kind() { # id, regex of the choice
	local started= try i cpu at own there against close asks fails ms worst
	for try in 1 2 3; do # some need a person alive outside the spawn room
		mark; send "sm_forcecontract $1"
		wait_new 6 "Team contract $1 started" && { started=1; break; }
		sleep 10
	done
	if [[ -z $started ]]; then new | tail -n 3; fail "$1: did not start"; echo "| $1 | did not start | | | | | |" >>"$OUT/kinds.txt"; return; fi
	send cb_start; cpu=$(used) at=$SECONDS
	wait_new 45 "Contract bots: $1 is over|Team contract $1 (won|failed|called off)" || true
	CPU=$(( ($(used) - cpu) * 10 / (SECONDS - at > 0 ? SECONDS - at : 1) ))
	send cb_done; send "sm_forcecontract stop"; sleep 4
	new | grep -E 'CB |Contract bots|Team contract' | sed -E 's/^L [^[]*//' >"$OUT/kind-$1.txt"
	cat "$OUT/kind-$1.txt"
	grep -E "Contract bots: .* class [0-9]+\) ($2)" "$OUT/kind-$1.txt" >/dev/null && ok "$1: the log says what bots chose" || fail "$1: no line with '$2'"
	read -r own there against close asks fails ms worst < <(sed -nE 's/.*is over: [0-9]+ picked for their own side, ([0-9]+) s of it, ([0-9]+) s there; [0-9]+ picked against the other, ([0-9]+) s of it, ([0-9]+) s there or .*; ([0-9]+) path searches, ([0-9]+) without a way, ([0-9.]+) ms each, the slowest ([0-9.]+) ms.*/\1 \2 \3 \4 \5 \6 \7 \8/p' "$OUT/kind-$1.txt" | tail -n 1) || true
	((${there:-0} + ${close:-0} > 0)) && ok "$1: bots got there: ${there:-0} of ${own:-0} s for their side, ${close:-0} of ${against:-0} s against the other" || fail "$1: no bot got there"
	read -r RED BLU < <(sed -nE 's/.*point RED ([0-9]+) BLU ([0-9]+) percent.*/\1 \2/p' "$OUT/kind-$1.txt" | tail -n 1) || true
	echo "| $1 | $(grep -oE "class [0-9]+\) .*, [0-9]+ units" "$OUT/kind-$1.txt" | sed -E 's/^class [0-9]+\) //; s/, [0-9]+ units$//' | sort | uniq -c | sort -rn | head -n 3 | awk '{ $1 = ""; print substr($0, 2) }' | paste -sd ';' | sed 's/;/; /g') | ${there:-0} of ${own:-0} s | ${close:-0} of ${against:-0} s | RED ${RED:-0} BLU ${BLU:-0} % | $((CPU / 10)).$((CPU % 10)) % | ${asks:-0}, ${fails:-0} without a way, ${ms:-0} ms, slowest ${worst:-0} ms |" >>"$OUT/kinds.txt"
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

parts_escort() {
	say "half of the bots help"
	escort red-half red 50; helped red-half; AFTER=$CPU
	escort blue-half blue 50; helped blue-half; AFTER=$((CPU > AFTER ? CPU : AFTER))
	cat "$OUT/red-half.txt" "$OUT/blue-half.txt" | grep -E 'called off .*no active player' >/dev/null && ok "a walk that bots finished alone is called off" || fail "no walk was finished, so the bots-only win was not seen"

	say "nobody helps, as before"
	escort red-none red 0
	grep -E 'Contract bots' "$OUT/red-none.txt" >/dev/null && fail "off: a bot helped" || ok "off: no bot helps, the Civilian walked $WALKED units"
	((AFTER <= CPU + 100)) && ok "server time, in tenths of a percent of a core: $AFTER with helpers, $CPU without" || fail "the helpers take much more server time: $AFTER, $CPU without (tenths of a percent)"
}

parts_kinds() { # before the kinds: the same server with no contract and no helper
	say "the other kinds, part $PART"
	for team in red blue; do for who in 1 2; do send "tf_bot_add 1 soldier $team normal Person$team$who noquota"; done; done
	for k in protect defend destroy capture extract line crits medic hotzone crate wanted king wager pumpkin goldrush ducks heist cart defuse supply laststand fort target; do send "titan_sidequests_${k}_seconds 60"; done
	sleep 25; : >"$OUT/kinds.txt"
	local cpu=$(used) at=$SECONDS
	send cb_start; sleep 20; IDLE=$(( ($(used) - cpu) * 10 / (SECONDS - at) )); send cb_done
	send "titan_sidequests_bots 50"; sleep 1
	"kinds_$PART"
	ok "server time with no contract, in tenths of a percent of a core: $IDLE"
}

kinds_one() {
	kind protect 'guards |hunts '
	kind defend 'holds the spot|attacks the spot'
	kind destroy 'hunts the class'
	kind capture 'holds the zone'
	kind extract 'guards the way out'
	kind line 'goes (over|to) the line'
	kind crits 'hunts the enemy'
	kind medic 'revives the Medic|attacks at the Medic'
	kind hotzone 'holds the zone'
	kind crate 'holds the zone'
	kind wanted 'guards |hunts '
}

kinds_two() {
	kind king 'guards |hunts '
	kind wager 'hunts the enemy'
	kind pumpkin 'goes for a pumpkin'
	kind goldrush 'goes for the gold'
	kind ducks 'goes for a duck'
	kind heist 'goes for the case'
	kind cart 'pushes the cart'
	kind defuse 'holds the zone'
	kind supply 'guards |hunts '
	kind laststand 'guards |hunts '
	kind fort 'defends the fort|attacks the fort'
	kind target 'guards |hunts '
}

if [[ $PART == escort ]]; then parts_escort; else parts_kinds; fi

# This server has no website: that the goal contracts cannot be fetched is no fault here.
if cat $SM/logs/errors_*.log 2>/dev/null | grep -vF 'Goal contract pool unavailable' | grep -E 'titan-missions|contract-bots' >/tmp/plugin-errors.txt; then fail "plugin errors"; cut -c1-200 /tmp/plugin-errors.txt | head -n 20; else ok "no plugin errors"; fi
keep
{
	echo "**Bots in team contracts, part $PART** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r')): $( ((BAD)) && echo "$BAD wrong" || echo passed)"
	echo
	sed 's/^/- /' "$OUT/checks.txt"
	echo
	if [[ $PART == escort ]]; then
		echo "| Run | Time | Civilian walked | Teammates near | An enemy sees it | Damage to it | A bot by the point | Server, of one core | Late frames |"
		echo "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"
		cat "$OUT/table.txt"
		echo
		echo '```'; cat "$OUT/red-half.txt"; echo '```'
	else
		echo "| Contract | What bots chose | For their side: there | Against the other: there or in sight | A bot by the point | Server, of one core | Path searches |"
		echo "| --- | --- | --- | --- | --- | --- | --- |"
		cat "$OUT/kinds.txt"
	fi
} | tee -a "$GITHUB_STEP_SUMMARY"
send quit
((BAD == 0)) || { echo "FAILED: $BAD checks"; exit 1; }
say "PASSED"
