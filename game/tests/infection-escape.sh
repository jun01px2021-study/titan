#!/bin/bash
# Plays Zombie Escape (sm_infection escape, docs/game/INFECTION.md, titantf/titan#336) from start to end on a real TF2
# server with bots: the first robots, how robots look, sound and fight, the humans who join them, both ways a round ends,
# the way out, what a kill and a round pay and count for, and the server afterwards.
# .github/workflows/infection-escape.yml runs it as root on a throwaway GitHub-hosted runner, never on a live server.
#
#   infection-escape.sh <out dir>     gets the checks, the plugins' log lines and the console
#
# The real plugins run: titan-infection, titan-modes, titan-law, titan-economy and titan-api. infection-escape-test.sp
# watches, moves and kills bots. Only players earn anything, so here a bot named "Person..." counts as one: titan-law is
# built with TITAN_BOTTEST, and three lines of titan-economy are changed. Another line writes what it pays into the log, as
# there is no website here to pay it to.
#
# Not shown, as only bots play: the text and the marker of the way out for people, and how it looks and sounds to them.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
FIFO=/run/escape-console LOG=/var/log/srcds.log
MAP=koth_viaduct # the map the docs name first; TF2 has a nav mesh for it
ROUND=120        # seconds, the shortest: the mode ends after 300 seconds when only bots are here
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
keep() {
	smlog | grep -E 'Escape test: |ZE paid|titan-infection|Game mode on' | cut -c1-400 >"$OUT/log.txt" || true
	cp $LOG "$OUT/console.log" 2>/dev/null || true
	cat $SM/logs/errors_*.log >"$OUT/errors.txt" 2>/dev/null || true
	chmod -R a+rX "$OUT"
}
die() { echo "FAILED: $*"; smlog | tail -n 40 | cut -c1-300; tail -n 40 "$LOG" 2>/dev/null || true; keep; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

say "the plugins" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm /tmp/plugins
bash "$ROOT/game/scripts/vendor.sh" fetch compiler /tmp/sm
export SPCOMP=/tmp/sm/addons/sourcemod/scripting/spcomp64 SM_INCLUDE=/tmp/sm/addons/sourcemod/scripting/include
for_test() { # file, text, what stands there in the test
	grep -qF "$2" "$1" || die "$(basename "$1") has no \"$2\" any more"
	python3 -c 'import sys; f, a, b = sys.argv[1:]; t = open(f, encoding="utf-8").read(); open(f, "w", encoding="utf-8").write(t.replace(a, b))' "$1" "$2" "$3"
}
for_test "$SCRIPTING/titan-economy/globals.sp" 'return Titan_IsValidClient(client, false);' \
	'char testName[8]; return Titan_IsValidClient(client, false) || (Titan_IsValidClient(client) && GetClientName(client, testName, sizeof(testName)) && strncmp(testName, "Person", 6) == 0);'
# TF2 has no connection time for a bot, and asking for it stops the payment half way.
for_test "$SCRIPTING/titan-economy/supercharge.sp" 'float connected = GetClientTime(client);' 'float connected = 60.0;'
for_test "$SCRIPTING/titan-economy/boosts.sp" 'TitanSupercharge_Seconds(GetClientTime(client),' 'TitanSupercharge_Seconds(60.0,'
for_test "$SCRIPTING/titan-economy/awards.sp" 'TitanAPI_AddCounter(client, key, baseMilli);' 'LogMessage("ZE paid %N %s %d", client, key, baseMilli);'
plugins() { # options and plugins of compile.sh
	bash "$ROOT/game/scripts/compile.sh" --out /tmp/plugins "$@" >/tmp/compile.log 2>&1 || { tail -n 60 /tmp/compile.log; die "the plugins do not compile"; }
}
plugins titan-infection.sp titan-modes.sp titan-api.sp titan-economy.sp
plugins --define TITAN_BOTTEST titan-law.sp
build() { (cd /tmp && $SPCOMP "$1" -i"$SCRIPTING" -i$SM_INCLUDE -i"$SCRIPTING/include" -o"/tmp/plugins/$(basename "$1" .sp).smx") || die "$(basename "$1") does not compile"; }
build "$ROOT/game/server/plugins/tf2attributes.sp"
build "$ROOT/game/tests/infection-escape-test.sp"

tf2_server
for a in metamod sourcemod ripext; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/plugins/{titan-infection,titan-modes,titan-api,titan-economy,titan-law,tf2attributes,infection-escape-test}.smx $SM/plugins/
cp -r "$ROOT"/game/tf/addons/sourcemod/{gamedata,translations} $SM/
mkdir -p $SM/logs $SM/configs/titan $TF/cfg/sourcemod
cp -r "$ROOT/game/tf/addons/sourcemod/configs/titan/modes" $SM/configs/titan/
printf 'hostname "zombie escape"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_autoteambalance 0\nmp_teams_unbalance_limit 0\nmp_scrambleteams_auto 0\nmp_waitingforplayers_time 1\nmp_bonusroundtime 5\nsv_cheats 1\ntf_bot_quota 0\ntf_bot_reevaluate_class_in_spawnroom 0\ntf_bot_keep_class_after_death 1\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
chown -R tf2:tf2 $TF/addons $TF/cfg

say "a server with bots"
: >$LOG; mkfifo $FIFO; exec 9<>$FIFO
send() { echo "$1" >&9; }
MARK=0
mark() { MARK=$(smlog | wc -l); }
new() { smlog | tail -n +$((MARK + 1)); } # the plugins' log since mark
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
seen() { # what, seconds, regex of a line in the plugins' log since mark
	if wait_new "$2" "$3"; then ok "$1"; else fail "$1"; new | grep 'Escape test: ' | tail -n 8 | cut -c1-300 || true; fi
}
reply() { # what, console command, regex of its answer in the console
	local before; before=$(grep -acE "$3" $LOG || true)
	send "$2"
	for _ in {1..10}; do
		(($(grep -acE "$3" $LOG || true) > before)) && { ok "$1"; return; }
		sleep 1
	done
	fail "$1"; tail -n 5 $LOG
}
line() { new | grep -F "Escape test: $1" | tail -n 1 | sed -E 's/^.*Escape test: //' || true; }
state() { # name: every bot into $OUT/state-<name>.txt
	send "ze_state $1"
	for _ in {1..10}; do smlog | grep -F "state $1 is all" >/dev/null && break; sleep 1; done
	smlog | sed -nE "s/.*Escape test: state $1: //p" | sort >"$OUT/state-$1.txt"
}
# What everybody has to be. Every wrong bot is printed.
#   check_state <file> <humans on RED> <first robots> <other robots>
#   check_state <file> even <bots>              no mode: two even teams of people
check_state() {
	python3 - "$@" <<'PY'
import sys
path, humans, *rest = sys.argv[1:]
HEALTH = dict(scout=125, sniper=125, soldier=200, demoman=175, medic=150, heavy=300, pyro=175, spy=125, engineer=125)
wrong, teams, kinds = [], {2: 0, 3: 0}, dict(human=0, first=0, robot=0)
for line in open(path, encoding="utf-8", errors="replace"):
    name, kind, team, alive, health, most, speed, weapons, model = [part.split(" ")[-1] if " " in part and i else part for i, part in enumerate(line.rstrip("\n").split(";")[:9])]
    team, health, most, speed = int(team), int(health), int(most), int(speed)
    body = "demo" if kind == "demoman" else kind
    teams[team] += 1
    robot = humans != "even" and team == 3
    if robot:
        more = most - HEALTH[kind]
        kinds["first" if more == 200 else "robot"] += 1
        good = more in (100, 200) and health == most and abs(speed - 300) <= 2 and weapons == "2" and model == f"models/bots/{body}/bot_{body}.mdl"
    else:
        kinds["human"] += 1
        good = most == HEALTH[kind] and len(weapons) >= 3 and model == f"models/player/{body}.mdl"
    if not good or alive != "1":
        wrong.append(line.strip())
if humans == "even":
    count = teams[2] == teams[3] and teams[2] * 2 == int(rest[0])
else:
    count = [kinds["human"], kinds["first"], kinds["robot"]] == [int(humans), *map(int, rest)]
if not count:
    print("  teams", teams, kinds)
for line in wrong:
    print("  wrong:", line)
sys.exit(0 if count and not wrong else 1)
PY
}
all() { # what, state name, what check_state wants
	local what=$1 name=$2; shift 2
	state "$name"
	if check_state "$OUT/state-$name.txt" "$@"; then ok "$what"; else fail "$what"; fi
}
server() { # name: the settings of the server, without the clocks
	mark; send "ze_server $1"
	wait_new 10 "server $1: " || die "no answer to ze_server"
	line "server $1: " | sed -E "s/^server $1: //"
}
settings() { sed -E 's/; clocks.*//' <<<"$1"; }
as_before() { # what, name
	local now; now=$(server "$2")
	[[ $(settings "$now") == "$(settings "$BEFORE")" ]] && ok "$1" || { fail "$1"; echo "  before: $BEFORE"; echo "  now:    $now"; }
}
bot() { send "tf_bot_add 1 $1 $2 normal $3 noquota"; }

cd $SRV
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -nohltv -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map $MAP" /dev/null <$FIFO >>$LOG 2>&1 &
for _ in {1..30}; do pgrep -x srcds_linux >/dev/null && break; sleep 1; done
wait_new 240 'Escape test: ready' || die "the map did not start"
sleep 5
bot soldier red PersonOne; bot soldier blue PersonTwo; bot soldier red PersonThree
bot scout red BotScout; bot sniper blue BotSniper; bot demoman red BotDemoman; bot medic blue BotMedic; bot heavyweapons red BotHeavy
bot pyro blue BotPyro; bot spy red BotSpy; bot engineer blue BotEngineer; bot scout blue BotScoutTwo
sleep 5
# not 0, so that it shows whether the mode sets them and puts them back
for c in 'mp_autoteambalance 1' 'mp_teams_unbalance_limit 1' 'mp_scrambleteams_auto 1' 'tf_dropped_weapon_lifetime 30'; do send "$c"; done
send "titan_infection_round_time $ROUND"
send 'mp_waitingforplayers_cancel 1'
sleep 20

say "before"
BEFORE=$(server before); echo "$BEFORE"
all "12 bots of all 9 classes, 6 against 6" before even 12
reply "off, and it says that it can run here" "sm_infection" 'Off\. It can run here: sm_infection'

say "it starts"
mark; START=$SECONDS
reply "staff start it" "sm_infection escape" 'Started\. It runs until sm_infection stop'
seen "contracts and pay know it as a zombie mode" 10 "Game mode on $MAP: Zombie Mod"
all "everybody is a human on RED" prepare 12 0 0
reply "it waits for the first robots" "sm_infection" 'Zombie Escape: waiting for the first infected, humans 12, infected 0'
reply "a second start does nothing" "sm_infection infection" 'A zombie mode runs already: sm_infection stop first'
NOW=$(server runs)
[[ $NOW =~ ^mp_autoteambalance\ \"0\",\ mp_teams_unbalance_limit\ \"0\",\ mp_scrambleteams_auto\ \"0\",\ tf_dropped_weapon_lifetime\ \"0\",\ sm_servertype\ \"Zombie\ Escape\",\ areas\ ([0-9]+),\ off\ ([0-9]+)\;\ clocks\ that\ run\ 0$ ]] \
	&& ((BASH_REMATCH[1] > 0 && BASH_REMATCH[1] == BASH_REMATCH[2])) \
	&& ok "the balance is off, the control point is closed and the map's clocks stand still" || fail "the server while it runs: $NOW"

say "the robots"
wait_new 25 'sound: the robots are here' || smlog | grep -F 'sound: the robots are here' >/dev/null || die "no robots after 25 seconds"
send 'ze_guard 1'; sleep 2
state first
# The humans have 900 health now, so only the robots of this state are looked at.
grep ';team 3;' "$OUT/state-first.txt" >"$OUT/state-robots.txt" || true
if check_state "$OUT/state-robots.txt" 0 2 0; then ok "2 of 12 are robots: MvM robot model, only a melee weapon, 200 health more, speed 300"; else fail "the first robots"; fi
mark; send 'ze_sound live'
wait_new 10 'say live robot: ' || die "no answer to ze_sound"
grep -E 'say live human: step asked [1-9][0-9]* left alone [1-9][0-9]*, voice asked [1-9][0-9]* left alone [1-9]' <<<"$(new)" >/dev/null && ok "a human sounds like a human" || fail "a human's sounds: $(line 'say live human')"
grep -E 'say live robot: step asked [1-9][0-9]* left alone 0, voice asked [1-9][0-9]* left alone 0; robot steps ready 18, this robot voice ready 1' <<<"$(new)" >/dev/null && ok "a robot steps and speaks like an MvM robot" || fail "a robot's sounds: $(line 'say live robot')"
mark; send ze_pay
seen "a human kills a robot" 10 'pay: dead'
seen "it pays the zombie kill" 5 'ZE paid Person[A-Za-z]+ xp:zombieKill 100$'
seen "it counts for contracts as a zombie kill" 5 'law: kill by a Person on team 2 in "[^"]*Zombie Escape'
if new | grep -E 'ZE paid .* xp:kill ' >/dev/null; then fail "it pays a normal kill too"; else ok "it pays no normal kill on top"; fi
mark; send ze_down
seen "9 of the 10 humans die" 10 'down: 9 humans died'
sleep 7
state down
grep ';team 3;' "$OUT/state-down.txt" >"$OUT/state-robots.txt" || true
if check_state "$OUT/state-robots.txt" 0 2 9; then ok "each of them is back as a robot of his class with 100 health more, and the first two still have 200"; else fail "the robots after the deaths"; fi
mark; send ze_last
seen "a robot kills the last human: the robots win" 15 'won: team 3, .* 0 humans alive'
seen "that kill counts for contracts too" 5 'law: kill by a Person on team 3 in "[^"]*Zombie Escape'
send 'ze_guard 0'

say "the next round: a human gets away"
seen "a new round starts" 40 'Escape test: a round starts'
sleep 2
all "everybody is a human on RED again" again 12 0 0
seen "the robots come again" 30 'sound: the robots are here'
send 'ze_guard 1'; send 'ze_goal in'; send 'ze_still 0'
seen "the way out opens 45 seconds before the end" $((ROUND - 20)) 'way out: open'
LINE=$(line 'way out: open'); echo "$LINE"
if [[ $LINE =~ open,\ (-?[0-9]+)\ units\ above ]] && ((BASH_REMATCH[1] >= -4 && BASH_REMATCH[1] <= 24)); then ok "it is on the ground, where a human walked"; else fail "the way out: $LINE"; fi
seen "everybody hears it" 3 'sound: the way out is open'
seen "one human is there when the clock ends: the humans win" 60 'won: team 2, way out open, .* [1-9][0-9]* of them there'
seen "the won round pays" 5 'ZE paid Person[A-Za-z]+ xp:roundWon 500000$'
seen "the won round counts for contracts" 5 'law: win_round by a Person on team 2 in "[^"]*Zombie Escape'
[[ $(line 'steps: ') =~ ^steps:\ [1-9][0-9]+ ]] && ok "the robots walked: $(line 'steps: ')" || fail "the robots did not walk"
mark
send 'ze_guard 0'; send 'ze_goal none'; send 'ze_still 1'

say "staff stop it"
wait_new 20 'Escape test: a round starts' || true # it may have started already
sleep 3
((SECONDS - START < 290)) || die "too slow: $((SECONDS - START)) seconds, the mode ends by itself after 300"
reply "staff stop it" "sm_infection stop" 'Stopped, everything is as before'
sleep 3
all "nobody is a robot, two even teams with their weapons" stopped even 12
as_before "every setting and the control point are as before" stopped
reply "it is off" "sm_infection" 'Off\. It can run here: sm_infection'
mark; send 'ze_sound off'
wait_new 10 'say off robot: ' || die "no answer to ze_sound"
grep -E 'say off robot: step asked [1-9][0-9]* left alone [1-9][0-9]*, voice asked [1-9][0-9]* left alone [1-9]' <<<"$(new)" >/dev/null && ok "BLU sounds like people again" || fail "BLU's sounds: $(line 'say off robot')"

say "nobody gets away"
mark; START=$SECONDS
reply "it starts again" "sm_infection escape" 'Started\. It runs until sm_infection stop'
send 'ze_goal out'
seen "the robots come" 40 'sound: the robots are here'
send 'ze_guard 1'; send 'ze_still 0'
seen "nobody is at the way out when the clock ends: the robots win, though humans live" $((ROUND + 20)) 'won: team 3, way out open, [1-9][0-9]* humans alive, 0 of them there'
if new | grep -E 'ZE paid .* xp:roundWon' >/dev/null; then echo "  paid: $(new | grep -E 'xp:roundWon' | tail -n 1)"; fi
send 'ze_guard 0'; send 'ze_goal none'
seen "with only bots it ends by itself after 5 minutes" $((START + 330 - SECONDS)) 'Nobody is here: the zombie mode ends'
send 'ze_still 1'; sleep 5
reply "it is off" "sm_infection" 'Off\. It can run here: sm_infection'
as_before "every setting is as before" alone
state alone
if grep -F 'models/bots/' "$OUT/state-alone.txt"; then fail "a robot is left"; else ok "no robot is left"; fi

say "the end of the map"
reply "it starts once more" "sm_infection escape" 'Started\. It runs until sm_infection stop'
sleep 2
mark; send "changelevel $MAP"
wait_new 120 'Escape test: ready' || die "the map did not change"
sleep 5
reply "it is off on the next map" "sm_infection" 'Off\. It can run here: sm_infection'
NOW=$(server nextmap)
[[ $NOW == *'sm_servertype "Escape Test"'* ]] && ok "the server has its own mode name again" || fail "the next map: $NOW"
send 'tf_bot_kick all'; sleep 3 # should any have come along
bot soldier red PersonOne; bot heavyweapons blue BotHeavy; bot pyro red BotPyro; bot medic blue BotMedic
sleep 5; send 'mp_waitingforplayers_cancel 1'; sleep 20
all "4 bots, nobody a robot" four even 4
mark
reply "it can start there" "sm_infection escape" 'Started\. It runs until sm_infection stop'
seen "a robot comes" 40 'sound: the robots are here'
sleep 2
all "1 of 4 is a robot" one 3 1 0
send 'sm plugins unload titan-infection'; sleep 3
all "without the plugin nobody is a robot" unloaded even 4
pgrep -x srcds_linux >/dev/null || die "the server stopped"

say "errors"
keep
# There is no website here, and titan-economy may say so: only what names the mode or this test is wrong.
[[ ! -s $OUT/errors.txt ]] || head -n 40 "$OUT/errors.txt" | cut -c1-300
if grep -E 'titan-infection|infection-escape-test' "$OUT/errors.txt" >/dev/null 2>&1; then fail "script errors"; else ok "no script errors of the mode"; fi

{
	echo "**Zombie Escape on a real server with bots** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r')): $( ((BAD)) && echo "$BAD wrong" || echo passed)"
	echo
	sed 's/^/- /' "$OUT/checks.txt"
	echo
	echo "- Not shown, as only bots play: the text and the marker for people, and how it looks and sounds to them."
} | tee -a "$GITHUB_STEP_SUMMARY"
send quit
((BAD == 0)) || { echo "FAILED: $BAD checks"; exit 1; }
say "PASSED"
