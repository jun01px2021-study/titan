# Health check

`health-check.sh` runs every 5 minutes on every server (`titan-tf2-health.timer`, titantf/titan#1803). It starts a
server that is down, and restarts one that hangs. A hang needs all of these: no map load in the last 4 minutes that did
not end, 7 unanswered public queries over 2 minutes, a console that wrote nothing in the last minute (typed commands left
out), and no answer to an `echo` typed into the console. A hang is over within about 10 minutes, and the console tail is
kept in `/srv/titan/crashes`.

- What it decided: `journalctl -t titan-health`.
- Keep a stopped server down: `sudo touch /srv/titan/health-hold`, and remove the file afterwards.
- Install or update it alone, without a restart: `sudo sh game/server/health-check-install.sh`.

Do not go back to the query alone: a server that bans its own address (failed rcon logins) stops answering it for an
hour. On 23 Dec 2026 that restarted two servers with players on.
