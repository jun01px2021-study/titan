#!/bin/bash
# Shows on a real TF2 server that Slender Fortress starts its timed boss pack vote without a script error
# (titantf/titan#1992). The same server also runs the commit before the fix, which has to show the error: else this test
# would prove nothing. .github/workflows/slender-vote.yml runs it as root on a throwaway GitHub-hosted runner, never on a
# live server.
#
#   slender-vote.sh <out dir>     gets the log lines of both runs
#
# Only bots play and they do not vote, so the menu, the votes and the winning pack are not shown here.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
FORK=$ROOT/game/server/plugins/slender/fork.env
BEFORE=e46f84a20778553ada7f48e355ff4b81917662d7 # the commit before the fix
NATIVEVOTES=6d7b84e3bbe87d9b436f356b5ac52e9b869eb171 # of sapphonie/sourcemod-nativevotes-updated (GPL-3.0)
FIFO=/run/slender-console LOG=/var/log/srcds.log
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
smerrors() { cat $SM/logs/errors_*.log 2>/dev/null | tr -d '\r' || true; }
die() { echo "FAILED: $*"; cp $SM/logs/*.log "$LOG" "$OUT/" 2>/dev/null || true; smlog | tail -n 40; smerrors | tail -n 40; tail -n 40 "$LOG" 2>/dev/null || true; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"

pinned() { # url, sha256, folder
	curl -fsSL --retry 3 --max-time 120 -o /tmp/pinned.tar.gz "$1"
	echo "$2  /tmp/pinned.tar.gz" | sha256sum -c --quiet || die "$1 is not the pinned file"
	mkdir -p "$3"; tar -xzf /tmp/pinned.tar.gz -C "$3"
}

say "the plugins" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm /tmp/new /tmp/old
bash "$ROOT/game/scripts/vendor.sh" fetch sourcemod /tmp/sm
SPCOMP=/tmp/sm/addons/sourcemod/scripting/spcomp64
bash "$ROOT/game/scripts/compile-sf2.sh" $SPCOMP /tmp/new/sf2.smx || die "Slender Fortress does not compile"
cp "$FORK" /tmp/fork.env
sed -i "s/^SF2_COMMIT=.*/SF2_COMMIT=$BEFORE/" "$FORK"
bash "$ROOT/game/scripts/compile-sf2.sh" $SPCOMP /tmp/old/sf2.smx || die "the commit before the fix does not compile"
cp /tmp/fork.env "$FORK"
! cmp -s /tmp/new/sf2.smx /tmp/old/sf2.smx || die "both builds are the same"
git init -q /tmp/nativevotes
git -C /tmp/nativevotes fetch -q --depth 1 https://github.com/sapphonie/sourcemod-nativevotes-updated.git $NATIVEVOTES
git -C /tmp/nativevotes checkout -q FETCH_HEAD
(cd /tmp/nativevotes/addons/sourcemod/scripting && $SPCOMP nativevotes.sp -i/tmp/sm/addons/sourcemod/scripting/include -v0 -o/tmp/nativevotes.smx) || die "NativeVotes does not compile"
for p in game/tests/slender-vote-test game/server/plugins/tf2attributes; do
	(cd /tmp && $SPCOMP "$ROOT/$p.sp" -i/tmp/sm/addons/sourcemod/scripting/include -i"$ROOT/game/tf/addons/sourcemod/scripting/include" -o"/tmp/$(basename $p).smx") || die "$p does not compile"
done
pinned https://github.com/titantf/CBaseNPC/releases/download/1.15.4.130/cbasenpc1.15.4.130_linux.tar.gz \
	1ebab01c44e800902466c086f2ad82c20194416dc86e43a20a913833ace26f62 /tmp/extensions
pinned https://github.com/voided/CollisionHook/releases/download/v1.4.0.102/collisionhook-1.4.0.102-sm1.12-linux.tar.gz \
	b1db85aec6ffe8138b8fe5fec64faa039ddb76a3c23ac9df04f28f6e454d4e24 /tmp/extensions

tf2_server
for a in metamod sourcemod tf2items; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
for f in cbasenpc collisionhook; do
	cp "$(find /tmp/extensions -name "$f.ext.2.tf2.so" ! -path '*/x64/*' | head -n 1)" $SM/extensions/
	cp "$(find /tmp/extensions -name "$f.txt" -path '*gamedata*' | head -n 1)" $SM/gamedata/
done
cp "$ROOT"/game/tf/addons/sourcemod/gamedata/{sf2,cbasenpc,tf2.attributes}.txt $SM/gamedata/
cp -r "$ROOT"/game/tf/addons/sourcemod/translations/. $SM/translations/
cp -r "$ROOT"/game/tf/addons/sourcemod/configs/sf2 $SM/configs/
cp /tmp/{nativevotes,tf2attributes,slender-vote-test}.smx $SM/plugins/
mkdir -p $SM/logs $TF/cfg/sourcemod
printf 'hostname "slender vote"\nsv_lan 1\nmp_timelimit 3\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_waitingforplayers_time 1\ntf_bot_join_after_player 0\ntf_bot_quota 4\ntf_bot_quota_mode normal\nlog on\nsf2_slendermapsonly 0\nsf2_boss_profile_pack_default pack1\nsf2_boss_profile_pack_endvote 1\nsf2_boss_profile_pack_endvote_start 2\n' >$TF/cfg/server.cfg
chown -R tf2:tf2 $TF/addons $TF/cfg
mkfifo $FIFO; exec 9<>$FIFO

wait_for() { # seconds, regex in the plugin log
	local end=$((SECONDS + $1))
	while ((SECONDS < end)); do
		smlog | grep -E "$2" >/dev/null && return 0
		pgrep -x srcds_linux >/dev/null || die "the server stopped"
		sleep 1
	done
	return 1
}
play() { # new or old: a server from its start until ten seconds after the vote
	say "the vote with the $1 build"
	rm -f $SM/logs/*.log
	install -o tf2 -g tf2 -m 644 /tmp/$1/sf2.smx $SM/plugins/sf2.smx
	: >$LOG
	(cd $SRV && setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map koth_viaduct" /dev/null <$FIFO >>$LOG 2>&1) &
	local end=$((SECONDS + 60))
	until pgrep -x srcds_linux >/dev/null; do ((SECONDS < end)) || die "the server did not start"; sleep 1; done
	wait_for 240 'Slender vote test: ready' || die "the map did not start"
	echo 'sm plugins list' >&9
	# The map time runs only once the bots play: without them no round starts and the vote's timer is never set.
	wait_for 200 'Slender vote test: vote started' || { printf 'status\ntimeleft\nmp_timelimit\nsf2_boss_profile_pack_endvote\n' >&9; sleep 3; die "no vote"; }
	sleep 10
	pgrep -x srcds_linux >/dev/null || die "the server stopped after the vote"
	echo quit >&9
	for _ in {1..30}; do pgrep -x srcds_linux >/dev/null || break; sleep 1; done
	pkill -9 -x srcds_linux || true
	smlog | grep 'Slender vote test: ' | tee "$OUT/$1-log.txt"
	smerrors | cut -c1-300 >"$OUT/$1-errors.txt"
	head -n 30 "$OUT/$1-errors.txt"
}
BUG='Invalid timer handle|Timer_StartBossPackVote|Timer_BossPackVoteLoop'

play old
grep -qE "$BUG" "$OUT/old-errors.txt" || die "the build before the fix shows no error, so this test does not see it"
play new
LEFT=$(sed -nE 's/.*vote started with ([0-9]+) seconds left.*/\1/p' "$OUT/new-log.txt" | head -n 1)
((LEFT >= 110 && LEFT <= 121)) || die "the vote started with $LEFT seconds left, not at 2 minutes"
[[ $(grep -c 'vote started' "$OUT/new-log.txt") == 1 ]] || die "the vote started more than once"
if grep -E "$BUG" "$OUT/new-errors.txt"; then die "the error is still there"; fi
# Any other error is named and does not fail the test: Slender Fortress runs here on a map that is not its own.
OTHER=$(grep -c 'Exception reported\|Error' "$OUT/new-errors.txt" || true)

say "PASSED"
cat >>"$GITHUB_STEP_SUMMARY" <<END
**The timed boss pack vote starts without a script error** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r'))

- Slender Fortress $(sed -n 's/^SF2_COMMIT=//p' "$FORK" | cut -c1-8): the vote started by its timer with $LEFT seconds left, no timer error. Other error lines: $OTHER.
- The commit before the fix, on the same server: $(grep -cE "$BUG" "$OUT/old-errors.txt") lines of the timer error.
- Not shown: the vote's menu and its result, as only bots play.
END
