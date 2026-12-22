// A browse query's item search: its item filter, plus the defindexes and the
// unusual effect its words stand for. Names are looked up in the catalog (the
// same search the item picker uses) and the posts are then filtered by
// defindex, which every item path of the post collection is indexed on.

import type { ItemFilter } from "@hype/contracts/tf2-trading/item-spec";

import type { Catalog } from "../catalog/catalog";
import type { TradingDeps } from "../deps";
import { type ItemSearch, pickItemFilter } from "./spec-query";

type Words = Pick<ItemSearch, "defindexes" | "effects">;

/**
 * What the words of a search stand for. Items by that name come first; words
 * that name none are read as an effect with or without an item, as in
 * "burning flames" or "burning flames team captain".
 */
function readWords(catalog: Catalog, q: string): Words {
	const defindexes = catalog.defindexesByName(q);
	const named = defindexes.length === 0 ? catalog.effectsInText(q) : undefined;
	if (!named) {
		return { defindexes };
	}
	return named.rest
		? {
				defindexes: catalog.defindexesByName(named.rest),
				effects: named.effects,
			}
		: { effects: named.effects };
}

/** The effects of the filter and of the words: both when both name one. */
function bothEffects(
	filter: readonly number[] | undefined,
	words: readonly number[] | undefined
): readonly number[] | undefined {
	return filter && words
		? filter.filter((id) => words.includes(id))
		: (filter ?? words);
}

export async function resolveSearch(
	deps: TradingDeps,
	query: ItemFilter & { q?: string }
): Promise<ItemSearch> {
	const filter = pickItemFilter(query);
	if (!query.q && filter.effect === undefined) {
		return { filter };
	}
	const catalog = await deps.catalog();
	const words = query.q ? readWords(catalog, query.q) : {};
	const effects = bothEffects(
		filter.effect === undefined
			? undefined
			: catalog.sameEffects(filter.effect),
		words.effects
	);
	return {
		...(words.defindexes ? { defindexes: words.defindexes } : {}),
		...(effects ? { effects } : {}),
		filter,
	};
}
