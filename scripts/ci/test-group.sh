#!/usr/bin/env bash
# One job of ci.yml's test matrix, on a 4-core GitHub-hosted runner:
#   0    query-plan guards (no COLLSCAN, no blocking sort, bounded
#        docsExamined) and security regressions (rate-limit store cost, IPv6
#        /64 buckets, staff grant expiry, atomic ban appeal, Discord relay
#        escaping), each named on its own, then the other packages' tests; beside
#        them every route as every kind of user (ROUTE_ACCESS below: 2 minutes in
#        one file, which made its shard the last to finish, #991);
#   1-8  server shards 3g-2, 3g-1 and 3g of 24, side by side (each test
#        process has a database of its own, packages/db/src/testing.ts).
#        SHARDS (default 24) must stay 3 x the server groups in ci.yml.
# First waits for the MongoDB replica set ci.yml starts in the background
# ($RUNNER_TEMP/mongo.rc). Each part's output is one log group; each failed
# part is an ::error:: line, and the job fails when any part failed. A server
# shard in which only docs and API list tests failed counts as passed: they are
# a ::warning::, and CI OK (never Ship OK) goes red on them (paperwork.ts, #966).
set -uo pipefail
group="${1:?usage: test-group.sh <0-8>}"
shards="${SHARDS:-24}"
tmp="${RUNNER_TEMP:-/tmp}"
ROUTE_ACCESS="src/authz/matrix.test.ts"
failed=()
paperwork="$tmp/paperwork.txt"
: > "$paperwork"

# mongo-replset.sh gives up on its own within about 6 minutes.
for _ in $(seq 1 420); do [ -f "$tmp/mongo.rc" ] && break; sleep 1; done
echo "::group::MongoDB replica set"
cat "$tmp/mongo.log" 2>/dev/null
echo "::endgroup::"
if [ "$(cat "$tmp/mongo.rc" 2>/dev/null)" != 0 ]; then
  echo "::error::The MongoDB replica set did not start"
  exit 1
fi

part() { # <name> <command...>: one part, in order, named in the log
  local name="$1"
  shift
  echo "::group::$name"
  "$@" || failed+=("$name")
  echo "::endgroup::"
}

if [ "$group" = 0 ]; then
  bun run --cwd apps/server test "$ROUTE_ACCESS" > "$tmp/access.log" 2>&1 &
  access=$!
  part "Query plans" bun run test:query-plans
  part "Security regressions" bun run test:security
  part "Tests (other packages)" bunx turbo run test --filter=!server
  route_access() { local rc=0; wait "$access" || rc=$?; cat "$tmp/access.log"; return "$rc"; }
  part "Route access (every route as every kind of user)" route_access
else
  pids=()
  for s in $((group * 3 - 2)) $((group * 3 - 1)) $((group * 3)); do
    bun run --cwd apps/server test --path-ignore-patterns="$ROUTE_ACCESS" --shard="$s/$shards" > "$tmp/shard-$s.log" 2>&1 &
    pids+=("$s:$!")
  done
  for p in "${pids[@]}"; do
    s="${p%%:*}"
    wait "${p#*:}"
    case $? in
      0) ;;
      1) bun scripts/ci/paperwork.ts "$tmp/shard-$s.log" >> "$paperwork" || failed+=("Server shard $s of $shards") ;;
      *) failed+=("Server shard $s of $shards") ;;
    esac
    echo "::group::Server shard $s of $shards"
    cat "$tmp/shard-$s.log"
    echo "::endgroup::"
  done
fi

if [ -s "$paperwork" ]; then
  sed 's/^/::warning::Docs or API list out of date, does not hold the release: /' "$paperwork"
  echo "paperwork=$(paste -sd ';' "$paperwork")" >> "${GITHUB_OUTPUT:-/dev/null}"
fi
for name in "${failed[@]}"; do
  echo "::error::$name failed"
  case "$name" in
    "Server shard "*) s="${name#Server shard }"; grep -E '^\(fail\)' "$tmp/shard-${s%% *}.log" || true ;;
  esac
done
[ "${#failed[@]}" -eq 0 ]
