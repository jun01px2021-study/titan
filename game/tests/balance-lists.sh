#!/bin/bash
# The lists of the Balance Workshop on a real TF2 server (titantf/titan#1706): x1000 MvM, x10, Freak Fortress and the
# Machine Attacks weapon bans. For each one the server loads the list nobody changed, a changed version and the version
# rolled back to the old values, each after a map change as on the live servers, and bots show what their weapons do.
# .github/workflows/balance-lists.yml runs it as root on a throwaway GitHub-hosted runner, never on a live server.
#
#   balance-lists.sh <out dir> <port of scripts/game/balance-site.ts> <its log>
#
# The plugins are the ones the servers have, unchanged. balance-site.ts answers instead of titan.tf, with the lists the
# website's own code makes; how the website keeps versions is tested in apps/server/src/services/balance/game.test.ts.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && $(id -u) == 0 && ! -e /srv/tf2 ]] || { echo "only as root on a fresh GitHub-hosted runner"; exit 2; }
OUT=$1 SITE=http://127.0.0.1:$2 SITELOG=$3
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
FIFO=/run/balance-console LOG=/var/log/srcds.log MVM=mvm_decoy FF2=ctf_2fort
say() { echo; echo "=== $*"; }
smlog() { cat $SM/logs/L*.log 2>/dev/null | tr -d '\r' || true; }
keep() { smlog >"$OUT/sourcemod.log"; cp "$SITELOG" "$OUT/site.log" || true; cp $LOG "$OUT/console.log" 2>/dev/null || true; cat $SM/logs/errors_*.log >"$OUT/errors.log" 2>/dev/null || true; chmod -R a+rX "$OUT"; }
die() { echo "FAILED: $*"; smlog | tail -n 40; tail -n 40 "$LOG" 2>/dev/null || true; keep; exit 1; }
. "$ROOT/game/tests/tf2-server.sh"
SM=$TF/addons/sourcemod
mkdir -p "$OUT"
curl -fsS -X POST "$SITE/version/0" >/dev/null || die "balance-site.ts does not answer"

say "the plugins" # first, as TF2 takes minutes to download
export VENDOR_CACHE=/var/cache/titan-vendor
mkdir -p /tmp/sm /tmp/plugins
bash "$ROOT/game/scripts/vendor.sh" fetch compiler /tmp/sm
S=/tmp/sm/addons/sourcemod/scripting
SPCOMP=$S/spcomp64 SM_INCLUDE=$S/include bash "$ROOT/game/scripts/compile.sh" --out /tmp/plugins titan-api.sp >/tmp/compile.log 2>&1 \
	|| { tail -n 60 /tmp/compile.log; die "titan-api does not compile"; }
for p in server/plugins/{tf2x1000,tf2x10,tf2attributes,titan-ma-balance} tests/balance-lists-test; do
	(cd /tmp && $S/spcomp64 "$ROOT/game/$p.sp" -i"$S/include" -i"$ROOT/game/tf/addons/sourcemod/scripting/include" -i"$ROOT/game/server/plugins/include" \
		-E -O2 -v0 -o"/tmp/plugins/$(basename $p).smx") || die "$p does not compile"
done
# ma-weapon-bans as plugin-pull puts it on the servers, a release of titantf/Machine-Attacks that knows titan.tf's list
curl -fsSL --retry 3 -o /tmp/plugins/ma-weapon-bans.smx https://github.com/titantf/Machine-Attacks/releases/download/v1.0.15/ma-weapon-bans.smx
sha256sum -c <<<"2113f8eb8827af6a570cb83ebe6e87a2c6eafb471383d768cd006c40c3ef7560  /tmp/plugins/ma-weapon-bans.smx" || die "another ma-weapon-bans"

