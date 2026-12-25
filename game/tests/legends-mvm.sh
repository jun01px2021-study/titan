#!/bin/bash
# Beaten Legends on MvM (titantf/titan#1974, #1975, #1982), with the real titan-legends, titan-law, titan-mvm and titan-api
# on a real TF2 server. .github/workflows/legends-mvm.yml runs it as root on a throwaway GitHub-hosted runner, never on a
# live server.
#
#   legends-mvm.sh <out dir>
#
# legends-mvm-api.py stands in for the website and says all seven Legends are beaten. Two bots win a mission of four waves:
#   1  robots come for minutes, and no beaten Legend comes with them
#   2  Legend Eggs hatch I, II and III; both bots get contract progress for I; sm_despawnlegend removes II and III
#   3  Legend Eggs hatch IV to VII; one bot alone kills VII, so one gets progress
#   4  the control: with Legend IV standing in the answer, a wave does bring it; sm_despawnlegend removes it too
# and every wave and the mission stay ranked.
#
# Copies of the plugins are built for this test, and in them a bot on RED is a player: three lines are changed below, and
# titan-law is built with TITAN_BOTTEST. The rest of their code is what the servers have. Not tested here: that the
# website takes the egg out of the backpack (titan-consumables asks it before it hatches one) and what the website and
# titan-contracts do with the progress.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
FIFO=/run/legends-console LOG=/var/log/srcds.log MAP=mvm_decoy MISSION=mvm_decoy_legendstest API=/tmp/legends-api PORT=18974
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
keep() {
	smlog >"$OUT/sourcemod.log"; cp $LOG "$OUT/console.log" 2>/dev/null || true; cp $API/requests.log "$OUT/requests.log" 2>/dev/null || true
	cat $SM/logs/errors_*.log >"$OUT/errors.log" 2>/dev/null || true; chmod -R a+rX "$OUT"
}
die() { echo "FAILED: $*"; smlog | tail -n 40; tail -n 40 "$LOG" 2>/dev/null || true; keep; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

say "the plugins" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm /tmp/plugins
bash "$ROOT/game/scripts/vendor.sh" fetch compiler /tmp/sm
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
as_player() { # file, text, what stands there in the test
	grep -qF "$2" "$1" || die "$(basename "$1") has no \"$2\" any more"
	python3 -c 'import sys; f, a, b = sys.argv[1:]; t = open(f, encoding="utf-8").read(); open(f, "w", encoding="utf-8").write(t.replace(a, b))' "$1" "$2" "$3"
}
for plugin in titan-mvm titan-legends; do
	as_player "$SCRIPTING/$plugin/globals.sp" 'IsClientInGame(client) && !IsFakeClient(client);' 'IsClientInGame(client) && (!IsFakeClient(client) || GetClientTeam(client) == 2);'
done
as_player "$SCRIPTING/titan-legends/fight.sp" 'real > 0 && !IsFakeClient(attacker)' 'real > 0 && Legends_IsHuman(attacker)'
SPCOMP=/tmp/sm/addons/sourcemod/scripting/spcomp64
plugins() { # options and plugins of compile.sh
	SPCOMP=$SPCOMP SM_INCLUDE=/tmp/sm/addons/sourcemod/scripting/include bash "$ROOT/game/scripts/compile.sh" --out /tmp/plugins "$@" >/tmp/compile.log 2>&1 \
		|| { tail -n 60 /tmp/compile.log; die "the plugins do not compile"; }
}
plugins titan-api.sp titan-mvm.sp titan-legends.sp
plugins --define TITAN_BOTTEST titan-law.sp
build() { (cd /tmp && $SPCOMP "$1" -i"$SCRIPTING" -i/tmp/sm/addons/sourcemod/scripting/include -i"$SCRIPTING/include" -o"/tmp/plugins/$(basename "$1" .sp).smx") || die "$(basename "$1") does not compile"; }
build "$ROOT/game/server/plugins/tf2attributes.sp"
build "$ROOT/game/tests/legends-mvm-test.sp"

say "the stand-in for the website"
mkdir -p $API; : >$API/requests.log
answer() { echo "$1" >$API/mode.new; mv $API/mode.new $API/mode; } # beaten, rows or standing: see legends-mvm-api.py
answer beaten
python3 "$ROOT/game/tests/legends-mvm-api.py" $PORT $API >$API/out.log 2>&1 &
trap "kill $! 2>/dev/null || true" EXIT
for _ in {1..20}; do curl -fsS --max-time 5 http://127.0.0.1:$PORT/legends >/tmp/legends.json 2>/dev/null && break; sleep 0.5; done
python3 -c 'import json; a = json.load(open("/tmp/legends.json")); assert a["legends"] == [] and [r["health"] for r in a["roster"]] == [0] * 7' \
	|| { cat $API/out.log; die "the stand-in does not say that all seven are beaten"; }

tf2_server
for a in metamod sourcemod ripext; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/plugins/{titan-api,titan-law,titan-mvm,titan-legends,tf2attributes,legends-mvm-test}.smx $SM/plugins/
cp -r "$ROOT"/game/tf/addons/sourcemod/{gamedata,translations} $SM/
# tf_econ_data, the release the servers have (game/server/setup-addons.sh); its gamedata is the repo's
curl -fsSL --retry 3 -o $SM/plugins/tf_econ_data.smx https://github.com/nosoop/SM-TFEconData/releases/download/0.19.1.10/tf_econ_data.smx
sha256sum -c <<<"80fc257d32165fd14fa71cb8616a66dcf2e233a0ee0155e78bc36be85180ca67  $SM/plugins/tf_econ_data.smx" || die "another tf_econ_data"
mkdir -p $SM/logs $SM/data $SM/configs/titan $TF/scripts/population
printf '"TitanAPI"\n{\n\t"base_url" "http://127.0.0.1:%s"\n\t"token" "gs_only_for_this_test_server"\n\t"allow_insecure" "1"\n}\n' $PORT >$SM/configs/titan/api.cfg
{
	printf 'WaveSchedule\n{\n\tStartingCurrency 400\n'
	for _ in 1 2 3 4; do
		printf '\tWave\n\t{\n\t\tStartWaveOutput\n\t\t{\n\t\t\tTarget wave_start_relay\n\t\t\tAction Trigger\n\t\t}\n\t\tDoneOutput\n\t\t{\n\t\t\tTarget wave_finished_relay\n\t\t\tAction Trigger\n\t\t}\n'
		printf '\t\tWaveSpawn\n\t\t{\n\t\t\tWhere spawnbot\n\t\t\tTotalCount 140\n\t\t\tMaxActive 10\n\t\t\tSpawnCount 2\n\t\t\tWaitBetweenSpawns 1\n\t\t\tTotalCurrency 140\n'
		printf '\t\t\tTFBot\n\t\t\t{\n\t\t\t\tClass Soldier\n\t\t\t\tSkill Easy\n\t\t\t\tAttributes IgnoreFlag\n\t\t\t}\n\t\t}\n\t}\n'
	done
	printf '}\n'
} >$TF/scripts/population/$MISSION.pop
chown -R tf2:tf2 $TF/addons $TF/scripts

say "the server"
printf 'hostname "beaten legends"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_idledealmethod 0\ntf_bot_quota 0\nsv_cheats 0\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
chown tf2:tf2 $TF/cfg/server.cfg
: >$LOG; mkfifo $FIFO; exec 9<>$FIFO
send() { echo "$1" >&9; }
MARK=0
mark() { MARK=$(smlog | wc -l); }
new() { smlog | tail -n +$((MARK + 1)); } # the plugin log since mark
wait_new() { # seconds, regex
	local end=$((SECONDS + $1))
	while ((SECONDS < end)); do
		new | grep -aE "$2" >/dev/null && return 0
		pgrep -x srcds_linux >/dev/null || die "the server stopped"
		sleep 1
	done
	return 1
}
BAD=0
ok() { echo "ok: $1" | tee -a "$OUT/checks.txt"; }
fail() { echo "FAIL: $1" | tee -a "$OUT/checks.txt"; BAD=$((BAD + 1)); }
check() { if wait_new "${3:-15}" "$2"; then ok "$1"; else fail "$1"; new | grep -aE 'LEG |[Ll]egend|time:' | tail -n 12 || true; fi; } # what, regex since mark, seconds
never() { if new | grep -aE "$2"; then fail "$1"; else ok "$1"; fi; }
console() { # command: what the server answers
	local from; from=$(wc -l <$LOG)
	send "$1"; sleep 2
	tail -n +$((from + 1)) $LOG | tr -d '\r'
}
eggs_out() { console sm_legends | grep -acE 'HP +\(egg\)' || true; } # how many egg Legends live, says titan-legends
polls() { grep -c '^GET /legends 200' $API/requests.log || true; }
wait_poll() { # titan-legends asks every minute: it has the answer of now
	local was end=$((SECONDS + 90)); was=$(polls)
	while (($(polls) == was)); do ((SECONDS < end)) || die "titan-legends asks no more"; sleep 1; done
	sleep 3
}
fight() { mark; send "leg_wave"; wait_new 60 'LEG wave runs' || die "the wave does not start"; }
VALID='asks first|run invalid|starts invalid|not ranked'
win() { # wave
	never "wave $1: nothing made the run invalid or asked to" "$VALID"
	send "leg_win 1"; wait_new 240 "time: wave $1 of .* won in" || die "wave $1 is not won"; send "leg_win 0"
	check "wave $1 is ranked" "time: wave $1 of $MAP \($MISSION\) won in .*, ranked\$"
}
egg() { # slot, numeral and name
	send "leg_egg $1"; wait_new 60 "LEG (egg $1 hatched|no egg $1:)" || true
	check "a Legend Egg hatches the beaten Legend $2" "Legend egg: hatched steamid .* slot $1 mode mvm map $MAP .* result ok legend [0-9a-f]{24}\$"
	check "Legend $2 is out, in the wave as a support robot" "Legends: Legend $2 \(slot [0-9]+\) is a support robot" 5
}
late() { # what, seconds: robots come well after the 20 s a wave waits for its Legend
	local n; sleep "$2"; n=$(new | grep -acE 'LEG robot came [0-9]+ s into the wave' || true)
	((n >= 8)) && ok "$1: $n robots came that could have been a Legend" || fail "$1: only $n robots came that could have been a Legend"
}
CAME='Legends: spawned Legend|Legends: Legend .* is (a support|still a wave) robot' # any Legend, whoever brought it

cd $SRV
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -nohltv -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map $MAP" /dev/null <$FIFO >>$LOG 2>&1 &
for _ in {1..30}; do pgrep -x srcds_linux >/dev/null && break; sleep 1; done # it takes a moment to start
wait_new 300 'LEG loaded' || die "the test plugin did not load"
check "titan-legends knows all seven from the answer, all beaten" 'Legend egg: 7 of 7 legends can hatch, awake or beaten \(from the API' 90
sleep 10; send "leg_bots"
wait_new 20 'LEG bots in' || die "the bots did not come in"
send "titan_legends_egg_cooldown 0" # one bot hatches all seven
mark; send "tf_mvm_popfile $MISSION"; sleep 8

say "wave 1: no beaten Legend comes by itself"
fight
late "all beaten" 75
never "none came while no Legend is awake" "$CAME"
console sm_legends | grep -a 'None awake in the last poll' >/dev/null && ok "sm_legends: none awake" || fail "sm_legends: none awake"
answer rows; wait_poll
listed=$(console sm_legends | grep -acE 'pool 0 / 100,000 HP' || true)
((listed == 7)) && ok "sm_legends: seven listed with a pool of 0" || fail "sm_legends: $listed of seven listed with a pool of 0"
START=$MARK; mark
late "all beaten and listed" 45
MARK=$START # the whole wave again
never "none came while the seven are listed without health" "$CAME"
answer beaten; wait_poll
win 1

say "wave 2: Legend Eggs hatch beaten Legends, two players get progress, sm_despawnlegend removes the others"
sleep 8; fight; sleep 5
egg 1 "I One"; egg 2 "II Two"; egg 3 "III Three"
wait_poll # the answer says again that all are beaten
out=$(eggs_out)
((out == 3)) && ok "the next answer (all beaten) does not send them away" || fail "after the next answer (all beaten) $out of 3 are out"
never "none left before it was killed or removed" 'Legends: Legend .* out for '
send "leg_shoot 1 2"
check "Legend I dies and two players get contract progress" 'Legends: legend slot 1 destroyed, contract progress for 2 player\(s\)$' 60
check "titan-law passes it on for Person One" 'LEG law Person One destroy_legend_1 \+1$'
check "titan-law passes it on for Person Two" 'LEG law Person Two destroy_legend_1 \+1$'
console sm_despawnlegend | grep -a 'Removed Legend II ' >/dev/null && ok "sm_despawnlegend says what it removed" || fail "sm_despawnlegend says what it removed"
check "sm_despawnlegend removes Legend II" 'removed legend Legend II .*Two \([0-9a-f]{24}\)$'
check "sm_despawnlegend removes Legend III" 'removed legend Legend III .*Three \([0-9a-f]{24}\)$'
out=$(eggs_out)
((out == 0)) && ok "no Legend is left" || fail "$out Legends are left"
never "a removed Legend gives no contract progress" 'legend slot [23] destroyed|destroy_legend_[23]'
win 2

say "wave 3: the other four, and one player alone"
sleep 8; fight; sleep 5
egg 4 "IV Four"; egg 5 "V Five"; egg 6 "VI Six"
send "sm_despawnlegend"
check "sm_despawnlegend removes Legend VI" 'removed legend Legend VI .*Six \([0-9a-f]{24}\)$'
egg 7 "VII Seven"
send "leg_shoot 7 1"
check "who did not hurt Legend VII gets nothing for it" 'Legends: legend slot 7 destroyed, contract progress for 1 player\(s\)$' 60
check "titan-law passes it on for Person One" 'LEG law Person One destroy_legend_7 \+1$'
never "and not for Person Two" 'LEG law Person Two destroy_legend_7'
never "only eggs brought a Legend" 'Legends: spawned Legend'
win 3

say "wave 4: the control, Legend IV stands"
answer standing; wait_poll
fight
check "a wave brings a Legend that stands" 'Legends: spawned Legend IV Four \(slot 4\)' 90
send "sm_despawnlegend IV"
check "sm_despawnlegend removes the wave's Legend" 'removed legend Legend IV .*Four \([0-9a-f]{24}\)$'
win 4
check "the mission is ranked after three uses of sm_despawnlegend" "time: mission $MAP \($MISSION\) won in .*, 4 waves, 0 lost tries, ranked\$"

smlog | grep -aE 'LEG |[Ll]egend|time: ' | grep -avE 'LEG robot came|Legend egg: refused' | sed 's/^L [^ ]* - \([0-9:]*\): */\1 /' | tee "$OUT/lines.txt" || true
cat $SM/logs/errors_*.log 2>/dev/null | cut -c1-220 | sort | uniq -c | head -n 30 || true
keep
{
	echo "**Beaten Legends on MvM** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r')): $( ((BAD)) && echo "$BAD wrong" || echo passed)"
	echo
	sed 's/^/- /' "$OUT/checks.txt"
	echo
	echo '```'; cat "$OUT/lines.txt"; echo '```'
} >>"$GITHUB_STEP_SUMMARY"
send quit
((BAD == 0)) || { echo "FAILED: $BAD checks"; exit 1; }
say "PASSED"
