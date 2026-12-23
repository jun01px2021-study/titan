#!/usr/bin/env bash
# The publish job's work on downloads.titan.tf (.github/workflows/desktop.yml),
# with the files that release-files.sh made, in $RUNNER_TEMP/out:
#
#   publish.sh files   the versioned files, before the GitHub release
#   publish.sh feed    the update feeds, last
#   publish.sh check   the live feeds and every file they point at
#
#   VERSION  the release's version, without the v
#   LATE     true when only its Mac build is added to a release that is out
set -euo pipefail

out="$RUNNER_TEMP/out"

s3() {
  aws "$@" --endpoint-url "$R2_ENDPOINT"
}

live_feed() {
  curl -fsS -H 'Cache-Control: no-cache' "$DOWNLOADS_ORIGIN/launcher/$1"
}

size_of() {
  curl -fsSI "$1" | tr -d '\r' | awk 'tolower($1) == "content-length:" {print $2}'
}

# The bucket keeps launcher/releases/ write-once: a file that is already there
# (a re-run) must be the same size, and is not written again.
files() {
  local live newest file key have
  live=$(live_feed latest.json | jq -r .version)
  newest=$(printf '%s\n%s\n' "$live" "$VERSION" | sort -V | tail -n 1)
  if [ "$newest" != "$VERSION" ]; then
    echo "::error::the live launcher is $live: the update feed never goes back"
    exit 1
  fi
  cd "$out/release"
  for file in *; do
    # The feeds go last, outside the versioned folder (feed).
    case "$file" in latest.json | latest-portable.json) continue ;; esac
    # Written once, with the Windows files. The GitHub release's copy gets the
    # Mac files too; here each has its hash in latest.json.
    if [ "$LATE" = true ] && [ "$file" = SHA256SUMS ]; then continue; fi
    key="launcher/releases/$VERSION/$file"
    have=$(s3 s3api head-object --bucket "$R2_BUCKET" --key "$key" --query ContentLength --output text 2>/dev/null || true)
    if [ -n "$have" ]; then
      [ "$have" = "$(stat -c %s "$file")" ] || { echo "::error::$key exists with another size"; exit 1; }
      echo "already published: $file"
      continue
    fi
    s3 s3 cp "$file" "s3://$R2_BUCKET/$key" --only-show-errors
    echo "published: $file"
  done
}

put_feed() {
  s3 s3 cp "$1" "s3://$R2_BUCKET/launcher/$(basename "$1")" \
    --cache-control "no-cache, max-age=0" --content-type application/json --only-show-errors
}

# Installed launchers and titan.tf/downloads move to the new version only once
# everything they point at is in place. A later Mac build has no portable zip.
feed() {
  if [ "$LATE" != true ]; then
    put_feed "$out/release/latest-portable.json"
  fi
  if [ -f "$out/latest-mac.json" ]; then
    put_feed "$out/latest-mac.json"
  fi
  put_feed "$out/release/latest.json"
}

check() {
  local live key url size got portable
  live=$(live_feed latest.json)
  [ "$(jq -r .version <<< "$live")" = "$VERSION" ] || { echo "::error::the live feed is not $VERSION"; exit 1; }
  while IFS=$'\t' read -r key url size; do
    got=$(size_of "$url")
    [ "$got" = "$size" ] || { echo "::error::$key: $url is $got bytes, the feed says $size"; exit 1; }
    echo "ok $key $url"
  done < <(jq -r '.platforms | to_entries[] | [.key, .value.url, .value.size] | @tsv' <<< "$live")
  if [ -f "$out/latest-mac.json" ]; then
    # Its files are latest.json's, checked above.
    live_feed latest-mac.json | cmp - "$out/latest-mac.json" ||
      { echo "::error::the live Mac feed is not this release's"; exit 1; }
  else
    echo "::warning::$VERSION is out for Windows only until its Mac build is added: GitHub had no free Mac machine"
  fi
  if [ "$LATE" = true ]; then
    return
  fi
  portable=$(live_feed latest-portable.json)
  [ "$(jq -r .version <<< "$portable")" = "$VERSION" ] || { echo "::error::the live portable feed is not $VERSION"; exit 1; }
  url=$(jq -r .url <<< "$portable")
  size=$(stat -c %s "$out/release/titan-launcher-portable-x64.zip")
  got=$(size_of "$url")
  [ "$got" = "$size" ] || { echo "::error::portable: $url is $got bytes, the release has $size"; exit 1; }
  echo "ok portable $url"
}

case "${1:-}" in
  files | feed | check) "$1" ;;
  *) echo "usage: publish.sh files|feed|check" >&2; exit 2 ;;
esac
