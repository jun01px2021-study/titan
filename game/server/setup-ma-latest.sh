#!/usr/bin/env bash
# Part of step 4 of setup.sh, after the Machine Attacks files are installed (titantf/titan#791).
# Sourced by setup.sh, never run alone: it uses the variables and the say helper that setup.sh defines.

# Only this version of each episode stays (#791). An older copy on disk is picked by
# the map vote, by an admin's short name (sm_map ma_ep3 found mvm_ma_ep3_3) or by the empty-server
# change. The repo's popfiles name the latest map of each episode: <map>.pop, or
# <map>_<difficulty>_<mission>.pop since the mission renames (nor, int, adv or exp). A file of <map> or
# of <map>_<anything> stays. A map in the server's rotation always stays: deleting one broke the
# campaign on HK 2 MvM when the renamed popfiles no longer matched any map (titantf/titan#1273).
ma_keep=""
for p in "$G"/custom/mvm/population/mvm_ma_ep*.pop; do
	[[ -e $p ]] || continue
	p=${p##*/}; p=${p%.pop}; m=$p
	for d in nor int adv exp; do m=${m%_"$d"_*}; done
	ma_keep+=" $p $m"
done
for c in /etc/titan/mapcycle.txt "$TF/cfg/mapcycle.txt"; do
	[[ -f $c ]] || continue
	while read -r m _; do [[ $m == mvm_ma_ep* ]] && ma_keep+=" ${m%%.*}"; done < "$c"
done
if [[ -n $ma_keep ]]; then
	ma_old=0
	for f in "$TF"/maps/mvm_ma_ep* "$TF"/maps/graphs/mvm_ma_ep* "$TF"/downloadlists/mvm_ma_ep* "$TF"/scripts/population/mvm_ma_ep* \
		"$TF"/scripts/soundscapes_mvm_ma_ep* "$SM"/configs/maps_translation/mvm_ma_ep* \
		"$TF"/custom/*/maps/mvm_ma_ep* "$TF"/custom/*/scripts/soundscapes_mvm_ma_ep* "$TF"/custom/*/scripts/population/mvm_ma_ep*; do
		[[ -e $f ]] || continue
		b=${f##*/}; b=${b#soundscapes_}; b=${b%%.*}; keep=0
		for k in $ma_keep; do [[ $b == "$k" || $b == "$k"_* ]] && { keep=1; break; }; done
		(( keep )) || { say "removing old Machine Attacks file ${f#"$TF"/}"; rm -f -- "$f"; ma_old=$((ma_old + 1)); }
	done
	(( ma_old == 0 )) || say "removed $ma_old old Machine Attacks files: only the repo's version of each episode stays"
fi
