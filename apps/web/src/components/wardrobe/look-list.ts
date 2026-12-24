// The Loadout's lists of effects and poses (#1888, #1968): what one entry of the
// full list costs and says, the groups they fall in, and what a search, a group
// and a sort leave. Pure (bun-tested in look-list.test.ts).
import { plainText } from "@hype/contracts/colour-codes";
import { poseGroupOf } from "@hype/contracts/poses";
import { filterByWords } from "@hype/contracts/search-words";
import type {
	WardrobeCatalogItem,
	WardrobeItemDto,
} from "@hype/contracts/wardrobe";
import { findWardrobeItem, priceCents } from "@hype/contracts/wardrobe-catalog";
import {
	EFFECT_GROUPS,
	effectGroupOf,
	tf2WardrobeBlurb,
	unusualEffectId,
} from "@hype/contracts/wardrobe-tf2";

import type { LookListKind } from "@/components/flair/look-slots";
import { CLASSES } from "@/components/tf2/classes";

/** Every group, as it is saved; the bar writes it as "". */
export const ANY_GROUP = "any";

/** The catalogue's order (effects as in TF2's item data, the newest last; poses
 * the most different first), or by name. */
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

/** The groups of a list: where an effect plays, or the class that can do it. */
export const lookGroups = (kind: LookListKind): readonly string[] =>
	kind === "unusual" ? EFFECT_GROUPS : CLASSES.map(({ id }) => id);

export const lookGroupName = (group: string): string =>
	EFFECT_GROUP_NAMES[group] ?? CLASS_NAMES[group] ?? group;

/** Whether an item is in a group. A pose without classes is one every class
 * can do. */
function inGroup(item: WardrobeCatalogItem, group: string): boolean {
	if (group === ANY_GROUP) {
		return true;
	}
	return item.kind === "unusual"
		? (item.group ?? effectGroupOf(unusualEffectId(item.id) ?? 0)) === group
		: (item.classes?.includes(group) ?? true);
}

/** The groups of a list with how many of `items` each has. */
export const lookFacets = (
	items: readonly WardrobeCatalogItem[],
	kind: LookListKind
) =>
	lookGroups(kind).map((group) => ({
		count: items.filter((item) => inGroup(item, group)).length,
		value: group,
	}));

const nameOf = ({ name }: WardrobeCatalogItem) => plainText(name);
const byName = (a: WardrobeCatalogItem, b: WardrobeCatalogItem) =>
	nameOf(a).localeCompare(nameOf(b), "en");

/** "Standing with weapon X": many that look alike, so they come last (#1968). */
const WITH_WEAPON = /^stance-(?:stand|crouch)_/;

/** The parts of the list of poses, in their order. */
export const LOOK_SECTIONS = ["yours", "still", "moving", "weapon"] as const;
export type LookSection = (typeof LOOK_SECTIONS)[number];

/** The part an item stands in; every effect that is not yours in one. */
function sectionOf(
	{ id, kind }: Pick<WardrobeCatalogItem, "id" | "kind">,
	owned: ReadonlySet<string>
): LookSection {
	if (owned.has(id)) {
		return "yours";
	}
	return WITH_WEAPON.test(id) ? "weapon" : (poseGroupOf(kind)?.id ?? "still");
}

/** A list, ordered by `shownLooks`, in its parts; the empty ones left out. */
export const lookSections = (
	items: readonly WardrobeCatalogItem[],
	owned: ReadonlySet<string>
) =>
	LOOK_SECTIONS.map((id) => ({
		id,
		items: items.filter((item) => sectionOf(item, owned) === id),
	})).filter((section) => section.items.length > 0);

/** What the picker lists: what is worn, then what is owned, then the rest, the
 * poses in the order of their parts. */
export function shownLooks(
	items: readonly WardrobeCatalogItem[],
	{
		act = ANY_GROUP,
		group,
		mineOnly = false,
		owned,
		query,
		sort,
		worn,
	}: {
		/** Of the poses only the still or the moving ones. */
		act?: string;
		group: string;
		mineOnly?: boolean;
		owned: ReadonlySet<string>;
		query: string;
		sort: LookSort;
		worn: string | undefined;
	}
): WardrobeCatalogItem[] {
	const found = filterByWords(items, query, nameOf).filter(
		(item) =>
			inGroup(item, group) &&
			(act === ANY_GROUP || poseGroupOf(item.kind)?.id === act) &&
			(!mineOnly || owned.has(item.id))
	);
	const rank = (item: WardrobeCatalogItem) =>
		item.id === worn ? -1 : LOOK_SECTIONS.indexOf(sectionOf(item, owned));
	return (sort === "name" ? found.toSorted(byName) : found).toSorted(
		(a, b) => rank(a) - rank(b)
	);
}

/** Who can do a pose, short; undefined when every class can. */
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
		priceCents: priceCents(item),
	};
}
