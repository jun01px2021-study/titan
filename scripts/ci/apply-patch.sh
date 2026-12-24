#!/usr/bin/env bash
# Puts a change that is not pushed yet on the checked-out repository, for try.yml
# and regen.yml (#966): apply-patch.sh <base commit>:<blob>
#   base commit  full SHA of the commit on main the change starts from
#   blob         full SHA of a git blob with `git diff --binary | xz`, uploaded with
#                POST /repos/{owner}/{repo}/git/blobs (no branch, no commit)
# The change ends up staged, so `git diff` afterwards shows only what later
# steps changed. Needs GH_TOKEN (read-only is enough) and GITHUB_REPOSITORY.
set -euo pipefail
[[ "${1:-}" =~ ^([0-9a-f]{40}):([0-9a-f]{40})$ ]] || {
  echo "::error::usage: apply-patch.sh <base commit>:<blob>, both 40 hex characters"
  exit 2
}
base=${BASH_REMATCH[1]} blob=${BASH_REMATCH[2]}
patch=$(mktemp)
trap 'rm -f "$patch"' EXIT

git fetch -q --depth=1 origin "$base"
git checkout -q --detach "$base"
gh api -H "Accept: application/vnd.github.raw+json" \
  "repos/$GITHUB_REPOSITORY/git/blobs/$blob" | xz -dc > "$patch"
git apply --index --binary "$patch"
echo "Applied on $(git log -1 --format='%h %s')"
git diff --cached --shortstat
