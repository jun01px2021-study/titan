#!/usr/bin/env bash
# Part of step 4 of setup.sh with TITAN_GAMEMODES=mvm: the talk timing files of titan-matalk (titantf/titan#715).
# Sourced by setup.sh, never run alone: it uses the variables and helpers that setup.sh defines.

# configs/ma-talk is replaced as a whole, like map-cfg: a map whose file left the repo keeps its own
# timing. game/custom/mvm/ma-talk may hold no file yet (only its README).
as_tf2 rm -rf "$SM/configs/ma-talk.new"
as_tf2 mkdir -p "$SM/configs/ma-talk.new"
ma_talk=0
for f in "$G"/custom/mvm/ma-talk/*.cfg; do
	[[ -e $f ]] || continue
	tf2_install "$f" "$SM/configs/ma-talk.new/"
	ma_talk=$((ma_talk + 1))
done
as_tf2 rm -rf "$SM/configs/ma-talk"
as_tf2 mv -T "$SM/configs/ma-talk.new" "$SM/configs/ma-talk"
say "titan-matalk: talk timing files for $ma_talk Machine Attacks maps"

. "$G/server/setup-ma-music.sh"   # #1882: our own copies of the music tracks that players heard distorted
