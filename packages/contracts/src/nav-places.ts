// The menus a player arranges (#849). The sidebar and the account menu are
// top places; every item in them can hold other items in a place of its own,
// one level down. An item can move to any place: a subitem becomes a main
// item, a main item goes under another one and takes its subitems along.
//
// Saved as the same NavLayout (./nav-layout), one section per place: an item
// listed in the order of a place that is not its own has moved there. Pure,
// shared by titan.tf and the launcher; order, unknown ids and new items
// follow ./nav-layout-merge.

import type { NavLayout, NavLayoutSection } from "./nav-layout";
import {
	type ArrangedSection,
	mergeOrder,
	sectionOf,
} from "./nav-layout-merge";

/** Ids in one saved section (NAV_LAYOUT_LIMITS.idsPerSection). */
const MAX_IDS = 64;

export interface PlaceRules {
	/** Whether an item may go to a place; its own place always takes it. */
	fits?: (id: string, place: string) => boolean;
	/** The place an item holds its subitems in. The others are top places. */
	holds?: Readonly<Record<string, string>>;
	/** Every place with the items that live there by default, in order. */
	places: Readonly<Record<string, readonly string[]>>;
}

/** The place for an item's subitems, unless it has a name of its own. */
export const placeIn = (id: string) => `in.${id}`;

interface Known {
	/** The item that holds a place. */
	holder: ReadonlyMap<string, string>;
	/** The place an item lives in by default. */
	home: ReadonlyMap<string, string>;
	/** The first top place: where an item goes that is under itself. */
	top: string;
}

const KNOWN = new WeakMap<PlaceRules, Known>();

function knownOf(rules: PlaceRules): Known {
	const kept = KNOWN.get(rules);
	if (kept) {
		return kept;
	}
	const home = new Map<string, string>();
	for (const [place, ids] of Object.entries(rules.places)) {
		for (const id of ids) {
			if (!home.has(id)) {
				home.set(id, place);
			}
		}
	}
	const holder = new Map(
		Object.entries(rules.holds ?? {}).map(([id, place]) => [place, id])
	);
	const top = Object.keys(rules.places).find((place) => !holder.has(place));
	const known = { holder, home, top: top ?? "" };
	KNOWN.set(rules, known);
	return known;
}

/** The item a place belongs to; undefined for a top place. */
export const holderOf = (rules: PlaceRules, place: string) =>
	knownOf(rules).holder.get(place);

export const fitsPlace = (
	rules: PlaceRules,
	id: string,
	place: string
): boolean => {
	const { holder, home } = knownOf(rules);
	const own = home.get(id);
	return (
		own !== undefined &&
		rules.places[place] !== undefined &&
		holder.get(place) !== id &&
		(own === place || (rules.fits?.(id, place) ?? true))
	);
};

/**
 * Where each item was put: the place that lists it, or its own. An item that
 * ends up under itself (two saves that crossed) goes back to the top.
 */
function putOf(
	layout: NavLayout | null | undefined,
	rules: PlaceRules
): Map<string, string> {
	const { holder, home, top } = knownOf(rules);
	const put = new Map(home);
	const moved = new Set<string>();
	for (const section of layout?.sections ?? []) {
		for (const id of section.order) {
			const elsewhere = home.has(id) && home.get(id) !== section.id;
			if (elsewhere && !moved.has(id) && fitsPlace(rules, id, section.id)) {
				moved.add(id);
				put.set(id, section.id);
			}
		}
	}
	for (const id of moved) {
		const seen = new Set<string>();
		let at: string | undefined = id;
		while (at !== undefined && !seen.has(at)) {
			seen.add(at);
			at = holder.get(put.get(at) ?? top);
		}
		if (at === id) {
			put.set(id, top);
		}
	}
	return put;
}

/**
 * A place's saved order with the items it does not have yet. New items that
 * come first by default go first, also when the player moved the ones after.
 */
function orderIn(own: readonly string[], saved: readonly string[] = []) {
	const first = own.findIndex((id) => saved.includes(id));
	return mergeOrder(
		own,
		first > 0 ? [...own.slice(0, first), ...saved] : saved
	);
}

interface Settled {
	/** Every place's full order, with the ids this client does not know. */
	orders: Record<string, string[]>;
	/** The place each item shows in: a top place, or under a main item. */
	place: Map<string, string>;
}

/**
 * The menus as they show, two levels deep. What an item holds comes right
 * after it once it is a subitem itself, and is back under it as soon as it is
 * a main item again.
 */
function settle(
	layout: NavLayout | null | undefined,
	rules: PlaceRules
): Settled {
	const { holder } = knownOf(rules);
	const put = putOf(layout, rules);
	const orders: Record<string, string[]> = {};
	for (const [place, own] of Object.entries(rules.places)) {
		orders[place] = orderIn(
			own.filter((id) => put.get(id) === place),
			sectionOf(layout, place)?.order.filter(
				(id) => (put.get(id) ?? place) === place
			)
		);
	}
	const under = (id: string): string[] => {
		const held = orders[rules.holds?.[id] ?? ""] ?? [];
		return held.filter((sub) => put.has(sub)).flatMap((x) => [x, ...under(x)]);
	};
	const group = (at: string) =>
		(orders[at] ?? []).flatMap((x) => (put.has(x) ? [x, ...under(x)] : [x]));
	const isTop = (id: string) => !holder.has(put.get(id) ?? "");
	const place = new Map<string, string>();
	const settled: Record<string, string[]> = {};
	for (const at of Object.keys(rules.places)) {
		const main = holder.get(at);
		const below = main !== undefined && isTop(main) ? group(at) : [];
		settled[at] = main === undefined ? (orders[at] ?? []) : below;
		for (const id of settled[at]) {
			if (put.has(id)) {
				place.set(id, at);
			}
		}
	}
	return { orders: settled, place };
}

