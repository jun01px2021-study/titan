# Live console

`console-feed.py` (`titan-console-feed.service`) follows the journal of `titan-tf2` and sends the lines to our API with
this server's key, for titan.tf/admin/servers/`<server>`/console (titantf/titan#1748). It only calls out: no port, and
the game server never waits for it. At most 50 lines a second (200 at once), the rest is left out and counted; while
the API is away 2,000 lines wait. This machine's own secrets are taken out before a line leaves, and the API removes
passwords, keys and player IP addresses again before it keeps one (50,000 lines per server, 3 days).

On a server that was set up before this: `sudo sh /srv/titan/src/game/server/console-feed-install.sh`. It does not
restart the game server.
