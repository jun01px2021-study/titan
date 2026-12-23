// The launcher's two menus, the sidebar and the account menu, as the player
// arranged them (#849): an item goes from one to the other, or under another
// item, in the Customise mode, on the same rules as titan.tf (@hype/contracts/nav-places).
import type { NavLayout } from "@hype/contracts/nav-layout";
import type { ArrangedSection } from "@hype/contracts/nav-layout-merge";
import {
	arrangePlaces,
	fitsPlace,
	hideInPlace,
	holderOf,
	movePlace,
	type PlaceRules,
	placeIn,
	placesOf,
} from "@hype/contracts/nav-places";

import {
	accountItems,
	activeNav,
	type NavItem,
	PROFILE_ID,
	SETTINGS_ID,
	SIDEBAR_ITEMS,
} from "./sidebar-items";

/** The menus themselves. The other places are in an item: `placeIn(id)`. */
export type NavPlace = "main" | "menu";

const idsOf = (items: readonly NavItem[]) => items.map((item) => item.id);

/** Every item on its own, the ones under a main item too. */
const flat = (items: readonly NavItem[]): NavItem[] =>
	items.flatMap(({ children = [], ...item }) => [item, ...flat(children)]);

const DEFAULTS = [...SIDEBAR_ITEMS, ...accountItems()];

export const NAV_RULES: PlaceRules = {
	holds: Object.fromEntries(flat(DEFAULTS).map(({ id }) => [id, placeIn(id)])),
	places: {
		main: idsOf(SIDEBAR_ITEMS),
		menu: idsOf(accountItems()),
		...Object.fromEntries(flat(DEFAULTS).map(({ id }) => [placeIn(id), []])),
		...Object.fromEntries(
			DEFAULTS.map(({ children = [], id }) => [placeIn(id), idsOf(children)])
		),
	},
};

export const fitsNav = (id: string, place: string) =>
	fitsPlace(NAV_RULES, id, place);

export interface NavPlaces {
	/** The open page's item, if it is in one of the menus. */
	here: string | null;
	itemOf: (id: string) => NavItem | undefined;
	/** Settings, the open page and what they are under: they move, but always show. */
	locked: ReadonlySet<string>;
	/** Both menus with all their items, hidden ones too (the Customise mode). */
	places: Record<string, ArrangedSection>;
	/** What a menu shows, in the player's order, each with its subitems. */
	rows: (place: NavPlace) => NavItem[];
}

export interface NavViewer {
	/** Signed out, the player's own pages (Inventory, Bank) are left out. */
	signedIn: boolean;
	steamId?: string | null;
}

/** The menus at the address `current` (`home`, `site/forum/42`). */
export function navPlaces(
	layout: NavLayout | null,
	current: string,
	{ signedIn, steamId }: NavViewer
): NavPlaces {
	const items = flat([...SIDEBAR_ITEMS, ...accountItems(steamId)]);
	const byId = new Map(items.map((item) => [item.id, item]));
	const here = activeNav(items, current).top;
	const locked = new Set(here ? [SETTINGS_ID, here] : [SETTINGS_ID]);
	const at = placesOf(layout, NAV_RULES);
	for (const id of [...locked]) {
		const main = holderOf(NAV_RULES, at.get(id) ?? "");
		if (main !== undefined) {
			locked.add(main);
		}
	}
	const places = arrangePlaces(layout, NAV_RULES, {
		locked,
		sees: (id) =>
			(signedIn || !byId.get(id)?.auth) &&
			(id !== PROFILE_ID || Boolean(steamId)),
	});
	const rows = (place: string): NavItem[] =>
		(places[place]?.shown ?? []).flatMap((id): NavItem[] => {
			const item = byId.get(id);
			const children = rows(placeIn(id));
			return item ? [children.length > 0 ? { ...item, children } : item] : [];
		});
	return {
		here,
		itemOf: (id) => byId.get(id),
		locked,
		places,
		rows,
	};
}

/** Hides or shows an item; Settings and the open page stay. */
export const hideItem = (
	layout: NavLayout | null,
	{ locked }: Pick<NavPlaces, "locked">,
	id: string,
	hidden: boolean,
	now = new Date()
): NavLayout | null =>
	hideInPlace(layout, NAV_RULES, { hidden, id, locked, now });

/**
 * Moves a sidebar item one visible step up (-1) or down (1): past the next
 * one that shows, so hidden items in between don't make a move look stuck.
 * The same layout comes back at either end.
 */
export function stepItem(
	layout: NavLayout | null,
	{ places }: Pick<NavPlaces, "places">,
	id: string,
	by: -1 | 1,
	now = new Date()
): NavLayout | null {
	const place: NavPlace = "main";
	const { all = [], shown = [] } = places[place] ?? {};
	const neighbour = shown[shown.indexOf(id) + by];
	if (!shown.includes(id) || neighbour === undefined) {
		return layout;
	}
	const others = all.filter((other) => other !== id);
	const after =
		by === 1 ? neighbour : (others[others.indexOf(neighbour) - 1] ?? null);
	return movePlace(layout, NAV_RULES, { after, id, now, place });
}
