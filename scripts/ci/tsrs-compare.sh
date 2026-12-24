#!/usr/bin/env bash
# tsrs-compare.sh <tsrs binary> <output folder>: tsc and tsrs on every
# TypeScript 7 workspace, for .github/workflows/tsrs-compare.yml (#1462).
# Writes results.tsv, both error lists per workspace and a summary table.
# Type errors never fail it: main may be red. Exit 1: nothing was measured.
set -uo pipefail
tsrs=${1:?tsrs binary} out=${2:?output folder}
mkdir -p "$out"
out=$(cd "$out" && pwd)
export GOMEMLIMIT=9GiB # as in the server's own check
printf 'workspace\ttool\tseconds\tMB\texit\terrors\n' > "$out/results.tsv"

# One check in the current folder: check <workspace> <tool> <command...>
check() {
  local name=$1 tool=$2 log="$out/$1.$2.log" use="$out/use.txt" rc seconds kb errors
  shift 2
  timeout -k 10 300 /usr/bin/time -o "$use" -f '%e %M' "$@" > "$log" 2>&1
  rc=$?
  read -r seconds kb < <(tail -n 1 "$use")
  grep -E 'error TS[0-9]+' "$log" | sort > "$out/$name.$tool.errors"
  errors=$(wc -l < "$out/$name.$tool.errors")
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$name" "$tool" "$seconds" "$((${kb:-0} / 1024))" "$rc" "$errors" >> "$out/results.tsv"
}

row() { awk -F '\t' -v w="$1" -v t="$2" '$1 == w && $2 == t { print $3 " s | " $4 " MB" }' "$out/results.tsv"; }

# Every other run starts with tsrs: the first one reads the files from disk.
tools=(tsc tsrs tsrs-fast)
[ $((${GITHUB_RUN_NUMBER:-0} % 2)) -eq 1 ] && tools=(tsrs-fast tsrs tsc)

{
  echo "## $("$tsrs" --version | head -n 1), $(bunx tsc --version), first: ${tools[0]}"
  echo "| Workspace | tsc | memory | tsrs | memory | tsrs --fast | memory | Same errors |"
  echo "| --- | --- | --- | --- | --- | --- | --- | --- |"
} > "$out/summary.md"

measured=0
for file in apps/*/package.json packages/*/package.json tools/route-crawler/package.json; do
  dir=${file%/package.json} name=$(basename "${file%/package.json}")
  script=$(jq -r '.scripts["check-types"] // ""' "$file")
  [ -n "$script" ] || continue
  pushd "$dir" > /dev/null || exit 1
  if [[ "$(bunx tsc --version)" == "Version 7."* ]]; then
    [[ "$script" == *"next typegen"* ]] && bunx next typegen > /dev/null 2>&1
    args=(--noEmit --pretty false)
    [[ "$script" == *"--checkers 2"* ]] && args+=(--checkers 2)
    for tool in "${tools[@]}"; do
      case $tool in
        tsc) check "$name" tsc bunx tsc "${args[@]}" ;;
        tsrs) check "$name" tsrs "$tsrs" "${args[@]}" ;;
        tsrs-fast) check "$name" tsrs-fast "$tsrs" --noEmit --pretty false --fast ;;
      esac
    done
    same=yes
    for tool in tsrs tsrs-fast; do
      diff "$out/$name.tsc.errors" "$out/$name.$tool.errors" > "$out/$name.$tool.diff" || same="no ($tool)"
    done
    # Killed or out of time says nothing about the errors.
    awk -F '\t' -v w="$name" '$1 == w && $5 > 2 { bad = 1 } END { exit !bad }' "$out/results.tsv" && same="cut off"
    echo "| $name | $(row "$name" tsc) | $(row "$name" tsrs) | $(row "$name" tsrs-fast) | $same |" >> "$out/summary.md"
    measured=$((measured + 1))
  fi
  popd > /dev/null || exit 1
done

rm -f "$out/use.txt"
awk -F '\t' 'NR > 1 { s[$2] += $3; if ($4 > m[$2]) m[$2] = $4 }
  END { for (t in s) printf "\n**%s:** %.1f s in all, at most %d MB\n", t, s[t], m[t] }' "$out/results.tsv" >> "$out/summary.md"
cat "$out/summary.md" | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
[ "$measured" -gt 0 ]
