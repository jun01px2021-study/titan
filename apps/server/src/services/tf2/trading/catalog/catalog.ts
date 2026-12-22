// The TF2 item catalog the board searches and validates against: weapons,
// cosmetics and trade goods from the TF2 asset pipeline's files (read by
// catalog-files.ts), indexed by defindex and name.

import type { EffectKind } from "@hype/contracts/tf2-items/skin";
import {
	KILLSTREAK_NAMES,
	KILLSTREAK_TIERS,
	QUALITIES,
	QUALITY_IDS,
} from "@hype/contracts/tf2-trading/item-spec";
import type {
	CatalogAttributes,
	CatalogItem,
	CatalogSearch,
} from "@hype/contracts/tf2-trading/items";
import { PAINTS } from "@hype/contracts/tf2-trading/paints";

import {
	Tf2CatalogUnavailable,
	type Tf2JsonSource,
} from "../../catalog/json-source";
import {
	type CatalogFiles,
	effectKind,
	loadCatalogFiles,
	readEffects,
	readEquipment,
	readTradeGoods,
} from "./catalog-files";

const DEFAULT_SEARCH_LIMIT = 20;
/** Items one name search of the board may stand for (the browse `q`). */
export const MAX_NAME_MATCHES = 100;

export interface Catalog {
	attributes: () => CatalogAttributes;
	/**
	 * The defindexes of every item whose name has all the words of `q`, at
	 * most MAX_NAME_MATCHES, best match first. The board's name search turns
	 * its words into these and filters posts by defindex, which is indexed.
	 */
	defindexesByName: (q: string) => number[];
	/** What an effect belongs to: hats, weapons or taunts. */
	effectKind: (id: number) => EffectKind;
	effectName: (id: number) => string | undefined;
	/**
	 * The effects of the longest effect name in `q`, with what is left of
	 * `q`: "burning flames captain" is Burning Flames and "captain".
	 */
	effectsInText: (
		q: string
	) => { effects: readonly number[]; rest: string } | undefined;
	item: (defindex: number) => CatalogItem | undefined;
	/** Every effect with the same name and kind as this one, itself included. */
	sameEffects: (id: number) => readonly number[];
	search: (query: CatalogSearch) => CatalogItem[];
}

/** Reads the catalog; the running server's reloads itself as the files change. */
export type CatalogProvider = () => Promise<Catalog>;

const PUNCTUATION = /[^a-z0-9 ]+/g;
const SPACES = / +/g;

/** Lower case without punctuation, so "bills hat" finds "Bill's Hat". */
function searchText(text: string): string {
	return text
		.toLowerCase()
		.replace(PUNCTUATION, "")
		.replace(SPACES, " ")
		.trim();
}

/** Orders search hits: exact name, then name prefix, then the rest; A to Z within each. */
function rank(name: string, q: string): number {
	if (name === q) {
		return 0;
	}
	return name.startsWith(q) || name.startsWith(`the ${q}`) ? 1 : 2;
}

interface Indexed {
	item: CatalogItem;
	text: string;
}

function matches(
	{ item, text }: Indexed,
	query: CatalogSearch,
	words: readonly string[]
): boolean {
	return (
		(!query.class || item.classes.includes(query.class)) &&
		(!query.kind || item.kind === query.kind) &&
		(!query.slot || item.slot === query.slot) &&
		words.every((word) => text.includes(word))
	);
}

/** An effect id without a name of its own: "Particle 1" or nothing. */
const UNNAMED_EFFECT = /^(?:Particle \d+)?$/;

interface NamedEffect {
	ids: number[];
	kind: EffectKind;
	name: string;
	text: string;
}

/** The named effects, one entry per name and kind, longest name first. */
function namedEffects(names: ReadonlyMap<number, string>): NamedEffect[] {
	const byName = new Map<string, NamedEffect>();
	for (const [id, name] of names) {
		if (UNNAMED_EFFECT.test(name)) {
			continue;
		}
		const kind = effectKind(id);
		const key = `${kind}:${name}`;
		const known = byName.get(key);
		if (known) {
			known.ids.push(id);
		} else {
			byName.set(key, { ids: [id], kind, name, text: searchText(name) });
		}
	}
	return [...byName.values()].sort((a, b) => b.text.length - a.text.length);
}

/** Finds the longest effect name in `q`, as whole words. */
function findEffect(
	effects: readonly NamedEffect[],
	q: string
): { effects: readonly number[]; rest: string } | undefined {
	const text = ` ${searchText(q)} `;
	const found = effects.find(
		(effect) => effect.text !== "" && text.includes(` ${effect.text} `)
	);
	if (!found) {
		return;
	}
	return {
		// A hat's and a taunt's effect may share the name.
		effects: effects
			.filter((effect) => effect.text === found.text)
			.flatMap((effect) => effect.ids),
		rest: text.replace(` ${found.text} `, " ").trim(),
	};
}

/** Builds the catalog from one read of its files. */
export function buildCatalog(files: CatalogFiles): Catalog {
	const items = readEquipment(files);
	const effectNames = readEffects(files);
	const effects = namedEffects(effectNames);
	for (const good of readTradeGoods(files)) {
		if (items.has(good.defindex)) {
			throw new Tf2CatalogUnavailable(
				`Defindex ${good.defindex} is both equipment and a trade good`
			);
		}
		items.set(good.defindex, good);
	}
	const sorted: Indexed[] = [...items.values()]
		.sort((a, b) => a.name.localeCompare(b.name))
		.map((item) => ({ item, text: searchText(item.name) }));

	const attributes: CatalogAttributes = {
		effects: effects
			.map(({ ids, kind, name }) => ({ id: ids[0] ?? 0, kind, name }))
			.sort((a, b) => a.name.localeCompare(b.name)),
		killstreakTiers: KILLSTREAK_TIERS.filter((tier) => tier > 0).map(
			(tier) => ({ name: KILLSTREAK_NAMES[tier], tier })
		),
		paints: [...PAINTS],
		qualities: QUALITIES.map((name) => ({ id: QUALITY_IDS[name], name })),
	};

	function search(query: CatalogSearch, limit: number): CatalogItem[] {
		const q = query.q ? searchText(query.q) : "";
		const words = q ? q.split(" ") : [];
		const hits = sorted.filter((entry) => matches(entry, query, words));
		if (q) {
			hits.sort((a, b) => rank(a.text, q) - rank(b.text, q));
		}
		return hits.slice(0, limit).map((hit) => hit.item);
	}

	return {
		attributes: () => attributes,
		defindexesByName: (q) =>
			search({ q }, MAX_NAME_MATCHES).map((item) => item.defindex),
		effectKind,
		effectName: (id) => effectNames.get(id),
		effectsInText: (q) => findEffect(effects, q),
		item: (defindex) => items.get(defindex),
		sameEffects: (id) =>
			effects.find((effect) => effect.ids.includes(id))?.ids ?? [id],
		search: (query) => search(query, query.limit ?? DEFAULT_SEARCH_LIMIT),
	};
}

/**
 * The catalog of a file source, rebuilt only when the source hands out a
 * newly read file (the source keeps each file for its own cache period).
 */
export function catalogFrom(source: Tf2JsonSource): CatalogProvider {
	let built: { catalog: Catalog; files: CatalogFiles } | undefined;
	return async () => {
		const files = await loadCatalogFiles(source);
		const current =
			built &&
			[...files].every(([name, value]) => built?.files.get(name) === value);
		if (!(built && current)) {
			built = { catalog: buildCatalog(files), files };
		}
		return built.catalog;
	};
}
