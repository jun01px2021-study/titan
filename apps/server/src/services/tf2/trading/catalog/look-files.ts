// The skins, taunts and unusual effects of the TF2 item data job (skins.json,
// taunts.json, unusuals.json, #1404) as the item catalog reads them. Each file
// is optional: until it is published, or when it cannot be read, the catalog
// does without it and everything else keeps working.

import {
	EFFECT_KINDS,
	type EffectKind,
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
import { TF2_CLASSES } from "@hype/contracts/tf2-trading/item-spec";
import {
	CATALOG_ICON_BASE,
	type CatalogItem,
} from "@hype/contracts/tf2-trading/items";
import type { z } from "zod";

export const LOOK_FILES: readonly string[] = [
	SKINS_FILE,
	TAUNTS_FILE,
	UNUSUALS_FILE,
];

export interface LookFiles {
	skins: SkinsFile | undefined;
	taunts: TauntsFile | undefined;
	unusuals: UnusualsFile | undefined;
}

const FULL_ADDRESS = /^https?:\/\//;

/** A picture's address: an icon's path in the asset folder, or the address itself. */
export function iconUrl(icon: string | null): string {
	if (!icon) {
		return "";
	}
	return FULL_ADDRESS.test(icon) ? icon : `${CATALOG_ICON_BASE}/${icon}.webp`;
}

/** The files that are there and have the shape the catalog reads. */
export function readLookFiles(files: ReadonlyMap<string, unknown>): LookFiles {
	const read = <T>(name: string, schema: z.ZodType<T>): T | undefined =>
		schema.safeParse(files.get(name)).data;
	return {
		skins: read(SKINS_FILE, skinsFileSchema),
		taunts: read(TAUNTS_FILE, tauntsFileSchema),
		unusuals: read(UNUSUALS_FILE, unusualsFileSchema),
	};
}

/** Every taunt, with the classes that can use it. */
export function readTaunts(file: TauntsFile | undefined): CatalogItem[] {
	return Object.entries(file?.items ?? {}).map(([key, taunt]) => ({
		classes: TF2_CLASSES.filter((id) => taunt.classes.includes(id)),
		defindex: Number(key),
		iconUrl: iconUrl(taunt.picture),
		kind: "taunt",
		name: taunt.name,
		slot: null,
	}));
}

/** Every war paint: one item for each skin that comes as one. */
export function readWarPaints(file: SkinsFile | undefined): CatalogItem[] {
	return Object.values(file?.skins ?? {}).flatMap((skin) =>
		skin.warPaint === undefined
			? []
			: [
					{
						classes: [],
						defindex: skin.warPaint,
						iconUrl: iconUrl(skin.picture),
						kind: "warpaint" as const,
						name: `${skin.name} War Paint`,
						slot: null,
					},
				]
	);
}

/** The effects of unusuals.json by id, each with its name and its kind. */
export function readUnusuals(
	file: UnusualsFile
): Map<number, { kind: EffectKind; name: string }> {
	return new Map(
		EFFECT_KINDS.flatMap((kind) =>
			Object.entries(file[kind]).map(
				([id, name]) => [Number(id), { kind, name }] as const
			)
		)
	);
}
