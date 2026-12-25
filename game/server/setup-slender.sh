#!/usr/bin/env bash
# Part of addons_install in setup-addons.sh (x1000 with TITAN_GAMEMODES=1): the files Slender Fortress needs on the
# server's own disk (game/server/slender-files.txt, titantf/titan#1289, #43). Without its model a boss does not walk or
# attack. Sourced there (it uses the variables and helpers that setup.sh defines), never run alone. Root fetches each
# file from the FastDL into the vendor cache and checks its git blob hash, then tf2 copies it into tf/ (a new
# folder in tf/custom would wait for a server start). A failed download is logged and skipped, it never stops setup.
sf2_blob() { { printf 'blob %d\0' "$(stat -c %s "$1")"; cat "$1"; } | sha1sum | cut -c1-40; }
sf2_cache=$VENDOR_CACHE/titan-slender sf2_n=0 sf2_bad=0
mkdir -p "$sf2_cache"
sf2_rows=$(grep -v '^#' "$G/server/slender-files.txt" | tr -d '\r' | awk -F'\t' 'NF == 3 { print $1 "\t" $3 }')
while IFS=$'\t' read -r sha p; do
	[[ -n $p ]] || continue
	if ! [[ $sha =~ ^[0-9a-f]{40}$ && $p =~ ^(materials|models|sound)/[A-Za-z0-9_./-]+$ && $p != *..* ]]; then
		say "slender-files.txt: bad line for $p, skipped"; continue
	fi
	sf2_n=$((sf2_n + 1)); f=$sf2_cache/$p
	if [[ ! -f $f || $(sf2_blob "$f") != "$sha" ]]; then
		mkdir -p "${f%/*}"
		curl -fsSL --retry 3 -A "Half-Life 2" "https://zeus.titan.tf/tf/$p.bz2" 2>>"$LOG" | bzip2 -dc >"$f.part" 2>>"$LOG" && mv -f "$f.part" "$f"
		rm -f "$f.part"
		[[ -f $f && $(sf2_blob "$f") == "$sha" ]] || { rm -f "$f"; sf2_bad=$((sf2_bad + 1)); echo "Slender Fortress file FAILED: $p" >>"$LOG"; }
	fi
	if [[ -f $f ]] && ! cmp -s "$f" "$TF/$p"; then chmod -R a+rX "$sf2_cache"; tf2_install -D "$f" "$TF/$p"; fi
done <<<"$sf2_rows"
say "Slender Fortress boss models and sounds (#1289): $((sf2_n - sf2_bad)) of $sf2_n files in tf/$([[ $sf2_bad == 0 ]] || echo ", $sf2_bad download or hash FAILED (see $LOG)")"
