#!/usr/bin/env bash
# One job of ci.yml's test matrix, on a 4-core GitHub-hosted runner:
#   0    query-plan guards (no COLLSCAN, no blocking sort, bounded
#        docsExamined) and security regressions (rate-limit store cost, IPv6
#        /64 buckets, staff grant expiry, atomic ban appeal, Discord relay
#        escaping), each named on its own, then the other packages' tests; beside
#        and after them the server tests of APART below, so that this job takes
#        about as long as the others (#991);
#   1-8  the other server tests: shards 3g-2, 3g-1 and 3g of 24, side by side
#        (each test process has a database of its own, packages/db/src/testing.ts).
#        SHARDS (default 24) must stay 3 x the server groups in ci.yml.
# First waits for the MongoDB replica set ci.yml starts in the background
# ($RUNNER_TEMP/mongo.rc). Each part's output is one log group; each failed
# part is an ::error:: line, and the job fails when any part failed. A server
# part in which only docs and API list tests failed counts as passed: they are
# a ::warning::, and CI OK (never Ship OK) goes red on them (paperwork.ts, #966).
set -uo pipefail
group="${1:?usage: test-group.sh <0-8>}"
shards="${SHARDS:-24}"
tmp="${RUNNER_TEMP:-/tmp}"
# Every route as every kind of user: 2 minutes in one file.
ROUTE_ACCESS="src/authz/matrix.test.ts"
# Has one file of 1.5 minutes (3,000 chests in one press).
BULK_JOBS="src/services/bulk-jobs/"
COMMERCE="src/services/commerce/"
# Group 0 runs these, the shards leave them out: a path here must be started in
# group 0 below, or nobody runs it.
APART=("$ROUTE_ACCESS" "$BULK_JOBS" "$COMMERCE")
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

names=()
pids=()
start() { # <name> <bun test arguments...>: server tests in the background
  names+=("$1")
  shift
  bun run --cwd apps/server test "$@" > "$tmp/server-${#pids[@]}.log" 2>&1 &
  pids+=("$!")
}

finish() { # waits for all of them, each one's output in the log
  local i rc
  for i in "${!pids[@]}"; do
    rc=0
    wait "${pids[$i]}" || rc=$?
    case $rc in
      0) ;;
      1) bun scripts/ci/paperwork.ts "$tmp/server-$i.log" >> "$paperwork" || failed+=("${names[$i]}") ;;
      *) failed+=("${names[$i]}") ;;
    esac
    echo "::group::${names[$i]}"
    cat "$tmp/server-$i.log"
    echo "::endgroup::"
  done
}

if [ "$group" = 0 ]; then
  start "Route access (every route as every kind of user)" "$ROUTE_ACCESS"
  start "Server tests: shop and trades ($COMMERCE)" "$COMMERCE"
  part "Query plans" bun run test:query-plans
  part "Security regressions" bun run test:security
  part "Tests (other packages)" bunx turbo run test --filter=!server
  start "Server tests: bulk openings ($BULK_JOBS)" "$BULK_JOBS"
else
  apart=()
  for path in "${APART[@]}"; do
    case "$path" in */) path="$path**" ;; esac
    apart+=("--path-ignore-patterns=$path")
  done
  for s in $((group * 3 - 2)) $((group * 3 - 1)) $((group * 3)); do
    start "Server shard $s of $shards" "${apart[@]}" --shard="$s/$shards"
  done
fi
finish

if [ -s "$paperwork" ]; then
  sed 's/^/::warning::Docs or API list out of date, does not hold the release: /' "$paperwork"
  echo "paperwork=$(paste -sd ';' "$paperwork")" >> "${GITHUB_OUTPUT:-/dev/null}"
fi
for name in "${failed[@]}"; do
  echo "::error::$name failed"
  for i in "${!names[@]}"; do
    [ "${names[$i]}" = "$name" ] && grep -E '^\(fail\)' "$tmp/server-$i.log"
  done
done
[ "${#failed[@]}" -eq 0 ]
