#!/usr/bin/env bash
# Part of step 4 of setup.sh with TITAN_GAMEMODES=mvm: our own copies of Machine Attacks music tracks that players
# heard distorted (game/server/ma-music-files.txt, titantf/titan#1882), and the list for titan-matalk. Sourced by
# setup-ma-talk.sh (it uses the variables and helpers that setup.sh defines), never run alone. Root fetches each file
# from the FastDL into the vendor cache and checks its git blob hash, then tf2 copies it into tf/sound. A failed
# download is logged and skipped, it never stops setup: titan-matalk leaves a track without a file as the map has it.
mam_blob() { { printf 'blob %d\0' "$(stat -c %s "$1")"; cat "$1"; } | sha1sum | cut -c1-40; }
mam_cache=$VENDOR_CACHE/titan-ma-music mam_n=0 mam_bad=0
mkdir -p "$mam_cache"
while IFS=$'\t' read -r mam_map _ _ sha p; do
	[[ -n $mam_map && $mam_map != \#* ]] || continue
	if ! [[ $sha =~ ^[0-9a-f]{40}$ && $p =~ ^titan/[a-z0-9_/-]+\.mp3$ ]]; then
		say "titan-matalk: bad ma-music-files.txt line for $p, skipped"; continue
	fi
	mam_n=$((mam_n + 1)); f=$mam_cache/$p
	if [[ ! -f $f || $(mam_blob "$f") != "$sha" ]]; then
		mkdir -p "${f%/*}"
		curl -fsSL --retry 3 -A "Half-Life 2" "https://zeus.titan.tf/tf/sound/$p.bz2" 2>>"$LOG" | bzip2 -dc >"$f.part" 2>>"$LOG" && mv -f "$f.part" "$f"
		rm -f "$f.part"
	fi
	if [[ -f $f && $(mam_blob "$f") == "$sha" ]]; then
		chmod -R a+rX "$mam_cache"
		tf2_install -D "$f" "$TF/sound/$p"
	else
		rm -f "$f"; mam_bad=$((mam_bad + 1)); echo "titan-ma-music FAILED: $p" >>"$LOG"
	fi
done < <(tr -d '\r' <"$G/server/ma-music-files.txt")
tf2_install "$G/server/ma-music-files.txt" "$SM/configs/ma-music.txt"
say "titan-matalk: $((mam_n - mam_bad)) of $mam_n music tracks in tf/sound (#1882)$([[ $mam_bad == 0 ]] || echo ", $mam_bad download or hash FAILED (see $LOG)")"
