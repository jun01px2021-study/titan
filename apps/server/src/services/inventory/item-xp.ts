// Items that gain levels while they are equipped (#300): which copies gain XP,
// and the XP of one player's worn copies. When and how much is earned is
// counted by ../game/economy/item-play.ts.
import { typeHasLevel } from "@hype/contracts/item-level";
import { addItemXp, ITEM_MAX_LEVEL } from "@hype/contracts/item-xp";
import { PET_ITEM_TYPE } from "@hype/contracts/pets";
import {
	GameLoadoutRollModel,
	InventoryItemModel,
	LoadoutSlotModel,
	mongoose,
} from "@hype/db";
import { KEPT_WEAPON_ITEM_TYPE, loadoutSlotKeyOf } from "@hype/game-contract";

import { storeCatalog } from "./catalog-cache";
import { type CopyProgress, setCopyLevels } from "./item-gateway-level";
import type { ClientSession } from "./items";
import { keptLevel } from "./levels";
import { rollSlotId } from "./loadout-random";
import { LOADOUT_SLOTS, slotsForItem } from "./loadout-slots";
import { readPresets, shownLayers } from "./presets/list";
import { wornCopyIds } from "./worn-now";
import { NOT_WRAPPED } from "./wrapped";

type ObjectId = mongoose.Types.ObjectId;

/** Used up, not worn; and a pet, which has levels of its own (#1608). */
const NO_XP_TYPES: ReadonlySet<string> = new Set(["Consumable", PET_ITEM_TYPE]);

/** Whether copies of this item gain levels: it has levels and can be worn. */
export const gainsItemXp = (item: {
	function?: string | null;
	type?: string | null;
}): boolean => {
	const type = item.type ?? "";
	return (
		typeHasLevel(type) &&
		!NO_XP_TYPES.has(type) &&
		(type === KEPT_WEAPON_ITEM_TYPE || slotsForItem(item).length > 0)
	);
};

/** The XP a copy shows inside its level, or null when it gains none. */
export const shownLevelXp = (
	copy: { level?: unknown; levelXp?: unknown } | null | undefined,
	item: { function?: string | null; type?: string | null }
): number | null =>
	copy && keptLevel(copy.level) !== undefined && gainsItemXp(item)
		? Math.max(0, Math.trunc(Number(copy.levelXp ?? 0)) || 0)
		: null;

/**
 * The copies the "Random Item" slots of these presets and class layers hold
 * now, and the ones a preset in `shuffled` rolled by itself (#2024).
 */
async function rolledCopyIds(
	userId: ObjectId,
	layers: readonly number[],
	shuffled: { id: number; locks: readonly number[] } | null,
	session: ClientSession
): Promise<ObjectId[]> {
	const random = await LoadoutSlotModel.find(
		{ itemId: null, preset: { $in: [...layers] }, userId },
		{ preset: 1, slot: 1 },
		{ session }
	).lean();
	const auto = shuffled
		? LOADOUT_SLOTS.filter(({ slot }) => !shuffled.locks.includes(slot)).map(
				({ slot }) => ({ preset: shuffled.id, slot })
			)
		: [];
	const slots = [...random, ...auto].flatMap(({ preset, slot }) => {
		const key = loadoutSlotKeyOf(slot);
		return key ? [rollSlotId(preset, key)] : [];
	});
	if (slots.length === 0) {
		return [];
	}
	const rolls = await GameLoadoutRollModel.find(
		{ slot: { $in: slots }, userId },
		{ inventoryId: 1 },
		{ session }
	).lean();
	return rolls.flatMap(({ inventoryId }) => (inventoryId ? [inventoryId] : []));
}

/** One copy that reached a higher level. */
export interface ItemLevelUp {
	from: number;
	id: string;
	to: number;
}

/**
 * Give every copy `userId` wears in this preset `xp`, in one write; a copy in
 * two slots gains once. A copy without a level, at the highest one or wrapped
 * as a present gains nothing. Answers which copies reached a higher level.
 */
export async function giveWornItemXp(
	{ preset, userId }: { preset: number; userId: ObjectId },
	xp: number,
	session: ClientSession
): Promise<ItemLevelUp[]> {
	const { presets } = await readPresets(userId, session);
	const entry = presets.find(({ id }) => id === preset);
	const layers = entry ? shownLayers(entry) : [preset];
	const worn = await wornCopyIds(userId, undefined, session, layers);
	const rolled = await rolledCopyIds(
		userId,
		layers,
		entry?.shuffle ? entry : null,
		session
	);
	if (worn.size === 0 && rolled.length === 0) {
		return [];
	}
	const copies = await InventoryItemModel.find(
		{
			$or: [
				{
					_id: { $in: [...worn].map((id) => new mongoose.Types.ObjectId(id)) },
				},
				// A roll counts while its copy is still a favourite; a shuffle may
				// also take from every item.
				{
					_id: { $in: rolled },
					...(entry?.shuffle?.from === "owned" ? {} : { favourite: true }),
				},
			],
			level: { $gte: 1, $lt: ITEM_MAX_LEVEL },
			userId,
			...NOT_WRAPPED,
		},
		{ itemId: 1, level: 1, levelXp: 1 },
		{ session }
	).lean<
		{ _id: ObjectId; itemId: ObjectId; level: number; levelXp?: number }[]
	>();
	const catalog = await storeCatalog(copies.map((copy) => String(copy.itemId)));
	const grown = copies.flatMap((copy): CopyProgress[] => {
		const item = catalog.get(String(copy.itemId));
		if (!(item && gainsItemXp(item))) {
			return [];
		}
		const next = addItemXp({ level: copy.level, xp: copy.levelXp ?? 0 }, xp);
		return [{ ...next, from: copy.level, rowId: copy._id }];
	});
	if (grown.length === 0) {
		return [];
	}
	await setCopyLevels(userId, grown, session);
	return grown
		.filter(({ from, level }) => level > from)
		.map(({ from, level, rowId }) => ({ from, id: String(rowId), to: level }));
}
