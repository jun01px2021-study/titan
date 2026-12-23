#!/bin/bash
# Shows on a real TF2 server that the Halloween spells work (titantf/titan#1681): each kind reaches the game, stays through
# a death, comes off when the shop refuses the use, and is never spent where it cannot show. .github/workflows/spells.yml
# runs it as root on a throwaway GitHub-hosted runner, never on a live server.
#
#   spells.sh <out dir>     gets the plugin's log lines
#
# spells-test.sp runs the plugin's own files on bots. The pumpkins, ghosts and green flames are read from what the server
# sends to the players; footprints, voice and paint are drawn by each player's own game from the attribute, so for those
# this shows only that the attribute is there.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPTING=$ROOT/game/tf/addons/sourcemod/scripting
FIFO=/run/spells-console LOG=/var/log/srcds.log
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
for p in game/tests/spells-test game/server/plugins/tf2attributes; do
	(cd /tmp && /tmp/sm/addons/sourcemod/scripting/spcomp64 "$ROOT/$p.sp" -i"$SCRIPTING" -i/tmp/sm/addons/sourcemod/scripting/include -i"$SCRIPTING/include" -o"/tmp/$(basename $p).smx") || die "$p does not compile"
done

tf2_server
for a in metamod sourcemod; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
cp /tmp/spells-test.smx /tmp/tf2attributes.smx $SM/plugins/
cp "$ROOT"/game/tf/addons/sourcemod/gamedata/{tf2.titan,tf2.attributes}.txt $SM/gamedata/
mkdir -p $SM/logs $TF/cfg/sourcemod; chown -R tf2:tf2 $TF/addons $TF/cfg

say "a server in its Halloween holiday, with bots"
printf 'hostname "spells"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_autoteambalance 0\nmp_teams_unbalance_limit 0\nmp_waitingforplayers_time 1\ntf_bot_quota 0\nsv_cheats 1\ntf_forced_holiday 2\nlog on\nsv_logecho 1\n' >$TF/cfg/server.cfg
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
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map koth_viaduct" /dev/null <$FIFO >>$LOG 2>&1 &
wait_for 240 'Spell test: ready' 1 || die "the map did not start"
sleep 5
send 'tf_bot_reevaluate_class_in_spawnroom 0'; send 'tf_bot_keep_class_after_death 1'
for class in scout soldier pyro demoman engineer; do send "tf_bot_add 1 $class red noquota"; done
send 'tf_bot_add 1 scout blue noquota'
sleep 5
send 'mp_waitingforplayers_cancel 1'
sleep 15

DONE=0
ok() { DONE=$((DONE + 1)); echo "ok: $1" | tee -a "$OUT/checks.txt"; }
expect() { # what, console command, regex: a new line in the plugin log
	local before; before=$(smlog | grep -cE "$3" || true)
	send "$2"
	wait_for 12 "$3" $((before + 1)) || die "$1"
	ok "$1"
}
state() { expect "$1" "sp_state $2" "Spell test: state: $3"; }
sent() { expect "$1" "sp_use $2 Item_Spell$3" "Spell test: sent Item_Spell$3 slot=0 target=0 choice=\."; }
on() { sent "$1" "$2" "$3"; expect "$1: the shop agrees" "sp_answer $2 ok" "Spell test: log [0-9]+ Item_Spell$3 spell on\$"; }
refused() { # what, class, spell, regex: told why, and nothing is sent to the shop
	local before; before=$(smlog | grep -c 'Spell test: sent' || true)
	expect "$1" "sp_use $2 Item_Spell$3" "Spell test: told .*$4.*not consumed"
	(($(smlog | grep -c 'Spell test: sent' || true) == before)) || die "$1: it was sent to the shop"
}
smlog | grep -q 'player attributes sent to clients: 1' || die "the game does not send a player's attributes to the clients"
ok "a player's attributes are part of what every client gets"
NONE='paint -, feet -, voice -, pumpkins -, flames -, ghosts -, green 0'

say "without a spell"
state "nothing is on" soldier "$NONE"
expect "rockets explode as always" "sp_fire soldier" 'explosions: some, pumpkins: none'

