// The filters and the sort of the TF2 item picker, as this browser remembers
// them (#1623, #1910): weapons, cosmetics and taunts each their own.

import {
	defineList,
	flag,
	type ListMemory,
	oneOf,
	word,
} from "@hype/ui/lib/list-memory";

import {
	firstOrder,
	ITEM_ORDERS,
	type ItemOrder,
	type KindOfSlot,
	POOL_MENUS,
	type PoolFilters,
	type PoolMenu,
} from "./pool-filters";

export type PoolChoices = PoolFilters & { sort: ItemOrder };

const menu = (name: PoolMenu) =>
	word((text) => POOL_MENUS[name].includes(text));

const listOf = (kind: KindOfSlot): ListMemory<PoolChoices> =>
	defineList<PoolChoices>(`tf2-picker-${kind}`, {
		australium: flag(),
		classes: menu("classes"),
		favourites: flag(),
		festive: flag(),
		kind: menu("kind"),
		origin: menu("origin"),
		paint: flag(),
		part: menu("part"),
		recent: flag(),
		sort: oneOf(ITEM_ORDERS, firstOrder(kind)),
		styles: flag(),
	});

export const POOL_LISTS: Readonly<Record<KindOfSlot, ListMemory<PoolChoices>>> =
	{
		cosmetic: listOf("cosmetic"),
		taunt: listOf("taunt"),
		weapon: listOf("weapon"),
	};
