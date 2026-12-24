#!/usr/bin/env bash
# Part of step 4 of setup.sh: the custom taunts' model files (game/server/taunt-files.txt, titantf/titan#1696) that
# titan-cosmetics plays. A taunt without its model is off. Sourced by setup.sh after setup-golden.sh (it uses their
# variables and helpers), never run alone. Root fetches each file from the FastDL into the vendor cache and checks its
# git blob hash, then tf2 copies it to the same path in tf/. A failed download is logged and skipped, it never stops setup.
taunt_cache=$VENDOR_CACHE/titan-taunts taunt_n=0 taunt_ok=0
mkdir -p "$taunt_cache"
while IFS=$'\t' read -r sha _ p; do
	[[ -n $p ]] || continue
	taunt_n=$((taunt_n + 1)); f=$taunt_cache/${p##*/}
	if ! [[ $sha =~ ^[0-9a-f]{40}$ && $p =~ ^models/titan/taunts/[a-z0-9_]+\.(mdl|vvd|dx90\.vtx)$ ]]; then
		say "custom taunts: bad taunt-files.txt line for $p, skipped"; continue
	fi
	if [[ ! -f $f || $(gold_blob "$f") != "$sha" ]]; then
		curl -fsSL --retry 3 -A "Half-Life 2" "https://zeus.titan.tf/tf/$p.bz2" 2>>"$LOG" | bzip2 -dc >"$f.part" 2>>"$LOG" && mv -f "$f.part" "$f"
		rm -f "$f.part"
		[[ -f $f && $(gold_blob "$f") == "$sha" ]] || { rm -f "$f"; echo "custom taunts FAILED: $p" >>"$LOG"; continue; }
	fi
	chmod a+r "$f"; tf2_install -D "$f" "$TF/$p"; taunt_ok=$((taunt_ok + 1))
done < <(grep -v '^#' "$G/server/taunt-files.txt" | tr -d '\r')
chmod a+rx "$taunt_cache"
say "Custom taunt models (#1696): $taunt_ok of $taunt_n in tf/models/titan/taunts$([[ $taunt_ok == "$taunt_n" ]] || echo " (see $LOG)")"