tf2_server
for a in metamod sourcemod ripext tf2items; do bash "$ROOT/game/scripts/vendor.sh" fetch $a $TF; done
rm -f $SM/plugins/{nextmap,randomcycle,rockthevote,nominations,mapchooser}.smx
mkdir -p $SM/logs $SM/data $SM/plugins/disabled $SM/configs/titan
cp /tmp/plugins/{titan-api,tf2attributes,titan-ma-balance,balance-lists-test}.smx $SM/plugins/
cp /tmp/plugins/{tf2x1000,tf2x10,ma-weapon-bans}.smx $SM/plugins/disabled/
cp -r "$ROOT"/game/tf/addons/sourcemod/{gamedata,translations} $SM/
cp "$ROOT"/game/tf/addons/sourcemod/configs/{x1000,x10}.*.txt $SM/configs/
printf '"TitanAPI"\n{\n\t"base_url" "%s/api/game/v1"\n\t"token" "gs_only_for_this_test_server"\n\t"allow_insecure" "1"\n}\n' "$SITE" >$SM/configs/titan/api.cfg
chown -R tf2:tf2 $TF/addons

say "the server"
mode() { # the lines of the map configs that pick the lists: game/custom/mvm/map-cfg and game/custom/hub/map-cfg/freakfortress
	{
		printf 'sm plugins unload disabled/%s\n' tf2x1000 tf2x10 ma-weapon-bans
		if [[ $1 == "$MVM" ]]; then
			printf 'sm plugins load disabled/tf2x1000\ntf2x1000_includebots 1\ntf2x1000_list "mvm"\nsm plugins load disabled/ma-weapon-bans\n'
		else
			printf 'sm plugins load disabled/tf2x10\ntf2x10_enabled 1\ntf2x10_includebots 1\nsm_tf2x10_setmod "vshff2"\n'
		fi
	} >$TF/cfg/balance_mode.cfg
	chown tf2:tf2 $TF/cfg/balance_mode.cfg
}
printf 'hostname "weapon lists"\nsv_lan 1\nmp_timelimit 0\nsv_hibernate_when_empty 0\ntf_allow_server_hibernation 0\nmp_idledealmethod 0\ntf_bot_quota 0\nlog on\nsv_logecho 1\nexec balance_mode.cfg\n' >$TF/cfg/server.cfg
chown tf2:tf2 $TF/cfg/server.cfg
: >$LOG; mkfifo $FIFO; exec 9<>$FIFO
send() { echo "$1" >&9; }
MARK=0 SITEMARK=0
mark() { MARK=$(smlog | wc -l) SITEMARK=$(wc -l <"$SITELOG"); }
new() { smlog | tail -n +$((MARK + 1)); }                # the plugin log since mark
new_site() { tail -n +$((SITEMARK + 1)) "$SITELOG"; }    # and the website's
wait_for() { # seconds, new or new_site, regex
	local end=$((SECONDS + $1))
	while ((SECONDS < end)); do
		$2 | grep -E "$3" >/dev/null && return 0
		pgrep -x srcds_linux >/dev/null || die "the server stopped"
		sleep 1
	done
	return 1
}
BAD=0
ok() { echo "ok: $1" | tee -a "$OUT/checks.txt"; }
fail() { echo "FAIL: $1" | tee -a "$OUT/checks.txt"; BAD=$((BAD + 1)); }
check() { if wait_for 40 "${3:-new}" "$2"; then ok "$1"; else fail "$1"; new | grep -E 'list|BAL|banned' | tail -n 8 || true; fi; } # what, regex, log

change_map() { # map, version of the lists
	mode "$1"; send bal_out; sleep 2
	curl -fsS -X POST "$SITE/version/$2" >/dev/null
	mark; send "changelevel $1"
	wait_for 120 new "BAL loaded $1" || die "the map $1 does not start"
}
listed() { # list, version, how the log line goes on
	check "$1: the server loads version $2" "\] $1 list: version $2$3"
	check "$1: it tells the website that version $2 is in use" "^$1 in use: version $2$" new_site
}
bots() { sleep 3; send bal_bots; wait_for 30 new 'BAL bots in' || die "the bots did not come in"; sleep 2; }
shows() { # list, bot, slot, attribute, name and item of the weapon, value
	send "bal_show $2 $3 \"$4\""
	check "$1: $4 of the $5 is $7" "BAL Test (Scout|Soldier) item $6: $4 $7\$"
}
gun() { # name, class, item, the item the Sniper has then
	send "bal_gun $2 $3"
	check "ma-bans: the $1 is $([[ $3 == "$4" ]] && echo allowed || echo "taken away, the stock rifle is given")" "BAL Test Sniper got $3, has $4\$"
}

