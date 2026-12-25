#!/bin/bash
# Shows on a real TF2 server that the Saxton Hale Egg works in MvM (titantf/titan#288): he takes the place of a robot of
# the wave, his end takes one robot off the wave bar, the wave ends after him, and TF2 gets a normal robot back.
# .github/workflows/saxton-mvm.yml runs it as root on a throwaway GitHub-hosted runner, never on a live server.
#
#   saxton-mvm.sh <out dir>     gets the plugin's log lines
#
# saxton-mvm-test.sp runs the plugin's own files. How he looks on a player's screen is not shown here.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
FIFO=/run/saxton-console LOG=/var/log/srcds.log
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
for p in game/tests/saxton-mvm-test game/server/plugins/tf2attributes; do
	(cd /tmp && /tmp/sm/addons/sourcemod/scripting/spcomp64 "$ROOT/$p.sp" -i"$SCRIPTING" -i/tmp/sm/addons/sourcemod/scripting/include -i"$SCRIPTING/include" -o"/tmp/$(basename $p).smx") || die "$p does not compile"
done

tf2_server
for a in metamod sourcemod; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/saxton-mvm-test.smx /tmp/tf2attributes.smx $SM/plugins/
cp "$ROOT"/game/tf/addons/sourcemod/gamedata/{tf2.titan,tf2.attributes}.txt $SM/gamedata/
mkdir -p $SM/logs $TF/cfg/sourcemod; chown -R tf2:tf2 $TF/addons $TF/cfg

# TF2 has 22 bots and always takes the one that waited longest, so wave 2 is long enough for his robot to come again.
mkdir -p $TF/scripts/population
cat >$TF/scripts/population/mvm_decoy_saxton.pop <<'POP'
WaveSchedule
{
	StartingCurrency 400
	RespawnWaveTime 1
	Wave
	{
		StartWaveOutput
		{
			Target wave_start_relay
			Action Trigger
		}
		DoneOutput
		{
			Target wave_finished_relay
			Action Trigger
		}
		WaveSpawn
		{
			Where spawnbot
			TotalCount 8
			MaxActive 3
			SpawnCount 1
			WaitBetweenSpawns 1
			TotalCurrency 80
			TFBot
			{
				Class Soldier
				ClassIcon soldier_crit
				Skill Easy
				WeaponRestrictions PrimaryOnly
				Attributes AlwaysCrit
			}
		}
	}
	Wave
	{
		StartWaveOutput
		{
			Target wave_start_relay
			Action Trigger
		}
		DoneOutput
		{
			Target wave_finished_relay
			Action Trigger
		}
		WaveSpawn
		{
			Where spawnbot
			TotalCount 36
			MaxActive 6
			SpawnCount 1
			WaitBetweenSpawns 1
			TotalCurrency 80
			TFBot
			{
				Class Soldier
				ClassIcon soldier_crit
				Skill Easy
				WeaponRestrictions PrimaryOnly
				Attributes AlwaysCrit
			}
		}
	}
	Wave
	{
		StartWaveOutput
		{
			Target wave_start_relay
			Action Trigger
		}
		DoneOutput
		{
			Target wave_finished_relay
			Action Trigger
		}
		WaveSpawn
		{
			Where spawnbot
			TotalCount 8
			MaxActive 3
			SpawnCount 1
			WaitBetweenSpawns 1
			TotalCurrency 80
			TFBot
			{
				Class Soldier
				ClassIcon soldier_crit
				Skill Easy
				WeaponRestrictions PrimaryOnly
				Attributes AlwaysCrit
			}
		}
	}
}
POP
chown -R tf2:tf2 $TF/scripts

say "an MvM server"
printf 'hostname "saxton"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_idledealmethod 0\ntf_bot_quota 0\nsv_cheats 1\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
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
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -nohltv -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map mvm_decoy" /dev/null <$FIFO >>$LOG 2>&1 &
wait_for 240 'Saxton test: ready' 1 || die "the map did not start"
sleep 10; send sx_bots
wait_for 20 'Saxton test: bots in' 1 || die "the bots did not come in"
send 'tf_mvm_popfile mvm_decoy_saxton'
sleep 8

