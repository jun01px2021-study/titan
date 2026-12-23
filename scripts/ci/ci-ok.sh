#!/usr/bin/env bash
# CI OK of ci.yml: fails when any job failed or was cancelled, and on what may
# ship but has to be fixed next: a page over the bundle budget, and docs or API
# lists behind the code (#966). Skipped jobs of a light run count as passed.
#   RESULTS: the `needs` context as JSON
set -uo pipefail
get() { jq -r "$1" <<< "$RESULTS"; }

get 'to_entries[] | "\(.key): \(.value.result)"' || exit 1
bad=$(get '[to_entries[] | select(.value.result == "failure" or .value.result == "cancelled")] | length')
if [ "$(get '.build.outputs.bundle')" = failure ]; then
  echo "::error::Web bundle budget: a page loads too much JavaScript (see the Build job). It does not hold the release; fix it next."
  bad=$((bad + 1))
fi
late=$(get '.test.outputs.paperwork // ""')
if [ -n "$late" ]; then
  tr ';' '\n' <<< "$late" | sed 's/^/::error::Docs or API list out of date, does not hold the release, fix it next: /'
  bad=$((bad + 1))
fi
test "$bad" -eq 0
