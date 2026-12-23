"use client";

// What the skin, wear and effect control offers for an item: the skins and
// unusual effects of the published TF2 item data, read once a page.

import {
	type EffectChoice,
	effectsOf,
	effectsOfKind,
	type LookItem,
	type SkinChoice,
	skinsOf,
} from "@hype/contracts/tf2-items/look";
import {
	SKINS_FILE,
	type SkinsFile,
	skinsFileSchema,
	TAUNTS_FILE,
	type TauntsFile,
	tauntsFileSchema,
	UNUSUALS_FILE,
	type UnusualsFile,
	unusualsFileSchema,
} from "@hype/contracts/tf2-items/skin";
import { AssetError, DEFAULT_ASSET_BASE, fetchDataFile } from "@hype/tf-stage";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

const NOT_FOUND = 404;

/** The react-query key of one item data file. */
export function dataFileKey(name: string) {
	return ["tf2-data", name] as const;
}

/** One file of the item data; null when none has been published yet. */
async function readFile<T>(
	name: string,
	schema: { parse: (raw: unknown) => T }
): Promise<T | null> {
	try {
		return schema.parse(await fetchDataFile(DEFAULT_ASSET_BASE, name));
	} catch (error) {
		if (error instanceof AssetError && error.status === NOT_FOUND) {
			return null;
		}
		throw error;
	}
}

const KEEP = { retry: 1, staleTime: Number.POSITIVE_INFINITY };

export function useSkinsFile(enabled = true) {
	return useQuery<SkinsFile | null>({
		...KEEP,
		enabled,
		queryFn: () => readFile(SKINS_FILE, skinsFileSchema),
		queryKey: dataFileKey(SKINS_FILE),
	});
}

export function useUnusualsFile(enabled = true) {
	return useQuery<UnusualsFile | null>({
		...KEEP,
		enabled,
		queryFn: () => readFile(UNUSUALS_FILE, unusualsFileSchema),
		queryKey: dataFileKey(UNUSUALS_FILE),
	});
}

export function useTauntsFile(enabled = true) {
	return useQuery<TauntsFile | null>({
		...KEEP,
		enabled,
		queryFn: () => readFile(TAUNTS_FILE, tauntsFileSchema),
		queryKey: dataFileKey(TAUNTS_FILE),
	});
}

export interface ItemLookChoices {
	effects: readonly EffectChoice[];
	/** Asks again after a failure. */
	retry: () => void;
	skins: readonly SkinChoice[];
	state: "failed" | "loading" | "ready";
}

const NO_SKINS: Pick<SkinsFile, "legacy" | "skins"> = { legacy: {}, skins: {} };
const NO_EFFECTS: Pick<UnusualsFile, "hat" | "taunt" | "weapon"> = {
	hat: {},
	taunt: {},
	weapon: {},
};

/** The skins and effects an item can have. Null (nothing picked) asks for
 * nothing and offers nothing. `anyEffect` offers every effect of its kind,
 * also on items TF2 never gives one. */
export function useItemLook(
	item: LookItem | null,
	anyEffect = false
): ItemLookChoices {
	const kind = item?.kind;
	const defindex = item?.defindex ?? 0;
	const skinned = kind === "weapon" || kind === "warpaint";
	const skinsFile = useSkinsFile(skinned);
	const unusualsFile = useUnusualsFile(kind !== undefined);
	const { effects, skins } = useMemo(() => {
		if (!kind) {
			return { effects: [], skins: [] };
		}
		const found = skinsOf(skinsFile.data ?? NO_SKINS, { defindex, kind });
		const file = unusualsFile.data ?? NO_EFFECTS;
		return {
			effects: anyEffect
				? effectsOfKind(file, kind)
				: effectsOf(file, { defindex, kind }, found),
			skins: found,
		};
	}, [anyEffect, defindex, kind, skinsFile.data, unusualsFile.data]);

	const asked = [
		...(skinned ? [skinsFile] : []),
		...(kind ? [unusualsFile] : []),
	];
	let state: ItemLookChoices["state"] = "ready";
	if (asked.some((file) => file.isError)) {
		state = "failed";
	} else if (asked.some((file) => file.isPending)) {
		state = "loading";
	}
	return {
		effects,
		retry: () => {
			for (const file of asked) {
				if (file.isError) {
					file.refetch();
				}
			}
		},
		skins,
		state,
	};
}
