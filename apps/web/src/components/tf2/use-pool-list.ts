"use client";

// The list of the open slot in the TF2 item picker (#1910): what the search,
// the filters and the sort leave of it, and the choices for the shared bar.

import { titanTauntOf } from "@hype/contracts/taunts";
import type { ClassCatalog } from "@hype/tf-stage";
import { useListMemory } from "@hype/ui/hooks/use-list-memory";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import type { ListChoices } from "@/components/items/picker/list-controls";
import { wornItems } from "@/lib/tf2/loadouts";

import { CLASSES } from "./classes";
import { type SlotId, slotKind } from "./loadout-kit";
import { poolFor, searchPool } from "./loadout-pool";
import { usePickMarks } from "./picker-marks";
import {
	filterPool,
	firstOrder,
	hiddenMedals,
	ITEM_ORDERS,
	type ItemOrder,
	NO_FILTERS,
	offerOf,
	POOL_MENU_IDS,
	type PoolFilters,
	type PoolMenu,
	type PoolSwitch,
	poolSize,
	sortPool,
	usableFilters,
} from "./pool-filters";
import { POOL_LISTS, type PoolChoices } from "./pool-list-memory";
import { useOwnedTaunts } from "./use-owned-taunts";

/** Tiles shown before "Show more": enough to fill the panel twice. */
const PAGE = 96;

const WORN_STALE_MS = 10 * 60_000;

const ORDER_LABELS: Record<ItemOrder, string> = {
	az: "Name, A to Z",
	newest: "Newest first",
	oldest: "Oldest first",
	worn: "Most worn by players",
	za: "Name, Z to A",
};

const SWITCH_LABELS: Record<PoolSwitch, string> = {
	australium: "Australium",
	favourites: "Favourites",
	festive: "Can be Festive",
	paint: "Can be painted",
	recent: "Used recently",
	styles: "Has styles",
};

const MENU_LABELS: Record<PoolMenu, { any: string; label: string }> = {
	classes: { any: "Any class", label: "Class" },
	kind: { any: "Any type", label: "Type" },
	origin: { any: "Any origin", label: "Origin" },
	part: { any: "Worn anywhere", label: "Worn on" },
};

const VALUE_LABELS: Readonly<Record<string, string>> = {
	all: "All classes",
	arms: "Arms",
	back: "Back",
	body: "Body",
	crate: "Crate or case",
	face: "Face",
	feet: "Feet",
	floating: "Floating",
	halloween: "Halloween",
	head: "Head",
	holiday: "Only on a holiday",
	legs: "Legs",
	medal: "Tournament medals",
	reskin: "Reskins",
	smissmas: "Smissmas",
	some: "A few classes",
	stock: "Stock",
	summer: "Summer",
	tf2: "TF2 taunts",
	titan: "Titan taunts",
	unlock: "Unlocks",
};

/** How many players wear each item, once it is known. */
function useWorn(): ReadonlyMap<number, number> {
	const { data } = useQuery({
		queryFn: wornItems,
		queryKey: ["tf2-worn-items"],
		staleTime: WORN_STALE_MS,
	});
	return new Map(data?.items.map((row) => [row.defindex, row.players]));
}

const anyOn = (filters: PoolFilters): boolean =>
	Object.values(filters).some(Boolean);

export function usePoolList(catalog: ClassCatalog, slot: SlotId) {
	const kind = slotKind(slot);
	const { pending, reset, set, values } = useListMemory(POOL_LISTS[kind]);
	const [search, setSearch] = useState("");
	const [shown, setShown] = useState(PAGE);
	const marks = usePickMarks();
	const worn = useWorn();
	const owned = useOwnedTaunts(kind === "taunt");

	const { sort: wanted, ...chosen } = values;
	// Of the Titan taunts only those the player has.
	const pool = poolFor(catalog, slot).filter(
		({ defindex }) => !titanTauntOf(defindex) || owned?.has(defindex)
	);
	const filters = usableFilters(pool, chosen, marks);
	const named = searchPool(pool, search);
	const offer = offerOf(pool, named, filters, marks);
	const orders = ITEM_ORDERS.filter(
		(order) => order !== "worn" || pool.some((item) => worn.has(item.defindex))
	);
	const sort = orders.includes(wanted) ? wanted : firstOrder(kind);
	const items = sortPool(filterPool(named, filters, marks), sort, worn);

	/** A change starts the list from its top again. */
	const choose = (change: Partial<PoolChoices>) => {
		set(change);
		setShown(PAGE);
	};
	const find = (next: string) => {
		setSearch(next);
		setShown(PAGE);
	};

	const className =
		CLASSES.find(({ id }) => id === catalog.class)?.name ?? "this class";
	const choices: ListChoices = {
		filters: POOL_MENU_IDS.filter(
			(menu) => offer.menus[menu].length > 0 || filters[menu]
		).map((menu) => ({
			anyLabel: MENU_LABELS[menu].any,
			display: (value) =>
				value === "own" ? `Only ${className}` : (VALUE_LABELS[value] ?? value),
			facets: offer.menus[menu],
			label: MENU_LABELS[menu].label,
			onChange: (value) => choose({ [menu]: value }),
			value: filters[menu],
		})),
		pills: offer.switches.map((name) => ({
			label: SWITCH_LABELS[name],
			on: filters[name],
			onChange: (on) => choose({ [name]: on }),
		})),
		sort: {
			labels: ORDER_LABELS,
			onChange: (order) => choose({ sort: order as ItemOrder }),
			options: orders,
			value: sort,
		},
	};

	return {
		/** Something differs from how the list starts. */
		changed: anyOn(filters) || sort !== firstOrder(kind),
		choices,
		clear: () => {
			find("");
			choose(NO_FILTERS);
		},
		find,
		items: items.slice(0, shown),
		/** How many "Show more" still has. */
		left: Math.max(0, items.length - shown),
		marks,
		/** How many items pass, shown yet or not. */
		matching: items.length,
		/** Medals the search found and the list leaves out. */
		medals: search ? hiddenMedals(named, filters, marks) : 0,
		pending,
		reset: () => {
			reset();
			setShown(PAGE);
		},
		search,
		showMedals: () => choose({ origin: "medal" }),
		showMore: () => setShown((count) => count + PAGE * 2),
		total: poolSize(pool, filters),
	};
}
