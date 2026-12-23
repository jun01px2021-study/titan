// The skins, taunts and unusual effects a saved loadout is checked against
// (skins.json, taunts.json, unusuals.json), read through the server's one TF2
// file source. The source hands back the same parsed file until it reads it
// again, so a file is checked once per read.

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
import type { z } from "zod";

import {
	Tf2CatalogUnavailable,
	type Tf2JsonSource,
} from "../catalog/json-source";

/** Each throws Tf2CatalogUnavailable while its file cannot be read. */
export interface LookData {
	skins: () => Promise<SkinsFile>;
	taunts: () => Promise<TauntsFile>;
	unusuals: () => Promise<UnusualsFile>;
}

export function createLookData(source: Tf2JsonSource): LookData {
	const checked = new WeakMap<object, unknown>();

	async function read<T>(name: string, schema: z.ZodType<T>): Promise<T> {
		const raw = await source.load(name);
		if (typeof raw === "object" && raw !== null && checked.has(raw)) {
			return checked.get(raw) as T;
		}
		const result = schema.safeParse(raw);
		if (!result.success) {
			throw new Tf2CatalogUnavailable(
				`${name} does not have the shape the loadout check expects`,
				result.error
			);
		}
		checked.set(raw as object, result.data);
		return result.data;
	}

	return {
		skins: () => read(SKINS_FILE, skinsFileSchema),
		taunts: () => read(TAUNTS_FILE, tauntsFileSchema),
		unusuals: () => read(UNUSUALS_FILE, unusualsFileSchema),
	};
}
