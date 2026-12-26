// The random slots of a TF2 loadout, as the game server reads them (#2285). The
// game picks at every spawn, so it gets all there is to pick from: the items
// that have a look of their own, and the numbers of the plain ones, once per
// kind of slot.

import type { TfClass } from "@hype/contracts/tf2-creations/common";
import type { Loadout } from "@hype/contracts/tf2-creations/loadout";
import {
	normalItem,
	type RandomSlot,
	type RandomSlotName,
	samePick,
} from "@hype/contracts/tf2-creations/random";
import { goldWeapon } from "@hype/contracts/tf2-items/gold";
import type { mongoose } from "@hype/db";

import { logEvent } from "../../../lib/request-log";
import { type ClassPools, classPools } from "../../tf2/catalog/class-pools";
import { Tf2CatalogUnavailable } from "../../tf2/catalog/json-source";
import { ownedTitanTaunts } from "../../tf2/creations/titan-taunts";

type Item = Loadout["Payload"]["items"][number];

interface GameRandomSlot {
	count: number;
	everything: boolean;
	items: Item[];
	normal: number;
	place: number;
	slot: RandomSlotName;
}

interface GameRandom {
	pools: { defindexes: number[]; slot: RandomSlotName }[];
	slots: GameRandomSlot[];
}

interface Asked {
	/** In the order the game gets them. */
	items: readonly Item[];
	random: readonly RandomSlot[];
	tfClass: TfClass;
}

/** Every plain item of a slot. None while the item data cannot be read: the
 * slot then has the player's selection and its normal item. */
async function plainItems(
	pools: ClassPools,
	tfClass: TfClass,
	slot: RandomSlotName
): Promise<number[]> {
	try {
		return [...(await pools.pool(tfClass, slot))];
	} catch (error) {
		if (error instanceof Tf2CatalogUnavailable) {
			logEvent(
				"warn",
				{ action: "tf2.random_slot.no_items", slot, tfClass },
				error
			);
			return [];
		}
		throw error;
	}
}

/** What "everything" has besides the plain items: weapons in gold and the
 * Titan taunts of the player. */
async function specialItems(
	userId: string | mongoose.Types.ObjectId,
	tfClass: TfClass,
	slot: RandomSlotName,
	plain: readonly number[]
): Promise<Item[]> {
	if (slot === "taunt") {
		const own = await ownedTitanTaunts(userId, tfClass);
		return own.map((defindex) => ({ defindex, slot }));
	}
	return plain
		.filter((defindex) => goldWeapon(defindex) !== undefined)
		.map((defindex) => ({ australium: true, defindex, slot }));
}

/** The random slots of a class with all they pick from. */
export async function randomSlots(
	userId: string | mongoose.Types.ObjectId,
	{ items, random, tfClass }: Asked,
	pools: ClassPools = classPools()
): Promise<GameRandom> {
	const kinds = new Set(
		random.flatMap(({ from, slot }) => (from === "all" ? [slot] : []))
	);
	const all = await Promise.all(
		[...kinds].map(async (slot) => {
			const plain = await plainItems(pools, tfClass, slot);
			const special = await specialItems(userId, tfClass, slot, plain);
			return { plain, slot, special };
		})
	);
	const slots = random.map((one): GameRandomSlot => {
		const { from, place = 0, slot } = one;
		const normal = normalItem(items, one);
		const pool =
			from === "all" ? all.find((some) => some.slot === slot) : undefined;
		// An item with a look set on it goes before the plain one.
		const looks: Item[] = [];
		for (const item of [
			...one.items,
			...(pool ? [...(normal ? [normal] : []), ...pool.special] : []),
		]) {
			if (!looks.some((other) => samePick(other, item))) {
				looks.push(item);
			}
		}
		const plain = (pool?.plain ?? []).filter(
			(defindex) => !looks.some((item) => samePick(item, { defindex }))
		);
		return {
			count: looks.length + plain.length,
			everything: pool !== undefined,
			items: looks.map(({ place: _place, ...item }) =>
				slot === "taunt" && place > 1 ? { ...item, place } : item
			),
			normal: normal ? items.indexOf(normal) : -1,
			place,
			slot,
		};
	});
	return {
		pools: all.map(({ plain, slot }) => ({ defindexes: plain, slot })),
		slots,
	};
}