mvm_lists() { # version, how the x1000-mvm line goes on, bat, number of bans, Huntsman gives, Heatmaker gives
	say "x1000 MvM and the weapon bans, version $1: $7"
	listed x1000-mvm "$1" "$2"
	listed ma-bans "$1" " from titan.tf, $4 weapons banned"
	check "ma-bans: ma-weapon-bans uses them" "loaded \(titan\.tf version $1\): $4 weapons banned"
	bots
	shows x1000-mvm 0 2 "damage bonus HIDDEN" Bat 0 "$3"
	gun Huntsman tf_weapon_compound_bow 56 "$5"
	gun "Hitman's Heatmaker" tf_weapon_sniperrifle 752 "$6"
}
ff2_lists() { # version, how the lines go on, shotgun, bat
	say "x10 and Freak Fortress, version $1: $5"
	listed x10 "$1" "$2"
	listed ff2 "$1" "$2"
	bots
	shows ff2 0 2 "damage bonus" Bat 0 "$4"
	# The Freak Fortress list has a line for every shotgun, so x10's own value shows once that list is off.
	send 'sm_tf2x10_setmod default'; sleep 1
	shows x10 1 1 "damage bonus" "Soldier's Shotgun" 10 "$3"
}
FILE=', the config file' SENT=' from titan\.tf, [1-9][0-9]* weapon keys'

mode $MVM
cd $SRV
setsid script -qfc "setpriv --reuid=tf2 --regid=tf2 --init-groups env HOME=$T LD_LIBRARY_PATH=.:bin ./srcds_linux -game tf -console -norestart -insecure -nohltv -port 27015 +ip 0.0.0.0 +sv_lan 1 +maxplayers 32 +map $MVM" /dev/null <$FIFO >>$LOG 2>&1 &
for _ in {1..30}; do pgrep -x srcds_linux >/dev/null && break; sleep 1; done # it takes a moment to start
wait_for 300 new "BAL loaded $MVM" || die "the test plugin did not load"
mvm_lists 0 "$FILE" 8.57 4 56 14 "nobody changed them"
change_map $MVM 1; mvm_lists 1 "$SENT" 5.00 5 14 752 "changed"
change_map $MVM 2; mvm_lists 2 "$SENT" 8.57 4 56 14 "rolled back"

change_map $FF2 0; ff2_lists 0 "$FILE" 1.10 1.25 "nobody changed them"
change_map $FF2 1; ff2_lists 1 "$SENT" 1.50 2.00 "changed"
change_map $FF2 2; ff2_lists 2 "$SENT" 1.10 1.25 "rolled back"

smlog | grep -E ' list: |BAL Test|weapons banned|taken away' | sed 's/^L [^ ]* - \([0-9:]*\): */\1 /' | tee "$OUT/lines.txt" || true
cat $SM/logs/errors_*.log 2>/dev/null | cut -c1-220 | sort | uniq -c | head -n 30 || true
keep
{
	echo "**Balance Workshop lists** (TF2 $(sed -n 's/^PatchVersion=//p' $TF/steam.inf | tr -d '\r')): $( ((BAD)) && echo "$BAD wrong" || echo passed)"
	echo
	sed 's/^/- /' "$OUT/checks.txt"
	echo
	echo '```'; cat "$OUT/lines.txt"; echo '```'
} >>"$GITHUB_STEP_SUMMARY"
send quit
((BAD == 0)) || { echo "FAILED: $BAD checks"; exit 1; }
say "PASSED"
