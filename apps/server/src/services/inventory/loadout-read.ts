// Loadout reads: loadout.php / load_inventory_items_for_loadout.php. The writes
// are in ./loadout.ts.
import type { ItemCopyView } from "@hype/contracts/item-copy";
import { LOADOUT_PRESETS } from "@hype/contracts/loadout-presets";
import { PETS_PUBLIC } from "@hype/contracts/pets";
import { TITLE_SLOT_ID } from "@hype/contracts/player-titles";
import {
	InventoryItemModel,
	LoadoutSlotModel,
	type mongoose,
	StoreItemModel,
} from "@hype/db";

import {
	type ItemDefView,
	LOADOUT_SLOTS,
	type LoadoutSlotDef,
	SHOWN_LOADOUT_SLOTS,
	type StoreItemLike,
	toItemDefView,
} from "./catalog";
import type { CopyMarks } from "./copy-marks";
import { inventoryCopies, withCopy } from "./item-copies";
import { assertSlot } from "./loadout";
import { randomSlotDetails } from "./loadout-random";
import { wornInSlot } from "./pets/pet-slot";
import type { WornCandidate } from "./worn-copy";
import { NOT_WRAPPED } from "./wrapped";

type ObjectId = mongoose.Types.ObjectId;
type Id = string | ObjectId;

export interface LoadoutSlotView extends LoadoutSlotDef {
	/** Title slot: the copy that is worn, whose styles can be picked (#1678). */
	copyId?: string;
	favourite: boolean;
	/** With what the worn copy has. */
	item: (ItemDefView & ItemCopyView) | null;
	/** Random slots: favourite item definitions that fit (null otherwise). */
	poolSize: number | null;
	random: boolean;
	/** Random slots: the favourite the game uses now. */
	rolled: (ItemDefView & ItemCopyView) | null;
	/** Title slot: the size of the worn copy when it was resized (#1676). */
	titleSize?: CopyMarks["titleSize"];
}

interface HeldCopy extends WornCandidate {
	_id: ObjectId;
	favourite?: boolean;
	itemId: ObjectId;
}

/** The player's unwrapped copies of `itemIds`, by item id, oldest first. */
async function ownCopies(
	userId: Id,
	itemIds: string[]
): Promise<Map<string, HeldCopy[]>> {
	const copies = await InventoryItemModel.find(
		{ itemId: { $in: itemIds }, userId, ...NOT_WRAPPED },
		{
			favourite: 1,
			itemId: 1,
			paint: 1,
			styles: 1,
			titleSize: 1,
			unusual: 1,
		}
	)
		.sort({ _id: 1 })
		.lean<HeldCopy[]>();
	return Map.groupBy(copies, (copy) => String(copy.itemId));
}

/** Title slot: the copy that is worn and its size. */
const titleFields = (
	copyId: string,
	copy: ItemCopyView | undefined
): Pick<LoadoutSlotView, "copyId" | "titleSize"> => ({
	copyId,
	...(copy?.titleSize ? { titleSize: copy.titleSize } : {}),
});

const slotKey = (row: { preset: number; slot: number }) =>
	`${row.preset}:${row.slot}`;

export interface SlotViews {
	/** The rows that were read: a pick, or "random" without an item. */
	rows: readonly { preset: number; slot: number }[];
	/** How a slot of a layer looks: of a preset, or of one class of it. */
	viewOf: (def: LoadoutSlotDef, layer: number) => LoadoutSlotView;
}

/**
 * The slots of the layers `preset` matches. Slots whose item the user no
 * longer owns are shown empty (defence in depth; removal paths prune them).
 * Random slots carry their current roll and the size of their favourite pool.
 */
export async function slotViews(
	userId: Id,
	filter: {
		preset?: { $gte: number } | { $in: readonly number[] };
		slot?: number;
	}
): Promise<SlotViews> {
	const rows = await LoadoutSlotModel.find({ ...filter, userId }).lean();
	const itemIds = [
		...new Set(rows.filter((r) => r.itemId).map((r) => String(r.itemId))),
	];
	const [defs, held, random] = await Promise.all([
		StoreItemModel.find({ _id: { $in: itemIds } }).lean(),
		ownCopies(userId, itemIds),
		randomSlotDetails(
			userId,
			rows.filter((r) => !r.itemId)
		),
	]);
	const defMap = new Map(
		defs.map((d) => [String(d._id), toItemDefView(d as StoreItemLike)])
	);
	// "<layer>:<slot>" → the copy that is worn there.
	const worn = new Map<string, string>();
	for (const row of rows) {
		const copies = row.itemId ? held.get(String(row.itemId)) : undefined;
		const copy = wornInSlot(row.slot, copies ?? [], row.inventoryId);
		if (copy) {
			worn.set(slotKey(row), String(copy._id));
		}
	}
	const copies = await inventoryCopies([...new Set(worn.values())], userId);
	const bySlot = new Map(rows.map((r) => [slotKey(r), r]));
	const viewOf = (def: LoadoutSlotDef, preset: number): LoadoutSlotView => {
		const key = slotKey({ preset, slot: def.slot });
		const row = bySlot.get(key);
		const id = row?.itemId ? String(row.itemId) : "";
		const isRandom = Boolean(row && !row.itemId);
		const details = random.get(key);
		const item = defMap.get(id);
		const copyId = worn.get(key);
		const copy = copies.get(copyId ?? "");
		return {
			...def,
			...(copyId && item && def.slot === TITLE_SLOT_ID
				? titleFields(copyId, copy)
				: {}),
			favourite: (held.get(id) ?? []).some((one) => one.favourite),
			item: copyId && item ? withCopy(item, copy) : null,
			poolSize: isRandom ? (details?.poolSize ?? 0) : null,
			random: isRandom,
			rolled: details?.rolled ?? null,
		};
	};
	return { rows, viewOf };
}

/** The slots a player sees; `pets` adds the Pet slot, for staff until it is public. */
export const slotDefs = (pets: boolean = PETS_PUBLIC): LoadoutSlotDef[] =>
	pets ? LOADOUT_SLOTS : SHOWN_LOADOUT_SLOTS;

/**
 * loadout.php: presets with every slot, as pages from before #2024 and the app
 * read them: A to H by their place in the list, and `active` behind them when
 * it is another one. Every preset with its classes: ./presets/view.ts.
 */
export async function getLoadout(
	userId: Id,
	{ active = 0, pets }: { active?: number; pets?: boolean } = {}
) {
	const ids = Array.from({ length: LOADOUT_PRESETS }, (_, id) => id);
	if (active >= LOADOUT_PRESETS) {
		ids.push(active);
	}
	const { viewOf } = await slotViews(userId, { preset: { $in: ids } });
	const presets = ids.map((preset) => ({
		preset,
		slots: slotDefs(pets).map((def) => viewOf(def, preset)),
	}));
	return { presets };
}

/** One slot of a layer (the answer of a slot change). */
export async function getLoadoutSlot(
	userId: Id,
	layer: number,
	slot: number
): Promise<LoadoutSlotView> {
	const def = assertSlot(layer, slot);
	const { viewOf } = await slotViews(userId, {
		preset: { $in: [layer] },
		slot,
	});
	return viewOf(def, layer);
}
