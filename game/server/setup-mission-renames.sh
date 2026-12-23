#!/usr/bin/env bash
# Part of step 4 of setup.sh, before the popfiles are installed (titantf/titan#1151). Sourced by setup.sh,
# never run alone: it uses the variables and the say and as_tf2 helpers that setup.sh defines.

# Every mission is mvm_<map>_<difficulty>_<mission> now; game/custom/mvm/mission-renames.txt lists the old
# names. An old popfile on the server, in tf/scripts/population or in a tf/custom folder (titan-mvm-archive
# has missions the repo lacks), takes its new name in the same folder, so a tf/custom copy still wins. When
# that folder has the new name already, the old copy goes: no mission is offered twice. Any case matches.
mr_moved=0 mr_gone=0
for mr_dir in "$TF/scripts/population" "$TF"/custom/*/scripts/population; do
	[[ -d $mr_dir ]] || continue
	declare -A mr_have=()
	for f in "$mr_dir"/*.pop; do [[ -e $f ]] && { f=${f##*/}; mr_have[${f,,}]=$f; }; done
	while IFS=$'\t' read -r mr_old mr_new _; do
		[[ -n $mr_new && $mr_old != //* ]] || continue
		f=${mr_have[${mr_old,,}.pop]:-}
		[[ -n $f ]] || continue
		if [[ ${mr_old,,} == "${mr_new,,}" ]]; then
			[[ $f == "$mr_new.pop" ]] || { mv -- "$mr_dir/$f" "$mr_dir/$mr_new.pop"; mr_moved=$((mr_moved + 1)); }
			mr_have[${mr_new,,}.pop]=$mr_new.pop; continue
		elif [[ -n ${mr_have[${mr_new,,}.pop]:-} ]]; then
			rm -f -- "$mr_dir/$f"; mr_gone=$((mr_gone + 1))
		else
			mv -- "$mr_dir/$f" "$mr_dir/$mr_new.pop"; mr_have[${mr_new,,}.pop]=$mr_new.pop; mr_moved=$((mr_moved + 1))
		fi
		unset "mr_have[${mr_old,,}.pop]"
	done <"$G/custom/mvm/mission-renames.txt"
	unset mr_have
done
(( mr_moved + mr_gone == 0 )) || say "missions: $mr_moved popfiles renamed to mvm_<map>_<difficulty>_<mission>, $mr_gone old copies removed (#1151)"

# The archive copies of missions and templates the repo has move out of the game's sight, so the repo's own play,
# and the missions only the archive has take the text fixes of mission-fixes.txt (#805, #708). A failure is logged
# and leaves the files as they were: it never stops setup.
mr_arch=$TF/custom/titan-mvm-archive/scripts/population
if [[ -d $mr_arch ]]; then
	if mr_said=$(as_tf2 python3 -I "$G/server/mission_archive.py" "$mr_arch" "$G/custom/mvm/mission-fixes.txt" \
		"$G/custom/mvm/population" "$G/custom/mvm/population-community" 2>>"$LOG"); then
		[[ -z $mr_said ]] || say "missions: $mr_said (#805)"
	else
		say "missions: the archive fixes FAILED (see $LOG)"
	fi
fi
