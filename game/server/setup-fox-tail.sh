#!/usr/bin/env bash
# Part of step 4 of setup.sh: the Fox Tail's model and texture (game/server/fox-tail-files.txt, titantf/titan#368) that
# titan-cosmetics (skin_tail.sp) offers in !skins only when they are on disk. Sourced by setup.sh after setup-golden.sh
# (it uses their variables and helpers), never run alone. Root fetches each file from the FastDL into the vendor cache
# and checks its git blob hash; tf2 copies them to the same path in tf/ only when all are there, so the tail never shows
# without its texture. A failed download is logged and skipped, it never stops setup.
tail_cache=$VENDOR_CACHE/titan-fox-tail tail_n=0 tail_ok=()
mkdir -p "$tail_cache"
while IFS=$'\t' read -r sha _ p; do
	[[ -n $p ]] || continue
	tail_n=$((tail_n + 1)); f=$tail_cache/${p##*/}
	if ! [[ $sha =~ ^[0-9a-f]{40}$ && $p =~ ^(materials/)?models/titan/fox_tail/fox_tail\.[a-z0-9.]+$ ]]; then
		say "fox tail: bad fox-tail-files.txt line for $p, skipped"; continue
	fi
	if [[ ! -f $f || $(gold_blob "$f") != "$sha" ]]; then
		curl -fsSL --retry 3 -A "Half-Life 2" "https://zeus.titan.tf/tf/$p.bz2" 2>>"$LOG" | bzip2 -dc >"$f.part" 2>>"$LOG" && mv -f "$f.part" "$f"
		rm -f "$f.part"
		[[ -f $f && $(gold_blob "$f") == "$sha" ]] || { rm -f "$f"; echo "fox tail FAILED: $p" >>"$LOG"; continue; }
	fi
	chmod a+r "$f"; tail_ok+=("$p")
done < <(grep -v '^#' "$G/server/fox-tail-files.txt" | tr -d '\r')
chmod a+rx "$tail_cache"
if [[ ${#tail_ok[@]} == "$tail_n" ]]; then
	for p in "${tail_ok[@]}"; do tf2_install -D "$tail_cache/${p##*/}" "$TF/$p"; done
fi
say "Fox Tail (#368): ${#tail_ok[@]} of $tail_n files$([[ ${#tail_ok[@]} == "$tail_n" ]] && echo " in tf/models/titan/fox_tail" || echo ", not installed (see $LOG)")"
