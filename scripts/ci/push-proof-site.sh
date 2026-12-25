#!/usr/bin/env bash
# The site of push-proof.yml (#1532), in Bash on Linux and Windows: builds and
# seeds it (scripts/e2e.ts), leaves it running with real web push, and signs
# three demo players in. Their sessions work on this machine only; they stay in
# $PROOF_DIR and are never printed or uploaded.
set -euo pipefail

log="$PROOF_DIR/site.log"
mkdir -p "$PROOF_DIR"
E2E_PUSH=1 nohup bun scripts/e2e.ts --serve --keep > "$log" 2>&1 < /dev/null &
site=$!

up=""
for _ in $(seq 1 210); do
	curl -fsS -o /dev/null http://localhost:3101/terms 2> /dev/null && up=1 && break
	kill -0 "$site" 2> /dev/null || break
	sleep 10
done
if [ -z "$up" ]; then
	echo "The site did not start:" >&2
	tail -n 60 "$log" >&2
	exit 1
fi

export NODE_ENV=development
export HYPE_TEST_SESSIONS=true
export BETTER_AUTH_SECRET=e2e-only-secret-0123456789abcdefghijklmnop
export BETTER_AUTH_URL=http://localhost:3101
export DATABASE_URL="mongodb://127.0.0.1:27017/hype_e2e?replicaSet=rs0"
cd apps/server
bun src/scripts/test-session.ts --user u06 --format storage-state \
	--origin http://localhost:3101 --out "$PROOF_DIR/receiver.json" > /dev/null
bun src/scripts/test-session.ts --user u07 --format storage-state \
	--origin http://localhost:3101 --out "$PROOF_DIR/sender.json" > /dev/null
# In the guild of the receiver (seed-demo/sections/guilds.ts).
bun src/scripts/test-session.ts --user u15 --format storage-state \
	--origin http://localhost:3101 --out "$PROOF_DIR/mate.json" > /dev/null
echo "The site is up, three demo players are signed in."
