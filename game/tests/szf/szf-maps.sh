#!/bin/bash
# Loads Super Zombie Fortress Workshop maps on a real TF2 server the way the live servers do it (titantf/titan#1927): the
# map's name loads game/custom/hub/map-cfg/superzombiefortress/szf_.cfg, and that loads the plugin. Fake players fill it,
# a round starts, and the plugin's frenzy and tank run. .github/workflows/szf-maps.yml runs it as root on a throwaway
# GitHub-hosted runner, never on a live server.
#
#   szf-maps.sh "<Workshop id> <Workshop id>" installed|newest <out dir>
#
# installed is the plugin build the live servers have: 4.4.0.483, upstream commit 376fbb3 with our own gamedata/szf.txt.
# newest is upstream's release 4.8.0.762. Both are GPL-3.0 and come from github.com/redsunservers/SuperZombieFortress.
# Nothing of the plugin or of the maps goes into the repo or the artifact.
# Not here, as they exist only on the live servers: gscramble, tf2_teamname, tf2items_giveweapon and szf_weapons.
# The fake players stand still, so this proves that a map loads and runs, not that it plays well.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
IDS=$1 BUILD=$2 OUT=$3
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
FIFO=/run/szf-console LOG=/var/log/srcds.log
say() { echo; echo "=== $*"; }
console() { tr -d '\r' <"$LOG" 2>/dev/null || true; }
scrub() { sed -E 's/\b([0-9]{1,3}\.){3}[0-9]{1,3}\b/x.x.x.x/g'; } # the artifact is public
die() { echo "FAILED: $*"; console | scrub | tail -n 60; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"
[[ $IDS =~ ^[0-9]{6,12}(\ [0-9]{6,12})*$ ]] || die "the maps are Workshop ids with a space between them"
[[ $BUILD == installed || $BUILD == newest ]] || die "the plugin is installed or newest"
export VENDOR_CACHE=/var/cache/titan-vendor

pinned() { # url, sha256, file
	mkdir -p "$(dirname "$3")"
	curl -fsSL --retry 3 --max-time 600 -o "$3" "$1" || die "no download: $1"
	echo "$2  $3" | sha256sum -c --quiet - || die "another file than expected: $1"
}
compile() { # source folder, source file, compiled file
	(cd "$1" && /tmp/sm/addons/sourcemod/scripting/spcomp64 "$2" -i/tmp/sm/addons/sourcemod/scripting/include -i/tmp/inc -o"$3") || die "$2 does not compile"
}

say "the plugins ($BUILD)" # first, as TF2 takes minutes to download
RAW=https://raw.githubusercontent.com
mkdir -p /tmp/sm /tmp/inc /tmp/smx /tmp/szf
bash "$ROOT/game/scripts/vendor.sh" fetch sourcemod /tmp/sm
cp -r "$ROOT/game/tf/addons/sourcemod/scripting/include/"{titan,tf2attributes.inc,tf2items.inc} /tmp/inc/
compile "$ROOT/game/server/plugins" titan-mapconfigs.sp /tmp/smx/titan-mapconfigs.smx
compile "$ROOT/game/server/plugins" tf2attributes.sp /tmp/smx/tf2attributes.smx
compile "$ROOT/game/tests/szf" szf-probe.sp /tmp/smx/szf-probe.smx
ECON=https://github.com/nosoop/SM-TFEconData/releases/download/0.19.1.10
pinned $ECON/tf_econ_data.smx 80fc257d32165fd14fa71cb8616a66dcf2e233a0ee0155e78bc36be85180ca67 /tmp/smx/tf_econ_data.smx
pinned $ECON/tf2.econ_data.txt cdeb0421fa235e208d9df394f147e559a32e684345e9b0a70a8f71906eec7abe /tmp/smx/tf2.econ_data.txt
if [[ $BUILD == installed ]]; then
	SOURCE=/tmp/szf/addons/sourcemod/scripting
	pinned $RAW/nosoop/SM-TFEconData/0.19.1.10/scripting/include/tf_econ_data.inc 9e3193a7e121c847c823bcbe5797ddc9472ee3ddb0fa6ae0ae4e0e32d4680824 /tmp/inc/tf_econ_data.inc
	pinned $RAW/DoctorMcKay/sourcemod-plugins/5fd5e7ae77cd4f53e0805d0792390545d6037f30/scripting/include/morecolors.inc 956eb28a23043ba8d72c6e0fb41c101c7a913a47aa3beb62c717de1933455b57 /tmp/inc/morecolors.inc
	git -C /tmp/szf init -q
	git -C /tmp/szf fetch -q --depth 1 https://github.com/redsunservers/SuperZombieFortress 376fbb3d2a5e0c5737c61feb93f97252bfd96b18
	git -C /tmp/szf checkout -q FETCH_HEAD
	cp "$ROOT/game/tf/addons/sourcemod/gamedata/szf.txt" /tmp/szf/addons/sourcemod/gamedata/szf.txt
	compile $SOURCE superzombiefortress.sp /tmp/smx/superzombiefortress.smx
else
	SOURCE=
	pinned https://github.com/redsunservers/SuperZombieFortress/releases/download/4.8.0.762/SuperZombieFortress-4.8.0.762.zip ac0ae73ff75bcee3340964bc46fd67d60b91ee61dba65173520365e514e348be /tmp/szf.zip
	unzip -qo /tmp/szf.zip -d /tmp/szf
	cp /tmp/szf/addons/sourcemod/plugins/superzombiefortress.smx /tmp/smx/
fi

tf2_server
for a in metamod sourcemod tf2items; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
mkdir -p $SM/logs $SM/plugins/disabled/superzombiefortress $TF/cfg/sourcemod
cp /tmp/smx/{titan-mapconfigs,tf2attributes,szf-probe}.smx $SM/plugins/
cp /tmp/smx/tf_econ_data.smx $SM/plugins/disabled/
cp /tmp/smx/superzombiefortress.smx $SM/plugins/disabled/superzombiefortress/
cp /tmp/smx/tf2.econ_data.txt "$ROOT/game/tf/addons/sourcemod/gamedata/tf2.attributes.txt" /tmp/szf/addons/sourcemod/gamedata/szf.txt $SM/gamedata/
cp -r /tmp/szf/addons/sourcemod/configs/szf $SM/configs/
cp -r /tmp/szf/addons/sourcemod/translations/. $SM/translations/
for d in models materials sound; do [[ ! -d /tmp/szf/$d ]] || { mkdir -p $TF/$d; cp -r /tmp/szf/$d/. $TF/$d/; }; done
cp -r "$ROOT/game/custom/hub/map-cfg" $TF/cfg/sourcemod/map-cfg
printf 'hostname "szf maps"\nsv_lan 0\nsv_password "%s"\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\ntf_bot_quota 0\nmp_idledealmethod 0\n' "$(openssl rand -hex 12)" >$TF/cfg/server.cfg
chown -R tf2:tf2 $TF/addons $TF/cfg $TF/models $TF/materials $TF/sound

say "the maps"
steamcmd=(+force_install_dir $T/ws +login anonymous)
for id in $IDS; do steamcmd+=(+workshop_download_item 440 "$id"); done
for _ in 1 2; do # a second time for those that failed, one that is here already is only checked
	as_tf2 timeout -k 15 900 $T/steamcmd/steamcmd.sh "${steamcmd[@]}" +quit >/tmp/workshop.log 2>&1 || true
done
grep -iE 'success|error' /tmp/workshop.log | tail -n 20 || true

alive() { pgrep -x srcds_linux >/dev/null; }
count() { console | tail -n "+$FROM" | grep -cE "$1" || true; } # lines after FROM; it reads to the end, as grep -q would break the pipe
wait_for() { # seconds, regex in the console after line FROM; 1 is too late, 2 is a server that stopped
	local end=$((SECONDS + $1))
	while ((SECONDS < end)); do
		(($(count "$2") > 0)) && return 0
		alive || return 2
		sleep 1
	done
	return 1
}
cmd() { echo "$*" >&9; }
start() {
	rm -f $FIFO; mkfifo $FIFO; exec 9<>$FIFO
	: >$LOG
	FROM=1
	cd $SRV
	setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -nohltv -port 27015 +ip 0.0.0.0 +sv_lan 0 +maxplayers 24 +map koth_viaduct" /dev/null <$FIFO >>$LOG 2>&1 &
	for _ in {1..30}; do alive && break; sleep 1; done # it takes a moment to start
	for _ in {1..48}; do # the console answers once the map runs
		cmd szf_probe
		wait_for 5 'SZFP STATE' && return 0
		alive || return 1
	done
	return 1
}
stop() {
	cmd quit
	for _ in {1..20}; do alive || break; sleep 1; done
	pkill -KILL -x srcds_linux || true
	exec 9>&-
	sleep 2
}
workshop_file() { find "$1/steamapps/workshop/content/440/$2" -type f -iname '*.bsp' -print -quit 2>/dev/null || true; }

play() { # Workshop id; sets WHY (it failed) and NOTES (worth a look)
	local id=$1 file map
	WHY=() NOTES=()
	start || { WHY+=("the server did not start on koth_viaduct"); return; }
	for _ in {1..6}; do # the game's own download, as on a live server
		cmd "tf_workshop_map_sync $id"
		for _ in {1..50}; do [[ -n $(workshop_file $SRV "$id") ]] && break 2; sleep 1; done
	done
	map=workshop/$id
	if [[ -z $(workshop_file $SRV "$id") ]]; then
		file=$(workshop_file $T/ws "$id")
		[[ -n $file ]] || { WHY+=("neither the game nor steamcmd could download it"); return; }
		map=$(basename "${file,,}" .bsp)
		as_tf2 cp "$file" "$TF/maps/$map.bsp"
		NOTES+=("the server did not download it itself in 5 minutes, so it ran from steamcmd's file, not as a Workshop map")
	fi
	FROM=$(($(console | wc -l) + 1))
	cmd "changelevel $map"
	wait_for 180 'SZFP MAP .*DISPLAY z?s?zf_' || { WHY+=("the map did not load, or its name does not start with szf_"); return; }
	NAME=$(console | tail -n "+$FROM" | grep -oE 'SZFP MAP .*DISPLAY .*' | tail -n 1 | sed 's/.*DISPLAY //')
	sleep 5
	cmd "szf_probe_bots 12"
	sleep 25
	cmd "mp_waitingforplayers_cancel 1"
	wait_for 420 'SZFP EVENT teamplay_setup_finished' || WHY+=("no setup time ended within 7 minutes, so no round was played")
	cmd szf_probe
	sleep 20
	cmd "szf_zombierage"
	sleep 40
	cmd "szf_zombietank"
	sleep 60
	local before; before=$(count 'SZFP STATE')
	cmd szf_probe
	for _ in {1..10}; do (($(count 'SZFP STATE') > before)) && break; sleep 1; done
	alive || { WHY+=("the server stopped"); return; }
	(($(count 'SZFP STATE') > before)) || WHY+=("the server no longer answers")
}

BAD=0
SUMMARY=$OUT/summary.md
{ echo "## SZF maps with the $BUILD plugin"; echo; } >"$SUMMARY"
for id in $IDS; do
	say "$id"
	NAME="Workshop item $id"
	play "$id"
	stop
	console | tail -n "+$FROM" >/tmp/map.txt
	# "plugin running on 1": loaded by the map's config and switched on for this map
	grep -qE 'SZFP STATE plugin running on 1 ' /tmp/map.txt || WHY+=("the plugin did not run on it")
	grep -qE 'SZFP EVENT teamplay_round_start' /tmp/map.txt || WHY+=("no round started")
	if grep -qE 'Blaming: .*superzombiefortress' /tmp/map.txt; then WHY+=("the plugin had errors"); fi
	if grep -qiE 'segmentation fault|host_error|corrupt' /tmp/map.txt; then WHY+=("the console says it broke"); fi
	missing=$(grep -iE "missing map material|unable to load model|error loading model|failed to load model|couldn't (find|load) (model|material|sound)|cannot find (model|material)|(model|material) .* not found" /tmp/map.txt | sort -u || true)
	[[ -z $missing ]] || NOTES+=("$(wc -l <<<"$missing") lines about missing content")
	verdict=ok; ((${#WHY[@]} == 0)) || { verdict=FAIL; BAD=$((BAD + 1)); }
	{
		echo "### $verdict: $NAME ($id)"
		for x in "${WHY[@]}"; do echo "- FAIL: $x"; done
		for x in "${NOTES[@]}"; do echo "- Look at: $x"; done
		file=$(workshop_file $T/ws "$id")
		[[ -z $file ]] || python3 "$ROOT/game/tests/szf/map-facts.py" "$file" ${SOURCE:+"$SOURCE"} || echo "- The file could not be read"
		echo; echo '```'
		grep -hE 'SZFP |Blaming:|Exception reported' /tmp/map.txt | sort | uniq -c | sort -rn | head -n 40 || true
		[[ -z $missing ]] || head -n 20 <<<"$missing"
		echo '```'; echo
	} | scrub | tee -a "$SUMMARY"
	console | scrub >"$OUT/$id.log"
done
chmod -R a+rX "$OUT"
cat "$SUMMARY" >>"${GITHUB_STEP_SUMMARY:-/dev/null}"
((BAD == 0)) || { echo "$BAD of the maps failed"; exit 1; }
