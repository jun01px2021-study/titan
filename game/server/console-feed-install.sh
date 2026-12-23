#!/bin/sh
# Install console-feed.py and its service: this server's console on titan.tf, for staff (titantf/titan#1748).
# setup.sh runs this. On a server that is set up already, run it alone; the game server is not touched or restarted:
#
#   sudo sh console-feed-install.sh
#
# Check:   systemctl status titan-console-feed; journalctl -u titan-console-feed -n 20
# Remove:  sudo systemctl disable --now titan-console-feed; sudo rm /etc/systemd/system/titan-console-feed.service
set -eu
[ "$(id -u)" = 0 ] || { echo "run with sudo"; exit 2; }
here=$(cd "$(dirname "$0")" && pwd)
bin=/srv/titan/bin

install -d -m 755 "$bin"
install -m 755 "$here/console-feed.py" "$bin/console-feed.py"
cat > /etc/systemd/system/titan-console-feed.service <<EOF
[Unit]
Description=titan: console lines to titan.tf for the live console (game/server/console-feed.py, titantf/titan#1748)
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/usr/bin/python3 -I $bin/console-feed.py
Restart=always
RestartSec=10
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
Nice=10
CPUQuota=10%
MemoryMax=100M

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable -q titan-console-feed.service
systemctl restart titan-console-feed.service
echo "console feed installed: journalctl -u titan-console-feed"
