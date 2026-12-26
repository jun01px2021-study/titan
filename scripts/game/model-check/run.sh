#!/usr/bin/env bash
# The Fox Tail (titantf/titan#368) in the TF2 client's own model, material and drawing parts, on a Windows runner
# (.github/workflows/model-check.yml): run.sh <folder for the results>
# Valve's files stay on the runner: the free dedicated server (app 232250, anonymous) and Valve's public SDK. The results
# are result.txt, sheet.png with our model on the stock bodies, and our own files.
set -euo pipefail
OUT=$(cygpath -m "$1")
HERE=$(cygpath -m "$(cd "$(dirname "$0")" && pwd)")
ROOT=$HERE/../../..
WORK=$(cygpath -m "${RUNNER_TEMP:?runs on a GitHub runner}")/model-check
SDK_COMMIT=20709ee115380dea9bdab5da70243262d25ae1dd
MODEL=models/titan/fox_tail/fox_tail
mkdir -p "$OUT" "$WORK/pictures"
cd "$WORK"

echo "== our files"
python -m venv py
py/Scripts/python -m pip install -q --only-binary :all: numpy==2.2.6
py/Scripts/python "$ROOT/scripts/game/fox-tail/make.py" ours
cp -r ours "$OUT/files" # what a content release takes
: > "$OUT/result.txt"
while IFS=$'\t' read -r sha _ path; do
  made=$(git hash-object --no-filters "ours/$path")
  if [[ $made == "$sha" ]]; then echo "ok made the released ${path##*/}"; else echo "BAD ${path##*/} is $made, not the file in fox-tail-files.txt"; fi
done < <(grep -v '^#' "$ROOT/game/server/fox-tail-files.txt" 2>/dev/null | tr -d '\r') | tee -a "$OUT/result.txt"

echo "== Valve's SDK"
git init -q sdk
git -C sdk config core.autocrlf false
MSYS_NO_PATHCONV=1 git -C sdk sparse-checkout set --no-cone /src/public/ /src/common/ /src/tier1/ /src/mathlib/ '!/src/lib/' /src/lib/public/x64/tier0.lib /src/lib/public/x64/vstdlib.lib
git -C sdk fetch -q --depth 1 --filter=blob:none https://github.com/ValveSoftware/source-sdk-2013 "$SDK_COMMIT"
git -C sdk remote add origin https://github.com/ValveSoftware/source-sdk-2013
git -C sdk config remote.origin.promisor true
git -C sdk config remote.origin.partialclonefilter blob:none
git -C sdk checkout -q FETCH_HEAD

echo "== the program"
cmd //c "$(cygpath -w "$HERE/build.bat")" "$(cygpath -w "$WORK/sdk/src")" "$(cygpath -w "$WORK/build")" > "$OUT/build.log" 2>&1 || {
  grep -E 'error|unresolved' "$OUT/build.log" | sort -u | head -40
  exit 1
}

echo "== the game's parts"
curl -fsSL --retry 3 -o dd.zip https://github.com/SteamRE/DepotDownloader/releases/download/DepotDownloader_3.4.0/DepotDownloader-windows-x64.zip
py/Scripts/python -m zipfile -e dd.zip dd
cat > files.txt <<'LIST'
regex:^bin[\\/]x64[\\/][^\\/]+\.dll$
regex:^bin[\\/][^\\/]+\.cfg$
regex:^tf[\\/]bin[\\/]x64[\\/][^\\/]+\.dll$
regex:^tf[\\/]tf2_misc_(dir|000|001)\.vpk$
regex:^hl2[\\/]hl2_misc_(dir|000|001|002)\.vpk$
regex:^platform[\\/]platform_misc_(dir|000)\.vpk$
LIST
dd/DepotDownloader.exe -app 232250 -os windows -filelist files.txt -dir tf2 > dd.log 2>&1 || { tail -n 20 dd.log; exit 1; }
cp build/model-check.exe tf2/bin/x64/

echo "== load and draw"
python "$HERE/check.py" extra ours "$MODEL" tf2/tf/bin/x64/client.dll | tee -a "$OUT/result.txt" || true
bodies=()
for class in scout soldier pyro demo heavy engineer medic sniper spy; do bodies+=("models/player/$class.mdl"); done
code=0
(cd tf2 && MSYS2_ARG_CONV_EXCL='*' timeout 600 bin/x64/model-check.exe "$WORK/ours" "$MODEL.mdl" "$WORK/pictures" "${bodies[@]}") | tee -a "$OUT/result.txt" || code=$?
python "$HERE/check.py" sheet pictures "$OUT/sheet.png" || true

{ echo '```'; grep -vE '^engine' "$OUT/result.txt" | tail -n 100; echo '```'; } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
if ((code)) || grep -q '^BAD' "$OUT/result.txt" || ! grep -q '^ok result' "$OUT/result.txt"; then
  echo "::error::the check failed (program ended with $code): $(grep -m1 '^BAD' "$OUT/result.txt" || echo 'no BAD line')"
  exit 1
fi