say "each kind"
on "Squash Rockets" soldier SquashRockets
expect "every rocket is a pumpkin" "sp_fire soldier" 'explosions: some, pumpkins: all'
on "Gourd Grenades" demoman GourdGrenades
expect "every grenade is a pumpkin" "sp_fire demoman" 'explosions: some, pumpkins: all'
expect "a sentry rocket explodes as always" "sp_sentry engineer" 'explosions: some, pumpkins: none'
on "Sentry Quad-Pumpkins" engineer SentryQuadPumpkins
expect "the sentry rocket is a pumpkin" "sp_sentry engineer" 'explosions: some, pumpkins: all'
on "Spectral Flame" pyro SpectralFlame
state "the flamethrower is told to burn green" pyro 'paint -, feet -, voice -, pumpkins -, flames 1, ghosts -, green 1'
on "Exorcism" soldier Exorcism
expect "a kill lets a ghost out" "sp_kill soldier" 'Spell test: ghost halloween_player_death_blue\.'
on "Team Spirit Footprints" soldier TeamSpiritFootprints
on "Soldier's Booming Bark" soldier SoldiersBoomingBark
ALL='paint -, feet 1, voice 1, pumpkins 1, flames -, ghosts 1, green 0'
state "four spells on one Soldier" soldier "$ALL"

say "they stay"
send "sp_die soldier"; sleep 1; send "sp_state soldier"; sleep 2
state "after a death" soldier "$ALL"
expect "rockets after the death" "sp_fire soldier" 'explosions: some, pumpkins: all'
send "sp_die pyro"; sleep 1; send "sp_state pyro"; sleep 2
state "green flames after a death" pyro 'paint -, feet -, voice -, pumpkins -, flames 1, ghosts -, green 1'

say "never spent for nothing"
refused "the wrong class" scout SquashRockets 'works on the Soldier only'
refused "a spell that is on" soldier SquashRockets 'is already on'
send "sp_holiday 0"; sleep 1
refused "no holiday" scout GangreenFootprints 'spell effects are off'
send "sp_holiday 1"; sleep 1
sent "Gangreen Footprints, before the shop's answer" scout GangreenFootprints
state "it shows while the shop decides" scout 'paint -, feet 8421376'
expect "the shop refuses" "sp_answer scout NOT_OWNED" 'GangreenFootprints spell off reason=refused'
state "it is off again" scout "$NONE"

say "one of a kind"
expect "another kind of footprints asks first" "sp_use soldier Item_SpellHeadlessHorseshoes" 'Spell test: asked: Team Spirit Footprints is on\. .*Replace it with Headless Horseshoes'
state "nothing changes before the answer" soldier "$ALL"
expect "replace it" "sp_replace soldier Item_SpellHeadlessHorseshoes" 'sent Item_SpellHeadlessHorseshoes slot=0 target=0 choice=replace\.'
state "the new one is on" soldier 'paint -, feet 2, voice 1'
expect "the shop refuses the new one" "sp_answer soldier SPELL_REPLACE" 'HeadlessHorseshoes spell off reason=refused'
state "the old one is back" soldier "$ALL"

say "after a map change or a server switch"
expect "the session's spells come back" "sp_session scout Item_SpellRottenOrangeFootprints Item_SpellScoutsSpectralSnarl Item_SpellExorcism" 'Exorcism spell on path=session'
state "all three are on" scout 'paint -, feet 13595446, voice 1, pumpkins -, flames -, ghosts 1'
send "sp_session scout"; sleep 1
state "an empty session takes them off" scout "$NONE"

say "paint"
refused "no cosmetic" scout DieJob 'wear no cosmetic'
send "sp_hat scout"; sleep 1
send "sp_room 0"
refused "outside a spawn room" scout DieJob 'go on in a spawn room'
send "sp_room 1"
on "Die Job" scout DieJob
state "the cosmetic has it" scout 'paint 0, feet -'
send "sp_die scout"; sleep 1; send "sp_state scout"; sleep 2
state "after a death" scout 'paint 0, feet -'
expect "replace it with Sinister Staining" "sp_replace scout Item_SpellSinisterStaining" 'sent Item_SpellSinisterStaining slot=0 target=0 choice=replace\.'
state "the new paint is on" scout 'paint 4, feet -'
expect "the shop refuses the new paint" "sp_answer scout SPELL_REPLACE" 'SinisterStaining spell off reason=refused'
state "the old paint is back" scout 'paint 0, feet -'

smlog | grep 'Spell test: ' | cut -c1-250 >"$OUT/log.txt" || true
cat $SM/logs/errors_*.log 2>/dev/null | cut -c1-200 | tee "$OUT/errors.txt" | head -n 20 || true
[[ ! -s $OUT/errors.txt ]] || die "the plugin had errors"

say "PASSED"
cat >>"$GITHUB_STEP_SUMMARY" <<END
**The Halloween spells work on a real server** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r')): $DONE checks

$(sed 's/^ok: /- /' "$OUT/checks.txt")
END
send quit
