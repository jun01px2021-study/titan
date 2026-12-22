#!/usr/bin/env bash
# Prints the web Dockerfile without Valve's TF2 fonts, for image checks on
# GitHub: zeus.titan.tf only serves allow-listed machines. release-images.yml
# drops the same lines for the release build.
#   scripts/ci/web-dockerfile.sh | docker build -f - .
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
out=$(sed -E '/^ADD .*https:\/\/zeus\.titan\.tf\//d; /^RUN chmod 755 \/app\/apps\/web\/public\/update$/d' apps/web/Dockerfile)
if grep -qE '^[^#]*zeus\.titan\.tf' <<< "$out"; then
	echo "::error::a zeus.titan.tf line is still in the web Dockerfile" >&2
	exit 1
fi
printf '%s\n' "$out"