/** The place an item shows in now: the one it was moved to, or its own. */
export const placeOf = (
	layout: NavLayout | null | undefined,
	rules: PlaceRules,
	id: string
): string | undefined => settle(layout, rules).place.get(id);

/** The place every item shows in now. */
export const placesOf = (
	layout: NavLayout | null | undefined,
	rules: PlaceRules
): ReadonlyMap<string, string> => settle(layout, rules).place;

const isHidden = (layout: NavLayout | null | undefined, id: string) =>
	layout?.sections.some((section) => section.hidden.includes(id)) ?? false;

/** What the client shows of a layout: who sees an item, which always show. */
export interface PlaceView {
	locked?: ReadonlySet<string>;
	sees?: (id: string) => boolean;
}

/**
 * The items of every place, in the player's order. What the player put under
 * an item that is gone for them (a section switched off) stands in its place.
 */
export function arrangePlaces(
	layout: NavLayout | null | undefined,
	rules: PlaceRules,
	{ locked, sees = () => true }: PlaceView = {}
): Record<string, ArrangedSection> {
	const { holder, home } = knownOf(rules);
	const { orders } = settle(layout, rules);
	const hides = new Set(layout?.sections.flatMap((section) => section.hidden));
	const shows = (id: string) => home.has(id) && sees(id);
	const seen = (id: string): string[] => {
		if (shows(id)) {
			return [id];
		}
		const held = rules.holds?.[id];
		return (orders[held ?? ""] ?? []).filter(
			(sub) => home.get(sub) !== held && shows(sub)
		);
	};
	return Object.fromEntries(
		Object.entries(orders).map(([place, order]) => {
			const main = holder.get(place);
			const all = main === undefined || shows(main) ? order.flatMap(seen) : [];
			const hidden = all.filter((id) => hides.has(id) && !locked?.has(id));
			const shown = all.filter((id) => !hidden.includes(id));
			return [place, { all, hidden, shown }];
		})
	);
}

export interface PlaceMove {
	/** The item it comes to stand behind; null puts it first. */
	after: string | null;
	id: string;
	now?: Date;
	place: string;
}

const without = (ids: readonly string[], gone: ReadonlySet<string>) =>
	ids.filter((id) => !gone.has(id));

/**
 * Moves an item behind another one, in its own place or a different one. Its
 * hidden mark and its subitems go with it. The same layout comes back when
 * nothing changes.
 */
export function movePlace(
	layout: NavLayout | null,
	rules: PlaceRules,
	{ after, id, now = new Date(), place }: PlaceMove
): NavLayout | null {
	const { holder, home } = knownOf(rules);
	const { orders, place: at } = settle(layout, rules);
	const from = at.get(id);
	const main = holder.get(place);
	const isSubitem = main !== undefined && holder.has(at.get(main) ?? "");
	if (
		from === undefined ||
		after === id ||
		isSubitem ||
		!fitsPlace(rules, id, place)
	) {
		return layout;
	}
	const before = orders[place] ?? [];
	const order = before.filter((other) => other !== id);
	const index = after === null ? 0 : order.indexOf(after) + 1;
	if (after !== null && index === 0) {
		return layout;
	}
	order.splice(index, 0, id);
	const same = from === place && order.every((x, i) => x === before[i]);
	if (same || order.length > MAX_IDS) {
		return layout;
	}
	// The whole place is written out, so its items leave every other section.
	const here = new Set(order.filter((other) => home.has(other)));
	const hidden = [
		...new Set([
			...(sectionOf(layout, place)?.hidden ?? []),
			...order.filter((other) => isHidden(layout, other)),
		]),
	];
	const sections = (layout?.sections ?? [])
		.filter((section) => section.id !== place)
		.map(
			(section): NavLayoutSection => ({
				...section,
				hidden: without(section.hidden, here),
				order: without(section.order, here),
			})
		);
	return {
		sections: [...sections, { hidden, id: place, order }].filter(
			(section) => section.order.length + section.hidden.length > 0
		),
		updatedAt: now.toISOString(),
		version: 1,
	};
}

/** Hides or shows an item where it is now. A locked item cannot be hidden. */
export function hideInPlace(
	layout: NavLayout | null,
	rules: PlaceRules,
	input: {
		hidden: boolean;
		id: string;
		locked?: ReadonlySet<string>;
		now?: Date;
	}
): NavLayout | null {
	const { hidden, id, locked, now = new Date() } = input;
	const place = placeOf(layout, rules, id);
	if (
		place === undefined ||
		(hidden && locked?.has(id)) ||
		isHidden(layout, id) === hidden
	) {
		return layout;
	}
	const gone = new Set([id]);
	const sections = (layout?.sections ?? []).map(
		(section): NavLayoutSection => ({
			...section,
			hidden: without(section.hidden, gone),
		})
	);
	if (hidden) {
		const section = sections.find((other) => other.id === place);
		if (section) {
			section.hidden.push(id);
		} else {
			sections.push({ hidden: [id], id: place, order: [] });
		}
	}
	return { sections, updatedAt: now.toISOString(), version: 1 };
}

/** Whether every item is where it lives, in order, with nothing hidden. */
export function isDefaultPlaces(
	layout: NavLayout | null | undefined,
	rules: PlaceRules
): boolean {
	return Object.entries(arrangePlaces(layout, rules)).every(
		([place, { all, hidden }]) => {
			const own = rules.places[place] ?? [];
			return (
				hidden.length === 0 &&
				all.length === own.length &&
				all.every((id, index) => id === own[index])
			);
		}
	);
}
