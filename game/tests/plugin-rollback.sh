#!/bin/bash
# Shows on a real, empty TF2 server that one command puts it back on the previous plugin release (titantf/titan#60).
# .github/workflows/plugin-rollback-test.yml runs it as root on a throwaway GitHub-hosted runner, never on a live server.
#
#   plugin-rollback.sh <repo> <plugin> <older tag>     e.g. Any-Headshot headshots v1.0.2
#
# The real updater (game/server/plugin-pull-install.sh, its timer) pulls the older tag, then `stable`, which loads by
# itself on the empty server (#1170). Then `sudo plugin-pull-rollback` and a map change: the older release must be running
# again, and the next pulls must not take the new one back. The two releases must report different plugin versions.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
REPO=$1 PLUGIN=$2 OLD=$3
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
T=/srv/tf2 SRV=/srv/tf2/server TF=/srv/tf2/server/tf MAP=ctf_2fort
SM=$TF/addons/sourcemod
RUN=/run/rollback-test LOG=/var/log/srcds.log
REL=https://github.com/titantf/$REPO/releases/download
say() { echo; echo "=== $*"; }
die() { echo "FAILED: $*"; tail -n 60 "$LOG" 2>/dev/null || true; journalctl -u plugin-pull@test --no-pager -n 40 -o cat || true; exit 1; }
as_tf2() { runuser -u tf2 -- env HOME=$T "$@"; }

say "packages and TF2 (app 232250)"
export DEBIAN_FRONTEND=noninteractive
rm -rf /usr/share/dotnet /usr/local/lib/android /opt/ghc /opt/hostedtoolcache/CodeQL  # room for the game
dpkg --add-architecture i386
apt-get -o DPkg::Lock::Timeout=300 -o Acquire::Retries=3 update -qq
apt-get -o DPkg::Lock::Timeout=300 -o Acquire::Retries=3 install -y -qq lib32gcc-s1 lib32stdc++6 libcurl4-gnutls-dev:i386 libtinfo5:i386 libncurses5:i386 libsdl2-2.0-0:i386 jq unzip >/dev/null
useradd -m -d $T -s /bin/bash tf2
as_tf2 mkdir -p $T/steamcmd $T/.steam/sdk32
curl -fsSL --retry 3 https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz | as_tf2 tar -xz -C $T/steamcmd
for _ in 1 2 3; do
	as_tf2 $T/steamcmd/steamcmd.sh +force_install_dir $SRV +login anonymous +app_update 232250 +quit >/tmp/steamcmd.log 2>&1 && [[ -f $TF/steam.inf ]] && break
	sleep 15
done
[[ -f $TF/steam.inf ]] || { tail -n 30 /tmp/steamcmd.log; die "no TF2"; }
as_tf2 ln -sf $T/steamcmd/linux32/steamclient.so $T/.steam/sdk32/steamclient.so
grep PatchVersion $TF/steam.inf

say "SourceMod and Metamod from game/vendor/lock.json"
export VENDOR_CACHE=/var/cache/titan-vendor
for a in metamod sourcemod; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
mkdir -p $SM/logs
: >"$SM/plugins/$PLUGIN.smx"  # the updater only replaces plugins the server has
printf 'sv_lan 1\nhostname rollback test\nmp_timelimit 0\nsv_hibernate_when_empty 0\n' >$TF/cfg/server.cfg
chown -R tf2:tf2 $TF/addons $TF/cfg

manifest() { curl -fsSL --retry 3 "$REL/$1/manifest.json"; }
sha_of() { manifest "$1" | jq -er --arg n "$PLUGIN.smx" '.files[] | select(.asset == $n) | .sha256'; }
OLD_SHA=$(sha_of "$OLD") NEW=$(manifest plugins-stable | jq -er .tag) NEW_SHA=$(sha_of plugins-stable)
[[ $OLD != "$NEW" && $OLD_SHA != "$NEW_SHA" ]] || die "$OLD and stable are the same release"

on_disk() { sha256sum "$SM/plugins/$PLUGIN.smx" | cut -d' ' -f1; }
send() { echo "$1" >&9; }
info() { # what the running server says about the plugin
	local at; at=$(stat -c %s $LOG)
	send "sm plugins info $PLUGIN"; sleep 3
	tail -c +$((at + 1)) $LOG | tr -d '\r'
}
running() { info | sed -nE 's/^ *Version: *([^ ]+).*/\1/p' | tail -1; }
wait_running() { # seconds, version, or "" for any other than OLD_V. Sets NOW_V.
	local end=$((SECONDS + $1))
	while ((SECONDS < end)); do
		NOW_V=$(running)
		[[ -n $NOW_V && ( $NOW_V == "$2" || ( -z $2 && $NOW_V != "${OLD_V:-}" ) ) ]] && return 0
		sleep 7
	done
	die "$PLUGIN reports '$NOW_V' after $1 seconds, wanted '${2:-another version than ${OLD_V:-none}}'"
}
expect() { # sha256
	[[ $(on_disk) == "$1" ]] || die "$PLUGIN.smx on disk is $(on_disk), not $1"
	info
	echo "on disk: $(on_disk)"
}
sources() { printf 'updates on\ndelay 0\n%s %s\n' "$REPO" "$1" >/etc/plugin-pull/test.sources; }
journal() { journalctl -u plugin-pull@test --no-pager -o cat --since "$1"; }

