#!/bin/bash
# Plays tank battles (sm_tanks, docs/game/TANKS.md, titantf/titan#159) from start to end on a real TF2 server with bots:
# everybody becomes a tank, the tanks drive, shoot and wreck each other, a team wins, and afterwards everybody has his
# class back. .github/workflows/tank-battle.yml runs it as root on a throwaway GitHub-hosted runner, never on a live server.
#
#   tank-battle.sh <out dir>     gets the checks, the plugin's log lines and the console
#
# The real titan-tanks runs, started and stopped with its staff command; tank-battle-test.sp only watches and moves the
# bots. The battle is to 12 wrecks and not to 30, so that it ends well inside the 5 minutes after which the mode stops
# when only bots are here. That stop is checked too.
#
# Not shown, as only bots play: the attack key of a person (a bot's cannon fires by itself), the text and sounds that only
# people get, how a tank looks on a screen, and the hats that a player has back (TF2 takes the bots' made-up ones away).
# The goal of the map as the way to win is not shown either.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
FIFO=/run/tanks-console LOG=/var/log/srcds.log
MAP=koth_viaduct # TF2 has a nav mesh for it, and bots cannot drive without one
WRECKS=12
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
keep() {
	smlog | grep -E 'Tanks test: |titan-tanks' | cut -c1-400 >"$OUT/log.txt" || true
	cp $LOG "$OUT/console.log" 2>/dev/null || true
	cat $SM/logs/errors_*.log >"$OUT/errors.txt" 2>/dev/null || true
	chmod -R a+rX "$OUT"
}
die() { echo "FAILED: $*"; smlog | tail -n 40; tail -n 40 "$LOG" 2>/dev/null || true; keep; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

say "the plugins" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm /tmp/tanks
bash "$ROOT/game/scripts/vendor.sh" fetch compiler /tmp/sm
export SPCOMP=/tmp/sm/addons/sourcemod/scripting/spcomp64 SM_INCLUDE=/tmp/sm/addons/sourcemod/scripting/include
bash "$ROOT/game/scripts/compile.sh" --out /tmp/tanks titan-tanks.sp >/tmp/compile.log 2>&1 || { tail -n 60 /tmp/compile.log; die "titan-tanks does not compile"; }
(cd /tmp && $SPCOMP "$ROOT/game/tests/tank-battle-test.sp" -i$SM_INCLUDE -o/tmp/tanks/tank-battle-test.smx) || die "the test plugin does not compile"

tf2_server
for a in metamod sourcemod; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/tanks/{titan-tanks,tank-battle-test}.smx $SM/plugins/
cp "$ROOT/game/tf/addons/sourcemod/gamedata/tf2.titan.txt" $SM/gamedata/
mkdir -p $SM/logs $TF/cfg/sourcemod
printf 'hostname "tank battle"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_autoteambalance 0\nmp_teams_unbalance_limit 0\nmp_scrambleteams_auto 0\nmp_disable_respawn_times 1\nmp_waitingforplayers_time 1\nmp_bonusroundtime 5\nsv_cheats 1\ntf_bot_quota 0\ntf_bot_reevaluate_class_in_spawnroom 0\ntf_bot_keep_class_after_death 1\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
chown -R tf2:tf2 $TF/addons $TF/cfg

say "a server with bots"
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
expect() { # what, console command, regex of a line in the plugin log
	mark; send "$2"
	if wait_new 12 "$3"; then ok "$1"; else fail "$1"; new | grep 'Tanks test: ' | cut -c1-300 || true; fi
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
state() { # name: every RED bot into $OUT/state-<name>.txt, sorted
	mark; send "tt_state $1"; sleep 2
	new | sed -nE "s/.*Tanks test: state $1: //p" | sort >"$OUT/state-$1.txt"
	cat "$OUT/state-$1.txt"
	[[ $(wc -l <"$OUT/state-$1.txt") == 9 ]] || die "$(wc -l <"$OUT/state-$1.txt") RED bots, not one of each class"
}
same() { # what, two files
	if diff "$2" "$3"; then ok "$1"; else fail "$1"; fi
}
all_tanks() { # what, state name, how many weapons and hats are hidden
	if grep -vE "^[a-z]+ health 600 speed 200 weapons - - [0-9]+ - - - fx 6 camera 1 hidden $3 parts 4\$" "$OUT/state-$2.txt"; then fail "$1"; else ok "$1"; fi
}
line() { smlog | grep -F "Tanks test: $1" | tail -n 1 | sed -E 's/^.*Tanks test: //'; }
bots() { local team=$1 class; shift; for class in "$@"; do send "tf_bot_add 1 $class $team noquota"; done; }

cd $SRV
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -nohltv -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map $MAP" /dev/null <$FIFO >>$LOG 2>&1 &
for _ in {1..30}; do pgrep -x srcds_linux >/dev/null && break; sleep 1; done
wait_new 240 'Tanks test: ready' || die "the map did not start"
sleep 5
bots red scout sniper soldier demoman medic heavyweapons pyro spy engineer
bots blue soldier scout
sleep 5
send 'mp_waitingforplayers_cancel 1'
sleep 20

say "before"
reply "off, and it says that it can run here" "sm_tanks" 'Off\. It can run here: sm_tanks start'
expect "a hat for each RED bot" "tt_hats" 'hats: 9\.'
send tt_building
state before
expect "no tank, one building" "tt_count before" 'count before: 11 alive, 0 tanks, 0 parts, 0 strays, 1 buildings, 0 shells'
# These three have to work without the mode: else the same checks on a tank prove nothing.
expect "a player jumps" "tt_jump soldier" 'jump: rose ([4-9][0-9]|1[0-9][0-9]) units'
expect "a player taunts" "tt_taunt demoman" 'taunt: 1\.'
expect "a fall hurts a player" "tt_drop heavy" 'drop: fell [3-7][0-9][0-9] units, hurt [1-9][0-9]*, stands 1'
sleep 5
send tt_respawn; sleep 2; send tt_hats; send tt_building

say "everybody is a tank"
reply "staff start it" "sm_tanks start" 'Started\. It runs until sm_tanks stop'
sleep 2
expect "all 11 are whole tanks of 4 parts, and the building is gone" "tt_count start" 'count start: 11 alive, 11 tanks, 44 parts, 0 strays, 0 buildings, 0 shells'
state tanks
all_tanks "every class: 600 health, speed 200, only an unseen melee weapon, body and hat hidden, third person" tanks 2
reply "a second start does nothing" "sm_tanks start" 'Tank battles run already'
expect "a tank does not jump" "tt_jump soldier" 'jump: rose [0-4] units'
expect "a tank does not taunt" "tt_taunt demoman" 'taunt: 0\.'
expect "a fall does not hurt a tank" "tt_drop heavy" 'drop: fell [3-7][0-9][0-9] units, hurt 0, stands 1'
send tt_supply; sleep 3
state supplied
all_tanks "a resupply gives no weapon back" supplied '[12]'
send tt_respawn; sleep 3
state respawned
all_tanks "a new spawn is a new tank" respawned '[12]'
send "tt_kick scout"; sleep 2
expect "a player who leaves takes his tank with him" "tt_count left" 'count left: 10 alive, 10 tanks, 40 parts, 0 strays'

say "staff stop it"
send "tt_health soldier 300"; sleep 1
reply "staff stop it" "sm_tanks stop" 'Stopped, everybody is his class again'
sleep 2
state stopped
sed '/^soldier /s/health 200/health 100/' "$OUT/state-before.txt" >"$OUT/state-half.txt"
same "each class has its health, speed, weapons, body and camera back; the Soldier with half of his tank left has half of his health" "$OUT/state-half.txt" "$OUT/state-stopped.txt"
expect "nothing is left of the tanks" "tt_count stopped" 'count stopped: 10 alive, 0 tanks, 0 parts, 0 strays, 0 buildings, 0 shells'
send tt_supply; sleep 2
state full
same "a resupply gives the health of the class again" "$OUT/state-before.txt" "$OUT/state-full.txt"
expect "he jumps again" "tt_jump soldier" 'jump: rose ([4-9][0-9]|1[0-9][0-9]) units'
expect "he taunts again" "tt_taunt demoman" 'taunt: 1\.'
expect "a fall hurts again" "tt_drop heavy" 'drop: fell [3-7][0-9][0-9] units, hurt [1-9][0-9]*, stands 1'

say "a battle"
send tt_respawn; send "titan_tanks_wrecks $WRECKS"; sleep 2
BEGAN=$SECONDS
reply "it starts again" "sm_tanks start" 'Started\. It runs until sm_tanks stop'
bots blue soldier soldier heavyweapons heavyweapons pyro demoman demoman scout
sleep 6
expect "who joins is a tank too: 9 against 9" "tt_count battle" 'count battle: 18 alive, 18 tanks, 72 parts, 0 strays, 0 buildings, 0 shells'
mark; send tt_battle; send 'tt_still 0'
sleep 40; send sm_tanks; send 'tt_count midway'
wait_new 200 'Tanks test: won: ' || die "nobody won after 4 minutes: $(line 'count midway')"
wait_new 20 'Tanks test: back after the win' || die "the test plugin stopped after the win"
new | sed -nE 's/^.*Tanks test: //p' | cut -c1-300
read -r DROVE FURTHEST TOP FAST SAMPLES ROLLED MOVED < <(line 'drove: ' | sed -E 's/^drove: ([0-9]+) tanks .* furthest ([0-9]+), top speed ([0-9]+), ([0-9]+) of ([0-9]+) samples .* turned in ([0-9]+) of ([0-9]+)\.$/\1 \2 \3 \4 \5 \6 \7/') || true
read -r FIRED SLOWEST FASTEST WEAK STRONG LOADING HITS HARD < <(line 'shot: ' | sed -E 's/^shot: ([0-9]+) shells, speed ([0-9]+) to ([0-9]+), damage ([0-9]+) to ([0-9]+), loading ([0-9]+)\.([0-9][0-9]) seconds at least, ([0-9]+) hits .* and ([0-9]+) at most\.$/\1 \2 \3 \4 \5 \6\7 \8 \9/') || true
read -r TEAM FOR AGAINST SHELLED ALL AFTER < <(line 'won: ' | sed -E 's/^won: team ([0-9]) with ([0-9]+) wrecks to ([0-9]+), ([0-9]+) of ([0-9]+) by a shell, after ([0-9]+) seconds.*/\1 \2 \3 \4 \5 \6/') || true
((DROVE >= 8)) && ok "tanks drive: $DROVE of them 500 units or more, the furthest $FURTHEST" || fail "only $DROVE tanks drove 500 units"
((SAMPLES > 100 && FAST * 100 <= SAMPLES)) && ok "all at the speed of a tank: $TOP units a second at most" || fail "too fast in $FAST of $SAMPLES samples, $TOP at most"
((MOVED > 50 && ROLLED * 2 >= MOVED)) && ok "their tracks turn: in $ROLLED of $MOVED samples of a moving tank" || fail "the tracks turned in $ROLLED of $MOVED samples"
((FIRED > 50 && SLOWEST >= 1390 && FASTEST <= 1410 && WEAK == 120 && STRONG == 120)) && ok "tanks shoot: $FIRED shells of 120 damage at 1400 units a second" || fail "$FIRED shells of $WEAK to $STRONG damage at $SLOWEST to $FASTEST"
((10#${LOADING:-0} >= 240)) && ok "never faster than the cannon loads: $((10#${LOADING:-0} * 10)) ms between two shells" || fail "$((10#${LOADING:-0} * 10)) ms between two shells"
((HITS > 0 && ALL > 0 && SHELLED * 10 >= ALL * 9)) && ok "shells wreck tanks: $HITS hits of at most $HARD damage, $SHELLED of $ALL wrecks by a shell" || fail "$HITS hits, $SHELLED of $ALL wrecks by a shell"
[[ $TEAM == [23] ]] && ((FOR >= WRECKS && FOR > AGAINST)) && ok "a team wins by its wrecks: $([[ $TEAM == 2 ]] && echo RED || echo BLU), $FOR to $AGAINST after $AFTER seconds" || fail "team $TEAM won with $FOR wrecks to $AGAINST"
new | grep -E 'back after the win: [1-9][0-9]* alive, 0 not back, 0 parts, 0 shells' >/dev/null && ok "the round is won: everybody alive is his class again, no part and no shell is left" || fail "after the win: $(line 'back after the win')"

say "the next round"
wait_new 30 'count at the round start' || die "no next round"
LINE=$(new | grep 'count at the round start' | tail -n 1)
if [[ $LINE =~ :\ ([0-9]+)\ alive,\ ([0-9]+)\ tanks,\ ([0-9]+)\ parts,\ 0\ strays ]] && ((BASH_REMATCH[1] == 18 && BASH_REMATCH[2] == 18 && BASH_REMATCH[3] == 72)); then ok "all 18 are tanks again"; else fail "the next round: $LINE"; fi
reply "the wrecks start at 0" "sm_tanks" 'RED 9 tanks and 0 wrecks, BLU 9 tanks and 0 wrecks\.'
if wait_new $((BEGAN + 330 - SECONDS)) 'Nobody is here: tank battles end'; then ok "with only bots it ends by itself, after $((SECONDS - BEGAN)) seconds"; else fail "it did not end by itself"; fi
sleep 1
expect "everybody is his class again, in the middle of a round" "tt_back alone" 'back alone: [1-9][0-9]* alive, 0 not back, 0 parts, 0 shells'
send 'tt_still 1'; sleep 5
send tt_respawn; sleep 3
state after
same "and as each class was before the first tank" "$OUT/state-before.txt" "$OUT/state-after.txt"

say "the end of the map"
reply "it starts once more" "sm_tanks start" 'Started\. It runs until sm_tanks stop'
sleep 2
mark; send "changelevel $MAP"
wait_new 120 'Tanks test: ready' || die "the map did not change"
sleep 5
reply "it is off on the next map" "sm_tanks" 'Off\. It can run here: sm_tanks start'
send "tf_bot_kick all"; sleep 3 # should any have come along
bots red soldier heavyweapons; bots blue pyro medic
sleep 5; send 'mp_waitingforplayers_cancel 1'; sleep 20
expect "nobody is a tank there" "tt_count nextmap" 'count nextmap: 4 alive, 0 tanks, 0 parts, 0 strays'
reply "and it can start there" "sm_tanks start" 'Started\. It runs until sm_tanks stop'
sleep 2
expect "4 tanks" "tt_count again" 'count again: 4 alive, 4 tanks, 16 parts, 0 strays'
send 'sm plugins unload titan-tanks'; sleep 2
expect "without the plugin everybody is his class again" "tt_back unloaded" 'back unloaded: 4 alive, 0 not back, 0 parts, 0 shells'
pgrep -x srcds_linux >/dev/null || die "the server stopped"

say "errors"
keep
if [[ -s $OUT/errors.txt ]]; then fail "script errors"; head -n 40 "$OUT/errors.txt" | cut -c1-300; else ok "no script errors"; fi
if grep -aiE 'no sequence named|boss_tank|tank_track' $LOG | cut -c1-200 | sort | uniq -c | head -n 10 | grep .; then fail "TF2 complains about the tank's models"; else ok "TF2 does not complain about the tank's models"; fi

{
	echo "**Tank battles on a real server with bots** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r')): $( ((BAD)) && echo "$BAD wrong" || echo passed)"
	echo
	sed 's/^/- /' "$OUT/checks.txt"
	echo
	echo "- After the win: $(line 'back after the win')"
	echo "- Not shown, as only bots play: a person's attack key, the text and sounds for people, the look on a screen."
} | tee -a "$GITHUB_STEP_SUMMARY"
send quit
((BAD == 0)) || { echo "FAILED: $BAD checks"; exit 1; }
say "PASSED"
