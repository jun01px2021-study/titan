// The skins of the item catalog: which ones an item can have, the older skins
// that have a definition index of their own, and skins by name in a search.

import { type SkinChoice, skinsOf } from "@hype/contracts/tf2-items/look";
import type { SkinsFile } from "@hype/contracts/tf2-items/skin";
import type { CatalogItem } from "@hype/contracts/tf2-trading/items";

import { iconUrl } from "./look-files";
import { searchText } from "./search-text";

/** An older skin's normal weapon and its skin. */
export interface LegacySkin {
	skin: number;
	weapon: number;
}

export interface SkinsInText {
	/** What is left of the words. */
	rest: string;
	skins: readonly number[];
}

export interface SkinIndex {
	/** The older skin a definition index stands for. */
	legacy: (defindex: number) => LegacySkin | undefined;
	/** The skins an item can have; undefined while no skin data is published. */
	of: (item: CatalogItem) => readonly SkinChoice[] | undefined;
	/**
	 * The ways to read `q` as a skin and something else, longest skin name
	 * first: "night owl scattergun" is Night Owl and "scattergun".
	 */
	readings: (q: string) => SkinsInText[];
}

/** Fewer letters than this are no skin's name. */
const MIN_NAME = 3;

/** Every run of words in `words`, longest first, with the words around it. */
function runs(words: readonly string[]): { rest: string; run: string }[] {
	return words
		.flatMap((_, start) =>
			words.slice(start).map((_word, more) => ({
				count: more + 1,
				rest: [
					...words.slice(0, start),
					...words.slice(start + more + 1),
				].join(" "),
				run: words.slice(start, start + more + 1).join(" "),
			}))
		)
		.sort((a, b) => b.count - a.count);
}

export function indexSkins(file: SkinsFile | undefined): SkinIndex {
	const known = new Map<number, readonly SkinChoice[]>();
	const names = Object.entries(file?.skins ?? {}).map(([id, skin]) => ({
		id: Number(id),
		text: ` ${searchText(skin.name)}`,
	}));

	function choices(from: SkinsFile, item: CatalogItem): readonly SkinChoice[] {
		const { defindex, kind } = item;
		if (kind !== "weapon" && kind !== "warpaint") {
			return [];
		}
		return skinsOf(from, { defindex, kind }).map((skin) => ({
			...skin,
			picture: iconUrl(skin.picture) || null,
		}));
	}

	return {
		legacy: (defindex) => file?.legacy[String(defindex)],
		of(item) {
			if (!file) {
				return;
			}
			const found = known.get(item.defindex) ?? choices(file, item);
			known.set(item.defindex, found);
			return found;
		},
		readings: (q) =>
			runs(searchText(q).split(" "))
				.filter(({ run }) => run.length >= MIN_NAME)
				.map(({ rest, run }) => ({
					rest,
					// From the start of a word on, so a name can still be half typed.
					skins: names
						.filter(({ text }) => text.includes(` ${run}`))
						.map(({ id }) => id),
				}))
				.filter(({ skins }) => skins.length > 0),
	};
}
