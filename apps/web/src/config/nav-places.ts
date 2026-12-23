// The menus a player arranges (#849): the sidebar and the account menu
// ("Explore" signed out), and the subitems of every row in them. An item goes
// from any of them to any other in the Customise mode; the rules of a saved
// layout are @hype/contracts/nav-places, hooks/use-nav-places.ts reads it.
import { type PlaceRules, placeIn } from "@hype/contracts/nav-places";
import {
	ChartColumnIcon,
	ChevronRightIcon,
	CompassIcon,
	LifeBuoyIcon,
	type LucideIcon,
	ScrollTextIcon,
	UserCogIcon,
} from "lucide-react";
import type { Route } from "next";

import { navId } from "@/lib/nav-layout";

import { ACCOUNT_ICONS } from "./account-icons";
import { STUDIO_HREF } from "./account-menu";
import { MAIN_TABS } from "./main-tabs";
import { navGroups, primaryNav } from "./nav";
import type { NavChild, NavEntry, NavItem, NavLink } from "./nav-types";
import { accountMenus } from "./site-links";

export type MenuId = (typeof accountMenus)[number]["id"];
/** The menus themselves. The other places are in an item: `placeIn(id)`. */
export type NavPlace = "main" | "menu";

/** A submenu: a row that can move as a whole, and the place its pages are in. */
export interface NavSubmenu {
	icon: LucideIcon;
	id: string;
	place: MenuId;
	title: string;
}

const GROUP_ICONS: Record<MenuId, LucideIcon> = {
	account: UserCogIcon,
	help: LifeBuoyIcon,
	legal: ScrollTextIcon,
	titan: CompassIcon,
};

const groupId = (place: MenuId) => `menu.${place}`;

export const NAV_SUBMENUS: readonly NavSubmenu[] = accountMenus.map((menu) => ({
	icon: GROUP_ICONS[menu.id],
	id: groupId(menu.id),
	place: menu.id,
	title: menu.title,
}));

const SUBMENU_BY_ID = new Map(NAV_SUBMENUS.map((menu) => [menu.id, menu]));

export const submenuOf = (id: string): NavSubmenu | undefined =>
	SUBMENU_BY_ID.get(id);

const INSIGHTS: NavItem = {
	auth: true,
	href: "/insights" as Route,
	icon: ChartColumnIcon,
	title: "Insights",
};

/** A page of a submenu as a menu entry, with the icon it has there. */
function pageEntry({ external, href, ...page }: NavLink): NavEntry {
	const icon = ACCOUNT_ICONS[href] ?? ChevronRightIcon;
	return external
		? { ...page, external, href, icon }
		: { ...page, href: href as Route, icon };
}

const catalogEntry = (href: string): NavEntry[] =>
	navGroups.flatMap((group) =>
		group.items.filter((item) => item.href === href)
	);

/**
 * The name a saved layout knows an entry by. An entry with an `id` keeps it
 * when its address changes; the others are named after their address.
 */
export const entryId = (entry: Pick<NavEntry, "href" | "id">) =>
	entry.id ?? navId(entry.href);

/** Whether a row has a place of its own, or only the search finds it. */
const isRow = (child: NavChild) => !child.paletteOnly;

/** A subitem as a main item: the pages under it stay with it. */
const asItem = ({ pages, paletteOnly: _, ...child }: NavChild): NavItem => ({
	...child,
	children: pages,
});

/** The sidebar's main items, each with the subitems it starts with. */
const MAIN_ITEMS = [...MAIN_TABS, ...primaryNav].map((item) => {
	const children = item.children ?? [];
	return {
		// A page without a row still lights the item it belongs to.
		item: { ...item, children: children.filter((child) => !isRow(child)) },
		subitems: children.filter(isRow).map(asItem),
	};
});

const ADMIN_HREF = "/admin";

const ENTRIES: NavEntry[] = [
	...MAIN_ITEMS.map(({ item }) => item),
	...MAIN_ITEMS.flatMap(({ subitems }) => subitems),
	INSIGHTS,
	...catalogEntry(STUDIO_HREF),
	...catalogEntry(ADMIN_HREF),
	...accountMenus.flatMap((menu) => menu.links.map(pageEntry)),
];

/**
 * Every item that can move, by its id; the submenus are `submenuOf`. A page
 * below another one's address is a row of its own and lights up only that:
 * "Report a player" is below "Contact support", Reward tickets below the Bank.
 */
export const NAV_ENTRIES: ReadonlyMap<string, NavEntry> = new Map(
	ENTRIES.map((entry) => [
		entryId(entry),
		{
			...entry,
			apart: ENTRIES.filter(
				(other) => !other.shortcut && other.href.startsWith(`${entry.href}/`)
			).map((other) => other.href),
		},
	])
);

export const ADMIN_ID = navId(ADMIN_HREF);
/** Settings always shows: it is the way back to everything else. */
export const SETTINGS_ID = navId("/settings/general");

const MENU_IDS = [
	navId(INSIGHTS.href),
	groupId("account"),
	ADMIN_ID,
	navId(STUDIO_HREF),
	groupId("help"),
	groupId("titan"),
	groupId("legal"),
];

/** The place of each item's subitems; the submenus' places keep their names. */
const HOLDS: Record<string, string> = {
	...Object.fromEntries([...NAV_ENTRIES.keys()].map((id) => [id, placeIn(id)])),
	...Object.fromEntries(NAV_SUBMENUS.map((menu) => [menu.id, menu.place])),
};

const PLACES: Record<string, readonly string[]> = {
	main: MAIN_ITEMS.map(({ item }) => entryId(item)),
	menu: MENU_IDS,
	...Object.fromEntries(Object.values(HOLDS).map((place) => [place, []])),
	...Object.fromEntries(
		MAIN_ITEMS.map(({ item, subitems }) => [
			placeIn(entryId(item)),
			subitems.map(entryId),
		])
	),
	...Object.fromEntries(
		accountMenus.map((menu) => [menu.id, menu.links.map(entryId)])
	),
};

export const NAV_RULES: PlaceRules = {
	// A submenu is a name for its pages, not a page: it goes under nothing.
	fits: (id, place) => !submenuOf(id) || place === "main" || place === "menu",
	holds: HOLDS,
	places: PLACES,
};
