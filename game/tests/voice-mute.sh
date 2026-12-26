#!/bin/bash
# A muted player is heard by nobody while voice chat is on (titantf/titan#1919), on a real TF2 server with two bots.
# .github/workflows/voice-mute.yml runs it as root on a throwaway GitHub-hosted runner, never on a live server.
#
#   voice-mute.sh <out dir>
#
# voice-mute-test.sp runs titan-server/voicechat.sp itself and asks the engine who hears whom, for a staff mute
# (sm_mute, SourceMod's own basecomm) and for a passed vote. No sound is sent: no game client runs.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
FIFO=/run/voice-console LOG=/var/log/srcds.log
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
keep() { smlog >"$OUT/sourcemod.log"; cp $LOG "$OUT/console.log" 2>/dev/null || true; cat $SM/logs/errors_*.log >"$OUT/errors.log" 2>/dev/null || true; chmod -R a+rX "$OUT"; }
die() { echo "FAILED: $*"; smlog | tail -n 40; tail -n 40 "$LOG" 2>/dev/null || true; keep; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

say "the test plugin" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm
bash "$ROOT/game/scripts/vendor.sh" fetch compiler /tmp/sm
/tmp/sm/addons/sourcemod/scripting/spcomp64 "$ROOT/game/tests/voice-mute-test.sp" -i/tmp/sm/addons/sourcemod/scripting/include -i"$SCRIPTING" -i"$SCRIPTING/include" -o/tmp/voice-mute-test.smx || die "the test plugin does not compile"

tf2_server
for a in metamod sourcemod; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
[[ -f $SM/plugins/basecomm.smx ]] || die "no basecomm"
cp /tmp/voice-mute-test.smx $SM/plugins/
mkdir -p $SM/logs; chown -R tf2:tf2 $TF/addons

say "a server with voice chat on"
printf 'hostname "voice mute"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_idledealmethod 0\ntf_bot_quota 0\nmp_autoteambalance 0\nmp_teams_unbalance_limit 0\nmp_waitingforplayers_cancel 1\nsv_alltalk 1\nsv_voiceenable 0\ntitan_voice_chat 1\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
chown tf2:tf2 $TF/cfg/server.cfg
: >$LOG; mkfifo $FIFO; exec 9<>$FIFO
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
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 24 +map koth_harvest_final" /dev/null <$FIFO >>$LOG 2>&1 &
wait_for 240 'VOICE loaded' 1 || die "the plugin did not load"
smlog | grep -q 'VOICE loaded, engine voice found' || die "the engine's voice part was not found"
wait_for 60 'Voice chat: titan_voice_chat 1' 1 || die "voice chat was not switched on"

BAD=0
result() { # ok or FAIL, what
	echo "$1: $2" | tee -a "$OUT/checks.txt"
	[[ $1 == ok ]] || BAD=$((BAD + 1))
}
report() { # what, the end of the report line
	local n line
	sleep 2 # the game tells the engine who hears whom a few times a second
	n=$(smlog | grep -c 'VOICE report' || true)
	send voice_report; wait_for 10 'VOICE report' $((n + 1)) || die "no answer"
	line=$(smlog | grep 'VOICE report' | tail -n 1); line=${line##*VOICE report: }
	echo "$line"
	if [[ $line == "$2" ]]; then result ok "$1"; else result FAIL "$1 ($line)"; fi
}
OPEN='Bob hears Alice 1, Alice hears Bob 1, Alice muted 0, flag 0'
MUTED='Bob hears Alice 0, Alice hears Bob 1, Alice muted 1, flag 1'

if smlog | grep -qE 'Voice chat: titan_voice_chat 1, sv_voiceenable 1, sv_voicecodec steam$'; then result ok "voice chat is on, with Steam's codec"; else result FAIL "voice chat is on, with Steam's codec"; fi
sleep 10
send 'tf_bot_add 1 heavyweapons red normal Alice noquota'; send 'tf_bot_add 1 heavyweapons red normal Bob noquota'
sleep 10
report "both hear each other" "$OPEN"
send 'sm_mute Alice'
report "after sm_mute nobody hears Alice, and Alice still hears the others" "$MUTED"
sleep 20
report "still muted 20 seconds later" "$MUTED"
send 'sm_unmute Alice'
report "heard again after sm_unmute" "$OPEN"
send voice_vote
report "a passed vote mutes too" "$MUTED"
send 'sm_unmute Alice'
report "heard again after staff undo the vote" "$OPEN"
send 'titan_voice_chat 0'
if wait_for 10 'Voice chat: titan_voice_chat 0, sv_voiceenable 0' 1; then result ok "staff can switch voice chat off at once"; else result FAIL "staff can switch voice chat off at once"; fi
if cat $SM/logs/errors_*.log 2>/dev/null | grep -qE 'voice-mute|basecomm'; then result FAIL "no plugin errors"; cut -c1-200 $SM/logs/errors_*.log | head -n 20; else result ok "no plugin errors"; fi
keep
{
	echo "**Mute with voice chat on** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r')): $( ((BAD)) && echo "$BAD wrong" || echo passed)"
	echo
	sed 's/^/- /' "$OUT/checks.txt"
} >>"$GITHUB_STEP_SUMMARY"
send quit
((BAD == 0)) || { echo "FAILED: $BAD checks"; exit 1; }
say "PASSED"