say "the updater, as on a live server; first pull: $REPO $OLD"
mkdir -p /etc/plugin-pull $RUN
mkfifo $RUN/console
echo "PLUGIN_CONSOLE=$RUN/console" >/etc/plugin-pull/test.env
sh "$ROOT/game/server/plugin-pull-install.sh" test github $SM/plugins tf2
sources "$OLD"
T0=$(date '+%F %T')
systemctl start plugin-pull@test.service || die "first pull"
journal "$T0"
[[ $(on_disk) == "$OLD_SHA" ]] || die "$OLD was not staged"

say "start the server (LAN only, no players)"
: >$LOG
exec 9<>$RUN/console
cd $SRV
# script gives the server a terminal, so its output reaches the log at once
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -nohltv -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 24 +map $MAP" /dev/null <$RUN/console >>$LOG 2>&1 &
wait_running 240 ""
OLD_V=$NOW_V
expect "$OLD_SHA"

say "what the updater needs to load an update on an empty server: a map start in the log, a player count of 0"
map_started() { # seconds. SourceMod writes the line up to 45 s after the server answers its console.
	local end=$((SECONDS + $1))
	while ((SECONDS < end)); do grep -hs 'Mapchange to' $SM/logs/L*.log && return 0; sleep 3; done
	return 1
}
if ! map_started 90; then
	echo "no line for the first map, now a map change"
	send "changelevel $MAP"
	map_started 120 || { ls -la $SM/logs; cat $SM/logs/L*.log; die "no map start in the SourceMod logs"; }
fi
count() { # seconds: waits until the server answers the player query
	local end=$((SECONDS + $1)) n
	while ((SECONDS < end)); do n=$(python3 "$ROOT/game/server/players.py") && { echo "$n players"; return 0; }; sleep 3; done
	return 1
}
if ! count 60; then
	echo "no answer with sv_lan 1, now sv_lan 0 as on the live servers"
	send "sv_lan 0"; send heartbeat
	count 60 || { send "changelevel $MAP"; count 120; } || { ss -lunp; send status; sleep 3; die "no answer to the player query"; }
fi

say "update: the sources line now follows stable ($NEW), the timer is on"
sources stable
T0=$(date '+%F %T')
systemctl enable -q --now plugin-pull@test.timer
systemctl start plugin-pull@test.service || die "second pull"
wait_running 420 ""
NEW_V=$NOW_V
journal "$T0"
expect "$NEW_SHA"

say "roll back: sudo plugin-pull-rollback test"
T0=$(date '+%F %T')
for _ in 1 2 3; do  # 75: the timer's own pull was running at that moment
	rc=0; sudo plugin-pull-rollback test || rc=$?
	[[ $rc == 75 ]] || break
	sleep 5
done
[[ $rc == 0 ]] || die "rollback exit $rc"
[[ $(on_disk) == "$OLD_SHA" ]] || die "the rollback did not put $OLD back"
send "changelevel $MAP"
wait_running 180 "$OLD_V"
expect "$OLD_SHA"

say "the timer goes on pulling: $NEW must stay away"
for _ in $(seq 30); do
	[[ $(journal "$T0" | grep -c 'rolled back here before, not taken again') -ge 2 ]] && break
	sleep 6
done
journal "$T0"
[[ $(journal "$T0" | grep -c 'rolled back here before, not taken again') -ge 2 ]] || die "no pull said that it holds $NEW"
expect "$OLD_SHA"
[[ $(running) == "$OLD_V" ]] || die "$OLD is not running any more"
for f in held installed; do echo "$f.json: $(jq -c . $SM/plugin-pull-backup/$f.json)"; done
[[ $(jq -r --arg k "github/$REPO" '.[$k]' $SM/plugin-pull-backup/installed.json) != "$NEW" ]] || die "installed.json still says $NEW"

say "PASSED: $REPO $OLD -> $NEW -> sudo plugin-pull-rollback -> $OLD"
cat >>"$GITHUB_STEP_SUMMARY" <<END
**Rollback works.** $REPO on an empty TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r') server.

| Step | Plugin version running | sha256 on disk |
|---|---|---|
| Pull $OLD | $OLD_V | \`$OLD_SHA\` |
| Update to stable ($NEW) | $NEW_V | \`$NEW_SHA\` |
| \`sudo plugin-pull-rollback <instance>\`, map change | $OLD_V | \`$OLD_SHA\` |
| Next pulls | $OLD_V, $NEW held | \`$OLD_SHA\` |
END
systemctl disable -q --now plugin-pull@test.timer
send quit
