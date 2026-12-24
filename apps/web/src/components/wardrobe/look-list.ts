// The Loadout's lists of effects, taunts and stances (#1888): what one entry
// of the full list costs and says, the groups they fall in, and what a search,
// a group and a sort leave. Pure (bun-tested in look-list.test.ts).
import { plainText } from "@hype/contracts/colour-codes";
import { filterByWords } from "@hype/contracts/search-words";
import type {
	WardrobeCatalogItem,
	WardrobeItemDto,
} from "@hype/contracts/wardrobe";
import {
	findWardrobeItem,
	HOURS,
	priceCents,
	type WardrobeKind,
} from "@hype/contracts/wardrobe-catalog";
import {
	EFFECT_GROUPS,
	effectGroupOf,
	tf2WardrobeBlurb,
	unusualEffectId,
} from "@hype/contracts/wardrobe-tf2";

import { CLASSES } from "@/components/tf2/classes";

/** Every group, as it is saved; the bar writes it as "". */
export const ANY_GROUP = "any";

/** The order of TF2's item data (the newest last), or by name. */
export const LOOK_SORTS = ["catalog", "name"] as const;
export type LookSort = (typeof LOOK_SORTS)[number];

const EFFECT_GROUP_NAMES: Readonly<Record<string, string>> = {
	hat: "Hat effects",
	taunt: "Taunt effects",
	weapon: "Weapon effects",
};
const CLASS_NAMES: Readonly<Record<string, string>> = Object.fromEntries(
	CLASSES.map(({ id, name }) => [id, name])
);

/** The groups of a kind: where an effect plays, or the class that can do it. */
export function lookGroups(kind: WardrobeKind): readonly string[] {
	if (kind === "unusual") {
		return EFFECT_GROUPS;
	}
	return kind === "avatar" ? [] : CLASSES.map(({ id }) => id);
}

export const lookGroupName = (group: string): string =>
	EFFECT_GROUP_NAMES[group] ?? CLASS_NAMES[group] ?? group;

/** Whether an item is in a group. A taunt or stance without classes is one
 * every class can do. */
function inGroup(item: WardrobeCatalogItem, group: string): boolean {
	if (group === ANY_GROUP) {
		return true;
	}
	return item.kind === "unusual"
		? (item.group ?? effectGroupOf(unusualEffectId(item.id) ?? 0)) === group
		: (item.classes?.includes(group) ?? true);
}

/** The groups of a kind with how many of `items` each has. */
export const lookFacets = (
	items: readonly WardrobeCatalogItem[],
	kind: WardrobeKind
) =>
	lookGroups(kind).map((group) => ({
		count: items.filter((item) => inGroup(item, group)).length,
		value: group,
	}));

const nameOf = ({ name }: WardrobeCatalogItem) => plainText(name);
const byName = (a: WardrobeCatalogItem, b: WardrobeCatalogItem) =>
	nameOf(a).localeCompare(nameOf(b), "en");

/** What the picker lists: what is worn, then what is owned, then the rest. */
export function shownLooks(
	items: readonly WardrobeCatalogItem[],
	{
		group,
		owned,
		query,
		sort,
		worn,
	}: {
		group: string;
		owned: ReadonlySet<string>;
		query: string;
		sort: LookSort;
		worn: string | undefined;
	}
): WardrobeCatalogItem[] {
	const found = filterByWords(items, query, nameOf).filter((item) =>
		inGroup(item, group)
	);
	const rank = ({ id }: WardrobeCatalogItem) => {
		if (id === worn) {
			return 0;
		}
		return owned.has(id) ? 1 : 2;
	};
	return (sort === "name" ? found.toSorted(byName) : found).toSorted(
		(a, b) => rank(a) - rank(b)
	);
}

/** Who can do a taunt or stance, short; undefined when every class can. */
export function classesNote(
	classes: readonly string[] | undefined
): string | undefined {
	if (!classes?.length || classes.length >= CLASSES.length) {
		return;
	}
	const [first = ""] = classes;
	return classes.length === 1
		? `${lookGroupName(first)} only`
		: `${classes.length} classes`;
}

/** An entry of the full list with its price and its line of text. */
export function wardrobeDto(item: WardrobeCatalogItem): WardrobeItemDto {
	const own = findWardrobeItem(item.id);
	return {
		...item,
		blurb: own?.blurb ?? tf2WardrobeBlurb(item),
		clip: own?.clip ?? null,
		hours: HOURS[item.kind],
		priceCents: priceCents(item),
	};
}
