#!/bin/bash
# titan-tf2 health check (titantf/titan#1803), run by titan-tf2-health.timer every 5 min; health-check-install.sh installs it.
# Starts the game server when it is down, and restarts it when it hangs. A hang is ALL of these:
#   - no map load is going on (a load that takes over LOAD_MAX seconds counts as stuck);
#   - no answer to the public query, TRIES times over about 2 minutes;
#   - the console wrote nothing in the last QUIET seconds, commands typed into it left out;
#   - the console does not answer an echo either (servers with the console bridge).
# The query alone says too little: a game that banned this machine's own address (failed rcon logins) never answers it.
# An empty server can be silent for a minute, so silence alone says too little too.
# Keep a stopped server down: sudo touch /srv/titan/health-hold (remove the file afterwards).
# Lines in the journal: journalctl -t titan-health. A hang restart first saves the console tail with crash-capture.sh.
set -u
R=${TITAN_ROOT:-/srv/titan}
FIFO=${TITAN_CONSOLE_FIFO:-/run/alchemy-console/titan-tf2.fifo}
PORT=$(sed -n 's/^TITAN_PORT=\([0-9]*\).*/\1/p' "${TITAN_ENV:-/etc/titan/server.env}" 2>/dev/null); PORT=${PORT:-27015}
TRIES=7; GAP=20; QUIET=60; LOAD_MAX=240; YOUNG=300
# The terminal repeats what the Alchemy agent and staff type, maybe also while the game hangs.
TYPED='^(status|stats|echo .*|sm .*|sm_[a-z_]+( .*)?)$'

log(){ logger -t titan-health "$*"; }
state(){ systemctl show titan-tf2 -p ActiveState --value; }
console(){ journalctl -q -u titan-tf2 -t srcds -t srcds_run -t bash --since "-$1s" --no-pager -o cat "${@:2}" 2>/dev/null; }
players(){ timeout 15 python3 "$R/bin/players.py" local "$PORT" 2>/dev/null; }
loading(){ # the newest map line of the last LOAD_MAX seconds is not the end of a load
	case "$(console $LOAD_MAX -g 'Host_Changelevel|Loading map "|Started map "|map started: ' | tail -n 1)" in
		''|*'map started: '*) return 1 ;;
	esac
}
answers(){ # the game prints the token on a line of its own; the terminal only repeats "echo <token>"
	[ -p "$FIFO" ] || return 1
	local t; t="titan-health-$(date +%s)-$$"
	timeout 5 bash -c 'printf "echo %s\n" "$1" > "$2"' _ "$t" "$FIFO" || return 1
	for _ in 1 2 3 4 5; do sleep 2; console 30 | grep -qxE "$t *" && return 0; done
	return 1
}

[ -e "$R/health-hold" ] && { log "on hold ($R/health-hold), skip"; exit 0; }
st=$(state)
case "$st" in
	active) ;;
	inactive|failed) log "unit $st, starting"; systemctl reset-failed titan-tf2; systemctl start titan-tf2; exit 0 ;;
	*) log "unit $st, skip"; exit 0 ;;
esac
start=$(systemctl show titan-tf2 -p ExecMainStartTimestampMonotonic --value); now=$(awk '{print int($1*1000000)}' /proc/uptime)
[ $(((now - start) / 1000000)) -lt $YOUNG ] && { log "up under 5 min, skip"; exit 0; }

for ((i = 1; i <= TRIES; i++)); do
	n=$(players) && { log "ok players=$n$([ $i -gt 1 ] && echo " after $((i - 1)) missed answers")"; exit 0; }
	loading && { log "no answer, a map is loading: skip"; exit 0; }
	[ $i -lt $TRIES ] && sleep $GAP
done
st=$(state); [ "$st" = active ] || { log "unit $st now, skip"; exit 0; }
lines=$(console $QUIET | grep -cvE "$TYPED")
[ "$lines" -gt 0 ] && { log "no answer to $TRIES queries, but the console wrote $lines lines in the last ${QUIET}s: running, not restarted"; exit 0; }
answers && { log "no answer to $TRIES queries, but the console answers: running, not restarted"; exit 0; }

log "HANG: no answer to $TRIES queries, console silent for ${QUIET}s and no answer to an echo: saving the tail and restarting"
SERVICE_RESULT=hang EXIT_CODE=hang EXIT_STATUS=noquery timeout 120 "$R/bin/crash-capture.sh"
systemctl restart titan-tf2
log "restarted after a hang: unit $(state)"