DONE=0
ok() { DONE=$((DONE + 1)); echo "ok: $1" | tee -a "$OUT/checks.txt"; }
expect() { # what, console command, regex: a new line in the plugin log
	local before; before=$(smlog | grep -cE "$3" || true)
	send "$2"
	wait_for 12 "$3" $((before + 1)) || die "$1"
	ok "$1"
}
state() { expect "$1" sx_state "Saxton test: state: $2"; LEFT=$(smlog | grep 'Saxton test: state: ' | tail -n 1 | sed -E 's/.* left ([0-9]+)\..*/\1/'); }
one_less() { # what: the wave bar lost one robot since the last state
	local before=$LEFT; sleep 1; state "$1: the wave bar is there" '.*'
	((LEFT == before - 1)) || die "$1: $LEFT robots left after $before"
	ok "$1: one robot less on the wave bar, $LEFT after $before"
}
HIM='him 1, alive 1, team 3, heavy 1, health 3[0-9]{3}, guns 0, melee 1, held 1, masks 1, robot model 0, attribute 1, same icon 1, name Saxton Hale, left '
ROBOT='him 0, alive 1, team 3, heavy 0, health 200, guns 1, melee 1, held 0, masks 0, robot model 1, attribute 0, same icon 1, name So'
WAVE=0
come() { # the next wave, and the egg in it
	WAVE=$((WAVE + 1)); say "wave $WAVE"; send 'sx_robots 0'
	expect "between the waves it is refused, not spent" sx_use 'Saxton test: use: robot 0, usable 0, started 0'
	send sx_wave
	wait_for 60 'Saxton test: wave runs' $WAVE || die "wave $WAVE does not start"
	local i
	for i in {1..40}; do
		send sx_use; sleep 1
		if smlog | grep 'Saxton test: use: ' | tail -n 1 | grep -q 'robot 1, usable 1, started 1, icon soldier_crit'; then
			ok "he comes $i seconds into wave $WAVE"; sleep 2
			state "a Heavy with only his fists, his mask and his health, on the robots' side" "$HIM"
			return 0
		fi
	done
	die "he does not come in wave $WAVE"
}
won() {
	send 'sx_robots 1'
	wait_for 120 'Saxton test: wave won' $WAVE || die "wave $WAVE does not end"
	ok "wave $WAVE is won after him"
	sleep 8
}

come
smlog | grep -q 'told [0-9]*: .*takes the place of a robot: use this during a wave' || die "the refusal does not say why"
expect "a second one is refused" sx_use 'Saxton test: use: robot [01], usable 0, started 0'
state "he is still himself" "$HIM"
expect "a player beats him" sx_kill 'told all: .* defeated .*Saxton Hale'
one_less "his death"
won

come
expect "he leaves alive, the egg comes back" sx_end 'Saxton test: refund to [0-9]+, event Item_SaxtonHaleEgg Saxton Hale Egg: the test ended it'
one_less "his leaving"
send 'sx_robots 1'
BACK=0
for _ in {1..90}; do
	send sx_state; sleep 1
	if smlog | grep -E 'Saxton test: state: him 0, alive 1' | tail -n 1 | grep -qE "$ROBOT"; then BACK=1; break; fi
done
((BACK)) || die "TF2 did not use his robot again as a normal one"
ok "his robot comes again as a normal Soldier of the wave"
won

come
expect "a Legend takes his robot" sx_mini 'refund to .*: the wave took its robot back'
state "the Legend's attributes stay" 'him 0, alive 1, .* attribute 1,'
won

smlog | grep -E 'Saxton' | cut -c1-400 >"$OUT/log.txt" || true
cp $SM/logs/L*.log "$OUT/" 2>/dev/null || true
cat $SM/logs/errors_*.log 2>/dev/null | cut -c1-200 | tee "$OUT/errors.txt" | head -n 20 || true
[[ ! -s $OUT/errors.txt ]] || die "the plugin had errors"

say "PASSED"
cat >>"$GITHUB_STEP_SUMMARY" <<END
**The Saxton Hale Egg works in MvM on a real server** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r')): $DONE checks

$(sed 's/^ok: /- /' "$OUT/checks.txt")
END
send quit
