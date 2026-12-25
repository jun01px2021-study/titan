"use client";

// The animation of the taunt in a loadout, when the class has it in 3D. Every
// Titan taunt has one, made for all of its classes.

import { titanTauntOf } from "@hype/contracts/taunts";
import {
	DEFAULT_ASSET_BASE,
	fetchClipList,
	type TfClass,
	tauntClip,
} from "@hype/tf-stage";
import { useQuery } from "@tanstack/react-query";

export interface TauntClip {
	/** The clip that plays it; undefined when there is none, or not yet. */
	clip: string | undefined;
	/** The class's list of clips is on its way. */
	loading: boolean;
}

/** `defindex` is the taunt item; without one, nothing is asked for. */
export function useTauntClip(
	cls: TfClass,
	defindex: number | undefined
): TauntClip {
	const own = defindex === undefined ? undefined : titanTauntOf(defindex);
	const { data, isLoading } = useQuery({
		enabled: defindex !== undefined && !own,
		queryFn: () => fetchClipList(DEFAULT_ASSET_BASE, cls),
		queryKey: ["tf2-clips", cls],
		retry: 1,
		staleTime: Number.POSITIVE_INFINITY,
	});
	if (own) {
		return { clip: `/art/taunts/${own.slug}.json`, loading: false };
	}
	return {
		clip:
			defindex === undefined || !data ? undefined : tauntClip(defindex, data),
		loading: isLoading,
	};
}
