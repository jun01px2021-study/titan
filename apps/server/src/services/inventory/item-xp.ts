// Items that gain levels while they are equipped (#300): which copies gain XP,
// and the XP of one player's worn copies. When and how much is earned is
// counted by ../game/economy/item-play.ts.
import { typeHasLevel } from "@hype/contracts/item-level";
import { addItemXp, ITEM_MAX_LEVEL } from "@hype/contracts/item-xp";
import { PET_ITEM_TYPE } from "@hype/contracts/pets";
import { loadoutLayer } from "@hype/contracts/preset-ids";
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
import {
	canRandomizeSlot,
	SHOWN_LOADOUT_SLOTS,
	slotsForItem,
} from "./loadout-slots";
import { type PresetEntry, readPresets } from "./presets/list";
import { type LoadoutRows, wornCopyIds } from "./worn-now";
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

/** What a preset with a shuffle of its own rolled, by slot (#2024). */
async function shuffledRolls(
	userId: ObjectId,
	entry: PresetEntry | undefined,
	session: ClientSession
): Promise<{ inventoryId: ObjectId; slot: number }[]> {
	if (!entry?.shuffle) {
		return [];
	}
	const slotOf = new Map(
		SHOWN_LOADOUT_SLOTS.flatMap(({ slot }): [string, number][] => {
			const key = loadoutSlotKeyOf(slot);
			return key && canRandomizeSlot(slot) && !entry.locks.includes(slot)
				? [[rollSlotId(entry.id, key), slot]]
				: [];
		})
	);
	const rolls = await GameLoadoutRollModel.find(
		{ slot: { $in: [...slotOf.keys()] }, userId },
		{ inventoryId: 1, slot: 1 },
		{ session }
	).lean();
	return rolls.flatMap(({ inventoryId, slot: id }) => {
		const slot = slotOf.get(id);
		return inventoryId && slot !== undefined ? [{ inventoryId, slot }] : [];
	});
}

/** The copies the "Random Item" slots among these loadout rows hold now. */
async function randomRolls(
	userId: ObjectId,
	rows: LoadoutRows,
	session: ClientSession
): Promise<ObjectId[]> {
	const random = await LoadoutSlotModel.find(
		{ ...rows, itemId: null, userId },
		{ preset: 1, slot: 1 },
		{ session }
	).lean();
	const slots = random.flatMap(({ preset, slot }) => {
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

/** Who plays, with which preset and as which class (1 to 9, null: unknown). */
export interface PlayedPreset {
	classType: number | null;
	preset: number;
	userId: ObjectId;
}

/**
 * The copies a player wears as the class they play (#2024): what the preset
 * shuffled goes before every pick, and a pick of the class before the one for
 * all classes. The picks of the other classes are not worn. Without a class
 * only what is for all classes counts.
 */
async function wornAs(
	{ classType, preset, userId }: PlayedPreset,
	entry: PresetEntry | undefined,
	session: ClientSession
): Promise<{ picked: Set<string>; rolled: ObjectId[] }> {
	const layer =
		entry?.perClass && classType ? loadoutLayer(preset, classType) : preset;
	const shuffled = await shuffledRolls(userId, entry, session);
	const taken = shuffled.map(({ slot }) => slot);
	const own =
		layer === preset
			? []
			: await LoadoutSlotModel.find(
					{ preset: layer, userId },
					{ slot: 1 },
					{ session }
				).lean();
	const rows: LoadoutRows = {
		$or: [
			{ preset: layer, slot: { $nin: taken } },
			{ preset, slot: { $nin: [...taken, ...own.map(({ slot }) => slot)] } },
		],
	};
	return {
		picked: await wornCopyIds(userId, undefined, session, rows),
		rolled: [
			...shuffled.map(({ inventoryId }) => inventoryId),
			...(await randomRolls(userId, rows, session)),
		],
	};
}

/** One copy that reached a higher level. */
export interface ItemLevelUp {
	from: number;
	id: string;
	to: number;
}

/**
 * Give every copy the player wears as this class `xp`, in one write; a copy in
 * two slots gains once. A copy without a level, at the highest one or wrapped
 * as a present gains nothing. Answers which copies reached a higher level.
 */
export async function giveWornItemXp(
	played: PlayedPreset,
	xp: number,
	session: ClientSession
): Promise<ItemLevelUp[]> {
	const { userId } = played;
	const { presets } = await readPresets(userId, session);
	const entry = presets.find(({ id }) => id === played.preset);
	const { picked, rolled } = await wornAs(played, entry, session);
	if (picked.size === 0 && rolled.length === 0) {
		return [];
	}
	const copies = await InventoryItemModel.find(
		{
			$or: [
				{
					_id: {
						$in: [...picked].map((id) => new mongoose.Types.ObjectId(id)),
					},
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
